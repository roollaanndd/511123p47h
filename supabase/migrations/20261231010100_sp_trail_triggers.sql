-- ═══════════════════════════════════════════════════════════════════════════
-- Pemicu jejak (v2.108.0): perubahan order, uang, akun, klien korporat, klaim,
-- dokumen, email, dan pengaturan menjadi kejadian di sp_trail.
--
-- Nama kejadian uang mengikuti kontrak data keuangan: policy_issued,
-- premium_received, wallet_tx, coin_tx, payout, premium_refunded. Data pribadi
-- (nama, KTP, kontak, alamat, rekening) hanya disebut kolomnya, bukan isinya.
-- Semua pemicu AFTER, jadi tidak pernah mengubah baris yang dicatat.
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Order polis ─────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_order() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN o ELSE n END;
  ref jsonb := jsonb_build_object('order_id', x->>'id', 'order_number', x->>'order_number', 'agent_id', x->>'agent_id', 'insurer_id', x->>'insurer_id');
  money text[] := ARRAY['total_premium','net_premium','discount_amount','commission_amount','commission_rate','coin_reward'];
  ov jsonb; nv jsonb; d record; kol jsonb; rev jsonb; alasan text;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_created', 'key', 'order_created:' || (n->>'id'),
      'after', jsonb_build_object('status', n->>'status', 'product', n->>'product_code', 'insurer', n->>'insurer_name')));
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'UANG', 'event', 'order_priced',
      'after', (SELECT jsonb_object_agg(c, n->c) FROM unnest(money) c WHERE n->c IS NOT NULL AND n->c <> 'null')));
    RETURN NULL;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_deleted', 'before', jsonb_build_object('status', o->>'status')));
    RETURN NULL;
  END IF;

  IF (o->>'deleted_at') IS DISTINCT FROM (n->>'deleted_at') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', CASE WHEN n->>'deleted_at' IS NULL THEN 'order_restored' ELSE 'order_deleted' END, 'before', jsonb_build_object('status', o->>'status')));
  END IF;

  ov := CASE WHEN jsonb_typeof(o->'vehicle_details') = 'object' THEN o->'vehicle_details' ELSE '{}' END;
  nv := CASE WHEN jsonb_typeof(n->'vehicle_details') = 'object' THEN n->'vehicle_details' ELSE '{}' END;
  -- Perbaikan mitra: yang dicatat nama kolomnya dan jumlah berkas barunya.
  IF jsonb_typeof(nv->'revisions') = 'array' AND jsonb_array_length(nv->'revisions') > coalesce(CASE WHEN jsonb_typeof(ov->'revisions') = 'array' THEN jsonb_array_length(ov->'revisions') END, 0) THEN
    rev := nv->'revisions'->-1;
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_corrected', 'detail', rev->>'note',
      'after', jsonb_strip_nulls(jsonb_build_object('fields', CASE WHEN jsonb_typeof(rev->'changed') = 'array' AND jsonb_array_length(rev->'changed') > 0 THEN rev->'changed' END, 'documents', rev->'documents'))));
  END IF;
  IF (nv->'insurer_request') IS DISTINCT FROM (ov->'insurer_request') AND jsonb_typeof(nv->'insurer_request') = 'object' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'info_requested', 'detail', n->>'insurer_decision_notes',
      'after', jsonb_strip_nulls(jsonb_build_object('type', nv->'insurer_request'->'kind', 'slots', nv->'insurer_request'->'slots'))));
  END IF;

  IF (o->>'insurer_id') IS DISTINCT FROM (n->>'insurer_id') OR (o->>'insurer_name') IS DISTINCT FROM (n->>'insurer_name') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_sent_to_insurer', 'before', jsonb_build_object('insurer', o->>'insurer_name'), 'after', jsonb_build_object('insurer', n->>'insurer_name')));
  END IF;
  IF (n->>'insurer_decision') IS DISTINCT FROM (o->>'insurer_decision') AND n->>'insurer_decision' IS NOT NULL AND n->>'insurer_decision' <> 'REQUEST_INFO'
     AND (o->>'status') IS NOT DISTINCT FROM (n->>'status') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'insurer_decided', 'detail', n->>'insurer_decision_notes', 'after', jsonb_build_object('status', n->>'insurer_decision')));
  END IF;
  IF (o->>'status') IS DISTINCT FROM (n->>'status') THEN
    alasan := CASE n->>'status' WHEN 'CANCELLED' THEN n->>'cancel_reason' WHEN 'REJECTED' THEN coalesce(nullif(n->>'insurer_decision_notes', ''), n->>'reviewer_notes') ELSE NULLIF(n->>'reviewer_notes', o->>'reviewer_notes') END;
    IF n->>'status' = 'ISSUED' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'policy_issued', 'key', 'policy_issued:' || (n->>'id'),
        'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', 'ISSUED', 'policy_number', n->>'policy_number')));
    ELSE
      PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_status', 'detail', alasan,
        'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', n->>'status')));
    END IF;
  ELSIF (o->>'policy_number') IS DISTINCT FROM (n->>'policy_number') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_changed', 'before', jsonb_build_object('policy_number', o->>'policy_number'), 'after', jsonb_build_object('policy_number', n->>'policy_number')));
  END IF;
  IF (o->>'policy_document_url') IS DISTINCT FROM (n->>'policy_document_url') AND n->>'policy_document_url' IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'document_added', 'after', jsonb_build_object('type', 'POLICY')));
  END IF;
  IF (o->>'payment_status') IS DISTINCT FROM (n->>'payment_status') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'UANG', 'event', 'order_payment_status', 'before', jsonb_build_object('status', o->>'payment_status'), 'after', jsonb_build_object('status', n->>'payment_status')));
  END IF;
  SELECT * INTO d FROM public.sp_trail_diff(o, n, money);
  IF d.a <> '{}' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'UANG', 'event', 'order_price_changed', 'before', d.b, 'after', d.a));
  END IF;
  -- Data lain: nama kolomnya saja, tanpa isinya.
  kol := public.sp_trail_changed(o, n, ARRAY['agent_id','client_id','client_name','client_phone','client_ktp','client_email','product_code','coverage_type','sum_insured','zone','start_date','end_date','addons','delivery_method']);
  IF rev IS NOT NULL THEN
    kol := NULL; -- sudah disebut di order_corrected
  ELSE
    kol := nullif(coalesce(kol, '[]') || coalesce((SELECT jsonb_agg('vehicle.' || c ORDER BY c) FROM (SELECT jsonb_object_keys(ov || nv) c) z
      WHERE (ov->c) IS DISTINCT FROM (nv->c) AND c NOT IN ('revisions', 'insurer_request')), '[]'), '[]'::jsonb);
  END IF;
  IF kol IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'PENGAJUAN', 'event', 'order_changed', 'after', jsonb_build_object('fields', kol)));
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_policy_orders FOR EACH ROW EXECUTE FUNCTION public.sp_trail_order();

