-- Kredit manual komisi dan koin dalam SATU transaksi, sekali per permintaan.
--
-- STATUS: BELUM DITERAPKAN. Terapkan sebelum men-deploy data-gateway. Selama
-- fungsi ini belum ada, menyetujui kredit manual dijawab 503 MIGRATION_PENDING
-- dan tidak ada uang yang bergerak. Menolak permintaan tetap bisa.
--
-- Sebelumnya gateway melakukan lima tulisan terpisah (tandai APPROVED, buku
-- komisi, dompet, koin, tandai APPLIED). Bila terputus di tengah, dompet bisa
-- terisi tanpa catatan atau permintaan berhenti di APPROVED tanpa uang.
--
-- Komisi yang terhubung ke order TIDAK lewat sini: itu urusan trigger
-- sp_orders_payment_lifecycle.
--
-- Aman diulang. Tidak mengubah baris yang sudah ada.
--
-- ROLLBACK:
--   DROP FUNCTION IF EXISTS public.sp_apply_manual_commission(uuid, uuid, text);
--   Constraint applied_fields_consistent boleh dibiarkan longgar. Untuk
--   mengembalikannya, pastikan dulu tidak ada permintaan khusus koin yang APPLIED:
--     ALTER TABLE public.sp_manual_commission_requests
--       DROP CONSTRAINT applied_fields_consistent,
--       ADD CONSTRAINT applied_fields_consistent CHECK (
--         (status = 'APPLIED') = (applied_wallet_tx_id IS NOT NULL AND applied_at IS NOT NULL));

SET lock_timeout = '5s';

-- Permintaan khusus koin (komisi 0) tidak punya transaksi dompet, jadi dulu
-- tidak pernah bisa menjadi APPLIED walau koinnya sudah diberikan.
ALTER TABLE public.sp_manual_commission_requests
  DROP CONSTRAINT IF EXISTS applied_fields_consistent;
ALTER TABLE public.sp_manual_commission_requests
  ADD CONSTRAINT applied_fields_consistent CHECK (
    (status = 'APPLIED') = (applied_at IS NOT NULL)
    AND (status <> 'APPLIED' OR applied_wallet_tx_id IS NOT NULL OR commission_amount = 0)
    AND (status = 'APPLIED' OR applied_wallet_tx_id IS NULL)
  );

CREATE OR REPLACE FUNCTION public.sp_apply_manual_commission(
  p_request_id uuid, p_decided_by uuid, p_note text DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r        sp_manual_commission_requests%ROWTYPE;
  v_amount bigint;
  v_comm   uuid;
  v_tx     uuid;
  v_label  text;
BEGIN
  -- Kunci barisnya: persetujuan kedua yang bersamaan menunggu di sini, lalu
  -- melihat status yang sudah berubah.
  SELECT * INTO r FROM sp_manual_commission_requests WHERE id = p_request_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); END IF;
  IF r.status = 'APPLIED' THEN
    RETURN jsonb_build_object('ok', true, 'already_applied', true, 'request', to_jsonb(r));
  END IF;
  IF r.status <> 'PENDING' THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_PENDING', 'status', r.status);
  END IF;
  IF p_decided_by IS NULL OR p_decided_by = r.requested_by THEN
    RETURN jsonb_build_object('ok', false, 'code', 'FOUR_EYES');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM sp_users WHERE id = r.agent_id AND role = 'AGENT') THEN
    RETURN jsonb_build_object('ok', false, 'code', 'NOT_AGENT');
  END IF;

  v_amount := round(r.commission_amount)::bigint;
  v_label  := COALESCE(NULLIF(r.policy_ref, ''), 'offline');

  INSERT INTO sp_commissions (agent_id, client_name, product_type, premium_amount,
    commission_amount, commission_rate, coin_reward, status, paid_at)
  VALUES (r.agent_id, 'Manual: ' || v_label, 'MANUAL', 0, v_amount, 0, r.coin_amount, 'PAID', now())
  RETURNING id INTO v_comm;

  IF v_amount > 0 THEN
    PERFORM credit_agent_wallet(r.agent_id, v_amount, r.id, 'MANUAL_COMMISSION', 'Komisi manual: ' || v_label);
    -- Pastikan uangnya benar tercatat. Bila tidak, seluruh transaksi batal.
    SELECT id INTO v_tx FROM sp_wallet_transactions
     WHERE agent_id = r.agent_id AND reference_id = r.id
       AND reference_type = 'MANUAL_COMMISSION' AND amount = v_amount
     LIMIT 1;
    IF v_tx IS NULL THEN RAISE EXCEPTION 'MANUAL_COMMISSION_NOT_CREDITED'; END IF;
  END IF;

  IF r.coin_amount > 0 THEN
    INSERT INTO sp_coin_ledger (agent_id, type, coins, rp_value, description)
    VALUES (r.agent_id, 'EARNED', r.coin_amount, r.coin_amount * 1000, 'Koin manual: ' || v_label);
    PERFORM increment_coins_balance(r.agent_id, r.coin_amount::bigint);
  END IF;

  UPDATE sp_manual_commission_requests
     SET status = 'APPLIED', decided_by = p_decided_by, decided_at = now(),
         decision_note = p_note, applied_wallet_tx_id = v_tx, applied_at = now()
   WHERE id = r.id
  RETURNING * INTO r;

  RETURN jsonb_build_object('ok', true, 'already_applied', false,
    'request', to_jsonb(r), 'commission_id', v_comm, 'wallet_tx_id', v_tx);
END;
$$;

REVOKE ALL ON FUNCTION public.sp_apply_manual_commission(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.sp_apply_manual_commission(uuid, uuid, text) TO service_role;

COMMENT ON FUNCTION public.sp_apply_manual_commission(uuid, uuid, text) IS
  'Menyetujui satu kredit manual: buku komisi, dompet, koin dan status dalam satu transaksi, sekali per permintaan. Hanya service_role.';

RESET lock_timeout;
