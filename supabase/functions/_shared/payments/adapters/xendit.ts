// payments/adapters/xendit.ts — Xendit Invoice v2.
//
// BELUM DIUJI KE SANDBOX XENDIT dan belum terdaftar di registry.ts. Diangkat
// dari create-xendit-invoice/xendit-webhook lama; lulus uji kontrak dengan
// gateway tiruan saja.
//
// Kunci: XENDIT_SECRET_KEY, XENDIT_WEBHOOK_TOKEN. Notifikasi Xendit tidak
// bertanda tangan; keasliannya hanya dari token x-callback-token.

import { fetchWithTimeout } from '../../fetchWithTimeout.ts';
import { timingSafeEqualStr } from '../../timingSafe.ts';
import {
  asProviderError, parseIdr, PaymentProviderError, PROVIDER_TIMEOUT_MS, requirePaymentUrl,
  type BillReport, type BillState, type PaymentProvider, type ProviderFactory,
} from '../types.ts';

const BASE = 'https://api.xendit.co/v2/invoices';

const STATE: Record<string, BillState> = {
  PENDING: 'PENDING', PAID: 'PAID', SETTLED: 'PAID', EXPIRED: 'EXPIRED',
};

// deno-lint-ignore no-explicit-any
function toReport(inv: any, externalId: string): BillReport {
  return {
    externalId,
    state: STATE[String(inv?.status ?? '').toUpperCase()] ?? 'PENDING',
    amount: parseIdr(inv?.paid_amount),
    currency: typeof inv?.currency === 'string' ? inv.currency : null,
    method: inv?.payment_channel ?? inv?.payment_method ?? null,
    paidAt: typeof inv?.paid_at === 'string' && !Number.isNaN(Date.parse(inv.paid_at)) ? new Date(inv.paid_at).toISOString() : null,
  };
}

function e164(raw: string | null | undefined): string | undefined {
  const d = String(raw ?? '').replace(/\D/g, '').replace(/^(62|0)/, '');
  return d ? `+62${d}` : undefined;
}

export function createXenditProvider(cfg: { secretKey: string; webhookToken: string }): PaymentProvider {
  const call = async (url: string, init: RequestInit = {}) => {
    let res: Response;
    try {
      res = await fetchWithTimeout(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Basic ${btoa(`${cfg.secretKey}:`)}` },
      }, PROVIDER_TIMEOUT_MS);
    } catch (e) { throw asProviderError(e); }
    if (!res.ok) {
      // Isi galat bisa memuat data nasabah, jadi hanya kode HTTP yang dicatat.
      throw new PaymentProviderError(res.status >= 500 ? 'UNAVAILABLE' : 'REJECTED', `Xendit HTTP ${res.status}`);
    }
    return await res.json().catch(() => null);
  };

  return {
    code: 'xendit',
    async createBill(i) {
      const inv = await call(BASE, {
        method: 'POST',
        body: JSON.stringify({
          external_id: i.externalId,
          amount: i.amount,
          currency: i.currency,
          description: i.description,
          invoice_duration: i.ttlMinutes * 60,
          // Email sengaja tidak dikirim: tanda terima resmi hanya dari SurePath.
          customer: { given_names: i.customer.name ?? 'Nasabah', mobile_number: e164(i.customer.phone) },
          success_redirect_url: i.successUrl,
          failure_redirect_url: i.failureUrl,
        }),
      });
      return { providerBillId: typeof inv?.id === 'string' ? inv.id : null, paymentUrl: requirePaymentUrl(inv?.invoice_url) };
    },
    async readNotification({ headers, rawBody }) {
      if (!(await timingSafeEqualStr(headers.get('x-callback-token') ?? '', cfg.webhookToken))) return { ok: false, reason: 'BAD_SIGNATURE' };
      // deno-lint-ignore no-explicit-any
      let inv: any;
      try { inv = JSON.parse(rawBody); } catch { return { ok: false, reason: 'MALFORMED' }; }
      if (typeof inv?.external_id !== 'string' || !inv.external_id) return { ok: false, reason: 'MALFORMED' };
      return { ok: true, report: toReport(inv, inv.external_id) };
    },
    async fetchStatus({ externalId }) {
      const list = await call(`${BASE}?external_id=${encodeURIComponent(externalId)}`);
      const inv = Array.isArray(list) ? list.find((x) => x?.external_id === externalId) : null;
      return inv
        ? toReport(inv, externalId)
        : { externalId, state: 'NOT_FOUND', amount: null, currency: null, method: null, paidAt: null };
    },
  };
}

export const xenditFactory: ProviderFactory = {
  code: 'xendit',
  async load(read) {
    const [secretKey, webhookToken] = await Promise.all([read('XENDIT_SECRET_KEY'), read('XENDIT_WEBHOOK_TOKEN')]);
    return secretKey && webhookToken ? createXenditProvider({ secretKey, webhookToken }) : null;
  },
};
