-- 20261211_email_crm.sql — v2.11.0 (Email CRM)
--
-- Riwayat kirim email transaksional dan kampanye. Satu baris per email.
-- Deny-all RLS: hanya data-gateway (service_role) yang membaca/menulis; admin
-- melihatnya lewat aksi `admin_email_log`.
--
-- Pengaturan template (teks, aktif/nonaktif, batas harian) TIDAK butuh tabel:
-- disimpan di sp_website_config (section_key = 'email_crm_config').
--
-- Aditif & aman diulang. Rollback: DROP TABLE public.sp_email_log;

CREATE TABLE IF NOT EXISTS public.sp_email_log (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  template_key text NOT NULL,
  flow         text,
  to_email     text NOT NULL CHECK (length(to_email) <= 254),
  subject      text,
  status       text NOT NULL CHECK (status IN ('SENT', 'FAILED', 'SKIPPED')),
  resend_id    text,
  error        text,
  campaign     text,
  created_by   text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sp_email_log_created_idx
  ON public.sp_email_log (created_at DESC);
CREATE INDEX IF NOT EXISTS sp_email_log_template_idx
  ON public.sp_email_log (template_key, created_at DESC);
CREATE INDEX IF NOT EXISTS sp_email_log_campaign_idx
  ON public.sp_email_log (campaign, created_at DESC) WHERE campaign IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_email_log_sent_day_idx
  ON public.sp_email_log (created_at) WHERE status = 'SENT';

ALTER TABLE public.sp_email_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_email_log FROM anon, authenticated;
-- Sengaja tanpa policy: deny-all untuk anon/authenticated.

COMMENT ON TABLE public.sp_email_log IS
  'Riwayat email Resend (v2.11.0). Berisi alamat penerima: hanya gateway (admin inti). Pangkas > 90 hari secara berkala.';
