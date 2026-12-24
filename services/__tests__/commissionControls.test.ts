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
  it.each([
    ['belum terbit', { status: 'APPROVED' }],
    ['belum dibayar', { payment_status: 'UNPAID' }],
  ])('ditolak bila order %s', async (_n, order) => {
    const db = world(order, [{ ...PENDING }]);
    const res = await pay(db, { id: 'm', role: 'MASTER_ADMIN' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('ORDER_NOT_SETTLED');
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
    expect(db.rpcCalls).toEqual([]);
  });

  it('pembayaran yang tercatat di sp_payments juga dihitung lunas', async () => {
    const db = world({ payment_status: 'UNPAID' }, [{ ...PENDING }]);
    db.tables.sp_payments = [{ id: 'p', order_id: 'o1', status: 'PAID' }];
    expect((await pay(db)).status).toBe(200);
  });

  it('ditolak bila nominal baris melebihi komisi order, atau tanpa order', async () => {
    expect((await pay(world({}, [{ ...PENDING, commission_amount: 900_000 }]))).status).toBe(409);
    expect((await pay(world({}, [{ ...PENDING, order_id: null }]))).status).toBe(409);
  });

  it('mengkredit sekali dan menandai order, supaya trigger produksi tidak mengkredit lagi', async () => {
    const db = world({}, [{ ...PENDING }]);
    expect((await pay(db)).status).toBe(200);
    expect(db.rpcCalls.map(r => r.fn)).toEqual(['credit_agent_wallet']);
    expect(db.tables.sp_policy_orders[0].commission_credited_at).toBeTruthy();
    await pay(db);
    expect(db.rpcCalls).toHaveLength(1);
  });

  it('dua klik bersamaan hanya mengkredit sekali', async () => {
    const db = world({}, [{ ...PENDING }]);
    await Promise.all([pay(db), pay(db, FIN2)]);
    expect(db.rpcCalls).toHaveLength(1);
  });

  it('order yang sudah diselesaikan trigger hanya ditandai, tidak dikredit', async () => {
    const db = world({ commission_credited_at: '2026-12-24T00:00:00Z' }, [{ ...PENDING }]);
    const res = await pay(db);
    expect(res.body.already_credited).toBe(true);
    expect(db.tables.sp_commissions[0].status).toBe('PAID');
    expect(db.rpcCalls).toEqual([]);
  });

  it('kredit yang gagal dilaporkan dan bisa diulang', async () => {
    const db = world({}, [{ ...PENDING }]);
    db.errors['rpc:credit_agent_wallet'] = { message: 'down' };
    expect((await pay(db)).status).toBe(500);
    expect(db.tables.sp_commissions[0].status).toBe('PENDING');
    expect(db.tables.sp_policy_orders[0].commission_credited_at).toBeNull();
    delete db.errors['rpc:credit_agent_wallet'];
    expect((await pay(db)).status).toBe(200);
    expect(db.rpcCalls).toHaveLength(1);
  });

  it('komisi yang sudah dibayar tidak bisa dimundurkan untuk dikredit lagi', async () => {
    const db = world({}, [{ ...PENDING, status: 'PAID' }]);
    for (const s of ['PENDING', 'CANCELLED']) expect((await pay(db, FIN, s)).status).toBe(409);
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

  it('komisi yang dibuat sebelum aturan ini dikenali dari jejak aktivitas', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_activity_log = [{ actor_id: 'fin-1', action: 'admin_create_commission', status: 'OK', detail: 'order_number=SP-1; agent_id=a1' }];
    expect((await approve(db, FIN)).status).toBe(403);
  });

  it('MASTER_ADMIN tidak dikecualikan, komisi agen lain tidak menghalangi', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.tables.sp_insurer_activity_log = [{ action: 'COMMISSION_CREATED', details: { actor_id: 'm', agent_id: 'a1' } }, { action: 'COMMISSION_CREATED', details: { actor_id: 'fin-1', agent_id: 'lain' } }];
    expect((await approve(db, { id: 'm', role: 'MASTER_ADMIN' })).status).toBe(403);
    expect((await approve(db, FIN)).status).toBe(200);
  });

  it('gagal membaca catatan berarti tidak disetujui', async () => {
    const db = world();
    db.tables.sp_withdrawals = [{ ...wd }];
    db.errors.sp_insurer_activity_log = { message: 'down' };
    expect((await approve(db, FIN)).status).toBe(503);
    expect(db.tables.sp_withdrawals[0].status).toBe('PENDING_L1');
  });
});
