-- 20261231010000_accounting_core.sql
-- Pembukuan SurePath, bagian 1: daftar akun, jurnal berpasangan, periode, jejak.
--
-- Prinsip yang dijaga di database, bukan hanya di layar:
--   1. Setiap jurnal seimbang (debit = kredit) dan diperiksa lagi saat commit.
--   2. Jurnal yang sudah dibukukan tidak bisa diubah atau dihapus oleh siapa pun,
--      termasuk service_role. Koreksi hanya lewat jurnal pembalik.
--   3. Tabel ini tidak bisa ditulis langsung: service_role hanya boleh membaca,
--      semua tulisan lewat fungsi SECURITY DEFINER di berkas-berkas ini.
--   4. Jurnal dan jejak berantai sidik jari (SHA-256). Baris yang diubah lewat
--      jalan belakang akan memutus rantainya dan ketahuan di cek harian.
--
-- Buku ini terpisah dari buku modul pembiayaan (sp_financing_ledger_*).
-- Aditif dan aman diulang. Tidak menyentuh tabel yang sudah ada.
-- Rollback: hapus semua objek berawalan sp_acc_ (lihat docs/KEUANGAN_AKUNTANSI.md).

-- ── Setelan ─────────────────────────────────────────────────────────────────
create table if not exists public.sp_acc_settings (
  id boolean primary key default true check (id),
  books_start date not null default date '2027-01-01',
  -- Mulai nominal ini, permintaan butuh dua penyetuju, salah satunya senior.
  second_approval_from numeric(18,2) not null default 25000000 check (second_approval_from between 1 and 100000000),
  -- Biaya bank sampai nominal ini boleh dibukukan satu orang dari mutasi, dengan jumlah paling banyak per rekening per bulan.
  direct_bank_limit numeric(18,2) not null default 100000 check (direct_bank_limit between 0 and 1000000),
  direct_bank_monthly numeric(18,2) not null default 1000000 check (direct_bank_monthly between 0 and 20000000),
  clearing_alert_days integer not null default 7 check (clearing_alert_days between 1 and 60),
  -- Mengelompokkan sisa mutasi dengan AI luar. Mati sampai pemilik mengizinkan.
  ai_grouping boolean not null default false,
  updated_by uuid,
  updated_at timestamptz not null default now()
);
insert into public.sp_acc_settings(id) values (true) on conflict do nothing;

-- ── Daftar akun ─────────────────────────────────────────────────────────────
create table if not exists public.sp_acc_accounts (
  code text primary key check (code ~ '^[1-9][0-9]{3}$'),
  name text not null check (length(btrim(name)) between 3 and 120),
  kind text not null check (kind in ('ASET','KEWAJIBAN','EKUITAS','PENDAPATAN','BEBAN')),
  section text not null check (section in (
    'KAS','PIUTANG','ASET_LAIN','ASET_TETAP','TITIPAN','UTANG_MITRA','UTANG_LAIN','UTANG_PAJAK','UTANG_PANJANG',
    'EKUITAS','PENDAPATAN_USAHA','BEBAN_LANGSUNG','BEBAN_OPERASIONAL','PENDAPATAN_LAIN','BEBAN_LAIN','PAJAK')),
  -- Akun kontrol yang harus sama dengan rinciannya (dompet, koin, mutasi bank)
  -- tidak menerima jurnal manual.
  allow_manual boolean not null default true,
  active boolean not null default true,
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now()
);

