-- 20261231040000_accounting_requests.sql
-- Pembukuan SurePath, bagian 4: permintaan dan persetujuan.
--
-- Semua yang dicatat orang (beban, setoran ke asuransi, komisi masuk, jurnal,
-- saldo awal, pembalik, buka periode, ubah setelan, aturan asuransi, kejadian
-- yang macet, membatalkan mutasi salah unggah) lewat permintaan yang
-- disetujui ORANG LAIN. Isi yang disetujui terkunci sidik jarinya: bila susunan
-- jurnalnya berubah sebelum disetujui, persetujuannya ditolak.

create table if not exists public.sp_acc_requests (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity unique,
  kind text not null check (kind in ('JURNAL','SALDO_AWAL','BEBAN','BAYAR','PENDAPATAN_LAIN','SETORAN','KOMISI_MASUK','PEMBALIK','BUKA_PERIODE','SETELAN','ATURAN_ASURANSI','KEJADIAN','BATAL_MUTASI')),
  status text not null default 'MENUNGGU' check (status in ('MENUNGGU','DITOLAK','DIBATALKAN','SELESAI')),
  event_date date not null,
  memo text not null check (length(btrim(memo)) between 3 and 300),
  amount numeric(18,2) not null default 0 check (amount >= 0),
  payload jsonb not null check (pg_column_size(payload) < 60000),
  lines jsonb not null default '[]'::jsonb,
  content_hash text not null,
  need_approvals smallint not null check (need_approvals in (1,2)),
  need_senior boolean not null,
  document_path text check (document_path is null or document_path ~ '^dokumen/[a-z0-9/_-]{8,120}\.(pdf|jpg|png|webp)$'),
  client_key text not null check (client_key ~ '^[A-Za-z0-9-]{8,64}$'),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  journal_id uuid references public.sp_acc_journals(id) on delete restrict,
  unique (created_by, client_key)
);
create index if not exists sp_acc_requests_status_idx on public.sp_acc_requests(status, created_at desc);

create table if not exists public.sp_acc_approvals (
  request_id uuid not null references public.sp_acc_requests(id) on delete restrict,
  actor uuid not null,
  decision text not null check (decision in ('SETUJU','TOLAK')),
  actor_role text not null,
  note text check (note is null or length(note) <= 300),
  content_hash text not null,
  at timestamptz not null default now(),
  primary key (request_id, actor)
);

-- Persetujuan tidak bisa diubah. Permintaan: hanya status dan hasilnya yang bergerak, sekali.
drop trigger if exists sp_acc_approvals_kunci on public.sp_acc_approvals;
create trigger sp_acc_approvals_kunci before update or delete on public.sp_acc_approvals for each row execute function public.sp_acc_no_change();
drop trigger if exists sp_acc_approvals_kunci_truncate on public.sp_acc_approvals;
create trigger sp_acc_approvals_kunci_truncate before truncate on public.sp_acc_approvals for each statement execute function public.sp_acc_no_change();

create or replace function public.sp_acc_requests_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' then raise exception 'ACC_IMMUTABLE'; end if;
  if old.status <> 'MENUNGGU' or (to_jsonb(new) - 'status' - 'decided_at' - 'journal_id') <> (to_jsonb(old) - 'status' - 'decided_at' - 'journal_id') then raise exception 'ACC_IMMUTABLE'; end if;
  return new;
end $$;
drop trigger if exists sp_acc_requests_kunci on public.sp_acc_requests;
create trigger sp_acc_requests_kunci before update or delete on public.sp_acc_requests for each row execute function public.sp_acc_requests_guard();
drop trigger if exists sp_acc_requests_kunci_truncate on public.sp_acc_requests;
create trigger sp_acc_requests_kunci_truncate before truncate on public.sp_acc_requests for each statement execute function public.sp_acc_no_change();

-- Order lama yang tidak ada di aplikasi (saldo awal): diberi nama supaya umur utang dan piutangnya tetap terbaca.
create table if not exists public.sp_acc_refs (
  id uuid primary key,
  label text not null check (length(label) between 3 and 60),
  created_at timestamptz not null default now()
);
create or replace function public.sp_acc_ref_id(p_label text) returns uuid
language sql immutable set search_path = pg_catalog, pg_temp as $$ select md5('sp_acc_ref|' || upper(btrim(p_label)))::uuid $$;

