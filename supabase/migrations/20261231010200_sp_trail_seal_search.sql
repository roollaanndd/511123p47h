-- ═══════════════════════════════════════════════════════════════════════════
-- Segel, pemeriksaan, batas simpan, dan pencarian jejak (v2.107.0).
--
-- Segel dihitung di luar pekerjaan pengguna (tiap 10 menit), jadi tidak menahan
-- transaksi. Setiap segel memuat sidik isi catatannya dan sidik segel sebelumnya:
-- satu baris yang berubah atau hilang membuat semua segel sesudahnya tidak cocok.
-- Sidik terakhir ikut di laporan harian lewat email, sebagai saksi di luar
-- database. Lama simpan per kelas dihapus per segel utuh dan dicatat sendiri.
-- ═══════════════════════════════════════════════════════════════════════════

/* Sidik isi satu rentang. jsonb_build_array membuat urutan dan kosongnya jelas. */
CREATE OR REPLACE FUNCTION public.sp_trail_digest(p_keep text, p_from bigint, p_to bigint, OUT hash text, OUT rows integer, OUT last_at timestamptz)
LANGUAGE sql STABLE SET search_path TO 'public', 'pg_temp' AS $$
  SELECT encode(sha256(convert_to(coalesce(string_agg(d, '' ORDER BY id), ''), 'UTF8')), 'hex'), count(*)::int, max(recorded_at)
  FROM (SELECT id, recorded_at, encode(sha256(convert_to(jsonb_build_array(id, extract(epoch FROM at), extract(epoch FROM recorded_at), kind, event, event_key, actor_id, actor_role, actor_label,
      order_id, order_number, batch_id, agent_id, insurer_id, email, before, after, detail, source, request_id, scope, keep)::text, 'UTF8')), 'hex') d
    FROM public.sp_trail WHERE keep = p_keep AND id BETWEEN p_from AND p_to) z
$$;

CREATE OR REPLACE FUNCTION public.sp_trail_seal() RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' SET lock_timeout TO '2s' AS $$
DECLARE k text; awal bigint; akhir bigint; lama text; g record; jml integer := 0;
BEGIN
  -- Menunggu tulisan yang sedang berjalan selesai, supaya nomor di bawah batas sudah lengkap.
  BEGIN LOCK TABLE public.sp_trail IN SHARE MODE; EXCEPTION WHEN lock_not_available THEN RETURN 0; END;
  FOREACH k IN ARRAY ARRAY['panjang', 'sedang', 'pendek'] LOOP
    SELECT to_id, hash INTO awal, lama FROM public.sp_trail_seals WHERE keep = k ORDER BY to_id DESC LIMIT 1;
    awal := coalesce(awal, 0) + 1; lama := coalesce(lama, 'awal:' || k);
    SELECT max(id) INTO akhir FROM public.sp_trail WHERE keep = k AND id >= awal;
    CONTINUE WHEN akhir IS NULL;
    SELECT * INTO g FROM public.sp_trail_digest(k, awal, akhir);
    INSERT INTO public.sp_trail_seals (keep, from_id, to_id, rows, last_at, prev_hash, hash)
    VALUES (k, awal, akhir, g.rows, g.last_at, lama, encode(sha256(convert_to(lama || '|' || k || '|' || awal || '|' || akhir || '|' || g.rows || '|' || g.hash, 'UTF8')), 'hex'));
    jml := jml + 1;
  END LOOP;
  RETURN jml;
END $$;

/* Menghitung ulang semua segel. Yang isinya sudah dihapus karena batas simpan
   dilewati bila penghapusannya tercatat. */
