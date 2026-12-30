-- Uji polis manual. Jalankan: supabase/tests/offline-policies/jalankan.sh
\set ON_ERROR_STOP on
create function pg_temp.sama(a anyelement, b anyelement, apa text) returns void language plpgsql as $$
begin if a is distinct from b then raise exception 'GAGAL %: dapat %, harusnya %', apa, a, b; end if; raise notice 'ok   %', apa; end $$;
create function pg_temp.ditolak(q text, kode text, apa text) returns void language plpgsql as $$
declare m text;
begin
  begin execute q; exception when others then m := sqlerrm; end;
  if m is null or position(kode in m) = 0 then raise exception 'GAGAL %: harus ditolak dengan %, dapat %', apa, kode, coalesce(m, '(lolos)'); end if;
  raise notice 'ok   %', apa;
end $$;

insert into sp_agent_tiers (code, name, coin_bonus_rate, is_default) values ('STANDARD','Standard',0,true),('STAR','Star',0.10,false);
insert into sp_users (id, email, name, role, tier) values
 ('00000000-0000-0000-0000-000000000001','master@uji.test','Master','MASTER_ADMIN','STANDARD'),
 ('00000000-0000-0000-0000-000000000002','admin@uji.test','Admin A','ADMIN','STANDARD'),
 ('00000000-0000-0000-0000-000000000003','admin2@uji.test','Admin B','ADMIN','STANDARD'),
 ('00000000-0000-0000-0000-000000000004','operator@uji.test','Operator','OPERATOR','STANDARD'),
 ('00000000-0000-0000-0000-000000000005','fm@uji.test','Finance','FINANCE_MANAGER','STANDARD'),
 ('00000000-0000-0000-0000-0000000000a1','agen@uji.test','Agen Uji','AGENT','STAR'),
 ('00000000-0000-0000-0000-0000000000a2','agen2@uji.test','Agen Dua','AGENT','STAR');
insert into sp_insurers (id, code, name) values ('00000000-0000-0000-0000-0000000000b1','uji','Asuransi Uji'),('00000000-0000-0000-0000-0000000000b2','uji2','Asuransi Dua');

-- Berkas properti: premi 10 juta + perluasan 2 juta, biaya 60 ribu, diskon 500 ribu.
-- Komisi = 12 juta x 15% - 500 ribu = 1.300.000. Koin = 12 juta x 10% / 1000 = 1.200.
create function pg_temp.berkas(p_id uuid, p_no text, p_tahan boolean default false, p_agen uuid default '00000000-0000-0000-0000-0000000000a1') returns void language sql as $$
  insert into sp_offline_policies (id, request_key, source, agent_id, created_by, edited_by, client_name, product_line, product_name, insurer_id, policy_number, object_name, object_address,
    sum_insured, start_date, end_date, issued_date, base_premium, addon_premium, policy_cost, stamp_duty, discount_amount, payee,
    commission_rate, commission_rate_source, commission_rate_reason, commission_amount, coin_rate, coin_reward, insurer_commission_rate, hold_until_insurer_pays)
  values (p_id, gen_random_uuid(), 'ADMIN', p_agen, '00000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000002', 'PT Contoh Uji', 'PROPERTY', 'Property All Risk',
    '00000000-0000-0000-0000-0000000000b1', p_no, 'Gudang contoh', 'Jl. Contoh 1', 5000000000, '2026-12-20', '2027-12-20', '2026-12-19', 10000000, 2000000, 50000, 10000, 500000, 'SUREPATH',
    0.15, 'EXCEPTION', 'Tarif properti belum ada di Produk', 1300000, 0.10, 1200, 0.25, p_tahan);
  insert into sp_offline_policy_documents (case_id, kind, path, file_name, mime, status, uploaded_by) values
    (p_id, 'POLICY', p_id || '/polis.pdf', 'polis.pdf', 'application/pdf', 'READY', '00000000-0000-0000-0000-000000000002'),
    (p_id, 'PAYMENT_PROOF', p_id || '/bukti.jpg', 'bukti.jpg', 'image/jpeg', 'READY', '00000000-0000-0000-0000-000000000002');
