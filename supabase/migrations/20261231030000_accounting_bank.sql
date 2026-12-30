-- 20261231030000_accounting_bank.sql
-- Pembukuan SurePath, bagian 3: rekening, mutasi bank, dan pencocokan.
--
-- Saldo bank di buku HANYA bergerak dari baris mutasi bank. Pencatatan lain
-- memakai akun antara (1130, 1140, 1180, 1190); baris mutasi menutupnya.
-- Mutasi yang sama tidak bisa masuk dua kali dan satu baris tidak bisa dicocokkan
-- dua kali. Nomor rekening penuh tidak disimpan: hanya empat angka terakhir dan
-- sidik jarinya untuk mengenali berkas.

create table if not exists public.sp_acc_bank_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 3 and 80),
  bank_code text not null check (bank_code ~ '^[A-Z]{3,12}$'),
  last4 text not null check (last4 ~ '^[0-9]{4}$'),
  number_hash text not null unique check (number_hash ~ '^[a-f0-9]{64}$'),   -- berkunci rahasia server, tidak bisa ditebak balik dari database saja
  -- TITIPAN: khusus uang premi nasabah. OPERASIONAL: uang SurePath sendiri.
  purpose text not null check (purpose in ('TITIPAN','OPERASIONAL')),
  account_code text not null unique references public.sp_acc_accounts(code) on delete restrict,
  active boolean not null default true,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sp_acc_statements (
  id uuid primary key default gen_random_uuid(),
  no bigint generated always as identity unique,
  bank_account_id uuid not null references public.sp_acc_bank_accounts(id) on delete restrict,
  file_name text not null check (length(file_name) between 3 and 160),
  file_path text not null,
  file_sha256 text not null check (file_sha256 ~ '^[a-f0-9]{64}$'),
  format text not null check (format ~ '^[A-Z0-9_]{3,40}$'),
  period_from date not null,
  period_to date not null,
  opening numeric(18,2) not null,
  closing numeric(18,2) not null,
  line_count integer not null check (line_count >= 0),
  new_count integer not null check (new_count >= 0),
  uploaded_by uuid not null,
  uploaded_at timestamptz not null default now(),
  -- Orang kedua membuka berkas aslinya dan memastikan isinya. Bulan tidak bisa ditutup sebelum ini.
  confirmed_by uuid,
  confirmed_at timestamptz,
  voided_by uuid,
  voided_at timestamptz,
  check (period_to >= period_from),
  check ((confirmed_by is null) = (confirmed_at is null) and confirmed_by is distinct from uploaded_by),
  check ((voided_by is null) = (voided_at is null))
);
create unique index if not exists sp_acc_statements_file_uq on public.sp_acc_statements(bank_account_id, file_sha256) where voided_at is null;

create table if not exists public.sp_acc_statement_lines (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.sp_acc_statements(id) on delete restrict,
  bank_account_id uuid not null references public.sp_acc_bank_accounts(id) on delete restrict,
  seq bigint generated always as identity unique,
  date date not null,
  description text not null check (length(description) between 1 and 500),
  reference text check (reference is null or length(reference) <= 120),
  amount numeric(18,2) not null check (amount <> 0),   -- plus = masuk, minus = keluar
  balance numeric(18,2),
  fingerprint text not null,
  category text not null default 'LAIN' check (category ~ '^[A-Z_]{3,30}$'),
  suggestion jsonb,
  -- BARU: tidak ada tebakan. SARAN: ada tebakan, menunggu orang. DITAHAN: dibukukan sebagai belum dikenali. COCOK: selesai.
  -- BATAL: berkasnya salah unggah dan dibatalkan dua orang.
  status text not null default 'BARU' check (status in ('BARU','SARAN','DITAHAN','COCOK','BATAL'))
);
create unique index if not exists sp_acc_statement_lines_uq on public.sp_acc_statement_lines(bank_account_id, fingerprint) where status <> 'BATAL';
create index if not exists sp_acc_statement_lines_status_idx on public.sp_acc_statement_lines(status, date);

