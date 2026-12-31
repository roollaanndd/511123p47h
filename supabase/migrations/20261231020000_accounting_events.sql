-- 20261231020000_accounting_events.sql
-- Pembukuan SurePath, bagian 2: kejadian uang dan jurnal otomatis.
--
-- Pembukuan MEMBACA tabel usaha (order, pembayaran, dompet, koin, penarikan) dan
-- tidak memasang trigger di sana, jadi pembukuan yang bermasalah tidak pernah
-- bisa menggagalkan pembayaran nasabah atau pencairan mitra. sp_acc_sync()
-- berjalan berkala, mengambil kejadian yang belum dicatat, lalu membukukannya.
-- Kunci kejadian (event_key) unik: kejadian yang sama tidak bisa dibukukan dua kali.
--
-- Pendapatan SurePath diakui saat polis terbit DAN premi lunas. Premi nasabah
-- adalah titipan, bukan pendapatan.

create table if not exists public.sp_acc_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null check (event_type in ('PREMIUM_RECEIVED','PREMIUM_REFUNDED','PREMIUM_VOIDED','POLICY_EARNED','COMMISSION_DUE','POLICY_CANCELLED','AGENT_WALLET','COIN','AGENT_PAID_OUT','PAYOUT_FAILED','PROVIDER_EVENT')),
  event_key text not null unique check (length(event_key) between 5 and 160),
  event_date date not null,
  payload jsonb not null default '{}'::jsonb,
  source_id text not null,
  -- MENUNGGU → DIBUKUKAN | TANPA_JURNAL | PERLU_DATA | GAGAL | SEBELUM_BUKU | SELESAI_MANUAL
  status text not null default 'MENUNGGU' check (status in ('MENUNGGU','DIBUKUKAN','TANPA_JURNAL','PERLU_DATA','GAGAL','SEBELUM_BUKU','SELESAI_MANUAL')),
  issue text,
  journal_id uuid references public.sp_acc_journals(id) on delete restrict,
  attempts integer not null default 0,
  created_at timestamptz not null default now(),
  processed_at timestamptz,
  check ((status = 'DIBUKUKAN') = (journal_id is not null))
);
create index if not exists sp_acc_events_status_idx on public.sp_acc_events(status, event_date);
create index if not exists sp_acc_events_source_idx on public.sp_acc_events(event_type, source_id);

-- Kejadian yang sudah selesai terkunci; identitasnya tidak pernah berubah.
create or replace function public.sp_acc_events_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' then raise exception 'ACC_IMMUTABLE'; end if;
  -- Kejadian sebelum pembukuan boleh dibuka lagi, hanya bila tanggal mulainya dimajukan (sp_acc_reopen_before_books).
  if old.status in ('DIBUKUKAN','TANPA_JURNAL','SELESAI_MANUAL') or (old.status = 'SEBELUM_BUKU' and new.status <> 'MENUNGGU') or new.id <> old.id or new.event_key <> old.event_key or new.event_type <> old.event_type or new.source_id <> old.source_id then
    raise exception 'ACC_IMMUTABLE';
  end if;
  return new;
end $$;
drop trigger if exists sp_acc_events_kunci on public.sp_acc_events;
create trigger sp_acc_events_kunci before update or delete on public.sp_acc_events for each row execute function public.sp_acc_events_guard();
drop trigger if exists sp_acc_events_kunci_truncate on public.sp_acc_events;
create trigger sp_acc_events_kunci_truncate before truncate on public.sp_acc_events for each statement execute function public.sp_acc_no_change();

create or replace function public.sp_acc_wib(p timestamptz) returns date
language sql immutable set search_path = '' as $$ select (p at time zone 'Asia/Jakarta')::date $$;

