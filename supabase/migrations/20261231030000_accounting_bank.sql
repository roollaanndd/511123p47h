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
  number_hash text not null unique check (number_hash ~ '^[a-f0-9]{64}$'),
  -- TITIPAN: khusus uang premi nasabah. OPERASIONAL: uang SurePath sendiri.
  purpose text not null check (purpose in ('TITIPAN','OPERASIONAL')),
  account_code text not null unique references public.sp_acc_accounts(code) on delete restrict,
  active boolean not null default true,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table if not exists public.sp_acc_statements (
  id uuid primary key default gen_random_uuid(),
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
  unique (bank_account_id, file_sha256),
  check (period_to >= period_from)
);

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
  status text not null default 'BARU' check (status in ('BARU','SARAN','DITAHAN','COCOK')),
  unique (bank_account_id, fingerprint)
);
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
  if tg_op <> 'UPDATE' then raise exception 'ACC_IMMUTABLE'; end if;
  if (to_jsonb(new) - 'category' - 'suggestion' - 'status') <> (to_jsonb(old) - 'category' - 'suggestion' - 'status') then raise exception 'ACC_IMMUTABLE'; end if;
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
  for r in select * from (values ('sp_acc_statements','sp_acc_no_change'),('sp_acc_statement_lines','sp_acc_statement_lines_guard'),('sp_acc_matches','sp_acc_matches_guard'),('sp_acc_match_items','sp_acc_no_change')) x(t, f) loop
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
  perform pg_advisory_xact_lock(hashtext('sp_acc_bank'));
  if exists (select 1 from public.sp_acc_bank_accounts where number_hash = p_number_hash) then raise exception 'ACC_BANK_EXISTS'; end if;
  select lpad((coalesce(max(code::int), 1110) + 1)::text, 4, '0') into v_code from public.sp_acc_accounts where code between '1111' and '1129';
  if v_code > '1129' then raise exception 'ACC_BANK_LIMIT'; end if;
  insert into public.sp_acc_accounts(code, name, kind, section, allow_manual, note) values (v_code, format('Bank %s, %s %s', btrim(p_name), p_bank_code, p_last4), 'ASET', 'KAS', false, 'Bergerak hanya dari mutasi bank.');
  insert into public.sp_acc_bank_accounts(name, bank_code, last4, number_hash, purpose, account_code, created_by) values (btrim(p_name), p_bank_code, p_last4, p_number_hash, p_purpose, v_code, p_actor) returning id into v_id;
  perform public.sp_acc_log(p_actor, 'REKENING_DITAMBAH', 'rekening', v_id::text, jsonb_build_object('bank', p_bank_code, 'last4', p_last4, 'akun', v_code));
  return v_id;
end $$;

