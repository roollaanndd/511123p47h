-- Inti: seimbang, terkunci, periode, rantai sidik jari, akses.
create schema if not exists t;
create or replace function t.gagal(p_sql text, p_kode text) returns void language plpgsql as $$
begin
  begin execute p_sql; exception when others then
    if sqlerrm not like '%'||p_kode||'%' then raise exception 'Mengharapkan %, dapat: %', p_kode, sqlerrm; end if; return;
  end;
  raise exception 'Mengharapkan % tetapi berhasil: %', p_kode, p_sql;
end $$;
create or replace function t.sama(p_label text, p_dapat anyelement, p_harus anyelement) returns void language plpgsql as $$
begin if p_dapat is distinct from p_harus then raise exception '%: dapat %, harus %', p_label, p_dapat, p_harus; end if; end $$;
create or replace function t.saldo(p_akun text) returns numeric language sql as $$ select coalesce(sum(debit-credit),0) from public.sp_acc_lines where account_code = p_akun $$;

insert into public.sp_users(id,email,name,role) values
 ('00000000-0000-4000-8000-000000000001','m@contoh.test','Master','MASTER_ADMIN'),
 ('00000000-0000-4000-8000-000000000002','a@contoh.test','Admin','ADMIN'),
 ('00000000-0000-4000-8000-000000000003','f@contoh.test','Staf keuangan','FINANCE'),
 ('00000000-0000-4000-8000-000000000004','g@contoh.test','Manajer keuangan','FINANCE_MANAGER'),
 ('00000000-0000-4000-8000-000000000005','o@contoh.test','Operator','OPERATOR'),
 ('00000000-0000-4000-8000-000000000006','p@contoh.test','Mitra','AGENT');

-- Peran saja tidak cukup: selain Master Admin, orangnya harus ditunjuk dulu.
do $$ begin
  perform t.gagal($q$select public.sp_acc_require('00000000-0000-4000-8000-000000000002','LIHAT')$q$, 'ACC_NOT_APPOINTED');
  perform t.gagal($q$select public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','SENIOR',true)$q$, 'ACC_NOT_APPOINTED');
  perform public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','SENIOR',true);
  perform public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','SENIOR',true);
  perform public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','SETUJU',true);
  -- Peran membatasi tingkat tertingginya, apa pun yang ditulis di daftar.
  perform t.sama('admin paling tinggi penyetuju', public.sp_acc_level('00000000-0000-4000-8000-000000000002'), 3);
  perform t.sama('staf paling tinggi pencatat', public.sp_acc_level('00000000-0000-4000-8000-000000000003'), 2);
  perform t.gagal($q$select public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003','BUAT',true)$q$, 'ACC_FORBIDDEN');
  perform t.gagal($q$select public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','LIHAT',true)$q$, 'ACC_INPUT_INVALID');
  perform t.gagal($q$select public.sp_acc_api_set_person('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005','BUAT',true)$q$, 'ACC_INPUT_INVALID');
end $$;

-- Buku dimulai awal bulan lalu untuk pengujian.
update public.sp_acc_settings set books_start = (date_trunc('month', public.sp_acc_today()) - interval '2 months')::date;

do $$
declare v uuid; b date := (select books_start from public.sp_acc_settings);
begin
  v := public.sp_acc_post('MANUAL','UJI','1', b, 'Jurnal uji', '[{"a":"6110","d":1000.50,"tag":"x"},{"a":"1140","c":1000.50}]');
  perform t.sama('nomor', (select journal_no from public.sp_acc_journals where id = v), format('JU-%s-000001', extract(year from b)::int));
  perform t.sama('rantai', (public.sp_acc_verify_chain()->>'ok')::boolean, true);
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','1', public.sp_acc_today(), 'Kembar', '[{"a":"6110","d":1},{"a":"1140","c":1}]')$q$, 'sp_acc_journals_source');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','2', public.sp_acc_today(), 'Timpang', '[{"a":"6110","d":2},{"a":"1140","c":1}]')$q$, 'ACC_UNBALANCED');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','3', public.sp_acc_today(), 'Negatif', '[{"a":"6110","d":-2},{"a":"1140","c":-2}]')$q$, 'ACC_LINES_INVALID');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','3n', public.sp_acc_today(), 'Bukan angka', '[{"a":"6110","d":"NaN"},{"a":"1140","c":"NaN"}]')$q$, 'ACC_LINES_INVALID');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','4', public.sp_acc_today(), 'Dua sisi', '[{"a":"6110","d":2,"c":2},{"a":"1140","c":2}]')$q$, 'ACC_LINES_INVALID');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','5', public.sp_acc_today(), 'Akun ngawur', '[{"a":"9999","d":2},{"a":"1140","c":2}]')$q$, 'ACC_ACCOUNT_INVALID');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','6', public.sp_acc_today()+1, 'Besok', '[{"a":"6110","d":2},{"a":"1140","c":2}]')$q$, 'ACC_DATE_INVALID');
  perform t.gagal($q$select public.sp_acc_post('MANUAL','UJI','7', date '2020-01-01', 'Lama', '[{"a":"6110","d":2},{"a":"1140","c":2}]')$q$, 'ACC_BEFORE_BOOKS');
  perform t.gagal('update public.sp_acc_journals set memo = ''ubah''', 'ACC_IMMUTABLE');
  perform t.gagal('delete from public.sp_acc_lines', 'ACC_IMMUTABLE');
  perform t.gagal('truncate public.sp_acc_audit', 'ACC_IMMUTABLE');
  -- Periode ditutup: kejadian lama masuk ke bulan terbuka berikutnya, tanggal kejadiannya tetap.
  insert into public.sp_acc_periods(month,status,changed_by) values (b,'DITUTUP','00000000-0000-4000-8000-000000000001');
  v := public.sp_acc_post('OTOMATIS','UJI','8', b + 3, 'Terlambat', '[{"a":"6110","d":5},{"a":"1140","c":5}]');
  perform t.sama('tanggal buku', (select entry_date from public.sp_acc_journals where id = v), (b + interval '1 month')::date);
  perform t.sama('tanggal kejadian', (select event_date from public.sp_acc_journals where id = v), b + 3);
  delete from public.sp_acc_periods;
  perform public.sp_acc_log('00000000-0000-4000-8000-000000000001','UJI_JEJAK','uji',null,'{"b":1,"a":"x"}');
  perform t.sama('rantai 2', (public.sp_acc_verify_chain()->>'ok')::boolean, true);
