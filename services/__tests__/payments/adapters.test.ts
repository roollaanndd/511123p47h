// @vitest-environment node
// Adapter DOKU dan Xendit terhadap uji kontrak, dengan HTTP gateway ditiru dan
// tanda tangan dihitung terpisah memakai node:crypto. Belum diuji ke sandbox.
import { createHash, createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { createDokuProvider, dokuFactory, dokuSignature } from '../../../supabase/functions/_shared/payments/adapters/doku';
import { createXenditProvider, xenditFactory } from '../../../supabase/functions/_shared/payments/adapters/xendit';
import { LIVE_PAYOUT_PROVIDERS, LIVE_PROVIDERS } from '../../../supabase/functions/_shared/payments/registry';
import type { CreateBillInput } from '../../../supabase/functions/_shared/payments/types';
import { fakeHarness } from './fakeProvider';
import { runProviderContract, type ProviderHarness } from './providerContract';

type Handler = (url: URL, init: RequestInit) => { status?: number; body: unknown };

/** Pasang gateway HTTP tiruan; mode timeout/reject/no-link ditangani di sini. */
function serve(h: ProviderHarness, handler: Handler): void {
  vi.stubGlobal('fetch', async (input: string | URL, init: RequestInit = {}) => {
    h.calls++;
    if (h.mode === 'timeout') throw new DOMException('timeout', 'TimeoutError');
    if (h.mode === 'reject') return new Response('{}', { status: 400 });
    if (h.mode === 'no-link') return new Response('{}', { status: 200 });
    const { status = 200, body } = handler(new URL(String(input)), init);
    return new Response(JSON.stringify(body), { status });
  });
}

const remember = (h: ProviderHarness, externalId: string, amount: number, input: Partial<CreateBillInput>) =>
  h.bills.set(externalId, { amount, state: 'PENDING', input: { amount, ...input } as CreateBillInput });

const CLIENT = 'BRN-0000-TEST';
const SECRET = 'SK-test';

function dokuSign(target: string, body: string | null, requestId: string, ts: string): string {
  const digest = body === null ? '' : `\nDigest:${createHash('sha256').update(body).digest('base64')}`;
  const text = `Client-Id:${CLIENT}\nRequest-Id:${requestId}\nRequest-Timestamp:${ts}\nRequest-Target:${target}${digest}`;
  return `HMACSHA256=${createHmac('sha256', SECRET).update(text).digest('base64')}`;
}

function dokuHarness(): ProviderHarness {
  const h: ProviderHarness = {
    code: 'doku', calls: 0, mode: 'ok', bills: new Map(),
    provider: createDokuProvider({ clientId: CLIENT, secretKey: SECRET, env: 'sandbox' }),
    notify(externalId, n = {}) {
      const status = { PAID: 'SUCCESS', EXPIRED: 'EXPIRED', FAILED: 'FAILED' }[(n.state ?? 'PAID') as 'PAID'] ?? 'PENDING';
      const rawBody = JSON.stringify({
        order: { invoice_number: externalId, amount: n.amount ?? h.bills.get(externalId)?.amount },
        transaction: { status, date: '2026-12-24T03:00:00Z' }, channel: { id: 'VIRTUAL_ACCOUNT_BCA' },
      });
      const path = '/functions/v1/doku-webhook';
      return {
        rawBody, path,
        headers: new Headers({
          'Client-Id': CLIENT, 'Request-Id': 'n-1', 'Request-Timestamp': '2026-12-24T03:00:01Z',
          Signature: n.badSignature ? 'HMACSHA256=salah' : dokuSign(path, rawBody, 'n-1', '2026-12-24T03:00:01Z'),
        }),
      };
    },
  };
  serve(h, (url, init) => {
    expect(url.origin).toBe('https://api-sandbox.doku.com');
    const head = new Headers(init.headers);
    const body = init.method === 'GET' ? null : String(init.body);
    expect(head.get('signature')).toBe(dokuSign(url.pathname, body, head.get('request-id')!, head.get('request-timestamp')!));
    if (body !== null) {
      const b = JSON.parse(body);
      expect(b.payment.payment_due_date).toBe(1440);
      expect(b.order.invoice_number.length).toBeLessThanOrEqual(30);
      expect(body).not.toContain('email');
      remember(h, b.order.invoice_number, b.order.amount, { notificationUrl: b.additional_info.override_notification_url });
      return { body: { response: { payment: { url: 'https://checkout.example/doku', token_id: 'tok' } } } };
    }
    const id = url.pathname.split('/').pop()!;
    const bill = h.bills.get(id);
    if (!bill) return { status: 404, body: {} };
    return { body: { order: { invoice_number: id, amount: bill.amount }, transaction: { status: bill.state === 'PAID' ? 'SUCCESS' : bill.state } } };
  });
  return h;
}

function xenditHarness(): ProviderHarness {
  const h: ProviderHarness = {
    code: 'xendit', calls: 0, mode: 'ok', bills: new Map(),
    provider: createXenditProvider({ secretKey: 'xnd_test', webhookToken: 'cb-token' }),
    notify(externalId, n = {}) {
      return {
        path: '/functions/v1/xendit-webhook',
        headers: new Headers({ 'x-callback-token': n.badSignature ? 'salah' : 'cb-token' }),
        rawBody: JSON.stringify({
          id: 'inv-1', external_id: externalId, status: n.state ?? 'PAID', currency: n.currency ?? 'IDR',
          paid_amount: n.amount ?? h.bills.get(externalId)?.amount, payment_channel: 'BCA', paid_at: '2026-12-24T03:00:00.000Z',
        }),
      };
    },
  };
  serve(h, (url, init) => {
    expect(new Headers(init.headers).get('authorization')).toBe(`Basic ${btoa('xnd_test:')}`);
    if (init.method === 'POST') {
      const b = JSON.parse(String(init.body));
      expect(b.invoice_duration).toBe(86_400);
      // Xendit memakai URL notifikasi dari dashboard, bukan dari permintaan.
      remember(h, b.external_id, b.amount, { notificationUrl: 'https://project.supabase.co/functions/v1/xendit-webhook' });
      return { body: { id: 'inv-1', invoice_url: 'https://checkout.example/xendit', status: 'PENDING' } };
    }
    const id = url.searchParams.get('external_id')!;
    const bill = h.bills.get(id);
    return { body: bill ? [{ external_id: id, status: bill.state, currency: 'IDR', paid_amount: bill.state === 'PAID' ? bill.amount : undefined }] : [] };
  });
  return h;
}

runProviderContract('tiruan (rujukan)', fakeHarness);
runProviderContract('DOKU Checkout, belum diuji sandbox', dokuHarness);
runProviderContract('Xendit Invoice, belum diuji sandbox', xenditHarness);

describe('adapter belum aktif', () => {
  it('tidak ada gateway atau penyedia pencairan yang terdaftar', () => {
    expect(Object.keys(LIVE_PROVIDERS)).toEqual([]);
    expect(LIVE_PAYOUT_PROVIDERS).toEqual([]);
  });

  it('kunci tidak lengkap atau DOKU_ENV salah ketik = tidak aktif', async () => {
    const read = (o: Record<string, string>) => async (n: string) => o[n] ?? '';
    const keys = { DOKU_CLIENT_ID: 'a', DOKU_SECRET_KEY: 'b' };
    expect(await dokuFactory.load(read(keys))).toBeNull();
    expect(await dokuFactory.load(read({ ...keys, DOKU_ENV: 'sandbx' }))).toBeNull();
    expect((await dokuFactory.load(read({ ...keys, DOKU_ENV: 'sandbox' })))?.code).toBe('doku');
    expect(await xenditFactory.load(read({ XENDIT_SECRET_KEY: 'a' }))).toBeNull();
  });

  it('tanda tangan GET DOKU tidak memakai baris Digest', async () => {
    const i = { clientId: CLIENT, secretKey: SECRET, requestId: 'r', timestamp: 't', target: '/orders/v1/status/X' };
    expect(await dokuSignature({ ...i, body: null })).toBe(dokuSign(i.target, null, 'r', 't'));
    expect(await dokuSignature({ ...i, body: '{}' })).toBe(dokuSign(i.target, '{}', 'r', 't'));
  });
});