insert into public.sp_acc_accounts(code,name,kind,section,allow_manual,note) values
 ('1130','Saldo di penyedia pembayaran','ASET','KAS',false,'Uang nasabah yang sudah dibayar lewat Xendit atau DOKU, belum masuk rekening.'),
 ('1140','Uang masuk menunggu mutasi bank','ASET','KAS',false,'Sudah dicatat masuk, belum terlihat di mutasi.'),
 ('1170','Uang keluar belum dikenali','ASET','PIUTANG',false,'Mutasi keluar yang belum diketahui untuk apa.'),
 ('1180','Pemindahan antar rekening','ASET','KAS',false,'Harus nol setelah kedua mutasinya dicocokkan.'),
 ('1190','Uang keluar menunggu mutasi bank','ASET','KAS',false,'Sudah dicatat keluar, belum terlihat di mutasi. Mengurangi kas.'),
 ('1210','Piutang komisi dari asuransi','ASET','PIUTANG',false,null),
 ('1290','Piutang lain-lain','ASET','PIUTANG',true,null),
 ('1310','PPh 23 dibayar di muka','ASET','ASET_LAIN',true,'Potongan asuransi atas komisi, dengan bukti potong.'),
 ('1312','PPh 25 dibayar di muka','ASET','ASET_LAIN',true,'Angsuran pajak penghasilan badan.'),
 ('1320','Biaya dibayar di muka','ASET','ASET_LAIN',true,null),
 ('1330','Komisi mitra sebelum polis terbit','ASET','ASET_LAIN',false,'Sudah masuk dompet mitra, menjadi beban saat polisnya terbit dan lunas.'),
 ('1510','Aset tetap','ASET','ASET_TETAP',true,null),
 ('1590','Akumulasi penyusutan','ASET','ASET_TETAP',true,'Mengurangi aset tetap.'),
 ('2110','Titipan premi nasabah','KEWAJIBAN','TITIPAN',false,'Premi sudah dibayar, polis belum terbit. Bukan milik SurePath.'),
 ('2120','Utang premi ke asuransi','KEWAJIBAN','TITIPAN',false,'Premi yang wajib diteruskan ke asuransi.'),
 ('2130','Utang komisi mitra','KEWAJIBAN','UTANG_MITRA',false,'Selalu sama dengan jumlah saldo dompet mitra.'),
 ('2140','Penarikan mitra dalam proses','KEWAJIBAN','UTANG_MITRA',false,null),
 ('2150','Kewajiban koin mitra','KEWAJIBAN','UTANG_MITRA',false,'1 koin = Rp1.000. Selalu sama dengan buku koin.'),
 ('2160','Utang penukaran koin','KEWAJIBAN','UTANG_MITRA',true,null),
 ('2180','Uang masuk belum dikenali','KEWAJIBAN','UTANG_LAIN',false,'Mutasi masuk yang belum diketahui dari siapa.'),
 ('2210','Utang usaha','KEWAJIBAN','UTANG_LAIN',true,null),
 ('2310','Utang PPh 21','KEWAJIBAN','UTANG_PAJAK',true,null),
 ('2320','Utang PPh 23 dan PPh 4 ayat 2','KEWAJIBAN','UTANG_PAJAK',true,null),
 ('2330','Utang PPN','KEWAJIBAN','UTANG_PAJAK',true,null),
 ('2390','Utang PPh badan','KEWAJIBAN','UTANG_PAJAK',true,null),
 ('2410','Beban yang masih harus dibayar','KEWAJIBAN','UTANG_LAIN',true,null),
 ('2510','Pinjaman','KEWAJIBAN','UTANG_PANJANG',true,null),
 ('3110','Modal disetor','EKUITAS','EKUITAS',true,null),
 ('3210','Laba ditahan','EKUITAS','EKUITAS',true,'Saldo sebelum pembukuan ini dimulai.'),
 ('3310','Dividen','EKUITAS','EKUITAS',true,'Mengurangi laba ditahan.'),
 ('4110','Komisi dari asuransi','PENDAPATAN','PENDAPATAN_USAHA',true,null),
 ('4120','Pendapatan tambahan dari asuransi','PENDAPATAN','PENDAPATAN_USAHA',true,null),
 ('4130','Biaya layanan aplikasi','PENDAPATAN','PENDAPATAN_USAHA',true,null),
 ('4140','Ongkos kirim polis dari nasabah','PENDAPATAN','PENDAPATAN_USAHA',true,null),
 ('4150','Biaya transfer dari penarikan mitra','PENDAPATAN','PENDAPATAN_USAHA',true,null),
 ('4190','Potongan premi yang ditanggung SurePath','PENDAPATAN','PENDAPATAN_USAHA',true,'Mengurangi pendapatan. Diskon nasabah yang memotong komisi mitra.'),
 ('4910','Jasa giro dan bunga','PENDAPATAN','PENDAPATAN_LAIN',true,null),
 ('4990','Pendapatan lain','PENDAPATAN','PENDAPATAN_LAIN',true,null),
 ('5110','Komisi mitra','BEBAN','BEBAN_LANGSUNG',true,null),
 ('5120','Komisi jaringan mitra','BEBAN','BEBAN_LANGSUNG',true,'Bagian untuk upline.'),
 ('5130','Koin mitra','BEBAN','BEBAN_LANGSUNG',true,null),
 ('5140','Biaya penyedia pembayaran','BEBAN','BEBAN_LANGSUNG',true,null),
 ('5150','PPN komisi yang dipotong asuransi','BEBAN','BEBAN_LANGSUNG',true,null),
 ('5160','Pengiriman polis','BEBAN','BEBAN_LANGSUNG',true,null),
 ('6110','Gaji dan tunjangan','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6120','BPJS','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6210','Sewa kantor','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6220','Listrik, internet, dan telepon','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6310','Server dan perangkat lunak','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6410','Iklan dan promosi','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6510','Jasa akuntan, hukum, dan konsultan','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6610','Perjalanan dan transportasi','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6710','Penyusutan','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6910','Biaya admin bank','BEBAN','BEBAN_OPERASIONAL',true,null),
 ('6990','Beban lain','BEBAN','BEBAN_LAIN',true,null),
 ('8110','PPh badan','BEBAN','PAJAK',true,null),
 ('8120','PPh final atas bunga','BEBAN','PAJAK',true,null)
