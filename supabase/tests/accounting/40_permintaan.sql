-- Permintaan: pembuat bukan penyetuju, dua orang untuk nominal besar, isi terkunci.
do $$
declare
  m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003'; g uuid := '00000000-0000-4000-8000-000000000004'; o uuid := '00000000-0000-4000-8000-000000000005';
  dok text := 'dokumen/' || repeat('ab', 32) || '.pdf';
  h date := public.sp_acc_today(); q uuid; x text; r jsonb; j uuid; ins uuid := '00000000-0000-4000-9000-000000000001'; ids jsonb; v numeric; w numeric;
begin
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Sewa','{"account":"6210","amount":1000}','kunci-0001')$q$, o, h), 'ACC_FORBIDDEN');
  r := public.sp_acc_api_preview(f, 'BEBAN', h, '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}');
  perform t.sama('pratinjau', jsonb_array_length(r->'lines'), 3);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Tanpa bukti','{"account":"6210","amount":1000000}','kunci-0000')$q$, f, h), 'ACC_DOCUMENT_REQUIRED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Kunci aneh','{"account":"6210","amount":1000,"__proto__":1}','kunci-0000')$q$, f, h), 'ACC_INPUT_INVALID');
  q := public.sp_acc_api_request(f, 'BEBAN', h, 'Sewa kantor Januari', '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}', 'kunci-0001', dok);
  perform t.sama('aman diulang', public.sp_acc_api_request(f, 'BEBAN', h, 'Sewa kantor Januari', '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}', 'kunci-0001', dok), q);
  select content_hash into x from public.sp_acc_requests where id = q;
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, f, q, x), 'ACC_FORBIDDEN');
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,'lain')$q$, a, q), 'ACC_CHANGED');
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'TOLAK','',%L)$q$, a, q, x), 'ACC_REASON_REQUIRED');
  perform t.sama('belum dibukukan', t.saldo('6210'), 0::numeric);
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x);
  perform t.sama('selesai', r->>'status', 'SELESAI');
  perform t.sama('beban', t.saldo('6210'), 3000000::numeric);
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, m, q, x), 'ACC_STATE');
  perform t.gagal('update public.sp_acc_requests set amount = 1', 'ACC_IMMUTABLE');

  -- Pembuat yang juga penyetuju tidak bisa menyetujui miliknya sendiri.
  q := public.sp_acc_api_request(a, 'PENDAPATAN_LAIN', h, 'Pengembalian deposit', '{"account":"4990","amount":50000,"received":true}', 'kunci-0002'); select content_hash into x from public.sp_acc_requests where id = q;
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, a, q, x), 'ACC_SELF_APPROVAL');
  perform t.gagal(format($q$select public.sp_acc_api_cancel_request(%L,%L)$q$, f, q), 'ACC_FORBIDDEN');
  perform public.sp_acc_api_cancel_request(a, q);

  -- Rp25 juta ke atas: dua penyetuju, salah satunya senior.
  q := public.sp_acc_api_request(f, 'BEBAN', h, 'Jasa hukum', '{"account":"6510","amount":25000000}', 'kunci-0003', dok); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x); perform t.sama('satu belum cukup', r->>'status', 'MENUNGGU');
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, a, q, x), 'ACC_ALREADY_DECIDED');
  r := public.sp_acc_api_decide(g, q, 'SETUJU', null, x); perform t.sama('dua tanpa senior belum cukup', r->>'status', 'MENUNGGU');
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); perform t.sama('senior melengkapi', r->>'status', 'SELESAI');
  -- Memecah nilai besar tidak menghindari orang kedua: yang dihitung jumlah sehari dari orang yang sama.
  q := public.sp_acc_api_request(f, 'BEBAN', h, 'Pecahan kecil', '{"account":"6510","amount":10000}', 'kunci-0004'); select content_hash into x from public.sp_acc_requests where id = q;
  perform t.sama('pecahan ikut dua orang', (select need_approvals::int from public.sp_acc_requests where id = q), 2);
  -- Persetujuan orang yang aksesnya dicabut sebelum lengkap tidak dihitung.
  r := public.sp_acc_api_decide(g, q, 'SETUJU', null, x);
  perform public.sp_acc_api_set_person(m, g, 'SETUJU', false);
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); perform t.sama('persetujuan yang dicabut tidak dihitung', r->>'status', 'MENUNGGU');
  perform public.sp_acc_api_set_person(m, g, 'SETUJU', true);
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x); perform t.sama('lengkap', r->>'status', 'SELESAI');
  -- Senior yang mencatat sendiri tetap butuh dua orang lain; bila orangnya tidak ada, ditolak di depan.
  perform public.sp_acc_api_set_person(m, g, 'BUAT', true);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Besar','{"account":"6510","amount":25000000}','kunci-0004',%L)$q$, m, h, dok), 'ACC_NO_APPROVER');
  perform public.sp_acc_api_set_person(m, g, 'SETUJU', true);
  -- Membayar melebihi utang yang tercatat.
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BAYAR',%L,'Lebih','{"account":"2210","amount":99000000}','kunci-0015',%L)$q$, f, h, dok), 'ACC_OVER_BALANCE');

  -- Jurnal manual tidak boleh menyentuh akun kontrol.
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Curang','{"lines":[{"a":"2130","d":1000},{"a":"4990","c":1000}]}','kunci-0005')$q$, f, h), 'ACC_ACCOUNT_LOCKED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Curang','{"lines":[{"a":"2120","d":1000},{"a":"4990","c":1000}]}','kunci-0005')$q$, f, h), 'ACC_ACCOUNT_LOCKED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Curang','{"lines":[{"a":"1111","d":1000},{"a":"4990","c":1000}]}','kunci-0005')$q$, f, h), 'ACC_ACCOUNT_LOCKED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Timpang','{"lines":[{"a":"6990","d":1000},{"a":"4990","c":900}]}','kunci-0005')$q$, f, h), 'ACC_UNBALANCED');

  -- Setoran ke asuransi dipotong komisi: nilainya dari buku, bukan dari layar.
  select jsonb_agg(order_id) into ids from (select order_id from public.sp_acc_open_orders('2120', ins) where open_amount > 0 and order_id not in (select id from public.sp_b2b_batches) intersect select order_id from public.sp_acc_open_orders('1210', ins)) z;
  select sum(open_amount) into v from public.sp_acc_open_orders('2120', ins) where ids ? order_id::text; select sum(open_amount) into w from public.sp_acc_open_orders('1210', ins) where ids ? order_id::text;
  q := public.sp_acc_api_request(f, 'SETORAN', h, 'Setoran premi', jsonb_build_object('insurer_id',ins,'order_ids',ids,'offset_commission',true,'pph23',16800,'vat',9240), 'kunci-0006');
  select content_hash into x from public.sp_acc_requests where id = q;
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETORAN',%L,'Setoran dobel',%L,'kunci-0007')$q$, a, h, jsonb_build_object('insurer_id',ins,'order_ids',ids)), 'ACC_ORDER_PENDING');
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x);
  perform t.sama('setoran selesai', r->>'status', 'SELESAI'); j := (r->>'journal_id')::uuid;
  perform t.sama('uang keluar bersih', (select credit from public.sp_acc_lines where journal_id = j and account_code = '1190'), v - w + 16800 + 9240);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETORAN',%L,'Setoran ulang',%L,'kunci-0008')$q$, a, h, jsonb_build_object('insurer_id',ins,'order_ids',ids)), 'ACC_ORDER_NOT_OPEN');

  -- Pembalik: sekali saja, dan membuka lagi sisa setorannya.
  q := public.sp_acc_api_request(f, 'PEMBALIK', h, 'Salah pilih asuransi', jsonb_build_object('journal_id', j), 'kunci-0009'); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); perform t.sama('dibalik', r->>'status', 'SELESAI');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'PEMBALIK',%L,'Lagi',%L,'kunci-0010')$q$, f, h, jsonb_build_object('journal_id', j)), 'ACC_ALREADY_REVERSED');
  perform t.sama('sisa terbuka lagi', (select sum(open_amount) from public.sp_acc_open_orders('2120', ins) where ids ? order_id::text), v);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'PEMBALIK',%L,'Dompet',%L,'kunci-0011')$q$, f, h, jsonb_build_object('journal_id', (select journal_id from public.sp_acc_events where event_type = 'AGENT_WALLET' limit 1))), 'ACC_REVERSE_AT_SOURCE');

  -- Isi berubah di antara dibuat dan disetujui → ditolak.
  q := public.sp_acc_api_request(f, 'SETORAN', h, 'Setoran dua', jsonb_build_object('insurer_id',ins,'order_ids',ids), 'kunci-0012'); select content_hash into x from public.sp_acc_requests where id = q;
  perform public.sp_acc_post('MANUAL','UJI','ubah-sisa', h, 'Mengubah sisa', jsonb_build_array(jsonb_build_object('a','2120','d',1000,'insurer_id',ins,'order_id',ids->>0), jsonb_build_object('a','4990','c',1000)));
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, m, q, x), 'ACC_CHANGED');
  perform public.sp_acc_api_cancel_request(f, q);

  -- Setelan lewat permintaan juga.
  q := public.sp_acc_api_request(a, 'SETELAN', h, 'Naikkan batas', '{"second_approval_from":50000000}', 'kunci-0013'); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(g, q, 'SETUJU', null, x); perform t.sama('setelan butuh senior', r->>'status', 'MENUNGGU');
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); perform t.sama('setelan berubah', (select second_approval_from from public.sp_acc_settings), 50000000::numeric);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETELAN',%L,'Mundurkan','{"books_start":"2020-01-01"}','kunci-0014')$q$, a, h), 'ACC_BOOKS_STARTED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETELAN',%L,'Tanpa batas','{"second_approval_from":"NaN"}','kunci-0014')$q$, a, h), 'ACC_AMOUNT_INVALID');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETELAN',%L,'Tanpa batas','{"second_approval_from":900000000}','kunci-0014')$q$, a, h), 'ACC_AMOUNT_INVALID');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETELAN',%L,'Biaya bebas','{"direct_bank_limit":5000000}','kunci-0014')$q$, a, h), 'ACC_AMOUNT_INVALID');

  -- Akun yang dinonaktifkan atau minta dihapus kehilangan hak seketika.
  update public.sp_users set is_suspended = true where id = g;
  perform t.gagal(format($q$select public.sp_acc_api_overview(%L)$q$, g), 'ACC_FORBIDDEN');
  update public.sp_users set is_suspended = false where id = g;