-- ── Memasukkan mutasi ───────────────────────────────────────────────────────
-- p_lines: [{"date":"2027-01-05","desc":"..","ref":"..","amount":-5000,"balance":123,"category":"..","suggestion":{..}}] urut seperti di berkas.
create or replace function public.sp_acc_api_import_statement(
  p_actor uuid, p_bank_account uuid, p_file_name text, p_file_path text, p_sha256 text, p_format text,
  p_from date, p_to date, p_opening numeric, p_closing numeric, p_lines jsonb
) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid := gen_random_uuid(); b public.sp_acc_bank_accounts%rowtype; v_last public.sp_acc_statements%rowtype; v_sum numeric; v_run numeric; l record; v_seen jsonb := '{}'::jsonb;
  v_key text; v_occ int; v_fp text; v_new int := 0; v_new_sum numeric := 0; v_n int; v_old int; v_hit int := 0; v_prev date;
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  select * into b from public.sp_acc_bank_accounts where id = p_bank_account and active;
  if b.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) > 5000 then raise exception 'ACC_LINES_INVALID'; end if;
  if p_from is null or p_to is null or p_to < p_from or p_to > public.sp_acc_today() or p_to - p_from > 400 then raise exception 'ACC_DATE_INVALID'; end if;
  perform pg_advisory_xact_lock(hashtext('sp_acc_bank:' || p_bank_account));
  if exists (select 1 from public.sp_acc_statements where bank_account_id = b.id and file_sha256 = p_sha256) then raise exception 'ACC_STATEMENT_DUPLICATE'; end if;

  -- 1. Saldo awal + semua baris harus sama dengan saldo akhir, dan saldo berjalan harus cocok baris demi baris.
  v_n := jsonb_array_length(p_lines); v_run := round(p_opening, 2);
  for l in select o, (v->>'date')::date d, round((v->>'amount')::numeric,2) a, (v->>'balance')::numeric bal from jsonb_array_elements(p_lines) with ordinality x(v,o) order by o loop
    if l.d is null or l.d < p_from or l.d > p_to or l.a is null or l.a = 0 or (v_prev is not null and l.d < v_prev) then raise exception 'ACC_LINES_INVALID'; end if;
    v_prev := l.d; v_run := v_run + l.a;
    if l.bal is not null and round(l.bal,2) <> v_run then raise exception 'ACC_STATEMENT_BALANCE' using detail = l.o::text; end if;
  end loop;
  if v_run <> round(p_closing, 2) then raise exception 'ACC_STATEMENT_BALANCE'; end if;

  -- 2. Harus menyambung dengan mutasi terakhir: tidak ada hari yang hilang tanpa ketahuan.
  select * into v_last from public.sp_acc_statements where bank_account_id = b.id order by period_to desc, uploaded_at desc limit 1;
  if v_last.id is not null and p_from > v_last.period_to and round(p_opening,2) <> v_last.closing then raise exception 'ACC_STATEMENT_GAP' using detail = v_last.period_to::text; end if;
  if v_last.id is not null and p_from < (select min(period_from) from public.sp_acc_statements where bank_account_id = b.id) then raise exception 'ACC_STATEMENT_OLDER'; end if;

  create temporary table if not exists tmp_acc_lines (o int, date date, description text, reference text, amount numeric, balance numeric, fp text, category text, suggestion jsonb) on commit drop;
  truncate tmp_acc_lines;
  for l in select o, v from jsonb_array_elements(p_lines) with ordinality x(v,o) order by o loop
    -- Sidik jari: rekening + tanggal + nilai + urutan kemunculan pada hari itu. Tidak memakai keterangan,
    -- sebab bank menuliskannya sedikit berbeda antara PDF dan CSV.
    v_key := (l.v->>'date') || '|' || round((l.v->>'amount')::numeric,2)::text;
    v_occ := coalesce((v_seen->>v_key)::int, 0) + 1; v_seen := v_seen || jsonb_build_object(v_key, v_occ);
    v_fp := public.sp_acc_sha(b.id::text || '|' || v_key || '|' || v_occ);
    insert into tmp_acc_lines values (l.o, (l.v->>'date')::date, left(coalesce(nullif(btrim(l.v->>'desc'),''),'Tanpa keterangan'),500), left(nullif(btrim(l.v->>'ref'),''),120), round((l.v->>'amount')::numeric,2), round((l.v->>'balance')::numeric,2), v_fp,
      coalesce(l.v->>'category','LAIN'), case when jsonb_typeof(l.v->'suggestion') = 'object' then l.v->'suggestion' end);
  end loop;

  -- 3. Tumpang tindih: baris lama pada rentang yang sama harus semuanya ada di berkas baru.
  select count(*) into v_old from public.sp_acc_statement_lines where bank_account_id = b.id and date between p_from and p_to;
  select count(*) into v_hit from public.sp_acc_statement_lines s join tmp_acc_lines t on t.fp = s.fingerprint where s.bank_account_id = b.id;
  if v_old <> v_hit then raise exception 'ACC_STATEMENT_CONFLICT'; end if;
  select count(*), coalesce(sum(amount),0) into v_new, v_new_sum from tmp_acc_lines t where not exists (select 1 from public.sp_acc_statement_lines s where s.bank_account_id = b.id and s.fingerprint = t.fp);
  if v_last.id is not null and v_last.closing + v_new_sum <> round(p_closing,2) then raise exception 'ACC_STATEMENT_CONFLICT'; end if;
  if v_last.id is not null and v_new = 0 and p_to <= v_last.period_to then raise exception 'ACC_STATEMENT_DUPLICATE'; end if;

  insert into public.sp_acc_statements(id, bank_account_id, file_name, file_path, file_sha256, format, period_from, period_to, opening, closing, line_count, new_count, uploaded_by)
  values (v_id, b.id, p_file_name, p_file_path, p_sha256, p_format, p_from, greatest(p_to, coalesce(v_last.period_to, p_to)), round(p_opening,2), round(p_closing,2), v_n, v_new, p_actor);
  insert into public.sp_acc_statement_lines(statement_id, bank_account_id, date, description, reference, amount, balance, fingerprint, category, suggestion, status)
  select v_id, b.id, t.date, t.description, t.reference, t.amount, t.balance, t.fp, t.category, t.suggestion, case when t.suggestion is null then 'BARU' else 'SARAN' end
    from tmp_acc_lines t where not exists (select 1 from public.sp_acc_statement_lines s where s.bank_account_id = b.id and s.fingerprint = t.fp) order by t.o;
  perform public.sp_acc_log(p_actor, 'MUTASI_DIUNGGAH', 'mutasi', v_id::text, jsonb_build_object('rekening', b.id, 'sha256', p_sha256, 'baris', v_n, 'baru', v_new));
  return jsonb_build_object('statement_id', v_id, 'lines', v_n, 'new', v_new, 'skipped', v_n - v_new);
