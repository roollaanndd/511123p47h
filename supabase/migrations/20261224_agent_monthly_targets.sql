-- Target bulanan mitra yang bisa diatur Admin (v2.72.0).
--
-- Sebelumnya Papan peringkat di Apps Mitra memakai target tetap Rp10 juta
-- di kode (`MONTHLY_TARGET` di components/agent/AgentLeaderboard.tsx). Kini:
--
--   1. Target per tier  : satu angka per tier mitra (sp_agent_tiers.code).
--   2. Target per mitra : pengecualian untuk satu mitra, MENANG atas tier.
--   3. Bawaan           : Rp10.000.000 bila tier belum diberi target, jadi
--                         tidak ada yang berubah sampai admin mengisinya.
--
-- Urutan: target mitra → target tier mitra → Rp10.000.000.
--
-- Akses (tanpa edge function, supaya tidak menunggu deploy data-gateway):
--   • Ketiga tabel di bawah deny-all untuk anon/authenticated. Tidak ada
--     SELECT langsung dari klien.
--   • Mitra membaca HANYA target efektifnya sendiri lewat
--     get_my_monthly_target() (identitas dari JWT, tanpa parameter id).
--   • Admin membaca/menulis lewat fungsi admin_* di bawah. Peran dicek di
--     dalam fungsi:
--       - lihat              : MASTER_ADMIN, ADMIN, FINANCE_MANAGER
--                              (sama dengan menu Admin › Produk & Tier › Tier & Promo)
--       - ubah target tier   : MASTER_ADMIN, ADMIN (sama dengan mengubah struktur tier)
--       - ubah target mitra  : MASTER_ADMIN, ADMIN, FINANCE_MANAGER
--                              (sama dengan menetapkan tier ke mitra)
--   • Identitas pemanggil diselesaikan sama seperti data-gateway: sp_users.id =
--     auth.uid(), atau (akun lama) email yang SUDAH dikonfirmasi. Akun yang
--     sedang meminta hapus akun ditolak.
--   • Setiap perubahan dicatat di sp_agent_target_changes (append-only).
--
-- Target hanya untuk tampilan Papan peringkat. Tidak menyentuh komisi, koin,
-- dompet, tier otomatis, atau aturan uang mana pun.
--
-- Aman dijalankan ulang.
--
-- Rollback:
--   DROP FUNCTION IF EXISTS public.get_my_monthly_target();
--   DROP FUNCTION IF EXISTS public.admin_list_agent_targets();
--   DROP FUNCTION IF EXISTS public.admin_set_tier_monthly_target(text, bigint);
--   DROP FUNCTION IF EXISTS public.admin_set_agent_monthly_target(uuid, bigint, text);
--   DROP FUNCTION IF EXISTS public.admin_search_agents_for_target(text);
--   DROP FUNCTION IF EXISTS public.sp_target_caller();
--   DROP TABLE IF EXISTS public.sp_agent_target_changes;
--   DROP TABLE IF EXISTS public.sp_agent_target_overrides;
--   DROP TABLE IF EXISTS public.sp_agent_tier_targets;
--   (Papan peringkat versi web yang baru tetap jalan: bila fungsi tidak ada,
--   ia menampilkan target bawaan Rp10.000.000.)