-- ── 2. Uang ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_money() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN o ELSE n END;
  ref jsonb := jsonb_build_object('kind', 'UANG', 'agent_id', x->>'agent_id', 'order_id', x->>'order_id', 'order_number', x->>'order_number', 'batch_id', x->>'batch_id');
  id text := x->>'id'; s text := n->>'status'; pindah boolean := (o->>'status') IS DISTINCT FROM (n->>'status'); d record; kol jsonb;
BEGIN
  IF TG_OP = 'DELETE' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'money_row_deleted', 'before', jsonb_strip_nulls(jsonb_build_object('object', TG_TABLE_NAME, 'status', o->>'status', 'amount', coalesce(o->'amount', o->'commission_amount', o->'coins')))));
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND (o->>'deleted_at') IS NULL AND (n->>'deleted_at') IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'money_row_deleted', 'before', jsonb_strip_nulls(jsonb_build_object('object', TG_TABLE_NAME, 'status', o->>'status', 'amount', coalesce(o->'amount', o->'commission_amount')))));
  END IF;

  CASE TG_TABLE_NAME
  WHEN 'sp_payments' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'premium_billed', 'key', 'premium_billed:' || id, 'after', jsonb_strip_nulls(jsonb_build_object('amount', n->'amount', 'status', s, 'method', n->>'payment_method', 'payer', n->>'payer_kind', 'payee', n->>'payee'))));
    END IF;
    IF s IN ('PAID', 'SETTLED', 'COMPLETED', 'SUCCEEDED') AND pindah THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'premium_received', 'key', 'premium_received:' || id, 'before', CASE WHEN TG_OP = 'UPDATE' THEN jsonb_build_object('status', o->>'status') END,
        'after', jsonb_strip_nulls(jsonb_build_object('status', s, 'amount', coalesce(nullif(n->'paid_amount', 'null'), n->'amount'), 'method', coalesce(n->>'payment_channel', n->>'payment_method'), 'payer', n->>'payer_kind', 'payee', n->>'payee'))));
    ELSIF s IN ('REFUNDED', 'PARTIALLY_REFUNDED') AND pindah THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'premium_refunded', 'key', 'refund:' || id, 'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', s, 'amount', coalesce(nullif(n->'paid_amount', 'null'), n->'amount'))));
    ELSIF TG_OP = 'UPDATE' THEN
      SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['status','amount','paid_amount','payee','payer_kind','order_id','batch_id']);
      IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'payment_status', 'before', d.b, 'after', d.a)); END IF;
    END IF;
  WHEN 'sp_commissions' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'commission_created', 'key', 'commission_created:' || id, 'after', jsonb_build_object('amount', n->'commission_amount', 'rate', n->'commission_rate', 'status', s)));
    ELSE
      SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['status','commission_amount','commission_rate','premium_amount','agent_id','coin_reward']);
      IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'commission_changed', 'before', d.b, 'after', d.a)); END IF;
    END IF;
  WHEN 'sp_withdrawals' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'withdrawal_created', 'key', 'withdrawal_created:' || id, 'after', jsonb_build_object('amount', n->'amount', 'status', s, 'bank', n->>'bank_code')));
    ELSE
      IF pindah AND s = 'DISBURSED' THEN
        PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'payout', 'key', 'payout:' || id, 'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', s, 'amount', n->'amount')));
      ELSIF pindah THEN
        PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'withdrawal_status', 'detail', coalesce(n->>'rejection_reason', n->>'failure_reason'), 'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', s, 'amount', n->'amount')));
      END IF;
      kol := public.sp_trail_changed(o, n, ARRAY['amount','net_amount','bank_code','account_number','account_holder_name','agent_id']);
      IF kol IS NOT NULL THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'withdrawal_changed', 'after', jsonb_build_object('fields', kol))); END IF;
    END IF;
  WHEN 'sp_wallet_transactions' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'wallet_tx', 'key', 'wallet_tx:' || id, 'after', jsonb_build_object('type', n->>'type', 'amount', CASE WHEN n->>'type' LIKE '%DEBIT%' THEN -abs((n->>'amount')::numeric) ELSE (n->>'amount')::numeric END, 'balance', n->'balance_after')));
    ELSE
      SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['type','amount','balance_after','agent_id','reference_id']);
      IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'wallet_tx_changed', 'before', d.b, 'after', d.a)); END IF;
    END IF;
  WHEN 'sp_coin_ledger' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'coin_tx', 'key', 'coin_tx:' || id, 'after', jsonb_build_object('type', n->>'type', 'coins', CASE WHEN n->>'type' = 'REDEEMED' THEN -abs((n->>'coins')::numeric) ELSE (n->>'coins')::numeric END)));
    ELSE
      SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['type','coins','rp_value','agent_id']);
      IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'coin_tx_changed', 'before', d.b, 'after', d.a)); END IF;
    END IF;
  WHEN 'sp_agent_wallets' THEN
    SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['balance','total_earned','total_withdrawn']);
    IF TG_OP = 'UPDATE' AND d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'balance_changed', 'before', d.b, 'after', d.a)); END IF;
  WHEN 'sp_manual_commission_requests' THEN
    IF TG_OP = 'INSERT' THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'manual_credit_requested', 'detail', n->>'reason', 'after', jsonb_build_object('amount', n->'commission_amount', 'coins', n->'coin_amount', 'status', s)));
    ELSIF pindah THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'manual_credit_status', 'detail', n->>'decision_note', 'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', s, 'amount', n->'commission_amount', 'coins', n->'coin_amount')));
    END IF;
  ELSE NULL;
  END CASE;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_payments FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_commissions FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_withdrawals FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_wallet_transactions FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_coin_ledger FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER UPDATE OR DELETE ON public.sp_agent_wallets FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_manual_commission_requests FOR EACH ROW EXECUTE FUNCTION public.sp_trail_money();