on conflict (code) do nothing;

-- ── Periode ─────────────────────────────────────────────────────────────────
-- Bulan tanpa baris di sini berarti terbuka.
create table if not exists public.sp_acc_periods (
  month date primary key check (month = date_trunc('month', month)::date),
  status text not null check (status in ('DITUTUP','TERBUKA')),
  changed_by uuid not null,
  changed_at timestamptz not null default now()
);

create table if not exists public.sp_acc_counters (year integer primary key, last_no integer not null default 0);

-- ── Jurnal ──────────────────────────────────────────────────────────────────
create table if not exists public.sp_acc_journals (
  id uuid primary key default gen_random_uuid(),
  chain_no bigint not null unique check (chain_no > 0),
  journal_no text not null unique,
  entry_date date not null,           -- tanggal di buku
  event_date date not null,           -- tanggal kejadian; beda bila periodenya sudah ditutup
  kind text not null check (kind in ('OTOMATIS','MANUAL','PEMBALIK','SALDO_AWAL','BANK')),
  source_type text not null check (length(source_type) between 2 and 40),
  source_id text not null check (length(source_id) between 1 and 120),
  memo text not null check (length(btrim(memo)) between 3 and 300),
  total numeric(18,2) not null check (total > 0 and total < 1e15),  -- batas atas juga menolak NaN
  reversal_of uuid references public.sp_acc_journals(id) on delete restrict,
  created_by uuid,                     -- kosong = dibuat sistem
  approved_by uuid[] not null default '{}',
  posted_at timestamptz not null,
  prev_hash text not null,
  row_hash text not null unique,
  unique (source_type, source_id)
);
create unique index if not exists sp_acc_journals_reversal_uq on public.sp_acc_journals(reversal_of) where reversal_of is not null;
create index if not exists sp_acc_journals_date_idx on public.sp_acc_journals(entry_date desc, chain_no desc);

create table if not exists public.sp_acc_lines (
  id uuid primary key default gen_random_uuid(),
  journal_id uuid not null references public.sp_acc_journals(id) on delete restrict,
  line_no smallint not null check (line_no > 0),
  account_code text not null references public.sp_acc_accounts(code) on delete restrict,
  debit numeric(18,2) not null default 0 check (debit >= 0 and debit < 1e15),
  credit numeric(18,2) not null default 0 check (credit >= 0 and credit < 1e15),
  insurer_id uuid,
  order_id uuid,
  agent_id uuid,
  product_type text,
  tag text,                            -- jenis arus kas
  unique (journal_id, line_no),
  check ((debit > 0 and credit = 0) or (credit > 0 and debit = 0))
);
create index if not exists sp_acc_lines_account_idx on public.sp_acc_lines(account_code, journal_id);
create index if not exists sp_acc_lines_order_idx on public.sp_acc_lines(order_id, account_code) where order_id is not null;

