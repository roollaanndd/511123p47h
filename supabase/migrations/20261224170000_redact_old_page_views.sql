-- Samarkan token di jalur halaman lama (sp_page_views).
--
-- BELUM DITERAPKAN. Jalankan SESUDAH 20261224093000: trigger
-- trg_sp_page_views_redact dari migrasi itu yang menyamarkan. Dipisah supaya
-- penulisan ulang baris tidak menahan kunci kebijakan RLS dan storage.objects.
-- Hanya mengunci baris yang diubah; pencatatan halaman baru tetap jalan.
-- Aman diulang: baris yang sudah disamarkan tidak lagi berisi token.
--
-- ROLLBACK: tidak ada. Token yang disamarkan memang tidak boleh dikembalikan.
SET lock_timeout = '5s';

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger
                 WHERE tgrelid = 'public.sp_page_views'::regclass AND tgname = 'trg_sp_page_views_redact') THEN
    RAISE EXCEPTION 'Terapkan 20261224093000 dulu: trigger penyamaran belum ada.';
  END IF;
END $$;

UPDATE public.sp_page_views SET page = page
WHERE page ~* '^/(sppa|polis|review|q|payment)/' OR page ~ '[?#]' OR page ~ '/[A-Za-z0-9_-]{20,}(/|$)';

RESET lock_timeout;