-- ── 3. Akun dan akses ──────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_account() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN o ELSE n END;
  ref jsonb := jsonb_build_object('kind', 'AKSES', 'agent_id', x->>'id'); kol jsonb; d record;
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'account_created', 'key', 'account_created:' || (n->>'id'), 'after', jsonb_build_object('role', n->>'role', 'allowed_apps', n->'allowed_apps')));
    RETURN NULL;
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'account_deleted', 'before', jsonb_build_object('role', o->>'role')));
    RETURN NULL;
  END IF;
  IF (o->>'role') IS DISTINCT FROM (n->>'role') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'role_changed', 'before', jsonb_build_object('role', o->>'role'), 'after', jsonb_build_object('role', n->>'role')));
  END IF;
  IF (o->'allowed_apps') IS DISTINCT FROM (n->'allowed_apps') THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'access_changed', 'before', jsonb_build_object('allowed_apps', o->'allowed_apps'), 'after', jsonb_build_object('allowed_apps', n->'allowed_apps')));
  END IF;
  IF coalesce((o->>'is_suspended')::boolean, false) <> coalesce((n->>'is_suspended')::boolean, false) OR (o->>'b2b_deactivated_at' IS NULL) <> (n->>'b2b_deactivated_at' IS NULL) THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'account_status', 'after', jsonb_build_object('suspended', coalesce((n->>'is_suspended')::boolean, false) OR n->>'b2b_deactivated_at' IS NOT NULL)));
  END IF;
  IF (o->>'deletion_requested_at' IS NULL) AND n->>'deletion_requested_at' IS NOT NULL THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'account_deletion_requested')); END IF;
  IF (o->>'pin_set_at') IS DISTINCT FROM (n->>'pin_set_at') THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'pin_changed')); END IF;
  IF (n->>'pin_locked_until') IS DISTINCT FROM (o->>'pin_locked_until') AND n->>'pin_locked_until' IS NOT NULL THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'pin_locked')); END IF;
  SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['verified','identity_status','tier']);
  IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'account_reviewed', 'before', d.b, 'after', d.a, 'detail', CASE WHEN n->>'identity_status' = 'REJECTED' THEN n->>'identity_reject_reason' END)); END IF;
  SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['commission_rate','coins_balance','monthly_target']);
  IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'UANG', 'event', 'account_terms_changed', 'before', d.b, 'after', d.a)); END IF;
  kol := public.sp_trail_changed(o, n, ARRAY['email','name','phone','ktp','address','company_name','company_reg_no','company_npwp','company_address','pic_ktp','upline_id','handler_id','marketing_parent_id','agent_code','referral_code','ktp_document_url','kyc_docs']);
  IF kol IS NOT NULL THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'profile_changed', 'after', jsonb_build_object('fields', kol))); END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_users FOR EACH ROW EXECUTE FUNCTION public.sp_trail_account();

