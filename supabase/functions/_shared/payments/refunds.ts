// payments/refunds.ts — tugas untuk Finance saat uang yang masuk perlu
// dikembalikan atau dicocokkan. TIDAK memindahkan uang; hanya mencatat tugas
// (sp_refund_tasks) dan memunculkan notifikasi admin.

export type RefundReason = 'ORDER_CANCELLED' | 'PAID_AFTER_CANCEL' | 'DUPLICATE_PAYMENT' | 'AMOUNT_MISMATCH';

export interface RefundTaskInput {
  reason: RefundReason;
  /** Penjelasan untuk Finance. */
  note: string;
  /** null = jumlah tidak terbaca dari gateway. */
  amount: number | null;
  orderId?: string | null;
  batchId?: string | null;
  paymentId?: string | null;
  /** Nomor order/batch untuk judul notifikasi. */
  label?: string | null;
  createdBy?: string | null;
  /** true bila komisi order ini sudah masuk dompet agen (perlu ditarik manual). */
  commissionCredited?: boolean;
}

const TITLE: Record<RefundReason, string> = {
  ORDER_CANCELLED: 'Perlu refund: order lunas dibatalkan',
  PAID_AFTER_CANCEL: 'Perlu refund: dibayar setelah dibatalkan',
  DUPLICATE_PAYMENT: 'Perlu refund: dibayar dua kali',
  AMOUNT_MISMATCH: 'Perlu dicek: nominal bayar tidak cocok',
};

const rp = (n: number | null): string => (n === null ? 'jumlah tidak terbaca' : `Rp ${Math.round(n).toLocaleString('id-ID')}`);

/**
 * Idempoten: indeks unik di database menolak tugas kedua untuk kejadian yang
 * sama. Gagal menyimpan = melempar, supaya pemanggil tidak menganggap uang
 * nasabah sudah tercatat.
 */
// deno-lint-ignore no-explicit-any
export async function createRefundTask(db: any, t: RefundTaskInput): Promise<{ created: boolean }> {
  const { error } = await db.from('sp_refund_tasks').insert({
    reason_code: t.reason,
    reason_text: t.note.slice(0, 1000),
    amount: t.amount,
    order_id: t.orderId ?? null,
    batch_id: t.batchId ?? null,
    payment_id: t.paymentId ?? null,
    commission_credited: t.commissionCredited === true,
    created_by: t.createdBy ?? null,
    status: 'OPEN',
  });
  if (error?.code === '23505') return { created: false };
  if (error) throw new Error(`Tugas refund gagal disimpan (${error.code ?? 'tidak diketahui'})`);

  await notifyAdmin(db, {
    type: 'REFUND_TASK',
    title: `${TITLE[t.reason]}${t.label ? ` (${t.label})` : ''}`,
    body: `${rp(t.amount)}. ${t.note}${t.commissionCredited ? ' Komisi order ini sudah masuk dompet agen.' : ''}`,
    orderId: t.orderId,
    metadata: { reason: t.reason, payment_id: t.paymentId ?? null, batch_id: t.batchId ?? null },
  });
  return { created: true };
}

export interface AdminNotice {
  type: string;
  title: string;
  body: string;
  orderId?: string | null;
  metadata?: Record<string, unknown>;
}

/** Notifikasi admin tidak boleh menggagalkan pencatatan uang, tetapi kegagalannya dicatat. */
// deno-lint-ignore no-explicit-any
export async function notifyAdmin(db: any, n: AdminNotice): Promise<void> {
  const { error } = await db.from('sp_admin_notifications').insert({
    type: n.type,
    title: n.title,
    body: n.body,
    order_id: n.orderId ?? null,
    metadata: n.metadata ?? {},
    read: false,
  });
  if (error) console.error(`[payments] notifikasi admin ${n.type} gagal disimpan:`, error.code ?? 'tidak diketahui');
}