create table if not exists public.sp_acc_matches (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.sp_acc_statement_lines(id) on delete restrict,
  action text not null check (action in ('PASANGKAN','BIAYA_BANK','BUNGA','PAJAK_BUNGA','PINDAH','TAHAN')),
  state text not null default 'AKTIF' check (state in ('AKTIF','DIBATALKAN')),
  journal_id uuid not null references public.sp_acc_journals(id) on delete restrict,
  score smallint check (score between 0 and 100),
  decided_by uuid not null,
  decided_at timestamptz not null default now(),
  undone_by uuid,
  undone_at timestamptz,
  undo_reason text,
  undo_journal_id uuid references public.sp_acc_journals(id) on delete restrict
);
-- Satu baris mutasi, satu pencocokan aktif. Dijaga database, bukan layar.
create unique index if not exists sp_acc_matches_active_uq on public.sp_acc_matches(line_id) where state = 'AKTIF';

create table if not exists public.sp_acc_match_items (
  match_id uuid not null references public.sp_acc_matches(id) on delete restrict,
  ledger_line_id uuid not null references public.sp_acc_lines(id) on delete restrict,
  amount numeric(18,2) not null check (amount > 0),
  primary key (match_id, ledger_line_id)
);
create index if not exists sp_acc_match_items_line_idx on public.sp_acc_match_items(ledger_line_id);

-- Isi mutasi asli tidak bisa diubah; hanya kelompok, saran, dan statusnya.
create or replace function public.sp_acc_statement_lines_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' or old.status = 'BATAL' then raise exception 'ACC_IMMUTABLE'; end if;
  if (to_jsonb(new) - 'category' - 'suggestion' - 'status') <> (to_jsonb(old) - 'category' - 'suggestion' - 'status') then raise exception 'ACC_IMMUTABLE'; end if;
  return new;
end $$;
-- Berkas mutasi: hanya pemastian dan pembatalan yang bisa ditambahkan, masing-masing sekali.
create or replace function public.sp_acc_statements_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' or old.voided_at is not null then raise exception 'ACC_IMMUTABLE'; end if;
  if (to_jsonb(new) - 'confirmed_by' - 'confirmed_at' - 'voided_by' - 'voided_at') <> (to_jsonb(old) - 'confirmed_by' - 'confirmed_at' - 'voided_by' - 'voided_at') then raise exception 'ACC_IMMUTABLE'; end if;
  if old.confirmed_at is not null and (new.confirmed_at, new.confirmed_by) is distinct from (old.confirmed_at, old.confirmed_by) then raise exception 'ACC_IMMUTABLE'; end if;
  return new;
end $$;
create or replace function public.sp_acc_matches_guard() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if tg_op <> 'UPDATE' or old.state <> 'AKTIF' or new.state <> 'DIBATALKAN' or new.line_id <> old.line_id or new.journal_id <> old.journal_id or new.decided_by <> old.decided_by then raise exception 'ACC_IMMUTABLE'; end if;
  return new;