/* Halaman masuk. Dibungkus penjaga: masalah di sini tidak boleh menahan orang masuk. */
CREATE OR REPLACE FUNCTION public.sp_trail_login() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE ref jsonb; peran text;
BEGIN
  SELECT role INTO peran FROM public.sp_users WHERE id = NEW.id;
  ref := jsonb_build_object('kind', 'AKSES', 'actor_id', NEW.id, 'actor_role', peran, 'agent_id', NEW.id, 'source', 'auth');
  IF NEW.last_sign_in_at IS DISTINCT FROM OLD.last_sign_in_at AND NEW.last_sign_in_at IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'login'));
  END IF;
  IF NEW.encrypted_password IS DISTINCT FROM OLD.encrypted_password AND OLD.encrypted_password IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'password_changed'));
  END IF;
  IF NEW.email IS DISTINCT FROM OLD.email AND OLD.email IS NOT NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'login_email_changed'));
  END IF;
  IF NEW.banned_until IS DISTINCT FROM OLD.banned_until THEN
    PERFORM public.sp_trail_put(jsonb_build_object('kind', 'AKSES', 'agent_id', NEW.id, 'event', 'login_blocked', 'after', jsonb_build_object('suspended', coalesce(NEW.banned_until > now(), false))));
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER UPDATE ON auth.users FOR EACH ROW EXECUTE FUNCTION public.sp_trail_login();

