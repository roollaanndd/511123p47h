-- Daftar berhenti berlangganan email kampanye (v2.31.0).
--
-- Satu baris per email yang memilih berhenti menerima pengumuman dan penawaran
-- (template `campaign`). Email layanan seperti tagihan, polis, kode masuk, dan
-- klaim tetap terkirim karena diperlukan untuk menjalankan layanan.
--
-- Hanya diakses lewat data-gateway (service_role):
--   - `email_unsubscribe` (publik, token HMAC dari tautan email) menambah baris;
--   - `admin_email_send_campaign` membaca tabel ini dan menolak mengirim kalau
--     tabel tidak bisa dibaca (gagal tertutup).
--
-- Rollback:
--   DROP TABLE IF EXISTS public.sp_email_unsubscribes;

CREATE TABLE IF NOT EXISTS public.sp_email_unsubscribes (
  email       text PRIMARY KEY CHECK (email = lower(email) AND char_length(email) <= 254),
  source      text NOT NULL DEFAULT 'LINK' CHECK (source IN ('LINK', 'ADMIN', 'EMAIL')),
  created_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.sp_email_unsubscribes IS
  'Email yang berhenti berlangganan kampanye. Hanya via data-gateway (service_role).';

ALTER TABLE public.sp_email_unsubscribes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_email_unsubscribes FROM anon, authenticated;
