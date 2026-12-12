import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  stripUserSecrets,
  normaliseIdentityEmail,
  canUseEmailIdentity,
  checkUserUpdateAuthority,
  clientIpFromHeaders,
} from '../../supabase/functions/_shared/identity.ts';
import { evaluateWithdrawalLedger } from '../../supabase/functions/_shared/withdrawalIntegrity.ts';

const fn = (p: string) => readFileSync(join(__dirname, '../../supabase/functions', p), 'utf8');

// v2.18.6 — production-readiness audit (5.000 pengguna).

describe('identity helpers', () => {
  it('stripUserSecrets removes PIN hash and salt only', () => {
    const row = { id: 'u1', name: 'A', pin_hash: 'h', pin_salt: 's', pin_set_at: 't' };
    expect(stripUserSecrets(row)).toEqual({ id: 'u1', name: 'A', pin_set_at: 't' });
    expect(row.pin_hash).toBe('h'); // input untouched
    expect(stripUserSecrets(null)).toBeNull();
  });

  it('normaliseIdentityEmail lower-cases and rejects malformed addresses', () => {
    expect(normaliseIdentityEmail('  John.Doe@Example.COM ')).toBe('john.doe@example.com');
    expect(normaliseIdentityEmail('a@@b.com')).toBe('');
    expect(normaliseIdentityEmail('@b.com')).toBe('');
    expect(normaliseIdentityEmail('a@')).toBe('');
    expect(normaliseIdentityEmail(null)).toBe('');
  });

  it('canUseEmailIdentity requires a confirmed timestamp', () => {
    expect(canUseEmailIdentity('2026-12-01T00:00:00Z')).toBe(true);
    expect(canUseEmailIdentity(null)).toBe(false);
    expect(canUseEmailIdentity('')).toBe(false);
    expect(canUseEmailIdentity('not a date')).toBe(false);
  });

  it('clientIpFromHeaders prefers platform headers over a spoofable first XFF hop', () => {
    const h = (m: Record<string, string>) => (k: string) => m[k] ?? null;
    expect(clientIpFromHeaders(h({ 'cf-connecting-ip': '1.1.1.1', 'x-forwarded-for': '9.9.9.9, 1.1.1.1' }))).toBe('1.1.1.1');
    expect(clientIpFromHeaders(h({ 'x-real-ip': '2.2.2.2', 'x-forwarded-for': '9.9.9.9' }))).toBe('2.2.2.2');
    expect(clientIpFromHeaders(h({ 'x-forwarded-for': '3.3.3.3, 10.0.0.1' }))).toBe('3.3.3.3');
    expect(clientIpFromHeaders(h({}))).toBe('unknown');
  });
});

describe('checkUserUpdateAuthority', () => {
  const base = { callerIds: ['admin-1'], targetId: 'u-2' };

  it('an ADMIN cannot demote or edit the MASTER_ADMIN or another ADMIN', () => {
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'ADMIN', targetRole: 'MASTER_ADMIN', newRole: 'CUSTOMER' }).ok).toBe(false);
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'ADMIN', targetRole: 'ADMIN' }).ok).toBe(false);
  });

  it('MASTER_ADMIN may edit admins; ADMIN may edit ordinary accounts', () => {
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'MASTER_ADMIN', targetRole: 'ADMIN', newRole: 'OPERATOR' }).ok).toBe(true);
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'ADMIN', targetRole: 'AGENT', newRole: 'OPERATOR' }).ok).toBe(true);
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'ADMIN', targetRole: 'AGENT' }).ok).toBe(true);
  });

  it('only MASTER_ADMIN assigns ADMIN/MASTER_ADMIN', () => {
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'ADMIN', targetRole: 'AGENT', newRole: 'ADMIN' }).ok).toBe(false);
    expect(checkUserUpdateAuthority({ ...base, callerRole: 'MASTER_ADMIN', targetRole: 'AGENT', newRole: 'ADMIN' }).ok).toBe(true);
  });

  it('nobody changes their own role, matching either of their ids', () => {
    const v = checkUserUpdateAuthority({ callerRole: 'MASTER_ADMIN', callerIds: ['auth-1', 'legacy-1'], targetId: 'legacy-1', targetRole: 'MASTER_ADMIN', newRole: 'CUSTOMER' });
    expect(v.ok).toBe(false);
  });

  it('an ADMIN may still edit their own name', () => {
    expect(checkUserUpdateAuthority({ callerRole: 'ADMIN', callerIds: ['a-1'], targetId: 'a-1', targetRole: 'ADMIN' }).ok).toBe(true);
  });
});

describe('evaluateWithdrawalLedger', () => {
  it('accepts exactly one matching debit and no reversal', () => {
    expect(evaluateWithdrawalLedger(300000, [{ type: 'WITHDRAWAL_DEBIT', amount: -300000 }])).toEqual({ ok: true });
    expect(evaluateWithdrawalLedger('300000', [{ type: 'WITHDRAWAL_DEBIT', amount: '-300000' }])).toEqual({ ok: true });
  });

  it('rejects forged, mismatched, duplicated and already-reversed withdrawals', () => {
    expect(evaluateWithdrawalLedger(300000, [])).toEqual({ ok: false, reason: 'NO_DEBIT' });
    expect(evaluateWithdrawalLedger(5000000, [{ type: 'WITHDRAWAL_DEBIT', amount: -1 }])).toEqual({ ok: false, reason: 'AMOUNT_MISMATCH' });
    expect(evaluateWithdrawalLedger(1, [{ type: 'WITHDRAWAL_DEBIT', amount: -1 }, { type: 'WITHDRAWAL_DEBIT', amount: -1 }])).toEqual({ ok: false, reason: 'DUPLICATE_DEBIT' });
    expect(evaluateWithdrawalLedger(1, [{ type: 'WITHDRAWAL_DEBIT', amount: -1 }, { type: 'WITHDRAWAL_REVERSAL', amount: 1 }])).toEqual({ ok: false, reason: 'ALREADY_REVERSED' });
    expect(evaluateWithdrawalLedger(Number.NaN, [{ type: 'WITHDRAWAL_DEBIT', amount: -1 }]).ok).toBe(false);
  });
});

