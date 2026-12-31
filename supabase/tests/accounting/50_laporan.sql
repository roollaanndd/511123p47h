-- Laporan saling cocok, tutup buku, dan pemeriksaan harian menangkap kecurangan.
do $$
declare
  m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003';
  s date := (select books_start from public.sp_acc_settings); h date := public.sp_acc_today(); r jsonb; c jsonb; laba numeric; aset numeric; kewajiban numeric; ekuitas numeric; q uuid; x text;
begin
  -- Sewa pada tes sebelumnya dibayar tanpa modal: cek titipan harus gagal, lalu lulus setelah modal masuk.
  update public.sp_withdrawals set l1_approved_by = a;
  if (select (v->>'ok')::boolean from jsonb_array_elements(public.sp_acc_run_checks(null)->'results') v where v->>'key' = 'TITIPAN_TERTUTUP') then raise exception 'titipan terpakai tidak ketahuan'; end if;
  perform public.sp_acc_post('MANUAL','UJI','modal', h, 'Modal disetor', '[{"a":"1140","d":10000000},{"a":"3110","c":10000000}]');
  r := public.sp_acc_api_balances(f, s, h);
  select coalesce(sum((v->>'credit')::numeric - (v->>'debit')::numeric),0) into laba from jsonb_array_elements(r) v where v->>'kind' in ('PENDAPATAN','BEBAN');
  select coalesce(sum((v->>'opening')::numeric + (v->>'debit')::numeric - (v->>'credit')::numeric),0) into aset from jsonb_array_elements(r) v where v->>'kind' = 'ASET';
  select coalesce(sum((v->>'credit')::numeric - (v->>'debit')::numeric - (v->>'opening')::numeric),0) into kewajiban from jsonb_array_elements(r) v where v->>'kind' = 'KEWAJIBAN';
  select coalesce(sum((v->>'credit')::numeric - (v->>'debit')::numeric - (v->>'opening')::numeric),0) into ekuitas from jsonb_array_elements(r) v where v->>'kind' = 'EKUITAS';
  perform t.sama('neraca seimbang', aset, kewajiban + ekuitas + laba);
  c := public.sp_acc_api_cashflow(f, s, h);
  perform t.sama('arus kas = perubahan kas', (select sum((v->>'in')::numeric - (v->>'out')::numeric) from jsonb_array_elements(c->'rows') v), (c->>'closing')::numeric - (c->>'opening')::numeric);
  perform t.sama('laba bulanan = laba rugi', (select -sum((v->>'net')::numeric) from jsonb_array_elements(public.sp_acc_api_monthly(f, s, h)) v), laba);
  perform t.sama('per asuransi', (select sum((v->>'income')::numeric) from jsonb_array_elements(public.sp_acc_api_by(f, s, h, 'ASURANSI')) v),
    (select sum((v->>'credit')::numeric - (v->>'debit')::numeric) from jsonb_array_elements(r) v where v->>'section' = 'PENDAPATAN_USAHA'));
  c := public.sp_acc_api_ledger(f, '1111', s, h);
  perform t.sama('buku besar bersaldo akhir', (c->'rows'->-1->>'balance')::numeric, t.saldo('1111'));
  perform t.sama('jurnal terbaca', (public.sp_acc_api_journals(f, s, h, null, 'sewa')->>'total')::int, 1);
  perform t.sama('tanda persen bukan wildcard', (public.sp_acc_api_journals(f, s, h, null, '%')->>'total')::int, 0);
  perform t.sama('umur utang premi', jsonb_array_length(public.sp_acc_api_aging(f, 'UTANG_PREMI')) > 0, true);
  perform public.sp_acc_api_overview(f);

  c := public.sp_acc_api_run_checks(f);
  if exists (select 1 from jsonb_array_elements(c->'results') v where not (v->>'ok')::boolean and v->>'level' = 'KRITIS') then raise exception 'cek kritis gagal: %', (select jsonb_agg(v) from jsonb_array_elements(c->'results') v where not (v->>'ok')::boolean); end if;