-- ── Tabel ────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS public.sp_agent_tier_targets (
  tier_code             text PRIMARY KEY
                          REFERENCES public.sp_agent_tiers(code)
                          ON UPDATE CASCADE ON DELETE CASCADE,
  monthly_target_amount bigint NOT NULL
                          CHECK (monthly_target_amount BETWEEN 1000 AND 100000000000),
  updated_by            uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.sp_agent_tier_targets IS
  'Target komisi cair bulanan per tier mitra (Papan peringkat). Tanpa baris = bawaan Rp10.000.000.';

CREATE TABLE IF NOT EXISTS public.sp_agent_target_overrides (
  agent_id              uuid PRIMARY KEY
                          REFERENCES public.sp_users(id) ON DELETE CASCADE,
  monthly_target_amount bigint NOT NULL
                          CHECK (monthly_target_amount BETWEEN 1000 AND 100000000000),
  note                  text CHECK (note IS NULL OR char_length(note) <= 300),
  updated_by            uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.sp_agent_target_overrides IS
  'Target komisi cair bulanan khusus satu mitra. Menang atas target tier.';

CREATE TABLE IF NOT EXISTS public.sp_agent_target_changes (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope       text NOT NULL CHECK (scope IN ('TIER', 'AGENT')),
  tier_code   text,
  agent_id    uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  old_amount  bigint,
  new_amount  bigint,          -- NULL = dikembalikan ke tier/bawaan
  note        text CHECK (note IS NULL OR char_length(note) <= 300),
  changed_by  uuid REFERENCES public.sp_users(id) ON DELETE SET NULL,
  changed_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((scope = 'TIER' AND tier_code IS NOT NULL) OR (scope = 'AGENT'))
);

CREATE INDEX IF NOT EXISTS sp_agent_target_changes_changed_at_idx
  ON public.sp_agent_target_changes (changed_at DESC);

-- Deny-all: tidak ada policy untuk anon/authenticated. Semua akses lewat
-- fungsi SECURITY DEFINER di bawah atau service role.
ALTER TABLE public.sp_agent_tier_targets     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_agent_target_overrides ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_agent_target_changes   ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_agent_tier_targets     FROM anon, authenticated;
REVOKE ALL ON public.sp_agent_target_overrides FROM anon, authenticated;
REVOKE ALL ON public.sp_agent_target_changes   FROM anon, authenticated;

-- ── Identitas pemanggil ──────────────────────────────────────────────────
-- Sama dengan data-gateway (index.ts): id = auth.uid(), lalu email yang sudah
-- dikonfirmasi untuk akun lama yang sp_users.id-nya berbeda dari id auth.
-- Hanya dipanggil dari fungsi SECURITY DEFINER di file ini.
CREATE OR REPLACE FUNCTION public.sp_target_caller()
RETURNS TABLE (id uuid, role text, tier text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_uid   uuid := auth.uid();
  v_email text;
  v_conf  timestamptz;
BEGIN
  IF v_uid IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT u.id, u.role, u.tier
      FROM public.sp_users u
     WHERE u.id = v_uid
       AND u.deletion_requested_at IS NULL;
  IF FOUND THEN
    RETURN;
  END IF;

  -- Jangan jatuh ke email bila baris dengan id ini ada tetapi sedang dihapus.
  IF EXISTS (SELECT 1 FROM public.sp_users u WHERE u.id = v_uid) THEN
    RETURN;
  END IF;

  SELECT lower(a.email), a.email_confirmed_at
    INTO v_email, v_conf
    FROM auth.users a
   WHERE a.id = v_uid;

  IF v_email IS NULL OR v_email = '' OR v_conf IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY
    SELECT u.id, u.role, u.tier
      FROM public.sp_users u
     WHERE u.email = v_email
       AND u.deletion_requested_at IS NULL
     LIMIT 1;
END;
$function$;

REVOKE ALL ON FUNCTION public.sp_target_caller() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.sp_target_caller() FROM anon, authenticated;

-- ── Mitra: target efektif sendiri ────────────────────────────────────────
-- { amount, source: 'AGENT' | 'TIER' | 'DEFAULT', tier_code, default_amount }
CREATE OR REPLACE FUNCTION public.get_my_monthly_target()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  c_default constant bigint := 10000000;
  v_id      uuid;
  v_tier    text;
  v_amount  bigint;
BEGIN
  SELECT c.id, c.tier INTO v_id, v_tier FROM public.sp_target_caller() c;
  IF v_id IS NULL THEN
    RAISE EXCEPTION 'Profil tidak ditemukan' USING ERRCODE = '42501';
  END IF;

  SELECT o.monthly_target_amount INTO v_amount
    FROM public.sp_agent_target_overrides o
   WHERE o.agent_id = v_id;
  IF v_amount IS NOT NULL THEN
    RETURN jsonb_build_object('amount', v_amount, 'source', 'AGENT',
                              'tier_code', v_tier, 'default_amount', c_default);
  END IF;

  SELECT t.monthly_target_amount INTO v_amount
    FROM public.sp_agent_tier_targets t
   WHERE t.tier_code = v_tier;
  IF v_amount IS NOT NULL THEN
    RETURN jsonb_build_object('amount', v_amount, 'source', 'TIER',
                              'tier_code', v_tier, 'default_amount', c_default);
  END IF;

  RETURN jsonb_build_object('amount', c_default, 'source', 'DEFAULT',
                            'tier_code', v_tier, 'default_amount', c_default);
END;
$function$;

REVOKE ALL ON FUNCTION public.get_my_monthly_target() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_my_monthly_target() FROM anon;
GRANT EXECUTE ON FUNCTION public.get_my_monthly_target() TO authenticated;

-- ── Admin: daftar target tier dan pengecualian mitra ─────────────────────
CREATE OR REPLACE FUNCTION public.admin_list_agent_targets()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  c_default constant bigint := 10000000;
  v_role    text;
BEGIN
  SELECT c.role INTO v_role FROM public.sp_target_caller() c;
  IF v_role IS NULL OR v_role NOT IN ('MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER') THEN
    RAISE EXCEPTION 'Tidak diizinkan' USING ERRCODE = '42501';
  END IF;

  RETURN jsonb_build_object(
    'default_amount', c_default,
    'can_edit_tiers', v_role IN ('MASTER_ADMIN', 'ADMIN'),
    'can_edit_agents', true,
    'tiers', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'code', t.code,
               'name', t.name,
               'rank', t.rank,
               'color', t.color,
               'is_default', t.is_default,
               'monthly_target_amount', tt.monthly_target_amount,
               'updated_at', tt.updated_at,
               'agent_count', (SELECT count(*) FROM public.sp_users u
                                WHERE u.tier = t.code AND u.role = 'AGENT'
                                  AND u.deletion_requested_at IS NULL)
             ) ORDER BY t.rank, t.code)
        FROM public.sp_agent_tiers t
        LEFT JOIN public.sp_agent_tier_targets tt ON tt.tier_code = t.code
       WHERE t.is_active
    ), '[]'::jsonb),
    'overrides', COALESCE((
      SELECT jsonb_agg(jsonb_build_object(
               'agent_id', o.agent_id,
               'name', u.name,
               'agent_code', u.agent_code,
               'tier', u.tier,
               'monthly_target_amount', o.monthly_target_amount,
               'note', o.note,
               'updated_at', o.updated_at
             ) ORDER BY u.name)
        FROM public.sp_agent_target_overrides o
        JOIN public.sp_users u ON u.id = o.agent_id
    ), '[]'::jsonb)
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_list_agent_targets() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_list_agent_targets() FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_list_agent_targets() TO authenticated;