end $$;

-- ── Yang menunggu bukti bank ────────────────────────────────────────────────
create or replace function public.sp_acc_open_items() returns table(ledger_line_id uuid, account_code text, direction text, open_amount numeric, event_date date, memo text, source_type text, source_id text, insurer_id uuid, order_id uuid, agent_id uuid, journal_no text)
language sql stable security definer set search_path = public, pg_temp as $$
  select l.id, l.account_code, case when l.debit > 0 then 'MASUK' else 'KELUAR' end, l.debit + l.credit - coalesce(m.used,0), j.event_date, j.memo, j.source_type, j.source_id, l.insurer_id, l.order_id, l.agent_id, j.journal_no
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id
  left join lateral (select sum(i.amount) used from public.sp_acc_match_items i join public.sp_acc_matches b on b.id = i.match_id and b.state = 'AKTIF' where i.ledger_line_id = l.id) m on true
  where l.account_code in ('1130','1140','1180','1190') and j.kind <> 'BANK' and l.debit + l.credit > coalesce(m.used,0)
    and j.reversal_of is null and not exists (select 1 from public.sp_acc_journals r where r.reversal_of = j.id)
  union all
  -- Pemindahan antar rekening: sisi pertama menunggu mutasi rekening tujuannya.
  select l.id, l.account_code, case when l.debit > 0 then 'MASUK' else 'KELUAR' end, l.debit + l.credit - coalesce(m.used,0), j.event_date, j.memo, j.source_type, j.source_id, null, null, null, j.journal_no
  from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id and j.kind = 'BANK'
  join public.sp_acc_matches x on x.journal_id = j.id and x.action = 'PINDAH' and x.state = 'AKTIF'
  left join lateral (select sum(i.amount) used from public.sp_acc_match_items i join public.sp_acc_matches b on b.id = i.match_id and b.state = 'AKTIF' where i.ledger_line_id = l.id) m on true
  where l.account_code = '1180' and l.debit + l.credit > coalesce(m.used,0)
$$;

-- ── Mencocokkan satu baris mutasi ───────────────────────────────────────────
-- PASANGKAN: p_items = [{"id": ledger_line_id, "amount": 1000}]. Selisih kecil = biaya penyedia/bank.
create or replace function public.sp_acc_api_match(p_actor uuid, p_line uuid, p_action text, p_items jsonb default '[]'::jsonb, p_score integer default null) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  s public.sp_acc_statement_lines%rowtype; b public.sp_acc_bank_accounts%rowtype; st public.sp_acc_settings%rowtype; v_lines jsonb; v_abs numeric; v_in boolean; i record; o record;
  v_sum numeric := 0; v_diff numeric; v_journal uuid; v_id uuid := gen_random_uuid(); v_try int; v_memo text; v_old public.sp_acc_matches%rowtype; v_role text; v_signed numeric; v_n int := 0; v_acc text; v_src text; v_ins boolean := false;