describe('gateway wiring (source guards)', () => {
  const users = fn('data-gateway/actions/users.ts');
  const index = fn('data-gateway/index.ts');

  it('ensure_profile never matches email with ilike and gates on confirmation', () => {
    const ensure = users.slice(users.indexOf("case 'ensure_profile'"), users.indexOf("case 'apply_referral'"));
    expect(ensure).not.toMatch(/\.ilike\(\s*'email'/);
    expect(ensure).toContain('canUseEmailIdentity(caller.emailConfirmedAt)');
    expect(ensure).not.toMatch(/json\(\{\s*data:\s*(caller\.spUser|updated|existingByEmail|data)\s*,/);
  });

  it('caller resolution falls back to email only for a confirmed address', () => {
    expect(index).toContain("canUseEmailIdentity(emailConfirmedAt)");
    expect(index).not.toMatch(/const clientIp = req\.headers\.get\('x-forwarded-for'\)/);
    expect(fn('_shared/auth.ts')).toContain('email_confirmed_at');
  });

  it('admin_update_user checks the target row and admin_get_user strips secrets', () => {
    const admin = fn('data-gateway/actions/admin.ts');
    expect(admin).toContain('checkUserUpdateAuthority(');
    const getUser = admin.slice(admin.indexOf("case 'admin_get_user'"), admin.indexOf("case 'admin_register_agent'"));
    expect(getUser).toContain('stripUserSecrets(data)');
  });

  it('claims PAID needs finance; tier approval without approver roles needs a core admin', () => {
    expect(fn('data-gateway/actions/claims.ts')).toMatch(/=== 'PAID' && !caller\.isFinanceAdmin/);
    expect(fn('data-gateway/actions/tiers.ts')).toMatch(/!targetTier\.requires_approval && !caller\.isCoreAdmin/);
  });

  it('payouts and reversals check the wallet ledger first', () => {
    for (const f of ['doku-disburse/index.ts', 'xendit-disburse/index.ts']) {
      const src = fn(f);
      expect(src.indexOf('checkWithdrawalLedger(')).toBeGreaterThan(-1);
      expect(src.indexOf('checkWithdrawalLedger(')).toBeLessThan(src.indexOf("status: 'PROCESSING'"));
      expect(src).toContain('reverseErr');
    }
    const wallet = fn('data-gateway/actions/wallet.ts');
    const reject = wallet.slice(wallet.indexOf("case 'admin_reject_withdrawal'"), wallet.indexOf("case 'award_coins'"));
    expect(reject.indexOf('checkWithdrawalLedger(')).toBeLessThan(reject.indexOf("rpc('reverse_withdrawal'"));
  });

  it('the RLS migration drops the direct-write policies and guards reversals', () => {
    const sql = readFileSync(join(__dirname, '../../supabase/migrations/20261213_production_readiness_rls_money.sql'), 'utf8');
    for (const p of ['wd_agent_insert', 'b2b_quote_client_upd', 'b2b_sub_client_ins', 'b2b_doc_client_all']) {
      expect(sql).toContain(`DROP POLICY IF EXISTS ${p}`);
    }
    expect(sql).toContain('no matching debit');
    expect(sql).toContain('already reversed');
  });
});

describe('ensure_profile behaviour (v2.18.6)', async () => {
  const { handleUsersAction } = await import('../../supabase/functions/data-gateway/actions/users.ts');
  const legacy = { id: 'legacy-id', email: 'john.doe@yahoo.com', role: 'ADMIN', pin_hash: 'h', pin_salt: 's' };

  function ctxWith(emailConfirmedAt: string | null) {
    const updates: unknown[] = [];
    const ctx = {
      db: {
        from: () => ({
          select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: legacy }) }) }),
          update: (row: unknown) => {
            updates.push(row);
            return { eq: () => ({ select: () => ({ maybeSingle: async () => ({ data: { ...legacy, id: 'new-auth' }, error: null }) }) }) };
          },
        }),
      },
      params: {},
      caller: {
        authId: 'new-auth', email: 'john.doe@yahoo.com', spUser: null, role: null,
        isAdmin: false, isFinanceAdmin: false, userMetadata: {}, ownerId: 'new-auth', ownerIds: ['new-auth'], emailConfirmedAt,
      },
      sendTelegram: () => {}, logActivity: () => {}, checkRateLimit: async () => true, RESEND_KEY: '',
    } as any;
    return { ctx, updates };
  }

  it('an unconfirmed address never takes over an existing profile', async () => {
    const { ctx, updates } = ctxWith(null);
    const res = await handleUsersAction('ensure_profile', ctx);
    expect(res?.status).toBe(409);
    expect((res?.body as any).code).toBe('EMAIL_NOT_CONFIRMED');
    expect(updates).toHaveLength(0);
  });

  it('a confirmed address re-keys the legacy profile and the reply carries no PIN secrets', async () => {
    const { ctx, updates } = ctxWith('2026-12-01T00:00:00Z');
    const res = await handleUsersAction('ensure_profile', ctx);
    expect(res?.status).toBe(200);
    expect(updates).toHaveLength(1);
    const data = (res?.body as any).data;
    expect(data.id).toBe('new-auth');
    expect(data.pin_hash).toBeUndefined();
    expect(data.pin_salt).toBeUndefined();
  });
});
