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
  event_type text not null check (event_type in ('PREMIUM_RECEIVED','PREMIUM_REFUNDED','PREMIUM_VOIDED','POLICY_EARNED','COMMISSION_DUE','POLICY_CANCELLED','AGENT_WALLET','COIN','AGENT_PAID_OUT','PROVIDER_EVENT')),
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
  if old.status in ('DIBUKUKAN','TANPA_JURNAL','SEBELUM_BUKU','SELESAI_MANUAL') or new.id <> old.id or new.event_key <> old.event_key or new.event_type <> old.event_type or new.source_id <> old.source_id then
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
create or replace function public.sp_acc_order_payload(p_order uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare o record; v_paid numeric; v_last date; v_n int; v_direct numeric;
begin
  select id, status, issued_at, insurer_id, agent_id, coalesce(vehicle_type, coverage_type, product_code) as product_type,
    base_premium, addon_premium, admin_fee, stamp_duty, application_fee, delivery_fee, discount_amount, total_premium
    into o from public.sp_policy_orders where id = p_order;
  if o.id is null or o.issued_at is null then return null; end if;
  select coalesce(sum(coalesce(p.paid_amount, p.amount)),0), max(public.sp_acc_wib(coalesce(p.paid_at, p.updated_at))), count(*),
         coalesce(sum(coalesce(p.paid_amount, p.amount)) filter (where upper(coalesce(to_jsonb(p)->>'payee','SUREPATH')) = 'INSURER'),0)
    into v_paid, v_last, v_n, v_direct
    from public.sp_payments p where p.order_id = p_order and p.status = 'PAID' and p.deleted_at is null;
  if v_n = 0 or v_paid < o.total_premium - 100 then return null; end if;
  return jsonb_build_object(
    'date', greatest(v_last, public.sp_acc_wib(o.issued_at)), 'insurer_id', o.insurer_id, 'agent_id', o.agent_id, 'product_type', o.product_type,
    'premium', coalesce(o.base_premium,0) + coalesce(o.addon_premium,0), 'policy_cost', coalesce(o.admin_fee,0), 'stamp', coalesce(o.stamp_duty,0),
    'app_fee', coalesce(o.application_fee,0), 'delivery', coalesce(o.delivery_fee,0), 'discount', coalesce(o.discount_amount,0),
    'total', o.total_premium, 'paid', v_paid, 'paid_direct', v_direct);
end $$;

-- ── Mengambil kejadian baru ─────────────────────────────────────────────────
create or replace function public.sp_acc_collect() returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer := 0; v_x integer;
begin
  -- Premi diterima
  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PREMIUM_RECEIVED', 'premium_received:'||p.id, public.sp_acc_wib(coalesce(p.paid_at, p.updated_at)), p.id::text,
    jsonb_build_object('amount', coalesce(p.paid_amount, p.amount), 'order_id', p.order_id, 'batch_id', p.batch_id,
      'payee', upper(coalesce(to_jsonb(p)->>'payee','SUREPATH')), 'manual', p.external_id like 'MANUAL-%',
      'insurer_id', coalesce(o.insurer_id, b.insurer_id), 'agent_id', o.agent_id, 'product_type', coalesce(o.vehicle_type, o.coverage_type, b.product_type))
  from public.sp_payments p left join public.sp_policy_orders o on o.id = p.order_id left join public.sp_b2b_batches b on b.id = p.batch_id
  where p.status in ('PAID','REFUNDED') and p.paid_at is not null and p.deleted_at is null
    and not exists (select 1 from public.sp_acc_events e where e.event_key = 'premium_received:'||p.id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'PREMIUM_REFUNDED', 'refund:'||p.id, public.sp_acc_wib(p.updated_at), p.id::text,
    jsonb_build_object('amount', coalesce(p.paid_amount, p.amount), 'order_id', p.order_id, 'payee', upper(coalesce(to_jsonb(p)->>'payee','SUREPATH')), 'manual', p.external_id like 'MANUAL-%')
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
  -- offset 0: hitung hanya order yang belum punya kejadian, bukan semua polis terbit.
  from (select id from public.sp_policy_orders where issued_at is not null
          and not exists (select 1 from public.sp_acc_events e where e.event_key = 'policy_earned:'||sp_policy_orders.id) offset 0) o
    cross join lateral (select public.sp_acc_order_payload(o.id) p) x
  where x.p is not null
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'COMMISSION_DUE', 'commission_due:'||e.source_id, e.event_date, e.source_id, jsonb_build_object('insurer_id', e.payload->'insurer_id', 'product_type', e.payload->'product_type', 'agent_id', e.payload->'agent_id')
  from public.sp_acc_events e
  where e.event_type = 'POLICY_EARNED' and not exists (select 1 from public.sp_acc_events c where c.event_key = 'commission_due:'||e.source_id)
  on conflict (event_key) do nothing;
  get diagnostics v_x = row_count; v_n := v_n + v_x;

  insert into public.sp_acc_events(event_type, event_key, event_date, source_id, payload)
  select 'POLICY_CANCELLED', 'policy_cancelled:'||o.id, public.sp_acc_wib(o.updated_at), o.id::text, jsonb_build_object('order_id', o.id)
  from public.sp_policy_orders o
  where o.status in ('CANCELLED','REJECTED') and o.issued_at is not null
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
  return v_n;
end $$;

-- ── Pembatalan karena salah catat ───────────────────────────────────────────
/* Semua pembayaran order ini sudah dibatalkan sebagai salah catat, tidak ada satu pun yang masih berlaku. */
create or replace function public.sp_acc_order_void(p_order uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(bool_and(status = 'VOID') filter (where status in ('VOID','PAID','REFUNDED')), false) and exists (select 1 from public.sp_policy_orders o where o.id = p_order and o.status in ('CANCELLED','REJECTED'))
  from public.sp_payments where order_id = p_order and deleted_at is null
$$;
/* Baris kebalikan dari beberapa jurnal sekaligus, dengan keterangan yang sama. Kosong = null. */
create or replace function public.sp_acc_mirror(p_journals uuid[]) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', l.account_code, 'd', l.credit, 'c', l.debit, 'insurer_id', l.insurer_id, 'order_id', l.order_id, 'agent_id', l.agent_id, 'product_type', l.product_type, 'tag', l.tag)) order by array_position(p_journals, l.journal_id), l.line_no)
  from public.sp_acc_lines l where l.journal_id = any(p_journals)
$$;
/* plpgsql baru memeriksa tabelnya saat dipanggil: tabel pencocokan dibuat di migrasi berikutnya. */
create or replace function public.sp_acc_line_matched(p_journal uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return exists (select 1 from public.sp_acc_lines l join public.sp_acc_match_items m on m.ledger_line_id = l.id join public.sp_acc_matches b on b.id = m.match_id and b.state = 'AKTIF' where l.journal_id = p_journal);
end $$;

-- ── Aturan jurnal per kejadian ──────────────────────────────────────────────
create or replace function public.sp_acc_post_event(p_event uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  e public.sp_acc_events%rowtype; p jsonb; x jsonb; v_lines jsonb; v_status text := 'DIBUKUKAN'; v_issue text; v_memo text; v_id uuid;
  v_amt numeric; v_ref text; r record; v_clear text; v_no text;
begin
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
    if p->>'payee' = 'INSURER' then v_status := 'TANPA_JURNAL'; v_issue := 'DIBAYAR_KE_ASURANSI';
    elsif not exists (select 1 from public.sp_acc_events where event_key = 'premium_received:'||e.source_id and status = 'DIBUKUKAN') then v_status := 'PERLU_DATA'; v_issue := 'PREMI_BELUM_DIBUKUKAN';
    else
      x := x || jsonb_strip_nulls(jsonb_build_object('order_id', p->'order_id')) || '{"tag":"PREMI_KEMBALI"}'::jsonb;
      v_clear := case when (p->>'manual')::boolean then '1190' else '1130' end;
      v_lines := public.sp_acc_pack(public.sp_acc_l('2110', v_amt, 0, x), public.sp_acc_l(v_clear, 0, v_amt, x));
      v_memo := 'Premi dikembalikan ke nasabah';
    end if;

  when 'PREMIUM_VOIDED' then
    -- Jurnal penerimaannya dibalik persis. Bila uangnya sudah terlihat di bank, orang yang memutuskan.
    select * into r from public.sp_acc_events where event_key = 'premium_received:'||e.source_id;
    if r.status in ('TANPA_JURNAL','SELESAI_MANUAL') then v_status := 'TANPA_JURNAL'; v_issue := r.issue;
    elsif r.status <> 'DIBUKUKAN' then v_status := 'PERLU_DATA'; v_issue := 'PREMI_BELUM_DIBUKUKAN';
    elsif public.sp_acc_line_matched(r.journal_id) then v_status := 'PERLU_DATA'; v_issue := 'SUDAH_ADA_DI_BANK';
    else v_lines := public.sp_acc_mirror(array[r.journal_id]); v_memo := 'Penerimaan premi dibatalkan, salah catat'; end if;

  when 'POLICY_EARNED' then
    -- Data order dibaca ulang selama belum dibukukan, supaya koreksi admin ikut terbaca.
    if public.sp_acc_order_payload(e.source_id::uuid) is null then
      update public.sp_acc_events set status = case when public.sp_acc_order_void(e.source_id::uuid) then 'TANPA_JURNAL' else 'PERLU_DATA' end, issue = 'TIDAK_LAGI_LUNAS', attempts = attempts + 1, processed_at = now() where id = e.id returning status into v_status;
      return v_status;
    end if;
    p := public.sp_acc_order_payload(e.source_id::uuid);
    x := jsonb_strip_nulls(jsonb_build_object('insurer_id', p->'insurer_id', 'agent_id', p->'agent_id', 'product_type', p->'product_type')) || jsonb_build_object('order_id', e.source_id);
    if (p->>'insurer_id') is null then v_status := 'PERLU_DATA'; v_issue := 'ASURANSI_KOSONG';
    elsif (p->>'paid_direct')::numeric >= (p->>'paid')::numeric then
      -- Nasabah membayar langsung ke asuransi: tidak ada titipan di SurePath.
      if (p->>'discount')::numeric + (p->>'app_fee')::numeric + (p->>'delivery')::numeric > 0 then v_status := 'PERLU_DATA'; v_issue := 'BAYAR_LANGSUNG_ADA_BIAYA';
      else v_status := 'TANPA_JURNAL'; v_issue := 'DIBAYAR_KE_ASURANSI'; end if;
    elsif (p->>'paid_direct')::numeric > 0 then v_status := 'PERLU_DATA'; v_issue := 'BAYAR_CAMPURAN';
    elsif (p->>'premium')::numeric + (p->>'policy_cost')::numeric + (p->>'stamp')::numeric + (p->>'app_fee')::numeric + (p->>'delivery')::numeric <> (p->>'total')::numeric + (p->>'discount')::numeric then
      v_status := 'PERLU_DATA'; v_issue := 'RINCIAN_TIDAK_COCOK';
    else
      v_lines := public.sp_acc_pack(
        public.sp_acc_l('2110', (p->>'total')::numeric, 0, x), public.sp_acc_l('4190', (p->>'discount')::numeric, 0, x),
        public.sp_acc_l('2120', 0, (p->>'premium')::numeric + (p->>'policy_cost')::numeric + (p->>'stamp')::numeric, x),
        public.sp_acc_l('4130', 0, (p->>'app_fee')::numeric, x), public.sp_acc_l('4140', 0, (p->>'delivery')::numeric, x));
      v_memo := 'Polis terbit dan premi lunas';
    end if;

  when 'COMMISSION_DUE' then
    if public.sp_acc_order_void(e.source_id::uuid) then
      update public.sp_acc_events set status = 'TANPA_JURNAL', issue = 'TIDAK_LAGI_LUNAS', attempts = attempts + 1, processed_at = now() where id = e.id;
      return 'TANPA_JURNAL';
    end if;
    select ojk_commission_amount o, additional_income_amount a, insurer_id, product_type into r from public.sp_policy_revenue where order_id = e.source_id::uuid;
    if r is null or coalesce(r.o,0) + coalesce(r.a,0) = 0 then v_status := 'PERLU_DATA'; v_issue := 'TARIF_KOMISI_KOSONG';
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
    elsif exists (select 1 from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.order_id = e.source_id::uuid and l.account_code in ('2120','1210') and j.source_type not in ('POLICY_EARNED','COMMISSION_DUE')) then v_status := 'PERLU_DATA'; v_issue := 'SUDAH_DISETOR';
    else
      v_lines := public.sp_acc_mirror(array(select id from public.sp_acc_journals where source_type in ('POLICY_EARNED','COMMISSION_DUE') and source_id = e.source_id order by chain_no));
      if v_lines is null then v_status := 'TANPA_JURNAL'; v_issue := 'TIDAK_LAGI_LUNAS'; else v_memo := 'Polis dibatalkan, salah catat'; end if;
    end if;

  when 'AGENT_WALLET' then
    v_amt := (p->>'amount')::numeric;
    if p->>'ref_type' in ('ORDER','OVERRIDE','ORDER_REVERSAL','OVERRIDE_REVERSAL') then
      x := x || jsonb_strip_nulls(jsonb_build_object('order_id', p->'ref', 'insurer_id', (select to_jsonb(insurer_id) from public.sp_policy_orders where id = (p->>'ref')::uuid),
        'product_type', (select to_jsonb(coalesce(vehicle_type, coverage_type, product_code)) from public.sp_policy_orders where id = (p->>'ref')::uuid)));
    end if;
    if p->>'type' = 'COMMISSION_CREDIT' and v_amt > 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l(case when p->>'ref_type' = 'OVERRIDE' then '5120' else '5110' end, v_amt, 0, x), public.sp_acc_l('2130', 0, v_amt, x));
      v_memo := case p->>'ref_type' when 'OVERRIDE' then 'Komisi jaringan mitra' when 'MANUAL_COMMISSION' then 'Komisi mitra dicatat manual' else 'Komisi mitra' end;
    elsif p->>'type' = 'COMMISSION_REVERSAL' and v_amt < 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2130', -v_amt, 0, x), public.sp_acc_l(case when p->>'ref_type' = 'OVERRIDE_REVERSAL' then '5120' else '5110' end, 0, -v_amt, x));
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
    if p ? 'order_id' and jsonb_typeof(p->'order_id') = 'string' then x := x || jsonb_build_object('order_id', p->'order_id'); end if;
    if v_amt = 0 then v_status := 'TANPA_JURNAL'; v_issue := 'NILAI_NOL';
    elsif p->>'type' = 'REDEEMED' then
      v_lines := public.sp_acc_pack(public.sp_acc_l('2150', abs(v_amt), 0, x), public.sp_acc_l('2160', 0, abs(v_amt), x)); v_memo := 'Koin mitra ditukar';
    elsif v_amt > 0 then
      v_lines := public.sp_acc_pack(public.sp_acc_l('5130', v_amt, 0, x), public.sp_acc_l('2150', 0, v_amt, x)); v_memo := 'Koin mitra';
    else
      v_lines := public.sp_acc_pack(public.sp_acc_l('2150', -v_amt, 0, x), public.sp_acc_l('5130', 0, -v_amt, x)); v_memo := 'Koreksi koin mitra';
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

  if v_status = 'DIBUKUKAN' then
    select order_number into v_no from public.sp_policy_orders where id = coalesce(p->>'order_id', case when e.event_type in ('POLICY_EARNED','COMMISSION_DUE') then e.source_id when e.event_type = 'POLICY_CANCELLED' then e.source_id when p->>'ref_type' in ('ORDER','OVERRIDE','ORDER_REVERSAL','OVERRIDE_REVERSAL') then p->>'ref' end)::uuid;
    v_id := public.sp_acc_post('OTOMATIS', e.event_type, e.source_id, e.event_date, v_memo || coalesce(', ' || v_no, ''), v_lines);
  end if;
  update public.sp_acc_events set status = v_status, issue = v_issue, journal_id = v_id, payload = p, attempts = attempts + 1, processed_at = now() where id = e.id;
  return v_status;
end $$;

-- ── Penyedia pembayaran: satu bentuk kejadian untuk Xendit, DOKU, dan yang lain ──
-- Dipanggil fungsi server penyedia SETELAH tanda tangannya diperiksa. Penerimaan
-- dan pengembalian dana tetap lewat sp_payments; di sini hanya biaya yang tidak
-- punya baris di tabel usaha. p_ref dari penyedia membuatnya aman diulang.
create or replace function public.sp_acc_api_provider_event(p_provider text, p_kind text, p_ref text, p_date date, p_amount numeric) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_old public.sp_acc_events%rowtype; v_key text;
begin
  if p_provider !~ '^[A-Z]{3,20}$' or p_kind not in ('FEE') or length(coalesce(p_ref,'')) not between 4 and 100 or p_amount is null or p_amount <= 0 or p_date is null then raise exception 'ACC_EVENT_INVALID'; end if;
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

-- ── Sinkron ─────────────────────────────────────────────────────────────────
create or replace function public.sp_acc_sync(p_limit integer default 400) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_new int; v_id uuid; v_ok int := 0; v_wait int := 0; v_fail int := 0; v_s text; v_err text;
begin
  -- Satu sinkron pada satu waktu; yang datang belakangan cukup lewat.
  if not pg_try_advisory_xact_lock(hashtext('sp_acc_sync')) then return jsonb_build_object('busy', true); end if;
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
  return jsonb_build_object('busy', false, 'new', v_new, 'done', v_ok, 'need_data', v_wait, 'failed', v_fail);
end $$;

/* Kejadian yang diselesaikan orang di luar aturan otomatis, mis. polis batal. */
create or replace function public.sp_acc_api_resolve_event(p_actor uuid, p_event uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.sp_acc_events%rowtype;
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  if length(btrim(coalesce(p_reason,''))) < 10 then raise exception 'ACC_REASON_REQUIRED'; end if;
  select * into e from public.sp_acc_events where id = p_event for update;
  if e.id is null or e.status not in ('PERLU_DATA','GAGAL') then raise exception 'ACC_STATE'; end if;
  update public.sp_acc_events set status = 'SELESAI_MANUAL', processed_at = now() where id = e.id;
  perform public.sp_acc_log(p_actor, 'KEJADIAN_DISELESAIKAN', 'kejadian', e.id::text, jsonb_build_object('key', e.event_key, 'issue', e.issue, 'reason', left(btrim(p_reason), 300)));
end $$;

create or replace function public.sp_acc_api_sync(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  return public.sp_acc_sync();
end $$;

select public.sp_acc_lock_down();
