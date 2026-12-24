// Gateway tiruan, HANYA untuk uji. Tidak pernah didaftarkan di
// supabase/functions/_shared/payments/registry.ts.

import { createHmac, timingSafeEqual } from 'node:crypto';
import {
  PaymentProviderError, requirePaymentUrl,
  type BillState, type PaymentProvider, type RawNotification,
} from '../../../supabase/functions/_shared/payments/types';
import type { GatewayBill, ProviderHarness } from './providerContract';

const SECRET = 'fake-secret';
const sign = (body: string) => createHmac('sha256', SECRET).update(body).digest('hex');

export function fakeHarness(): ProviderHarness {
  const bills = new Map<string, GatewayBill>();
  const h: ProviderHarness = {
    code: 'fake',
    calls: 0,
    mode: 'ok',
    bills,
    provider: null as unknown as PaymentProvider,
    notify(externalId, n = {}) {
      const bill = bills.get(externalId);
      const body = JSON.stringify({
        ref: externalId, state: n.state ?? 'PAID', amount: n.amount ?? bill?.amount, currency: n.currency ?? 'IDR',
        method: 'VA', paidAt: '2026-12-24T03:00:00.000Z',
      });
      return { headers: new Headers({ 'x-sign': n.badSignature ? 'salah' : sign(body) }), rawBody: body, path: '/functions/v1/fake-webhook' };
    },
  };
  const gate = () => {
    h.calls++;
    if (h.mode === 'timeout') throw new PaymentProviderError('TIMEOUT', 'timeout');
    if (h.mode === 'reject') throw new PaymentProviderError('REJECTED', 'ditolak');
  };
  h.provider = {
    code: 'fake',
    async createBill(i) {
      gate();
      if (h.mode === 'no-link') return { providerBillId: 'x', paymentUrl: requirePaymentUrl(undefined) };
      bills.set(i.externalId, { amount: i.amount, state: 'PENDING', input: i });
      return { providerBillId: `F-${i.externalId}`, paymentUrl: `https://pay.example/${i.externalId}` };
    },
    async readNotification(raw: RawNotification) {
      const got = Buffer.from(raw.headers.get('x-sign') ?? '');
      const want = Buffer.from(sign(raw.rawBody));
      if (got.length !== want.length || !timingSafeEqual(got, want)) return { ok: false, reason: 'BAD_SIGNATURE' };
      try {
        const b = JSON.parse(raw.rawBody);
        if (!b.ref) return { ok: false, reason: 'MALFORMED' };
        return { ok: true, report: { externalId: b.ref, state: b.state as BillState, amount: b.amount ?? null, currency: b.currency, method: b.method, paidAt: b.paidAt } };
      } catch { return { ok: false, reason: 'MALFORMED' }; }
    },
    async fetchStatus({ externalId }) {
      gate();
      const b = bills.get(externalId);
      return { externalId, state: b?.state ?? 'NOT_FOUND', amount: b?.amount ?? null, currency: b ? 'IDR' : null, method: 'VA', paidAt: null };
    },
  };
  return h;
}
