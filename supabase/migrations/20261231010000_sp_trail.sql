-- ═══════════════════════════════════════════════════════════════════════════
-- Jejak: satu catatan untuk email, pengajuan, uang, akses, pengaturan, dan data
-- yang dibuka atau diunduh (v2.107.0). Penjelasan: docs/JEJAK.md.
--
--   sp_trail        kejadian, hanya bisa ditambah
--   sp_trail_seals  segel berantai atas isi sp_trail
--
-- Perubahan data ditangkap pemicu database, jadi tercatat dari jalur mana pun.
-- Pelakunya datang dari header yang hanya dipercaya bila pemanggilnya server.
-- Kegagalan mencatat tidak pernah menggagalkan pekerjaan yang dicatat; kejadian
-- itu tetap meninggalkan baris `trail_gap`.
--
-- Tidak pernah masuk catatan: kata sandi, kode, PIN, token, tautan, isi dokumen,
-- dan nomor KTP, NPWP, HP, atau rekening. Kolom seperti itu hanya disebut namanya.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Tabel ───────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.sp_trail (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at           timestamptz NOT NULL DEFAULT clock_timestamp(),
  recorded_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  kind         text NOT NULL CHECK (kind IN ('EMAIL','PENGAJUAN','UANG','AKSES','PENGATURAN','EKSPOR','BACA','SISTEM')),
  event        text NOT NULL CHECK (event ~ '^[a-z][a-z0-9_]{2,59}$'),
  event_key    text,
  actor_id     uuid,
  actor_role   text,
  actor_label  text,
  order_id     uuid,
  order_number text,
  batch_id     uuid,
  agent_id     uuid,
  insurer_id   uuid,
  email        text,
  before       jsonb,
  after        jsonb,
  detail       text,
  source       text NOT NULL,
  request_id   text,
  -- umum: admin; uang: tidak untuk operator; pendapatan: angkanya hanya di Admin > Keuangan.
  scope        text NOT NULL DEFAULT 'umum' CHECK (scope IN ('umum','uang','pendapatan')),
  -- Lama simpan: panjang 10 tahun, sedang 5 tahun, pendek 2 tahun.
  keep         text NOT NULL DEFAULT 'sedang' CHECK (keep IN ('panjang','sedang','pendek'))
);
COMMENT ON TABLE public.sp_trail IS 'Jejak kejadian SurePath. Hanya bisa ditambah. Lihat docs/JEJAK.md.';

CREATE UNIQUE INDEX IF NOT EXISTS sp_trail_event_key ON public.sp_trail (event_key) WHERE event_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_order   ON public.sp_trail (order_id, id DESC) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_number  ON public.sp_trail (order_number, id DESC) WHERE order_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_batch   ON public.sp_trail (batch_id, id DESC) WHERE batch_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_agent   ON public.sp_trail (agent_id, id DESC) WHERE agent_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_actor   ON public.sp_trail (actor_id, id DESC) WHERE actor_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_insurer ON public.sp_trail (insurer_id, id DESC) WHERE insurer_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_email   ON public.sp_trail (email, id DESC) WHERE email IS NOT NULL;
CREATE INDEX IF NOT EXISTS sp_trail_kind    ON public.sp_trail (kind, id DESC);
CREATE INDEX IF NOT EXISTS sp_trail_keep    ON public.sp_trail (keep, id);
CREATE INDEX IF NOT EXISTS sp_trail_resend  ON public.sp_trail ((after->>'resend_id')) WHERE kind = 'EMAIL';

CREATE TABLE IF NOT EXISTS public.sp_trail_seals (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  keep       text NOT NULL,
  from_id    bigint NOT NULL,
  to_id      bigint NOT NULL,
  rows       integer NOT NULL,
  last_at    timestamptz NOT NULL,
  prev_hash  text NOT NULL,
  hash       text NOT NULL,
  sealed_at  timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (keep, to_id)
);
COMMENT ON TABLE public.sp_trail_seals IS 'Segel berantai atas sp_trail. Hanya bisa ditambah.';

ALTER TABLE public.sp_trail ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sp_trail_seals ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sp_trail, public.sp_trail_seals FROM PUBLIC, anon, authenticated, service_role;
-- Server membaca langsung, tapi menulis hanya lewat fungsi di bawah.
GRANT SELECT ON public.sp_trail, public.sp_trail_seals TO service_role;

