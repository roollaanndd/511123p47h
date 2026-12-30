-- v2.99.0 — log pendaftaran dan masuk Apps Mitra.
--
-- Mencatat di langkah mana calon mitra berhenti dan kenapa ditolak, supaya
-- masalah masuk bisa dicari tanpa menebak dari log server.
--
--   Dicatat        langkah, cara masuk, alasan ditolak, jenis perangkat, versi
--                  aplikasi, jam, dan kode kunjungan acak.
--   Tidak dicatat  email atau nomor HP yang diketik, kata sandi, kode, NIK,
--                  alamat IP. Kolomnya memang tidak ada, dan setiap kolom hanya
--                  menerima nilai dari daftar tetap.
--
-- Akses: siapa pun boleh menambah satu baris (orangnya belum masuk), tidak ada
-- yang bisa membaca, mengubah, atau menghapus lewat API. Admin membaca lewat
-- admin_signup_log(), yang memeriksa perannya. Isinya dihapus setelah 90 hari.
--
-- Aditif dan idempoten. Membatalkan:
--   SELECT cron.unschedule('signup-log-prune');
--   DROP FUNCTION public.admin_signup_log(integer), public.prune_signup_log();
--   DROP TABLE public.sp_signup_log; DROP FUNCTION public.sp_signup_log_stamp();

CREATE TABLE IF NOT EXISTS public.sp_signup_log (
  id          bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at  timestamptz NOT NULL DEFAULT now(),
  visit       text NOT NULL,
  step        text NOT NULL,
  way         text,
  reason      text,
  device      text NOT NULL,
  app_version text NOT NULL,
  user_id     uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT sp_signup_log_visit_ck   CHECK (visit ~ '^[a-z0-9]{12}$'),
  CONSTRAINT sp_signup_log_step_ck    CHECK (step IN ('open', 'choose', 'code', 'verified', 'home', 'refused')),
  CONSTRAINT sp_signup_log_way_ck     CHECK (way IN ('google', 'email', 'password', 'code')),
  CONSTRAINT sp_signup_log_reason_ck  CHECK (reason IN ('password', 'password_google', 'unverified', 'code_wrong', 'limited', 'network', 'google_failed', 'other')),
  CONSTRAINT sp_signup_log_refused_ck CHECK ((step = 'refused') = (reason IS NOT NULL)),
  CONSTRAINT sp_signup_log_device_ck  CHECK (device IN ('iphone', 'android', 'computer')),
  CONSTRAINT sp_signup_log_version_ck CHECK (app_version ~ '^[0-9]{1,3}[.][0-9]{1,3}[.][0-9]{1,3}$')
);

COMMENT ON TABLE public.sp_signup_log IS 'Langkah daftar dan masuk Apps Mitra. Tanpa email, nomor HP, kata sandi, kode, NIK, atau IP. Dihapus setelah 90 hari.';
COMMENT ON COLUMN public.sp_signup_log.visit IS 'Kode acak satu kunjungan, dibuat di perangkat. Bukan pengenal orang.';
COMMENT ON COLUMN public.sp_signup_log.user_id IS 'Diisi server dari sesi yang masuk; kosong selama belum masuk.';

CREATE INDEX IF NOT EXISTS idx_sp_signup_log_created_at ON public.sp_signup_log (created_at);
CREATE INDEX IF NOT EXISTS idx_sp_signup_log_user_id ON public.sp_signup_log (user_id) WHERE user_id IS NOT NULL;

-- Jam dan pemilik baris ditentukan server, dan jumlahnya dibatasi per jam: 120
-- per alamat, 600 untuk semuanya. Yang lewat batas dibuang tanpa galat, karena
-- log tidak boleh mengganggu orang yang sedang masuk. Alamatnya hanya dipakai
-- untuk menghitung, sebagai sidik harian di sp_rate_limits, dan ikut dihapus.
CREATE OR REPLACE FUNCTION public.sp_signup_log_stamp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  headers json := nullif(current_setting('request.headers', true), '')::json;
  address text := coalesce(headers ->> 'cf-connecting-ip', split_part(headers ->> 'x-forwarded-for', ',', 1), '');
  hour_key text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD-HH24');
  gate record;
  used integer;
BEGIN
  NEW.created_at := now();
  NEW.user_id := auth.uid();
  FOR gate IN
    SELECT * FROM (VALUES
      ('sl:' || encode(sha256(convert_to(left(hour_key, 10) || '|' || address, 'UTF8')), 'hex'), 120),
      ('sl:all', 600)
    ) AS g(identifier, quota)
  LOOP
    INSERT INTO public.sp_rate_limits AS r (identifier, action, hour_bucket, request_count, last_request)
    VALUES (gate.identifier, 'signup_log', hour_key, 1, now())
    ON CONFLICT (identifier, action, hour_bucket)
      DO UPDATE SET request_count = r.request_count + 1, last_request = now()
    RETURNING r.request_count INTO used;
    IF used > gate.quota THEN
      RETURN NULL;
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER sp_signup_log_stamp
  BEFORE INSERT ON public.sp_signup_log
  FOR EACH ROW EXECUTE FUNCTION public.sp_signup_log_stamp();