/* Kode masuk portal asuransi: dikirim, dipakai, atau salah. Kodenya tidak dicatat. */
CREATE OR REPLACE FUNCTION public.sp_trail_insurer_login() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE ref jsonb := jsonb_build_object('kind', 'AKSES', 'insurer_id', NEW.insurer_id, 'email', NEW.email, 'actor_role', 'INSURANCE_ADMIN', 'actor_label', NEW.email, 'source', 'app:insurer');
BEGIN
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'login_code_sent'));
  ELSIF NEW.consumed_at IS NOT NULL AND OLD.consumed_at IS NULL THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'login'));
  ELSIF NEW.attempts > OLD.attempts THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'login_failed', 'after', jsonb_build_object('reason_code', 'Kode masuk salah')));
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE ON public.sp_insurer_login_codes FOR EACH ROW EXECUTE FUNCTION public.sp_trail_insurer_login();

-- ── 4. Berkas lain yang punya status ───────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_file() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN o ELSE n END;
  jenis text := TG_ARGV[0];
  ref jsonb := jsonb_build_object('kind', coalesce(TG_ARGV[1], 'PENGAJUAN')); isi jsonb; d record; alasan text;
BEGIN
  ref := ref || CASE TG_TABLE_NAME
    WHEN 'sp_b2b_batches' THEN jsonb_build_object('batch_id', x->>'id', 'agent_id', x->>'client_id', 'insurer_id', x->>'insurer_id', 'order_number', x->>'batch_number')
    WHEN 'sp_claims' THEN jsonb_build_object('batch_id', x->>'b2b_batch_id', 'agent_id', coalesce(x->>'agent_id', x->>'user_id'), 'insurer_id', x->>'insurer_id', 'order_id', (SELECT p.id FROM public.sp_policy_orders p WHERE p.id::text = x->>'policy_id'))
    WHEN 'sp_endorsements' THEN jsonb_build_object('order_id', x->>'order_id', 'agent_id', x->>'agent_id')
    WHEN 'sp_b2b_submissions' THEN jsonb_build_object('batch_id', x->>'id', 'agent_id', x->>'client_id')
    WHEN 'sp_b2b_submission_insurers' THEN jsonb_build_object('batch_id', x->>'submission_id', 'insurer_id', x->>'insurer_id')
    WHEN 'sp_b2b_quotes' THEN jsonb_build_object('batch_id', x->>'submission_id', 'agent_id', x->>'client_id')
    WHEN 'sp_life_applications' THEN jsonb_build_object('order_number', x->>'order_number', 'agent_id', x->>'agent_id')
    WHEN 'sp_account_deletion_requests' THEN jsonb_build_object('agent_id', x->>'user_id')
    ELSE jsonb_build_object('agent_id', x->>'agent_id') END;
  isi := jsonb_strip_nulls(jsonb_build_object('status', x->>'status', 'type', coalesce(x->>'type', x->>'claim_type'), 'product', x->>'product_type', 'insurer', x->>'insurer_name', 'units', x->'item_count', 'tier', x->>'requested_tier_code'));
  alasan := coalesce(n->>'cancel_reason', n->>'rejection_reason', n->>'reviewer_notes', n->>'decision_notes', n->>'insurer_feedback', n->>'adjuster_notes', n->>'admin_notes', n->>'admin_note', n->>'insurer_notes');
  IF TG_OP = 'INSERT' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', jenis || '_created', 'after', isi));
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', jenis || '_deleted', 'before', isi));
  ELSE
    IF (o->>'status') IS DISTINCT FROM (n->>'status') THEN
      PERFORM public.sp_trail_put(ref || jsonb_build_object('event', jenis || '_status', 'before', jsonb_build_object('status', o->>'status'), 'after', jsonb_build_object('status', n->>'status'),
        'detail', CASE WHEN alasan IS DISTINCT FROM coalesce(o->>'cancel_reason', o->>'rejection_reason', o->>'reviewer_notes', o->>'decision_notes', o->>'insurer_feedback', o->>'adjuster_notes', o->>'admin_notes', o->>'admin_note', o->>'insurer_notes') THEN alasan END));
    END IF;
    SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['insurer_name','insurer_id','master_policy_number','item_count','ai_fraud_verdict']);
    IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('event', jenis || '_changed', 'before', d.b, 'after', d.a)); END IF;
    SELECT * INTO d FROM public.sp_trail_diff(o, n, ARRAY['total_amount','total_discount','total_premium_net','premium_amount','amount_approved','fee']);
    IF d.a <> '{}' THEN PERFORM public.sp_trail_put(ref || jsonb_build_object('kind', 'UANG', 'event', jenis || '_amount_changed', 'before', d.b, 'after', d.a)); END IF;
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_b2b_batches FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('b2b');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_b2b_submissions FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('submission');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_b2b_submission_insurers FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('submission_insurer');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_b2b_quotes FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('quote');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_claims FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('claim');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_endorsements FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('endorsement');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_life_applications FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('life');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_tier_change_requests FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('tier_request', 'AKSES');
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_account_deletion_requests FOR EACH ROW EXECUTE FUNCTION public.sp_trail_file('deletion_request', 'AKSES');