create or replace function public.sp_acc_num(p jsonb, p_key text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare v numeric;
begin
  if p->p_key is null or jsonb_typeof(p->p_key) = 'null' then return 0; end if;
  if jsonb_typeof(p->p_key) <> 'number' then raise exception 'ACC_AMOUNT_INVALID'; end if;
  v := round((p->>p_key)::numeric, 2);
  if v < 0 or v > 9999999999999 then raise exception 'ACC_AMOUNT_INVALID'; end if;
  return v;
end $$;

/* Hanya kunci yang dikenal, dengan jenis yang benar. Yang lain ditolak, supaya isi yang dilihat penyetuju selalu seluruh isinya. */
create or replace function public.sp_acc_check_payload(p_kind text, p jsonb) returns void
language plpgsql immutable set search_path = public, pg_temp as $$
declare k text; v_ok text[]; l jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'ACC_INPUT_INVALID'; end if;
  v_ok := case p_kind when 'JURNAL' then array['lines'] when 'SALDO_AWAL' then array['lines'] when 'BEBAN' then array['account','amount','withheld','withheld_account','paid','vendor']
    when 'BAYAR' then array['account','amount','vendor','asset','order_id'] when 'PENDAPATAN_LAIN' then array['account','amount','received','vendor'] when 'SETORAN' then array['insurer_id','order_ids','offset_commission','pph23','vat']
    when 'KOMISI_MASUK' then array['insurer_id','order_ids','pph23','vat'] when 'PEMBALIK' then array['journal_id'] when 'BUKA_PERIODE' then array['month'] when 'BATAL_MUTASI' then array['statement_id']
    when 'SETELAN' then array['books_start','second_approval_from','direct_bank_limit','direct_bank_monthly','clearing_alert_days','ai_grouping']
    when 'ATURAN_ASURANSI' then array['insurer_id','premium_to','commission_mode','remit_days','commission_days','pph23_rate','vat_rate']
    when 'KEJADIAN' then array['event_id','action','commission','additional','lines'] end;
  if v_ok is null then raise exception 'ACC_INPUT_INVALID'; end if;
  for k in select jsonb_object_keys(p) loop
    if not k = any(v_ok) then raise exception 'ACC_INPUT_INVALID'; end if;
    if k in ('paid','asset','received','offset_commission','ai_grouping') and jsonb_typeof(p->k) <> 'boolean' then raise exception 'ACC_INPUT_INVALID'; end if;
    if k in ('lines','order_ids') and jsonb_typeof(p->k) <> 'array' then raise exception 'ACC_INPUT_INVALID'; end if;
    if k = 'vendor' and (jsonb_typeof(p->k) <> 'string' or length(p->>k) > 80) then raise exception 'ACC_INPUT_INVALID'; end if;
  end loop;
  if p ? 'lines' then
    for l in select value from jsonb_array_elements(p->'lines') loop
      if jsonb_typeof(l) <> 'object' then raise exception 'ACC_LINES_INVALID'; end if;
      for k in select jsonb_object_keys(l) loop if k not in ('a','d','c','insurer_id','order_id','ref') then raise exception 'ACC_LINES_INVALID'; end if; end loop;
    end loop;
  end if;
end $$;

/* Sisa per order di akun titipan/piutang, dihitung dari buku, bukan dari layar. p_at: posisi pada tanggal itu. */
create or replace function public.sp_acc_open_orders(p_account text, p_insurer uuid default null, p_at date default null) returns table(order_id uuid, insurer_id uuid, open_amount numeric, since date)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.order_id, l.insurer_id, sum(case when a.kind = 'ASET' then l.debit - l.credit else l.credit - l.debit end), min(j.event_date)
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_acc_accounts a on a.code = l.account_code
  where l.account_code = p_account and l.order_id is not null and l.insurer_id is not null and (p_insurer is null or l.insurer_id = p_insurer) and (p_at is null or j.entry_date <= p_at)
  group by l.order_id, l.insurer_id
  having sum(l.debit - l.credit) <> 0
$$;

-- ── Menyusun jurnal dari permintaan ─────────────────────────────────────────
/* Baris yang ditulis orang. p_mode MANUAL: hanya akun yang boleh dijurnal tangan. KHUSUS: apa saja selain kas dan cermin dompet mitra. */
create or replace function public.sp_acc_typed_lines(p jsonb, p_mode text, p_dims jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; x jsonb; v_acc public.sp_acc_accounts%rowtype; v_lines jsonb := '[]'::jsonb;
begin
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) not between 2 and 200 then raise exception 'ACC_LINES_INVALID'; end if;
  for v in select value from jsonb_array_elements(p) loop
    select * into v_acc from public.sp_acc_accounts where code = v->>'a';
    if v_acc.code is null or not v_acc.active then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    if (p_mode = 'MANUAL' and not v_acc.allow_manual) or (p_mode = 'KHUSUS' and (v_acc.section = 'KAS' or v_acc.code in ('2130','2140','2150','2160'))) then raise exception 'ACC_ACCOUNT_LOCKED'; end if;
    x := p_dims;
    if jsonb_typeof(v->'insurer_id') = 'string' then
      if not exists (select 1 from public.sp_insurers where id = (v->>'insurer_id')::uuid) then raise exception 'ACC_NOT_FOUND'; end if;
      x := x || jsonb_build_object('insurer_id', v->'insurer_id');
    end if;
    if jsonb_typeof(v->'order_id') = 'string' then
      if not exists (select 1 from public.sp_policy_orders where id = (v->>'order_id')::uuid) and not exists (select 1 from public.sp_b2b_batches where id = (v->>'order_id')::uuid) then raise exception 'ACC_NOT_FOUND'; end if;
      x := x || jsonb_build_object('order_id', v->'order_id');
    elsif jsonb_typeof(v->'ref') = 'string' and btrim(v->>'ref') <> '' then
      if length(btrim(v->>'ref')) not between 3 and 60 then raise exception 'ACC_INPUT_INVALID'; end if;
      x := x || jsonb_build_object('order_id', public.sp_acc_ref_id(v->>'ref'));
    end if;
    -- Utang premi dan piutang komisi tanpa nama asuransi dan ordernya tidak akan pernah muncul di daftar umur.
    if v_acc.code in ('2120','1210') and not (x ? 'insurer_id' and x ? 'order_id') then raise exception 'ACC_DETAIL_REQUIRED'; end if;
    v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l(v_acc.code, public.sp_acc_num(v,'d'), public.sp_acc_num(v,'c'), x));
  end loop;
  return v_lines;
end $$;

