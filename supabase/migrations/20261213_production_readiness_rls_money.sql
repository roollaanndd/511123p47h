-- ════════════════════════════════════════════════════════════════════════════
-- v2.18.6 — Production-readiness audit: direct-write RLS holes + money RPCs
--
-- NOT APPLIED AUTOMATICALLY. Migrations in this repo are applied by hand; this
-- one waits for the owner's approval (see docs/DATABASE_STATE.md).
--
-- Why: `authenticated` holds full table grants on these tables, so RLS is the
-- only barrier between the browser and the row. Every legitimate write below
-- already goes through the data-gateway (service_role), so these client
-- policies only served attackers:
--
--  1. sp_withdrawals.wd_agent_insert — an agent could INSERT a withdrawal with
--     any amount and status (e.g. APPROVED) and no wallet debit; finance's
--     disburse button would pay it, and a reject/4xx "reversal" would credit
--     the wallet with money never taken. Gateway: agent_request_withdrawal.
--  2. sp_b2b_quotes.b2b_quote_client_upd — a B2B client could UPDATE its own
--     quote (premium_amount, status), bypassing b2b_decide_quote.
--  3. sp_b2b_submissions.b2b_sub_client_ins — direct INSERT with any status,
--     bypassing b2b_create_submission (v2.9.31).
--  4. sp_b2b_documents.b2b_doc_client_all — clients could UPDATE/DELETE
--     document rows. The upload flow (services/storage.ts) still INSERTs
--     directly, so INSERT + SELECT are kept for the owning client.
--  5. reverse_withdrawal had no guard: it credited whatever it was told,
--     however many times. It now requires exactly one matching debit and no
--     earlier reversal, under a row lock.
--
-- Production check at authoring time (2026-12-12): sp_withdrawals had 0 rows,
-- so no forged withdrawal exists.
--
-- Rollback: recreate the dropped policies from the definitions quoted in the
-- comments below, and restore reverse_withdrawal from the "before" body.
-- ════════════════════════════════════════════════════════════════════════════

BEGIN;

-- 1. Withdrawals: no direct client INSERT.
--    before: CREATE POLICY wd_agent_insert ON sp_withdrawals FOR INSERT
--            WITH CHECK ((SELECT auth.uid()) = agent_id);
DROP POLICY IF EXISTS wd_agent_insert ON public.sp_withdrawals;

-- 2. B2B quotes: client may read, never update.
--    before: CREATE POLICY b2b_quote_client_upd ON sp_b2b_quotes FOR UPDATE
--            USING (client_id = (SELECT auth.uid())) WITH CHECK (same);
DROP POLICY IF EXISTS b2b_quote_client_upd ON public.sp_b2b_quotes;

-- 3. B2B submissions: inserts only through the gateway.
--    before: CREATE POLICY b2b_sub_client_ins ON sp_b2b_submissions FOR INSERT
--            WITH CHECK (client_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS b2b_sub_client_ins ON public.sp_b2b_submissions;

-- 4. B2B documents: owning client may SELECT and INSERT, not UPDATE/DELETE.
--    before: CREATE POLICY b2b_doc_client_all ON sp_b2b_documents FOR ALL
--            USING (EXISTS (SELECT 1 FROM sp_b2b_submissions s
--                   WHERE s.id = submission_id AND s.client_id = (SELECT auth.uid())))
--            WITH CHECK (same);
DROP POLICY IF EXISTS b2b_doc_client_all ON public.sp_b2b_documents;
CREATE POLICY b2b_doc_client_sel ON public.sp_b2b_documents
  FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.sp_b2b_submissions s
                 WHERE s.id = sp_b2b_documents.submission_id
                   AND s.client_id = (SELECT auth.uid())));
CREATE POLICY b2b_doc_client_ins ON public.sp_b2b_documents
  FOR INSERT TO authenticated
  WITH CHECK (EXISTS (SELECT 1 FROM public.sp_b2b_submissions s
                      WHERE s.id = sp_b2b_documents.submission_id
                        AND s.client_id = (SELECT auth.uid())));