-- ── Admin: atur target satu tier (NULL = kembali ke bawaan) ──────────────
CREATE OR REPLACE FUNCTION public.admin_set_tier_monthly_target(p_tier_code text, p_amount bigint)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id    uuid;
  v_role  text;
  v_old   bigint;
BEGIN
  SELECT c.id, c.role INTO v_id, v_role FROM public.sp_target_caller() c;
  IF v_role IS NULL OR v_role NOT IN ('MASTER_ADMIN', 'ADMIN') THEN
    RAISE EXCEPTION 'Hanya MASTER_ADMIN atau ADMIN yang bisa mengubah target tier'
      USING ERRCODE = '42501';
  END IF;
  IF p_tier_code IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.sp_agent_tiers t WHERE t.code = p_tier_code AND t.is_active) THEN
    RAISE EXCEPTION 'Tier tidak ditemukan atau nonaktif' USING ERRCODE = 'P0002';
  END IF;
  IF p_amount IS NOT NULL AND (p_amount < 1000 OR p_amount > 100000000000) THEN
    RAISE EXCEPTION 'Target harus antara Rp1.000 dan Rp100.000.000.000' USING ERRCODE = '22023';
  END IF;

  SELECT tt.monthly_target_amount INTO v_old
    FROM public.sp_agent_tier_targets tt WHERE tt.tier_code = p_tier_code FOR UPDATE;

  IF p_amount IS NULL THEN
    DELETE FROM public.sp_agent_tier_targets WHERE tier_code = p_tier_code;
  ELSE
    INSERT INTO public.sp_agent_tier_targets AS tt (tier_code, monthly_target_amount, updated_by, updated_at)
    VALUES (p_tier_code, p_amount, v_id, now())
    ON CONFLICT (tier_code) DO UPDATE
      SET monthly_target_amount = EXCLUDED.monthly_target_amount,
          updated_by = EXCLUDED.updated_by,
          updated_at = EXCLUDED.updated_at;
  END IF;

  IF v_old IS DISTINCT FROM p_amount THEN
    INSERT INTO public.sp_agent_target_changes (scope, tier_code, old_amount, new_amount, changed_by)
    VALUES ('TIER', p_tier_code, v_old, p_amount, v_id);
  END IF;

  RETURN jsonb_build_object('tier_code', p_tier_code, 'monthly_target_amount', p_amount);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_tier_monthly_target(text, bigint) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_tier_monthly_target(text, bigint) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_set_tier_monthly_target(text, bigint) TO authenticated;