create or replace function public.sp_acc_build(p_kind text, p_date date, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lines jsonb := '[]'::jsonb; x jsonb; v_amt numeric; v_tax numeric; v_pph numeric; v_vat numeric; v_acc public.sp_acc_accounts%rowtype;
  v_ins uuid; v_ids uuid[]; v_n int; v_total numeric := 0; v_com numeric := 0; r record; j public.sp_acc_journals%rowtype; e public.sp_acc_events%rowtype; v_offset boolean; v_code text;
begin
  perform public.sp_acc_check_payload(p_kind, p);
  if p_kind = 'JURNAL' then v_lines := public.sp_acc_typed_lines(p->'lines', 'MANUAL', '{}');
  elsif p_kind = 'SALDO_AWAL' then
    if p_date <> (select books_start from public.sp_acc_settings) then raise exception 'ACC_DATE_INVALID'; end if;
    v_lines := public.sp_acc_typed_lines(p->'lines', 'SEMUA', '{}');

  elsif p_kind = 'BEBAN' then
    select * into v_acc from public.sp_acc_accounts where code = p->>'account' and active;
    if v_acc.code is null or not (v_acc.section in ('BEBAN_OPERASIONAL','BEBAN_LAIN','ASET_TETAP') or v_acc.code in ('1320','5140','5160','8110')) then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    v_amt := public.sp_acc_num(p,'amount'); v_tax := public.sp_acc_num(p,'withheld');
    if v_amt <= 0 or v_tax >= v_amt then raise exception 'ACC_AMOUNT_INVALID'; end if;
    if v_tax > 0 and coalesce(p->>'withheld_account','') not in ('2310','2320') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    x := case when v_acc.section = 'ASET_TETAP' then '{"tag":"ASET"}'::jsonb else '{}'::jsonb end;
    v_lines := public.sp_acc_pack(public.sp_acc_l(v_acc.code, v_amt, 0), public.sp_acc_l(p->>'withheld_account', 0, v_tax),
      public.sp_acc_l(case when (p->>'paid')::boolean then '1190' else '2210' end, 0, v_amt - v_tax, x));

  elsif p_kind = 'BAYAR' then
    v_code := p->>'account'; v_amt := public.sp_acc_num(p,'amount');
    if v_code is null or v_code not in ('2210','2410','2160','2510','2310','2320','2330','2390','2110') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    -- Yang dibayar tidak bisa melebihi utang yang tercatat.
    if v_amt > (select coalesce(sum(credit - debit),0) from public.sp_acc_lines where account_code = v_code) then raise exception 'ACC_OVER_BALANCE'; end if;
    x := case when v_code = '2210' and (p->>'asset')::boolean then '{"tag":"ASET"}'::jsonb else '{}'::jsonb end;
    if v_code = '2110' then
      -- Kelebihan bayar dikembalikan ke nasabah order itu, paling banyak sebesar sisanya, dan hanya setelah polisnya dibukukan.
      if not public.sp_acc_order_earned(p->>'order_id') or v_amt > (select coalesce(sum(credit - debit),0) from public.sp_acc_lines where account_code = '2110' and order_id = (p->>'order_id')::uuid) then raise exception 'ACC_OVER_BALANCE'; end if;
      x := jsonb_build_object('order_id', p->'order_id', 'tag', 'PREMI_KEMBALI');
    elsif p ? 'order_id' then raise exception 'ACC_INPUT_INVALID'; end if;
    v_lines := public.sp_acc_pack(public.sp_acc_l(v_code, v_amt, 0, x), public.sp_acc_l('1190', 0, v_amt, x));

  elsif p_kind = 'PENDAPATAN_LAIN' then
    v_code := p->>'account'; v_amt := public.sp_acc_num(p,'amount');
    if v_code is null or v_code not in ('4120','4910','4990') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    v_lines := public.sp_acc_pack(public.sp_acc_l(case when (p->>'received')::boolean then '1140' else '1290' end, v_amt, 0), public.sp_acc_l(v_code, 0, v_amt));

  elsif p_kind in ('SETORAN','KOMISI_MASUK') then
    -- Klien hanya menyebut order mana. Nilainya selalu dibaca dari buku. Polis batal yang preminya telanjur disetor ikut sebagai pengurang.
    v_ins := (p->>'insurer_id')::uuid;
    if v_ins is null or jsonb_typeof(p->'order_ids') is distinct from 'array' or jsonb_array_length(p->'order_ids') not between 1 and 500 then raise exception 'ACC_INPUT_INVALID'; end if;
    select array_agg(distinct value::uuid) into v_ids from jsonb_array_elements_text(p->'order_ids');
    v_pph := public.sp_acc_num(p,'pph23'); v_vat := public.sp_acc_num(p,'vat'); v_offset := coalesce((p->>'offset_commission')::boolean, false);
    if p_kind = 'SETORAN' then
      select count(*) into v_n from public.sp_acc_open_orders('2120', v_ins) o where o.order_id = any(v_ids);
      if v_n <> cardinality(v_ids) then raise exception 'ACC_ORDER_NOT_OPEN'; end if;
      for r in select * from public.sp_acc_open_orders('2120', v_ins) o where o.order_id = any(v_ids) order by o.order_id loop
        v_total := v_total + r.open_amount;
        v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('2120', greatest(r.open_amount,0), greatest(-r.open_amount,0), jsonb_build_object('insurer_id', v_ins, 'order_id', r.order_id)));
      end loop;
    end if;
    if p_kind = 'KOMISI_MASUK' or v_offset then
      -- Dipotong komisi: setiap order harus sudah punya komisi di buku, kecuali polis batal.
      select count(*) into v_n from unnest(v_ids) q(id) where not exists (select 1 from public.sp_acc_open_orders('1210', v_ins) o where o.order_id = q.id)
        and (p_kind = 'KOMISI_MASUK' or not exists (select 1 from public.sp_acc_open_orders('2120', v_ins) o where o.order_id = q.id and o.open_amount < 0));
      if v_n > 0 then raise exception 'ACC_ORDER_NOT_OPEN'; end if;
      for r in select * from public.sp_acc_open_orders('1210', v_ins) o where o.order_id = any(v_ids) order by o.order_id loop
        v_com := v_com + r.open_amount;
        v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1210', greatest(-r.open_amount,0), greatest(r.open_amount,0), jsonb_build_object('insurer_id', v_ins, 'order_id', r.order_id)));
      end loop;
    elsif v_pph + v_vat > 0 then raise exception 'ACC_AMOUNT_INVALID';
    end if;
    if v_pph + v_vat > 0 and v_pph + v_vat >= greatest(v_com, 0) then raise exception 'ACC_AMOUNT_INVALID'; end if;
    x := jsonb_build_object('insurer_id', v_ins);
    v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1310', v_pph, 0, x), public.sp_acc_l('5150', v_vat, 0, x));
    v_amt := case p_kind when 'SETORAN' then v_total - v_com + v_pph + v_vat else v_com - v_pph - v_vat end;
    if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    v_lines := v_lines || case p_kind when 'SETORAN' then public.sp_acc_pack(public.sp_acc_l('1190', 0, v_amt, x)) else public.sp_acc_pack(public.sp_acc_l('1140', v_amt, 0, x)) end;

  elsif p_kind = 'PEMBALIK' then
    select * into j from public.sp_acc_journals where id = (p->>'journal_id')::uuid;
    if j.id is null then raise exception 'ACC_NOT_FOUND'; end if;
    if p_date < j.event_date then raise exception 'ACC_DATE_INVALID'; end if;
    if j.kind = 'PEMBALIK' or exists (select 1 from public.sp_acc_journals where reversal_of = j.id) then raise exception 'ACC_ALREADY_REVERSED'; end if;
    -- Jurnal yang mencerminkan dompet, koin, atau mutasi bank dikoreksi di sumbernya.
    if j.source_type in ('AGENT_WALLET','COIN','AGENT_PAID_OUT') or j.kind = 'BANK' then raise exception 'ACC_REVERSE_AT_SOURCE'; end if;
    if public.sp_acc_line_matched(j.id) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
    v_lines := public.sp_acc_mirror(j.id);

  elsif p_kind = 'KEJADIAN' then
    -- Kejadian yang tidak bisa diputuskan mesin. Empat jalan keluar, semuanya lewat orang kedua.
    select * into e from public.sp_acc_events where id = (p->>'event_id')::uuid;
    if e.id is null then raise exception 'ACC_NOT_FOUND'; end if;
    if e.status not in ('PERLU_DATA','GAGAL') then raise exception 'ACC_STATE'; end if;
    if p_date < e.event_date then raise exception 'ACC_DATE_INVALID'; end if;
    if p->>'action' = 'TANPA_JURNAL' then return '[]'::jsonb;
    elsif p->>'action' = 'BALIK_POLIS' and e.event_type = 'POLICY_CANCELLED' then
      for j in select * from public.sp_acc_journals b where b.source_type in ('POLICY_EARNED','COMMISSION_DUE') and b.source_id = e.source_id and not exists (select 1 from public.sp_acc_journals r2 where r2.reversal_of = b.id) order by chain_no loop
        if public.sp_acc_line_matched(j.id) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
        v_lines := v_lines || public.sp_acc_mirror(j.id);
      end loop;
      if v_lines = '[]'::jsonb then raise exception 'ACC_ALREADY_REVERSED'; end if;
    elsif p->>'action' = 'ISI_KOMISI' and e.event_type = 'COMMISSION_DUE' then
      v_com := public.sp_acc_num(p,'commission'); v_amt := public.sp_acc_num(p,'additional');
      select coalesce(sum(credit - debit),0) into v_total from public.sp_acc_lines l join public.sp_acc_journals b on b.id = l.journal_id where l.account_code = '2120' and b.source_type = 'POLICY_EARNED' and b.source_id = e.source_id;
      if v_com + v_amt <= 0 or (v_total > 0 and v_com + v_amt > v_total) then raise exception 'ACC_AMOUNT_INVALID'; end if;
      x := jsonb_strip_nulls(jsonb_build_object('insurer_id', e.payload->'insurer_id', 'agent_id', e.payload->'agent_id', 'product_type', e.payload->'product_type', 'order_id', e.source_id, 'tag', 'KOMISI_ASURANSI'));
      v_lines := public.sp_acc_pack(public.sp_acc_l('1210', v_com + v_amt, 0, x), public.sp_acc_l('4110', 0, v_com, x), public.sp_acc_l('4120', 0, v_amt, x));
    elsif p->>'action' = 'JURNAL_KHUSUS' then
      v_lines := public.sp_acc_typed_lines(p->'lines', 'KHUSUS', jsonb_strip_nulls(jsonb_build_object('insurer_id', e.payload->'insurer_id', 'order_id', coalesce(e.payload->>'order_id', case when e.event_type in ('POLICY_EARNED','COMMISSION_DUE','POLICY_CANCELLED') then e.source_id end))));
    else raise exception 'ACC_ACTION_INVALID'; end if;
  else return '[]'::jsonb;
  end if;

  if (select sum(coalesce((l->>'d')::numeric,0)) - sum(coalesce((l->>'c')::numeric,0)) from jsonb_array_elements(v_lines) l) <> 0 then raise exception 'ACC_UNBALANCED'; end if;
  return v_lines;
