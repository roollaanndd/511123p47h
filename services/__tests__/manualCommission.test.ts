// Manual commission + coin credit — four-eyes approval tests (v2.7.58).
//
// Fokus pengujian:
//   1. Gerbang peran: hanya FINANCE_ROLES boleh mengajukan;
//      hanya MASTER_ADMIN boleh memutuskan.
//   2. Four-eyes: pengaju tidak boleh menyetujui permintaannya sendiri.
//   3. Validasi: minimal salah satu dari komisi atau koin > 0; alasan
//      min 10 karakter; target harus AGENT.
//   4. Alur approve: satu fungsi database (sp_apply_manual_commission).
import { describe, it, expect, vi } from 'vitest';
import { handleManualCommissionAction } from '../../supabase/functions/data-gateway/actions/manualCommission.ts';
import { fakeCtx, fakeDb } from './helpers/fakeDb';

type Row = Record<string, unknown>;

interface DbOpts {
  /** Baris yang dikembalikan oleh .eq('id', agentId).maybeSingle() di sp_users. */
  agent?: Row | null;
  /** Baris yang dikembalikan oleh .eq('id', requestId).maybeSingle() di sp_manual_commission_requests. */
  request?: Row | null;
  /** Baris yang dikembalikan oleh update.single() di sp_manual_commission_requests. */
  updated?: Row | null;
}

function makeDb(opts: DbOpts = {}) {
  const inserted: Array<{ table: string; row: Row }> = [];
  const updates: Array<{ table: string; row: Row; match: Row }> = [];
  const rpcCalls: Array<{ fn: string; params: Row }> = [];
  const thenable = { then: (res: (r: { data: null; error: null }) => void) => { res({ data: null, error: null }); return thenable; } };

  // Query builder yang semua method-nya mengembalikan dirinya sendiri
  // sampai salah satu terminator (maybeSingle/single/then/limit-await)
  // dipanggil. Nilai yang dikembalikan tergantung tabel dan apa yang
  // dikonfigurasi di DbOpts.
  function makeQB(table: string) {
    const resolveSingle = () => {
      if (table === 'sp_users') return { data: opts.agent ?? null, error: null };
      if (table === 'sp_manual_commission_requests') return { data: opts.request ?? null, error: null };
      if (table === 'sp_wallet_transactions') return { data: { id: 'wtx-1' }, error: null };
      return { data: null, error: null };
    };
    const qb: any = {
      select: () => qb,
      eq: () => qb,
      or: () => qb,
      in: () => qb,
      order: () => qb,
      limit: () => qb,
      maybeSingle: async () => resolveSingle(),
      single: async () => resolveSingle(),
      then: (cb: (r: { data: Row[]; error: null }) => void) => { cb({ data: [], error: null }); return qb; },
    };
    return qb;
  }

  return {
    inserted,
    updates,
    rpcCalls,
    from(table: string) {
      return {
        select: () => makeQB(table),
        insert(row: Row) {
          inserted.push({ table, row });
          return {
            select: () => ({
              single: async () => ({ data: { id: 'req-1', ...row }, error: null }),
              maybeSingle: async () => ({ data: { id: 'ins-1', ...row }, error: null }),
            }),
            then: thenable.then,
          };
        },
        update(row: Row) {
          const match: Row = {};
          const upd: any = {
            eq: (col: string, val: unknown) => { match[col] = val; return upd; },
            select: () => ({
              single: async () => {
                updates.push({ table, row, match });
                return { data: opts.updated ?? { id: 'req-1', ...row }, error: null };
              },
            }),
          };
          return upd;
        },
      };
    },
    rpc(fn: string, params: Row) {
      rpcCalls.push({ fn, params });
      return Promise.resolve({ data: null, error: null });
    },
  };
}

function makeCtx(role: string, params: Row = {}, dbOpts: DbOpts = {}, callerId = 'caller-1') {
  const db = makeDb(dbOpts);
  return {
    db,
    ctx: {
      db,
      params,
      caller: {
        authId: 'caller-auth',
        email: `${role.toLowerCase()}@surepath.id`,
        spUser: { id: callerId, role },
        role,
        isAdmin: true,
        isFinanceAdmin: true,
        userMetadata: null,
        ownerId: callerId,
        ownerIds: [callerId],
        emailConfirmedAt: null,
      },
      reqIp: null,
      reqUserAgent: null,
      sendTelegram: vi.fn(),
      logActivity: vi.fn(),
      checkRateLimit: vi.fn(async () => true),
      RESEND_KEY: '',
    } as never,
  };
}