-- ── 2. Hanya bisa ditambah ─────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_guard() RETURNS trigger
LANGUAGE plpgsql SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  -- Satu-satunya penghapusan yang sah: sp_trail_prune, atas sp_trail saja.
  IF TG_OP = 'DELETE' AND TG_TABLE_NAME = 'sp_trail' AND current_setting('sp.trail_prune', true) = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% hanya bisa ditambah, tidak bisa diubah atau dihapus', TG_TABLE_NAME USING ERRCODE = '42501';
END $$;

DROP TRIGGER IF EXISTS sp_trail_keep_rows ON public.sp_trail;
CREATE TRIGGER sp_trail_keep_rows BEFORE UPDATE OR DELETE ON public.sp_trail FOR EACH ROW EXECUTE FUNCTION public.sp_trail_guard();
DROP TRIGGER IF EXISTS sp_trail_keep_table ON public.sp_trail;
CREATE TRIGGER sp_trail_keep_table BEFORE TRUNCATE ON public.sp_trail FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_guard();
DROP TRIGGER IF EXISTS sp_trail_seals_keep_rows ON public.sp_trail_seals;
CREATE TRIGGER sp_trail_seals_keep_rows BEFORE UPDATE OR DELETE ON public.sp_trail_seals FOR EACH ROW EXECUTE FUNCTION public.sp_trail_guard();
DROP TRIGGER IF EXISTS sp_trail_seals_keep_table ON public.sp_trail_seals;
CREATE TRIGGER sp_trail_seals_keep_table BEFORE TRUNCATE ON public.sp_trail_seals FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_guard();

-- Log audit lama mengikuti aturan yang sama.
DROP TRIGGER IF EXISTS sp_audit_log_keep_rows ON public.sp_audit_log;
CREATE TRIGGER sp_audit_log_keep_rows BEFORE UPDATE OR DELETE ON public.sp_audit_log FOR EACH ROW EXECUTE FUNCTION public.sp_trail_guard();
DROP TRIGGER IF EXISTS sp_audit_log_keep_table ON public.sp_audit_log;
CREATE TRIGGER sp_audit_log_keep_table BEFORE TRUNCATE ON public.sp_audit_log FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_guard();
REVOKE UPDATE, DELETE, TRUNCATE ON public.sp_audit_log FROM anon, authenticated, service_role;

-- ── 3. Membersihkan teks ───────────────────────────────────────────────────
/* Kalimat bebas (alasan, catatan): tautan, email, kode panjang, dan deret angka
   yang bisa berupa KTP, NPWP, HP, atau rekening ditutup. Paling panjang 300. */
CREATE OR REPLACE FUNCTION public.sp_trail_clean(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'pg_catalog', 'pg_temp' AS $$
  SELECT nullif(left(btrim(
    regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(coalesce(t, ''),
      'https?://[^[:space:]]+', '[tautan]', 'gi'),
      '[^[:space:]@]{1,64}@[^[:space:]@]{1,190}\.[[:alpha:]]{2,24}', '[email]', 'g'),
      '(\m(kode|code|otp|pin|token|sandi|password)\M[^[:alnum:]]{0,3})(?=[[:alnum:]]*[0-9])[[:alnum:]]{4,}', '\1[kode]', 'gi'),
      '\+?[0-9]([ ./()_-]{0,2}[0-9]){9,}', '[nomor]', 'g'),
      '[[:alnum:]_-]{32,}', '[kode]', 'g')
  ), 300), '')
$$;
/* Judul email: selain di atas, angka 4 sampai 9 digit ditutup bila judulnya
   tentang kode masuk atau PIN. Nomor order (ORD-...) tidak tersentuh. */