-- ── Jejak ───────────────────────────────────────────────────────────────────
create table if not exists public.sp_acc_audit (
  no bigint primary key check (no > 0),
  at timestamptz not null,
  actor uuid,
  action text not null check (length(action) between 3 and 60),
  entity text not null check (length(entity) between 2 and 40),
  entity_id text,
  detail jsonb not null default '{}'::jsonb,
  prev_hash text not null,
  row_hash text not null unique
);
create index if not exists sp_acc_audit_entity_idx on public.sp_acc_audit(entity, entity_id);

-- ── Tidak bisa diubah, tidak bisa dihapus ───────────────────────────────────
create or replace function public.sp_acc_no_change() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'ACC_IMMUTABLE' using hint = 'Catatan pembukuan tidak bisa diubah atau dihapus. Buat jurnal pembalik.';
end $$;

do $$
declare t text;
begin
  foreach t in array array['sp_acc_journals','sp_acc_lines','sp_acc_audit'] loop
    execute format('drop trigger if exists %I on public.%I', t||'_kunci', t);
    execute format('create trigger %I before update or delete on public.%I for each row execute function public.sp_acc_no_change()', t||'_kunci', t);
    execute format('drop trigger if exists %I on public.%I', t||'_kunci_truncate', t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.sp_acc_no_change()', t||'_kunci_truncate', t);
  end loop;
end $$;

-- Pagar kedua: jurnal yang tidak seimbang membatalkan seluruh transaksinya.
create or replace function public.sp_acc_assert_balanced() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_d numeric; v_c numeric; v_n integer; v_total numeric;
begin
  select coalesce(sum(debit),0), coalesce(sum(credit),0), count(*) into v_d, v_c, v_n from public.sp_acc_lines where journal_id = new.journal_id;
  select total into v_total from public.sp_acc_journals where id = new.journal_id;
  if v_n < 2 or v_d <> v_c or v_d <> v_total then raise exception 'ACC_UNBALANCED'; end if;
  return null;
end $$;
drop trigger if exists sp_acc_lines_seimbang on public.sp_acc_lines;
create constraint trigger sp_acc_lines_seimbang after insert on public.sp_acc_lines
  deferrable initially deferred for each row execute function public.sp_acc_assert_balanced();

-- ── Siapa boleh apa ─────────────────────────────────────────────────────────
-- Peran saja tidak cukup: orangnya harus ditunjuk Master Admin di pengaturan
-- pembukuan. Jadi akun keuangan baru yang dibuat dari menu Pengguna tidak
-- otomatis bisa menyentuh buku atau menjadi penyetuju kedua.
create table if not exists public.sp_acc_people (
  user_id uuid primary key,
  level text not null check (level in ('LIHAT','BUAT','SETUJU','SENIOR')),
  active boolean not null default true,
  changed_by uuid not null,
  changed_at timestamptz not null default now()
);

/* 0 tidak boleh, 1 melihat, 2 mencatat, 3 menyetujui, 4 senior dan pengaturan. Peran membatasi tingkat tertingginya. */
create or replace function public.sp_acc_level(p_user uuid) returns integer
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select case when u.role = 'MASTER_ADMIN' then 4 else least(
      case u.role when 'FINANCE_DIRECTOR' then 4 when 'FINANCE_MANAGER' then 3 when 'ADMIN' then 3 when 'FINANCE' then 2 else 0 end,
      coalesce((select case p.level when 'SENIOR' then 4 when 'SETUJU' then 3 when 'BUAT' then 2 else 1 end from public.sp_acc_people p where p.user_id = u.id and p.active), 0)) end
    from public.sp_users u where u.id = p_user and u.is_suspended is not true and u.deletion_requested_at is null), 0)
$$;

create or replace function public.sp_acc_require(p_actor uuid, p_level text) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text; v_have int := public.sp_acc_level(p_actor); v_need int := case p_level when 'LIHAT' then 1 when 'BUAT' then 2 when 'SETUJU' then 3 when 'SENIOR' then 4 when 'ATUR' then 4 else 9 end;
begin
  select role into v_role from public.sp_users where id = p_actor;
  if v_have = 0 and v_role in ('ADMIN','FINANCE','FINANCE_MANAGER','FINANCE_DIRECTOR') and not exists (select 1 from public.sp_acc_people where user_id = p_actor and active) then raise exception 'ACC_NOT_APPOINTED'; end if;
  if v_have < v_need then raise exception 'ACC_FORBIDDEN'; end if;
  return v_role;