end $$;

-- Pagar kedua saat commit: menyisipkan baris timpang langsung sebagai pemilik database pun gagal.
do $$ begin
  begin
    insert into public.sp_acc_lines(journal_id,line_no,account_code,debit) select id, 9, '6110', 7 from public.sp_acc_journals limit 1;
    set constraints all immediate;
    raise exception 'lolos';
  exception when others then if sqlerrm not like '%ACC_UNBALANCED%' then raise; end if; end;
end $$;

-- Mengubah baris lewat jalan belakang (pengunci dimatikan) memutus rantai.
do $$ declare r jsonb; begin
  begin
    alter table public.sp_acc_journals disable trigger sp_acc_journals_kunci;
    update public.sp_acc_journals set memo = 'diubah diam-diam' where chain_no = 1;
    r := public.sp_acc_verify_chain();
    if (r->>'ok')::boolean or r->>'bad_journal' is null then raise exception 'rantai tidak mendeteksi: %', r; end if;
    raise exception 'GULUNG_BALIK';
  exception when others then if sqlerrm <> 'GULUNG_BALIK' then raise; end if; end;
end $$;

-- Akses: service_role hanya membaca, browser tidak bisa apa-apa.
do $$
declare r record;
begin
  perform t.sama('operator', (select count(*) from (select public.sp_acc_require('00000000-0000-4000-8000-000000000001','LIHAT')) x), 1::bigint);
  perform t.gagal($q$select public.sp_acc_require('00000000-0000-4000-8000-000000000005','LIHAT')$q$, 'ACC_FORBIDDEN');
  perform t.gagal($q$select public.sp_acc_require('00000000-0000-4000-8000-000000000006','LIHAT')$q$, 'ACC_FORBIDDEN');
  perform t.gagal($q$select public.sp_acc_require('00000000-0000-4000-8000-000000000003','SETUJU')$q$, 'ACC_FORBIDDEN');
  perform t.gagal($q$select public.sp_acc_require('00000000-0000-4000-8000-000000000002','SENIOR')$q$, 'ACC_FORBIDDEN');
  for r in select c.relname, x.rolname, p.priv from pg_class c join pg_namespace n on n.oid = c.relnamespace and n.nspname = 'public', (values ('anon'),('authenticated'),('service_role')) x(rolname), (values ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE')) p(priv)
           where c.relkind = 'r' and c.relname like 'sp\_acc\_%' and has_table_privilege(x.rolname, c.oid, p.priv) loop
    if not (r.rolname = 'service_role' and r.priv = 'SELECT') then raise exception 'Akses berlebih: % % %', r.relname, r.rolname, r.priv; end if;
  end loop;
  for r in select p.proname, x.rolname from pg_proc p join pg_namespace n on n.oid = p.pronamespace and n.nspname = 'public', (values ('anon'),('authenticated'),('service_role')) x(rolname)
           where p.proname like 'sp\_acc\_%' and has_function_privilege(x.rolname, p.oid, 'EXECUTE') loop
    if not (r.rolname = 'service_role' and r.proname like 'sp\_acc\_api\_%') then raise exception 'Fungsi terbuka: % %', r.proname, r.rolname; end if;
  end loop;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname='public' and c.relname like 'sp\_acc\_%' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS mati'; end if;
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'sp\_acc\_%' and p.prosecdef and not coalesce(array_to_string(p.proconfig,',') like '%search_path=%', false)) then raise exception 'SECURITY DEFINER tanpa search_path'; end if;
end $$;
