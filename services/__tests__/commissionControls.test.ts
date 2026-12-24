// commissionControls.test.ts: satu orang tidak bisa membuat, membayar dan mencairkan komisi (SEC-04).
import { describe, expect, it, vi } from 'vitest';
import { fakeCtx, fakeDb, loadAction } from './helpers/fakeDb';

vi.mock('../../supabase/functions/_shared/emailNotify.ts', () => ({ sendCatalogEmail: vi.fn(), firstName: (n: string) => n }));
vi.mock('../../supabase/functions/_shared/waNotify.ts', () => ({ dispatchAutomatedWhatsApp: vi.fn() }));
vi.mock('../../supabase/functions/data-gateway/actions/signupEmail.ts', () => ({ createInvitedAuthUser: vi.fn(), sendAccountInvite: vi.fn() }));
const { handleAdminAction } = await loadAction('admin.ts');
const { handleWalletAction } = await loadAction('wallet.ts');

const FIN = { id: 'fin-1', role: 'FINANCE' };
const FIN2 = { id: 'fin-2', role: 'FINANCE' };
const ORDER = { id: 'o1', agent_id: 'a1', status: 'ISSUED', payment_status: 'PAID', commission_amount: 500_000, commission_credited_at: null };
const world = (order = {}, commissions: Record<string, unknown>[] = []) => fakeDb({
  sp_users: [{ id: 'a1', role: 'AGENT' }],
  sp_policy_orders: [{ ...ORDER, ...order }],
  sp_commissions: commissions,
});
const PENDING = { id: 'c1', order_id: 'o1', agent_id: 'a1', status: 'PENDING', commission_amount: 500_000 };
const create = (db: any, amount: number, caller = FIN) =>
  handleAdminAction('admin_create_commission', fakeCtx(db, caller, { agent_id: 'a1', order_id: 'o1', order_number: 'SP-1', commission_amount: amount }));
const pay = (db: any, caller = FIN, status = 'PAID') =>
  handleAdminAction('admin_update_commission', fakeCtx(db, caller, { commission_id: 'c1', status }));

describe('membuat komisi', () => {
  it('ditolak bila melebihi komisi order', async () => {
    const db = world();
    const res = await create(db, 500_001);
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('COMMISSION_EXCEEDS_ORDER');
    expect(db.tables.sp_commissions).toEqual([]);
  });

  it('order tanpa komisi tidak bisa diberi komisi', async () => {
    expect((await create(world({ commission_amount: null }), 1)).status).toBe(400);
  });

  it('sampai sebesar komisi order boleh, dan pembuatnya dicatat', async () => {
    const db = world();
    expect((await create(db, 500_000)).status).toBe(200);
    expect(db.tables.sp_insurer_activity_log[0]).toMatchObject({
      action: 'COMMISSION_CREATED', order_id: 'o1', details: { actor_id: 'fin-1', agent_id: 'a1' },
    });
  });

  it('bila pembuat tidak bisa dicatat, komisi dibatalkan', async () => {
    const db = world();
    db.errors.sp_insurer_activity_log = { message: 'down' };
    expect((await create(db, 500_000)).status).toBe(500);
    expect(db.tables.sp_commissions[0].status).toBe('CANCELLED');
  });
});