end $$;

create or replace function public.sp_acc_lines_total(p jsonb) returns numeric
language sql immutable set search_path = '' as $$ select coalesce(sum(coalesce((l->>'d')::numeric,0)),0) from jsonb_array_elements(p) l $$;

/* Nilai yang dipakai untuk menentukan persetujuan. Melewatkan sebuah kejadian dinilai sebesar kejadiannya, bukan nol. */
create or replace function public.sp_acc_request_amount(p_kind text, p jsonb, p_lines jsonb) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select greatest(public.sp_acc_lines_total(p_lines), case when p_kind = 'KEJADIAN' then coalesce((select greatest(abs((e.payload->>'amount')::numeric), (e.payload->>'total')::numeric) from public.sp_acc_events e where e.id = (p->>'event_id')::uuid), 0) else 0 end)
$$;

/* Berapa penyetuju, dan apakah harus melibatkan yang senior. p_day: nilai pencatatan orang itu dalam 24 jam, supaya memecah nilai besar tidak menghindari orang kedua. */
create or replace function public.sp_acc_policy(p_kind text, p_amount numeric, p_day numeric default 0) returns table(need smallint, senior boolean)
language sql stable set search_path = public, pg_temp as $$
  select case when greatest(p_amount, p_day) >= s.second_approval_from then 2 else 1 end::smallint,
         p_kind in ('SALDO_AWAL','BUKA_PERIODE','SETELAN','ATURAN_ASURANSI') or greatest(p_amount, p_day) >= s.second_approval_from
  from public.sp_acc_settings s