-- Hak akses bawaan proyek memberi semuanya ke anon dan authenticated, jadi
-- dicabut dulu, lalu hanya kolom yang boleh diisi yang diberikan.
ALTER TABLE public.sp_signup_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_signup_log FROM PUBLIC, anon, authenticated;
REVOKE ALL ON SEQUENCE public.sp_signup_log_id_seq FROM PUBLIC, anon, authenticated;
GRANT INSERT (visit, step, way, reason, device, app_version) ON public.sp_signup_log TO anon, authenticated;

DROP POLICY IF EXISTS sp_signup_log_insert ON public.sp_signup_log;
CREATE POLICY sp_signup_log_insert ON public.sp_signup_log
  FOR INSERT TO anon, authenticated
  WITH CHECK (user_id IS NOT DISTINCT FROM (SELECT auth.uid()));

-- Bacaan admin. Pemanggil dikenali dengan cara yang sama seperti data-gateway:
-- id akun dulu, lalu email yang sudah dikonfirmasi untuk akun lama. Hanya admin
-- utama dan admin; peran keuangan tidak (is_admin() terlalu luas untuk log ini).
CREATE OR REPLACE FUNCTION public.admin_signup_log(p_days integer DEFAULT 30)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  span interval := make_interval(days => least(greatest(coalesce(p_days, 30), 1), 90));
  caller record;
  result jsonb;
BEGIN
  SELECT u.role, u.is_suspended, u.deletion_requested_at INTO caller
    FROM public.sp_users u WHERE u.id = auth.uid();
  IF NOT FOUND THEN
    SELECT u.role, u.is_suspended, u.deletion_requested_at INTO caller
      FROM auth.users a JOIN public.sp_users u ON u.email = lower(a.email)
     WHERE a.id = auth.uid() AND a.email_confirmed_at IS NOT NULL;
  END IF;
  IF NOT FOUND OR caller.role NOT IN ('MASTER_ADMIN', 'ADMIN') OR caller.is_suspended OR caller.deletion_requested_at IS NOT NULL THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  WITH picked AS (
    SELECT l.* FROM public.sp_signup_log l
     WHERE l.created_at >= now() - span
     ORDER BY l.id DESC LIMIT 5000
  ), people AS (
    SELECT p.user_id, u.name, a.created_at AS since,
           EXISTS (SELECT 1 FROM public.sp_quotes q WHERE q.agent_id IN (p.user_id, u.id)) AS quoted,
           EXISTS (SELECT 1 FROM public.sp_policy_orders o WHERE o.agent_id IN (p.user_id, u.id) AND o.deleted_at IS NULL) AS ordered
      FROM (SELECT DISTINCT k.user_id FROM picked k WHERE k.user_id IS NOT NULL) p
      JOIN auth.users a ON a.id = p.user_id
      LEFT JOIN LATERAL (
        SELECT s.id, s.name FROM public.sp_users s
         WHERE s.id = p.user_id OR (a.email_confirmed_at IS NOT NULL AND s.email = lower(a.email))
         ORDER BY (s.id = p.user_id) DESC LIMIT 1
      ) u ON true
  )
  SELECT jsonb_build_object(
    'events', coalesce((SELECT jsonb_agg(jsonb_build_object(
        'at', k.created_at, 'visit', k.visit, 'step', k.step, 'way', k.way, 'reason', k.reason,
        'device', k.device, 'version', k.app_version, 'user', k.user_id) ORDER BY k.id) FROM picked k), '[]'::jsonb),
    'people', coalesce((SELECT jsonb_object_agg(p.user_id, jsonb_build_object(
        'name', p.name, 'since', p.since, 'quoted', p.quoted, 'ordered', p.ordered)) FROM people p), '{}'::jsonb),
    'full', (SELECT count(*) < 5000 FROM picked)
  ) INTO result;
  RETURN result;
END;
$$;

-- Penghapusan otomatis, termasuk hitungan per alamat yang sudah lewat dua hari.
CREATE OR REPLACE FUNCTION public.prune_signup_log()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  DELETE FROM public.sp_signup_log WHERE created_at < now() - interval '90 days';
  DELETE FROM public.sp_rate_limits WHERE action = 'signup_log' AND created_at < now() - interval '2 days';
$$;

REVOKE ALL ON FUNCTION public.sp_signup_log_stamp() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.prune_signup_log() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_signup_log(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_signup_log(integer) TO authenticated;

SELECT cron.schedule('signup-log-prune', '20 18 * * *', 'SELECT public.prune_signup_log()');

NOTIFY pgrst, 'reload schema';