describe('menandai komisi dibayar', () => {
  // Meniru trigger sp_orders_payment_lifecycle: setiap UPDATE pada order.
  const live = (order = {}, commission: Record<string, unknown> | null = {}, settle: 'ok' | 'gagal' | 'mati' = 'ok') => {
    const db = world(order, commission ? [{ ...PENDING, ...commission }] : []);
    db.tables.sp_admin_notifications = [];
    db.tables.sp_wallet_transactions = [];
    const trigger = { mode: settle };
    const row = db.tables.sp_policy_orders[0];
    let at: unknown = null;
    Object.defineProperty(row, 'updated_at', { enumerable: true, get: () => at, set: (v) => {
      at = v;
      if (row.status !== 'ISSUED' || row.payment_status !== 'PAID' || row.commission_credited_at || trigger.mode === 'mati') return;
      if (trigger.mode === 'gagal') { db.tables.sp_admin_notifications.push({ type: 'COMMISSION_SETTLE_FAILED', order_id: row.id, metadata: { sqlstate: '57014' } }); return; }
      db.tables.sp_wallet_transactions.push({ id: 't', agent_id: 'a1', type: 'COMMISSION_CREDIT', reference_id: row.id });
      db.tables.sp_commissions.filter((c) => c.status === 'PENDING').slice(0, 1).forEach((c) => { c.status = 'PAID'; });
      row.commission_credited_at = 'trigger';
    } });
    return { db, trigger };
  };

  it.each([
    ['belum terbit', { status: 'APPROVED' }, 'belum terbit'],
    ['belum dibayar', { payment_status: 'UNPAID' }, 'belum lunas'],
  ])('ditolak bila order %s, dengan alasannya', async (_n, order, reason) => {
    const { db } = live(order);
    db.tables.sp_payments = [{ id: 'p', order_id: 'o1', status: 'PAID' }];
    const res = await pay(db, { id: 'm', role: 'MASTER_ADMIN' });
    expect(res).toMatchObject({ status: 409, body: { code: 'ORDER_NOT_SETTLED' } });
    expect(res.body.error).toContain(reason);
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
    expect(db.tables.sp_policy_orders[0].updated_at).toBeNull();
  });

  it('tanpa order: diarahkan ke Kredit Manual', async () => {
    expect((await pay(live({}, { order_id: null }).db)).status).toBe(409);
  });

  it('hanya menyentuh order; trigger yang mencairkan', async () => {
    const { db } = live();
    const res = await pay(db);
    expect(res).toMatchObject({ status: 200, body: { already_credited: false, data: { status: 'PAID' } } });
    expect(db.rpcCalls).toEqual([]);
    expect(db.tables.sp_policy_orders[0].commission_credited_at).toBe('trigger');
    expect(await pay(db)).toMatchObject({ status: 200, body: { already_credited: true } });
    expect(db.tables.sp_wallet_transactions).toHaveLength(1);
  });

  it('dua pilihan bersamaan tetap satu pencairan', async () => {
    const { db } = live();
    const all = await Promise.all([pay(db), pay(db, FIN2)]);
    expect(all.map((r: any) => r.status)).toEqual([200, 200]);
    expect(db.tables.sp_wallet_transactions).toHaveLength(1);
  });

  it('pencairan yang gagal dilaporkan dengan penyebabnya dan bisa diulang', async () => {
    const { db, trigger } = live({}, {}, 'gagal');
    const res = await pay(db);
    expect(res).toMatchObject({ status: 500, body: { code: 'COMMISSION_SETTLE_FAILED' } });
    expect(res.body.error).toContain('57014');
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
    expect(db.tables.sp_policy_orders[0].commission_credited_at).toBeNull();
    trigger.mode = 'ok';
    expect((await pay(db)).status).toBe(200);
  });

  it('trigger tidak aktif: tidak pernah melaporkan sudah dibayar', async () => {
    const { db } = live({}, {}, 'mati');
    expect(await pay(db)).toMatchObject({ status: 503, body: { code: 'SETTLEMENT_NOT_READY' } });
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
  });

  it('dompet sudah dikredit jalur lama: baris dirapikan, order tidak disentuh', async () => {
    const { db } = live();
    db.tables.sp_wallet_transactions = [{ id: 't', agent_id: 'a1', type: 'COMMISSION_CREDIT', reference_id: 'c1' }];
    expect(await pay(db)).toMatchObject({ status: 200, body: { already_credited: true } });
    expect(db.tables.sp_commissions[0].status).toBe('PAID');
    expect(db.tables.sp_policy_orders[0].updated_at).toBeNull();
  });

  it('order selesai dicairkan tanpa jejak kredit untuk baris ini: tidak mengaku dibayar', async () => {
    const { db } = live({ commission_credited_at: '2026-12-24T00:00:00Z' });
    expect(await pay(db)).toMatchObject({ status: 409, body: { code: 'COMMISSION_ROW_NOT_SETTLED' } });
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
  });

  it('komisi yang sudah dibayar tidak bisa dimundurkan', async () => {
    const { db } = live({}, { status: 'PAID' });
    for (const s of ['PENDING', 'CANCELLED']) expect((await pay(db, FIN, s)).status).toBe(409);
  });

  it('gagal membaca komisi bukan "tidak ditemukan"', async () => {
    const { db } = live();
    db.errors.sp_commissions = { message: 'down' };
    expect((await pay(db)).status).not.toBe(404);
  });
});

