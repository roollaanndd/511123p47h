// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decideManualTransfer, recordManualTransfer, type ManualTransferDeps } from '../../../supabase/functions/_shared/payments/manualTransfer';
import { fakeHarness } from './fakeProvider';
import { world } from './providerContract';

const MAKER = { id: 'fin-1', ownerIds: ['fin-1'] };
const CHECKER = { id: 'fin-2', ownerIds: ['fin-2'] };
const PREMIUM = 5_360_000;

beforeEach(() => { for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

function setup(order = {}, enabled = 'on') {
  const h = fakeHarness();
  const w = world(h, { status: 'ISSUED', ...order });
  const deps: ManualTransferDeps = {
    ...w.deps,
    read: async (n) => (n === 'MANUAL_TRANSFER_ENABLED' ? enabled : ''),
    proofExists: async (p) => p === 'SP-TEST-0001/bukti.jpg',
  };
  const input = { order_id: w.order.id, amount: PREMIUM, transfer_date: '2026-12-23', bank_reference: 'TRF 001234', proof_path: 'SP-TEST-0001/bukti.jpg' };
  return {
    ...w, h, deps, input,
    record: (o = {}, actor = MAKER) => recordManualTransfer(deps, actor, { ...input, ...o }),
    decide: (id: string, approve = true, actor = CHECKER, note = '') => decideManualTransfer(deps, actor, { transfer_id: id, approve, note }),
  };
}
const idOf = (r: any): string => r.data.id;

describe('transfer manual', () => {
  it('mati secara bawaan: 503 dan tidak ada yang tersimpan', async () => {
    const w = setup({}, '');
    expect(await w.record()).toMatchObject({ ok: false, status: 503, code: 'MANUAL_TRANSFER_NOT_AVAILABLE' });
    expect(await w.decide('x')).toMatchObject({ status: 503 });
    expect(w.db.rows('sp_manual_transfers')).toHaveLength(0);
  });

  it('dicatat satu orang, disetujui orang lain, lalu melunasi lewat jalur yang sama; komisi sekali', async () => {
    const w = setup();
    const id = idOf(await w.record());
    expect(w.order.payment_status).toBe('UNPAID');
    expect(await w.decide(id)).toMatchObject({ ok: true, data: { status: 'APPROVED', result: { outcome: 'APPLIED', settlement: 'SETTLED' } } });
    expect(w.order.payment_status).toBe('PAID');
    expect(w.payments()[0]).toMatchObject({ provider: 'manual_transfer', status: 'PAID', amount: PREMIUM });
    expect(w.db.walletCredits).toHaveLength(1);
    expect(await w.decide(id)).toMatchObject({ ok: true, data: { result: { outcome: 'ALREADY_APPLIED' } } });
    expect(w.db.walletCredits).toHaveLength(1);
  });

  it('pencatat tidak bisa menyetujui sendiri', async () => {
    const w = setup();
    const id = idOf(await w.record());
    expect(await w.decide(id, true, MAKER)).toMatchObject({ ok: false, status: 403, code: 'SAME_PERSON' });
    expect(w.order.payment_status).toBe('UNPAID');
  });

  it('Finance yang juga pemilik order tidak bisa mencatat atau menyetujui', async () => {
    const agent = { id: 'agent-1', ownerIds: ['agent-1'] };
    const w = setup();
    expect(await w.record({}, agent)).toMatchObject({ code: 'OWN_ORDER' });
    const id = idOf(await w.record());
    expect(await w.decide(id, true, agent)).toMatchObject({ code: 'OWN_ORDER' });
  });

  it('menolak nominal, tanggal, referensi atau bukti yang tidak sah', async () => {
    const w = setup();
    for (const amount of [PREMIUM - 1, PREMIUM + 1, 'abc', null]) expect(await w.record({ amount })).toMatchObject({ code: 'AMOUNT_MISMATCH' });
    for (const transfer_date of ['2026-12-25', '2026-08-01', 'kemarin', '']) expect(await w.record({ transfer_date })).toMatchObject({ code: 'DATE_INVALID' });
    for (const bank_reference of ['', 'abc', '<b>1234</b>']) expect(await w.record({ bank_reference })).toMatchObject({ code: 'REFERENCE_INVALID' });
    for (const proof_path of ['', 'SP-LAIN/bukti.jpg', 'SP-TEST-0001/../x.jpg', 'SP-TEST-0001/hilang.jpg']) expect(await w.record({ proof_path })).toMatchObject({ code: 'PROOF_REQUIRED' });
    expect(w.db.rows('sp_manual_transfers')).toHaveLength(0);
  });

  it('satu referensi bank hanya sekali, dan bisa dipakai lagi setelah ditolak', async () => {
    const w = setup();
    const id = idOf(await w.record());
    expect(await w.record({ bank_reference: 'trf 001234' })).toMatchObject({ code: 'ALREADY_RECORDED' });
    expect(await w.decide(id, false)).toMatchObject({ code: 'NOTE_REQUIRED' });
    expect(await w.decide(id, false, CHECKER, 'Bukti tidak terbaca')).toMatchObject({ data: { status: 'REJECTED', result: null } });
    expect(w.order.payment_status).toBe('UNPAID');
    expect(await w.decide(id)).toMatchObject({ code: 'ALREADY_DECIDED' });
    expect((await w.record()).ok).toBe(true);
  });

  it('order yang lunas atau batal tidak bisa dicatat', async () => {
    expect(await setup({ payment_status: 'PAID' }).record()).toMatchObject({ code: 'ALREADY_PAID' });
    expect(await setup({ status: 'CANCELLED' }).record()).toMatchObject({ code: 'NOT_PAYABLE' });
  });

  it('proses terputus setelah disetujui: menyetujui lagi menyelesaikannya', async () => {
    const w = setup();
    const id = idOf(await w.record());
    w.db.failOnce.add('update:sp_policy_orders');
    await expect(w.decide(id)).rejects.toThrow();
    expect(w.order.payment_status).toBe('UNPAID');
    expect((await w.decide(id)).ok).toBe(true);
    expect(w.order.payment_status).toBe('PAID');
    expect(w.payments()).toHaveLength(1);
  });

  it('nasabah membayar online dan transfer sekaligus: satu melunasi, satu menjadi tugas refund', async () => {
    const w = setup();
    const bill = await w.openBill();
    const id = idOf(await w.record());
    expect((await w.decide(id)).ok).toBe(true);
    await w.send(w.h.notify(bill.external_id));
    expect(w.refunds().map((r) => r.reason_code)).toEqual(['DUPLICATE_PAYMENT']);
    expect(w.db.walletCredits).toHaveLength(1);
  });
});
