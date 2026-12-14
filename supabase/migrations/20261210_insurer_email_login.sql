-- 20261210_insurer_email_login.sql — v2.10.2
--
-- 1. sp_insurer_login_codes: kode masuk 6 digit untuk login Insurer lewat
--    email terdaftar (pic_email/admin_email). Hanya hash + salt yang disimpan.
--    Deny-all RLS: diakses eksklusif oleh data-gateway (service_role).
-- 2. sp_insurer_auth_tokens.token boleh NULL: sesi baru hanya menyimpan
--    token_hash. Plaintext lama yang sudah punya hash dikosongkan (audit:
--    plaintext di tabel membatalkan manfaat hashing).
--
-- Aditif & aman diulang. Rollback: lihat bagian bawah.

CREATE TABLE IF NOT EXISTS public.sp_insurer_login_codes (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  insurer_id   uuid NOT NULL REFERENCES public.sp_insurers(id) ON DELETE CASCADE,
  email        text NOT NULL CHECK (email = lower(email) AND length(email) <= 254),
  code_hash    text NOT NULL CHECK (code_hash ~ '^[0-9a-f]{64}$'),
  salt         text NOT NULL CHECK (salt ~ '^[0-9a-f]{32}$'),
  expires_at   timestamptz NOT NULL,
  attempts     smallint NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  consumed_at  timestamptz,
  ip           text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sp_insurer_login_codes_email_open_idx
  ON public.sp_insurer_login_codes (email, created_at DESC)
  WHERE consumed_at IS NULL;
CREATE INDEX IF NOT EXISTS sp_insurer_login_codes_insurer_idx
  ON public.sp_insurer_login_codes (insurer_id);

ALTER TABLE public.sp_insurer_login_codes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_insurer_login_codes FROM anon, authenticated;
-- Sengaja tanpa policy: deny-all untuk anon/authenticated.

ALTER TABLE public.sp_insurer_auth_tokens ALTER COLUMN token DROP NOT NULL;

UPDATE public.sp_insurer_auth_tokens
   SET token_hash = encode(extensions.digest(token, 'sha256'), 'hex')
 WHERE token_hash IS NULL AND token IS NOT NULL;

UPDATE public.sp_insurer_auth_tokens
   SET token = NULL
 WHERE token_hash IS NOT NULL AND token IS NOT NULL;

COMMENT ON TABLE public.sp_insurer_login_codes IS
  'Kode masuk Insurer Portal via email (v2.10.2). Hash+salt saja, 10 menit, 5 percobaan, sekali pakai. Gateway only.';

-- Rollback:
--   DROP TABLE public.sp_insurer_login_codes;
--   (token yang sudah dikosongkan tidak bisa dipulihkan — buat token baru.)
