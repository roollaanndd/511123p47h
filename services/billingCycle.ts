/**
 * Status tagihan premi untuk layar agen dan admin.
 *
 * Jatuh tempo dibaca dari payment_due_at milik server. Angka 30 hari di bawah
 * hanya cadangan untuk order lama tanpa tanggal itu. Database memakai 14 hari
 * sejak terbit, aplikasi 30 hari sejak order dibuat; pilihannya keputusan owner
 * no. 1 di docs/PAYMENT_READINESS.md.
 */

export const AGENT_BILLING_TERM_DAYS = 30;
const DAY_MS = 86_400_000;

export type BillingStatus = 'PAID' | 'PENDING' | 'UNPAID' | 'DUE_SOON' | 'OVERDUE' | 'WAIVED';

export interface BillingOrderLike {
  created_at?: string | null;
  payment_due_at?: string | null;
  payment_status?: string | null;
  status?: string | null;
  total_premium?: number | null;
  net_premium?: number | null;
}

export interface BillingPaymentLike {
  status?: string | null;
  paid_at?: string | null;
  paid_amount?: number | null;
  invoice_url?: string | null;
}

export interface OrderBillingState {
  dueAt: string | null;
  dueDate: Date | null;
  daysRemaining: number | null;
  daysOverdue: number;
  status: BillingStatus;
  isPaid: boolean;
  isOverdue: boolean;
  isDueSoon: boolean;
  isPayable: boolean;
  amountDue: number;
  label: string;
}

/**
 * Cadangan bila server belum mengisi payment_due_at.
 */
export function computeDefaultPaymentDueAt(createdAt?: string | null): string | null {
  if (!createdAt) return null;
  const parsed = Date.parse(createdAt);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed + AGENT_BILLING_TERM_DAYS * DAY_MS).toISOString();
}

/**
 * Derive authoritative billing state for a policy order.
 * Cancelled / Declined orders are not payable.
 */
export function computeOrderBillingState(
  order: BillingOrderLike,
  payment?: BillingPaymentLike | null,
  nowMs: number = Date.now(),
): OrderBillingState {
  const orderStatus = String(order.status || '').toUpperCase();
  const isTerminalClosed = orderStatus === 'CANCELLED' || orderStatus === 'DECLINED' || orderStatus === 'REJECTED';

  // Order yang menentukan lunas atau belum. Baris sp_payments hanya melengkapi:
  // tagihan lama yang masih PENDING tidak boleh menutupi order yang sudah
  // lunas, dan pembayaran yang nominalnya tidak cocok bukan pelunasan.
  const orderPayment = String(order.payment_status || '').toUpperCase();
  const billStatus = String(payment?.status || '').toUpperCase();
  const isPaid = orderPayment === 'PAID' || billStatus === 'PAID';
  const isWaived = orderPayment === 'WAIVED';
  const rawPaymentStatus = billStatus || orderPayment || 'UNPAID';

  const dueAt = order.payment_due_at || computeDefaultPaymentDueAt(order.created_at);
  const dueMs = dueAt ? Date.parse(dueAt) : Number.NaN;
  const dueDate = Number.isNaN(dueMs) ? null : new Date(dueMs);

  const amountDue = isPaid || isWaived || isTerminalClosed
    ? 0
    : Math.max(0, Number(order.net_premium ?? order.total_premium ?? 0));

  if (isPaid) {
    return {
      dueAt,
      dueDate,
      daysRemaining: null,
      daysOverdue: 0,
      status: 'PAID',
      isPaid: true,
      isOverdue: false,
      isDueSoon: false,
      isPayable: false,
      amountDue: 0,
      label: 'Lunas',
    };
  }

  if (isWaived) {
    return {
      dueAt,
      dueDate,
      daysRemaining: null,
      daysOverdue: 0,
      status: 'WAIVED',
      isPaid: true,
      isOverdue: false,
      isDueSoon: false,
      isPayable: false,
      amountDue: 0,
      label: 'Dibebaskan',
    };
  }

  const diffDays = Number.isNaN(dueMs) ? null : Math.ceil((dueMs - nowMs) / DAY_MS);
  const isOverdue = !isTerminalClosed && diffDays !== null && diffDays < 0;
  const daysOverdue = isOverdue && diffDays !== null ? Math.abs(diffDays) : 0;
  const isDueSoon = !isTerminalClosed && diffDays !== null && diffDays >= 0 && diffDays <= 7;

  if (isTerminalClosed) {
    return {
      dueAt,
      dueDate,
      daysRemaining: null,
      daysOverdue: 0,
      status: 'UNPAID',
      isPaid: false,
      isOverdue: false,
      isDueSoon: false,
      isPayable: false,
      amountDue: 0,
      label: 'Dibatalkan',
    };
  }

  if (isOverdue) {
    return {
      dueAt,
      dueDate,
      daysRemaining: diffDays,
      daysOverdue,
      status: 'OVERDUE',
      isPaid: false,
      isOverdue: true,
      isDueSoon: false,
      isPayable: true,
      amountDue,
      label: `Jatuh Tempo +${daysOverdue}h`,
    };
  }

  if (rawPaymentStatus === 'PENDING') {
    return {
      dueAt,
      dueDate,
      daysRemaining: diffDays,
      daysOverdue: 0,
      status: 'PENDING',
      isPaid: false,
      isOverdue: false,
      isDueSoon,
      isPayable: true,
      amountDue,
      label: diffDays !== null && diffDays <= 7 ? `Menunggu Bayar (H-${Math.max(0, diffDays)})` : 'Menunggu Bayar',
    };
  }

  if (isDueSoon && diffDays !== null) {
    return {
      dueAt,
      dueDate,
      daysRemaining: diffDays,
      daysOverdue: 0,
      status: 'DUE_SOON',
      isPaid: false,
      isOverdue: false,
      isDueSoon: true,
      isPayable: true,
      amountDue,
      label: diffDays === 0 ? 'Jatuh Tempo Hari Ini' : `Jatuh Tempo H-${diffDays}`,
    };
  }

  return {
    dueAt,
    dueDate,
    daysRemaining: diffDays,
    daysOverdue: 0,
    status: 'UNPAID',
    isPaid: false,
    isOverdue: false,
    isDueSoon: false,
    isPayable: true,
    amountDue,
    label: diffDays !== null ? `Tagihan (H-${diffDays})` : 'Belum Dibayar',
  };
}

export function formatShortIdDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}
