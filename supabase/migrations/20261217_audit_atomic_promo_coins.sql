-- Audit 2026-12-13 — atomic promo quota, atomic coin redemption, claim insert lockdown.
--
-- 1. claim_promo_code / release_promo_code: create_policy_order used to call
--    `db.rpc('increment')` inside .update(), which never incremented
--    used_count, so promo quotas were unlimited. The gateway now claims one
--    use atomically before inserting the order and releases it on failure.
-- 2. redeem_agent_coins: defined in 20261125000000_security_audit_atomicity.sql
--    but that migration never reached production. Re-created here (agents
--    only) so redeem_coins checks and debits the balance under a row lock.
-- 3. sp_claims_owner_insert let a user insert a claim row for themselves with
--    any status/amount straight through PostgREST. Claims are created only via
--    data-gateway submit_claim (service role), so the policy is dropped.

CREATE OR REPLACE FUNCTION public.claim_promo_code(p_code text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_ok boolean;
BEGIN
  UPDATE public.sp_promo_codes
     SET used_count = COALESCE(used_count, 0) + 1,
         updated_at = now()
   WHERE code = p_code
     AND is_active IS TRUE
     AND (usage_limit IS NULL OR COALESCE(used_count, 0) < usage_limit)
  RETURNING true INTO v_ok;
  RETURN COALESCE(v_ok, false);
END;
$$;

CREATE OR REPLACE FUNCTION public.release_promo_code(p_code text)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.sp_promo_codes
     SET used_count = GREATEST(COALESCE(used_count, 0) - 1, 0),
         updated_at = now()
   WHERE code = p_code;
$$;

CREATE OR REPLACE FUNCTION public.redeem_agent_coins(
  p_agent_id uuid,
  p_coins integer,
  p_description text DEFAULT 'Pencairan koin'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance bigint;
BEGIN
  IF p_coins IS NULL OR p_coins <= 0 THEN
    RAISE EXCEPTION 'coins must be a positive integer';
  END IF;

  PERFORM 1 FROM public.sp_users WHERE id = p_agent_id AND role = 'AGENT' FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'agent not found';
  END IF;

  SELECT COALESCE(SUM(CASE WHEN type = 'REDEEMED' THEN -ABS(coins) ELSE coins END), 0)
    INTO v_balance
    FROM public.sp_coin_ledger
   WHERE agent_id = p_agent_id;

  IF v_balance < p_coins THEN
    RETURN jsonb_build_object('ok', false, 'balance', v_balance);
  END IF;

  INSERT INTO public.sp_coin_ledger (agent_id, type, coins, rp_value, description)
  VALUES (p_agent_id, 'REDEEMED', -p_coins, -(p_coins::bigint * 1000),
          COALESCE(NULLIF(p_description, ''), 'Pencairan koin'));

  PERFORM public.increment_coins_balance(p_agent_id, (-p_coins)::bigint);

  RETURN jsonb_build_object('ok', true, 'remaining_balance', v_balance - p_coins);
END;
$$;

REVOKE ALL ON FUNCTION public.claim_promo_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.release_promo_code(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.redeem_agent_coins(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_promo_code(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_promo_code(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.redeem_agent_coins(uuid, integer, text) TO service_role;

DROP POLICY IF EXISTS sp_claims_owner_insert ON public.sp_claims;