end $$;
do $$
declare r record;
begin
  for r in select * from (values ('sp_acc_statements','sp_acc_statements_guard'),('sp_acc_statement_lines','sp_acc_statement_lines_guard'),('sp_acc_matches','sp_acc_matches_guard'),('sp_acc_match_items','sp_acc_no_change')) x(t, f) loop
    execute format('drop trigger if exists %I on public.%I', r.t||'_kunci', r.t);
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.%I()', r.t||'_kunci', r.t, r.f);
    execute format('drop trigger if exists %I on public.%I', r.t||'_kunci_truncate', r.t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.sp_acc_no_change()', r.t||'_kunci_truncate', r.t);
  end loop;
end $$;

create or replace function public.sp_acc_api_add_bank_account(p_actor uuid, p_name text, p_bank_code text, p_last4 text, p_number_hash text, p_purpose text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_code text; v_id uuid;
begin
  perform public.sp_acc_require(p_actor, 'ATUR');
  perform public.sp_acc_lock();
  if exists (select 1 from public.sp_acc_bank_accounts where number_hash = p_number_hash or (bank_code = p_bank_code and last4 = p_last4)) then raise exception 'ACC_BANK_EXISTS'; end if;
  select lpad((coalesce(max(code::int), 1110) + 1)::text, 4, '0') into v_code from public.sp_acc_accounts where code between '1111' and '1129';
  if v_code > '1129' then raise exception 'ACC_BANK_LIMIT'; end if;
  insert into public.sp_acc_accounts(code, name, kind, section, allow_manual, note) values (v_code, format('Bank %s, %s %s', btrim(p_name), p_bank_code, p_last4), 'ASET', 'KAS', false, 'Bergerak hanya dari mutasi bank.');
  insert into public.sp_acc_bank_accounts(name, bank_code, last4, number_hash, purpose, account_code, created_by) values (btrim(p_name), p_bank_code, p_last4, p_number_hash, p_purpose, v_code, p_actor) returning id into v_id;
  perform public.sp_acc_log(p_actor, 'REKENING_DITAMBAH', 'rekening', v_id::text, jsonb_build_object('bank', p_bank_code, 'last4', p_last4, 'akun', v_code));
  return v_id;
end $$;

/* Mutasi terakhir yang masih berlaku untuk satu rekening. */
create or replace function public.sp_acc_last_statement(p_bank uuid) returns public.sp_acc_statements
language sql stable security definer set search_path = public, pg_temp as $$
  select * from public.sp_acc_statements where bank_account_id = p_bank and voided_at is null order by no desc limit 1
$$;
/* Tanggal mulai paling lambat untuk berkas berikutnya. Berkas yang diunduh sebelum harinya selesai harus diulang hari itu. */
create or replace function public.sp_acc_next_from(p_bank uuid) returns date
language sql stable security definer set search_path = public, pg_temp as $$
  select case when public.sp_acc_wib(s.uploaded_at) <= s.period_to then s.period_to else s.period_to + 1 end from public.sp_acc_last_statement(p_bank) s where s.id is not null
$$;

-- ── Memasukkan mutasi ───────────────────────────────────────────────────────
-- p_lines: [{"date":"2027-01-05","desc":"..","ref":"..","amount":-5000,"balance":123}] urut seperti di berkas.
create or replace function public.sp_acc_api_import_statement(
  p_actor uuid, p_bank_account uuid, p_file_name text, p_file_path text, p_sha256 text, p_format text,
  p_from date, p_to date, p_opening numeric, p_closing numeric, p_lines jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid := gen_random_uuid(); b public.sp_acc_bank_accounts%rowtype; v_last public.sp_acc_statements%rowtype; v_run numeric; l record; v_rows jsonb;
  v_new int := 0; v_new_sum numeric := 0; v_n int; v_old int; v_hit int := 0; v_prev date; v_first date;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform public.sp_acc_lock();
  select * into b from public.sp_acc_bank_accounts where id = p_bank_account and active;
  if b.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 5000 then raise exception 'ACC_LINES_INVALID'; end if;
  if p_opening is null or p_closing is null or abs(p_opening) >= 1e15 or abs(p_closing) >= 1e15 then raise exception 'ACC_AMOUNT_INVALID'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > public.sp_acc_today() or p_to - p_from > 400 then raise exception 'ACC_DATE_INVALID'; end if;
  if p_from < (select books_start from public.sp_acc_settings) then raise exception 'ACC_BEFORE_BOOKS'; end if;
  if exists (select 1 from public.sp_acc_statements where bank_account_id = b.id and file_sha256 = p_sha256 and voided_at is null) then raise exception 'ACC_STATEMENT_DUPLICATE'; end if;

  -- 1. Saldo awal + semua baris harus sama dengan saldo akhir, dan saldo berjalan harus cocok baris demi baris.
  v_n := jsonb_array_length(p_lines); v_run := round(p_opening, 2);
  for l in select o, (v->>'date')::date d, round((v->>'amount')::numeric,2) a, (v->>'balance')::numeric bal from jsonb_array_elements(p_lines) with ordinality x(v,o) order by o loop
    if l.d is null or l.d < p_from or l.d > p_to or l.a is null or l.a = 0 or abs(l.a) >= 1e15 or (v_prev is not null and l.d < v_prev) then raise exception 'ACC_LINES_INVALID'; end if;
    v_prev := l.d; v_run := v_run + l.a;
    if l.bal is not null and round(l.bal,2) <> v_run then raise exception 'ACC_STATEMENT_BALANCE' using detail = l.o::text; end if;
  end loop;
  if v_run <> round(p_closing, 2) then raise exception 'ACC_STATEMENT_BALANCE'; end if;

  -- 2. Harus menyambung dengan mutasi terakhir: tidak ada hari yang hilang tanpa ketahuan, walau saldonya kebetulan sama.
  v_last := public.sp_acc_last_statement(b.id);
  if v_last.id is not null then
    if p_from > public.sp_acc_next_from(b.id) then raise exception 'ACC_STATEMENT_GAP' using detail = public.sp_acc_next_from(b.id)::text; end if;
    if p_from > v_last.period_to and round(p_opening,2) <> v_last.closing then raise exception 'ACC_STATEMENT_GAP' using detail = public.sp_acc_next_from(b.id)::text; end if;
    select min(period_from) into v_first from public.sp_acc_statements where bank_account_id = b.id and voided_at is null;
    if p_from < v_first then raise exception 'ACC_STATEMENT_OLDER'; end if;
  end if;

  -- Sidik jari: rekening + tanggal + nilai + urutan kemunculan pada hari itu. Tidak memakai keterangan,
  -- sebab bank menuliskannya sedikit berbeda antara PDF dan CSV.
  select coalesce(jsonb_agg(jsonb_build_object('o', x.o, 'date', x.d, 'description', x.t, 'reference', x.r, 'amount', x.a, 'balance', x.b, 'fp', public.sp_acc_sha(b.id::text || '|' || x.d::text || '|' || x.a::text || '|' || x.k)) order by x.o), '[]'::jsonb) into v_rows
  from (
    select o, (v->>'date')::date d, round((v->>'amount')::numeric,2) a, round((v->>'balance')::numeric,2) b, left(coalesce(nullif(btrim(v->>'desc'),''),'Tanpa keterangan'),500) t, left(nullif(btrim(v->>'ref'),''),120) r,
      row_number() over (partition by (v->>'date')::date, round((v->>'amount')::numeric,2) order by o) k
    from jsonb_array_elements(p_lines) with ordinality q(v,o)) x;

  -- 3. Tumpang tindih: baris lama pada rentang yang sama harus semuanya ada di berkas baru, dan hari yang sudah lewat tidak boleh bertambah isinya.
  select count(*) into v_old from public.sp_acc_statement_lines where bank_account_id = b.id and status <> 'BATAL' and date between p_from and p_to;
  select count(*) into v_hit from public.sp_acc_statement_lines s join jsonb_to_recordset(v_rows) t(fp text) on t.fp = s.fingerprint where s.bank_account_id = b.id and s.status <> 'BATAL';
  if v_old <> v_hit then raise exception 'ACC_STATEMENT_CONFLICT'; end if;
  select count(*), coalesce(sum(t.amount),0), min(t.date) into v_new, v_new_sum, v_prev from jsonb_to_recordset(v_rows) t(fp text, amount numeric, date date)
    where not exists (select 1 from public.sp_acc_statement_lines s where s.bank_account_id = b.id and s.fingerprint = t.fp and s.status <> 'BATAL');
  if v_last.id is not null and (v_last.closing + v_new_sum <> round(p_closing,2) or v_prev < v_last.period_to) then raise exception 'ACC_STATEMENT_CONFLICT'; end if;
  if v_last.id is not null and v_new = 0 and p_to <= v_last.period_to then raise exception 'ACC_STATEMENT_DUPLICATE'; end if;

  insert into public.sp_acc_statements(id, bank_account_id, file_name, file_path, file_sha256, format, period_from, period_to, opening, closing, line_count, new_count, uploaded_by)
  values (v_id, b.id, p_file_name, p_file_path, p_sha256, p_format, p_from, greatest(p_to, coalesce(v_last.period_to, p_to)), round(p_opening,2), round(p_closing,2), v_n, v_new, p_actor);
  insert into public.sp_acc_statement_lines(statement_id, bank_account_id, date, description, reference, amount, balance, fingerprint)
  select v_id, b.id, t.date, t.description, t.reference, t.amount, t.balance, t.fp from jsonb_to_recordset(v_rows) t(o int, date date, description text, reference text, amount numeric, balance numeric, fp text)
   where not exists (select 1 from public.sp_acc_statement_lines s where s.bank_account_id = b.id and s.fingerprint = t.fp and s.status <> 'BATAL') order by t.o;
  perform public.sp_acc_log(p_actor, 'MUTASI_DIUNGGAH', 'mutasi', v_id::text, jsonb_build_object('rekening', b.id, 'sha256', p_sha256, 'baris', v_n, 'baru', v_new));
  return jsonb_build_object('statement_id', v_id, 'lines', v_n, 'new', v_new, 'skipped', v_n - v_new);
end $$;

/* Tempat berkas aslinya. Membukanya tercatat, dan itu syarat untuk bisa memastikan isinya. */
create or replace function public.sp_acc_api_statement_file(p_actor uuid, p_statement uuid) returns text
language plpgsql security definer set search_path = public, pg_temp as $$
declare v text;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  select file_path into v from public.sp_acc_statements where id = p_statement;
  if v is null then raise exception 'ACC_NOT_FOUND'; end if;
  perform public.sp_acc_log(p_actor, 'MUTASI_DIBUKA', 'mutasi', p_statement::text);
  return v;
end $$;

create or replace function public.sp_acc_api_confirm_statement(p_actor uuid, p_statement uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.sp_acc_statements%rowtype;
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  perform public.sp_acc_lock();
  select * into s from public.sp_acc_statements where id = p_statement for update;
  if s.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if s.confirmed_at is not null or s.voided_at is not null then raise exception 'ACC_STATE'; end if;
  if s.uploaded_by = p_actor then raise exception 'ACC_SELF_APPROVAL'; end if;
  if not exists (select 1 from public.sp_acc_audit where actor = p_actor and action = 'MUTASI_DIBUKA' and entity_id = s.id::text) then raise exception 'ACC_OPEN_FIRST'; end if;
  update public.sp_acc_statements set confirmed_by = p_actor, confirmed_at = now() where id = s.id;
  perform public.sp_acc_log(p_actor, 'MUTASI_DIPASTIKAN', 'mutasi', s.id::text, jsonb_build_object('sha256', s.file_sha256));
end $$;

/* Salah unggah. Hanya berkas terakhir, dan hanya bila belum ada barisnya yang dibukukan. Dipanggil setelah disetujui orang kedua. */
create or replace function public.sp_acc_check_void(p_statement uuid) returns void
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare s public.sp_acc_statements%rowtype;
begin
  select * into s from public.sp_acc_statements where id = p_statement;
  if s.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if s.voided_at is not null then raise exception 'ACC_STATE'; end if;
  if (public.sp_acc_last_statement(s.bank_account_id)).id <> s.id then raise exception 'ACC_NOT_LAST'; end if;
  if exists (select 1 from public.sp_acc_statement_lines where statement_id = s.id and status in ('COCOK','DITAHAN')) then raise exception 'ACC_UNDO_FIRST'; end if;
end $$;
create or replace function public.sp_acc_void_statement(p_actor uuid, p_statement uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_check_void(p_statement);
  update public.sp_acc_statement_lines set status = 'BATAL' where statement_id = p_statement;
  update public.sp_acc_statements set voided_by = p_actor, voided_at = now() where id = p_statement;
  perform public.sp_acc_log(p_actor, 'MUTASI_DIBATALKAN', 'mutasi', p_statement::text);
end $$;

-- ── Yang menunggu bukti bank ────────────────────────────────────────────────
create or replace function public.sp_acc_open_items() returns table(ledger_line_id uuid, account_code text, direction text, open_amount numeric, event_date date, memo text, source_type text, source_id text, insurer_id uuid, order_id uuid, agent_id uuid, journal_no text, tag text)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.id, l.account_code, case when l.debit > 0 then 'MASUK' else 'KELUAR' end, l.debit + l.credit - coalesce(m.used,0), j.event_date, j.memo, j.source_type, j.source_id, l.insurer_id, l.order_id, l.agent_id, j.journal_no, l.tag
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id
  left join lateral (select sum(i.amount) used from public.sp_acc_match_items i join public.sp_acc_matches b on b.id = i.match_id and b.state = 'AKTIF' where i.ledger_line_id = l.id) m on true
  where l.account_code in ('1130','1140','1180','1190') and j.kind <> 'BANK' and l.debit + l.credit > coalesce(m.used,0)
    and j.reversal_of is null and not exists (select 1 from public.sp_acc_journals r where r.reversal_of = j.id)
  union all
  -- Pemindahan antar rekening: sisi pertama menunggu mutasi rekening tujuannya.
  select l.id, l.account_code, case when l.debit > 0 then 'MASUK' else 'KELUAR' end, l.debit + l.credit - coalesce(m.used,0), j.event_date, j.memo, j.source_type, j.source_id, null, null, null, j.journal_no, l.tag
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id and j.kind = 'BANK'
  join public.sp_acc_matches x on x.journal_id = j.id and x.action = 'PINDAH' and x.state = 'AKTIF'
  left join lateral (select sum(i.amount) used from public.sp_acc_match_items i join public.sp_acc_matches b on b.id = i.match_id and b.state = 'AKTIF' where i.ledger_line_id = l.id) m on true
  where l.account_code = '1180' and l.debit + l.credit > coalesce(m.used,0)
$$;

-- ── Mencocokkan satu baris mutasi ───────────────────────────────────────────
-- PASANGKAN: p_items = [{"id": ledger_line_id, "amount": 1000}]. Selisih yang diterima hanya potongan wajar:
--   penyedia pembayaran (1130): Rp10.000 per pembayaran; sampai 4% bila orangnya boleh menyetujui.
--   uang masuk lain (1140): sampai Rp10.000, potongan transfer. Uang keluar (1190): sampai Rp35.000, biaya transfer.
create or replace function public.sp_acc_api_match(p_actor uuid, p_line uuid, p_action text, p_items jsonb default '[]'::jsonb, p_score integer default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.sp_acc_statement_lines%rowtype; b public.sp_acc_bank_accounts%rowtype; st public.sp_acc_settings%rowtype; v_lines jsonb; v_abs numeric; v_in boolean; o record;
  v_sum numeric := 0; v_diff numeric; v_journal uuid; v_id uuid := gen_random_uuid(); v_try int; v_memo text; v_old public.sp_acc_matches%rowtype; v_signed numeric; v_n int := 0; v_np int := 0; v_acc text; v_src text; v_ins boolean := false; v_free numeric;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform public.sp_acc_lock();
  select * into s from public.sp_acc_statement_lines where id = p_line for update;
  if s.id is null or s.status = 'BATAL' then raise exception 'ACC_NOT_FOUND'; end if;
  select * into b from public.sp_acc_bank_accounts where id = s.bank_account_id;
  select * into st from public.sp_acc_settings;
  select * into v_old from public.sp_acc_matches where line_id = s.id and state = 'AKTIF';
  if v_old.id is not null then
    if v_old.action <> 'TAHAN' or p_action = 'TAHAN' then raise exception 'ACC_ALREADY_MATCHED'; end if;
    perform public.sp_acc_undo_match(p_actor, v_old.id, 'Sudah dikenali');
  end if;
  v_abs := abs(s.amount); v_in := s.amount > 0;

  if p_action in ('BIAYA_BANK','BUNGA','PAJAK_BUNGA') then
    if (p_action = 'BUNGA') <> v_in then raise exception 'ACC_DIRECTION'; end if;
    -- Di atas batas per baris atau per bulan, jalurnya permintaan yang disetujui orang lain.
    if v_abs > st.direct_bank_limit or v_abs + (select coalesce(sum(abs(l.amount)),0) from public.sp_acc_matches m join public.sp_acc_statement_lines l on l.id = m.line_id
        where m.state = 'AKTIF' and m.action = p_action and l.bank_account_id = b.id and l.date >= date_trunc('month', s.date) and l.date < date_trunc('month', s.date) + interval '1 month') > st.direct_bank_monthly then raise exception 'ACC_NEEDS_REQUEST'; end if;
    v_lines := case p_action when 'BUNGA' then public.sp_acc_pack(public.sp_acc_l(b.account_code, v_abs, 0), public.sp_acc_l('4910', 0, v_abs))
      when 'BIAYA_BANK' then public.sp_acc_pack(public.sp_acc_l('6910', v_abs, 0), public.sp_acc_l(b.account_code, 0, v_abs))
      else public.sp_acc_pack(public.sp_acc_l('8120', v_abs, 0), public.sp_acc_l(b.account_code, 0, v_abs)) end;
    v_memo := case p_action when 'BUNGA' then 'Bunga bank' when 'BIAYA_BANK' then 'Biaya bank' else 'Pajak bunga bank' end;
  elsif p_action = 'TAHAN' then
    v_lines := case when v_in then public.sp_acc_pack(public.sp_acc_l(b.account_code, v_abs, 0), public.sp_acc_l('2180', 0, v_abs)) else public.sp_acc_pack(public.sp_acc_l('1170', v_abs, 0), public.sp_acc_l(b.account_code, 0, v_abs)) end;
    v_memo := 'Mutasi belum dikenali';
  elsif p_action = 'PINDAH' then
    if (select count(*) from public.sp_acc_bank_accounts where active) < 2 then raise exception 'ACC_ACTION_INVALID'; end if;
    v_lines := case when v_in then public.sp_acc_pack(public.sp_acc_l(b.account_code, v_abs, 0), public.sp_acc_l('1180', 0, v_abs)) else public.sp_acc_pack(public.sp_acc_l('1180', v_abs, 0), public.sp_acc_l(b.account_code, 0, v_abs)) end;
    v_memo := 'Pindah antar rekening';
  elsif p_action = 'PASANGKAN' then
    if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 500 or (select count(distinct v->>'id') from jsonb_array_elements(p_items) v) <> jsonb_array_length(p_items) then raise exception 'ACC_INPUT_INVALID'; end if;
    v_lines := '[]'::jsonb;
    for o in select i.amount, x.* from (select (v->>'id')::uuid id, round((v->>'amount')::numeric,2) amount from jsonb_array_elements(p_items) v) i left join public.sp_acc_open_items() x on x.ledger_line_id = i.id order by x.event_date, i.id loop
      if o.ledger_line_id is null then raise exception 'ACC_ITEM_NOT_OPEN'; end if;
      if o.amount is null or o.amount <= 0 or o.amount > o.open_amount then raise exception 'ACC_AMOUNT_INVALID'; end if;
      if v_acc is not null and v_acc <> o.account_code then raise exception 'ACC_INPUT_INVALID'; end if;
      -- Uang masuk menutup sisi MASUK. Pencairan dari saldo penyedia boleh ikut sebagai pengurang.
      v_signed := case when (o.direction = 'MASUK') = v_in then o.amount else -o.amount end;
      if v_signed < 0 and o.account_code <> '1130' then raise exception 'ACC_DIRECTION'; end if;
      v_sum := v_sum + v_signed; v_n := v_n + 1; v_np := v_np + (v_signed > 0)::int; v_acc := o.account_code; v_src := coalesce(v_src, o.source_type); v_ins := v_ins or (o.source_type = 'REQUEST' and o.insurer_id is not null);
      v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l(o.account_code, case when o.direction = 'KELUAR' then o.amount else 0 end, case when o.direction = 'MASUK' then o.amount else 0 end,
        jsonb_strip_nulls(jsonb_build_object('insurer_id', o.insurer_id, 'order_id', o.order_id, 'agent_id', o.agent_id, 'tag', o.tag))));
    end loop;
    -- Masuk lebih kecil = dipotong biaya. Keluar lebih besar = biaya transfer. Arah sebaliknya tidak pernah wajar.
    v_diff := case when v_in then v_sum - v_abs else v_abs - v_sum end;
    v_free := case when v_in and v_acc = '1130' then 10000 * v_np when v_in and v_acc = '1140' then 10000 when not v_in and v_acc = '1190' then 35000 else 0 end;
    if v_sum <= 0 or v_diff < 0 or v_diff > (case when v_in and v_acc = '1130' then greatest(v_free, round(v_sum * 0.04, 2)) else v_free end) then raise exception 'ACC_AMOUNT_MISMATCH'; end if;
    if v_diff > v_free and public.sp_acc_level(p_actor) < 3 then raise exception 'ACC_FEE_NEEDS_APPROVER'; end if;
    v_lines := v_lines || case when v_in then public.sp_acc_pack(public.sp_acc_l(b.account_code, v_abs, 0), public.sp_acc_l(case v_acc when '1130' then '5140' else '6910' end, v_diff, 0)) else public.sp_acc_pack(public.sp_acc_l(b.account_code, 0, v_abs), public.sp_acc_l('6910', v_diff, 0)) end;
    v_memo := case when v_acc = '1130' then 'Pencairan dari penyedia pembayaran' when v_acc = '1180' then 'Pindah antar rekening' when v_src = 'AGENT_PAID_OUT' then 'Pencairan komisi mitra' when v_ins and v_in then 'Komisi dari asuransi masuk' when v_ins then 'Premi disetor ke asuransi' when v_in then 'Uang masuk' else 'Uang keluar' end || case when v_n > 1 then format(' (%s catatan)', v_n) else '' end;
  else raise exception 'ACC_ACTION_INVALID'; end if;

  select count(*) + 1 into v_try from public.sp_acc_matches where line_id = s.id;
  -- Pencocokan dikerjakan satu orang, jadi tidak ada penyetuju yang ditulis. Buktinya berkas bank yang dipastikan orang kedua.
  v_journal := public.sp_acc_post('BANK', 'BANK_LINE', s.id::text || ':' || v_try, s.date, v_memo || ', ' || b.bank_code || ' ' || b.last4, v_lines, p_actor);
  insert into public.sp_acc_matches(id, line_id, action, journal_id, score, decided_by) values (v_id, s.id, p_action, v_journal, p_score, p_actor);
  if p_action = 'PASANGKAN' then
    insert into public.sp_acc_match_items(match_id, ledger_line_id, amount) select v_id, (v->>'id')::uuid, round((v->>'amount')::numeric,2) from jsonb_array_elements(p_items) v;
  end if;
  update public.sp_acc_statement_lines set status = case when p_action = 'TAHAN' then 'DITAHAN' else 'COCOK' end where id = s.id;
  perform public.sp_acc_log(p_actor, 'MUTASI_DICOCOKKAN', 'baris_mutasi', s.id::text, jsonb_build_object('aksi', p_action, 'jurnal', v_journal, 'butir', v_n));
  return v_id;
end $$;

create or replace function public.sp_acc_undo_match(p_actor uuid, p_match uuid, p_reason text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.sp_acc_matches%rowtype; v_j uuid; v_date date;
begin
  select * into m from public.sp_acc_matches where id = p_match for update;
  if m.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if m.state <> 'AKTIF' then raise exception 'ACC_STATE'; end if;
  if m.action = 'PINDAH' and exists (select 1 from public.sp_acc_lines l join public.sp_acc_match_items i on i.ledger_line_id = l.id join public.sp_acc_matches x on x.id = i.match_id and x.state = 'AKTIF' where l.journal_id = m.journal_id) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
  select event_date into v_date from public.sp_acc_journals where id = m.journal_id;
  v_j := public.sp_acc_post('BANK', 'BANK_UNDO', m.id::text, v_date, 'Pencocokan mutasi dibatalkan', public.sp_acc_mirror(m.journal_id), p_actor, '{}', m.journal_id);
  update public.sp_acc_matches set state = 'DIBATALKAN', undone_by = p_actor, undone_at = now(), undo_reason = left(btrim(p_reason),300), undo_journal_id = v_j where id = m.id;
  update public.sp_acc_statement_lines set status = case when suggestion is null then 'BARU' else 'SARAN' end where id = m.line_id;
  perform public.sp_acc_log(p_actor, 'PENCOCOKAN_DIBATALKAN', 'baris_mutasi', m.line_id::text, jsonb_build_object('alasan', left(btrim(p_reason),300), 'jurnal', v_j));
  return v_j;
end $$;

create or replace function public.sp_acc_api_undo_match(p_actor uuid, p_line uuid, p_reason text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  if length(btrim(coalesce(p_reason,''))) < 5 then raise exception 'ACC_REASON_REQUIRED'; end if;
  perform public.sp_acc_lock();
  select id into v_id from public.sp_acc_matches where line_id = p_line and state = 'AKTIF';
  if v_id is null then raise exception 'ACC_NOT_FOUND'; end if;
  perform public.sp_acc_undo_match(p_actor, v_id, p_reason);
end $$;

/* Saran dihitung di server aplikasi; database hanya menyimpannya. Tidak pernah membukukan. */
create or replace function public.sp_acc_api_save_suggestions(p_actor uuid, p jsonb) returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  if jsonb_typeof(p) is distinct from 'array' or jsonb_array_length(p) > 5000 then raise exception 'ACC_INPUT_INVALID'; end if;
  update public.sp_acc_statement_lines s set category = coalesce(x.v->>'category', s.category), suggestion = case when jsonb_typeof(x.v->'suggestion') = 'object' then x.v->'suggestion' end,
    status = case when jsonb_typeof(x.v->'suggestion') = 'object' then 'SARAN' else 'BARU' end
  from jsonb_array_elements(p) x(v) where s.id = (x.v->>'id')::uuid and s.status in ('BARU','SARAN');
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ── Berkas ──────────────────────────────────────────────────────────────────
-- Bucket tertutup. Tidak ada kebijakan untuk browser: berkas hanya keluar lewat
-- tautan pendek yang dibuat server setelah memeriksa peran.
do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
    values ('accounting-documents', 'accounting-documents', false, 10485760, array['application/pdf','text/csv','image/jpeg','image/png','image/webp'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

select public.sp_acc_lock_down();