describe('menyetujui penarikan', () => {
  const wd = { id: 'w1', agent_id: 'a1', amount: 400_000, status: 'PENDING_L1' };
  const approve = (db: any, caller: { id: string; role: string }) =>
    handleWalletAction('admin_approve_withdrawal', fakeCtx(db, caller, { withdrawal_id: 'w1' }));

  it('pembuat komisi ditolak, orang lain boleh', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    await create(db, 500_000);
    const res = await approve(db, FIN);
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('FOUR_EYES');
    expect((await approve(db, FIN2)).status).toBe(200);
  });

  it('menerbitkan polis tidak menghalangi, walau log lama mencatat admin_create_commission', async () => {
    const db = world({}, [{ ...PENDING }]);
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_activity_log = [{ actor_id: 'fin-1', action: 'admin_create_commission', status: 'OK', detail: 'order_number=SP-1; agent_id=a1' }];
    expect((await create(db, 500_000)).body.already_recorded).toBe(true);
    expect((await approve(db, FIN)).status).toBe(200);
  });

  it.each(['requested_by', 'decided_by'])('kredit manual: %s tidak boleh menyetujui penarikannya', async (who) => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_manual_commission_requests = [{ agent_id: 'a1', status: 'APPLIED', requested_by: 'x', decided_by: 'y', [who]: 'fin-1' }];
    expect((await approve(db, FIN)).body.code).toBe('FOUR_EYES');
    expect((await approve(db, FIN2)).status).toBe(200);
  });

  it('kredit manual yang ditolak atau untuk agen lain tidak menghalangi', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_manual_commission_requests = [
      { agent_id: 'a1', status: 'REJECTED', requested_by: 'fin-1', decided_by: 'y' },
      { agent_id: 'lain', status: 'APPLIED', requested_by: 'fin-1', decided_by: 'y' },
    ];
    expect((await approve(db, FIN)).status).toBe(200);
  });

  it('MASTER_ADMIN tidak dikecualikan, komisi agen lain tidak menghalangi', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_insurer_activity_log = [{ action: 'COMMISSION_CREATED', details: { actor_id: 'm', agent_id: 'a1' } }, { action: 'COMMISSION_CREATED', details: { actor_id: 'fin-1', agent_id: 'lain' } }];
    expect((await approve(db, { id: 'm', role: 'MASTER_ADMIN' })).status).toBe(403);
    expect((await approve(db, FIN)).status).toBe(200);
  });

  it.each(['sp_insurer_activity_log', 'sp_manual_commission_requests'])('gagal membaca %s berarti tidak disetujui', async (table) => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.errors[table] = { message: 'down' };
    expect((await approve(db, FIN)).status).toBe(503);
    expect(db.tables.sp_withdrawals[0].status).toBe('PENDING_L1');
  });
});

describe('koin', () => {
  it.each([[{ order_id: 'o1' }, 409, 'ORDER_COINS_AUTOMATIC'], [{}, 400, 'USE_MANUAL_CREDIT']])('award_coins tidak memberi koin (%o)', async (extra, status, code) => {
    const db = world();
    const res = await handleWalletAction('award_coins', fakeCtx(db, FIN, { agent_id: 'a1', coins: 50, ...extra }));
    expect(res).toMatchObject({ status, body: { code } });
    expect(db.tables.sp_coin_ledger).toBeUndefined();
  });
});