end $$;

/* Satu kunci untuk semua yang membaca lalu menulis buku. Selalu diambil PERTAMA, sebelum membaca apa pun
   yang menentukan keputusan, supaya dua orang tidak memutuskan hal yang sama pada saat bersamaan. */
create or replace function public.sp_acc_lock() returns void
language sql set search_path = public, pg_temp as $$ select pg_advisory_xact_lock(hashtext('sp_acc_ledger')) $$;

create or replace function public.sp_acc_sha(p text) returns text
language sql immutable strict set search_path = '' as $$ select encode(sha256(convert_to(p,'UTF8')),'hex') $$;

create or replace function public.sp_acc_log(p_actor uuid, p_action text, p_entity text, p_entity_id text, p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_no bigint; v_prev text; v_at timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtext('sp_acc_audit'));
  select no, row_hash into v_no, v_prev from public.sp_acc_audit order by no desc limit 1;
  v_no := coalesce(v_no, 0) + 1; v_prev := coalesce(v_prev, repeat('0', 64));
  insert into public.sp_acc_audit(no, at, actor, action, entity, entity_id, detail, prev_hash, row_hash)
  values (v_no, v_at, p_actor, p_action, p_entity, p_entity_id, coalesce(p_detail,'{}'::jsonb), v_prev,
    public.sp_acc_sha(jsonb_build_array(v_prev, v_no, to_char(v_at at time zone 'UTC','YYYYMMDDHH24MISSUS'), p_actor, p_action, p_entity, p_entity_id, coalesce(p_detail,'{}'::jsonb))::text));
end $$;

create or replace function public.sp_acc_lines_text(p_journal uuid) returns text
language sql stable set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_build_array(line_no, account_code, debit::text, credit::text, insurer_id, order_id, agent_id, product_type, tag) order by line_no)::text
  from public.sp_acc_lines where journal_id = p_journal
$$;

create or replace function public.sp_acc_journal_text(j public.sp_acc_journals) returns text
language sql stable set search_path = public, pg_temp as $$
  select jsonb_build_array(j.prev_hash, j.chain_no, j.journal_no, j.entry_date::text, j.event_date::text, j.kind, j.source_type, j.source_id, j.memo, j.total::text,
    j.reversal_of, j.created_by, to_jsonb(j.approved_by), to_char(j.posted_at at time zone 'UTC','YYYYMMDDHH24MISSUS'))::text
$$;

create or replace function public.sp_acc_period_open(p_date date) returns boolean
language sql stable set search_path = public, pg_temp as $$
  select not exists (select 1 from public.sp_acc_periods where month = date_trunc('month', p_date)::date and status = 'DITUTUP')
$$;

create or replace function public.sp_acc_today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Jakarta')::date $$;