$$;
create or replace function public.sp_acc_day_total(p_actor uuid, p_kind text) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select case when p_kind in ('BEBAN','BAYAR','JURNAL') then coalesce((select sum(amount) from public.sp_acc_requests where created_by = p_actor and kind in ('BEBAN','BAYAR','JURNAL') and status in ('MENUNGGU','SELESAI') and created_at > now() - interval '24 hours'), 0) else 0 end
$$;

create or replace function public.sp_acc_check_settings(p jsonb) returns void
language plpgsql stable set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_check_payload('SETELAN', p);
  if p = '{}'::jsonb then raise exception 'ACC_INPUT_INVALID'; end if;
  if p ? 'books_start' then
    if exists (select 1 from public.sp_acc_journals) then raise exception 'ACC_BOOKS_STARTED'; end if;
    if coalesce(p->>'books_start','') !~ '^20\d\d-(0[1-9]|1[0-2])-01$' then raise exception 'ACC_DATE_INVALID'; end if;
  end if;
  if (p ? 'second_approval_from' and public.sp_acc_num(p,'second_approval_from') not between 1000000 and 100000000) or (p ? 'direct_bank_limit' and public.sp_acc_num(p,'direct_bank_limit') > 1000000)
    or (p ? 'direct_bank_monthly' and public.sp_acc_num(p,'direct_bank_monthly') > 20000000) or (p ? 'clearing_alert_days' and public.sp_acc_num(p,'clearing_alert_days') not in (1,2,3,4,5,6,7,10,14,21,30)) then raise exception 'ACC_AMOUNT_INVALID'; end if;
end $$;

create or replace function public.sp_acc_check_terms(p jsonb) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_check_payload('ATURAN_ASURANSI', p);
  if not exists (select 1 from public.sp_insurers where id = (p->>'insurer_id')::uuid) then raise exception 'ACC_NOT_FOUND'; end if;
  if coalesce(p->>'premium_to','') not in ('SUREPATH','INSURER') or coalesce(p->>'commission_mode','') not in ('DIPOTONG','TERPISAH') or public.sp_acc_num(p,'remit_days') > 90 or public.sp_acc_num(p,'commission_days') > 180
    or public.sp_acc_num(p,'remit_days') <> trunc(public.sp_acc_num(p,'remit_days')) or public.sp_acc_num(p,'commission_days') <> trunc(public.sp_acc_num(p,'commission_days'))
    or public.sp_acc_num(p,'pph23_rate') > 0.2 or public.sp_acc_num(p,'vat_rate') > 0.2 then raise exception 'ACC_INPUT_INVALID'; end if;
end $$;