CREATE OR REPLACE FUNCTION public.sp_trail_verify() RETURNS TABLE (keep text, seals integer, rows bigint, broken_seal bigint, reason text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
#variable_conflict use_column
DECLARE k text; s record; lama text; batas bigint; g record; salah bigint; sebab text; n integer; r bigint;
BEGIN
  FOREACH k IN ARRAY ARRAY['panjang', 'sedang', 'pendek'] LOOP
    lama := 'awal:' || k; batas := 1; salah := NULL; sebab := NULL; n := 0; r := 0;
    FOR s IN SELECT * FROM public.sp_trail_seals t WHERE t.keep = k ORDER BY t.to_id LOOP
      n := n + 1; r := r + s.rows;
      SELECT * INTO g FROM public.sp_trail_digest(k, s.from_id, s.to_id);
      IF s.prev_hash <> lama OR s.from_id <> batas THEN salah := s.id; sebab := 'segel terputus'; EXIT; END IF;
      IF g.rows = 0 AND s.rows > 0 AND EXISTS (SELECT 1 FROM public.sp_trail t WHERE t.event = 'trail_pruned' AND (t.after->>'seal')::bigint = s.id) THEN
        NULL; -- dihapus sesuai batas simpan
      ELSIF g.rows <> s.rows THEN salah := s.id; sebab := 'jumlah baris berbeda'; EXIT;
      ELSIF s.hash <> encode(sha256(convert_to(lama || '|' || k || '|' || s.from_id || '|' || s.to_id || '|' || s.rows || '|' || g.hash, 'UTF8')), 'hex') THEN salah := s.id; sebab := 'isi berbeda'; EXIT;
      END IF;
      lama := s.hash; batas := s.to_id + 1;
    END LOOP;
    keep := k; seals := n; rows := r; broken_seal := salah; reason := sebab; RETURN NEXT;
  END LOOP;
END $$;

/* Batas simpan: 10 tahun (uang, pengajuan), 5 tahun (email, akses, pengaturan, ekspor), 2 tahun (data dibuka). */
CREATE OR REPLACE FUNCTION public.sp_trail_prune(p_now timestamptz DEFAULT now()) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE s record; jml integer := 0;
BEGIN
  FOR s IN SELECT t.* FROM public.sp_trail_seals t
    WHERE t.last_at < p_now - CASE t.keep WHEN 'panjang' THEN interval '10 years' WHEN 'sedang' THEN interval '5 years' ELSE interval '2 years' END
      AND EXISTS (SELECT 1 FROM public.sp_trail x WHERE x.keep = t.keep AND x.id BETWEEN t.from_id AND t.to_id)
    ORDER BY t.id LIMIT 500 LOOP
    -- Dicatat dulu, baru dihapus. Catatan penghapusan disimpan paling lama.
    PERFORM public.sp_trail_put(jsonb_build_object('kind', 'SISTEM', 'event', 'trail_pruned', 'keep', 'panjang', 'source', 'cron', 'after', jsonb_build_object('seal', s.id, 'rows', s.rows, 'to', s.last_at)));
    PERFORM set_config('sp.trail_prune', 'on', true);
    DELETE FROM public.sp_trail x WHERE x.keep = s.keep AND x.id BETWEEN s.from_id AND s.to_id AND x.event <> 'trail_pruned';
    PERFORM set_config('sp.trail_prune', 'off', true);
    jml := jml + 1;
  END LOOP;
  RETURN jml;
END $$;

/* Pemeriksaan harian: segel, cocokkan, lalu batas simpan. Hasilnya dicatat. */
CREATE OR REPLACE FUNCTION public.sp_trail_check() RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE salah jsonb; baris bigint;
BEGIN
  PERFORM public.sp_trail_seal();
  SELECT jsonb_agg(jsonb_build_object('keep', keep, 'seal', broken_seal, 'sebab', reason)) FILTER (WHERE broken_seal IS NOT NULL), coalesce(sum(rows), 0) INTO salah, baris FROM public.sp_trail_verify();
  PERFORM public.sp_trail_put(jsonb_build_object('kind', 'SISTEM', 'source', 'cron', 'event', CASE WHEN salah IS NULL THEN 'trail_checked' ELSE 'trail_check_failed' END,
    'after', CASE WHEN salah IS NULL THEN jsonb_build_object('rows', baris) ELSE jsonb_build_object('broken', salah) END));
  IF salah IS NULL THEN PERFORM public.sp_trail_prune(); END IF;
  RETURN salah IS NULL;
END $$;

/* Keadaan segel untuk layar Admin dan laporan harian. */
CREATE OR REPLACE FUNCTION public.sp_trail_state() RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  SELECT jsonb_build_object(
    'intact', coalesce((SELECT event = 'trail_checked' FROM public.sp_trail WHERE event IN ('trail_checked', 'trail_check_failed') ORDER BY id DESC LIMIT 1), true)
      AND NOT EXISTS (SELECT 1 FROM public.sp_trail WHERE event = 'trail_gap' AND at > now() - interval '7 days'),
    'checked_at', (SELECT at FROM public.sp_trail WHERE event IN ('trail_checked', 'trail_check_failed') ORDER BY id DESC LIMIT 1),
    'sealed_at', (SELECT max(sealed_at) FROM public.sp_trail_seals),
    'sealed_to', coalesce((SELECT max(to_id) FROM public.sp_trail_seals), 0),
    'hash', (SELECT encode(sha256(convert_to(string_agg(hash, '|' ORDER BY keep), 'UTF8')), 'hex') FROM (SELECT DISTINCT ON (keep) keep, hash FROM public.sp_trail_seals ORDER BY keep, to_id DESC) z))
$$;

/* Pencarian untuk layar Admin. Pemanggilnya hanya data-gateway, yang sudah
   memeriksa peran. Angka pendapatan SurePath tidak pernah ikut keluar. */
CREATE OR REPLACE FUNCTION public.sp_trail_search(p jsonb) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  q text := left(btrim(coalesce(p->>'q', '')), 120);
  ft text := p->>'focus_type'; fi text := left(p->>'focus_id', 254); fid uuid := public.sp_trail_uuid(p->>'focus_id');
  jenis text := nullif(p->>'kind', ''); sebelum bigint := (nullif(p->>'before', ''))::bigint;
  lim integer := least(greatest(coalesce((nullif(p->>'limit', ''))::integer, 60), 1), 200);
  pola text; pilihan jsonb := '[]'; fokus jsonb; hasil jsonb; ringkas jsonb; num text;
BEGIN
  IF ft IS NULL AND length(q) >= 3 THEN
    pola := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
    SELECT coalesce(jsonb_agg(j ORDER BY urut, j->>'title'), '[]') INTO pilihan FROM (
      (SELECT CASE WHEN upper(o.order_number) = upper(q) OR upper(o.policy_number) = upper(q) THEN 0 ELSE 1 END urut,
          jsonb_build_object('type', 'order', 'id', o.id, 'title', coalesce(o.order_number, 'Order tanpa nomor'), 'note', concat_ws(', ', o.client_name, o.insurer_name)) j
        FROM public.sp_policy_orders o WHERE o.order_number ILIKE pola OR o.policy_number ILIKE pola OR o.client_name ILIKE pola ORDER BY o.created_at DESC LIMIT 6)
      UNION ALL
      (SELECT CASE WHEN upper(b.batch_number) = upper(q) THEN 0 ELSE 2 END, jsonb_build_object('type', 'b2b', 'id', b.id, 'title', b.batch_number, 'note', b.company_name)
        FROM public.sp_b2b_batches b WHERE b.batch_number ILIKE pola OR b.company_name ILIKE pola ORDER BY b.created_at DESC LIMIT 4)
      UNION ALL
      (SELECT CASE WHEN upper(u.agent_code) = upper(q) THEN 0 ELSE 3 END, jsonb_build_object('type', CASE WHEN u.role = 'AGENT' THEN 'mitra' ELSE 'pengguna' END, 'id', u.id, 'title', coalesce(nullif(u.name, ''), u.email), 'note', concat_ws(', ', u.agent_code, CASE WHEN u.role = 'AGENT' THEN NULL ELSE u.role END))
        FROM public.sp_users u WHERE u.name ILIKE pola OR u.agent_code ILIKE pola ORDER BY u.created_at DESC LIMIT 6)
      UNION ALL
      (SELECT 4, jsonb_build_object('type', 'asuransi', 'id', i.id, 'title', i.name, 'note', NULL) FROM public.sp_insurers i WHERE i.name ILIKE pola OR i.code ILIKE pola LIMIT 4)
      UNION ALL
      (SELECT CASE WHEN e.email = lower(q) THEN 0 ELSE 5 END, jsonb_build_object('type', 'email', 'id', e.email, 'title', e.email, 'note', e.n || ' kejadian')
        FROM (SELECT t.email, count(*) n FROM public.sp_trail t WHERE t.email ILIKE pola GROUP BY 1 ORDER BY max(t.id) DESC LIMIT 5) e)
    ) z;
    -- Satu hasil, atau nomornya persis sama: langsung dibuka.
    IF jsonb_array_length(pilihan) = 1 OR upper(pilihan->0->>'title') = upper(q) THEN
      ft := pilihan->0->>'type'; fi := pilihan->0->>'id'; fid := public.sp_trail_uuid(fi); pilihan := '[]';
    ELSE
      RETURN jsonb_build_object('rows', '[]'::jsonb, 'more', false, 'focus', NULL, 'choices', pilihan, 'summary', NULL);
    END IF;
  END IF;

  IF ft IS NOT NULL THEN
    IF ft NOT IN ('order', 'b2b', 'mitra', 'asuransi', 'email', 'pengguna') OR (ft <> 'email' AND fid IS NULL) THEN RAISE EXCEPTION 'pilihan tidak dikenal' USING ERRCODE = '22023'; END IF;
    IF ft = 'order' THEN SELECT order_number INTO num FROM public.sp_policy_orders WHERE id = fid; ELSIF ft = 'b2b' THEN SELECT batch_number INTO num FROM public.sp_b2b_batches WHERE id = fid; END IF;
    fokus := jsonb_build_object('type', ft, 'id', fi) || coalesce(CASE ft
      WHEN 'order' THEN (SELECT jsonb_build_object('title', coalesce(o.order_number, 'Order tanpa nomor'), 'note', concat_ws(', ', o.client_name, o.insurer_name, 'mitra ' || u.name)) FROM public.sp_policy_orders o LEFT JOIN public.sp_users u ON u.id = o.agent_id WHERE o.id = fid)
      WHEN 'b2b' THEN coalesce((SELECT jsonb_build_object('title', batch_number, 'note', concat_ws(', ', company_name, insurer_name)) FROM public.sp_b2b_batches WHERE id = fid), (SELECT jsonb_build_object('title', 'Pengajuan ' || company_name, 'note', product_type) FROM public.sp_b2b_submissions WHERE id = fid))
      WHEN 'asuransi' THEN (SELECT jsonb_build_object('title', name, 'note', NULL) FROM public.sp_insurers WHERE id = fid)
      WHEN 'email' THEN jsonb_build_object('title', fi, 'note', NULL)
      ELSE (SELECT jsonb_build_object('title', coalesce(nullif(name, ''), email), 'note', concat_ws(', ', agent_code, email)) FROM public.sp_users WHERE id = fid) END,
      jsonb_build_object('title', 'Sudah dihapus', 'note', NULL));
  END IF;

  SELECT coalesce(jsonb_agg(r ORDER BY id DESC), '[]') INTO hasil FROM (
    SELECT t.id, jsonb_build_object('id', t.id, 'at', t.at, 'kind', t.kind, 'event', t.event,
      'actor', jsonb_build_object('id', t.actor_id, 'role', t.actor_role, 'name', coalesce(nullif(u.name, ''), t.actor_label)),
      'order_id', t.order_id, 'order_number', t.order_number, 'batch_id', t.batch_id, 'agent_id', t.agent_id, 'insurer_id', t.insurer_id, 'email', t.email,
      'before', CASE WHEN t.scope = 'pendapatan' THEN t.before - (SELECT array_agg(k) FROM jsonb_object_keys(coalesce(t.before, '{}')) k WHERE k NOT IN ('object', 'object_name')) ELSE t.before END,
      'after', CASE WHEN t.scope = 'pendapatan' THEN t.after - (SELECT array_agg(k) FROM jsonb_object_keys(coalesce(t.after, '{}')) k WHERE k NOT IN ('object', 'object_name')) ELSE t.after END,
      'detail', t.detail, 'source', t.source, 'sealed', t.id <= coalesce((SELECT max(s.to_id) FROM public.sp_trail_seals s WHERE s.keep = t.keep), 0)) r
    FROM public.sp_trail t LEFT JOIN public.sp_users u ON u.id = t.actor_id
    WHERE (sebelum IS NULL OR t.id < sebelum) AND (jenis IS NULL OR t.kind = jenis)
      AND (ft IS NOT NULL OR jenis = 'SISTEM' OR t.event <> 'trail_checked')
      AND CASE coalesce(ft, '-')
        WHEN '-' THEN true
        WHEN 'order' THEN t.order_id = fid OR (num IS NOT NULL AND t.order_number = num)
        WHEN 'b2b' THEN t.batch_id = fid OR (num IS NOT NULL AND t.order_number = num)
        WHEN 'mitra' THEN t.agent_id = fid OR t.actor_id = fid
        WHEN 'pengguna' THEN t.actor_id = fid OR (t.agent_id = fid AND t.kind = 'AKSES')
        WHEN 'asuransi' THEN t.insurer_id = fid
        ELSE t.email = lower(fi) END
    ORDER BY t.id DESC LIMIT lim + 1) z;

  IF ft IS NULL AND sebelum IS NULL THEN
    ringkas := jsonb_build_object(
      'today', (SELECT count(*) FROM public.sp_trail WHERE at >= (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta')),
      'email_failed', (SELECT count(DISTINCT coalesce(after->>'resend_id', id::text)) FROM public.sp_trail WHERE kind = 'EMAIL' AND event IN ('email_bounced', 'email_failed', 'email_complained', 'email_suppressed') AND at > now() - interval '7 days'),
      'denied', (SELECT count(*) FROM public.sp_trail WHERE event IN ('login_failed', 'request_denied') AND at > now() - interval '7 days'),
      'seal', public.sp_trail_state() - 'hash');
  END IF;
  RETURN jsonb_build_object('rows', CASE WHEN jsonb_array_length(hasil) > lim THEN hasil - lim ELSE hasil END, 'more', jsonb_array_length(hasil) > lim, 'focus', fokus, 'choices', '[]'::jsonb, 'summary', ringkas);
END $$;

REVOKE ALL ON FUNCTION public.sp_trail_seal(), public.sp_trail_verify(), public.sp_trail_prune(timestamptz), public.sp_trail_check(), public.sp_trail_state(), public.sp_trail_search(jsonb), public.sp_trail_digest(text, bigint, bigint) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sp_trail_state(), public.sp_trail_search(jsonb), public.sp_trail_verify() TO service_role;

SELECT cron.schedule('sp-trail-seal', '*/10 * * * *', 'SELECT public.sp_trail_seal()');
SELECT cron.schedule('sp-trail-check', '35 19 * * *', 'SELECT public.sp_trail_check()');
