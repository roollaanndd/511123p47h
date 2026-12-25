-- v2.90.0 — klaim untuk unit armada B2B.
--
-- Klien korporat melaporkan klaim untuk satu unit di dalam order yang polisnya
-- sudah terbit. Klaimnya masuk ke tabel klaim yang sama dengan klaim nasabah,
-- jadi Portal Asuransi dan CMS membacanya tanpa jalur baru. Dua kolom ini
-- menyimpan order dan unit asalnya; klaim lama tetap kosong di keduanya.
--
-- Aditif dan idempoten. Akses langsung tetap ditutup oleh RLS yang ada; klien
-- B2B membaca dan menulis lewat data-gateway, yang memeriksa kepemilikan order.
ALTER TABLE public.sp_claims
  ADD COLUMN IF NOT EXISTS b2b_batch_id uuid REFERENCES public.sp_b2b_batches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS b2b_item_id  uuid REFERENCES public.sp_b2b_batch_items(id) ON DELETE SET NULL;

COMMENT ON COLUMN public.sp_claims.b2b_batch_id IS 'Order B2B asal klaim; kosong untuk klaim nasabah individual.';
COMMENT ON COLUMN public.sp_claims.b2b_item_id IS 'Unit di dalam order B2B yang diklaim.';

CREATE INDEX IF NOT EXISTS idx_sp_claims_b2b_batch
  ON public.sp_claims (b2b_batch_id) WHERE b2b_batch_id IS NOT NULL;

NOTIFY pgrst, 'reload schema';
