// Pembayaran premi dari sisi aplikasi. Server yang memutuskan apakah
// pembayaran online aktif (docs/PAYMENT_READINESS.md); aplikasi tidak pernah
// menebak. Tidak terjawab, atau server versi lama, dianggap belum aktif.
import { callGateway, callPublicGateway } from './db';

/** Kalimat yang sama di semua layar selama pembayaran online belum aktif. */
export const OFFICIAL_INSTRUCTIONS_TITLE = 'Petunjuk pembayaran dikirim terpisah';
export const OFFICIAL_INSTRUCTIONS = {
  customer: 'Tim SurePath atau agen Anda akan mengirim petunjuk pembayaran resmi. Jangan transfer sebelum menerimanya.',
  agent: 'Tim SurePath akan mengirim petunjuk pembayaran resmi untuk order ini. Jangan minta nasabah transfer sebelum petunjuknya Anda terima.',
} as const;

const AVAILABILITY_TTL_MS = 60_000;
let cached: { at: number; value: Promise<boolean> } | null = null;

export function isOnlinePaymentAvailable(now: number = Date.now()): Promise<boolean> {
  if (!cached || now - cached.at > AVAILABILITY_TTL_MS) {
    cached = {
      at: now,
      value: callPublicGateway('get_payment_availability')
        .then((r) => r?.data?.online_payment === true)
        .catch(() => false),
    };
  }
  return cached.value;
}

/** Hanya untuk uji. */
export function resetPaymentAvailability(): void { cached = null; }

export interface XenditInvoiceResult {
  invoice_url: string;
  xendit_invoice_id: string;
  external_id: string;
  status: string;
}

export type PaymentBillResult =
  | { ok: true; bill: XenditInvoiceResult }
  | { ok: false; code: string | null; error: string };

/** Tautan bayar resmi untuk satu order. Nominal dan data nasabah dibaca server. */
export async function createPaymentBill(orderId: string): Promise<PaymentBillResult> {
  if (!(await isOnlinePaymentAvailable())) {
    return { ok: false, code: 'PAYMENT_NOT_AVAILABLE', error: OFFICIAL_INSTRUCTIONS.agent };
  }
  const res = await callGateway('create_payment_bill', { order_id: orderId }) as { data?: XenditInvoiceResult; error?: string; code?: string };
  if (res.error || !res.data?.invoice_url) {
    return { ok: false, code: res.code ?? null, error: res.error ?? 'Tautan pembayaran belum bisa dibuat. Coba lagi sebentar lagi.' };
  }
  return { ok: true, bill: res.data };
}

/**
 * Bentuk lama yang masih dipakai wizard non-kendaraan: null bila tidak ada
 * tautan bayar. Hanya order_id yang dikirim ke server.
 */
export async function createXenditInvoice(params: {
  order_id: string;
  order_number: string;
  client_name: string;
  client_email?: string;
  client_phone?: string;
  product_name: string;
  total_premium: number;
}): Promise<XenditInvoiceResult | null> {
  const r = await createPaymentBill(params.order_id);
  return r.ok ? r.bill : null;
}
