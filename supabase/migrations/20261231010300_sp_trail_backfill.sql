-- Menyalin kejadian yang sudah lewat ke sp_trail, sekali saja (v2.108.0).
-- Asalnya tabel yang ada, jadi pelakunya sering tidak diketahui dan sumbernya
-- ditulis "salinan". Judul email mengikuti aturan simpan yang sama.
CREATE OR REPLACE FUNCTION public.sp_trail_backfill() RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE n bigint; r record;
BEGIN
  IF EXISTS (SELECT 1 FROM public.sp_trail WHERE source = 'salinan') THEN RETURN 0; END IF;
  UPDATE public.sp_email_log SET subject = subject WHERE subject IS DISTINCT FROM public.sp_trail_subject(subject) AND subject ~* '\m(kode|code|otp|pin|verifikasi|verification)\M';
  FOR r IN
    SELECT * FROM (
      SELECT created_at at, jsonb_build_object('kind', 'AKSES', 'event', 'account_created', 'key', 'account_created:' || id, 'agent_id', id, 'after', jsonb_build_object('role', role)) e FROM public.sp_users WHERE created_at IS NOT NULL
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_created', 'key', 'order_created:' || id, 'order_id', id, 'order_number', order_number, 'agent_id', agent_id, 'insurer_id', insurer_id, 'actor_id', agent_id, 'after', jsonb_build_object('product', product_code, 'insurer', insurer_name)) FROM public.sp_policy_orders
      UNION ALL SELECT coalesce(reviewed_at, updated_at), jsonb_build_object('kind', 'PENGAJUAN', 'event', CASE WHEN status = 'ISSUED' THEN 'policy_issued' ELSE 'order_status' END, 'key', CASE WHEN status = 'ISSUED' THEN 'policy_issued:' || id END, 'order_id', id, 'order_number', order_number, 'agent_id', agent_id, 'insurer_id', insurer_id, 'detail', coalesce(cancel_reason, insurer_decision_notes, reviewer_notes), 'after', jsonb_build_object('status', status)) FROM public.sp_policy_orders WHERE status NOT IN ('SUBMITTED', 'DRAFT')
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'PENGAJUAN', 'event', 'b2b_created', 'batch_id', id, 'order_number', batch_number, 'agent_id', client_id, 'insurer_id', insurer_id, 'actor_id', client_id, 'after', jsonb_build_object('status', status, 'units', item_count)) FROM public.sp_b2b_batches
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'PENGAJUAN', 'event', 'submission_created', 'batch_id', id, 'agent_id', client_id, 'actor_id', client_id, 'after', jsonb_build_object('status', status, 'product', product_type)) FROM public.sp_b2b_submissions
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'UANG', 'event', 'commission_created', 'key', 'commission_created:' || id, 'agent_id', agent_id, 'order_id', order_id, 'order_number', order_number, 'after', jsonb_build_object('amount', commission_amount, 'rate', commission_rate, 'status', status)) FROM public.sp_commissions
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'EMAIL', 'event', CASE status WHEN 'SENT' THEN 'email_requested' WHEN 'FAILED' THEN 'email_failed' ELSE 'email_skipped' END, 'email', to_email, 'detail', error, 'after', jsonb_strip_nulls(jsonb_build_object('template', template_key, 'resend_id', resend_id, 'subject', public.sp_trail_subject(subject)))) FROM public.sp_email_log
      UNION ALL SELECT created_at, jsonb_build_object('kind', 'AKSES', 'event', 'role_changed', 'agent_id', row_id, 'actor_id', actor_id, 'before', jsonb_build_object('role', old_data->>'role'), 'after', jsonb_build_object('role', new_data->>'role')) FROM public.sp_audit_log WHERE action = 'ROLE_CHANGE'
    ) z ORDER BY at
  LOOP
    PERFORM public.sp_trail_put(r.e || jsonb_build_object('at', r.at, 'source', 'salinan'));
  END LOOP;
  SELECT count(*) INTO n FROM public.sp_trail WHERE source = 'salinan';
  RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.sp_trail_backfill() FROM PUBLIC, anon, authenticated, service_role;
SELECT public.sp_trail_backfill();
