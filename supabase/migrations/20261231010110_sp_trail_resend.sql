-- ═══════════════════════════════════════════════════════════════════════════
-- Kabar pengiriman dari Resend (v2.107.0): dikirim, sampai, tertunda, ditolak,
-- ditandai spam, gagal. Berlaku untuk semua email di akun Resend, dari mana pun
-- dikirim. Fungsi resend-webhook hanya meneruskan; tanda tangannya diperiksa di
-- sini, jadi rahasianya tidak pernah keluar dari Vault.
-- ═══════════════════════════════════════════════════════════════════════════
CREATE OR REPLACE FUNCTION public.sp_trail_resend(p_id text, p_at text, p_signature text, p_body text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  rahasia text; harap text; b jsonb; d jsonb; tag jsonb; nama text; ke text; m record; nomor text; desain text; sebab text;
BEGIN
  SELECT decrypted_secret INTO rahasia FROM vault.decrypted_secrets WHERE name = 'RESEND_WEBHOOK_SECRET';
  IF rahasia IS NULL THEN RETURN 'belum_siap'; END IF;
  IF coalesce(p_id, '') = '' OR length(p_id) > 120 OR p_at !~ '^[0-9]{9,12}$' OR abs(extract(epoch FROM now()) - p_at::bigint) > 300 THEN RETURN 'ditolak'; END IF;
  harap := 'v1,' || encode(extensions.hmac(convert_to(p_id || '.' || p_at || '.' || p_body, 'UTF8'), decode(regexp_replace(rahasia, '^whsec_', ''), 'base64'), 'sha256'), 'base64');
  IF NOT EXISTS (SELECT 1 FROM unnest(string_to_array(coalesce(p_signature, ''), ' ')) x WHERE sha256(convert_to(x, 'UTF8')) = sha256(convert_to(harap, 'UTF8'))) THEN RETURN 'ditolak'; END IF;

  b := p_body::jsonb; d := coalesce(b->'data', '{}');
  nama := CASE b->>'type'
    WHEN 'email.sent' THEN 'email_sent' WHEN 'email.delivered' THEN 'email_delivered' WHEN 'email.delivery_delayed' THEN 'email_delayed' WHEN 'email.bounced' THEN 'email_bounced'
    WHEN 'email.complained' THEN 'email_complained' WHEN 'email.failed' THEN 'email_failed' WHEN 'email.suppressed' THEN 'email_suppressed' WHEN 'email.scheduled' THEN 'email_scheduled' END;
  IF nama IS NULL THEN RETURN 'dilewati'; END IF;
  -- Tag datang sebagai objek atau daftar {name, value}.
  tag := CASE jsonb_typeof(d->'tags') WHEN 'object' THEN d->'tags' WHEN 'array' THEN (SELECT jsonb_object_agg(x->>'name', x->>'value') FROM jsonb_array_elements(d->'tags') x WHERE x ? 'name') END;
  SELECT t.order_number, t.after->>'design' design INTO m FROM public.sp_trail t WHERE t.kind = 'EMAIL' AND t.after->>'resend_id' = d->>'email_id' ORDER BY (t.order_number IS NULL), t.id LIMIT 1;
  nomor := coalesce(nullif(tag->>'order', ''), m.order_number);
  desain := coalesce(nullif(tag->>'design', ''), m.design);
  sebab := coalesce(d->'bounce'->>'message', d->'failed'->>'reason', d->'suppressed'->>'message');
  FOR ke IN SELECT jsonb_array_elements_text(CASE jsonb_typeof(d->'to') WHEN 'array' THEN d->'to' WHEN 'string' THEN jsonb_build_array(d->'to') ELSE '[]'::jsonb END) LIMIT 50 LOOP
    ke := lower(coalesce(substring(ke FROM '<([^<>]+)>'), ke));
    PERFORM public.sp_trail_put(jsonb_build_object('kind', 'EMAIL', 'event', nama, 'key', 'resend:' || p_id || ':' || ke, 'once', true, 'source', 'resend', 'email', ke, 'order_number', nomor, 'detail', sebab,
      'at', least(coalesce((b->>'created_at')::timestamptz, now()), now()),
      'after', jsonb_strip_nulls(jsonb_build_object('resend_id', d->>'email_id', 'design', desain, 'subject', public.sp_trail_subject(d->>'subject')))));
  END LOOP;
  RETURN 'ok';
END $$;

/* Dipakai sekali, saat fungsi resend-webhook mendaftarkan dirinya ke Resend. */
CREATE OR REPLACE FUNCTION public.sp_trail_resend_ready(p_secret text DEFAULT NULL) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'RESEND_WEBHOOK_SECRET') THEN RETURN true; END IF;
  IF p_secret IS NULL OR p_secret !~ '^whsec_[A-Za-z0-9+/=]{16,}$' THEN RETURN false; END IF;
  PERFORM vault.create_secret(p_secret, 'RESEND_WEBHOOK_SECRET', 'Tanda tangan webhook Resend');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.sp_trail_resend(text, text, text, text), public.sp_trail_resend_ready(text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sp_trail_resend(text, text, text, text), public.sp_trail_resend_ready(text) TO service_role;