end $$;

create or replace function t.cek_gagal(p_ubah text, p_kunci text) returns void language plpgsql as $$
declare c jsonb;
begin
  begin
    execute p_ubah; c := public.sp_acc_run_checks(null);
    if not exists (select 1 from jsonb_array_elements(c->'results') v where v->>'key' = p_kunci and not (v->>'ok')::boolean) then raise exception 'Cek % tidak menangkap: %', p_kunci, p_ubah; end if;
    raise exception 'GULUNG_BALIK';
  exception when others then if sqlerrm <> 'GULUNG_BALIK' then raise; end if; end;
end $$;
select t.cek_gagal('update public.sp_agent_wallets set balance = balance + 5000000', 'RINCIAN_DOMPET');
select t.cek_gagal('update public.sp_agent_wallets set balance = balance + 5000000', 'DOMPET_MITRA');
select t.cek_gagal('insert into public.sp_coin_ledger(agent_id,type,coins,rp_value) values (gen_random_uuid(),''EARNED'',900,900000)', 'KOIN_MITRA');
select t.cek_gagal('update public.sp_payments set paid_amount = 1 where external_id = ''XND-1''', 'SUMBER_TIDAK_BERUBAH');
select t.cek_gagal('update public.sp_withdrawals set l1_approved_by = null', 'PENCAIRAN_DISETUJUI');
select t.cek_gagal('update public.sp_withdrawals set l1_approved_by = agent_id', 'PENCAIRAN_DISETUJUI');
select t.cek_gagal('insert into public.sp_withdrawals(agent_id,amount,net_amount,bank_code,account_number,account_holder_name) values (gen_random_uuid(),10000,5000,''CTH'',''0'',''B'')', 'REKENING_MITRA_UNIK');
select t.cek_gagal($q$select public.sp_acc_post('MANUAL','UJI','pakai-titipan', public.sp_acc_today(), 'Kas habis', '[{"a":"6990","d":90000000},{"a":"1190","c":90000000}]')$q$, 'TITIPAN_TERTUTUP');
-- Jurnal terakhir dihapus lewat jalan belakang: rantai tetap utuh, tetapi jumlahnya berkurang.
select t.cek_gagal($q$do $d$ declare j uuid := (select id from public.sp_acc_journals order by chain_no desc limit 1); begin
  alter table public.sp_acc_lines disable trigger all; alter table public.sp_acc_journals disable trigger all; alter table public.sp_acc_requests disable trigger all;
  update public.sp_acc_requests set journal_id = null where journal_id = j; delete from public.sp_acc_lines where journal_id = j; delete from public.sp_acc_journals where id = j; end $d$$q$, 'JURNAL_TIDAK_BERKURANG');

-- Jejak audit dipotong dari ujungnya, dan satu pemeriksaan dihapus supaya buktinya hilang.
select t.cek_gagal($q$do $d$ begin alter table public.sp_acc_audit disable trigger all; delete from public.sp_acc_audit where no = (select max(no) from public.sp_acc_audit); end $d$$q$, 'JURNAL_TIDAK_BERKURANG');
select t.cek_gagal($q$do $d$ begin alter table public.sp_acc_check_runs disable trigger all; delete from public.sp_acc_check_runs where no = 1; end $d$$q$, 'JURNAL_TIDAK_BERKURANG');
-- Sekali rusak, tandanya tetap ada di pemeriksaan-pemeriksaan berikutnya.
select t.cek_gagal($q$do $d$ declare j uuid := (select id from public.sp_acc_journals order by chain_no desc limit 1); begin
  alter table public.sp_acc_lines disable trigger all; alter table public.sp_acc_journals disable trigger all; alter table public.sp_acc_requests disable trigger all;
  update public.sp_acc_requests set journal_id = null where journal_id = j; delete from public.sp_acc_lines where journal_id = j; delete from public.sp_acc_journals where id = j;
  perform public.sp_acc_run_checks(null); perform public.sp_acc_run_checks(null); end $d$$q$, 'JURNAL_TIDAK_BERKURANG');
