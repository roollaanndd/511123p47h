-- v2.22.1 — tarif komisi agen dan tarif koin produk tidak lagi
-- bisa dibaca langsung dari tabel oleh akun mana pun (nasabah, B2B, mitra,
-- asuransi, operator). Aplikasi membacanya lewat data-gateway (service role):
--   list_purchasable_insurer_products — tarif hanya untuk AGENT, admin inti, finance
--   get_product_config                — idem
--   admin_list_insurer_products / admin_list_product_configs — admin inti, finance
--
-- max_discount_rate tetap terbaca: itu batas diskon promo yang ditampilkan ke
-- nasabah di wizard (server tetap membatasi ulang).
-- Kolom lain (logo, biaya polis, materai, aturan underwriting, dst.) tetap
-- bisa dibaca akun yang login seperti sebelumnya; RLS baris tidak berubah.
-- Tidak menyentuh data. Kembalikan dengan GRANT SELECT ON ... TO authenticated.
--
-- Terapkan HANYA setelah kode v2.22.1 live (kode lama membaca select('*')).

BEGIN;

REVOKE SELECT ON public.sp_insurer_products FROM anon, authenticated;
GRANT SELECT (
  id, insurer_id, product_type, vehicle_coverage, max_vehicle_age_years,
  max_discount_rate, stamp_duty, policy_cost, authorized_garage_rate, authorized_garage_max_age_years,
  is_active, notes, created_at, updated_at, ojk_rate_band, uw_rules
) ON public.sp_insurer_products TO authenticated;

REVOKE SELECT ON public.sp_product_configs FROM anon, authenticated;
GRANT SELECT (
  id, product_code, product_name, vehicle_type, coverage_type,
  max_discount_rate, is_active, notes, created_at, updated_at, rate_band
) ON public.sp_product_configs TO authenticated;

COMMIT;
