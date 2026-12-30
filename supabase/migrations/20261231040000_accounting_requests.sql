-- 20261231040000_accounting_requests.sql
-- Pembukuan SurePath, bagian 4: permintaan dan persetujuan.
--
-- Semua yang dicatat orang (beban, setoran ke asuransi, komisi masuk, jurnal,
-- saldo awal, pembalik, buka periode, ubah setelan) lewat permintaan yang
-- disetujui ORANG LAIN. Isi yang disetujui terkunci sidik jarinya: bila susunan
-- jurnalnya berubah sebelum disetujui, persetujuannya ditolak.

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

create table if not exists public.sp_acc_requests (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity unique,
  kind text not null check (kind in ('JURNAL','SALDO_AWAL','BEBAN','BAYAR','PENDAPATAN_LAIN','SETORAN','KOMISI_MASUK','PEMBALIK','BUKA_PERIODE','SETELAN')),
  status text not null default 'MENUNGGU' check (status in ('MENUNGGU','DITOLAK','DIBATALKAN','SELESAI')),
  event_date date not null,
  memo text not null check (length(btrim(memo)) between 3 and 300),
  amount numeric(18,2) not null default 0 check (amount >= 0),
  payload jsonb not null,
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

/* Sisa per order di akun titipan/piutang, dihitung dari buku, bukan dari layar. */
create or replace function public.sp_acc_open_orders(p_account text, p_insurer uuid default null) returns table(order_id uuid, insurer_id uuid, open_amount numeric, since date)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.order_id, l.insurer_id, sum(case when a.kind = 'ASET' then l.debit - l.credit else l.credit - l.debit end), min(j.event_date)
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_acc_accounts a on a.code = l.account_code
  where l.account_code = p_account and l.order_id is not null and l.insurer_id is not null and (p_insurer is null or l.insurer_id = p_insurer)
  group by l.order_id, l.insurer_id
  having sum(l.debit - l.credit) <> 0
$$;

-- ── Menyusun jurnal dari permintaan ─────────────────────────────────────────
create or replace function public.sp_acc_build(p_kind text, p_date date, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lines jsonb := '[]'::jsonb; v jsonb; x jsonb; v_amt numeric; v_tax numeric; v_pph numeric; v_vat numeric; v_acc public.sp_acc_accounts%rowtype;
  v_ins uuid; v_ids uuid[]; v_n int; v_total numeric := 0; v_com numeric := 0; r record; j public.sp_acc_journals%rowtype; v_offset boolean; v_code text;
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'ACC_INPUT_INVALID'; end if;
  if p_kind in ('JURNAL','SALDO_AWAL') then
    if jsonb_typeof(p->'lines') is distinct from 'array' or jsonb_array_length(p->'lines') not between 2 and 60 then raise exception 'ACC_LINES_INVALID'; end if;
    if p_kind = 'SALDO_AWAL' and p_date <> (select books_start from public.sp_acc_settings) then raise exception 'ACC_DATE_INVALID'; end if;
    for v in select value from jsonb_array_elements(p->'lines') loop
      select * into v_acc from public.sp_acc_accounts where code = v->>'a';
      if v_acc.code is null or not v_acc.active then raise exception 'ACC_ACCOUNT_INVALID'; end if;
      if p_kind = 'JURNAL' and not v_acc.allow_manual then raise exception 'ACC_ACCOUNT_LOCKED'; end if;
      x := case when v ? 'insurer_id' and jsonb_typeof(v->'insurer_id') = 'string' then jsonb_build_object('insurer_id', (v->>'insurer_id')::uuid) else '{}'::jsonb end;
      v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l(v_acc.code, public.sp_acc_num(v,'d'), public.sp_acc_num(v,'c'), x));
    end loop;

  elsif p_kind = 'BEBAN' then
    select * into v_acc from public.sp_acc_accounts where code = p->>'account' and active;
    if v_acc.code is null or not (v_acc.section in ('BEBAN_OPERASIONAL','BEBAN_LAIN','ASET_TETAP') or v_acc.code in ('1320','5140','5160','8110')) then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    v_amt := public.sp_acc_num(p,'amount'); v_tax := public.sp_acc_num(p,'withheld');
    if v_amt <= 0 or v_tax >= v_amt then raise exception 'ACC_AMOUNT_INVALID'; end if;
    if v_tax > 0 and coalesce(p->>'withheld_account','') not in ('2310','2320') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    v_lines := public.sp_acc_pack(public.sp_acc_l(v_acc.code, v_amt, 0), public.sp_acc_l(p->>'withheld_account', 0, v_tax),
      public.sp_acc_l(case when (p->>'paid')::boolean then '1190' else '2210' end, 0, v_amt - v_tax));

  elsif p_kind = 'BAYAR' then
    v_code := p->>'account'; v_amt := public.sp_acc_num(p,'amount');
    if v_code is null or v_code not in ('2210','2410','2160','2510','2310','2320','2330','2390') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    v_lines := public.sp_acc_pack(public.sp_acc_l(v_code, v_amt, 0), public.sp_acc_l('1190', 0, v_amt));

  elsif p_kind = 'PENDAPATAN_LAIN' then
    v_code := p->>'account'; v_amt := public.sp_acc_num(p,'amount');
    if v_code is null or v_code not in ('4120','4910','4990') then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    v_lines := public.sp_acc_pack(public.sp_acc_l(case when (p->>'received')::boolean then '1140' else '1290' end, v_amt, 0), public.sp_acc_l(v_code, 0, v_amt));

  elsif p_kind in ('SETORAN','KOMISI_MASUK') then
    -- Klien hanya menyebut order mana. Nilainya selalu dibaca dari buku.
    v_ins := (p->>'insurer_id')::uuid;
    if v_ins is null or jsonb_typeof(p->'order_ids') is distinct from 'array' or jsonb_array_length(p->'order_ids') not between 1 and 500 then raise exception 'ACC_INPUT_INVALID'; end if;
    select array_agg(distinct value::uuid) into v_ids from jsonb_array_elements_text(p->'order_ids');
    v_pph := public.sp_acc_num(p,'pph23'); v_vat := public.sp_acc_num(p,'vat'); v_offset := coalesce((p->>'offset_commission')::boolean, false);
    if p_kind = 'SETORAN' then
      select count(*) into v_n from public.sp_acc_open_orders('2120', v_ins) o where o.order_id = any(v_ids) and o.open_amount > 0;
      if v_n <> cardinality(v_ids) then raise exception 'ACC_ORDER_NOT_OPEN'; end if;
      for r in select * from public.sp_acc_open_orders('2120', v_ins) o where o.order_id = any(v_ids) order by o.order_id loop
        v_total := v_total + r.open_amount;
        v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('2120', r.open_amount, 0, jsonb_build_object('insurer_id', v_ins, 'order_id', r.order_id)));
      end loop;
    end if;
    if p_kind = 'KOMISI_MASUK' or v_offset then
      select count(*) into v_n from public.sp_acc_open_orders('1210', v_ins) o where o.order_id = any(v_ids) and o.open_amount > 0;
      if v_n <> cardinality(v_ids) then raise exception 'ACC_ORDER_NOT_OPEN'; end if;
      for r in select * from public.sp_acc_open_orders('1210', v_ins) o where o.order_id = any(v_ids) order by o.order_id loop
        v_com := v_com + r.open_amount;
        v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1210', 0, r.open_amount, jsonb_build_object('insurer_id', v_ins, 'order_id', r.order_id)));
      end loop;
    elsif v_pph + v_vat > 0 then raise exception 'ACC_AMOUNT_INVALID';
    end if;
    if v_pph + v_vat >= greatest(v_com, 0.01) and v_pph + v_vat > 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
    x := jsonb_build_object('insurer_id', v_ins);
    v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1310', v_pph, 0, x), public.sp_acc_l('5150', v_vat, 0, x));
    if p_kind = 'SETORAN' then
      v_amt := v_total - v_com + v_pph + v_vat;
      if v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
      v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1190', 0, v_amt, x));
    else v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l('1140', v_com - v_pph - v_vat, 0, x)); end if;

  elsif p_kind = 'PEMBALIK' then
    select * into j from public.sp_acc_journals where id = (p->>'journal_id')::uuid;
    if j.id is null then raise exception 'ACC_NOT_FOUND'; end if;
    if p_date < j.event_date then raise exception 'ACC_DATE_INVALID'; end if;
    if j.kind = 'PEMBALIK' or exists (select 1 from public.sp_acc_journals where reversal_of = j.id) then raise exception 'ACC_ALREADY_REVERSED'; end if;
    -- Jurnal yang mencerminkan dompet, koin, atau mutasi bank dikoreksi di sumbernya.
    if j.source_type in ('AGENT_WALLET','COIN','AGENT_PAID_OUT') or j.kind = 'BANK' then raise exception 'ACC_REVERSE_AT_SOURCE'; end if;
    if exists (select 1 from public.sp_acc_lines l join public.sp_acc_match_items m on m.ledger_line_id = l.id join public.sp_acc_matches b on b.id = m.match_id and b.state = 'AKTIF' where l.journal_id = j.id) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', account_code, 'd', credit, 'c', debit, 'insurer_id', insurer_id, 'order_id', order_id, 'agent_id', agent_id, 'product_type', product_type, 'tag', tag)) order by line_no) into v_lines
      from public.sp_acc_lines where journal_id = j.id;
  else return '[]'::jsonb;
  end if;

  if (select sum(coalesce((l->>'d')::numeric,0)) - sum(coalesce((l->>'c')::numeric,0)) from jsonb_array_elements(v_lines) l) <> 0 then raise exception 'ACC_UNBALANCED'; end if;
  return v_lines;