CREATE OR REPLACE FUNCTION public.sp_trail_subject(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'pg_catalog', 'pg_temp' AS $$
  SELECT CASE WHEN t ~* '\m(kode|code|otp|pin|verifikasi|verification)\M'
    THEN public.sp_trail_clean(regexp_replace(t, '\m[0-9][0-9 -]{2,8}[0-9]\M', '[kode]', 'g'))
    ELSE public.sp_trail_clean(t) END
$$;

-- ── 4. Siapa pelakunya ─────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_uuid(t text) RETURNS uuid
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'pg_catalog', 'pg_temp' AS $$
  SELECT CASE WHEN t ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN t::uuid END
$$;

CREATE OR REPLACE FUNCTION public.sp_trail_who() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  r text := coalesce(nullif(current_setting('role', true), ''), 'none');
  h jsonb := '{}'; c jsonb := '{}';
  aid uuid; arole text; alabel text; src text; u record;
BEGIN
  IF r = 'service_role' THEN
    -- Header ini dipasang server sendiri. Browser yang mengirim header sama
    -- tidak pernah sampai ke sini, karena perannya bukan service_role.
    BEGIN h := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb; EXCEPTION WHEN OTHERS THEN h := '{}'; END;
    aid := public.sp_trail_uuid(h->>'x-sp-actor');
    arole := left(nullif(h->>'x-sp-role', ''), 40);
    alabel := left(nullif(h->>'x-sp-label', ''), 120);
    src := coalesce(left(nullif(h->>'x-sp-source', ''), 60), 'server');
  ELSIF r IN ('authenticated', 'anon') THEN
    BEGIN c := coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb; EXCEPTION WHEN OTHERS THEN c := '{}'; END;
    aid := public.sp_trail_uuid(c->>'sub');
    src := 'app:langsung';
  ELSIF session_user::text = 'supabase_auth_admin' THEN
    src := 'auth';
  ELSIF current_setting('application_name', true) LIKE 'pg_cron%' THEN
    src := 'cron'; arole := 'SYSTEM';
  ELSE
    src := 'db:' || session_user::text;
  END IF;
  IF aid IS NOT NULL THEN
    SELECT role, email, agent_code INTO u FROM public.sp_users WHERE id = aid;
    arole := coalesce(arole, u.role);
    -- Staf dikenali dari emailnya, mitra dari kodenya. Nasabah cukup nomor akunnya.
    alabel := coalesce(alabel, CASE WHEN u.role IN ('AGENT') THEN u.agent_code WHEN u.role IN ('CUSTOMER', 'B2B_CLIENT') THEN NULL ELSE u.email END);
  END IF;
  RETURN jsonb_build_object('id', aid, 'role', arole, 'label', alabel, 'source', src, 'request', left(h->>'x-sp-request', 40),
    'insurer', public.sp_trail_uuid(h->>'x-sp-insurer'));
END $$;

-- ── 5. Menulis satu kejadian ───────────────────────────────────────────────
/* e: kind, event, scope, keep, key, once, order_id, order_number, batch_id, agent_id,
   insurer_id, email, before, after, detail, at, source. Nilai kosong boleh tidak ada.
   `once`: kejadian dengan kunci yang sama cukup sekali (webhook yang diulang). */
CREATE OR REPLACE FUNCTION public.sp_trail_put(e jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  w jsonb := public.sp_trail_who();
  o uuid := public.sp_trail_uuid(e->>'order_id');
  num text := nullif(e->>'order_number', '');
  ag uuid := public.sp_trail_uuid(e->>'agent_id');
  ins uuid := public.sp_trail_uuid(e->>'insurer_id');
  k text := e->>'kind';
  kunci text := left(nullif(e->>'key', ''), 200);
  b jsonb := nullif(nullif(e->'before', 'null'::jsonb), '{}'::jsonb);
  a jsonb := nullif(nullif(e->'after', 'null'::jsonb), '{}'::jsonb);
  n integer;
BEGIN
  -- Nomor, mitra, dan asuransinya dilengkapi dari order, supaya semua kejadian satu order terikat.
  IF o IS NULL AND num IS NOT NULL THEN SELECT id INTO o FROM public.sp_policy_orders WHERE order_number = num LIMIT 1; END IF;
  IF o IS NOT NULL AND (num IS NULL OR ag IS NULL OR ins IS NULL) THEN
    SELECT coalesce(num, p.order_number), coalesce(ag, p.agent_id), coalesce(ins, p.insurer_id) INTO num, ag, ins
      FROM (SELECT 1) x LEFT JOIN public.sp_policy_orders p ON p.id = o;
  END IF;
  FOR n IN 1..2 LOOP
    INSERT INTO public.sp_trail (at, kind, event, event_key, actor_id, actor_role, actor_label, order_id, order_number, batch_id, agent_id, insurer_id, email, before, after, detail, source, request_id, scope, keep)
    VALUES (
      coalesce((e->>'at')::timestamptz, clock_timestamp()), k, e->>'event', kunci,
      coalesce(public.sp_trail_uuid(e->>'actor_id'), (w->>'id')::uuid), coalesce(e->>'actor_role', w->>'role'), coalesce(e->>'actor_label', w->>'label'),
      o, left(num, 60), public.sp_trail_uuid(e->>'batch_id'), ag, coalesce(ins, (w->>'insurer')::uuid), left(lower(nullif(e->>'email', '')), 254),
      b, a, public.sp_trail_clean(e->>'detail'), coalesce(e->>'source', w->>'source'), w->>'request',
      coalesce(e->>'scope', CASE k WHEN 'UANG' THEN 'uang' ELSE 'umum' END),
      coalesce(e->>'keep', CASE WHEN k IN ('UANG', 'PENGAJUAN') THEN 'panjang' WHEN k = 'BACA' THEN 'pendek' ELSE 'sedang' END)
    ) ON CONFLICT (event_key) WHERE event_key IS NOT NULL DO NOTHING;
    -- Kejadian yang sama bisa sah terjadi dua kali (polis diterbitkan ulang): kunci kedua dilepas.
    EXIT WHEN FOUND OR kunci IS NULL OR coalesce((e->>'once')::boolean, false);
    kunci := NULL;
  END LOOP;
EXCEPTION WHEN OTHERS THEN
  BEGIN
    INSERT INTO public.sp_trail (kind, event, source, order_id, detail, after)
    VALUES ('SISTEM', 'trail_gap', 'sistem', o, 'Satu kejadian tidak tercatat lengkap.', jsonb_build_object('event', left(e->>'event', 60), 'sebab', SQLSTATE));
  EXCEPTION WHEN OTHERS THEN RAISE WARNING 'sp_trail: % %', SQLSTATE, left(e->>'event', 60);
  END;
END $$;

/* Pintu server: hanya jenis yang tidak punya pemicu database. */
CREATE OR REPLACE FUNCTION public.sp_trail_note(e jsonb) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF e->>'kind' NOT IN ('EMAIL', 'AKSES', 'EKSPOR', 'BACA', 'SISTEM') OR (e->>'event') ~ '^trail_' THEN
    RAISE EXCEPTION 'jenis kejadian ini hanya dicatat database' USING ERRCODE = '42501';
  END IF;
  PERFORM public.sp_trail_put(e - 'at' - 'source' - 'actor_id' - 'actor_role' - 'actor_label' - 'scope' - 'keep');
END $$;

/* Kolom yang berubah saja, sebelum dan sesudah. */
CREATE OR REPLACE FUNCTION public.sp_trail_diff(o jsonb, n jsonb, cols text[], OUT b jsonb, OUT a jsonb)
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'pg_catalog', 'pg_temp' AS $$
  SELECT coalesce(jsonb_object_agg(c, o->c), '{}'), coalesce(jsonb_object_agg(c, n->c), '{}')
    FROM unnest(cols) c WHERE (o->c) IS DISTINCT FROM (n->c)
$$;
/* Nama kolom yang berubah, untuk data pribadi yang nilainya tidak dicatat. */
CREATE OR REPLACE FUNCTION public.sp_trail_changed(o jsonb, n jsonb, cols text[]) RETURNS jsonb
LANGUAGE sql IMMUTABLE PARALLEL SAFE SET search_path TO 'pg_catalog', 'pg_temp' AS $$
  SELECT jsonb_agg(c ORDER BY c) FROM unnest(cols) c WHERE (o->c) IS DISTINCT FROM (n->c)
$$;

REVOKE ALL ON FUNCTION public.sp_trail_who(), public.sp_trail_put(jsonb), public.sp_trail_note(jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sp_trail_note(jsonb) TO service_role;
REVOKE ALL ON FUNCTION public.sp_trail_guard(), public.sp_trail_clean(text), public.sp_trail_subject(text), public.sp_trail_uuid(text), public.sp_trail_diff(jsonb, jsonb, text[]), public.sp_trail_changed(jsonb, jsonb, text[])
  FROM PUBLIC, anon, authenticated, service_role;