/* Satu baris jurnal; null bila nilainya nol supaya tidak ikut dibukukan. */
create or replace function public.sp_acc_l(p_account text, p_debit numeric, p_credit numeric, p_extra jsonb default '{}'::jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select case when coalesce(p_debit,0) = 0 and coalesce(p_credit,0) = 0 then null
    else jsonb_strip_nulls(jsonb_build_object('a', p_account, 'd', coalesce(p_debit,0), 'c', coalesce(p_credit,0)) || coalesce(p_extra,'{}'::jsonb)) end
$$;
create or replace function public.sp_acc_pack(variadic p jsonb[]) returns jsonb
language sql immutable set search_path = '' as $$ select coalesce(jsonb_agg(x order by o), '[]'::jsonb) from unnest(p) with ordinality u(x, o) where x is not null $$;

/* Isi POLICY_EARNED satu order: null bila belum terbit atau belum lunas. */

-- ── Aturan tiap asuransi ────────────────────────────────────────────────────
create table if not exists public.sp_acc_insurer_terms (
  insurer_id uuid primary key,
  premium_to text not null default 'SUREPATH' check (premium_to in ('SUREPATH','INSURER')),
  -- DIPOTONG: SurePath menyetor premi setelah dipotong komisi. TERPISAH: premi disetor penuh, komisi dibayar asuransi.
  commission_mode text not null default 'TERPISAH' check (commission_mode in ('DIPOTONG','TERPISAH')),
  remit_days integer check (remit_days between 1 and 90),        -- dari perjanjian keagenan; kosong = belum diisi
  commission_days integer check (commission_days between 1 and 180),
  pph23_rate numeric(6,4) not null default 0 check (pph23_rate between 0 and 0.2),
  vat_rate numeric(6,4) not null default 0 check (vat_rate between 0 and 0.2),
  updated_by uuid not null,
  updated_at timestamptz not null default now()
);

/* Aturan satu asuransi, dengan bawaan bila belum diisi. Selalu satu baris. */
create or replace function public.sp_acc_terms(p_insurer uuid) returns table(premium_to text, commission_mode text)
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(t.premium_to, 'SUREPATH'), coalesce(t.commission_mode, 'TERPISAH') from (select 1) x left join public.sp_acc_insurer_terms t on t.insurer_id = p_insurer
$$;

-- ── Isi order ───────────────────────────────────────────────────────────────
create or replace function public.sp_acc_order_payload(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o record; b record; v_paid numeric; v_last date; v_n int; v_direct numeric; v_terms text;
begin
  select id, status, issued_at, insurer_id, agent_id, coalesce(vehicle_type, coverage_type, product_code) as product_type,
    base_premium, addon_premium, admin_fee, stamp_duty, application_fee, delivery_fee, discount_amount, total_premium
    into o from public.sp_policy_orders where id = p_order;
  if o.id is not null then
    if o.issued_at is null or o.status in ('CANCELLED','REJECTED') then return null; end if;
    select premium_to into v_terms from public.sp_acc_terms(o.insurer_id);
    select coalesce(sum(coalesce(p.paid_amount, p.amount)),0), max(public.sp_acc_wib(coalesce(p.paid_at, p.updated_at))), count(*),
           coalesce(sum(coalesce(p.paid_amount, p.amount)) filter (where upper(coalesce(to_jsonb(p)->>'payee', v_terms)) = 'INSURER'),0)
      into v_paid, v_last, v_n, v_direct
      from public.sp_payments p where p.order_id = p_order and p.status = 'PAID' and p.deleted_at is null;
    if v_n = 0 or v_paid < o.total_premium - 100 then return null; end if;
    return jsonb_build_object(
      'date', greatest(v_last, public.sp_acc_wib(o.issued_at)), 'insurer_id', o.insurer_id, 'agent_id', o.agent_id, 'product_type', o.product_type,
      'premium', coalesce(o.base_premium,0) + coalesce(o.addon_premium,0), 'policy_cost', coalesce(o.admin_fee,0), 'stamp', coalesce(o.stamp_duty,0),
      'app_fee', coalesce(o.application_fee,0), 'delivery', coalesce(o.delivery_fee,0), 'discount', coalesce(o.discount_amount,0),
      'total', o.total_premium, 'paid', v_paid, 'paid_direct', v_direct);
  end if;
  -- Pengajuan armada: satu tagihan untuk banyak unit. Seluruh tagihannya milik asuransi.
  select id, status, issued_at, insurer_id, product_type, total_amount into b from public.sp_b2b_batches where id = p_order;
  if b.id is null or b.issued_at is null or b.status = 'CANCELLED' then return null; end if;
  select premium_to into v_terms from public.sp_acc_terms(b.insurer_id);
  select coalesce(sum(coalesce(p.paid_amount, p.amount)),0), max(public.sp_acc_wib(coalesce(p.paid_at, p.updated_at))), count(*),
         coalesce(sum(coalesce(p.paid_amount, p.amount)) filter (where upper(coalesce(to_jsonb(p)->>'payee', v_terms)) = 'INSURER'),0)
    into v_paid, v_last, v_n, v_direct
    from public.sp_payments p where p.batch_id = p_order and p.status = 'PAID' and p.deleted_at is null;
  if v_n = 0 or v_paid < b.total_amount - 100 then return null; end if;
  return jsonb_build_object('date', greatest(v_last, public.sp_acc_wib(b.issued_at)), 'insurer_id', b.insurer_id, 'agent_id', null, 'product_type', b.product_type, 'batch', true,
    'premium', b.total_amount, 'policy_cost', 0, 'stamp', 0, 'app_fee', 0, 'delivery', 0, 'discount', 0, 'total', b.total_amount, 'paid', v_paid, 'paid_direct', v_direct);
end $$;

/* Semua pembayaran order ini sudah dibatalkan sebagai salah catat, tidak ada satu pun yang masih berlaku. */
create or replace function public.sp_acc_order_void(p_order uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(bool_and(status = 'VOID') filter (where status in ('VOID','PAID','REFUNDED','AMOUNT_MISMATCH')), false) and exists (select 1 from public.sp_policy_orders o where o.id = p_order and o.status in ('CANCELLED','REJECTED'))
  from public.sp_payments where order_id = p_order and deleted_at is null
$$;

-- ── Mengambil kejadian baru ─────────────────────────────────────────────────
create or replace function public.sp_acc_collect() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer := 0; v_x integer;
begin
  -- Uang nasabah yang diterima, termasuk yang jumlahnya tidak sesuai tagihan: uangnya tetap titipan.
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PREMIUM_RECEIVED', 'premium_received:'||p.id, public.sp_acc_wib(coalesce(p.paid_at, p.updated_at)), p.id::text,
    jsonb_build_object('amount', coalesce(p.paid_amount, p.amount), 'order_id', coalesce(p.order_id, p.batch_id),
      'payee', upper(coalesce(to_jsonb(p)->>'payee', (select premium_to from public.sp_acc_terms(coalesce(o.insurer_id, b.insurer_id))))), 'manual', p.external_id like 'MANUAL-%',
      'insurer_id', coalesce(o.insurer_id, b.insurer_id), 'agent_id', o.agent_id, 'product_type', coalesce(o.vehicle_type, o.coverage_type, b.product_type))
  from public.sp_payments p left join public.sp_policy_orders o on o.id = p.order_id left join public.sp_b2b_batches b on b.id = p.batch_id
  where ((p.status in ('PAID','REFUNDED') and p.paid_at is not null) or (p.status = 'AMOUNT_MISMATCH' and p.paid_amount > 0)) and p.deleted_at is null
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'premium_received:'||p.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PREMIUM_REFUNDED', 'refund:'||p.id, public.sp_acc_wib(p.updated_at), p.id::text,
    jsonb_build_object('amount', coalesce(p.paid_amount, p.amount), 'order_id', coalesce(p.order_id, p.batch_id), 'manual', p.external_id like 'MANUAL-%')
  from public.sp_payments p
  where p.status = 'REFUNDED' and p.paid_at is not null and p.deleted_at is null
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'refund:'||p.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  -- Salah catat: premi yang sudah dipastikan orang, lalu dibatalkan sebagai VOID (polis manual).
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PREMIUM_VOIDED', 'void:'||p.id, public.sp_acc_wib(p.updated_at), p.id::text, jsonb_build_object('order_id', p.order_id)
  from public.sp_payments p
  where p.status = 'VOID' and exists (select 1 from public.sp_acc_events e where e.event_key = 'premium_received:'||p.id)
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'void:'||p.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  -- Polis terbit dan premi lunas: premi jadi utang ke asuransi, komisi jadi hak SurePath
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'POLICY_EARNED', 'policy_earned:'||o.id, (x.p->>'date')::date, o.id::text, x.p
  -- offset 0: hitung hanya yang belum punya kejadian, bukan semua polis terbit.
  from (select id from (select id from public.sp_policy_orders where issued_at is not null union all select id from public.sp_b2b_batches where issued_at is not null) k
          where not exists (select 1 from public.sp_acc_events e where e.event_key = 'policy_earned:'||k.id) offset 0) o
    cross join lateral (select public.sp_acc_order_payload(o.id) p) x
  where x.p is not null
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'COMMISSION_DUE', 'commission_due:'||e.source_id, e.event_date, e.source_id, jsonb_strip_nulls(jsonb_build_object('insurer_id', e.payload->'insurer_id', 'product_type', e.payload->'product_type', 'agent_id', e.payload->'agent_id', 'batch', e.payload->'batch'))
  from public.sp_acc_events e
  where e.event_type = 'POLICY_EARNED' and not exists (select 1 from public.sp_acc_events c where c.event_key = 'commission_due:'||e.source_id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'POLICY_CANCELLED', 'policy_cancelled:'||o.id, public.sp_acc_wib(o.updated_at), o.id::text, jsonb_build_object('order_id', o.id)
  from (select id, status, updated_at from public.sp_policy_orders where issued_at is not null union all select id, status, updated_at from public.sp_b2b_batches where issued_at is not null) o
  where o.status in ('CANCELLED','REJECTED')
    and exists (select 1 from public.sp_acc_events e where e.event_key = 'policy_earned:'||o.id)
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'policy_cancelled:'||o.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  -- Dompet dan koin mitra: buku yang hanya bertambah, jadi satu baris = satu kejadian
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'AGENT_WALLET', 'wallet_tx:'||t.id, public.sp_acc_wib(t.created_at), t.id::text,
    jsonb_build_object('type', t.type, 'amount', t.amount, 'agent_id', t.agent_id, 'ref', t.reference_id, 'ref_type', t.reference_type)
  from public.sp_wallet_transactions t where t.deleted_at is null
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'wallet_tx:'||t.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'COIN', 'coin_tx:'||t.id, public.sp_acc_wib(t.created_at), t.id::text,
    jsonb_build_object('type', t.type, 'value', t.rp_value, 'coins', t.coins, 'agent_id', t.agent_id, 'order_id', t.order_id)
  from public.sp_coin_ledger t where not exists (select 1 from public.sp_acc_events e where e.event_key = 'coin_tx:'||t.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'AGENT_PAID_OUT', 'payout:'||w.id, public.sp_acc_wib(coalesce(w.disbursed_at, w.updated_at)), w.id::text,
    jsonb_build_object('amount', w.amount, 'fee', w.xendit_fee, 'net', w.net_amount, 'agent_id', w.agent_id, 'provider', w.xendit_disbursement_id is not null)
  from public.sp_withdrawals w where w.status = 'DISBURSED' and w.deleted_at is null
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'payout:'||w.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  -- Sudah dicatat cair, lalu ditolak bank penerimanya.
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PAYOUT_FAILED', 'payout_failed:'||w.id, public.sp_acc_wib(w.updated_at), w.id::text, jsonb_build_object('agent_id', w.agent_id)
  from public.sp_withdrawals w where w.status in ('FAILED','REJECTED','CANCELLED') and w.deleted_at is null
    and exists (select 1 from public.sp_acc_events e where e.event_key = 'payout:'||w.id)
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'payout_failed:'||w.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;
  return v_n;
end $$;

-- ── Aturan jurnal per kejadian ──────────────────────────────────────────────
/* Polisnya sudah masuk pendapatan? Bila belum, komisi mitra yang sudah cair ditahan di 1330. */
create or replace function public.sp_acc_order_earned(p_order text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.sp_acc_events where event_key = 'policy_earned:' || p_order and status in ('DIBUKUKAN','TANPA_JURNAL','SELESAI_MANUAL','SEBELUM_BUKU'))
$$;

create or replace function public.sp_acc_post_event(p_event uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.sp_acc_events%rowtype; p jsonb; q jsonb; x jsonb; v_lines jsonb; v_status text := 'DIBUKUKAN'; v_issue text; v_memo text; v_id uuid;
  v_amt numeric; v_fee numeric; r record; v_clear text; v_no text; v_cost text; v_order text; v_tahan numeric;
begin
  perform public.sp_acc_lock();
  select * into e from public.sp_acc_events where id = p_event for update;
  if e.id is null or e.status not in ('MENUNGGU','GAGAL','PERLU_DATA') then return coalesce(e.status, 'TIDAK_ADA'); end if;
  if e.event_date < (select books_start from public.sp_acc_settings) then
    update public.sp_acc_events set status = 'SEBELUM_BUKU', processed_at = now() where id = e.id;
    return 'SEBELUM_BUKU';
  end if;
  p := e.payload;
  x := jsonb_strip_nulls(jsonb_build_object('insurer_id', p->'insurer_id', 'agent_id', p->'agent_id', 'product_type', p->'product_type'));

  case e.event_type
  when 'PREMIUM_RECEIVED' then
    v_amt := (p->>'amount')::numeric;
    if p->>'payee' = 'INSURER' then v_status := 'TANPA_JURNAL'; v_issue := 'DIBAYAR_KE_ASURANSI';
    else
      x := x || jsonb_strip_nulls(jsonb_build_object('order_id', p->'order_id')) || '{"tag":"PREMI_MASUK"}'::jsonb;
      v_clear := case when (p->>'manual')::boolean then '1140' else '1130' end;
      v_lines := public.sp_acc_pack(public.sp_acc_l(v_clear, v_amt, 0, x), public.sp_acc_l('2110', 0, v_amt, x));
      v_memo := 'Premi diterima dari nasabah';
    end if;

  when 'PREMIUM_REFUNDED' then
    v_amt := (p->>'amount')::numeric;
    select status, issue into r from public.sp_acc_events where event_key = 'premium_received:'||e.source_id;
    if r.issue = 'DIBAYAR_KE_ASURANSI' then v_status := 'TANPA_JURNAL'; v_issue := r.issue;
    elsif r.status is distinct from 'DIBUKUKAN' then v_status := 'PERLU_DATA'; v_issue := 'PREMI_BELUM_DIBUKUKAN';
    else
      x := x || jsonb_strip_nulls(jsonb_build_object('order_id', p->'order_id')) || '{"tag":"PREMI_KEMBALI"}'::jsonb;
      v_clear := case when (p->>'manual')::boolean then '1190' else '1130' end;
      v_lines := public.sp_acc_pack(public.sp_acc_l('2110', v_amt, 0, x), public.sp_acc_l(v_clear, 0, v_amt, x));
      v_memo := 'Premi dikembalikan ke nasabah';
    end if;

  when 'PREMIUM_VOIDED', 'PAYOUT_FAILED' then
    -- Jurnal asalnya dibalik persis. Bila uangnya sudah terlihat di bank, orang yang memutuskan.
    select * into r from public.sp_acc_events where event_key = case e.event_type when 'PREMIUM_VOIDED' then 'premium_received:' else 'payout:' end || e.source_id;
    if r.status in ('TANPA_JURNAL','SELESAI_MANUAL') then v_status := 'TANPA_JURNAL'; v_issue := r.issue;
    elsif r.status <> 'DIBUKUKAN' then v_status := 'PERLU_DATA'; v_issue := 'PREMI_BELUM_DIBUKUKAN';
    elsif public.sp_acc_line_matched(r.journal_id) then v_status := 'PERLU_DATA'; v_issue := 'SUDAH_ADA_DI_BANK';
    else
      v_id := public.sp_acc_reverse(r.journal_id, e.event_date, case e.event_type when 'PREMIUM_VOIDED' then 'Penerimaan premi dibatalkan, salah catat' else 'Pencairan mitra ditolak bank' end);
      if v_id is null then v_status := 'TANPA_JURNAL'; v_issue := 'SUDAH_DIBALIK'; end if;
    end if;

  when 'POLICY_EARNED' then
    -- Data order dibaca ulang selama belum dibukukan, supaya koreksi admin ikut terbaca.
    q := public.sp_acc_order_payload(e.source_id::uuid);
    if q is null then
      v_issue := 'TIDAK_LAGI_LUNAS'; v_status := case when public.sp_acc_order_void(e.source_id::uuid) then 'TANPA_JURNAL' else 'PERLU_DATA' end;
    else
      p := q;
      x := jsonb_strip_nulls(jsonb_build_object('insurer_id', p->'insurer_id', 'agent_id', p->'agent_id', 'product_type', p->'product_type')) || jsonb_build_object('order_id', e.source_id);
      v_fee := (p->>'app_fee')::numeric + (p->>'delivery')::numeric; v_amt := (p->>'paid')::numeric - (p->>'total')::numeric;
      if (p->>'insurer_id') is null then v_status := 'PERLU_DATA'; v_issue := 'ASURANSI_KOSONG';
      elsif (p->>'premium')::numeric + (p->>'policy_cost')::numeric + (p->>'stamp')::numeric + v_fee <> (p->>'total')::numeric + (p->>'discount')::numeric then
        v_status := 'PERLU_DATA'; v_issue := 'RINCIAN_TIDAK_COCOK';
      elsif (p->>'paid_direct')::numeric > 0 and (p->>'paid_direct')::numeric < (p->>'paid')::numeric then v_status := 'PERLU_DATA'; v_issue := 'BAYAR_CAMPURAN';
      else
        if (p->>'paid_direct')::numeric > 0 then
          -- Nasabah membayar langsung ke asuransi: tidak ada titipan. Biaya layanan ditagih ke asuransi, diskon jadi utang kita.
          v_lines := public.sp_acc_pack(public.sp_acc_l('1210', v_fee, 0, x), public.sp_acc_l('4190', (p->>'discount')::numeric, 0, x), public.sp_acc_l('2120', 0, (p->>'discount')::numeric, x));
        else
          -- Beda sampai Rp100 (pembulatan) langsung selesai. Kelebihan yang lebih besar tetap milik nasabah di 2110.
          v_lines := public.sp_acc_pack(
            public.sp_acc_l('2110', case when abs(v_amt) <= 100 then (p->>'paid')::numeric else (p->>'total')::numeric end, 0, x), public.sp_acc_l('4190', (p->>'discount')::numeric, 0, x),
            public.sp_acc_l('6990', case when v_amt < 0 then -v_amt else 0 end, 0, x), public.sp_acc_l('4990', 0, case when v_amt between 0 and 100 then v_amt else 0 end, x),
            public.sp_acc_l('2120', 0, (p->>'premium')::numeric + (p->>'policy_cost')::numeric + (p->>'stamp')::numeric, x));
        end if;
        v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('4130', 0, (p->>'app_fee')::numeric, x), public.sp_acc_l('4140', 0, (p->>'delivery')::numeric, x));
        -- Komisi dan koin mitra yang lebih dulu masuk dompet kini menjadi beban, di bulan yang sama dengan pendapatannya.
        for r in select l.tag, l.agent_id, sum(l.debit - l.credit) n from public.sp_acc_lines l where l.account_code = '1330' and l.order_id = e.source_id::uuid group by 1, 2 having sum(l.debit - l.credit) <> 0 order by 1, 2 loop
          v_cost := replace(r.tag, 'TAHAN_', '');
          v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l(v_cost, greatest(r.n,0), greatest(-r.n,0), x || jsonb_strip_nulls(jsonb_build_object('agent_id', r.agent_id))), public.sp_acc_l('1330', greatest(-r.n,0), greatest(r.n,0), x || jsonb_strip_nulls(jsonb_build_object('agent_id', r.agent_id, 'tag', r.tag))));
        end loop;
        if jsonb_array_length(v_lines) = 0 then v_lines := null; v_status := 'TANPA_JURNAL'; v_issue := 'DIBAYAR_KE_ASURANSI'; end if;
        v_memo := 'Polis terbit dan premi lunas';
      end if;
    end if;

  when 'COMMISSION_DUE' then
    select ojk_commission_amount o, additional_income_amount a, insurer_id, product_type into r from public.sp_policy_revenue where order_id = e.source_id::uuid;
    if public.sp_acc_order_void(e.source_id::uuid) then v_status := 'TANPA_JURNAL'; v_issue := 'TIDAK_LAGI_LUNAS';
    elsif (p->>'batch')::boolean is true then v_status := 'PERLU_DATA'; v_issue := 'KOMISI_ARMADA';
    elsif r is null or coalesce(r.o,0) + coalesce(r.a,0) = 0 then v_status := 'PERLU_DATA'; v_issue := 'TARIF_KOMISI_KOSONG';
    else
      x := x || jsonb_build_object('order_id', e.source_id, 'tag', 'KOMISI_ASURANSI');
      p := p || jsonb_build_object('commission', r.o, 'additional', r.a);
      v_lines := public.sp_acc_pack(public.sp_acc_l('1210', r.o + r.a, 0, x), public.sp_acc_l('4110', 0, r.o, x), public.sp_acc_l('4120', 0, r.a, x));
      v_memo := 'Komisi dari asuransi';
    end if;

  when 'POLICY_CANCELLED' then
    -- Salah catat (semua pembayarannya VOID) dan belum disetor: jurnalnya dibalik persis.
    -- Selain itu premi, komisi, dan dompet bisa sudah bergerak: keputusan orang, bukan mesin.
    if not public.sp_acc_order_void(e.source_id::uuid) then v_status := 'PERLU_DATA'; v_issue := 'POLIS_DIBATALKAN';
    elsif exists (select 1 from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.order_id = e.source_id::uuid and l.account_code in ('2120','1210') and j.source_type not in ('POLICY_EARNED','COMMISSION_DUE','REVERSAL')) then v_status := 'PERLU_DATA'; v_issue := 'SUDAH_DISETOR';
    else
      for r in select id from public.sp_acc_journals where source_type in ('POLICY_EARNED','COMMISSION_DUE') and source_id = e.source_id order by chain_no loop
        v_id := coalesce(public.sp_acc_reverse(r.id, e.event_date, 'Polis dibatalkan, salah catat'), v_id);
      end loop;
      if v_id is null then v_status := 'TANPA_JURNAL'; v_issue := 'TIDAK_LAGI_LUNAS'; end if;
    end if;

  when 'AGENT_WALLET' then
    v_amt := (p->>'amount')::numeric;
    if p->>'ref_type' in ('ORDER','OVERRIDE','ORDER_REVERSAL','OVERRIDE_REVERSAL') then
      v_order := p->>'ref';
      x := x || jsonb_strip_nulls(jsonb_build_object('order_id', p->'ref', 'insurer_id', (select to_jsonb(insurer_id) from public.sp_policy_orders where id = v_order::uuid),
        'product_type', (select to_jsonb(coalesce(vehicle_type, coverage_type, product_code)) from public.sp_policy_orders where id = v_order::uuid)));
    end if;
    v_cost := case when p->>'ref_type' in ('OVERRIDE','OVERRIDE_REVERSAL') then '5120' else '5110' end;
    if p->>'type' = 'COMMISSION_CREDIT' and v_amt > 0 then
      v_lines := public.sp_acc_pack(case when v_order is null or public.sp_acc_order_earned(v_order) then public.sp_acc_l(v_cost, v_amt, 0, x) else public.sp_acc_l('1330', v_amt, 0, x || jsonb_build_object('tag', 'TAHAN_' || v_cost)) end, public.sp_acc_l('2130', 0, v_amt, x));
      v_memo := case p->>'ref_type' when 'OVERRIDE' then 'Komisi jaringan mitra' when 'MANUAL_COMMISSION' then 'Komisi mitra dicatat manual' else 'Komisi mitra' end;
    elsif p->>'type' = 'COMMISSION_REVERSAL' and v_amt < 0 then
      -- Yang masih ditahan di 1330 dikembalikan dari sana dulu, sisanya mengurangi beban.
      select least(-v_amt, greatest(coalesce(sum(debit - credit),0),0)) into v_tahan from public.sp_acc_lines where account_code = '1330' and order_id = v_order::uuid and tag = 'TAHAN_' || v_cost;
      v_tahan := coalesce(v_tahan, 0);
      v_lines := public.sp_acc_pack(public.sp_acc_l('2130', -v_amt, 0, x), public.sp_acc_l('1330', 0, v_tahan, x || jsonb_build_object('tag', 'TAHAN_' || v_cost)), public.sp_acc_l(v_cost, 0, -v_amt - v_tahan, x));
      v_memo := 'Komisi mitra ditarik kembali';
    elsif p->>'type' = 'COIN_CREDIT' and v_amt > 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2160', v_amt, 0, x), public.sp_acc_l('2130', 0, v_amt, x)); v_memo := 'Koin ditukar masuk dompet mitra';
    elsif p->>'type' = 'WITHDRAWAL_DEBIT' and v_amt < 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2130', -v_amt, 0, x), public.sp_acc_l('2140', 0, -v_amt, x)); v_memo := 'Mitra menarik saldo';
    elsif p->>'type' = 'WITHDRAWAL_REVERSAL' and v_amt > 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2140', v_amt, 0, x), public.sp_acc_l('2130', 0, v_amt, x)); v_memo := 'Penarikan mitra dibatalkan';
    elsif v_amt = 0 then v_status := 'TANPA_JURNAL'; v_issue := 'NILAI_NOL';
    else v_status := 'PERLU_DATA'; v_issue := 'JENIS_TIDAK_DIKENAL'; end if;

  when 'COIN' then
    v_amt := (p->>'value')::numeric;
    if jsonb_typeof(p->'order_id') = 'string' then v_order := p->>'order_id'; x := x || jsonb_build_object('order_id', v_order); end if;
    if v_amt = 0 then v_status := 'TANPA_JURNAL'; v_issue := 'NILAI_NOL';
    elsif p->>'type' = 'REDEEMED' then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2150', abs(v_amt), 0, x), public.sp_acc_l('2160', 0, abs(v_amt), x)); v_memo := 'Koin mitra ditukar';
    elsif v_amt > 0 then
      v_lines := public.sp_acc_pack(case when v_order is null or public.sp_acc_order_earned(v_order) then public.sp_acc_l('5130', v_amt, 0, x) else public.sp_acc_l('1330', v_amt, 0, x || '{"tag":"TAHAN_5130"}'::jsonb) end, public.sp_acc_l('2150', 0, v_amt, x)); v_memo := 'Koin mitra';
    else
      select least(-v_amt, greatest(coalesce(sum(debit - credit),0),0)) into v_tahan from public.sp_acc_lines where account_code = '1330' and order_id = v_order::uuid and tag = 'TAHAN_5130';
      v_tahan := coalesce(v_tahan, 0);
      v_lines := public.sp_acc_pack(public.sp_acc_l('2150', -v_amt, 0, x), public.sp_acc_l('1330', 0, v_tahan, x || '{"tag":"TAHAN_5130"}'::jsonb), public.sp_acc_l('5130', 0, -v_amt - v_tahan, x)); v_memo := 'Koreksi koin mitra';
    end if;

  when 'AGENT_PAID_OUT' then
    v_amt := (p->>'amount')::numeric;
    x := x || '{"tag":"PENCAIRAN_MITRA"}'::jsonb;
    if (p->>'net')::numeric + (p->>'fee')::numeric <> v_amt then v_status := 'PERLU_DATA'; v_issue := 'RINCIAN_TIDAK_COCOK';
    else
      v_lines := public.sp_acc_pack(public.sp_acc_l('2140', v_amt, 0, x), public.sp_acc_l('4150', 0, (p->>'fee')::numeric, x),
        public.sp_acc_l(case when (p->>'provider')::boolean then '1130' else '1190' end, 0, (p->>'net')::numeric, x));
      v_memo := 'Komisi cair ke rekening mitra';
    end if;

  when 'PROVIDER_EVENT' then
    -- Pintu umum untuk penyedia pembayaran. Lihat sp_acc_api_provider_event.
    v_amt := (p->>'amount')::numeric;
    if p->>'kind' = 'FEE' then
      v_lines := public.sp_acc_pack(public.sp_acc_l('5140', v_amt, 0, '{"tag":"PENYEDIA"}'), public.sp_acc_l('1130', 0, v_amt, '{"tag":"PENYEDIA"}')); v_memo := 'Biaya penyedia pembayaran';
    else v_status := 'PERLU_DATA'; v_issue := 'JENIS_TIDAK_DIKENAL'; end if;
  end case;

  if v_status = 'DIBUKUKAN' and v_id is null then
    v_order := coalesce(p->>'order_id', case when e.event_type in ('POLICY_EARNED','COMMISSION_DUE') then e.source_id else v_order end);
    select order_number into v_no from public.sp_policy_orders where id = v_order::uuid;
    if v_no is null and v_order is not null then select batch_number into v_no from public.sp_b2b_batches where id = v_order::uuid; end if;
    v_id := public.sp_acc_post('OTOMATIS', e.event_type, e.source_id, e.event_date, v_memo || coalesce(', ' || v_no, ''), v_lines);
  end if;
  update public.sp_acc_events set status = v_status, issue = v_issue, journal_id = v_id, payload = p, attempts = attempts + 1, processed_at = now() where id = e.id;
  return v_status;
end $$;

/* Tanggal mulai buku dimajukan sebelum ada jurnal: kejadian lama ikut dibukukan. */
create or replace function public.sp_acc_reopen_before_books() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  update public.sp_acc_events set status = 'MENUNGGU', processed_at = null where status = 'SEBELUM_BUKU' and event_date >= (select books_start from public.sp_acc_settings);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ── Penyedia pembayaran: satu bentuk kejadian untuk Xendit, DOKU, dan yang lain ──
-- Dipanggil fungsi server penyedia SETELAH tanda tangannya diperiksa. Penerimaan
-- dan pengembalian dana tetap lewat sp_payments; di sini hanya biaya yang tidak
-- punya baris di tabel usaha. p_ref dari penyedia membuatnya aman diulang.
create or replace function public.sp_acc_api_provider_event(p_provider text, p_kind text, p_ref text, p_date date, p_amount numeric) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_old public.sp_acc_events%rowtype; v_key text;
begin
  -- Biaya satu kejadian di atas Rp50 juta tidak wajar: ditolak, bukan dibukukan. NaN lebih besar dari semua angka, jadi ikut tertolak.
  if p_provider !~ '^[A-Z]{3,20}$' or p_kind not in ('FEE') or length(coalesce(p_ref,'')) not between 4 and 100 or p_amount is null or p_amount <= 0 or p_amount > 50000000 or p_date is null or p_date > public.sp_acc_today() then raise exception 'ACC_EVENT_INVALID'; end if;
  v_key := format('provider:%s:%s:%s', p_provider, p_kind, p_ref);
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  values ('PROVIDER_EVENT', v_key, p_date, v_key, jsonb_build_object('provider', p_provider, 'kind', p_kind, 'amount', round(p_amount,2)))
  on conflict (event_key) do nothing returning id into v_id;
  if v_id is null then
    select * into v_old from public.sp_acc_events where event_key = v_key;
    if (v_old.payload->>'amount')::numeric <> round(p_amount,2) then raise exception 'ACC_EVENT_CONFLICT'; end if;
    v_id := v_old.id;
  end if;
  return v_id;
end $$;

/*
  Order batal yang komisi atau koinnya masih tertahan di 1330 (misalnya mitra telanjur menarik dananya, atau
  jurnal terbitnya dibalik setelah dompetnya): pendapatannya tidak akan datang, jadi sisanya diakui sebagai
  beban sekarang, bukan dibiarkan tampak seperti aset. Bila mitra mengembalikannya nanti, bebannya berkurang lagi.
*/
create or replace function public.sp_acc_release_deferred() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare o record; v_lines jsonb; v_n int := 0; v_no text;
begin
  for o in
    select l.order_id, max(p.order_number) no, greatest(max(j.event_date), max(public.sp_acc_wib(p.updated_at))) d
      from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_policy_orders p on p.id = l.order_id
     where l.account_code = '1330' and p.status in ('CANCELLED','REJECTED')
       -- Selama masih ada kejadian order ini yang belum dibukukan, tunggu.
       and not exists (select 1 from public.sp_acc_events e where e.status in ('MENUNGGU','GAGAL') and (e.source_id = l.order_id::text or e.payload->>'ref' = l.order_id::text or e.payload->>'order_id' = l.order_id::text))
     group by l.order_id having sum(l.debit - l.credit) <> 0 order by l.order_id
  loop
    select coalesce(jsonb_agg(x.b), '[]'::jsonb) into v_lines from (
      select b.b from (
        select l.tag, l.agent_id, l.insurer_id, l.product_type, sum(l.debit - l.credit) n from public.sp_acc_lines l where l.account_code = '1330' and l.order_id = o.order_id group by 1,2,3,4 having sum(l.debit - l.credit) <> 0
      ) g cross join lateral (select jsonb_strip_nulls(jsonb_build_object('order_id', o.order_id, 'agent_id', g.agent_id, 'insurer_id', g.insurer_id, 'product_type', g.product_type)) x) k
      cross join lateral jsonb_array_elements(public.sp_acc_pack(public.sp_acc_l(replace(g.tag, 'TAHAN_', ''), greatest(g.n,0), greatest(-g.n,0), k.x), public.sp_acc_l('1330', greatest(-g.n,0), greatest(g.n,0), k.x || jsonb_build_object('tag', g.tag)))) b(b)
    ) x;
    select o.order_id::text || ':' || count(*) + 1 into v_no from public.sp_acc_journals where source_type = 'DEFERRED_COST' and source_id like o.order_id::text || ':%';
    perform public.sp_acc_post('OTOMATIS', 'DEFERRED_COST', v_no, least(o.d, public.sp_acc_today()), 'Komisi dan koin mitra dari polis batal' || coalesce(', ' || o.no, ''), v_lines);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- ── Sinkron ─────────────────────────────────────────────────────────────────
create or replace function public.sp_acc_sync(p_limit integer default 400) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_new int; v_id uuid; v_ok int := 0; v_wait int := 0; v_fail int := 0; v_s text; v_err text;
begin
  perform public.sp_acc_lock();
  v_new := public.sp_acc_collect();
  for v_id in
    select id from public.sp_acc_events
     where status = 'MENUNGGU' or (status in ('GAGAL','PERLU_DATA') and (processed_at is null or processed_at < now() - interval '4 minutes'))
     order by (status = 'MENUNGGU') desc, event_date, created_at limit greatest(1, least(p_limit, 2000))
  loop
    begin
      v_s := public.sp_acc_post_event(v_id);
      if v_s = 'PERLU_DATA' then v_wait := v_wait + 1; else v_ok := v_ok + 1; end if;
    exception when others then
      -- Kode sendiri disimpan; pesan database tidak pernah keluar ke layar.
      v_err := case when sqlerrm like 'ACC\_%' then sqlerrm else 'SQL_' || sqlstate end;
      update public.sp_acc_events set status = 'GAGAL', issue = v_err, attempts = attempts + 1, processed_at = now() where id = v_id;
      v_fail := v_fail + 1;
    end;
  end loop;
  -- Bila langkah ini gagal, kejadian lain tetap terbukukan. Pemeriksaan harian (KOMISI_TERTAHAN) yang menyebutnya.
  begin perform public.sp_acc_release_deferred(); exception when others then v_fail := v_fail + 1; end;
  return jsonb_build_object('new', v_new, 'done', v_ok, 'need_data', v_wait, 'failed', v_fail);
end $$;

create or replace function public.sp_acc_api_sync(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  return public.sp_acc_sync();
end $$;

select public.sp_acc_lock_down();
