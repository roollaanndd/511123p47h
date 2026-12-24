// Uji kontrak yang WAJIB lulus untuk setiap adapter gateway sebelum
// didaftarkan di registry.ts. Harness mensimulasikan sisi gateway; skenario di
// bawah menjalankan inti pembayaran SurePath yang sebenarnya.
//
// Lulus di sini TIDAK menggantikan uji sandbox penyedia: harness dan adapter
// ditulis dari dokumentasi yang sama, jadi salah baca dokumentasi tidak akan
// ketahuan di sini.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createOrReuseBill, type BillDeps } from '../../../supabase/functions/_shared/payments/bills';
import { handleProviderNotification } from '../../../supabase/functions/_shared/payments/notification';
import type { BillState, CreateBillInput, PaymentProvider, RawNotification } from '../../../supabase/functions/_shared/payments/types';
import { MemoryDb } from './memoryDb';

export interface GatewayBill { amount: number; state: BillState; input: CreateBillInput }

export interface ProviderHarness {
  code: string;
  provider: PaymentProvider;
  /** Jumlah panggilan ke gateway. */
  calls: number;
  mode: 'ok' | 'timeout' | 'reject' | 'no-link';
  bills: Map<string, GatewayBill>;
  notify(externalId: string, n?: { state?: BillState; amount?: number; currency?: string; badSignature?: boolean }): RawNotification;
}

const PREMIUM = 5_360_000;
const COMMISSION = 1_000_000;

export function world(h: ProviderHarness, order: Record<string, unknown> = {}, dbOptions = {}) {
  const db = new MemoryDb(dbOptions);
  const row = db.seed('sp_policy_orders', {
    order_number: 'SP-TEST-0001', agent_id: 'agent-1', client_id: null, client_name: 'Nasabah Uji', client_phone: '081200000000',
    product_name: 'Asuransi Mobil', total_premium: PREMIUM, status: 'APPROVED', payment_status: 'UNPAID',
    commission_amount: COMMISSION, commission_credited_at: null, vehicle_details: {}, ...order,
  });
  const clock = { now: new Date('2026-12-24T02:00:00.000Z') };
  const paidEvents: string[] = [];
  const deps: BillDeps = {
    db,
    appUrl: 'https://myinsurepath.com',
    functionsUrl: 'https://project.supabase.co',
    resolve: async () => ({ online: true, provider: h.provider }),
    onPaid: async (e) => { paidEvents.push(e.target.id); },
    now: () => clock.now,
  };
  const registry = { [h.code]: { code: h.code, load: async () => h.provider } };
  return {
    db, deps, clock, paidEvents, order: row,
    bill: () => createOrReuseBill(deps, { kind: 'order', id: row.id }),
    async openBill() {
      const r = await createOrReuseBill(deps, { kind: 'order', id: row.id });
      if (r.ok === false) throw new Error(r.code);
      return r.bill;
    },
    send: (raw: RawNotification) => handleProviderNotification(h.code, raw, { ...deps, registry }),
    issue: () => db.from('sp_policy_orders').update({ status: 'ISSUED' }).eq('id', row.id),
    payments: () => db.rows('sp_payments'),
    refunds: () => db.rows('sp_refund_tasks'),
    notices: (type: string) => db.rows('sp_admin_notifications').filter((n) => n.type === type),
  };
}