end $$;

create or replace function public.sp_acc_lines_total(p jsonb) returns numeric
language sql immutable set search_path = '' as $$ select coalesce(sum(coalesce((l->>'d')::numeric,0)),0) from jsonb_array_elements(p) l $$;

/* Berapa penyetuju, dan apakah harus ada yang senior. */
create or replace function public.sp_acc_policy(p_kind text, p_amount numeric) returns table(need smallint, senior boolean)
language sql stable set search_path = public, pg_temp as $$
  select case when p_amount >= s.second_approval_from then 2 else 1 end::smallint,
         p_kind in ('SALDO_AWAL','BUKA_PERIODE','SETELAN') or p_amount >= s.second_approval_from
  from public.sp_acc_settings s
$$;

create or replace function public.sp_acc_check_settings(p jsonb) returns void
language plpgsql stable set search_path = public, pg_temp as $$
declare k text;
begin
  if p = '{}'::jsonb then raise exception 'ACC_INPUT_INVALID'; end if;
  for k in select jsonb_object_keys(p) loop
    if k not in ('books_start','second_approval_from','direct_bank_limit','clearing_alert_days','ai_grouping') then raise exception 'ACC_INPUT_INVALID'; end if;
  end loop;
  if p ? 'books_start' and exists (select 1 from public.sp_acc_journals) then raise exception 'ACC_BOOKS_STARTED'; end if;
