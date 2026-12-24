// payments/payable.ts — satu aturan: kapan sebuah order boleh ditagih.
//
// Status review (SUBMITTED … ISSUED) dan status bayar (payment_status) adalah
// dua hal terpisah. Order boleh ditagih selama belum lunas, belum
// batal/ditolak, SPPA-nya disetujui, dan nominalnya sah (audit F2: aturan lama
// "hanya SUBMITTED" membuat order yang sudah disetujui tidak bisa dibayar).

import { evaluateConsentGate, SPPA_ORDER_COLUMNS } from '../sppaConsent.ts';

/** Status yang tidak dikenal dianggap tidak bisa ditagih. */
const REVIEW_STATUSES_PAYABLE = new Set(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED']);

export const MIN_BILL_AMOUNT_IDR = 1_000;

export const PAYABLE_ORDER_SELECT = Array.from(new Set([
  'id', 'order_number', 'agent_id', 'client_id', 'client_name', 'client_phone', 'client_email',
  'product_name', 'insurer_id', 'insurer_name', 'total_premium', 'status', 'payment_status',
  'deleted_at', ...SPPA_ORDER_COLUMNS,
])).join(', ');

export type Refusal = { ok: false; status: number; error: string; code: string };
export type Payable = { ok: true; amount: number } | Refusal;

export const refuse = (status: number, code: string, error: string): Refusal => ({ ok: false, status, code, error });

export function billAmount(raw: unknown): { ok: true; amount: number } | Refusal {
  const amount = Math.round(Number(raw));
  if (!Number.isFinite(amount) || amount < MIN_BILL_AMOUNT_IDR) {
    return refuse(422, 'AMOUNT_INVALID', 'Nominal tagihan tidak sah. Hubungi tim SurePath.');
  }
  return { ok: true, amount };
}

export function isPaid(order: { payment_status?: unknown }): boolean {
  return ['PAID', 'WAIVED'].includes(String(order.payment_status ?? '').toUpperCase());
}

export function isClosed(order: { status?: unknown; deleted_at?: unknown }): boolean {
  return Boolean(order.deleted_at) || !REVIEW_STATUSES_PAYABLE.has(String(order.status ?? ''));
}

// deno-lint-ignore no-explicit-any
export async function assessOrderPayable(order: Record<string, any> | null | undefined): Promise<Payable> {
  if (!order || order.deleted_at) return refuse(404, 'NOT_FOUND', 'Order tidak ditemukan');
  if (isPaid(order)) return refuse(409, 'ALREADY_PAID', 'Order ini sudah lunas.');
  if (isClosed(order)) return refuse(409, 'NOT_PAYABLE', 'Order ini sudah ditutup, jadi tidak bisa dibayar.');
  const gate = await evaluateConsentGate(order);
  if (gate.ok === false) return refuse(409, gate.code, gate.error);
  return billAmount(order.total_premium);
}

const BATCH_PAID = new Set(['PAID', 'ISSUED']);

// deno-lint-ignore no-explicit-any
export function assessBatchPayable(batch: Record<string, any> | null | undefined): Payable {
  if (!batch) return refuse(404, 'NOT_FOUND', 'Batch tidak ditemukan');
  if (BATCH_PAID.has(String(batch.status))) return refuse(409, 'ALREADY_PAID', 'Batch ini sudah lunas.');
  if (!['SUBMITTED', 'INVOICED'].includes(String(batch.status))) {
    return refuse(409, 'NOT_PAYABLE', 'Batch ini belum bisa atau tidak bisa lagi ditagih.');
  }
  return billAmount(batch.total_amount);
}
