-- Jadwal server memanggil fungsinya lewat satu pintu (v2.108.0). Rahasianya
-- dibuat di database, disimpan di Vault, dan tidak pernah ditampilkan. Fungsi
-- yang dipanggil bertanya ke sp_cron_secret_ok (_shared/cronAuth.ts).
-- Dipasang setelah ketiga fungsi jadwal memakai cronAuth.
CREATE OR REPLACE FUNCTION public.sp_cron_secret_ok(p_secret text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
  -- NULL: rahasianya belum ada di Vault.
  SELECT (SELECT sha256(convert_to(decrypted_secret, 'UTF8')) = sha256(convert_to(coalesce(p_secret, ''), 'UTF8')) FROM vault.decrypted_secrets WHERE name = 'SUREPATH_CRON_SECRET')
$$;
CREATE OR REPLACE FUNCTION public.sp_cron_call(p_function text, p_body jsonb DEFAULT '{}'::jsonb) RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE s text;
BEGIN
  IF p_function NOT IN ('daily-report', 'insurer-reminder-cron', 'renewal-reminder-cron', 'resend-webhook') THEN RAISE EXCEPTION 'fungsi tidak dikenal' USING ERRCODE = '22023'; END IF;
  SELECT decrypted_secret INTO s FROM vault.decrypted_secrets WHERE name = 'SUREPATH_CRON_SECRET';
  IF s IS NULL THEN RAISE EXCEPTION 'rahasia jadwal belum ada di Vault'; END IF;
  RETURN net.http_post(url := 'https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/' || p_function, body := p_body, headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', s, 'Authorization', 'Bearer ' || s), timeout_milliseconds := 30000);
END $$;
REVOKE ALL ON FUNCTION public.sp_cron_secret_ok(text), public.sp_cron_call(text, jsonb) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.sp_cron_secret_ok(text) TO service_role;

DO $$
BEGIN
  -- Salinan jadwal sebelumnya, untuk mengembalikan bila perlu.
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'SUREPATH_CRON_PREVIOUS') THEN
    PERFORM vault.create_secret((SELECT coalesce(jsonb_agg(jsonb_build_object('name', jobname, 'schedule', schedule, 'command', command)), '[]')::text FROM cron.job WHERE jobname IN ('daily-report', 'insurer-reminder-cron', 'renewal-reminder-cron')), 'SUREPATH_CRON_PREVIOUS', 'Jadwal sebelum pindah ke Vault');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM vault.secrets WHERE name = 'SUREPATH_CRON_SECRET') THEN
    PERFORM vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'SUREPATH_CRON_SECRET', 'Rahasia jadwal server SurePath');
  END IF;
END $$;
SELECT cron.schedule('daily-report', '0 0 * * *', $c$SELECT public.sp_cron_call('daily-report')$c$);
SELECT cron.schedule('insurer-reminder-cron', '0 */4 * * *', $c$SELECT public.sp_cron_call('insurer-reminder-cron')$c$);
SELECT cron.schedule('renewal-reminder-cron', '0 1 * * *', $c$SELECT public.sp_cron_call('renewal-reminder-cron')$c$);