export function runProviderContract(name: string, makeHarness: () => ProviderHarness): void {
  describe(`kontrak gateway: ${name}`, () => {
    let h: ProviderHarness;
    beforeEach(() => {
      h = makeHarness();
      for (const m of ['log', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation(() => {});
    });
    afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

    it('sukses: tagihan memakai nominal database, notifikasi melunasi order, komisi cair sekali saat terbit', async () => {
      const w = world(h);
      const bill = await w.openBill();
      const sent = h.bills.get(bill.external_id)!.input;
      expect(sent.amount).toBe(PREMIUM);
      expect(sent.notificationUrl).toBe(`https://project.supabase.co/functions/v1/${h.code}-webhook`);
      expect(bill.invoice_url).toMatch(/^https:\/\//);

      expect(await w.send(h.notify(bill.external_id))).toEqual({ status: 200, body: 'ok' });
      expect(w.order).toMatchObject({ payment_status: 'PAID', status: 'APPROVED' });
      expect(w.db.walletCredits).toHaveLength(0);
      await w.issue();
      expect(w.db.walletCredits).toEqual([{ agent_id: 'agent-1', order_id: w.order.id, amount: COMMISSION }]);
      expect(w.db.rpcCalls).toEqual([]);
      expect(w.paidEvents).toEqual([w.order.id]);
    });

    it('notifikasi ganda (berurutan dan bersamaan) hanya diproses sekali', async () => {
      const w = world(h, { status: 'ISSUED' });
      const bill = await w.openBill();
      const raw = h.notify(bill.external_id);
      const replies = await Promise.all([w.send(raw), w.send(raw), w.send(raw)]);
      replies.push(await w.send(raw));
      expect(replies.map((r) => r.status)).toEqual([200, 200, 200, 200]);
      expect(w.db.walletCredits).toHaveLength(1);
      expect(w.paidEvents).toHaveLength(1);
      expect(w.refunds()).toHaveLength(0);
    });

    it('tanda tangan salah ditolak 401 dan tidak mengubah apa pun', async () => {
      const w = world(h);
      const bill = await w.openBill();
      expect((await w.send(h.notify(bill.external_id, { badSignature: true }))).status).toBe(401);
      const tampered = h.notify(bill.external_id);
      if (h.code !== 'xendit') { // token Xendit tidak menandatangani isi
        expect((await w.send({ ...tampered, rawBody: tampered.rawBody.replace(String(PREMIUM), '1') })).status).toBe(401);
      }
      expect(w.payments()[0].status).toBe('PENDING');
      expect(w.order.payment_status).toBe('UNPAID');
    });

    it('nominal salah atau bayar sebagian tidak melunasi order dan menjadi tugas Finance', async () => {
      const w = world(h);
      const bill = await w.openBill();
      const partial = h.notify(bill.external_id, { amount: PREMIUM - 1 });
      expect((await w.send(partial)).status).toBe(200);
      await w.send(partial);
      expect(w.payments()[0]).toMatchObject({ status: 'AMOUNT_MISMATCH', paid_amount: PREMIUM - 1 });
      expect(w.order.payment_status).toBe('UNPAID');
      expect(w.refunds()).toHaveLength(1);
      expect(w.refunds()[0]).toMatchObject({ reason_code: 'AMOUNT_MISMATCH', amount: PREMIUM - 1 });
      expect(w.paidEvents).toHaveLength(0);
    });

    it('notifikasi terlambat setelah order dibatalkan: uang tercatat, order tetap batal, ada tugas refund', async () => {
      const w = world(h);
      const bill = await w.openBill();
      w.order.status = 'CANCELLED';
      const raw = h.notify(bill.external_id);
      expect((await w.send(raw)).status).toBe(200);
      await w.send(raw);
      expect(w.payments()[0].status).toBe('PAID');
      expect(w.order).toMatchObject({ status: 'CANCELLED', payment_status: 'UNPAID' });
      expect(w.refunds().map((r) => r.reason_code)).toEqual(['PAID_AFTER_CANCEL']);
      expect(w.db.walletCredits).toHaveLength(0);
    });

    it('tagihan yang masih berlaku dipakai ulang, yang habis diganti baru', async () => {
      const w = world(h);
      const first = await w.openBill();
      expect(await w.openBill()).toMatchObject({ external_id: first.external_id, reused: true });
      w.clock.now = new Date(w.clock.now.getTime() + 25 * 3_600_000);
      h.bills.get(first.external_id)!.state = 'EXPIRED';
      const second = await w.openBill();
      expect(second.external_id).not.toBe(first.external_id);
      expect(second.reused).toBe(false);
      expect(w.payments().map((p) => p.status)).toEqual(['EXPIRED', 'PENDING']);
    });

    it('tagihan habis yang ternyata sudah dibayar (notifikasi hilang) tidak menghasilkan tagihan kedua', async () => {
      const w = world(h);
      const first = await w.openBill();
      w.clock.now = new Date(w.clock.now.getTime() + 25 * 3_600_000);
      h.bills.get(first.external_id)!.state = 'PAID';
      expect(await w.bill()).toMatchObject({ ok: false, status: 409, code: 'ALREADY_PAID' });
      expect(w.order.payment_status).toBe('PAID');
      expect(w.payments()).toHaveLength(1);
    });

    it('timeout saat membuat tagihan: galat jujur, lalu boleh dicoba lagi', async () => {
      const w = world(h);
      h.mode = 'timeout';
      expect(await w.bill()).toMatchObject({ ok: false, status: 502, code: 'PROVIDER_TIMEOUT' });
      expect(w.payments()[0]).toMatchObject({ status: 'FAILED' });
      h.mode = 'ok';
      expect((await w.bill()).ok).toBe(true);
    });

    it('timeout saat memeriksa tagihan lama tidak membuat tagihan kedua', async () => {
      const w = world(h);
      await w.openBill();
      w.clock.now = new Date(w.clock.now.getTime() + 25 * 3_600_000);
      h.mode = 'timeout';
      expect(await w.bill()).toMatchObject({ ok: false, status: 502, code: 'PAYMENT_STATUS_UNKNOWN' });
      expect(w.payments()).toHaveLength(1);
    });

    it('gateway menolak atau tidak memberi tautan bayar: galat, bukan halaman sukses', async () => {
      const w = world(h);
      h.mode = 'no-link';
      const r = await w.bill();
      expect(r).toMatchObject({ ok: false, status: 502, code: 'PROVIDER_NO_PAYMENT_LINK' });
      expect(JSON.stringify(r)).not.toContain('/payment/success');
      h.mode = 'reject';
      expect(await w.bill()).toMatchObject({ ok: false, status: 502, code: 'PROVIDER_REJECTED' });
    });

    it('replay notifikasi lama setelah komisi cair tidak mencairkan lagi', async () => {
      const w = world(h);
      const bill = await w.openBill();
      const raw = h.notify(bill.external_id);
      await w.send(raw);
      await w.issue();
      w.clock.now = new Date(w.clock.now.getTime() + 30 * 86_400_000);
      await w.send(raw);
      await w.db.from('sp_policy_orders').update({ updated_at: 'x' }).eq('id', w.order.id);
      expect(w.db.walletCredits).toHaveLength(1);
      expect(w.paidEvents).toHaveLength(1);
    });

    it('notifikasi EXPIRED menutup tagihan tetapi tidak membatalkan yang sudah lunas', async () => {
      const w = world(h);
      const bill = await w.openBill();
      await w.send(h.notify(bill.external_id));
      await w.send(h.notify(bill.external_id, { state: 'EXPIRED' }));
      expect(w.payments()[0].status).toBe('PAID');
      expect(w.order.payment_status).toBe('PAID');
    });

    it('proses mati di tengah: kiriman ulang menyelesaikan pelunasan', async () => {
      const w = world(h, { status: 'ISSUED' });
      const bill = await w.openBill();
      const raw = h.notify(bill.external_id);
      w.db.failOnce.add('update:sp_policy_orders');
      expect((await w.send(raw)).status).toBe(500);
      expect(w.payments()[0].status).toBe('PAID');
      expect(w.order.payment_status).toBe('UNPAID');
      expect((await w.send(raw)).status).toBe(200);
      expect(w.order.payment_status).toBe('PAID');
      expect(w.db.walletCredits).toHaveLength(1);
      expect(w.paidEvents).toHaveLength(1);
    });
  });
}
