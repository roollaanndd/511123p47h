-- v2.22.2 — "Komisi = diskon, maks. 25%" berlaku untuk SEMUA asuransi.
-- Menyamakan batas diskon tiap produk dengan tarif komisinya (maks. 25%)
-- dan mengosongkan tarif koin per produk yang tidak dipakai lagi.
-- BELUM DITERAPKAN: perlu persetujuan sebelum dijalankan di produksi.
BEGIN;

UPDATE sp_insurer_products
SET max_discount_rate = LEAST(base_commission_rate, 0.25),
    coin_rate = 0,
    updated_at = now()
WHERE max_discount_rate IS DISTINCT FROM LEAST(base_commission_rate, 0.25)
   OR coin_rate <> 0;

UPDATE sp_product_configs
SET max_discount_rate = LEAST(base_commission_rate, 0.25),
    coin_rate = 0,
    updated_at = now()
WHERE max_discount_rate IS DISTINCT FROM LEAST(base_commission_rate, 0.25)
   OR coin_rate <> 0;

COMMIT;