-- 5. Money RPCs. request_withdrawal_deduct is recorded here unchanged (it was
--    missing from the repo). reverse_withdrawal gains the ledger guard.
CREATE OR REPLACE FUNCTION public.request_withdrawal_deduct(p_withdrawal_id uuid, p_agent_id uuid, p_amount bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance bigint;
BEGIN
  SELECT balance INTO v_balance FROM sp_agent_wallets WHERE agent_id = p_agent_id FOR UPDATE;
  IF v_balance IS NULL OR v_balance < p_amount THEN
    RAISE EXCEPTION 'Insufficient wallet balance';
  END IF;

  UPDATE sp_agent_wallets
  SET balance         = balance - p_amount,
      total_withdrawn = total_withdrawn + p_amount,
      updated_at      = now()
  WHERE agent_id = p_agent_id;

  SELECT balance INTO v_balance FROM sp_agent_wallets WHERE agent_id = p_agent_id;

  INSERT INTO sp_wallet_transactions (agent_id, type, amount, balance_after, reference_id, reference_type, description)
  VALUES (p_agent_id, 'WITHDRAWAL_DEBIT', -p_amount, v_balance, p_withdrawal_id, 'WITHDRAWAL', 'Penarikan dana diproses');
END;
$function$;

-- before: same body minus the two guards (no lock, no debit/reversal check).
CREATE OR REPLACE FUNCTION public.reverse_withdrawal(p_withdrawal_id uuid, p_agent_id uuid, p_amount bigint, p_reason text DEFAULT 'Penarikan ditolak'::text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance bigint;
  v_debits  int;
BEGIN
  -- Serialise reversals of the same agent's wallet.
  PERFORM 1 FROM sp_agent_wallets WHERE agent_id = p_agent_id FOR UPDATE;

  SELECT count(*) INTO v_debits FROM sp_wallet_transactions
   WHERE reference_id = p_withdrawal_id AND reference_type = 'WITHDRAWAL'
     AND type = 'WITHDRAWAL_DEBIT' AND agent_id = p_agent_id AND amount = -p_amount;
  IF v_debits <> 1 THEN
    RAISE EXCEPTION 'reverse_withdrawal: no matching debit for withdrawal %', p_withdrawal_id;
  END IF;

  IF EXISTS (SELECT 1 FROM sp_wallet_transactions
              WHERE reference_id = p_withdrawal_id AND reference_type = 'WITHDRAWAL'
                AND type = 'WITHDRAWAL_REVERSAL') THEN
    RAISE EXCEPTION 'reverse_withdrawal: withdrawal % already reversed', p_withdrawal_id;
  END IF;

  UPDATE sp_agent_wallets
  SET balance         = balance + p_amount,
      total_withdrawn = total_withdrawn - p_amount,
      updated_at      = now()
  WHERE agent_id = p_agent_id;

  SELECT balance INTO v_balance FROM sp_agent_wallets WHERE agent_id = p_agent_id;

  INSERT INTO sp_wallet_transactions (agent_id, type, amount, balance_after, reference_id, reference_type, description)
  VALUES (p_agent_id, 'WITHDRAWAL_REVERSAL', p_amount, v_balance, p_withdrawal_id, 'WITHDRAWAL', p_reason);
END;
$function$;

-- Money RPCs are for the gateway (service_role) only.
REVOKE ALL ON FUNCTION public.request_withdrawal_deduct(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reverse_withdrawal(uuid, uuid, bigint, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.request_withdrawal_deduct(uuid, uuid, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.reverse_withdrawal(uuid, uuid, bigint, text) TO service_role;

-- 6. Housekeeping for scale: sp_rate_limits grows one row per key per window
--    and is never pruned. Callable from a cron (not scheduled here).
CREATE OR REPLACE FUNCTION public.prune_rate_limits(p_older_than interval DEFAULT interval '2 days')
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_deleted integer;
BEGIN
  DELETE FROM sp_rate_limits WHERE coalesce(last_request, created_at) < now() - p_older_than;
  GET DIAGNOSTICS v_deleted = ROW_COUNT;
  RETURN v_deleted;
END;
$function$;
REVOKE ALL ON FUNCTION public.prune_rate_limits(interval) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.prune_rate_limits(interval) TO service_role;

COMMIT;