-- ── Satu-satunya pintu untuk membukukan ─────────────────────────────────────
-- p_lines: [{"a":"1130","d":1000,"c":0,"insurer_id":..,"order_id":..,"agent_id":..,"product_type":..,"tag":..}]
create or replace function public.sp_acc_post(
  p_kind text, p_source_type text, p_source_id text, p_event_date date, p_memo text, p_lines jsonb,
  p_created_by uuid default null, p_approved_by uuid[] default '{}', p_reversal_of uuid default null
) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_id uuid := gen_random_uuid(); v_line jsonb; v_no smallint := 0; v_d numeric(18,2); v_c numeric(18,2);
  v_td numeric(18,2) := 0; v_tc numeric(18,2) := 0; v_start date; v_entry date := p_event_date; v_tries int := 0;
  v_chain bigint; v_prev text; v_seq int; v_j public.sp_acc_journals%rowtype; v_active boolean;
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) < 2 or jsonb_array_length(p_lines) > 2000 then raise exception 'ACC_LINES_INVALID'; end if;
  if p_event_date is null or p_event_date > public.sp_acc_today() then raise exception 'ACC_DATE_INVALID'; end if;
  select books_start into v_start from public.sp_acc_settings;
  if p_event_date < v_start then raise exception 'ACC_BEFORE_BOOKS'; end if;

  -- Satu jurnal pada satu waktu: nomor urut dan rantai sidik jari tidak berlubang.
  perform public.sp_acc_lock();

  -- Periode sudah ditutup: masuk ke hari pertama periode terbuka berikutnya.
  while not public.sp_acc_period_open(v_entry) loop
    v_entry := (date_trunc('month', v_entry) + interval '1 month')::date;
    v_tries := v_tries + 1;
    if v_tries > 120 or v_entry > public.sp_acc_today() then raise exception 'ACC_PERIOD_CLOSED'; end if;
  end loop;

  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_d := round(coalesce((v_line->>'d')::numeric, 0), 2); v_c := round(coalesce((v_line->>'c')::numeric, 0), 2);
    if v_d < 0 or v_c < 0 or v_d >= 1e15 or v_c >= 1e15 or (v_d > 0) = (v_c > 0) then raise exception 'ACC_LINES_INVALID'; end if;
    select active into v_active from public.sp_acc_accounts where code = v_line->>'a';
    if v_active is not true then raise exception 'ACC_ACCOUNT_INVALID'; end if;
    v_td := v_td + v_d; v_tc := v_tc + v_c;
  end loop;
  if v_td <= 0 or v_td <> v_tc then raise exception 'ACC_UNBALANCED'; end if;

  select chain_no, row_hash into v_chain, v_prev from public.sp_acc_journals order by chain_no desc limit 1;
  insert into public.sp_acc_counters(year, last_no) values (extract(year from v_entry)::int, 1)
    on conflict (year) do update set last_no = sp_acc_counters.last_no + 1 returning last_no into v_seq;

  v_j.id := v_id; v_j.chain_no := coalesce(v_chain, 0) + 1;
  v_j.journal_no := format('JU-%s-%s', extract(year from v_entry)::int, lpad(v_seq::text, 6, '0'));
  v_j.entry_date := v_entry; v_j.event_date := p_event_date; v_j.kind := p_kind; v_j.source_type := p_source_type; v_j.source_id := p_source_id;
  v_j.memo := left(btrim(p_memo), 300); v_j.total := v_td; v_j.reversal_of := p_reversal_of; v_j.created_by := p_created_by;
  v_j.approved_by := coalesce(p_approved_by, '{}'); v_j.posted_at := clock_timestamp(); v_j.prev_hash := coalesce(v_prev, repeat('0', 64));

  -- Baris disusun dulu sebagai teks yang sama persis dengan yang dibaca saat memeriksa rantai.
  v_j.row_hash := public.sp_acc_sha(public.sp_acc_journal_text(v_j) || '#' || (
    select jsonb_agg(jsonb_build_array(o, l->>'a', round(coalesce((l->>'d')::numeric,0),2)::numeric(18,2)::text, round(coalesce((l->>'c')::numeric,0),2)::numeric(18,2)::text,
      (l->>'insurer_id')::uuid, (l->>'order_id')::uuid, (l->>'agent_id')::uuid, l->>'product_type', l->>'tag') order by o)::text
    from jsonb_array_elements(p_lines) with ordinality x(l, o)));

  insert into public.sp_acc_journals select v_j.*;
  for v_line in select value from jsonb_array_elements(p_lines) loop
    v_no := v_no + 1;
    insert into public.sp_acc_lines(journal_id, line_no, account_code, debit, credit, insurer_id, order_id, agent_id, product_type, tag)
    values (v_id, v_no, v_line->>'a', round(coalesce((v_line->>'d')::numeric,0),2), round(coalesce((v_line->>'c')::numeric,0),2),
      (v_line->>'insurer_id')::uuid, (v_line->>'order_id')::uuid, (v_line->>'agent_id')::uuid, v_line->>'product_type', v_line->>'tag');
  end loop;
  return v_id;
end $$;