/* Unit armada bisa ribuan sekali simpan, jadi satu kejadian per order berisi jumlahnya. */
CREATE OR REPLACE FUNCTION public.sp_trail_units() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE r record;
BEGIN
  FOR r IN SELECT batch_id, count(*) n FROM baris GROUP BY batch_id LOOP
    PERFORM public.sp_trail_put(jsonb_build_object('kind', 'PENGAJUAN', 'event', 'b2b_units_' || CASE TG_OP WHEN 'INSERT' THEN 'added' WHEN 'DELETE' THEN 'removed' ELSE 'changed' END, 'batch_id', r.batch_id, 'after', jsonb_build_object('rows', r.n)));
  END LOOP;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_added AFTER INSERT ON public.sp_b2b_batch_items REFERENCING NEW TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_units();
CREATE OR REPLACE TRIGGER sp_trail_changed AFTER UPDATE ON public.sp_b2b_batch_items REFERENCING NEW TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_units();
CREATE OR REPLACE TRIGGER sp_trail_removed AFTER DELETE ON public.sp_b2b_batch_items REFERENCING OLD TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_units();

-- ── 5. Dokumen dan perjanjian ──────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_document() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  isi jsonb := jsonb_strip_nulls(jsonb_build_object('type', x->>'doc_type', 'for', x->>'entity_type'));
  ref jsonb;
BEGIN
  ref := CASE TG_TABLE_NAME
    WHEN 'sp_b2b_documents' THEN jsonb_build_object('batch_id', x->>'submission_id')
    WHEN 'sp_user_documents' THEN jsonb_build_object('agent_id', x->>'user_id')
    WHEN 'sp_agent_agreements' THEN jsonb_build_object('agent_id', x->>'agent_id')
    ELSE CASE WHEN lower(coalesce(x->>'entity_type', '')) LIKE '%order%' OR lower(coalesce(x->>'entity_type', '')) LIKE 'polic%' THEN jsonb_build_object('order_id', x->>'entity_id')
              WHEN lower(coalesce(x->>'entity_type', '')) LIKE '%batch%' OR lower(coalesce(x->>'entity_type', '')) LIKE '%b2b%' THEN jsonb_build_object('batch_id', x->>'entity_id')
              WHEN lower(coalesce(x->>'entity_type', '')) LIKE '%user%' OR lower(coalesce(x->>'entity_type', '')) LIKE '%agent%' THEN jsonb_build_object('agent_id', x->>'entity_id')
              ELSE '{}'::jsonb END END || '{"kind":"PENGAJUAN"}';
  IF TG_TABLE_NAME = 'sp_agent_agreements' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'agreement_signed', 'after', jsonb_build_object('version', x->>'doc_version')));
  ELSIF TG_OP = 'INSERT' THEN
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'document_added', 'after', isi));
  ELSE
    PERFORM public.sp_trail_put(ref || jsonb_build_object('event', 'document_removed', 'before', isi));
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR DELETE ON public.sp_documents FOR EACH ROW EXECUTE FUNCTION public.sp_trail_document();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR DELETE ON public.sp_b2b_documents FOR EACH ROW EXECUTE FUNCTION public.sp_trail_document();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR DELETE ON public.sp_user_documents FOR EACH ROW EXECUTE FUNCTION public.sp_trail_document();
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT ON public.sp_agent_agreements FOR EACH ROW EXECUTE FUNCTION public.sp_trail_document();