const AGENT = { id: 'agt-1', email: 'budi@email.com', name: 'Budi', role: 'AGENT' };

describe('finance_request_manual_commission — gerbang peran', () => {
  for (const role of ['CUSTOMER', 'AGENT', 'OPERATOR', 'B2B_CLIENT', 'INSURANCE_ADMIN']) {
    it(`menolak ${role}`, async () => {
      const { ctx } = makeCtx(role, {
        agent_id: 'agt-1', commission_amount: 100000, coin_amount: 10, reason: 'Alasan lengkap valid.',
      });
      const res = await handleManualCommissionAction('finance_request_manual_commission', ctx);
      expect(res?.status).toBe(403);
    });
  }
  for (const role of ['FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR', 'ADMIN', 'MASTER_ADMIN']) {
    it(`mengizinkan ${role}`, async () => {
      const { ctx } = makeCtx(role, {
        agent_id: 'agt-1', commission_amount: 100000, coin_amount: 10, reason: 'Polis offline ditutup langsung.',
      }, { agent: AGENT });
      const res = await handleManualCommissionAction('finance_request_manual_commission', ctx);
      expect(res?.status).toBe(200);
    });
  }
});

describe('finance_request_manual_commission — validasi', () => {
  it('menolak nominal nol', async () => {
    const { ctx } = makeCtx('FINANCE', {
      agent_id: 'agt-1', commission_amount: 0, coin_amount: 0, reason: 'Alasan cukup panjang.',
    }, { agent: AGENT });
    const res = await handleManualCommissionAction('finance_request_manual_commission', ctx);
    expect(res?.status).toBe(400);
    expect((res?.body as any).error).toContain('komisi atau koin');
  });

  it('menolak alasan kurang dari 10 karakter', async () => {
    const { ctx } = makeCtx('FINANCE', {
      agent_id: 'agt-1', commission_amount: 10000, coin_amount: 0, reason: 'singkat',
    }, { agent: AGENT });
    const res = await handleManualCommissionAction('finance_request_manual_commission', ctx);
    expect(res?.status).toBe(400);
  });

  it('menolak target yang bukan AGENT', async () => {
    const CUSTOMER = { id: 'cus-1', email: 'c@c.c', name: 'C', role: 'CUSTOMER' };
    const { ctx } = makeCtx('FINANCE', {
      agent_id: 'cus-1', commission_amount: 10000, coin_amount: 0, reason: 'Alasan cukup panjang untuk audit.',
    }, { agent: CUSTOMER });
    const res = await handleManualCommissionAction('finance_request_manual_commission', ctx);
    expect(res?.status).toBe(400);
    expect((res?.body as any).error).toContain('AGENT');
  });
});