-- Rantai sidik jari: menghitung ulang semuanya dan menyebut baris pertama yang rusak.
create or replace function public.sp_acc_verify_chain() returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare j public.sp_acc_journals%rowtype; a public.sp_acc_audit%rowtype; v_prev text := repeat('0',64); v_n bigint := 0; v_bad text; v_an bigint := 0; v_abad bigint;
begin
  for j in select * from public.sp_acc_journals order by chain_no loop
    v_n := v_n + 1;
    if j.chain_no <> v_n or j.prev_hash <> v_prev or j.row_hash <> public.sp_acc_sha(public.sp_acc_journal_text(j) || '#' || coalesce(public.sp_acc_lines_text(j.id), '')) then v_bad := j.journal_no; exit; end if;
    v_prev := j.row_hash;
  end loop;
  v_prev := repeat('0',64);
  for a in select * from public.sp_acc_audit order by no loop
    v_an := v_an + 1;
    if a.no <> v_an or a.prev_hash <> v_prev or a.row_hash <> public.sp_acc_sha(jsonb_build_array(a.prev_hash, a.no, to_char(a.at at time zone 'UTC','YYYYMMDDHH24MISSUS'), a.actor, a.action, a.entity, a.entity_id, a.detail)::text) then v_abad := a.no; exit; end if;
    v_prev := a.row_hash;
  end loop;
  return jsonb_build_object('ok', v_bad is null and v_abad is null, 'journals', v_n, 'bad_journal', v_bad, 'audit', v_an, 'bad_audit', v_abad,
    'head', (select row_hash from public.sp_acc_journals order by chain_no desc limit 1), 'audit_head', (select row_hash from public.sp_acc_audit order by no desc limit 1));
end $$;

-- ── Membalik jurnal ─────────────────────────────────────────────────────────
/* Baris kebalikan dari satu jurnal, dengan keterangan yang sama. */
create or replace function public.sp_acc_mirror(p_journal uuid) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('a', l.account_code, 'd', l.credit, 'c', l.debit, 'insurer_id', l.insurer_id, 'order_id', l.order_id, 'agent_id', l.agent_id, 'product_type', l.product_type, 'tag', l.tag)) order by l.line_no)
  from public.sp_acc_lines l where l.journal_id = p_journal
$$;
/* Sudah dicocokkan dengan mutasi bank? plpgsql baru memeriksa tabelnya saat dipanggil: tabel pencocokan dibuat di migrasi bank. */
create or replace function public.sp_acc_line_matched(p_journal uuid) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  return exists (select 1 from public.sp_acc_lines l join public.sp_acc_match_items m on m.ledger_line_id = l.id join public.sp_acc_matches b on b.id = m.match_id and b.state = 'AKTIF' where l.journal_id = p_journal);
end $$;
/* Pembalik otomatis. Satu jurnal hanya bisa dibalik sekali, oleh orang ataupun sistem: kunci sumbernya sama. */
create or replace function public.sp_acc_reverse(p_journal uuid, p_date date, p_memo text) returns uuid
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.sp_acc_journals where reversal_of = p_journal) then return null; end if;
  if public.sp_acc_line_matched(p_journal) then raise exception 'ACC_MATCHED_TO_BANK'; end if;
  return public.sp_acc_post('PEMBALIK', 'REVERSAL', p_journal::text, greatest(p_date, (select event_date from public.sp_acc_journals where id = p_journal)), p_memo, public.sp_acc_mirror(p_journal), null, '{}', p_journal);
end $$;

-- ── Kunci akses ─────────────────────────────────────────────────────────────
-- Aturan nama: hanya fungsi berawalan sp_acc_api_ yang boleh dipanggil server.
-- Sisanya internal. Tabel: server hanya membaca; browser tidak bisa apa-apa.
-- Dipanggil di akhir setiap berkas pembukuan supaya tidak pernah ada celah
-- antara satu berkas dan berikutnya.
create or replace function public.sp_acc_lock_down() returns void
language plpgsql set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and c.relname like 'sp\_acc\_%' loop
    execute format('alter table public.%I enable row level security', r.relname);
    execute format('revoke all on public.%I from public, anon, authenticated, service_role', r.relname);
    execute format('grant select on public.%I to service_role', r.relname);
  end loop;
  for r in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'sp\_acc\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', r.sig);
    if r.proname like 'sp\_acc\_api\_%' then execute format('grant execute on function %s to service_role', r.sig); end if;
  end loop;
end $$;
select public.sp_acc_lock_down();
