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

  -- Hari yang hilang ketahuan walau saldonya kebetulan sama persis (uang keluar lalu masuk lagi).
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'lubang.csv','p',repeat('7',64),'BCA_CSV',%L,%L,2483000,2483000,'[]')$q$, f, k, d+6, d+6), 'ACC_STATEMENT_GAP');
  -- Hari yang sudah lewat tidak boleh bertambah isinya.
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'sisip.csv','p',repeat('7',64),'BCA_CSV',%L,%L,4545500,2483000,'[{"date":"%s","desc":"A","amount":-2500},{"date":"%s","desc":"B","amount":2500},{"date":"%s","desc":"C","amount":2500},{"date":"%s","desc":"SISIP","amount":-777},{"date":"%s","desc":"SISIP","amount":777},{"date":"%s","desc":"D","amount":-1065000},{"date":"%s","desc":"E","amount":-1000000}]')$q$, f, k, d+2, d+4, d+2, d+2, d+2, d+2, d+2, d+3, d+4), 'ACC_STATEMENT_CONFLICT');
  perform t.gagal(format($q$select public.sp_acc_api_import_statement(%L,%L,'nan.csv','p',repeat('7',64),'BCA_CSV',%L,%L,2483000,'NaN','[{"date":"%s","desc":"A","amount":"NaN"}]')$q$, f, k, d+5, d+5, d+5), 'ACC_AMOUNT_INVALID');

  -- Dipastikan orang kedua, setelah benar-benar membuka berkasnya.
  select id into mt from public.sp_acc_statements where file_name = 'p.csv';
  perform t.gagal(format($q$select public.sp_acc_api_confirm_statement(%L,%L)$q$, f, mt), 'ACC_FORBIDDEN');
  perform t.gagal(format($q$select public.sp_acc_api_confirm_statement(%L,%L)$q$, a, mt), 'ACC_OPEN_FIRST');
  perform t.sama('letak berkas', public.sp_acc_api_statement_file(a, mt), 'mutasi/3');
  perform public.sp_acc_api_confirm_statement(a, mt);
  perform t.gagal(format($q$select public.sp_acc_api_confirm_statement(%L,%L)$q$, m, mt), 'ACC_STATE');
  perform t.gagal('update public.sp_acc_statements set confirmed_at = now() + interval ''1 day'' where confirmed_at is not null', 'ACC_IMMUTABLE');
  perform t.gagal('update public.sp_acc_statements set closing = 0', 'ACC_IMMUTABLE');

  -- Biaya bank: batas per baris, lalu batas per bulan. Di atasnya lewat permintaan.
  perform public.sp_acc_api_import_statement(m, k, 'biaya.csv', 'mutasi/5', repeat('8',64), 'BCA_CSV', d+5, d+5, 2483000, 1282999,
    (select jsonb_agg(jsonb_build_object('date',d+5,'desc','BIAYA '||g,'amount',case g when 12 then -100001 else -100000 end)) from generate_series(1,12) g));
  select id into ln from public.sp_acc_statement_lines where description = 'BIAYA 12';
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'BIAYA_BANK')$q$, f, ln), 'ACC_NEEDS_REQUEST');
  n := 0;
  for ln in select id from public.sp_acc_statement_lines where description like 'BIAYA %' and amount = -100000 order by seq loop
    begin perform public.sp_acc_api_match(f, ln, 'BIAYA_BANK'); exception when others then if sqlerrm <> 'ACC_NEEDS_REQUEST' then raise; end if; n := n + 1; end;
  end loop;
  perform t.sama('batas bulanan menahan sisanya', n >= 1 and (select sum(debit) from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.account_code = '6910' and j.event_date = d+5) <= 1000000, true);

  -- Potongan penyedia: sampai Rp10.000 per pembayaran bebas, sampai 4% hanya oleh penyetuju, lebih dari itu ditolak.
  perform public.sp_acc_api_import_statement(m, k, 'potongan.csv', 'mutasi/6', repeat('9',64), 'BCA_CSV', d+6, d+6, 1282999, 1537499, jsonb_build_array(jsonb_build_object('date',d+6,'desc','XENDIT KURANG','amount',254500)));
  select id into ln from public.sp_acc_statement_lines where description = 'XENDIT KURANG';
  select ledger_line_id into it from public.sp_acc_open_items() where account_code = '1130' and open_amount = 265000 limit 1;
  perform t.gagal(format($q$select public.sp_acc_api_match(%L,%L,'PASANGKAN','[{"id":"%s","amount":265000}]')$q$, f, ln, it), 'ACC_FEE_NEEDS_APPROVER');
  perform public.sp_acc_api_match(a, ln, 'PASANGKAN', jsonb_build_array(jsonb_build_object('id',it,'amount',265000)));
  -- Jurnal bank tidak mengaku disetujui siapa pun.
  perform t.sama('jurnal bank tanpa penyetuju', (select count(*)::int from public.sp_acc_journals where kind = 'BANK' and approved_by <> '{}'), 0);
end $$;
