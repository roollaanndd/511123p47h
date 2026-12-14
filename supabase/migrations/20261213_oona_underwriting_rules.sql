-- v2.19.0 — Data-driven underwriting rules per insurer product + OONA partner.
--
-- 1. sp_insurer_products.uw_rules (jsonb, nullable): underwriting rules and
--    T&C (deductibles, clauses, exclusions) edited from Admin → Asuransi →
--    Produk. Schema and evaluation: supabase/functions/_shared/underwriting.ts.
--    NULL = no rules (the product behaves exactly as before).
-- 2. Seeds OONA Insurance (PT Asuransi Bina Dana Arta Tbk) with CAR
--    COMPREHENSIVE and CAR TLO products from "Binder MV OONA - SurePath"
--    (7 Des 2026). Commercial terms from Roland (13 Des 2026):
--      * komisi agen = diskon maks. 25%  → base_commission_rate 0.25,
--        max_discount_rate 0.25 (diskon nasabah dipotong dari komisi agen);
--      * biaya polis + materai Rp 55.000 → policy_cost 45.000 + stamp_duty
--        10.000 (materai Rp 10.000 sesuai bea meterai yang berlaku);
--      * koin mengikuti tier agen: coin_rate 0.10 (default produk baru di
--        Admin) lalu bonus tier sp_agent_tiers.coin_bonus_rate saat dibayar.
--    Komisi OJK & pendapatan tambahan SurePath (25% / 25%) dicatat terpisah
--    di sp_insurer_finance_terms (migration 20261214), bukan di tabel ini,
--    karena tabel ini terbaca oleh aplikasi agen.
--    logo_url stays NULL until the official logo is uploaded in Admin.
--
-- Idempotent: safe to re-run. Additive only (no drops, no data rewrites).
-- Rollback:
--   delete from public.sp_insurer_products where insurer_id in (select id from public.sp_insurers where code = 'OONA');
--   delete from public.sp_insurers where code = 'OONA';
--   alter table public.sp_insurer_products drop column if exists uw_rules;

alter table public.sp_insurer_products
  add column if not exists uw_rules jsonb;

do $$ begin
  alter table public.sp_insurer_products
    add constraint sp_insurer_products_uw_rules_object_check
    check (uw_rules is null or (jsonb_typeof(uw_rules) = 'object' and uw_rules->>'version' = '1'));
exception when duplicate_object then null; end $$;

comment on column public.sp_insurer_products.uw_rules is
  'Underwriting rules + T&C (version 1). See supabase/functions/_shared/underwriting.ts. NULL = no rules.';

insert into public.sp_insurers (code, name, description, is_active, sort_order, highlight_bullets)
select 'OONA',
       'OONA Insurance',
       'PT Asuransi Bina Dana Arta Tbk. Mitra asuransi kendaraan roda empat, termasuk mobil listrik.',
       true,
       0,
       '["Pertanggungan sampai Rp 3 miliar per unit", "Mobil listrik dijamin", "Mobil baru bisa tanpa survei"]'::jsonb
where not exists (select 1 from public.sp_insurers where code = 'OONA');

insert into public.sp_insurer_products (
  insurer_id, product_type, vehicle_coverage, max_vehicle_age_years,
  base_commission_rate, max_discount_rate, coin_rate, stamp_duty, policy_cost,
  authorized_garage_rate, authorized_garage_max_age_years, is_active, notes, uw_rules
)
select i.id, 'CAR', v.coverage, v.max_age,
       0.25, 0.25, 0.10, 10000, 45000,
       0.001, 10, true,
       v.notes, v.rules
