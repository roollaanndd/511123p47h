-- Mutasi bank: seimbang, menyambung, tidak bisa dobel, dan pencocokan.
do $$
declare
  m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003';
  k uuid; k2 uuid; d date := public.sp_acc_today() - 8; r jsonb; ln uuid; it uuid; it2 uuid; mt uuid; n int; v numeric;
begin
  perform t.gagal(format($q$select public.sp_acc_api_add_bank_account(%L,'Titipan','BCA','1234',repeat('a',64),'TITIPAN')$q$, a), 'ACC_FORBIDDEN');
  k := public.sp_acc_api_add_bank_account(m,'Titipan premi','BCA','1234',repeat('a',64),'TITIPAN');
  k2 := public.sp_acc_api_add_bank_account(m,'Operasional','MANDIRI','5678',repeat('b',64),'OPERASIONAL');
  perform t.sama('kode akun kedua', (select account_code from public.sp_acc_bank_accounts where id = k2), '1112');
  perform t.gagal(format($q$select public.sp_acc_api_add_bank_account(%L,'Lagi','BCA','1234',repeat('a',64),'TITIPAN')$q$, m), 'ACC_BANK_EXISTS');

  -- Saldo tidak cocok ditolak seluruhnya.
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'x.pdf','p',repeat('1',64),'BCA_CSV',%L,%L,0,999,'[{"date":"%s","desc":"SETOR","amount":1000}]')$q$, f, k, d, d, d), 'ACC_STATEMENT_BALANCE');
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'x.pdf','p',repeat('1',64),'BCA_CSV',%L,%L,0,1000,'[{"date":"%s","desc":"SETOR","amount":1000,"balance":900}]')$q$, f, k, d, d, d), 'ACC_STATEMENT_BALANCE');
  perform t.sama('tidak ada sisa', (select count(*)::int from public.sp_acc_statements), 0);

  r := public.sp_acc_api_import_statement(f, k, 'mutasi.csv', 'mutasi/1', repeat('1',64), 'BCA_CSV', d, d+2, 0, 4548000, jsonb_build_array(
    jsonb_build_object('date',d,'desc','XENDIT SETTLEMENT','amount',3480500,'balance',3480500),
    jsonb_build_object('date',d+1,'desc','TRSF DARI NASABAH B','amount',1065000,'balance',4545500),
    jsonb_build_object('date',d+2,'desc','BIAYA ADM','amount',-2500,'balance',4543000),
    jsonb_build_object('date',d+2,'desc','TIDAK JELAS','amount',2500,'balance',4545500),
    jsonb_build_object('date',d+2,'desc','TIDAK JELAS','amount',2500,'balance',4548000)));
  perform t.sama('baris baru', (r->>'new')::int, 5);
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'x.pdf','p',repeat('1',64),'BCA_CSV',%L,%L,0,0,'[]')$q$, f, k, d, d), 'ACC_STATEMENT_DUPLICATE');
  -- Berkas lain untuk hari yang sama, isi sama: tidak ada yang masuk dua kali.
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'y.pdf','p',repeat('2',64),'BCA_PDF',%L,%L,4545500,4548000,'[{"date":"%s","desc":"LAIN CARA TULIS","amount":2500}]')$q$, f, k, d+2, d+2, d+2), 'ACC_STATEMENT_CONFLICT');
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'y.pdf','p',repeat('2',64),'BCA_PDF',%L,%L,4545500,4548000,'[{"date":"%s","desc":"BIAYA","amount":-2500},{"date":"%s","desc":"A","amount":2500},{"date":"%s","desc":"B","amount":2500}]')$q$, f, k, d+2, d+2, d+2, d+2, d+2), 'ACC_STATEMENT_DUPLICATE');
  -- Tumpang tindih sehari dan ada baris baru: hanya yang baru masuk.
  r := public.sp_acc_api_import_statement(f, k, 'lanjut.pdf', 'mutasi/2', repeat('3',64), 'BCA_PDF', d+2, d+3, 4545500, 3483000, jsonb_build_array(
    jsonb_build_object('date',d+2,'desc','BIAYA ADM','amount',-2500), jsonb_build_object('date',d+2,'desc','X','amount',2500), jsonb_build_object('date',d+2,'desc','X','amount',2500), jsonb_build_object('date',d+3,'desc','TRSF KE NASABAH B','amount',-1065000)));
  perform t.sama('hanya yang baru', (r->>'new')::int, 1);
  -- Hari yang hilang ketahuan.
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'z.pdf','p',repeat('4',64),'BCA_PDF',%L,%L,9999,9999,'[]')$q$, f, k, d+5, d+6), 'ACC_STATEMENT_GAP');
  perform t.gagal('update public.sp_acc_statement_lines set amount = 1', 'ACC_IMMUTABLE');

  -- Penyelesaian penyedia: 3.485.000 dikurangi biaya 4.500 = 3.480.500
  select id into ln from public.sp_acc_statement_lines where description = 'XENDIT SETTLEMENT';
  select ledger_line_id into it from public.sp_acc_open_items() where account_code = '1130' and direction = 'MASUK' and open_amount = 3485000;
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'PASANGKAN','[{"id":"%s","amount":3400000}]')$q$, f, ln, it), 'ACC_AMOUNT_MISMATCH');
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'PASANGKAN','[{"id":"%s","amount":9400000}]')$q$, f, ln, it), 'ACC_AMOUNT_INVALID');
  v := t.saldo('5140');
  mt := public.sp_acc_api_match(f, ln, 'PASANGKAN', jsonb_build_array(jsonb_build_object('id',it,'amount',3485000)), 97);
  perform t.sama('saldo bank di buku', t.saldo('1111'), 3480500::numeric);
  perform t.sama('biaya penyedia', t.saldo('5140') - v, 4500::numeric);
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'TAHAN')$q$, f, ln), 'ACC_ALREADY_MATCHED');
  perform t.sama('butir tertutup', (select count(*)::int from public.sp_acc_open_items() where ledger_line_id = it), 0);

  -- Uang masuk tidak bisa dipasangkan ke uang keluar.
  select id into ln from public.sp_acc_statement_lines where description = 'TRSF DARI NASABAH B';
  select ledger_line_id into it from public.sp_acc_open_items() where account_code = '1190' and open_amount = 1065000;
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'PASANGKAN','[{"id":"%s","amount":1065000}]')$q$, f, ln, it), 'ACC_DIRECTION');
  select ledger_line_id into it2 from public.sp_acc_open_items() where account_code = '1140' and open_amount = 1065000;
  perform public.sp_acc_api_match(f, ln, 'PASANGKAN', jsonb_build_array(jsonb_build_object('id',it2,'amount',1065000)));
  select id into ln from public.sp_acc_statement_lines where description = 'TRSF KE NASABAH B';
  perform public.sp_acc_api_match(f, ln, 'PASANGKAN', jsonb_build_array(jsonb_build_object('id',it,'amount',1065000)));

  select id into ln from public.sp_acc_statement_lines where description = 'BIAYA ADM';
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'BUNGA')$q$, f, ln), 'ACC_DIRECTION');
  perform public.sp_acc_api_match(f, ln, 'BIAYA_BANK');
  -- Belum dikenali, lalu dikenali belakangan.
  select id into ln from public.sp_acc_statement_lines where description = 'TIDAK JELAS' order by seq limit 1;
  perform public.sp_acc_api_match(f, ln, 'TAHAN');
  perform t.sama('belum dikenali', t.saldo('2180'), -2500::numeric);
  perform public.sp_acc_api_match(f, ln, 'BUNGA');
  perform t.sama('belum dikenali kosong lagi', t.saldo('2180'), 0::numeric);
  -- Batal cocok: staf tidak boleh, penyetuju boleh dengan alasan.
  perform t.gagal(format($q$select public.sp_acc_api_undo_match(%L,%L,'Salah pilih')$q$, f, ln), 'ACC_FORBIDDEN');
  perform t.gagal(format($q$select public.sp_acc_api_undo_match(%L,%L,'')$q$, a, ln), 'ACC_REASON_REQUIRED');
  perform public.sp_acc_api_undo_match(a, ln, 'Salah pilih');
  perform t.sama('kembali menunggu', (select status from public.sp_acc_statement_lines where id = ln), 'BARU');
  perform public.sp_acc_api_match(f, ln, 'BUNGA');
  select id into ln from public.sp_acc_statement_lines where status = 'BARU';
  perform public.sp_acc_api_match(f, ln, 'TAHAN');
  perform t.sama('buku = mutasi', t.saldo('1111'), 3483000::numeric);
  perform t.sama('rantai', (public.sp_acc_verify_chain()->>'ok')::boolean, true);

  -- Pindah antar rekening: dua sisi bertemu di 1180.
  perform public.sp_acc_api_import_statement(f, k, 'p.csv', 'mutasi/3', repeat('5',64), 'BCA_CSV', d+4, d+4, 3483000, 2483000, jsonb_build_array(jsonb_build_object('date',d+4,'desc','KE OPERASIONAL','amount',-1000000)));
  perform public.sp_acc_api_import_statement(f, k2, 'q.csv', 'mutasi/4', repeat('6',64), 'MANDIRI_CSV', d+4, d+4, 0, 1000000, jsonb_build_array(jsonb_build_object('date',d+4,'desc','DARI TITIPAN','amount',1000000)));
  select id into ln from public.sp_acc_statement_lines where description = 'KE OPERASIONAL'; perform public.sp_acc_api_match(f, ln, 'PINDAH');
  select ledger_line_id into it from public.sp_acc_open_items() where account_code = '1180';
  perform t.sama('sisi pindah menunggu', it is not null, true);
  select id into ln from public.sp_acc_statement_lines where description = 'DARI TITIPAN'; perform public.sp_acc_api_match(f, ln, 'PASANGKAN', jsonb_build_array(jsonb_build_object('id',it,'amount',1000000)));
  perform t.sama('1180 nol', t.saldo('1180'), 0::numeric);
end $$;
