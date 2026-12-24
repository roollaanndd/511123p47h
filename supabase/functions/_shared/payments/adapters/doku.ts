// payments/adapters/doku.ts — DOKU Checkout (non-SNAP).
//
// BELUM DIUJI KE SANDBOX DOKU dan belum terdaftar di registry.ts. Diangkat
// dari draf PR #493, dicocokkan dengan dokumentasi publik DOKU (dibaca 24 Des
// 2026): request-payment, komponen tanda tangan non-SNAP, contoh notifikasi
// dan cek status.
//
// Kunci: DOKU_CLIENT_ID, DOKU_SECRET_KEY, DOKU_ENV. DOKU_ENV wajib diisi
// "sandbox" atau "production"; nilai lain dianggap belum dikonfigurasi supaya
// salah ketik tidak menagih uang sungguhan.
//
// Kirim DOKU (pencairan) dari PR #493 tidak dibawa: uang keluar punya kontrak
// sendiri dan bukan bagian PaymentProvider.

import { fetchWithTimeout } from '../../fetchWithTimeout.ts';
import { timingSafeEqualStr } from '../../timingSafe.ts';
import {
  asProviderError, BILL_CURRENCY, parseIdr, PaymentProviderError, PROVIDER_TIMEOUT_MS, requirePaymentUrl,
  type BillReport, type BillState, type PaymentProvider, type ProviderFactory,
} from '../types.ts';

export const CHECKOUT_PATH = '/checkout/v1/payment';
export const STATUS_PATH = '/orders/v1/status/';

const enc = new TextEncoder();
const base64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)));

/** Tanda tangan non-SNAP. `body` null untuk GET: tanpa baris Digest. */
export async function dokuSignature(i: {
  clientId: string; secretKey: string; requestId: string; timestamp: string; target: string; body: string | null;
}): Promise<string> {
  const lines = [
    `Client-Id:${i.clientId}`,
    `Request-Id:${i.requestId}`,
    `Request-Timestamp:${i.timestamp}`,
    `Request-Target:${i.target}`,
  ];
  if (i.body !== null) lines.push(`Digest:${base64(await crypto.subtle.digest('SHA-256', enc.encode(i.body)))}`);
  const key = await crypto.subtle.importKey('raw', enc.encode(i.secretKey), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return `HMACSHA256=${base64(await crypto.subtle.sign('HMAC', key, enc.encode(lines.join('\n'))))}`;
}

// FAILED bukan akhir: nasabah masih bisa mencoba cara bayar lain di halaman
// Checkout yang sama.
const STATE: Record<string, BillState> = { SUCCESS: 'PAID', FAILED: 'FAILED', EXPIRED: 'EXPIRED' };

// deno-lint-ignore no-explicit-any
function toReport(p: any, externalId: string): BillReport {
  const date = p?.transaction?.date;
  return {
    externalId,
    state: STATE[String(p?.transaction?.status ?? '').toUpperCase()] ?? 'PENDING',
    amount: parseIdr(p?.order?.amount),
    // Isi DOKU tidak memuat mata uang; Checkout SurePath selalu dibuat dalam IDR.
    currency: typeof p?.order?.currency === 'string' ? p.order.currency : BILL_CURRENCY,
    method: p?.channel?.id ?? p?.service?.id ?? null,
    paidAt: typeof date === 'string' && !Number.isNaN(Date.parse(date)) ? new Date(date).toISOString() : null,
  };
}

function phone62(raw: string | null | undefined): string | undefined {
  const d = String(raw ?? '').replace(/\D/g, '').replace(/^(62|0)/, '');
  return d ? `62${d}` : undefined;
}

export function createDokuProvider(cfg: { clientId: string; secretKey: string; env: 'sandbox' | 'production' }): PaymentProvider {
  const base = cfg.env === 'sandbox' ? 'https://api-sandbox.doku.com' : 'https://api.doku.com';

  const call = async (target: string, body: string | null): Promise<Response> => {
    const requestId = crypto.randomUUID();
    const timestamp = new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
    const signature = await dokuSignature({ ...cfg, requestId, timestamp, target, body });
    try {
      return await fetchWithTimeout(`${base}${target}`, {
        method: body === null ? 'GET' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Client-Id': cfg.clientId,
          'Request-Id': requestId,
          'Request-Timestamp': timestamp,
          Signature: signature,
        },
        ...(body === null ? {} : { body }),
      }, PROVIDER_TIMEOUT_MS);
    } catch (e) { throw asProviderError(e); }
  };
  const failure = (res: Response) =>
    new PaymentProviderError(res.status >= 500 ? 'UNAVAILABLE' : 'REJECTED', `DOKU HTTP ${res.status}`);

  return {
    code: 'doku',
    async createBill(i) {
      const res = await call(CHECKOUT_PATH, JSON.stringify({
        order: {
          amount: i.amount,
          invoice_number: i.externalId,
          currency: i.currency,
          callback_url: i.successUrl,
          line_items: [{ name: i.description.replace(/[^\p{L}\p{N} .,()/-]/gu, '').slice(0, 64), price: i.amount, quantity: 1 }],
        },
        payment: { payment_due_date: i.ttlMinutes },
        // Email sengaja tidak dikirim: tanda terima resmi hanya dari SurePath.
        customer: {
          name: String(i.customer.name ?? 'Nasabah').replace(/[^\p{L}\p{N} .,'-]/gu, '').slice(0, 50),
          phone: phone62(i.customer.phone),
        },
        additional_info: { override_notification_url: i.notificationUrl },
      }));
      if (!res.ok) throw failure(res);
      const data = await res.json().catch(() => null);
      return {
        providerBillId: data?.response?.payment?.token_id ?? null,
        paymentUrl: requirePaymentUrl(data?.response?.payment?.url),
      };
    },
    async readNotification({ headers, rawBody, path }) {
      const requestId = headers.get('request-id') ?? '';
      const timestamp = headers.get('request-timestamp') ?? '';
      const signature = headers.get('signature') ?? '';
      if (!requestId || !timestamp || !signature || headers.get('client-id') !== cfg.clientId) return { ok: false, reason: 'BAD_SIGNATURE' };
      const expected = await dokuSignature({ ...cfg, requestId, timestamp, target: path, body: rawBody });
      if (!(await timingSafeEqualStr(signature, expected))) return { ok: false, reason: 'BAD_SIGNATURE' };
      // deno-lint-ignore no-explicit-any
      let p: any;
      try { p = JSON.parse(rawBody); } catch { return { ok: false, reason: 'MALFORMED' }; }
      const externalId = p?.order?.invoice_number;
      if (typeof externalId !== 'string' || !externalId) return { ok: false, reason: 'MALFORMED' };
      return { ok: true, report: toReport(p, externalId) };
    },
    async fetchStatus({ externalId }) {
      const res = await call(`${STATUS_PATH}${encodeURIComponent(externalId)}`, null);
      if (res.status === 404) return { externalId, state: 'NOT_FOUND', amount: null, currency: null, method: null, paidAt: null };
      if (!res.ok) throw failure(res);
      return toReport(await res.json().catch(() => null), externalId);
    },
  };
}

export const dokuFactory: ProviderFactory = {
  code: 'doku',
  async load(read) {
    const [clientId, secretKey, env] = await Promise.all([read('DOKU_CLIENT_ID'), read('DOKU_SECRET_KEY'), read('DOKU_ENV')]);
    if (!clientId || !secretKey || (env !== 'sandbox' && env !== 'production')) return null;
    return createDokuProvider({ clientId, secretKey, env });
  },
};