-- ── 6. Pengaturan ──────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.sp_trail_setting() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE
  o jsonb := CASE WHEN TG_OP <> 'INSERT' THEN to_jsonb(OLD) ELSE '{}' END;
  n jsonb := CASE WHEN TG_OP <> 'DELETE' THEN to_jsonb(NEW) ELSE '{}' END;
  x jsonb := CASE WHEN TG_OP = 'DELETE' THEN o ELSE n END;
  nama text := left(coalesce(x->>'name', x->>'product_name', x->>'code', x->>'section_key', x->>'key', x->>'title', x->>'version', x->>'product_type', ''), 80);
  scope text := coalesce(TG_ARGV[0], 'umum');
  c text; sb jsonb := '{}'; sa jsonb := '{}'; v jsonb; w jsonb;
BEGIN
  FOR c IN SELECT k FROM (SELECT jsonb_object_keys(o || n) k) z
    WHERE (o->k) IS DISTINCT FROM (n->k) AND k NOT IN ('id', 'created_at', 'updated_at', 'updated_by', 'created_by', 'used_count', 'last_used_at') ORDER BY k LOOP
    v := o->c; w := n->c;
    -- Yang rahasia cukup disebut diganti.
    IF c ~* '(secret|token|hash|api_key|password|private)' OR (TG_TABLE_NAME IN ('sp_bot_config', 'site_settings') AND c = 'value' AND x->>'key' ~* '(secret|token|key|password|sandi)') THEN
      w := CASE WHEN w IS NULL OR w = 'null' THEN w ELSE '"[diganti]"' END; v := CASE WHEN v IS NULL OR v = 'null' THEN v ELSE '"[disembunyikan]"' END;
    END IF;
    -- Isi yang panjang dicatat sebagai sidik, supaya perubahan tetap bisa dibuktikan.
    IF length(v::text) > 200 THEN v := to_jsonb('sidik ' || left(encode(sha256(convert_to(v::text, 'UTF8')), 'hex'), 16)); END IF;
    IF length(w::text) > 200 THEN w := to_jsonb('sidik ' || left(encode(sha256(convert_to(w::text, 'UTF8')), 'hex'), 16)); END IF;
    IF TG_OP <> 'INSERT' THEN sb := sb || jsonb_build_object(c, v); END IF;
    IF TG_OP <> 'DELETE' AND NOT (TG_OP = 'INSERT' AND (w IS NULL OR w = 'null')) THEN sa := sa || jsonb_build_object(c, w); END IF;
  END LOOP;
  IF TG_OP = 'UPDATE' AND sa = '{}' THEN RETURN NULL; END IF;
  PERFORM public.sp_trail_put(jsonb_build_object('kind', 'PENGATURAN', 'scope', scope, 'event', 'setting_' || CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'DELETE' THEN 'deleted' ELSE 'changed' END,
    'insurer_id', CASE WHEN TG_TABLE_NAME = 'sp_insurers' THEN x->>'id' ELSE x->>'insurer_id' END,
    'before', CASE WHEN TG_OP <> 'INSERT' THEN sb || jsonb_build_object('object', TG_TABLE_NAME, 'object_name', nama) END,
    'after', CASE WHEN TG_OP <> 'DELETE' THEN sa || jsonb_build_object('object', TG_TABLE_NAME, 'object_name', nama) END));
  RETURN NULL;