describe('master_decide_manual_commission — four-eyes', () => {
  it('menolak non-MASTER_ADMIN', async () => {
    const { ctx } = makeCtx('ADMIN', { request_id: 'req-1', approve: true });
    const res = await handleManualCommissionAction('master_decide_manual_commission', ctx);
    expect(res?.status).toBe(403);
  });

  it('pengaju tidak boleh menyetujui sendiri (requested_by == caller)', async () => {
    const REQ = {
      id: 'req-1', agent_id: 'agt-1', commission_amount: 100000, coin_amount: 0,
      reason: 'offline', policy_ref: 'POL-1',
      requested_by: 'master-1', status: 'PENDING',
      agent: AGENT,
    };
    const { ctx } = makeCtx('MASTER_ADMIN',
      { request_id: 'req-1', approve: true },
      { request: REQ },
      'master-1', // same id as requested_by
    );
    const res = await handleManualCommissionAction('master_decide_manual_commission', ctx);
    expect(res?.status).toBe(403);
    expect((res?.body as any).error).toContain('four-eyes');
  });

  it('menolak status selain PENDING', async () => {
    const REQ = {
      id: 'req-1', agent_id: 'agt-1', commission_amount: 100000, coin_amount: 0,
      reason: 'offline', requested_by: 'finance-1', status: 'APPROVED',
      agent: AGENT,
    };
    const { ctx } = makeCtx('MASTER_ADMIN',
      { request_id: 'req-1', approve: true },
      { request: REQ },
      'master-1',
    );
    const res = await handleManualCommissionAction('master_decide_manual_commission', ctx);
    expect(res?.status).toBe(409);
  });

  it('reject wajib alasan (min 5)', async () => {
    const REQ = {
      id: 'req-1', agent_id: 'agt-1', commission_amount: 100000, coin_amount: 0,
      reason: 'offline', requested_by: 'finance-1', status: 'PENDING',
      agent: AGENT,
    };
    const { ctx } = makeCtx('MASTER_ADMIN',
      { request_id: 'req-1', approve: false, decision_note: 'x' },
      { request: REQ },
      'master-1',
    );
    const res = await handleManualCommissionAction('master_decide_manual_commission', ctx);
    expect(res?.status).toBe(400);
  });

  const REQUEST = { id: 'req-1', agent_id: 'agt-1', commission_amount: 500_000, coin_amount: 50, policy_ref: 'POL-X', requested_by: 'finance-1', status: 'PENDING', decided_by: null };
  const decide = (db: any, params: Row = {}) => handleManualCommissionAction('master_decide_manual_commission',
    fakeCtx(db, { id: 'master-1', role: 'MASTER_ADMIN' }, { request_id: 'req-1', approve: true, ...params }));
  const world = (rpc?: (args: any, row: any) => any) => {
    const row = { ...REQUEST };
    return fakeDb({ sp_manual_commission_requests: [row] }, rpc ? { sp_apply_manual_commission: (a) => rpc(a, row) } : {});
  };

  it('approve menyerahkan semuanya ke satu fungsi database', async () => {
    const db = world((_a, row) => ({ ok: true, request: { ...row, status: 'APPLIED' }, commission_id: 'c1', wallet_tx_id: 'tx1' }));
    const res: any = await decide(db);
    expect(res).toMatchObject({ status: 200, body: { data: { status: 'APPLIED' } } });
    expect(db.rpcCalls).toEqual([{ fn: 'sp_apply_manual_commission', args: { p_request_id: 'req-1', p_decided_by: 'master-1', p_note: null } }]);
    expect(db.tables.sp_commissions).toBeUndefined();
    expect(db.tables.sp_coin_ledger).toBeUndefined();
    expect(db.tables.sp_notifications[0]).toMatchObject({ agent_id: 'agt-1', metadata: { commission_id: 'c1' } });
  });

  it('selama fungsinya belum ada: 503 MIGRATION_PENDING, tetap menunggu', async () => {
    const db = world();
    db.errors['rpc:sp_apply_manual_commission'] = { code: 'PGRST202', message: 'Could not find the function' };
    expect(await decide(db)).toMatchObject({ status: 503, body: { code: 'MIGRATION_PENDING' } });
    expect(db.tables.sp_manual_commission_requests[0].status).toBe('PENDING');
    expect(db.tables.sp_notifications).toBeUndefined();
  });

  it('balasan yang hilang setelah transaksi selesai dilaporkan berhasil', async () => {
    const db = world();
    db.rpc = async () => { Object.assign(db.tables.sp_manual_commission_requests[0], { status: 'APPLIED', decided_by: 'master-1' }); return { data: null, error: { message: 'fetch failed' } }; };
    expect((await decide(db))?.status).toBe(200);
  });

  it('koneksi putus tanpa hasil tidak mengaku uangnya batal', async () => {
    const db = world();
    db.errors['rpc:sp_apply_manual_commission'] = { message: 'fetch failed' };
    const res: any = await decide(db);
    expect(res.status).toBe(500);
    expect(res.body.error).toContain('belum pasti');
  });

  it('sudah diputuskan orang lain: 409, tanpa kabar ke agen', async () => {
    const db = world(() => ({ ok: false, code: 'NOT_PENDING', status: 'REJECTED' }));
    expect((await decide(db))?.status).toBe(409);
    expect(db.tables.sp_notifications).toBeUndefined();
  });

  it('penolakan tidak menimpa persetujuan yang baru saja menang', async () => {
    const db = world();
    const from = db.from;
    db.from = (t) => { const q = from(t); const update = q.update; q.update = (p: Row) => { db.tables[t][0].status = 'APPLIED'; return update(p); }; return q; };
    const res = await decide(db, { approve: false, decision_note: 'tidak sesuai' });
    expect(res?.status).toBe(409);
    expect(db.tables.sp_manual_commission_requests[0].status).toBe('APPLIED');
  });
});
