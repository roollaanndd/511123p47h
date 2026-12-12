// ─────────────────────────────────────────────────────────────────────────────
// Withdrawal ledger integrity (v2.18.6 production-readiness audit)
//
// A withdrawal row is only real money owed to an agent if the wallet was
// actually debited for it: request_withdrawal_deduct writes exactly one
// sp_wallet_transactions row { type: 'WITHDRAWAL_DEBIT', reference_id: <id>,
// amount: -<amount> }.
//
// Before this check, the disburse functions paid ANY row in APPROVED, and every
// reversal (admin reject, provider 4xx) credited the wallet back without
// looking — so a withdrawal row inserted directly through the REST API (RLS
// policy `wd_agent_insert` allowed agents to insert their own rows with any
// status and amount) could be paid out, or "reversed" into free wallet credit.
//
// The pure function is unit-tested in services/__tests__/identityGuards.test.ts.
// ─────────────────────────────────────────────────────────────────────────────

export interface LedgerRow {
  type: string | null;
  amount: number | string | null;
}

export type LedgerVerdict =
  | { ok: true }
  | { ok: false; reason: 'NO_DEBIT' | 'AMOUNT_MISMATCH' | 'ALREADY_REVERSED' | 'DUPLICATE_DEBIT' };

/**
 * Decides whether a withdrawal may be paid out or reversed, given every
 * wallet transaction that references it.
 */
export function evaluateWithdrawalLedger(amount: number | string | null, rows: LedgerRow[] | null | undefined): LedgerVerdict {
  const expected = Number(amount);
  const list = Array.isArray(rows) ? rows : [];
  const debits = list.filter((r) => r?.type === 'WITHDRAWAL_DEBIT');
  if (debits.length === 0) return { ok: false, reason: 'NO_DEBIT' };
  if (debits.length > 1) return { ok: false, reason: 'DUPLICATE_DEBIT' };
  if (!Number.isFinite(expected) || expected <= 0 || Number(debits[0].amount) !== -expected) {
    return { ok: false, reason: 'AMOUNT_MISMATCH' };
  }
  if (list.some((r) => r?.type === 'WITHDRAWAL_REVERSAL')) return { ok: false, reason: 'ALREADY_REVERSED' };
  return { ok: true };
}

// deno-lint-ignore no-explicit-any
type Db = any;

/** Loads the ledger rows for one withdrawal and evaluates them. Fails closed. */
export async function checkWithdrawalLedger(db: Db, withdrawalId: string, amount: number | string | null): Promise<LedgerVerdict> {
  const { data, error } = await db
    .from('sp_wallet_transactions')
    .select('type, amount')
    .eq('reference_id', withdrawalId)
    .eq('reference_type', 'WITHDRAWAL');
  if (error) return { ok: false, reason: 'NO_DEBIT' };
  return evaluateWithdrawalLedger(amount, data as LedgerRow[]);
}