$$;
create function pg_temp.bukti(p uuid) returns uuid language sql as $$ select id from sp_offline_policy_documents where case_id = p and kind = 'PAYMENT_PROOF' $$;

\echo '== 1. Alur penuh dengan dua cicilan'
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c1', 'PAR/2026/0001');
select pg_temp.sama((select total_premium from sp_offline_policies where id='00000000-0000-0000-0000-0000000000c1'), 11560000::bigint, 'total premi dihitung database');
select pg_temp.ditolak($$ update sp_offline_policies set commission_amount = 2000000 where id='00000000-0000-0000-0000-0000000000c1' $$, 'offline_commission_math', 'nominal komisi tidak bisa diketik');
select pg_temp.ditolak($$ update sp_offline_policies set coin_reward = 5000 where id='00000000-0000-0000-0000-0000000000c1' $$, 'offline_coin_math', 'jumlah koin tidak bisa diketik');
select pg_temp.ditolak($$ update sp_offline_policies set commission_rate_reason = 'x' where id='00000000-0000-0000-0000-0000000000c1' $$, 'offline_exception_reason', 'tarif khusus wajib beralasan');
select pg_temp.ditolak($$ update sp_offline_policies set status = 'APPROVED' where id='00000000-0000-0000-0000-0000000000c1' $$, 'OFFLINE_LOCKED', 'status tidak bisa dilompati dengan update biasa');
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000004',1) $$, 'OFFLINE_FORBIDDEN', 'operator tidak bisa mengajukan');
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',9) $$, 'OFFLINE_CHANGED', 'versi lama ditolak');
select (sp_offline_submit('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',1)).status;
select pg_temp.ditolak($$ update sp_offline_policies set base_premium = 1 where id='00000000-0000-0000-0000-0000000000c1' $$, 'OFFLINE_LOCKED', 'berkas yang diajukan terkunci');
select (sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',5000000,'2026-12-18','SUREPATH','PERUSAHAAN','PT Contoh Uji','TRF1',pg_temp.bukti('00000000-0000-0000-0000-0000000000c1'),'00000000-0000-0000-0000-0000000000d1')).status;
select (sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',5000000,'2026-12-18','SUREPATH','PERUSAHAAN','PT Contoh Uji','TRF1',pg_temp.bukti('00000000-0000-0000-0000-0000000000c1'),'00000000-0000-0000-0000-0000000000d1')).status;
select pg_temp.sama((select count(*) from sp_payments), 1::bigint, 'kiriman ulang tidak membuat pembayaran kedua');
select pg_temp.ditolak($$ select sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',9000000,'2026-12-18','SUREPATH','PERUSAHAAN','x','y',pg_temp.bukti('00000000-0000-0000-0000-0000000000c1'),gen_random_uuid()) $$, 'OFFLINE_OVERPAID', 'pembayaran melebihi tagihan ditolak');
select pg_temp.ditolak($$ select sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',100,'2099-01-01','SUREPATH','PERUSAHAAN','x','y',pg_temp.bukti('00000000-0000-0000-0000-0000000000c1'),gen_random_uuid()) $$, 'OFFLINE_PAYMENT_INVALID', 'tanggal bayar di masa depan ditolak');
select pg_temp.ditolak($$ select sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',100,'2026-12-18','SUREPATH','PERUSAHAAN','x','y',gen_random_uuid(),gen_random_uuid()) $$, 'OFFLINE_PROOF_REQUIRED', 'bukti bayar wajib');
select pg_temp.ditolak($$ select sp_offline_payment_decide((select id from sp_payments limit 1),'00000000-0000-0000-0000-000000000001',true,null) $$, 'OFFLINE_APPROVE_POLICY_FIRST', 'polis disetujui dulu, baru pembayaran');
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',2,'APPROVE',null) $$, 'OFFLINE_FORBIDDEN', 'admin pengaju tidak bisa menyetujui');
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000005',2,'APPROVE',null) $$, 'OFFLINE_EXCEPTION_ROLE', 'tarif khusus hanya Master Admin atau Direktur Keuangan');
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001',2,'RETURN','x') $$, 'OFFLINE_REASON_REQUIRED', 'mengembalikan wajib beralasan');
select (sp_offline_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001',2,'APPROVE',null)).status;
select pg_temp.sama((select count(*) from sp_policy_orders where status='ISSUED' and entry_source='OFFLINE'), 1::bigint, 'satu order terbit');
select pg_temp.sama((select status from sp_commissions), 'PENDING', 'komisi menunggu premi lunas');
select pg_temp.sama((select count(*) from uji_keluar), 0::bigint, 'tidak ada kabar order baru atau webhook keluar');
select pg_temp.sama((select source || ojk_commission_amount || '/' || agent_commission_amount from sp_policy_revenue), 'OFFLINE3000000/1300000', 'catatan pendapatan terkunci');
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001',3,'APPROVE',null) $$, 'OFFLINE_WRONG_STATUS', 'persetujuan kedua ditolak');
select pg_temp.ditolak($$ select sp_offline_payment_decide((select id from sp_payments limit 1),'00000000-0000-0000-0000-000000000002',true,null) $$, 'OFFLINE_SELF_APPROVAL', 'pencatat bayar tidak bisa menyetujui bayarnya');
select (sp_offline_payment_decide((select id from sp_payments limit 1),'00000000-0000-0000-0000-000000000003',true,null)).status;
select pg_temp.sama((select payment_status from sp_policy_orders), 'UNPAID', 'cicilan pertama belum melunasi');
select pg_temp.sama((select count(*) from sp_wallet_transactions), 0::bigint, 'komisi belum cair sebelum lunas');
select pg_temp.ditolak($$ update sp_policy_orders set payment_status='PAID' $$, 'OFFLINE_LOCKED', 'menu lain tidak bisa menandai lunas');
select pg_temp.ditolak($$ update sp_policy_orders set commission_amount=9000000 $$, 'OFFLINE_LOCKED', 'menu lain tidak bisa mengubah komisi');
select pg_temp.ditolak($$ insert into sp_payments (order_id, external_id, amount, status) select id, 'INV-1', 100, 'PAID' from sp_policy_orders $$, 'OFFLINE_LOCKED', 'tagihan otomatis tidak bisa menempel');
update sp_policy_orders set payment_reminder_count = 1;
select (sp_offline_payment_record('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',6560000,'2026-12-22','SUREPATH','PERUSAHAAN','PT Contoh Uji','TRF2',pg_temp.bukti('00000000-0000-0000-0000-0000000000c1'),'00000000-0000-0000-0000-0000000000d2')).status;
select (sp_offline_payment_decide((select id from sp_payments where bank_reference='TRF2'),'00000000-0000-0000-0000-000000000003',true,null)).status;
select pg_temp.sama((select payment_status || (commission_credited_at is not null) || (paid_at at time zone 'Asia/Jakarta')::date from sp_policy_orders), 'PAIDtrue2026-12-22', 'lunas pada tanggal di bukti, komisi cair');
select pg_temp.sama((select balance from sp_agent_wallets), 1300000::bigint, 'komisi masuk dompet sekali');
select pg_temp.sama((select coins_balance from sp_users where email='agen@uji.test'), 1200::bigint, 'koin masuk sekali');
update sp_policy_orders set updated_at = now();
select pg_temp.sama((select count(*) from sp_wallet_transactions), 1::bigint, 'pembaruan lain tidak mencairkan ulang');

\echo '== 2. Polis ganda'
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c9', 'LAIN-9');
select pg_temp.ditolak($$ update sp_offline_policies set policy_number = 'par 2026-0001' where id='00000000-0000-0000-0000-0000000000c9' $$, 'sp_offline_policies_policy_unique', 'nomor sama dengan tanda baca berbeda ditolak');
select pg_temp.ditolak($$ insert into sp_manual_commission_requests (agent_id, commission_amount, policy_ref, reason, requested_by) values ('00000000-0000-0000-0000-0000000000a1', 1, 'PAR-2026-0001', 'uji', '00000000-0000-0000-0000-000000000002') $$, 'POLICY_ALREADY_RECORDED', 'komisi manual untuk polis yang sudah dicatat ditolak');
insert into sp_manual_commission_requests (agent_id, commission_amount, policy_ref, reason, requested_by) values ('00000000-0000-0000-0000-0000000000a1', 1, 'KREDIT-77', 'uji', '00000000-0000-0000-0000-000000000002');
update sp_offline_policies set policy_number = 'KREDIT 77' where id='00000000-0000-0000-0000-0000000000c9';
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000c9','00000000-0000-0000-0000-000000000002',1) $$, 'POLICY_HAS_MANUAL_CREDIT', 'polis yang komisinya sudah dikredit manual ditolak');
insert into sp_policy_orders (agent_id, client_name, product_code, product_name, coverage_type, sum_insured, zone, base_premium, total_premium, policy_number, status) values ('00000000-0000-0000-0000-0000000000a2','Nasabah app','MRKB4','Mobil','COMPREHENSIVE',1,1,1,1,'APP.123','ISSUED');
select pg_temp.sama((select count(*) from uji_keluar where jenis='telegram_order'), 1::bigint, 'order aplikasi tetap memberi kabar');
update sp_offline_policies set policy_number = 'APP/123', insurer_id='00000000-0000-0000-0000-0000000000b2' where id='00000000-0000-0000-0000-0000000000c9';
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000c9','00000000-0000-0000-0000-000000000002',1) $$, 'POLICY_DUPLICATE', 'polis yang sudah ada sebagai order aplikasi ditolak');

\echo '== 3. Komisi ditahan sampai asuransi membayar'
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c2', 'PAR/2026/0002', true, '00000000-0000-0000-0000-0000000000a2');
select (sp_offline_submit('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000002',1)).status;
select (sp_offline_decide('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000001',2,'APPROVE',null)).status;
select (sp_offline_payment_record('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000002',11560000,'2026-12-20','INSURER','NASABAH','Contoh','X1',pg_temp.bukti('00000000-0000-0000-0000-0000000000c2'),gen_random_uuid())).status;
select (sp_offline_payment_decide((select id from sp_payments where bank_reference='X1'),'00000000-0000-0000-0000-000000000003',true,null)).status;
select pg_temp.sama((select payment_status || (commission_credited_at is null) from sp_policy_orders where policy_number='PAR/2026/0002'), 'PAIDtrue', 'premi lunas, komisi masih ditahan');
select pg_temp.ditolak($$ select sp_offline_release('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000002','2026-12-29','INV-9') $$, 'OFFLINE_SELF_APPROVAL', 'pengaju tidak bisa melepas komisi');
select (sp_offline_release('00000000-0000-0000-0000-0000000000c2','00000000-0000-0000-0000-000000000003','2026-12-29','INV-9')).status;
select pg_temp.sama((select balance from sp_agent_wallets where agent_id='00000000-0000-0000-0000-0000000000a2'), 1300000::bigint, 'komisi cair setelah komisi asuransi masuk');

\echo '== 4. Pembatalan dibalik, tidak dihapus'
select request_withdrawal_deduct(gen_random_uuid(), '00000000-0000-0000-0000-0000000000a1', 1000000);
select (sp_offline_cancel_request('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002','SALAH_CATAT','Nomor polis salah ketik')).status;
select pg_temp.ditolak($$ select sp_offline_cancel_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000002',true,null) $$, 'OFFLINE_FORBIDDEN', 'pemohon batal tidak bisa menyetujui');
select (sp_offline_cancel_decide('00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-000000000001',true,null)).commission_shortfall;
select pg_temp.sama((select status || commission_shortfall || '/' || coin_shortfall from sp_offline_policies where id='00000000-0000-0000-0000-0000000000c1'), 'CANCELLED1000000/0', 'komisi yang sudah ditarik tercatat sebagai kekurangan');
select pg_temp.sama((select balance from sp_agent_wallets where agent_id='00000000-0000-0000-0000-0000000000a1'), 0::bigint, 'saldo tidak pernah minus');
select pg_temp.sama((select coins_balance from sp_users where email='agen@uji.test'), 0::bigint, 'koin dibalik');
select pg_temp.sama((select count(*) from sp_payments where status='VOID'), 2::bigint, 'pembayaran salah catat ditandai batal catat');
select pg_temp.sama((select count(*) from sp_wallet_transactions where agent_id='00000000-0000-0000-0000-0000000000a1'), 3::bigint, 'riwayat dompet tetap lengkap');
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c3', 'PAR/2026/0001');
select (sp_offline_submit('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-000000000002',1)).status;
select (sp_offline_decide('00000000-0000-0000-0000-0000000000c3','00000000-0000-0000-0000-000000000001',2,'APPROVE',null)).status;
select pg_temp.sama((select count(*) from sp_policy_orders where status='ISSUED' and policy_number='PAR/2026/0001'), 1::bigint, 'nomor yang sama bisa dicatat ulang setelah dibatalkan');
select pg_temp.ditolak($$ delete from sp_offline_policies $$, 'OFFLINE_APPEND_ONLY', 'berkas tidak bisa dihapus');
select pg_temp.ditolak($$ update sp_offline_policy_events set note='x' $$, 'OFFLINE_APPEND_ONLY', 'linimasa tidak bisa diubah');

\echo '== 5. Ditolak dan dikembalikan'
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c4', 'PAR/2026/0004');
select (sp_offline_submit('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-000000000002',1)).status;
select (sp_offline_decide('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-000000000001',2,'RETURN','Lampirkan polis asli')).status;
update sp_offline_policies set object_name='Gudang B', version=version+1 where id='00000000-0000-0000-0000-0000000000c4';
select (sp_offline_submit('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-000000000003',4)).status;
select (sp_offline_decide('00000000-0000-0000-0000-0000000000c4','00000000-0000-0000-0000-000000000001',5,'REJECT','Bukan polis dari SurePath')).status;
select pg_temp.berkas('00000000-0000-0000-0000-0000000000c5', 'PAR/2026/0004');

\echo '== 6. Laporan mitra'
-- Mitra a1 melapor; admin 02 melengkapi dan mengajukan; Master Admin 01 menyetujui.
insert into sp_offline_policies (id, request_key, source, status, agent_id, created_by, client_name, product_line, policy_number, object_name) values
  ('00000000-0000-0000-0000-0000000000e1', gen_random_uuid(), 'AGENT', 'REPORTED', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'PT Lapor Uji', 'PROPERTY', 'PAR/2026/0101', 'Toko contoh'),
  ('00000000-0000-0000-0000-0000000000e2', gen_random_uuid(), 'AGENT', 'REPORTED', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', 'PT Bukan Kami', 'PROPERTY', 'PAR/2026/0102', 'Toko contoh');
insert into sp_offline_policy_documents (case_id, kind, path, file_name, mime, status, uploaded_by) values
  ('00000000-0000-0000-0000-0000000000e1', 'POLICY', 'e1/polis.pdf', 'polis.pdf', 'application/pdf', 'READY', '00000000-0000-0000-0000-0000000000a1');
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1',1) $$, 'OFFLINE_FORBIDDEN', 'mitra tidak bisa mengajukan sendiri');
select pg_temp.ditolak($$ select sp_offline_submit('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-000000000002',1) $$, 'OFFLINE_INCOMPLETE', 'laporan yang belum dilengkapi admin tidak bisa diajukan');
select pg_temp.sama((select count(*) from sp_policy_orders where policy_number = 'PAR/2026/0101'), 0::bigint, 'laporan mitra belum menjadi produksi');
update sp_offline_policies set edited_by = '00000000-0000-0000-0000-000000000002', product_name = 'Property All Risk', insurer_id = '00000000-0000-0000-0000-0000000000b1', object_address = 'Jl. Contoh 1',
  sum_insured = 5000000000, start_date = '2026-12-20', end_date = '2027-12-20', issued_date = '2026-12-19', base_premium = 10000000, addon_premium = 2000000, policy_cost = 50000, stamp_duty = 10000, discount_amount = 500000, payee = 'SUREPATH',
  commission_rate = 0.15, commission_rate_source = 'EXCEPTION', commission_rate_reason = 'Tarif properti belum ada di Produk', commission_amount = 1300000, coin_rate = 0.10, coin_reward = 1200, insurer_commission_rate = 0.25, version = 2
 where id = '00000000-0000-0000-0000-0000000000e1';
select (sp_offline_submit('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-000000000003',2)).status;
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000a1',3,'APPROVE',null) $$, 'OFFLINE_FORBIDDEN', 'mitra tidak bisa menyetujui laporannya');
create temp table saldo_awal as select coalesce((select balance from sp_agent_wallets where agent_id='00000000-0000-0000-0000-0000000000a1'), 0) as n;
select (sp_offline_decide('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-000000000001',3,'APPROVE',null)).status;
select pg_temp.sama((select status || '/' || commission_amount || '/' || entry_source || '/' || agent_id from sp_policy_orders where policy_number = 'PAR/2026/0101'), 'ISSUED/1300000/OFFLINE/00000000-0000-0000-0000-0000000000a1', 'setelah disetujui masuk produksi mitra yang melapor');
select pg_temp.sama((select coalesce((select balance from sp_agent_wallets where agent_id='00000000-0000-0000-0000-0000000000a1'), 0) - n from saldo_awal), 0::bigint, 'komisi belum masuk sebelum premi lunas');
select pg_temp.ditolak($$ select sp_offline_close('00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-000000000002',4,'Sudah tidak dipakai') $$, 'OFFLINE_WRONG_STATUS', 'polis yang sudah disetujui tidak bisa ditutup begitu saja');
select pg_temp.ditolak($$ select sp_offline_close('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-000000000004',1,'Bukan polis SurePath') $$, 'OFFLINE_FORBIDDEN', 'operator tidak bisa menolak laporan');
select pg_temp.ditolak($$ select sp_offline_close('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-000000000002',1,'x') $$, 'OFFLINE_REASON_REQUIRED', 'menolak laporan wajib beralasan');
select (sp_offline_close('00000000-0000-0000-0000-0000000000e2','00000000-0000-0000-0000-000000000002',1,'Bukan polis SurePath')).status;
select pg_temp.sama((select count(*) from sp_notifications where agent_id='00000000-0000-0000-0000-0000000000a1' and title='Laporan polis tidak diterima'), 1::bigint, 'mitra diberi tahu alasannya');
select pg_temp.sama((select visibility from sp_offline_policy_events where case_id='00000000-0000-0000-0000-0000000000e2' and kind='REJECTED'), 'ALL', 'alasan penolakan terlihat mitra');
select (sp_offline_close('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-000000000002',1,'Tidak jadi dipakai')).status;
select pg_temp.sama((select visibility from sp_offline_policy_events where case_id='00000000-0000-0000-0000-0000000000c5' and kind='CLOSED'), 'INTERNAL', 'draf admin yang ditutup tidak terlihat mitra');

\echo '== 7. Hak akses'
set role authenticated;
select pg_temp.ditolak($$ select * from sp_offline_policies $$, 'permission denied', 'pengguna biasa tidak bisa membaca tabel');
select pg_temp.ditolak($$ select sp_offline_close('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-000000000001',1,'coba coba') $$, 'permission denied', 'pengguna biasa tidak bisa menutup laporan');
select pg_temp.ditolak($$ select sp_offline_decide('00000000-0000-0000-0000-0000000000c5','00000000-0000-0000-0000-000000000001',1,'APPROVE',null) $$, 'permission denied', 'pengguna biasa tidak bisa memanggil fungsi');
reset role;
\echo 'SEMUA UJI LULUS'