from public.sp_insurers i
cross join (values
  ('COMPREHENSIVE', 12, 'All Risk. Binder OONA 7 Des 2026.', '{"version":1,"source":"Binder MV OONA - SurePath, 7 Des 2026","max_sum_insured":3000000000,"refer_sum_insured_above":null,"excluded_makes":["Mazda"],"make_age_limits":[{"make":"Mercedes-Benz","max_age_years":3},{"make":"BMW","max_age_years":3}],"excluded_use_categories":["RENTAL","RIDE_HAILING","PUBLIC_TRANSPORT","AMBULANCE","COMMERCIAL"],"exclude_sport_car":true,"allow_ev":true,"excluded_leasing_companies":["PT Mutiara Multi Finance"],"brand_new_bstk_max_working_days":7,"min_photos":4,"max_pa_passenger_seats":6,"deductibles":[{"label":"Kerugian sebagian","value":"Rp 300.000 per kejadian"},{"label":"Kerugian total / CTL","value":"Rp 300.000"},{"label":"Pencurian","value":"5% dari klaim"},{"label":"Kerusuhan (SRCC)","value":"10% dari klaim, min. Rp 500.000"},{"label":"Terorisme & sabotase","value":"10% dari klaim, min. Rp 500.000"},{"label":"Banjir, angin topan, kerusakan air","value":"10% dari klaim, min. Rp 500.000"},{"label":"Gempa bumi & tsunami","value":"10% dari klaim, min. Rp 500.000"},{"label":"Tanggung jawab pihak ketiga (TPL)","value":"Nihil"},{"label":"PA pengemudi, PA penumpang, biaya medis","value":"Nihil (penumpang maks. 6 orang)"},{"label":"Pencurian oleh pengemudi sendiri","value":"10% dari klaim"},{"label":"Water hammer","value":"20% dari klaim"},{"label":"Kerusakan baterai EV (tabrakan/pengisian)","value":"10% dari klaim"}],"clauses":["Polis Standar Asuransi Kendaraan Bermotor Indonesia (PSAKBI), wilayah Indonesia","Periode 1 tahun, atau 3 tahun untuk kendaraan baru","Tarif sesuai ketentuan OJK kecuali disebutkan lain","Nilai disepakati (agreed value) untuk CTL/TLO; kerugian total konstruktif 75%","Bengkel resmi maks. 10 tahun mobil penumpang: gratis tahun 1–2 (baru), +0,1% tahun 3–5, +0,2% tahun 6–10","Pemberitahuan klaim paling lambat 30 hari","Derek (towing) maks. 0,5% dari harga pertanggungan","Aksesori non-standar sampai 10% harga pertanggungan tanpa deklarasi","TPL maks. Rp 100 juta; PA pengemudi & penumpang Rp 100 juta per orang; medis 10% dari limit PA","Ambulans maks. Rp 1 juta per kejadian","New for old 6 bulan sejak pembelian (kendaraan baru)","Pencurian oleh pengemudi sendiri: tambahan rate 0,1%, khusus mobil penumpang perusahaan (pengemudi bekerja min. 6 bulan)","Water hammer dijamin bila perluasan banjir/angin topan dibeli","Waiver laporan polisi untuk TPL maks. Rp 5 juta; waiver surat Kaditserse dengan risiko sendiri 5%","Pengembalian premi prorata (tanpa klaim); sister car; transit antar pulau sesuai PSAKBI","Kendaraan listrik: klausul wajib korsleting, kerusakan baterai, pengecualian keausan","Klausul wajib: LMA 5394 penyakit menular, sanction limitation, sengketa, extra contractual obligation"],"exclusions":["Kerusakan yang sudah ada sebelum polis (pre-existing damage)","Stiker, PPF, airbrush dan coating","Penggunaan komersial: rental, taksi online, angkutan umum, ambulans","Mobil sport","Merek Mazda; Mercedes-Benz dan BMW di atas 3 tahun","Nasabah PT Mutiara Multi Finance"],"subjectivities":["Tidak ada klaim sampai tanggal penutupan","Polis tidak boleh berlaku mundur (backdate)","Mobil bekas: min. 4 foto jelas tanpa crop, tiap sisi, di lokasi yang sama","Mobil baru tanpa survei: BSTK maks. 7 hari kerja dari permintaan; lewat dari itu wajib foto","Salinan polis berjalan (maks. H-1) boleh dipakai bila jaminannya tidak lebih luas","Binder ditinjau ulang bila loss ratio di atas 30%"],"max_age":{"PASSENGER":12,"COMMERCIAL_VEHICLE":10},"age_loadings":[{"vehicle_class":"PASSENGER","from_age":6,"to_age":12,"rate_pct":5,"per_year":true},{"vehicle_class":"COMMERCIAL_VEHICLE","from_age":6,"to_age":10,"rate_pct":5,"per_year":true}]}'::jsonb),
  ('TLO',           15, 'Total Loss Only. Binder OONA 7 Des 2026.', '{"version":1,"source":"Binder MV OONA - SurePath, 7 Des 2026","max_sum_insured":3000000000,"refer_sum_insured_above":null,"excluded_makes":["Mazda"],"make_age_limits":[{"make":"Mercedes-Benz","max_age_years":3},{"make":"BMW","max_age_years":3}],"excluded_use_categories":["RENTAL","RIDE_HAILING","PUBLIC_TRANSPORT","AMBULANCE","COMMERCIAL"],"exclude_sport_car":true,"allow_ev":true,"excluded_leasing_companies":["PT Mutiara Multi Finance"],"brand_new_bstk_max_working_days":7,"min_photos":4,"max_pa_passenger_seats":6,"deductibles":[{"label":"Kerugian sebagian","value":"Rp 300.000 per kejadian"},{"label":"Kerugian total / CTL","value":"Rp 300.000"},{"label":"Pencurian","value":"5% dari klaim"},{"label":"Kerusuhan (SRCC)","value":"10% dari klaim, min. Rp 500.000"},{"label":"Terorisme & sabotase","value":"10% dari klaim, min. Rp 500.000"},{"label":"Banjir, angin topan, kerusakan air","value":"10% dari klaim, min. Rp 500.000"},{"label":"Gempa bumi & tsunami","value":"10% dari klaim, min. Rp 500.000"},{"label":"Tanggung jawab pihak ketiga (TPL)","value":"Nihil"},{"label":"PA pengemudi, PA penumpang, biaya medis","value":"Nihil (penumpang maks. 6 orang)"},{"label":"Pencurian oleh pengemudi sendiri","value":"10% dari klaim"},{"label":"Water hammer","value":"20% dari klaim"},{"label":"Kerusakan baterai EV (tabrakan/pengisian)","value":"10% dari klaim"}],"clauses":["Polis Standar Asuransi Kendaraan Bermotor Indonesia (PSAKBI), wilayah Indonesia","Periode 1 tahun, atau 3 tahun untuk kendaraan baru","Tarif sesuai ketentuan OJK kecuali disebutkan lain","Nilai disepakati (agreed value) untuk CTL/TLO; kerugian total konstruktif 75%","Bengkel resmi maks. 10 tahun mobil penumpang: gratis tahun 1–2 (baru), +0,1% tahun 3–5, +0,2% tahun 6–10","Pemberitahuan klaim paling lambat 30 hari","Derek (towing) maks. 0,5% dari harga pertanggungan","Aksesori non-standar sampai 10% harga pertanggungan tanpa deklarasi","TPL maks. Rp 100 juta; PA pengemudi & penumpang Rp 100 juta per orang; medis 10% dari limit PA","Ambulans maks. Rp 1 juta per kejadian","New for old 6 bulan sejak pembelian (kendaraan baru)","Pencurian oleh pengemudi sendiri: tambahan rate 0,1%, khusus mobil penumpang perusahaan (pengemudi bekerja min. 6 bulan)","Water hammer dijamin bila perluasan banjir/angin topan dibeli","Waiver laporan polisi untuk TPL maks. Rp 5 juta; waiver surat Kaditserse dengan risiko sendiri 5%","Pengembalian premi prorata (tanpa klaim); sister car; transit antar pulau sesuai PSAKBI","Kendaraan listrik: klausul wajib korsleting, kerusakan baterai, pengecualian keausan","Klausul wajib: LMA 5394 penyakit menular, sanction limitation, sengketa, extra contractual obligation"],"exclusions":["Kerusakan yang sudah ada sebelum polis (pre-existing damage)","Stiker, PPF, airbrush dan coating","Penggunaan komersial: rental, taksi online, angkutan umum, ambulans","Mobil sport","Merek Mazda; Mercedes-Benz dan BMW di atas 3 tahun","Nasabah PT Mutiara Multi Finance"],"subjectivities":["Tidak ada klaim sampai tanggal penutupan","Polis tidak boleh berlaku mundur (backdate)","Mobil bekas: min. 4 foto jelas tanpa crop, tiap sisi, di lokasi yang sama","Mobil baru tanpa survei: BSTK maks. 7 hari kerja dari permintaan; lewat dari itu wajib foto","Salinan polis berjalan (maks. H-1) boleh dipakai bila jaminannya tidak lebih luas","Binder ditinjau ulang bila loss ratio di atas 30%"],"max_age":{"PASSENGER":15,"COMMERCIAL_VEHICLE":15},"age_loadings":[]}'::jsonb)
) as v(coverage, max_age, notes, rules)
where i.code = 'OONA'
  and not exists (
    select 1 from public.sp_insurer_products p
    where p.insurer_id = i.id and p.product_type = 'CAR' and p.vehicle_coverage = v.coverage
  );
