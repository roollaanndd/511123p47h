// orderPayment.ts — aturan "terbit dulu, lalu bayar" (v2.31.0, Roland 13 Des 2026).
//
// Urutan order: SUBMITTED → review → APPROVED → ISSUED → lunas. Tagihan premi
// berjalan sejak polis terbit, dengan batas bayar payment_due_at (diisi trigger
// sp_orders_payment_lifecycle, 14 hari). Bayar lebih awal tetap boleh.
// Komisi, override dan koin agen cair sekali, hanya saat order ISSUED dan
// PAID (trigger yang sama). Lewat batas bayar tanpa pelunasan → order batal.
//
// Fungsi murni tanpa Deno/DB: dipakai edge function, klien (impor relatif) dan
// diuji di services/__tests__/issueFirstPaymentV2310.test.ts.

export type OrderPaymentStatus = 'UNPAID' | 'PAID';

export interface OrderPaymentFields {
  status?: string | null;
  payment_status?: string | null;
  payment_due_at?: string | null;
  paid_at?: string | null;
  payment_reminder_count?: number | null;
  total_premium?: number | string | null;
  deleted_at?: string | null;
}

/** Status order yang masih boleh dibuatkan tagihan. */
export const PAYABLE_ORDER_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED'] as const;

/** Batas bayar default setelah polis terbit. Sama dengan sp_payment_term_days(). */
export const PAYMENT_TERM_DAYS = 14;

/** Pengingat dikirim saat sisa waktu ≤ 3 hari dan ≤ 1 hari. */
export const PAYMENT_REMINDER_DAYS = [3, 1] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export function isOrderPaid(order: OrderPaymentFields | null | undefined): boolean {
  return String(order?.payment_status ?? '').toUpperCase() === 'PAID';
}

/** Bolehkah order ini dibuatkan (atau memakai ulang) invoice pembayaran? */
export function canCreateInvoice(order: OrderPaymentFields | null | undefined): { ok: true } | { ok: false; reason: string } {
  if (!order) return { ok: false, reason: 'Order tidak ditemukan' };
  if (order.deleted_at) return { ok: false, reason: 'Order sudah dihapus' };
  if (isOrderPaid(order)) return { ok: false, reason: 'Premi order ini sudah lunas' };
  const s = String(order.status ?? '');
  if (!(PAYABLE_ORDER_STATUSES as readonly string[]).includes(s)) {
    return { ok: false, reason: `Order tidak dapat dibayar (status: ${s || 'tidak diketahui'})` };
  }
  return { ok: true };
}

/** Tagihan yang sedang berjalan: polis terbit, belum lunas. */
export function isAwaitingPayment(order: OrderPaymentFields | null | undefined): boolean {
  return !!order && order.status === 'ISSUED' && !isOrderPaid(order) && !order.deleted_at;
}

/** "27 Des 2026" dalam zona Asia/Jakarta. */
export function formatDueDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta',
  }).format(d);
}

/** Sisa hari (dibulatkan ke atas) sampai batas bayar; negatif bila lewat. */
export function daysUntilDue(dueIso: string | null | undefined, now: Date = new Date()): number | null {
  if (!dueIso) return null;
  const due = new Date(dueIso).getTime();
  if (Number.isNaN(due)) return null;
  return Math.ceil((due - now.getTime()) / DAY_MS);
}

const rupiah = (v: unknown): string => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 ? `Rp ${n.toLocaleString('id-ID')}` : '';
};

/**
 * Kalimat tambahan untuk kabar "polis terbit". Kosong bila premi sudah lunas.
 * Agen juga diberi tahu bahwa komisinya cair setelah lunas.
 */
export function issuedPaymentNote(order: OrderPaymentFields | null | undefined, audience: 'agent' | 'client'): string {
  if (!order || isOrderPaid(order)) return '';
  const due = formatDueDate(order.payment_due_at);
  const amount = rupiah(order.total_premium);
  const what = amount ? `Premi ${amount}` : 'Premi';
  const when = due ? ` paling lambat ${due}` : ` dalam ${PAYMENT_TERM_DAYS} hari`;
  const base = `${what} dibayar${when} agar polis tetap berlaku.`;
  return audience === 'agent' ? `${base} Komisi cair setelah premi lunas.` : base;
}

export type PaymentCronAction =
  | { kind: 'remind'; daysLeft: number; nextReminderCount: number }
  | { kind: 'expire' }
  | { kind: 'none' };

/**
 * Langkah cron untuk satu order terbit yang belum lunas.
 *  - Lewat batas bayar → batalkan.
 *  - Sisa ≤ 3 hari dan pengingat pertama belum terkirim → ingatkan.
 *  - Sisa ≤ 1 hari dan pengingat kedua belum terkirim → ingatkan.
 */
export function planPaymentCron(order: OrderPaymentFields, now: Date = new Date()): PaymentCronAction {
  if (!isAwaitingPayment(order)) return { kind: 'none' };
  const dueMs = order.payment_due_at ? new Date(order.payment_due_at).getTime() : NaN;
  if (Number.isNaN(dueMs)) return { kind: 'none' };
  if (now.getTime() >= dueMs) return { kind: 'expire' };
  const daysLeft = Math.max(1, Math.ceil((dueMs - now.getTime()) / DAY_MS));
  const sent = Math.max(0, Number(order.payment_reminder_count ?? 0));
  for (let i = 0; i < PAYMENT_REMINDER_DAYS.length; i++) {
    if (sent <= i && daysLeft <= PAYMENT_REMINDER_DAYS[i]) {
      // Lompati pengingat yang sudah lewat waktunya: kirim satu, catat semua.
      let next = i + 1;
      while (next < PAYMENT_REMINDER_DAYS.length && daysLeft <= PAYMENT_REMINDER_DAYS[next]) next++;
      return { kind: 'remind', daysLeft, nextReminderCount: next };
    }
  }
  return { kind: 'none' };
}

/** Pesan pengingat bayar untuk agen/nasabah. */
export function paymentReminderMessage(
  order: OrderPaymentFields & { order_number?: string | null; client_name?: string | null },
  daysLeft: number,
  audience: 'agent' | 'client',
): string {
  const due = formatDueDate(order.payment_due_at);
  const amount = rupiah(order.total_premium);
  const sisa = daysLeft <= 1 ? 'besok' : `dalam ${daysLeft} hari`;
  const head = audience === 'client'
    ? `Halo ${order.client_name ?? 'Nasabah'}, premi polis ${order.order_number ?? ''}`
    : `Premi order ${order.order_number ?? ''} (${order.client_name ?? 'nasabah'})`;
  return `${head}${amount ? ` sebesar ${amount}` : ''} jatuh tempo ${sisa}${due ? ` (${due})` : ''}. ` +
    `Bayar lewat aplikasi SurePath agar polis tidak dibatalkan.`;
}

/** Pesan pembatalan karena premi tidak dibayar. */
export function paymentExpiredMessage(
  order: OrderPaymentFields & { order_number?: string | null; client_name?: string | null },
  audience: 'agent' | 'client',
): string {
  const due = formatDueDate(order.payment_due_at);
  return audience === 'client'
    ? `Halo ${order.client_name ?? 'Nasabah'}, polis ${order.order_number ?? ''} dibatalkan karena premi belum dibayar sampai ${due || 'batas waktu'}. Hubungi agen Anda bila ingin mengajukan ulang.`
    : `Order ${order.order_number ?? ''} (${order.client_name ?? 'nasabah'}) dibatalkan karena premi belum dibayar sampai ${due || 'batas waktu'}. Komisi order ini ikut batal.`;
}
