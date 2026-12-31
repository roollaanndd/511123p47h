-- Jejak audit order korporat memakai kolom sp_audit_log yang berlaku (row_id,
-- old_data, new_data) dan ikut mencatat pelakunya. Hanya isi dua fungsi pemicu;
-- tabel, data, dan pemicunya tidak berubah. Sudah diterapkan 31 Des 2026.

CREATE OR REPLACE FUNCTION public.audit_b2b_batch_delete()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  INSERT INTO public.sp_audit_log (table_name, row_id, action, old_data, actor_id)
  VALUES (
    TG_TABLE_NAME,
    OLD.id::text,
    'DELETE',
    to_jsonb(jsonb_build_object(
      'batch_number', OLD.batch_number,
      'status',       OLD.status,
      'company_name', OLD.company_name,
      'item_count',   OLD.item_count,
      'total_amount', OLD.total_amount
    )),
    auth.uid()
  );
  RETURN NULL;
END;
$function$;


CREATE OR REPLACE FUNCTION public.audit_b2b_batch_update()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  -- Hanya update yang benar-benar mengubah kolom kritis yang diaudit —
  -- perubahan updated_at/noise lain tidak menenggelamkan jejak.
  IF NEW.status IS DISTINCT FROM OLD.status
     OR NEW.insurer_id IS DISTINCT FROM OLD.insurer_id
     OR NEW.master_policy_number IS DISTINCT FROM OLD.master_policy_number
     OR NEW.master_policy_document_url IS DISTINCT FROM OLD.master_policy_document_url
     OR NEW.total_amount IS DISTINCT FROM OLD.total_amount
     OR NEW.source_file_path IS DISTINCT FROM OLD.source_file_path
  THEN
    INSERT INTO public.sp_audit_log (table_name, row_id, action, old_data, new_data, actor_id)
  VALUES (
    TG_TABLE_NAME,
    NEW.id::text,
    'UPDATE',
    to_jsonb(jsonb_build_object(
      'status',                     OLD.status,
      'insurer_id',                 OLD.insurer_id,
      'master_policy_number',       OLD.master_policy_number,
      'master_policy_document_url', OLD.master_policy_document_url,
      'total_amount',               OLD.total_amount
    )),
    to_jsonb(jsonb_build_object(
      'status',                     NEW.status,
      'insurer_id',                 NEW.insurer_id,
      'master_policy_number',       NEW.master_policy_number,
      'master_policy_document_url', NEW.master_policy_document_url,
      'total_amount',               NEW.total_amount
    )),
    auth.uid()
  );
  END IF;
  RETURN NULL;
END;
$function$;


