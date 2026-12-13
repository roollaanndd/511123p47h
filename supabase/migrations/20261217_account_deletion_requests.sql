-- Hapus akun mandiri (Fase A kesiapan Play Store & App Store).
--
-- Nasabah dan Mitra bisa meminta penghapusan akun dari app atau dari halaman
-- web /hapus-akun. Alurnya:
--   1. Permintaan masuk (gateway `request_account_deletion`): akun langsung
--      dinonaktifkan (`sp_users.deletion_requested_at` terisi, akun auth
--      diblokir) dan satu baris PENDING dibuat di tabel di bawah.
--   2. Admin memproses (gateway `admin_process_deletion_request`):
--      - APPROVE: data pribadi di sp_users dianonimkan dan akun auth dihapus.
--        Baris sp_users TIDAK dihapus, karena polis, klaim, komisi dan dompet
--        mengacu ke id-nya (sebagian dengan ON DELETE CASCADE, yang justru
--        akan menghapus jejak uang).
--      - REJECT: akun diaktifkan kembali, dengan catatan admin.
--
-- Tabel ini tidak menyimpan email atau nama. Selama PENDING, admin membaca
-- identitas dari sp_users; setelah COMPLETED yang tersisa hanya id.
--
-- Rollback:
--   DROP TRIGGER IF EXISTS trg_guard_sp_users_deletion_state ON public.sp_users;
--   DROP FUNCTION IF EXISTS public.guard_sp_users_deletion_state();
--   DROP TABLE IF EXISTS public.sp_account_deletion_requests;
--   ALTER TABLE public.sp_users DROP COLUMN IF EXISTS deletion_requested_at;

ALTER TABLE public.sp_users
  ADD COLUMN IF NOT EXISTS deletion_requested_at timestamptz;

COMMENT ON COLUMN public.sp_users.deletion_requested_at IS
  'Cap waktu permintaan hapus akun. NULL = aktif. Gateway menolak semua aksi bila terisi.';

CREATE TABLE IF NOT EXISTS public.sp_account_deletion_requests (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id       uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  auth_id       uuid,
  role          text NOT NULL,
  source        text NOT NULL CHECK (source IN ('APP', 'WEB')),
  reason        text CHECK (reason IS NULL OR char_length(reason) <= 500),
  status        text NOT NULL DEFAULT 'PENDING'
                  CHECK (status IN ('PENDING', 'COMPLETED', 'REJECTED')),
  requested_at  timestamptz NOT NULL DEFAULT now(),
  processed_at  timestamptz,
  processed_by  uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  admin_note    text CHECK (admin_note IS NULL OR char_length(admin_note) <= 500)
);

-- Satu permintaan terbuka per akun.
CREATE UNIQUE INDEX IF NOT EXISTS sp_account_deletion_requests_one_pending
  ON public.sp_account_deletion_requests (user_id)
  WHERE status = 'PENDING';

CREATE INDEX IF NOT EXISTS sp_account_deletion_requests_status_idx
  ON public.sp_account_deletion_requests (status, requested_at);

-- Deny-all: hanya gateway (service role) yang membaca/menulis.
ALTER TABLE public.sp_account_deletion_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_account_deletion_requests FROM anon, authenticated;

-- ── Pengguna tidak boleh menghapus tanda nonaktifnya sendiri ──────────────
-- sp_users punya policy self-update, jadi kolom baru ini perlu dijaga. Fungsi
-- terpisah (bukan memperluas guard_sp_users_sensitive_self_updates) supaya
-- migrasi ini tidak perlu menyalin ulang daftar kolom guard yang lama.
CREATE OR REPLACE FUNCTION public.guard_sp_users_deletion_state()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
BEGIN
  IF auth.uid() IS NOT NULL
     AND COALESCE(auth.role(), '') <> 'service_role'
     AND COALESCE(public.is_admin(), false) = false
     AND NEW.deletion_requested_at IS DISTINCT FROM OLD.deletion_requested_at THEN
    RAISE EXCEPTION 'Account deletion state can only be changed by the platform'
      USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION public.guard_sp_users_deletion_state() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.guard_sp_users_deletion_state() FROM anon;
REVOKE ALL ON FUNCTION public.guard_sp_users_deletion_state() FROM authenticated;

DROP TRIGGER IF EXISTS trg_guard_sp_users_deletion_state ON public.sp_users;
CREATE TRIGGER trg_guard_sp_users_deletion_state
  BEFORE UPDATE ON public.sp_users
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_sp_users_deletion_state();