/* Pratinjau: susunan jurnal dan aturan persetujuannya, tanpa menulis apa pun. */
create or replace function public.sp_acc_api_preview(p_actor uuid, p_kind text, p_date date, p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lines jsonb; r record; v_amt numeric;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  v_lines := public.sp_acc_build(p_kind, p_date, p_payload);
  v_amt := public.sp_acc_request_amount(p_kind, p_payload, v_lines);
  select * into r from public.sp_acc_policy(p_kind, v_amt, v_amt + public.sp_acc_day_total(p_actor, p_kind));
  return jsonb_build_object('lines', v_lines, 'amount', v_amt, 'need_approvals', r.need, 'need_senior', r.senior and public.sp_acc_level(p_actor) < 4, 'need_document', p_kind in ('BEBAN','BAYAR') and v_amt >= 1000000);
end $$;

create or replace function public.sp_acc_api_request(p_actor uuid, p_kind text, p_date date, p_memo text, p_payload jsonb, p_client_key text, p_document_path text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_lines jsonb; v_amt numeric; r record; v_hash text; v_month date; v_old public.sp_acc_requests%rowtype; v_senior boolean;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform public.sp_acc_lock();
  select * into v_old from public.sp_acc_requests where created_by = p_actor and client_key = p_client_key;
  if v_old.id is not null then
    if v_old.kind = p_kind and v_old.payload = p_payload and v_old.event_date = p_date then return v_old.id; end if;
    raise exception 'ACC_EVENT_CONFLICT';
  end if;
  if p_date is null or p_date > public.sp_acc_today() or p_date < (select books_start from public.sp_acc_settings) and p_kind not in ('SETELAN','BUKA_PERIODE','ATURAN_ASURANSI','BATAL_MUTASI') then raise exception 'ACC_DATE_INVALID'; end if;
  perform public.sp_acc_check_payload(p_kind, p_payload);
  if p_kind = 'BUKA_PERIODE' then
    v_month := (p_payload->>'month')::date;
    if v_month is null or public.sp_acc_period_open(v_month) then raise exception 'ACC_STATE'; end if;
  elsif p_kind = 'SETELAN' then perform public.sp_acc_check_settings(p_payload);
  elsif p_kind = 'ATURAN_ASURANSI' then perform public.sp_acc_check_terms(p_payload);
  elsif p_kind = 'BATAL_MUTASI' then perform public.sp_acc_check_void((p_payload->>'statement_id')::uuid);
  elsif p_kind = 'SALDO_AWAL' and exists (select 1 from public.sp_acc_journals j where j.kind = 'SALDO_AWAL' and not exists (select 1 from public.sp_acc_journals x where x.reversal_of = j.id)) then raise exception 'ACC_OPENING_EXISTS';
  end if;
  v_lines := public.sp_acc_build(p_kind, p_date, p_payload);
  v_amt := public.sp_acc_request_amount(p_kind, p_payload, v_lines);
  if p_kind not in ('BUKA_PERIODE','SETELAN','ATURAN_ASURANSI','BATAL_MUTASI','KEJADIAN') and v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
  if p_kind in ('BEBAN','BAYAR') and v_amt >= 1000000 and p_document_path is null then raise exception 'ACC_DOCUMENT_REQUIRED'; end if;
  -- Hal yang sama tidak boleh ada di dua permintaan yang sama-sama menunggu.
  if p_kind in ('SETORAN','KOMISI_MASUK') and exists (
    select 1 from public.sp_acc_requests q, jsonb_array_elements_text(q.payload->'order_ids') o
     where q.status = 'MENUNGGU' and q.kind in ('SETORAN','KOMISI_MASUK') and (q.kind = p_kind or coalesce((q.payload->>'offset_commission')::boolean,false) or coalesce((p_payload->>'offset_commission')::boolean,false))
       and o in (select jsonb_array_elements_text(p_payload->'order_ids'))) then raise exception 'ACC_ORDER_PENDING'; end if;
  if exists (select 1 from public.sp_acc_requests q where q.status = 'MENUNGGU' and q.kind = p_kind and (
      (p_kind in ('SETELAN','SALDO_AWAL')) or (p_kind = 'PEMBALIK' and q.payload->>'journal_id' = p_payload->>'journal_id') or (p_kind = 'KEJADIAN' and q.payload->>'event_id' = p_payload->>'event_id')
      or (p_kind = 'BATAL_MUTASI' and q.payload->>'statement_id' = p_payload->>'statement_id') or (p_kind = 'ATURAN_ASURANSI' and q.payload->>'insurer_id' = p_payload->>'insurer_id'))) then raise exception 'ACC_ORDER_PENDING'; end if;
  select * into r from public.sp_acc_policy(p_kind, v_amt, v_amt + public.sp_acc_day_total(p_actor, p_kind));
  -- Yang wajib melibatkan senior sudah terpenuhi bila seniornya sendiri yang mencatat: orang lain tetap harus menyetujui.
  v_senior := r.senior and public.sp_acc_level(p_actor) < 4;
  -- Jangan menerima permintaan yang tidak mungkin disetujui dengan orang yang ada sekarang.
  if (select count(*) from public.sp_users where id <> p_actor and role in ('MASTER_ADMIN','ADMIN','FINANCE_MANAGER','FINANCE_DIRECTOR') and public.sp_acc_level(id) >= 3) < r.need
     or (v_senior and not exists (select 1 from public.sp_users where id <> p_actor and role in ('MASTER_ADMIN','FINANCE_DIRECTOR') and public.sp_acc_level(id) = 4)) then raise exception 'ACC_NO_APPROVER'; end if;
  v_hash := public.sp_acc_sha(jsonb_build_array(p_kind, p_date::text, btrim(p_memo), p_payload, v_lines, p_document_path)::text);
  insert into public.sp_acc_requests(kind, event_date, memo, amount, payload, lines, content_hash, need_approvals, need_senior, document_path, client_key, created_by)
  values (p_kind, p_date, btrim(p_memo), v_amt, p_payload, v_lines, v_hash, r.need, v_senior, p_document_path, p_client_key, p_actor) returning id into v_id;
  insert into public.sp_acc_refs(id, label) select distinct public.sp_acc_ref_id(l->>'ref'), btrim(l->>'ref') from jsonb_array_elements(case when jsonb_typeof(p_payload->'lines') = 'array' then p_payload->'lines' else '[]'::jsonb end) l where jsonb_typeof(l->'ref') = 'string' and btrim(l->>'ref') <> '' on conflict (id) do nothing;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DIBUAT', 'permintaan', v_id::text, jsonb_build_object('kind', p_kind, 'amount', v_amt, 'hash', v_hash));
  return v_id;
end $$;

create or replace function public.sp_acc_api_cancel_request(p_actor uuid, p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.sp_acc_requests%rowtype;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform public.sp_acc_lock();
  select * into q from public.sp_acc_requests where id = p_request for update;
  if q.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if q.status <> 'MENUNGGU' then raise exception 'ACC_STATE'; end if;
  if q.created_by <> p_actor then raise exception 'ACC_FORBIDDEN'; end if;
  update public.sp_acc_requests set status = 'DIBATALKAN', decided_at = now() where id = q.id;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DIBATALKAN', 'permintaan', q.id::text);
end $$;

/* Menjalankan permintaan yang sudah lengkap persetujuannya. */
create or replace function public.sp_acc_apply(p_request uuid, p_actor uuid, p_by uuid[]) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.sp_acc_requests%rowtype; e public.sp_acc_events%rowtype; r record; v_lines jsonb; v_journal uuid; v_old jsonb;
begin
  select * into q from public.sp_acc_requests where id = p_request;
  if q.kind = 'BUKA_PERIODE' then
    update public.sp_acc_periods set status = 'TERBUKA', changed_by = p_actor, changed_at = now() where month >= date_trunc('month', (q.payload->>'month')::date)::date and status = 'DITUTUP';
    perform public.sp_acc_log(p_actor, 'PERIODE_DIBUKA', 'periode', to_char((q.payload->>'month')::date, 'YYYY-MM'), jsonb_build_object('permintaan', q.id));
    return null;
  elsif q.kind = 'SETELAN' then
    perform public.sp_acc_check_settings(q.payload);
    select to_jsonb(s) into v_old from public.sp_acc_settings s;
    update public.sp_acc_settings set
      books_start = coalesce((q.payload->>'books_start')::date, books_start), second_approval_from = coalesce((q.payload->>'second_approval_from')::numeric, second_approval_from),
      direct_bank_limit = coalesce((q.payload->>'direct_bank_limit')::numeric, direct_bank_limit), direct_bank_monthly = coalesce((q.payload->>'direct_bank_monthly')::numeric, direct_bank_monthly),
      clearing_alert_days = coalesce((q.payload->>'clearing_alert_days')::int, clearing_alert_days), ai_grouping = coalesce((q.payload->>'ai_grouping')::boolean, ai_grouping), updated_by = p_actor, updated_at = now();
    if q.payload ? 'books_start' then perform public.sp_acc_reopen_before_books(); end if;
    perform public.sp_acc_log(p_actor, 'SETELAN_DIUBAH', 'setelan', q.id::text, jsonb_build_object('baru', q.payload, 'lama', (select jsonb_object_agg(k, v_old->k) from jsonb_object_keys(q.payload) k)));
    return null;
  elsif q.kind = 'ATURAN_ASURANSI' then
    perform public.sp_acc_check_terms(q.payload);
    insert into public.sp_acc_insurer_terms(insurer_id, premium_to, commission_mode, remit_days, commission_days, pph23_rate, vat_rate, updated_by)
    values ((q.payload->>'insurer_id')::uuid, q.payload->>'premium_to', q.payload->>'commission_mode', nullif(public.sp_acc_num(q.payload,'remit_days'),0)::int, nullif(public.sp_acc_num(q.payload,'commission_days'),0)::int, coalesce((q.payload->>'pph23_rate')::numeric,0), coalesce((q.payload->>'vat_rate')::numeric,0), p_actor)
    on conflict (insurer_id) do update set premium_to = excluded.premium_to, commission_mode = excluded.commission_mode, remit_days = excluded.remit_days, commission_days = excluded.commission_days,
      pph23_rate = excluded.pph23_rate, vat_rate = excluded.vat_rate, updated_by = excluded.updated_by, updated_at = now();
    perform public.sp_acc_log(p_actor, 'ATURAN_ASURANSI_DIUBAH', 'asuransi', q.payload->>'insurer_id', q.payload);
    return null;
  elsif q.kind = 'BATAL_MUTASI' then
    perform public.sp_acc_void_statement(p_actor, (q.payload->>'statement_id')::uuid);
    return null;
  end if;

  -- Disusun ulang dari buku saat ini. Beda dari yang disetujui = tolak, jangan bukukan.
  v_lines := public.sp_acc_build(q.kind, q.event_date, q.payload);
  if public.sp_acc_sha(jsonb_build_array(q.kind, q.event_date::text, q.memo, q.payload, v_lines, q.document_path)::text) <> q.content_hash then raise exception 'ACC_CHANGED'; end if;
  if q.kind = 'KEJADIAN' then
    select * into e from public.sp_acc_events where id = (q.payload->>'event_id')::uuid for update;
    if q.payload->>'action' = 'BALIK_POLIS' then
      for r in select id from public.sp_acc_journals where source_type in ('POLICY_EARNED','COMMISSION_DUE') and source_id = e.source_id order by chain_no loop
        v_journal := coalesce(public.sp_acc_reverse(r.id, q.event_date, 'Polis dibatalkan: ' || q.memo), v_journal);
      end loop;
    elsif q.payload->>'action' = 'ISI_KOMISI' then
      v_journal := public.sp_acc_post('MANUAL', 'COMMISSION_DUE', e.source_id, q.event_date, q.memo, v_lines, q.created_by, p_by);
    elsif q.payload->>'action' = 'JURNAL_KHUSUS' then
      v_journal := public.sp_acc_post('MANUAL', 'REQUEST', q.id::text, q.event_date, q.memo, v_lines, q.created_by, p_by);
    end if;
    update public.sp_acc_events set status = case when q.payload->>'action' in ('BALIK_POLIS','ISI_KOMISI') then 'DIBUKUKAN' else 'SELESAI_MANUAL' end, journal_id = v_journal, processed_at = now() where id = e.id;
    perform public.sp_acc_log(p_actor, 'KEJADIAN_DISELESAIKAN', 'kejadian', e.id::text, jsonb_build_object('jalan', q.payload->>'action', 'permintaan', q.id));
    return v_journal;
  end if;
  return public.sp_acc_post(case q.kind when 'PEMBALIK' then 'PEMBALIK' when 'SALDO_AWAL' then 'SALDO_AWAL' else 'MANUAL' end, case q.kind when 'PEMBALIK' then 'REVERSAL' else 'REQUEST' end,
    case q.kind when 'PEMBALIK' then q.payload->>'journal_id' else q.id::text end, q.event_date, q.memo, v_lines, q.created_by, p_by, case q.kind when 'PEMBALIK' then (q.payload->>'journal_id')::uuid end);
end $$;

/* Setuju atau tolak. p_hash = sidik jari isi yang dilihat penyetuju di layarnya. */
create or replace function public.sp_acc_api_decide(p_actor uuid, p_request uuid, p_decision text, p_note text, p_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.sp_acc_requests%rowtype; v_role text; v_n int; v_senior boolean; v_journal uuid; v_by uuid[];
begin
  v_role := public.sp_acc_require(p_actor, 'SETUJU');
  perform public.sp_acc_lock();
  select * into q from public.sp_acc_requests where id = p_request for update;
  if q.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if q.status <> 'MENUNGGU' then raise exception 'ACC_STATE'; end if;
  if p_decision not in ('SETUJU','TOLAK') then raise exception 'ACC_INPUT_INVALID'; end if;
  if q.created_by = p_actor then raise exception 'ACC_SELF_APPROVAL'; end if;
  if p_hash is distinct from q.content_hash then raise exception 'ACC_CHANGED'; end if;
  if exists (select 1 from public.sp_acc_approvals where request_id = q.id and actor = p_actor) then raise exception 'ACC_ALREADY_DECIDED'; end if;
  if p_decision = 'TOLAK' and length(btrim(coalesce(p_note,''))) < 5 then raise exception 'ACC_REASON_REQUIRED'; end if;
  insert into public.sp_acc_approvals(request_id, actor, decision, actor_role, note, content_hash) values (q.id, p_actor, p_decision, v_role, nullif(left(btrim(coalesce(p_note,'')),300),''), q.content_hash);
  if p_decision = 'TOLAK' then
    update public.sp_acc_requests set status = 'DITOLAK', decided_at = now() where id = q.id;
    perform public.sp_acc_log(p_actor, 'PERMINTAAN_DITOLAK', 'permintaan', q.id::text, jsonb_build_object('note', left(btrim(p_note),300)));
    return jsonb_build_object('status', 'DITOLAK');
  end if;
  -- Hanya persetujuan orang yang SEKARANG masih berwenang yang dihitung.
  select count(*), coalesce(bool_or(public.sp_acc_level(actor) = 4), false), array_agg(actor order by at) into v_n, v_senior, v_by from public.sp_acc_approvals where request_id = q.id and decision = 'SETUJU' and public.sp_acc_level(actor) >= 3;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DISETUJUI', 'permintaan', q.id::text, jsonb_build_object('hash', q.content_hash, 'ke', v_n));
  if v_n < q.need_approvals or (q.need_senior and not v_senior) then
    return jsonb_build_object('status', 'MENUNGGU', 'approvals', v_n, 'need', q.need_approvals, 'need_senior', q.need_senior and not v_senior);
  end if;
  v_journal := public.sp_acc_apply(q.id, p_actor, v_by);
  update public.sp_acc_requests set status = 'SELESAI', decided_at = now(), journal_id = v_journal where id = q.id;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_SELESAI', 'permintaan', q.id::text, jsonb_build_object('jurnal', v_journal));
  if q.kind in ('SETELAN','BUKA_PERIODE','ATURAN_ASURANSI') then
    insert into public.sp_admin_notifications(type, title, body, metadata) values ('SYSTEM', 'Aturan pembukuan diubah', left(q.memo, 200), jsonb_build_object('area','keuangan','kind', q.kind));
  end if;
  return jsonb_build_object('status', 'SELESAI', 'journal_id', v_journal);
end $$;

/* Siapa yang boleh menyentuh buku. Hanya Master Admin, dan tidak untuk dirinya sendiri. */
create or replace function public.sp_acc_api_set_person(p_actor uuid, p_user uuid, p_level text, p_active boolean) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare u public.sp_users%rowtype;
begin
  if public.sp_acc_require(p_actor, 'ATUR') <> 'MASTER_ADMIN' then raise exception 'ACC_FORBIDDEN'; end if;
  perform public.sp_acc_lock();
  select * into u from public.sp_users where id = p_user;
  if u.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if p_user = p_actor or u.role not in ('ADMIN','FINANCE','FINANCE_MANAGER','FINANCE_DIRECTOR') or p_level not in ('LIHAT','BUAT','SETUJU','SENIOR') then raise exception 'ACC_INPUT_INVALID'; end if;
  insert into public.sp_acc_people(user_id, level, active, changed_by) values (p_user, p_level, coalesce(p_active, true), p_actor)
  on conflict (user_id) do update set level = excluded.level, active = excluded.active, changed_by = excluded.changed_by, changed_at = now();
  perform public.sp_acc_log(p_actor, 'ORANG_DIATUR', 'orang', p_user::text, jsonb_build_object('tingkat', p_level, 'aktif', coalesce(p_active, true)));
  insert into public.sp_admin_notifications(type, title, body, metadata) values ('SYSTEM', 'Akses pembukuan diubah', format('Akses %s diubah oleh Master Admin.', u.name), jsonb_build_object('area','keuangan'));
end $$;

select public.sp_acc_lock_down();