begin
  v_role := public.sp_acc_require(p_actor, 'BUAT');
  perform pg_advisory_xact_lock(hashtext('sp_acc_match'));
  select * into s from public.sp_acc_statement_lines where id = p_line for update;
  if s.id is null then raise exception 'ACC_NOT_FOUND'; end if;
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
    -- Di atas batas, jalurnya permintaan yang disetujui orang lain.
    if v_abs > st.direct_bank_limit then raise exception 'ACC_NEEDS_REQUEST'; end if;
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
    if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 500 then raise exception 'ACC_INPUT_INVALID'; end if;
    v_lines := '[]'::jsonb;
    for i in select (v->>'id')::uuid id, round((v->>'amount')::numeric,2) amount from jsonb_array_elements(p_items) v loop
      select * into o from public.sp_acc_open_items() x where x.ledger_line_id = i.id;
      if o.ledger_line_id is null then raise exception 'ACC_ITEM_NOT_OPEN'; end if;
      if i.amount is null or i.amount <= 0 or i.amount > o.open_amount then raise exception 'ACC_AMOUNT_INVALID'; end if;
      -- Uang masuk menutup sisi MASUK. Pencairan dari saldo penyedia boleh ikut sebagai pengurang.
      v_signed := case when (o.direction = 'MASUK') = v_in then i.amount else -i.amount end;
      if v_signed < 0 and o.account_code <> '1130' then raise exception 'ACC_DIRECTION'; end if;
      v_sum := v_sum + v_signed; v_n := v_n + 1; v_acc := coalesce(v_acc, o.account_code); v_src := coalesce(v_src, o.source_type); v_ins := v_ins or (o.source_type = 'REQUEST' and o.insurer_id is not null);
      v_lines := v_lines || public.sp_acc_pack(public.sp_acc_l(o.account_code, case when o.direction = 'KELUAR' then i.amount else 0 end, case when o.direction = 'MASUK' then i.amount else 0 end,
        jsonb_strip_nulls(jsonb_build_object('insurer_id', o.insurer_id, 'order_id', o.order_id, 'agent_id', o.agent_id))));
    end loop;
    if (select count(distinct v->>'id') from jsonb_array_elements(p_items) v) <> v_n then raise exception 'ACC_INPUT_INVALID'; end if;
    -- Masuk lebih kecil = dipotong biaya penyedia. Keluar lebih besar = biaya transfer. Arah sebaliknya tidak pernah wajar.
    v_diff := case when v_in then v_sum - v_abs else v_abs - v_sum end;
    if v_sum <= 0 or v_diff < 0 then raise exception 'ACC_AMOUNT_MISMATCH'; end if;
    if v_diff > st.direct_bank_limit then raise exception 'ACC_AMOUNT_MISMATCH'; end if;
    v_lines := v_lines || case when v_in then public.sp_acc_pack(public.sp_acc_l(b.account_code, v_abs, 0), public.sp_acc_l('5140', v_diff, 0)) else public.sp_acc_pack(public.sp_acc_l(b.account_code, 0, v_abs), public.sp_acc_l('6910', v_diff, 0)) end;
    v_memo := case when v_acc = '1130' then 'Pencairan dari penyedia pembayaran' when v_acc = '1180' then 'Pindah antar rekening' when v_src = 'AGENT_PAID_OUT' then 'Pencairan komisi mitra' when v_ins and v_in then 'Komisi dari asuransi masuk' when v_ins then 'Premi disetor ke asuransi' when v_in then 'Uang masuk' else 'Uang keluar' end || case when v_n > 1 then format(' (%s catatan)', v_n) else '' end;
  else raise exception 'ACC_ACTION_INVALID'; end if;

  select count(*) + 1 into v_try from public.sp_acc_matches where line_id = s.id;
  v_journal := public.sp_acc_post('BANK', 'BANK_LINE', s.id::text || ':' || v_try, s.date, v_memo || ', ' || b.bank_code || ' ' || b.last4, v_lines, p_actor, array[p_actor]);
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
declare m public.sp_acc_matches%rowtype; v_lines jsonb; v_j uuid; v_date date;
begin
  select * into m from public.sp_acc_matches where id = p_match for update;
  if m.id is null then raise exception 'ACC_NOT_FOUND'; end if;
  if m.state <> 'AKTIF' then raise exception 'ACC_STATE'; end if;
  if m.action = 'PINDAH' and exists (select 1 from public.sp_acc_lines l join public.sp_acc_match_items i on i.ledger_line_id = l.id join public.sp_acc_matches x on x.id = i.match_id and x.state = 'AKTIF' where l.journal_id = m.journal_id) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
  select event_date into v_date from public.sp_acc_journals where id = m.journal_id;
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', account_code, 'd', credit, 'c', debit, 'insurer_id', insurer_id, 'order_id', order_id, 'agent_id', agent_id)) order by line_no) into v_lines from public.sp_acc_lines where journal_id = m.journal_id;
  v_j := public.sp_acc_post('BANK', 'BANK_UNDO', m.id::text, v_date, 'Pencocokan mutasi dibatalkan', v_lines, p_actor, array[p_actor], m.journal_id);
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
  perform pg_advisory_xact_lock(hashtext('sp_acc_match'));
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