END $$;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sp_insurers','sp_insurer_products','sp_product_configs','sp_ojk_rate_sets','sp_b2b_fleet_rate_sets','sp_b2b_plans','sp_promo_codes','sp_agent_tiers','sp_website_config','site_settings','sp_bot_config','sp_tnc_documents','sp_insurer_api_configs','sp_api_keys'] LOOP
    EXECUTE format('CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.sp_trail_setting()', t);
  END LOOP;
END $$;
-- Ketentuan dengan asuransi memuat pendapatan SurePath: angkanya tidak tampil di Jejak.
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT OR UPDATE OR DELETE ON public.sp_insurer_finance_terms FOR EACH ROW EXECUTE FUNCTION public.sp_trail_setting('pendapatan');

/* Harga kendaraan diimpor sekaligus banyak, jadi satu kejadian per impor. */
CREATE OR REPLACE FUNCTION public.sp_trail_bulk_setting() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
DECLARE jml bigint;
BEGIN
  SELECT count(*) INTO jml FROM baris;
  IF jml > 0 THEN
    PERFORM public.sp_trail_put(jsonb_build_object('kind', 'PENGATURAN', 'event', 'setting_' || CASE TG_OP WHEN 'INSERT' THEN 'created' WHEN 'DELETE' THEN 'deleted' ELSE 'changed' END,
      CASE WHEN TG_OP = 'DELETE' THEN 'before' ELSE 'after' END, jsonb_build_object('object', TG_TABLE_NAME, 'rows', jml)));
  END IF;
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_added AFTER INSERT ON public.sp_vehicle_overrides REFERENCING NEW TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_bulk_setting();
CREATE OR REPLACE TRIGGER sp_trail_changed AFTER UPDATE ON public.sp_vehicle_overrides REFERENCING NEW TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_bulk_setting();
CREATE OR REPLACE TRIGGER sp_trail_removed AFTER DELETE ON public.sp_vehicle_overrides REFERENCING OLD TABLE AS baris FOR EACH STATEMENT EXECUTE FUNCTION public.sp_trail_bulk_setting();

-- ── 7. Email ───────────────────────────────────────────────────────────────
ALTER TABLE public.sp_email_log ADD COLUMN IF NOT EXISTS order_number text;
ALTER TABLE public.sp_email_log ADD COLUMN IF NOT EXISTS design text;

/* Judul email yang memuat kode disimpan tersamar. */
CREATE OR REPLACE FUNCTION public.sp_email_log_mask() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  NEW.subject := CASE WHEN NEW.subject ~* '\m(kode|code|otp|pin|verifikasi|verification)\M' THEN public.sp_trail_subject(NEW.subject) ELSE NEW.subject END;
  RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER sp_email_log_mask BEFORE INSERT OR UPDATE OF subject ON public.sp_email_log FOR EACH ROW EXECUTE FUNCTION public.sp_email_log_mask();

CREATE OR REPLACE FUNCTION public.sp_trail_email_log() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public', 'pg_temp' AS $$
BEGIN
  PERFORM public.sp_trail_put(jsonb_build_object('kind', 'EMAIL', 'event', CASE NEW.status WHEN 'SENT' THEN 'email_requested' WHEN 'FAILED' THEN 'email_failed' ELSE 'email_skipped' END,
    'email', NEW.to_email, 'order_number', NEW.order_number, 'detail', NEW.error,
    'after', jsonb_strip_nulls(jsonb_build_object('resend_id', NEW.resend_id, 'template', NEW.template_key, 'design', NEW.design, 'subject', public.sp_trail_subject(NEW.subject)))));
  RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER sp_trail_on AFTER INSERT ON public.sp_email_log FOR EACH ROW EXECUTE FUNCTION public.sp_trail_email_log();

REVOKE ALL ON FUNCTION public.sp_trail_order(), public.sp_trail_money(), public.sp_trail_account(), public.sp_trail_login(), public.sp_trail_insurer_login(), public.sp_trail_file(), public.sp_trail_units(),
  public.sp_trail_document(), public.sp_trail_setting(), public.sp_trail_bulk_setting(), public.sp_email_log_mask(), public.sp_trail_email_log() FROM PUBLIC, anon, authenticated, service_role;
