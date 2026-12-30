-- Permintaan: pembuat bukan penyetuju, dua orang untuk nominal besar, isi terkunci.
do $$
declare
  m uuid := '00000000-0000-4000-8000-000000000001'; a uuid := '00000000-0000-4000-8000-000000000002'; f uuid := '00000000-0000-4000-8000-000000000003'; g uuid := '00000000-0000-4000-8000-000000000004'; o uuid := '00000000-0000-4000-8000-000000000005';
  h date := public.sp_acc_today(); q uuid; x text; r jsonb; j uuid; ins uuid := '00000000-0000-4000-9000-000000000001'; ids jsonb; v numeric; w numeric;
begin
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Sewa','{"account":"6210","amount":1000}','kunci-0001')$q$, o, h), 'ACC_FORBIDDEN');
  r := public.sp_acc_api_preview(f, 'BEBAN', h, '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}');
  perform t.sama('pratinjau', jsonb_array_length(r->'lines'), 3);
  q := public.sp_acc_api_request(f, 'BEBAN', h, 'Sewa kantor Januari', '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}', 'kunci-0001');
  perform t.sama('aman diulang', public.sp_acc_api_request(f, 'BEBAN', h, 'Sewa kantor Januari', '{"account":"6210","amount":3000000,"withheld":300000,"withheld_account":"2320","paid":true}', 'kunci-0001'), q);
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
  q := public.sp_acc_api_request(f, 'BEBAN', h, 'Jasa hukum', '{"account":"6510","amount":25000000}', 'kunci-0003'); select content_hash into x from public.sp_acc_requests where id = q;
  r := public.sp_acc_api_decide(a, q, 'SETUJU', null, x); perform t.sama('satu belum cukup', r->>'status', 'MENUNGGU');
  perform t.gagal(format($q$select public.sp_acc_api_decide(%L,%L,'SETUJU',null,%L)$q$, a, q, x), 'ACC_ALREADY_DECIDED');
  r := public.sp_acc_api_decide(g, q, 'SETUJU', null, x); perform t.sama('dua tanpa senior belum cukup', r->>'status', 'MENUNGGU');
  r := public.sp_acc_api_decide(m, q, 'SETUJU', null, x); perform t.sama('senior melengkapi', r->>'status', 'SELESAI');
  -- Satu-satunya senior tidak bisa membuat permintaan yang butuh senior lain.
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'BEBAN',%L,'Besar','{"account":"6510","amount":25000000}','kunci-0004')$q$, m, h), 'ACC_NO_APPROVER');

  -- Jurnal manual tidak boleh menyentuh akun kontrol.
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Curang','{"lines":[{"a":"2130","d":1000},{"a":"4990","c":1000}]}','kunci-0005')$q$, f, h), 'ACC_ACCOUNT_LOCKED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Curang','{"lines":[{"a":"1111","d":1000},{"a":"4990","c":1000}]}','kunci-0005')$q$, f, h), 'ACC_ACCOUNT_LOCKED');
  perform t.gagal(format($q$select public.sp_acc_api_request(%L,'JURNAL',%L,'Timpang','{"lines":[{"a":"6990","d":1000},{"a":"4990","c":900}]}','kunci-0005')$q$, f, h), 'ACC_UNBALANCED');

  -- Setoran ke asuransi dipotong komisi: nilainya dari buku, bukan dari layar.
  select jsonb_agg(order_id) into ids from (select order_id from public.sp_acc_open_orders('2120', ins) where open_amount > 0 intersect select order_id from public.sp_acc_open_orders('1210', ins)) z;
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

  -- Akun yang dinonaktifkan atau minta dihapus kehilangan hak seketika.
  update public.sp_users set is_suspended = true where id = g;
  perform t.gagal(format($q$select public.sp_acc_api_overview(%L)$q$, g), 'ACC_FORBIDDEN');
  update public.sp_users set is_suspended = false where id = g;
end $$;
