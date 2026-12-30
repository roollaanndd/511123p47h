-- Kejadian uang menjadi jurnal: angka karangan.
do $$
declare
  b timestamptz := (public.sp_acc_today() - 10)::timestamp at time zone 'Asia/Jakarta' + interval '9 hours';
  ins uuid := '00000000-0000-4000-9000-000000000001'; ag uuid := '00000000-0000-4000-8000-000000000006';
  o1 uuid; o2 uuid; o3 uuid; o4 uuid; p1 uuid; w1 uuid; r jsonb; n int; v_awal numeric;
begin
  insert into public.sp_insurers(id,code,name) values (ins,'CTH','Asuransi Contoh');
  v_awal := t.saldo('1140');
  -- o1: dibayar lewat penyedia, terbit, ada komisi, koin, dan diskon
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,vehicle_type,coverage_type,base_premium,addon_premium,admin_fee,stamp_duty,application_fee,delivery_fee,discount_amount,total_premium,status,issued_at,insurer_id,payment_status)
  values (ag,'Nasabah A','MOBIL','Mobil','MOBIL','ALL_RISK',3000000,500000,50000,10000,5000,20000,100000,3485000,'ISSUED',b + interval '1 day',ins,'PAID') returning id into o1;
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o1,'XND-1',3485000,'PAID',3485000,b) returning id into p1;
  insert into public.sp_policy_revenue(order_id,insurer_id,product_type,premium_basis,ojk_commission_amount,additional_income_amount) values (o1,ins,'MOBIL',3500000,700000,100000);
  insert into public.sp_wallet_transactions(agent_id,type,amount,balance_after,reference_id,reference_type,created_at) values (ag,'COMMISSION_CREDIT',300000,300000,o1,'ORDER',b + interval '1 day');
  insert into public.sp_coin_ledger(agent_id,type,coins,rp_value,order_id,created_at) values (ag,'EARNED',50,50000,o1,b + interval '1 day');
  insert into public.sp_wallet_transactions(agent_id,type,amount,balance_after,reference_type,created_at) values (ag,'WITHDRAWAL_DEBIT',-200000,100000,'WITHDRAWAL',b + interval '2 day');
  insert into public.sp_withdrawals(agent_id,amount,xendit_fee,net_amount,bank_code,account_number,account_holder_name,status,xendit_disbursement_id,disbursed_at) values (ag,200000,5000,195000,'CTH','0','A','DISBURSED','dsb',b + interval '3 day');
  insert into public.sp_agent_wallets(agent_id,balance,total_earned,total_withdrawn) values (ag,100000,300000,200000);
  -- o2: transfer manual, belum terbit → tetap titipan
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,coverage_type,base_premium,total_premium,insurer_id,payment_status) values (ag,'Nasabah B','PROPERTI','Properti','PROPERTY',1000000,1065000,ins,'PAID') returning id into o2;
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o2,'MANUAL-2',1065000,'PAID',1065000,b);
  -- o3: terbit tetapi tarif komisi belum ada → menunggu data
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,coverage_type,base_premium,total_premium,status,issued_at,insurer_id,payment_status) values (ag,'Nasabah C','MOTOR','Motor','TLO',200000,265000,'ISSUED',b,ins,'PAID') returning id into o3;
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o3,'XND-3',265000,'PAID',265000,b);
  -- o4: terbit tetapi belum lunas → belum ada pendapatan
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,coverage_type,base_premium,total_premium,status,issued_at,insurer_id) values (ag,'Nasabah D','MOTOR','Motor','TLO',200000,265000,'ISSUED',b,ins) returning id into o4;

  r := public.sp_acc_sync();
  perform t.sama('gagal', (r->>'failed')::int, 0);
  perform t.sama('perlu data', (r->>'need_data')::int, 1);
  perform t.sama('saldo penyedia 1130', t.saldo('1130'), 3485000::numeric + 265000 - 195000);
  perform t.sama('menunggu mutasi 1140', t.saldo('1140') - v_awal, 1065000::numeric);
  perform t.sama('titipan 2110', t.saldo('2110'), -1065000::numeric);
  perform t.sama('utang asuransi 2120', t.saldo('2120'), -(3560000::numeric + 260000));
  perform t.sama('komisi asuransi 4110+4120', t.saldo('4110') + t.saldo('4120'), -800000::numeric);
  perform t.sama('piutang komisi 1210', t.saldo('1210'), 800000::numeric);
  perform t.sama('diskon 4190', t.saldo('4190'), 100000::numeric);
  perform t.sama('layanan 4130', t.saldo('4130'), -10000::numeric);
  perform t.sama('dompet 2130 = dompet mitra', -t.saldo('2130'), (select sum(balance)::numeric from public.sp_agent_wallets));
  perform t.sama('penarikan 2140 nol', t.saldo('2140'), 0::numeric);
  perform t.sama('biaya tarik 4150', t.saldo('4150'), -5000::numeric);
  perform t.sama('koin 2150', t.saldo('2150'), -50000::numeric);
  perform t.sama('neraca saldo', (select sum(debit-credit) from public.sp_acc_lines), 0::numeric);
  perform t.sama('rantai', (public.sp_acc_verify_chain()->>'ok')::boolean, true);

  -- Sinkron kedua tidak membukukan apa pun lagi.
  select count(*) into n from public.sp_acc_journals;
  r := public.sp_acc_sync();
  perform t.sama('jurnal tetap', (select count(*)::int from public.sp_acc_journals), n);

  -- Tarif diisi → komisi o3 menyusul sendiri.
  insert into public.sp_policy_revenue(order_id,insurer_id,product_type,premium_basis,ojk_commission_amount) values (o3,ins,'MOTOR',200000,40000);
  update public.sp_acc_events set processed_at = now() - interval '1 hour' where status = 'PERLU_DATA';
  r := public.sp_acc_sync();
  perform t.sama('piutang komisi setelah tarif', t.saldo('1210'), 840000::numeric);

  -- o4 lunas belakangan → pendapatan mengikuti tanggal lunas.
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o4,'XND-4',265000,'PAID',265000,b + interval '5 day');
  r := public.sp_acc_sync();
  perform t.sama('tanggal pendapatan o4', (select event_date from public.sp_acc_events where event_key = 'policy_earned:'||o4), public.sp_acc_wib(b + interval '5 day'));

  -- Pengembalian premi o2.
  update public.sp_payments set status = 'REFUNDED', updated_at = now() where external_id = 'MANUAL-2';
  r := public.sp_acc_sync();
  perform t.sama('titipan setelah refund', t.saldo('2110'), 0::numeric);
  perform t.sama('keluar menunggu mutasi', t.saldo('1190'), -1065000::numeric);

  -- Polis dibatalkan setelah dibukukan → antre untuk orang, tidak dibalik sendiri.
  update public.sp_policy_orders set status = 'CANCELLED', updated_at = now() where id = o3;
  r := public.sp_acc_sync();
  perform t.sama('batal menunggu orang', (select status||'/'||issue from public.sp_acc_events where event_key = 'policy_cancelled:'||o3), 'PERLU_DATA/POLIS_DIBATALKAN');

  -- Salah catat: premi VOID dan polis batal → semua jurnalnya dibalik persis, komisi dan koin mengikuti dompetnya.
  v_awal := t.saldo('1140');
  insert into public.sp_policy_orders(agent_id,client_name,product_code,product_name,coverage_type,base_premium,total_premium,status,issued_at,insurer_id,payment_status) values (ag,'Nasabah E','PROPERTI','Properti','PROPERTY',2000000,2065000,'ISSUED',b,ins,'PAID') returning id into o4;
  insert into public.sp_payments(order_id,external_id,amount,status,paid_amount,paid_at) values (o4,'MANUAL-5',2065000,'PAID',2065000,b) returning id into p1;
  insert into public.sp_policy_revenue(order_id,insurer_id,product_type,premium_basis,ojk_commission_amount,additional_income_amount) values (o4,ins,'PROPERTY',2000000,300000,0);
  insert into public.sp_wallet_transactions(agent_id,type,amount,balance_after,reference_id,reference_type,created_at) values (ag,'COMMISSION_CREDIT',150000,250000,o4,'ORDER',b);
  insert into public.sp_coin_ledger(agent_id,type,coins,rp_value,order_id,created_at) values (ag,'EARNED',2,2000,o4,b);
  r := public.sp_acc_sync();
  perform t.sama('salah catat dibukukan dulu', t.saldo('1140') - v_awal, 2065000::numeric);
  w1 := gen_random_uuid();
  select count(*) into n from public.sp_acc_lines where order_id = o4 and account_code = '2120';
  update public.sp_payments set status = 'VOID', updated_at = now() where id = p1;
  update public.sp_policy_orders set status = 'CANCELLED', updated_at = now() where id = o4;
  insert into public.sp_wallet_transactions(agent_id,type,amount,balance_after,reference_id,reference_type) values (ag,'COMMISSION_REVERSAL',-150000,100000,o4,'ORDER_REVERSAL');
  insert into public.sp_coin_ledger(agent_id,type,coins,rp_value,order_id) values (ag,'ADJUSTED',-2,-2000,o4);
  r := public.sp_acc_sync();
  perform t.sama('salah catat gagal', (r->>'failed')::int, 0);
  perform t.sama('salah catat bersih', (select coalesce(sum(abs(x.n)),0) from (select sum(debit-credit) n from public.sp_acc_lines where order_id = o4 group by account_code) x), 0::numeric);
  perform t.sama('salah catat tuntas', (select count(*)::int from public.sp_acc_events where (source_id in (o4::text, p1::text)) and status <> 'DIBUKUKAN'), 0);

  -- Biaya penyedia: aman diulang, bentrok bila angkanya beda.
  perform public.sp_acc_api_provider_event('DOKU','FEE','INV-0001', public.sp_acc_today(), 4500);
  perform public.sp_acc_api_provider_event('DOKU','FEE','INV-0001', public.sp_acc_today(), 4500);
  perform t.gagal($q$select public.sp_acc_api_provider_event('DOKU','FEE','INV-0001', public.sp_acc_today(), 9999)$q$, 'ACC_EVENT_CONFLICT');
  r := public.sp_acc_sync();
  perform t.sama('biaya penyedia', t.saldo('5140'), 4500::numeric);
  perform t.gagal('update public.sp_acc_events set event_date = event_date where status = ''DIBUKUKAN''', 'ACC_IMMUTABLE');
  perform t.gagal('delete from public.sp_acc_events', 'ACC_IMMUTABLE');
end $$;

-- Pembayaran nasabah tetap berhasil walau pembukuan rusak: tidak ada trigger pembukuan di tabel usaha.
do $$ begin
  if exists (select 1 from pg_trigger t join pg_class c on c.oid = t.tgrelid where not t.tgisinternal and c.relname not like 'sp\_acc\_%' and c.relname like 'sp\_%') then raise exception 'Ada trigger pembukuan di tabel usaha'; end if;
end $$;
