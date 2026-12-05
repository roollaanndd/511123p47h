-- 20261123100000_pathy_error_log.sql
-- Tabel diagnostik kegagalan Pathy (sp_pathy_errors).
-- Digunakan oleh supabase/functions/_shared/pathyErrors.ts untuk mencatat
-- kode/status kegagalan tanpa menyimpan isi percakapan pengguna.

CREATE TABLE IF NOT EXISTS public.sp_pathy_errors (
  id              BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  source          TEXT NOT NULL CHECK (source IN ('client','agent','proxy','ai-proxy')),
  code            TEXT NOT NULL,
  http_status     INTEGER,
  route           TEXT,
  detail          TEXT,
  user_id         UUID,
  user_email      TEXT
);

-- RLS: hanya service_role (edge functions) yang boleh menulis; admin bisa baca.
ALTER TABLE public.sp_pathy_errors ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_insert_pathy_errors" ON public.sp_pathy_errors
  FOR INSERT WITH CHECK (auth.uid() IS NULL); -- dipanggil lewat service_role, bukan anon

CREATE POLICY "admin_select_pathy_errors" ON public.sp_pathy_errors
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.sp_users
      WHERE id = auth.uid()
        AND role IN ('MASTER_ADMIN','ADMIN','FINANCE','FINANCE_MANAGER','FINANCE_DIRECTOR','INSURANCE_ADMIN','OPERATOR')
    )
  );

-- Index untuk penelusuran cepat berdasarkan user dan waktu.
CREATE INDEX IF NOT EXISTS idx_sp_pathy_errors_user_id ON public.sp_pathy_errors (user_id);
CREATE INDEX IF NOT EXISTS idx_sp_pathy_errors_created_at ON public.sp_pathy_errors (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_sp_pathy_errors_code ON public.sp_pathy_errors (code);
