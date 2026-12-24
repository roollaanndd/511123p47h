// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyVerifiedPayment } from '../../../supabase/functions/_shared/payments/apply';
import { createOrReuseBill } from '../../../supabase/functions/_shared/payments/bills';
import { assessBatchPayable, assessOrderPayable } from '../../../supabase/functions/_shared/payments/payable';
import {
  manualTransferEnabled, payoutAvailable, resolveOnlinePayment, settingReader,
} from '../../../supabase/functions/_shared/payments/settings';
import { handleProviderNotification } from '../../../supabase/functions/_shared/payments/notification';
import { fakeHarness } from './fakeProvider';
import { world, type ProviderHarness } from './providerContract';
import { MemoryDb } from './memoryDb';

let h: ProviderHarness;
beforeEach(() => {
  h = fakeHarness();
  for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

describe('sakelar server', () => {
  const registry = () => ({ fake: { code: 'fake', load: async () => h.provider } });
  const online = (secrets: Record<string, string>, opts = {}, reg = registry()) => {
    const db = new MemoryDb({ secrets, ...opts });
    return resolveOnlinePayment(db, settingReader(db), reg);
  };

  it('bawaannya mati, dan "off" mematikan', async () => {
    expect(await online({})).toEqual({ online: false, reason: 'OFF' });
    expect(await online({ PAYMENT_PROVIDER: 'off' })).toEqual({ online: false, reason: 'OFF' });
  });

  it('nama gateway yang tidak terdaftar tetap mati, termasuk nama properti bawaan objek', async () => {
    for (const code of ['doku', 'xendit', 'constructor', 'toString']) {
      expect(await online({ PAYMENT_PROVIDER: code })).toEqual({ online: false, reason: 'NOT_REGISTERED' });
    }
  });

  it('hidup hanya bila terdaftar, kunci lengkap, dan trigger pencairan aktif', async () => {
    const on = { PAYMENT_PROVIDER: 'fake' };
    expect((await online(on)).online).toBe(true);
    expect(await online(on, {}, { fake: { code: 'fake', load: async () => null as never } })).toEqual({ online: false, reason: 'NOT_CONFIGURED' });
    expect(await online(on, { settlementTrigger: false })).toEqual({ online: false, reason: 'SETTLEMENT_NOT_READY' });
    expect(await online(on, { readinessRpc: false })).toEqual({ online: false, reason: 'SETTLEMENT_NOT_READY' });
  });

  it('saat mati: 503 PAYMENT_NOT_AVAILABLE, gateway dan database tidak disentuh', async () => {
    const db = new MemoryDb();
    const from = vi.spyOn(db, 'from');
    const r = await createOrReuseBill({ db, appUrl: 'https://a', functionsUrl: 'https://b' }, { kind: 'order', id: 'x' });
    expect(r).toMatchObject({ ok: false, status: 503, code: 'PAYMENT_NOT_AVAILABLE' });
    expect(from).not.toHaveBeenCalled();
    expect(h.calls).toBe(0);
  });

  it('notifikasi untuk gateway yang belum aktif dijawab 503 tanpa menulis apa pun', async () => {
    const db = new MemoryDb({ secrets: { XENDIT_SECRET_KEY: 'a', XENDIT_WEBHOOK_TOKEN: 'b' } });
    const from = vi.spyOn(db, 'from');
    const r = await handleProviderNotification('xendit', { headers: new Headers({ 'x-callback-token': 'b' }), rawBody: '{}', path: '/' }, { db });
    expect(r.status).toBe(503);
    expect(from).not.toHaveBeenCalled();
  });

  it('transfer manual dan pencairan punya sakelar sendiri, bawaannya mati', async () => {
    const read = (o: Record<string, string>) => async (n: string) => o[n] ?? '';
    expect(await manualTransferEnabled(read({}))).toBe(false);
    expect(await manualTransferEnabled(read({ PAYMENT_PROVIDER: 'fake' }))).toBe(false);
    expect(await manualTransferEnabled(read({ MANUAL_TRANSFER_ENABLED: 'on' }))).toBe(true);
    expect(await payoutAvailable(read({ PAYOUT_PROVIDER: 'doku' }), 'doku')).toBe(false);
    expect(await payoutAvailable(read({ PAYOUT_PROVIDER: 'doku' }), 'doku', ['doku'])).toBe(true);
    expect(await payoutAvailable(read({}), 'doku', ['doku'])).toBe(false);
  });
});

describe('aturan bisa ditagih (F2)', () => {
  const order = (o: Record<string, unknown> = {}) => ({ id: 'o', status: 'SUBMITTED', payment_status: 'UNPAID', total_premium: 100_000, vehicle_details: {}, ...o });
  const code = async (o: Record<string, unknown>) => { const r = await assessOrderPayable(order(o)); return r.ok === false ? r.code : 'OK'; };

  it('tidak bergantung pada tahap review', async () => {
    for (const status of ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED']) expect(await code({ status })).toBe('OK');
  });

  it('menolak yang lunas, tutup, tidak dikenal, atau nominalnya tidak sah', async () => {
    expect(await code({ payment_status: 'PAID' })).toBe('ALREADY_PAID');
    for (const status of ['CANCELLED', 'REJECTED', 'STATUS_BARU', null]) expect(await code({ status })).toBe('NOT_PAYABLE');
    expect(await code({ deleted_at: '2026-01-01' })).toBe('NOT_FOUND');
    for (const total_premium of [0, -5, 999, null, 'abc']) expect(await code({ total_premium })).toBe('AMOUNT_INVALID');
  });

  it('gerbang persetujuan SPPA tetap berlaku di semua tahap', async () => {
    const vehicle_details = { declarations: { a: true } };
    for (const status of ['SUBMITTED', 'APPROVED', 'ISSUED']) expect(await code({ status, vehicle_details })).toBe('SPPA_CONSENT_REQUIRED');
  });

  it('batch: hanya SUBMITTED dan INVOICED', () => {
    const c = (status: string) => { const r = assessBatchPayable({ status, total_amount: 5_000 }); return r.ok === false ? r.code : 'OK'; };
    expect(['SUBMITTED', 'INVOICED', 'PAID', 'ISSUED', 'CANCELLED', 'DRAFT'].map(c)).toEqual(['OK', 'OK', 'ALREADY_PAID', 'ALREADY_PAID', 'NOT_PAYABLE', 'NOT_PAYABLE']);
  });
});

describe('satu tagihan, satu pelunasan', () => {
  it('dua permintaan bersamaan tidak membuat dua tagihan', async () => {
    const w = world(h);
    const r = await Promise.all([w.bill(), w.bill()]);
    expect(r.filter((x) => x.ok)).toHaveLength(1);
    expect(r.find((x) => !x.ok)).toMatchObject({ status: 409, code: 'BILL_IN_PROGRESS' });
    expect(h.bills.size).toBe(1);
  });

  it('dua tagihan yang sama-sama dibayar: satu melunasi, satu menjadi tugas refund, komisi sekali', async () => {
    const w = world(h, { status: 'ISSUED' });
    const first = await w.openBill();
    w.clock.now = new Date(w.clock.now.getTime() + 25 * 3_600_000);
    const second = await w.openBill();
    await Promise.all([w.send(h.notify(first.external_id)), w.send(h.notify(second.external_id))]);
    await w.send(h.notify(first.external_id));
    await w.send(h.notify(second.external_id));
    expect(w.payments().filter((p) => p.applied_at)).toHaveLength(1);
    expect(w.payments().every((p) => p.status === 'PAID')).toBe(true);
    expect(w.refunds().map((r) => r.reason_code)).toEqual(['DUPLICATE_PAYMENT']);
    expect(w.db.walletCredits).toHaveLength(1);
    expect(w.paidEvents).toHaveLength(1);
  });

  it('premi berubah setelah tagihan dibuat: tagihan lama tidak dipakai dan tidak melunasi', async () => {
    const w = world(h);
    const old = await w.openBill();
    w.order.total_premium = 6_000_000;
    const next = await w.openBill();
    expect(next.external_id).not.toBe(old.external_id);
    await w.send(h.notify(old.external_id));
    expect(w.order.payment_status).toBe('UNPAID');
    expect(w.refunds()[0].reason_code).toBe('AMOUNT_MISMATCH');
    await w.send(h.notify(next.external_id));
    expect(w.order.payment_status).toBe('PAID');
  });

  it('mata uang selain IDR atau nominal tak terbaca tidak pernah melunasi', async () => {
    for (const bad of [{ currency: 'USD' }, { amount: null }, { amount: Number.NaN }, { currency: null }]) {
      const w = world(h);
      const bill = await w.openBill();
      const r = await applyVerifiedPayment(w.deps, {
        provider: 'fake', externalId: bill.external_id, amount: 5_360_000, currency: 'IDR', method: null, paidAt: null, ...bad,
      });
      expect(r).toEqual({ outcome: 'REFUND_TASK', reason: 'AMOUNT_MISMATCH' });
      expect(w.order.payment_status).toBe('UNPAID');
    }
  });

  it('nomor tagihan milik gateway lain atau tidak dikenal hanya memberi tahu admin', async () => {
    const w = world(h);
    const bill = await w.openBill();
    const p = { amount: 5_360_000, currency: 'IDR', method: null, paidAt: null };
    expect(await applyVerifiedPayment(w.deps, { ...p, provider: 'lain', externalId: bill.external_id })).toEqual({ outcome: 'UNKNOWN_BILL' });
    expect(await applyVerifiedPayment(w.deps, { ...p, provider: 'fake', externalId: 'X' })).toEqual({ outcome: 'UNKNOWN_BILL' });
    expect(w.order.payment_status).toBe('UNPAID');
    expect(w.notices('PAYMENT_UNKNOWN_BILL')).toHaveLength(2);
    // Gateway mengirim ulang: satu kabar per nomor tagihan.
    await applyVerifiedPayment(w.deps, { ...p, provider: 'fake', externalId: 'X' });
    expect(w.notices('PAYMENT_UNKNOWN_BILL')).toHaveLength(2);
  });

  it('order dibatalkan tepat di antara klaim dan pelunasan: refund, bukan lunas', async () => {
    const w = world(h);
    const bill = await w.openBill();
    const from = w.db.from.bind(w.db);
    vi.spyOn(w.db, 'from').mockImplementation((t) => {
      if (t === 'sp_policy_orders' && w.payments()[0].status === 'PAID') w.order.status = 'CANCELLED';
      return from(t);
    });
    await w.send(h.notify(bill.external_id));
    expect(w.order).toMatchObject({ status: 'CANCELLED', payment_status: 'UNPAID' });
    expect(w.refunds()[0].reason_code).toBe('PAID_AFTER_CANCEL');
  });

  it('kabar yang gagal terkirim tidak membatalkan pembayaran', async () => {
    const w = world(h);
    w.deps.onPaid = async () => { throw new Error('email mati'); };
    const bill = await w.openBill();
    expect((await w.send(h.notify(bill.external_id))).status).toBe(200);
    expect(w.order.payment_status).toBe('PAID');
  });
});

describe('pencairan komisi hanya oleh trigger database', () => {
  it('trigger tidak ada: pembayaran tercatat, admin diberi tahu, dan TIDAK ada kredit cadangan', async () => {
    const w = world(h, { status: 'ISSUED' }, { settlementTrigger: false });
    const bill = await w.openBill();
    await w.send(h.notify(bill.external_id));
    expect(w.order).toMatchObject({ payment_status: 'PAID', commission_credited_at: null });
    expect(w.notices('SETTLEMENT_NOT_RUN')).toHaveLength(1);
    expect(w.db.walletCredits).toHaveLength(0);
    expect(w.db.rpcCalls).toEqual([]);
    expect(w.db.rows('sp_commissions')).toHaveLength(0);
  });

  it('order belum terbit dan trigger tidak ada: sudah diperingatkan sejak pembayaran', async () => {
    const w = world(h, { status: 'SUBMITTED' }, { settlementTrigger: false });
    const bill = await w.openBill();
    await w.send(h.notify(bill.external_id));
    expect(w.notices('SETTLEMENT_NOT_RUN')).toHaveLength(1);
  });

  it('trigger ada: tidak ada peringatan palsu', async () => {
    for (const status of ['SUBMITTED', 'ISSUED']) {
      const w = world(h, { status });
      const bill = await w.openBill();
      await w.send(h.notify(bill.external_id));
      expect(w.notices('SETTLEMENT_NOT_RUN')).toHaveLength(0);
    }
  });
});

describe('batch B2B lewat jalur yang sama', () => {
  it('SUBMITTED ke INVOICED ke PAID, unit READY, tanpa komisi', async () => {
    const w = world(h);
    const batch = w.db.seed('sp_b2b_batches', { batch_number: 'B2B-1', client_id: 'c', company_name: 'PT Uji', item_count: 2, total_amount: 9_000_000, status: 'SUBMITTED' });
    const items = [1, 2].map(() => w.db.seed('sp_b2b_batch_items', { batch_id: batch.id, status: 'PENDING' }));
    const r = await createOrReuseBill(w.deps, { kind: 'batch', id: batch.id });
    expect(r.ok).toBe(true);
    expect(batch.status).toBe('INVOICED');
    const raw = h.notify(r.ok ? r.bill.external_id : '');
    await w.send(raw);
    await w.send(raw);
    expect(batch.status).toBe('PAID');
    expect(items.map((i) => i.status)).toEqual(['READY', 'READY']);
    expect(w.paidEvents).toEqual([batch.id]);
    expect(w.db.walletCredits).toHaveLength(0);
  });

  it('batch yang dibatalkan tidak hidup lagi karena pembayaran terlambat', async () => {
    const w = world(h);
    const batch = w.db.seed('sp_b2b_batches', { batch_number: 'B2B-2', client_id: 'c', item_count: 1, total_amount: 9_000_000, status: 'SUBMITTED' });
    const r = await createOrReuseBill(w.deps, { kind: 'batch', id: batch.id });
    batch.status = 'CANCELLED';
    await w.send(h.notify(r.ok ? r.bill.external_id : ''));
    expect(batch.status).toBe('CANCELLED');
    expect(w.refunds()[0]).toMatchObject({ reason_code: 'PAID_AFTER_CANCEL', batch_id: batch.id });
  });
});