-- Sumber diubah setelah dibukukan: polis, diskon, komisi, koin.
select t.cek_gagal('update public.sp_policy_orders set total_premium = total_premium + 1 where client_name = ''Nasabah A''', 'SUMBER_TIDAK_BERUBAH');
select t.cek_gagal('update public.sp_policy_orders set insurer_id = ''00000000-0000-4000-9000-000000000002'' where client_name = ''Nasabah A''', 'SUMBER_TIDAK_BERUBAH');
select t.cek_gagal('update public.sp_policy_revenue set ojk_commission_amount = 1 where ojk_commission_amount = 700000', 'SUMBER_TIDAK_BERUBAH');
select t.cek_gagal('update public.sp_coin_ledger set rp_value = rp_value + 1 where type = ''EARNED''', 'SUMBER_TIDAK_BERUBAH');
select t.cek_gagal($q$select public.sp_acc_post('MANUAL','UJI','pindah-gantung', public.sp_acc_today(), 'Pemindahan menggantung', '[{"a":"1180","d":5000},{"a":"1190","c":5000}]')$q$, 'PEMINDAHAN_TUNTAS');
select t.cek_gagal($q$select public.sp_acc_post('MANUAL','UJI','komisi-tertahan', public.sp_acc_today(), 'Komisi tertahan', jsonb_build_array(jsonb_build_object('a','1330','d',7000,'order_id',(select id from public.sp_policy_orders where client_name = 'Nasabah F')), '{"a":"2130","c":7000}'::jsonb))$q$, 'KOMISI_TERTAHAN');

-- Tutup buku.
do $$
declare m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003'; g uuid := '00000000-0000-4000-8000-000000000004'; s date := (select books_start from public.sp_acc_settings); r jsonb; q uuid; x text; h date := public.sp_acc_today();
begin
  perform t.gagal(format($q$select public.sp_acc_api_close_period(%L,%L)$q$, f, s), 'ACC_FORBIDDEN');
  r := public.sp_acc_api_close_period(a, h); perform t.sama('bulan berjalan', r->'blockers'->>'bulan_belum_selesai', 'true');
  -- Bulan sebelumnya harus ditutup dulu, walau kosong; mutasi harus sudah dipastikan orang kedua.
  r := public.sp_acc_api_close_period(m, (s + interval '1 month')::date, 'Mencoba melompati satu bulan'); perform t.sama('tidak bisa melompat', r->'blockers'->>'bulan_sebelumnya_terbuka', to_char(s,'YYYY-MM'));
  perform t.sama('mutasi belum dipastikan menahan', (public.sp_acc_close_blockers(public.sp_acc_today() - 8)->>'mutasi_belum_dipastikan')::int > 0, true);
  r := public.sp_acc_api_close_period(m, (s - interval '1 month')::date, 'Sebelum buku dimulai'); perform t.sama('sebelum buku', r->'blockers'->>'sebelum_buku', 'true');
  r := public.sp_acc_api_close_period(m, s, 'Mulai pembukuan, rekening belum ada mutasinya');
  perform t.sama('ditutup', (r->>'closed')::boolean, true);
  perform t.gagal(format($q$select public.sp_acc_api_close_period(%L,%L)$q$, m, s), 'ACC_STATE');
  -- Membuka lagi butuh orang lain yang senior.
  q := public.sp_acc_api_request(a, 'BUKA_PERIODE', h, 'Ada faktur terlambat', jsonb_build_object('month', s), 'kunci-0100'); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x);
  perform t.sama('terbuka lagi', public.sp_acc_period_open(s), true);
end $$;