end $$;

-- Jalan keluar untuk kejadian yang tidak bisa diputuskan mesin, saldo awal per order, dan mutasi salah unggah.
do $$
declare
  m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003';
  ins uuid := '00000000-0000-4000-9000-000000000001'; h date := public.sp_acc_today(); q uuid; x text; r jsonb; e uuid; bt uuid; o uuid; k uuid; s uuid; v numeric; n int;
begin
  -- Komisi armada diisi orang, disetujui orang lain, lalu tercatat seperti komisi biasa.
  select id into bt from public.sp_b2b_batches where batch_number = 'BULK-CONTOH';
  select id into e from public.sp_acc_events where event_key = 'commission_due:'||bt;
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'KEJADIAN',%L,'Melebihi premi',%L,'kunci-0201')$q$, f, h, jsonb_build_object('event_id',e,'action','ISI_KOMISI','commission',60000000)), 'ACC_AMOUNT_INVALID');
  q := public.sp_acc_api_request(f, 'KEJADIAN', h, 'Komisi armada sesuai surat asuransi', jsonb_build_object('event_id',e,'action','ISI_KOMISI','commission',7500000,'additional',500000), 'kunci-0202'); select content_hash into x from public.sp_acc_requests where id = q;
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'KEJADIAN',%L,'Dobel',%L,'kunci-0203')$q$, a, h, jsonb_build_object('event_id',e,'action','TANPA_JURNAL')), 'ACC_ORDER_PENDING');
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x);
  if r->>'status' = 'MENUNGGU' then r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); end if;
  perform t.sama('komisi armada', (select open_amount from public.sp_acc_open_orders('1210', ins) z where z.order_id = bt), 8000000::numeric);
  perform t.sama('kejadian selesai', (select status from public.sp_acc_events where id = e), 'DIBUKUKAN');

  -- Polis dibatalkan setelah preminya disetor: jurnalnya dibalik lewat orang, sisanya jadi pengurang setoran berikutnya.
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,coverage_type,base_premium,total_premium,status,issued_at,insurer_id,payment_status) values ('00000000-0000-4000-8000-000000000006','Nasabah J','PROPERTI','Properti','PROPERTY',400000,465000,'ISSUED',now(),ins,'PAID') returning id into o;
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o,'MANUAL-J',465000,'PAID',465000,now());
  insert into public.sp_policy_revenue(order_id,insurer_id,ojk_commission_amount) values (o,ins,50000);
  perform public.sp_acc_sync();
  q := public.sp_acc_api_request(f, 'SETORAN', h, 'Setoran satu', jsonb_build_object('insurer_id',ins,'order_ids',jsonb_build_array(o)), 'kunci-0204'); select content_hash into x from public.sp_acc_requests where id = q;
  perform public.sp_acc_api_decide(a, q, 'SETUJU', null, x);
  update public.sp_policy_orders set status = 'CANCELLED', updated_at = now() where id = o;
  perform public.sp_acc_sync();
  select id into e from public.sp_acc_events where event_key = 'policy_cancelled:'||o;
  q := public.sp_acc_api_request(f, 'KEJADIAN', h, 'Dibatalkan nasabah', jsonb_build_object('event_id',e,'action','BALIK_POLIS'), 'kunci-0205'); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x); perform t.sama('polis dibalik', r->>'status', 'SELESAI');
  perform t.sama('jadi tagihan ke asuransi', (select open_amount from public.sp_acc_open_orders('2120', ins) z where z.order_id = o), -460000::numeric);
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SETORAN',%L,'Hanya pengurang',%L,'kunci-0206')$q$, f, h, jsonb_build_object('insurer_id',ins,'order_ids',jsonb_build_array(o))), 'ACC_AMOUNT_INVALID');
  r := public.sp_acc_api_preview(f, 'SETORAN', h, jsonb_build_object('insurer_id',ins,'order_ids',jsonb_build_array(o, bt)));
  perform t.sama('dipotong dari setoran berikutnya', (select (z->>'c')::numeric from jsonb_array_elements(r->'lines') z where z->>'a' = '1190'), 50000000::numeric - 460000);

  -- Kejadian yang dilewatkan tetap lewat orang kedua dan dinilai sebesar kejadiannya.
  select id into e from public.sp_acc_events where event_type = 'POLICY_CANCELLED' and status = 'PERLU_DATA' limit 1;
  q := public.sp_acc_api_request(f, 'KEJADIAN', h, 'Sudah diurus di luar', jsonb_build_object('event_id',e,'action','TANPA_JURNAL'), 'kunci-0207'); select content_hash into x from public.sp_acc_requests where id = q;
  perform t.sama('belum berubah sebelum disetujui', (select status from public.sp_acc_events where id = e), 'PERLU_DATA');
  perform public.sp_acc_api_decide(a, q, 'SETUJU', null, x);
  perform t.sama('selesai manual', (select status from public.sp_acc_events where id = e), 'SELESAI_MANUAL');

  -- Saldo awal: utang premi dan piutang komisi wajib menyebut asuransi dan ordernya, juga order lama dari luar aplikasi.
  select books_start into h from public.sp_acc_settings;
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'SALDO_AWAL',%L,'Saldo awal','{"lines":[{"a":"3110","d":100},{"a":"2120","c":100}]}','kunci-0208')$q$, a, h), 'ACC_DETAIL_REQUIRED');
  q := public.sp_acc_api_request(a, 'SALDO_AWAL', h, 'Saldo awal', jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('a','1140','d',900000), jsonb_build_object('a','2120','c',600000,'insurer_id',ins,'ref','Polis lama 77'), jsonb_build_object('a','3110','c',300000))), 'kunci-0209'); select content_hash into x from public.sp_acc_requests where id = q;
  perform public.sp_acc_api_decide(m, q, 'SETUJU', null, x);
  perform t.sama('muncul di daftar umur dengan namanya', (select z->>'amount' from jsonb_array_elements(public.sp_acc_api_aging(f,'UTANG_PREMI')) z where z->>'order_number' = 'Polis lama 77')::numeric, 600000::numeric);
  perform t.sama('saldo awal bukan uang masuk', (public.sp_acc_api_cashflow(f, h, public.sp_acc_today())->>'opening')::numeric, 900000::numeric);

  -- Mutasi salah unggah dibatalkan berdua, lalu berkas yang benar bisa masuk.
  h := public.sp_acc_today();
  select id into k from public.sp_acc_bank_accounts where last4 = '1234'; select id into s from public.sp_acc_statements where file_name = 'biaya.csv';
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BATAL_MUTASI',%L,'Bukan yang terakhir',%L,'kunci-0210')$q$, f, h, jsonb_build_object('statement_id',s)), 'ACC_NOT_LAST');
  r := public.sp_acc_api_import_statement(f, k, 'keliru.csv', 'mutasi/7', repeat('c',64), 'BCA_CSV', h-1, h-1, 1537499, 1538499, jsonb_build_array(jsonb_build_object('date',h-1,'desc','KELIRU','amount',1000)));
  q := public.sp_acc_api_request(f, 'BATAL_MUTASI', h, 'Berkas rekening lain', jsonb_build_object('statement_id',r->'statement_id'), 'kunci-0211'); select content_hash into x from public.sp_acc_requests where id = q;
  perform public.sp_acc_api_decide(a, q, 'SETUJU', null, x);
  perform t.sama('barisnya batal', (select status from public.sp_acc_statement_lines where description = 'KELIRU'), 'BATAL');
  perform t.sama('saldo terakhir kembali', (public.sp_acc_last_statement(k)).closing, 1537499::numeric);
  r := public.sp_acc_api_import_statement(f, k, 'benar.csv', 'mutasi/8', repeat('d',64), 'BCA_CSV', h-1, h-1, 1537499, 1538499, jsonb_build_array(jsonb_build_object('date',h-1,'desc','BENAR','amount',1000)));
  perform t.sama('berkas yang benar masuk', (r->>'new')::int, 1);

  -- Aturan asuransi juga lewat orang kedua.
  q := public.sp_acc_api_request(f, 'ATURAN_ASURANSI', h, 'Perjanjian contoh', jsonb_build_object('insurer_id',ins,'premium_to','SUREPATH','commission_mode','DIPOTONG','remit_days',14,'commission_days',30,'pph23_rate',0.02,'vat_rate',0.011), 'kunci-0212'); select content_hash into x from public.sp_acc_requests where id = q;
  perform t.sama('belum berlaku', (select count(*)::int from public.sp_acc_insurer_terms where insurer_id = ins), 0);
  perform public.sp_acc_api_decide(m, q, 'SETUJU', null, x);
  perform t.sama('berlaku', (select vat_rate from public.sp_acc_insurer_terms where insurer_id = ins), 0.011::numeric(6,4));
  perform t.sama('daftar permintaan terbaca', jsonb_array_length(public.sp_acc_api_requests(a)) > 5, true);
  perform t.sama('daftar mutasi terbaca', jsonb_array_length(public.sp_acc_api_statements(a)) > 5, true);
  perform public.sp_acc_api_events(a); perform public.sp_acc_api_settings(a); perform public.sp_acc_api_audit(a);
end $$;