end $$;

/* Pratinjau: susunan jurnal dan aturan persetujuannya, tanpa menulis apa pun. */
create or replace function public.sp_acc_api_preview(p_actor uuid, p_kind text, p_date date, p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lines jsonb; r record;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  v_lines := public.sp_acc_build(p_kind, p_date, p_payload);
  select * into r from public.sp_acc_policy(p_kind, public.sp_acc_lines_total(v_lines));
  return jsonb_build_object('lines', v_lines, 'amount', public.sp_acc_lines_total(v_lines), 'need_approvals', r.need, 'need_senior', r.senior);
end $$;

create or replace function public.sp_acc_api_request(p_actor uuid, p_kind text, p_date date, p_memo text, p_payload jsonb, p_client_key text, p_document_path text default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid; v_lines jsonb; v_amt numeric; r record; v_hash text; v_month date; v_old public.sp_acc_requests%rowtype;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform pg_advisory_xact_lock(hashtext('sp_acc_requests'));
  select * into v_old from public.sp_acc_requests where created_by = p_actor and client_key = p_client_key;
  if v_old.id is not null then
    if v_old.kind = p_kind and v_old.payload = p_payload and v_old.event_date = p_date then return v_old.id; end if;
    raise exception 'ACC_EVENT_CONFLICT';
  end if;
  if p_date is null or p_date > public.sp_acc_today() or p_date < (select books_start from public.sp_acc_settings) and p_kind not in ('SETELAN','BUKA_PERIODE') then raise exception 'ACC_DATE_INVALID'; end if;
  if p_kind = 'BUKA_PERIODE' then
    v_month := (p_payload->>'month')::date;
    if v_month is null or public.sp_acc_period_open(v_month) then raise exception 'ACC_STATE'; end if;
  elsif p_kind = 'SETELAN' then perform public.sp_acc_check_settings(p_payload);
  elsif p_kind = 'SALDO_AWAL' and exists (select 1 from public.sp_acc_journals j where j.kind = 'SALDO_AWAL' and not exists (select 1 from public.sp_acc_journals x where x.reversal_of = j.id)) then raise exception 'ACC_OPENING_EXISTS';
  end if;
  v_lines := public.sp_acc_build(p_kind, p_date, p_payload);
  v_amt := public.sp_acc_lines_total(v_lines);
  if p_kind not in ('BUKA_PERIODE','SETELAN') and v_amt <= 0 then raise exception 'ACC_AMOUNT_INVALID'; end if;
  -- Order yang sama tidak boleh ada di dua setoran yang sama-sama menunggu.
  if p_kind in ('SETORAN','KOMISI_MASUK') and exists (
    select 1 from public.sp_acc_requests q, jsonb_array_elements_text(q.payload->'order_ids') o
     where q.status = 'MENUNGGU' and q.kind in ('SETORAN','KOMISI_MASUK') and (q.kind = p_kind or coalesce((q.payload->>'offset_commission')::boolean,false) or coalesce((p_payload->>'offset_commission')::boolean,false))
       and o in (select jsonb_array_elements_text(p_payload->'order_ids'))) then raise exception 'ACC_ORDER_PENDING'; end if;
  if p_kind = 'PEMBALIK' and exists (select 1 from public.sp_acc_requests where status = 'MENUNGGU' and kind = 'PEMBALIK' and payload->>'journal_id' = p_payload->>'journal_id') then raise exception 'ACC_ORDER_PENDING'; end if;
  select * into r from public.sp_acc_policy(p_kind, v_amt);
  -- Jangan menerima permintaan yang tidak mungkin disetujui dengan orang yang ada sekarang.
  if (select count(*) from public.sp_users where id <> p_actor and is_suspended is not true and deletion_requested_at is null and role in ('MASTER_ADMIN','ADMIN','FINANCE_MANAGER','FINANCE_DIRECTOR')) < r.need
     or (r.senior and not exists (select 1 from public.sp_users where id <> p_actor and is_suspended is not true and deletion_requested_at is null and role in ('MASTER_ADMIN','FINANCE_DIRECTOR'))) then raise exception 'ACC_NO_APPROVER'; end if;
  v_hash := public.sp_acc_sha(jsonb_build_array(p_kind, p_date::text, btrim(p_memo), p_payload, v_lines)::text);
  insert into public.sp_acc_requests(kind, event_date, memo, amount, payload, lines, content_hash, need_approvals, need_senior, document_path, client_key, created_by)
  values (p_kind, p_date, btrim(p_memo), v_amt, p_payload, v_lines, v_hash, r.need, r.senior, p_document_path, p_client_key, p_actor) returning id into v_id;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DIBUAT', 'permintaan', v_id::text, jsonb_build_object('kind', p_kind, 'amount', v_amt, 'hash', v_hash));
  return v_id;
end $$;

create or replace function public.sp_acc_api_cancel_request(p_actor uuid, p_request uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.sp_acc_requests%rowtype;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  select * into q from public.sp_acc_requests where id = p_request for update;
  if q.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if q.status <> 'MENUNGGU' then raise exception 'ACC_STATE'; end if;
  if q.created_by <> p_actor then raise exception 'ACC_FORBIDDEN'; end if;
  update public.sp_acc_requests set status = 'DIBATALKAN', decided_at = now() where id = q.id;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DIBATALKAN', 'permintaan', q.id::text);
end $$;

/* Setuju atau tolak. p_hash = sidik jari isi yang dilihat penyetuju di layarnya. */
create or replace function public.sp_acc_api_decide(p_actor uuid, p_request uuid, p_decision text, p_note text, p_hash text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.sp_acc_requests%rowtype; v_role text; v_n int; v_senior boolean; v_lines jsonb; v_journal uuid; v_by uuid[]; v_source text;
begin
  v_role := public.sp_acc_require(p_actor, 'SETUJU');
  perform pg_advisory_xact_lock(hashtext('sp_acc_requests'));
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
  select count(*), bool_or(actor_role in ('MASTER_ADMIN','FINANCE_DIRECTOR')), array_agg(actor order by at) into v_n, v_senior, v_by from public.sp_acc_approvals where request_id = q.id and decision = 'SETUJU';
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_DISETUJUI', 'permintaan', q.id::text, jsonb_build_object('hash', q.content_hash, 'ke', v_n));
  if v_n < q.need_approvals or (q.need_senior and v_senior is not true) then
    return jsonb_build_object('status', 'MENUNGGU', 'approvals', v_n, 'need', q.need_approvals, 'need_senior', q.need_senior and v_senior is not true);
  end if;

  if q.kind = 'BUKA_PERIODE' then
    update public.sp_acc_periods set status = 'TERBUKA', changed_by = p_actor, changed_at = now() where month >= date_trunc('month', (q.payload->>'month')::date)::date and status = 'DITUTUP';
    perform public.sp_acc_log(p_actor, 'PERIODE_DIBUKA', 'periode', q.payload->>'month', jsonb_build_object('permintaan', q.id));
  elsif q.kind = 'SETELAN' then
    perform public.sp_acc_check_settings(q.payload);
    update public.sp_acc_settings set
      books_start = coalesce((q.payload->>'books_start')::date, books_start), second_approval_from = coalesce((q.payload->>'second_approval_from')::numeric, second_approval_from),
      direct_bank_limit = coalesce((q.payload->>'direct_bank_limit')::numeric, direct_bank_limit), clearing_alert_days = coalesce((q.payload->>'clearing_alert_days')::int, clearing_alert_days),
      ai_grouping = coalesce((q.payload->>'ai_grouping')::boolean, ai_grouping), updated_by = p_actor, updated_at = now();
    perform public.sp_acc_log(p_actor, 'SETELAN_DIUBAH', 'setelan', q.id::text, q.payload);
  else
    -- Disusun ulang dari buku saat ini. Beda dari yang disetujui = tolak, jangan bukukan.
    v_lines := public.sp_acc_build(q.kind, q.event_date, q.payload);
    if public.sp_acc_sha(jsonb_build_array(q.kind, q.event_date::text, q.memo, q.payload, v_lines)::text) <> q.content_hash then raise exception 'ACC_CHANGED'; end if;
    v_source := case q.kind when 'PEMBALIK' then 'REVERSAL' else 'REQUEST' end;
    v_journal := public.sp_acc_post(case q.kind when 'PEMBALIK' then 'PEMBALIK' when 'SALDO_AWAL' then 'SALDO_AWAL' else 'MANUAL' end, v_source, case q.kind when 'PEMBALIK' then q.payload->>'journal_id' else q.id::text end,
      q.event_date, q.memo, v_lines, q.created_by, v_by, case q.kind when 'PEMBALIK' then (q.payload->>'journal_id')::uuid end);
  end if;
  update public.sp_acc_requests set status = 'SELESAI', decided_at = now(), journal_id = v_journal where id = q.id;
  perform public.sp_acc_log(p_actor, 'PERMINTAAN_SELESAI', 'permintaan', q.id::text, jsonb_build_object('jurnal', v_journal));
  return jsonb_build_object('status', 'SELESAI', 'journal_id', v_journal);
end $$;

create or replace function public.sp_acc_api_set_insurer_terms(p_actor uuid, p_insurer uuid, p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  if not exists (select 1 from public.sp_insurers where id = p_insurer) then raise exception 'ACC_NOT_FOUND'; end if;
  insert into public.sp_acc_insurer_terms(insurer_id, premium_to, commission_mode, remit_days, commission_days, pph23_rate, vat_rate, updated_by)
  values (p_insurer, coalesce(p->>'premium_to','SUREPATH'), coalesce(p->>'commission_mode','TERPISAH'), (p->>'remit_days')::int, (p->>'commission_days')::int, public.sp_acc_num(p,'pph23_rate_x10000')/10000, public.sp_acc_num(p,'vat_rate_x10000')/10000, p_actor)
  on conflict (insurer_id) do update set premium_to = excluded.premium_to, commission_mode = excluded.commission_mode, remit_days = excluded.remit_days, commission_days = excluded.commission_days,
    pph23_rate = excluded.pph23_rate, vat_rate = excluded.vat_rate, updated_by = excluded.updated_by, updated_at = now();
  perform public.sp_acc_log(p_actor, 'ATURAN_ASURANSI_DIUBAH', 'asuransi', p_insurer::text, p);
end $$;

select public.sp_acc_lock_down();