-- ── Admin: atur target satu mitra (NULL = ikut tier lagi) ────────────────
CREATE OR REPLACE FUNCTION public.admin_set_agent_monthly_target(p_agent_id uuid, p_amount bigint, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
VOLATILE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_id    uuid;
  v_role  text;
  v_old   bigint;
  v_note  text := NULLIF(btrim(COALESCE(p_note, '')), '');
BEGIN
  SELECT c.id, c.role INTO v_id, v_role FROM public.sp_target_caller() c;
  IF v_role IS NULL OR v_role NOT IN ('MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER') THEN
    RAISE EXCEPTION 'Peran Anda tidak bisa mengubah target mitra' USING ERRCODE = '42501';
  END IF;
  IF p_agent_id IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.sp_users u WHERE u.id = p_agent_id AND u.role = 'AGENT') THEN
    RAISE EXCEPTION 'Target khusus hanya untuk akun mitra (AGENT)' USING ERRCODE = 'P0002';
  END IF;
  IF p_amount IS NOT NULL AND (p_amount < 1000 OR p_amount > 100000000000) THEN
    RAISE EXCEPTION 'Target harus antara Rp1.000 dan Rp100.000.000.000' USING ERRCODE = '22023';
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 300 THEN
    RAISE EXCEPTION 'Catatan maksimal 300 karakter' USING ERRCODE = '22023';
  END IF;

  SELECT o.monthly_target_amount INTO v_old
    FROM public.sp_agent_target_overrides o WHERE o.agent_id = p_agent_id FOR UPDATE;

  IF p_amount IS NULL THEN
    DELETE FROM public.sp_agent_target_overrides WHERE agent_id = p_agent_id;
  ELSE
    INSERT INTO public.sp_agent_target_overrides AS o (agent_id, monthly_target_amount, note, updated_by, updated_at)
    VALUES (p_agent_id, p_amount, v_note, v_id, now())
    ON CONFLICT (agent_id) DO UPDATE
      SET monthly_target_amount = EXCLUDED.monthly_target_amount,
          note = EXCLUDED.note,
          updated_by = EXCLUDED.updated_by,
          updated_at = EXCLUDED.updated_at;
  END IF;

  IF v_old IS DISTINCT FROM p_amount OR p_amount IS NOT NULL THEN
    INSERT INTO public.sp_agent_target_changes (scope, agent_id, old_amount, new_amount, note, changed_by)
    VALUES ('AGENT', p_agent_id, v_old, p_amount, v_note, v_id);
  END IF;

  RETURN jsonb_build_object('agent_id', p_agent_id, 'monthly_target_amount', p_amount);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_set_agent_monthly_target(uuid, bigint, text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_set_agent_monthly_target(uuid, bigint, text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_set_agent_monthly_target(uuid, bigint, text) TO authenticated;

-- ── Admin: cari mitra untuk diberi target khusus ─────────────────────────
-- Mencocokkan nama, kode mitra atau email, tetapi email TIDAK dikembalikan.
-- Wildcard LIKE dari input di-escape. Maks. 20 hasil.
CREATE OR REPLACE FUNCTION public.admin_search_agents_for_target(p_query text)
RETURNS TABLE (agent_id uuid, name text, agent_code text, tier text)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $function$
DECLARE
  v_role text;
  v_q    text := btrim(COALESCE(p_query, ''));
  v_pat  text;
BEGIN
  SELECT c.role INTO v_role FROM public.sp_target_caller() c;
  IF v_role IS NULL OR v_role NOT IN ('MASTER_ADMIN', 'ADMIN', 'FINANCE_MANAGER') THEN
    RAISE EXCEPTION 'Tidak diizinkan' USING ERRCODE = '42501';
  END IF;
  IF char_length(v_q) < 2 THEN
    RETURN;
  END IF;
  v_q := left(v_q, 80);
  v_pat := '%' || replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_') || '%';

  RETURN QUERY
    SELECT u.id, u.name, u.agent_code, u.tier
      FROM public.sp_users u
     WHERE u.role = 'AGENT'
       AND u.deletion_requested_at IS NULL
       AND (u.name ILIKE v_pat ESCAPE '\'
            OR u.agent_code ILIKE v_pat ESCAPE '\'
            OR u.email ILIKE v_pat ESCAPE '\')
     ORDER BY u.name
     LIMIT 20;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_search_agents_for_target(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.admin_search_agents_for_target(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.admin_search_agents_for_target(text) TO authenticated;
