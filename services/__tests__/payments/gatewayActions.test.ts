// @vitest-environment node
// F13 dan aksi pembayaran lewat modul gateway yang sebenarnya.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryDb } from './memoryDb';

vi.mock('../../../supabase/functions/_shared/emailNotify.ts', () => ({
  sendCatalogEmail: vi.fn(), firstName: (s: unknown) => String(s), dispatchPaymentEmails: vi.fn(), dispatchInsurerReviewEmail: vi.fn(),
}));
vi.mock('../../../supabase/functions/_shared/waNotify.ts', () => ({ dispatchAutomatedWhatsApp: vi.fn() }));
vi.stubGlobal('Deno', { env: { get: () => undefined } });
// Lewat variabel supaya tsc web tidak memeriksa modul Deno.
const GATEWAY = '../../../supabase/functions/data-gateway/actions/orders.ts';
const { handleOrdersAction } = await import(GATEWAY);
const LIVE_PROVIDERS = (await import('../../../supabase/functions/_shared/payments/registry')).LIVE_PROVIDERS as Record<string, unknown>;
const { fakeHarness } = await import('./fakeProvider');

const ID = '11111111-1111-4111-8111-111111111111';
beforeEach(() => { for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

function setup(order: Record<string, unknown> = {}) {
  const db = new MemoryDb();
  const row = db.seed('sp_policy_orders', { id: ID, order_number: 'SP-1', agent_id: 'a', client_id: null, status: 'UNDER_REVIEW', payment_status: 'UNPAID', total_premium: 5_000_000, vehicle_details: {}, ...order });
  const call = async (action: string, params: Record<string, unknown> = {}, who: 'agent' | 'other' | 'operator' | 'finance' | 'public' = 'agent') => {
    const id = { agent: 'a', other: 'b', operator: 'op', finance: 'f', public: '' }[who];
    const caller = {
      authId: id, ownerId: id, ownerIds: id ? [id] : [], email: '', spUser: id ? { id, role: who.toUpperCase(), name: 'Uji' } : null,
      role: who === 'public' ? null : who.toUpperCase(), isAdmin: who === 'operator' || who === 'finance', isCoreAdmin: false, isRateAdmin: false,
      isFinanceAdmin: who === 'finance', userMetadata: null, emailConfirmedAt: null,
    };
    const r = await handleOrdersAction(action, {
      db, params, caller, reqIp: null, reqUserAgent: null, sendTelegram: () => {}, logActivity: () => {}, checkRateLimit: async () => true, RESEND_KEY: '',
    } as never);
    return r as { status: number; body: any };
  };
  return { db, row, call };
}

describe('pembatalan order lunas (F13)', () => {
  it('agen atau nasabah tidak bisa membatalkan order yang sudah dibayar', async () => {
    const w = setup({ payment_status: 'PAID' });
    expect(await w.call('cancel_my_order', { order_id: ID })).toMatchObject({ status: 409, body: { code: 'ORDER_PAID' } });
    expect(w.row.status).toBe('UNDER_REVIEW');
  });

  it('order belum dibayar tetap bisa dibatalkan pemiliknya, tidak oleh orang lain', async () => {
    const w = setup();
    expect((await w.call('cancel_my_order', { order_id: ID }, 'other')).status).toBe(404);
    expect((await w.call('cancel_my_order', { order_id: ID })).status).toBe(200);
    expect(w.row.status).toBe('CANCELLED');
  });

  it('orang lain tidak bisa mengetahui order ini lunas', async () => {
    const w = setup({ payment_status: 'PAID' });
    expect((await w.call('cancel_my_order', { order_id: ID }, 'other')).status).toBe(404);
  });

  it('staf wajib menulis alasan, lalu tugas refund dibuat tanpa memindahkan uang', async () => {
    for (const status of ['CANCELLED', 'REJECTED']) {
      const w = setup({ payment_status: 'PAID' });
      expect(await w.call('admin_update_order', { order_id: ID, status }, 'operator')).toMatchObject({ status: 400, body: { code: 'REASON_REQUIRED' } });
      expect(w.row.status).toBe('UNDER_REVIEW');
      expect((await w.call('admin_update_order', { order_id: ID, status, reviewer_notes: 'Kendaraan sudah dijual nasabah' }, 'operator')).status).toBe(200);
      expect(w.row.status).toBe(status);
      expect(w.db.rows('sp_refund_tasks')).toHaveLength(1);
      expect(w.db.rows('sp_refund_tasks')[0]).toMatchObject({ reason_code: 'ORDER_CANCELLED', amount: 5_000_000, created_by: 'op', status: 'OPEN' });
      expect(w.db.rows('sp_admin_notifications').some((n) => n.type === 'REFUND_TASK')).toBe(true);
      expect(w.db.rpcCalls).toEqual([]);
    }
  });

  it('tugas refund gagal disimpan: order tidak dibatalkan', async () => {
    const w = setup({ payment_status: 'PAID' });
    w.db.failOnce.add('insert:sp_refund_tasks');
    expect((await w.call('admin_update_order', { order_id: ID, status: 'CANCELLED', reviewer_notes: 'Permintaan nasabah' }, 'operator')).status).toBe(503);
    expect(w.row.status).toBe('UNDER_REVIEW');
  });

  it('order belum dibayar tidak butuh alasan dan tidak membuat tugas refund', async () => {
    const w = setup();
    expect((await w.call('admin_update_order', { order_id: ID, status: 'REJECTED' }, 'operator')).status).toBe(200);
    expect(w.db.rows('sp_refund_tasks')).toHaveLength(0);
  });
});

describe('aksi pembayaran saat sakelar mati', () => {
  it('siapa pun bisa membaca ya/tidak, tanpa alasan atau nama gateway', async () => {
    expect(await setup().call('get_payment_availability', {}, 'public')).toEqual({ status: 200, body: { data: { online_payment: false } } });
  });

  it('membuat tagihan dan transfer manual dijawab 503', async () => {
    const w = setup();
    expect(await w.call('create_payment_bill', { order_id: ID })).toMatchObject({ status: 503, body: { code: 'PAYMENT_NOT_AVAILABLE' } });
    expect(await w.call('finance_record_manual_transfer', { order_id: ID }, 'finance')).toMatchObject({ status: 503, body: { code: 'MANUAL_TRANSFER_NOT_AVAILABLE' } });
    expect(w.db.rows('sp_payments')).toHaveLength(0);
  });

  it('tagihan yang terlanjur dibuka tetap bisa dicek setelah sakelar dimatikan', async () => {
    const h = fakeHarness();
    LIVE_PROVIDERS.fake = { code: 'fake', load: async () => h.provider };
    try {
      const w = setup();
      h.bills.set('B-1', { amount: 5_000_000, state: 'PAID' } as never);
      w.db.seed('sp_payments', { order_id: ID, external_id: 'B-1', provider: 'fake', amount: 5_000_000, status: 'PENDING', applied_at: null });
      w.db.seed('sp_payments', { order_id: ID, external_id: 'B-0', provider: 'dicabut', amount: 5_000_000, status: 'EXPIRED', applied_at: null });
      const r = await w.call('finance_check_payment_status', { order_id: ID }, 'finance');
      expect(r.status).toBe(200);
      expect(r.body.data).toEqual(expect.arrayContaining([
        { external_id: 'B-1', state: 'PAID' }, { external_id: 'B-0', state: 'PROVIDER_NOT_AVAILABLE' },
      ]));
      expect(w.row.payment_status).toBe('PAID');
      expect((await w.call('finance_check_payment_status', { batch_id: 'x' }, 'finance')).status).toBe(400);
    } finally { delete LIVE_PROVIDERS.fake; }
  });

  it('aksi Finance ditolak untuk operator dan agen', async () => {
    const w = setup();
    for (const action of ['finance_check_payment_status', 'finance_record_manual_transfer', 'finance_decide_manual_transfer', 'finance_list_manual_transfers', 'finance_list_refund_tasks', 'finance_resolve_refund_task']) {
      for (const who of ['agent', 'operator'] as const) expect((await w.call(action, {}, who)).status, `${action} ${who}`).toBe(403);
    }
  });

  it('tugas refund ditutup dengan catatan, satu kali', async () => {
    const w = setup();
    const task = w.db.seed('sp_refund_tasks', { id: '22222222-2222-4222-8222-222222222222', status: 'OPEN' });
    const params = { task_id: task.id, status: 'DONE' };
    expect((await w.call('finance_resolve_refund_task', params, 'finance')).status).toBe(400);
    expect((await w.call('finance_resolve_refund_task', { ...params, note: 'Transfer balik BCA 0099' }, 'finance')).status).toBe(200);
    expect(task).toMatchObject({ status: 'DONE', resolved_by: 'f' });
    expect((await w.call('finance_resolve_refund_task', { ...params, note: 'Transfer balik BCA 0099' }, 'finance')).status).toBe(404);
  });
});
