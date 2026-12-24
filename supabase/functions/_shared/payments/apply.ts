// payments/apply.ts — SATU-SATUNYA jalan sebuah order atau batch menjadi lunas.
//
// Dipakai notifikasi gateway, cek status, dan transfer manual. Urutannya:
//   1. cocokkan tagihan, mata uang dan nominal,
//   2. klaim baris sp_payments menjadi PAID,
//   3. set payment_status='PAID' di order (atau status PAID di batch),
//   4. tandai pembayaran ini sebagai pelunas (applied_at, unik per order/batch).
// Setiap langkah aman diulang. Bila proses mati di tengah, pemanggilan
// berikutnya dengan pembayaran yang sama melanjutkan sisanya.
//
// KODE INI TIDAK MENGKREDIT KOMISI. Trigger database
// sp_orders_payment_lifecycle mencairkan komisi, override dan koin satu kali
// saat order ISSUED dan payment_status='PAID'. Mengkredit di sini juga akan
// membayar agen dua kali. Bila trigger tidak bekerja, admin diberi tahu; tidak
// ada pencairan cadangan diam-diam. Lihat docs/PAYMENT_READINESS.md bagian 3.

import { BILL_CURRENCY } from './types.ts';
import { isClosed, isPaid, PAYABLE_ORDER_SELECT } from './payable.ts';
import { createRefundTask, notifyAdmin, type RefundReason } from './refunds.ts';
import { checkSettlementReadiness } from './settings.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;

export interface VerifiedPayment {
  /** Harus sama dengan sp_payments.provider. */
  provider: string;
  externalId: string;
  amount: number | null;
  currency: string | null;
  method: string | null;
  paidAt: string | null;
}

export interface PaidEvent {
  // deno-lint-ignore no-explicit-any
  db: any;
  kind: 'order' | 'batch';
  target: Row;
  amount: number;
  method: string | null;
}

export interface ApplyDeps {
  // deno-lint-ignore no-explicit-any
  db: any;
  /** Kabar ke nasabah, agen dan admin. Dipanggil sekali; kegagalannya tidak membatalkan pembayaran. */
  onPaid?: (e: PaidEvent) => Promise<void>;
  now?: () => Date;
}

export type Settlement = 'SETTLED' | 'WAITING_FOR_ISSUE' | 'NOT_SETTLED' | 'NOT_APPLICABLE';

export type ApplyResult =
  | { outcome: 'APPLIED'; settlement: Settlement }
  | { outcome: 'ALREADY_APPLIED' }
  | { outcome: 'UNKNOWN_BILL' }
  | { outcome: 'REFUND_TASK'; reason: RefundReason };

const ORDER_SELECT = `${PAYABLE_ORDER_SELECT}, commission_credited_at, ai_score, ai_verdict`;
const BATCH_SELECT = 'id, batch_number, client_id, company_name, item_count, total_amount, status';

/** Kesalahan database selalu melempar supaya gateway mengirim ulang (500). */
function check<T>(res: { data: T; error: { code?: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what} (${res.error.code ?? 'tidak diketahui'})`);
  return res.data;
}

export async function applyVerifiedPayment(deps: ApplyDeps, p: VerifiedPayment): Promise<ApplyResult> {
  const { db } = deps;
  const nowIso = (deps.now?.() ?? new Date()).toISOString();

  const payment = check<Row | null>(await db.from('sp_payments')
    .select('id, order_id, batch_id, amount, status, provider, applied_at')
    .eq('external_id', p.externalId).maybeSingle(), 'Gagal membaca tagihan');
  if (!payment || payment.provider !== p.provider) {
    // Gateway mengirim ulang notifikasi yang sama; satu kabar per nomor tagihan
    // cukup. Gagal membaca = tetap memberi tahu.
    const { data: told } = await db.from('sp_admin_notifications').select('id')
      .eq('type', 'PAYMENT_UNKNOWN_BILL').eq('metadata->>external_id', p.externalId).limit(1).maybeSingle();
    if (!told) await notifyAdmin(db, {
      type: 'PAYMENT_UNKNOWN_BILL',
      title: 'Pembayaran masuk tanpa tagihan yang cocok',
      body: `Gateway ${p.provider} melaporkan pembayaran untuk tagihan ${p.externalId}, tetapi tagihan itu tidak ada di SurePath. Cocokkan dengan laporan gateway.`,
      metadata: { provider: p.provider, external_id: p.externalId, amount: p.amount },
    });
    return { outcome: 'UNKNOWN_BILL' };
  }
  if (payment.applied_at) return { outcome: 'ALREADY_APPLIED' };

  const kind = payment.batch_id ? 'batch' as const : 'order' as const;
  const loadTarget = async (): Promise<Row> => {
    const row = kind === 'batch'
      ? check<Row | null>(await db.from('sp_b2b_batches').select(BATCH_SELECT).eq('id', payment.batch_id).maybeSingle(), 'Gagal membaca batch')
      : check<Row | null>(await db.from('sp_policy_orders').select(ORDER_SELECT).eq('id', payment.order_id).maybeSingle(), 'Gagal membaca order');
    if (!row) throw new Error(`Pembayaran ${payment.id} tidak punya order atau batch`);
    return row;
  };
  let target = await loadTarget();
  const label = String((kind === 'batch' ? target.batch_number : target.order_number) ?? target.id);
  const toRefund = async (reason: RefundReason, note: string): Promise<ApplyResult> => {
    await createRefundTask(db, {
      reason, note, label,
      amount: p.amount,
      paymentId: payment.id,
      orderId: kind === 'order' ? target.id : null,
      batchId: kind === 'batch' ? target.id : null,
      commissionCredited: Boolean(target.commission_credited_at),
    });
    return { outcome: 'REFUND_TASK', reason };
  };

  const receipt = {
    payment_method: p.method,
    payment_channel: p.method,
    paid_amount: p.amount,
    paid_at: p.paidAt ?? nowIso,
    updated_at: nowIso,
  };

  // 1. Mata uang dan nominal, terhadap tagihan DAN terhadap order saat ini.
  //    Nominal yang tidak terbaca (null) selalu dianggap tidak cocok.
  if (payment.status !== 'PAID') {
    const billed = Math.round(Number(payment.amount));
    const due = Math.round(Number(kind === 'batch' ? target.total_amount : target.total_premium));
    if (p.currency !== BILL_CURRENCY || p.amount !== billed || billed !== due) {
      check(await db.from('sp_payments').update({ ...receipt, status: 'AMOUNT_MISMATCH' })
        .eq('id', payment.id).neq('status', 'PAID'), 'Gagal menandai nominal tidak cocok');
      return toRefund('AMOUNT_MISMATCH',
        `Tagihan ${p.externalId}: diterima ${p.currency ?? '?'} ${p.amount ?? '?'}, ditagih ${billed}, total sekarang ${due}. Order belum dianggap lunas.`);
    }
    // 2. Klaim. Notifikasi ganda yang bersamaan tidak mendapat baris, lalu
    //    lanjut ke langkah berikutnya yang juga aman diulang.
    check(await db.from('sp_payments').update({ ...receipt, status: 'PAID' })
      .eq('id', payment.id).neq('status', 'PAID'), 'Gagal mencatat pembayaran');
  }

  // 3. Lunaskan order atau batch.
  const closed = () => (kind === 'batch' ? target.status === 'CANCELLED' : isClosed(target));
  const paid = () => (kind === 'batch' ? ['PAID', 'ISSUED'].includes(String(target.status)) : isPaid(target));
  if (!closed() && !paid()) {
    const updated = kind === 'batch'
      ? check<Row | null>(await db.from('sp_b2b_batches').update({ status: 'PAID', updated_at: nowIso })
        .eq('id', target.id).in('status', ['SUBMITTED', 'INVOICED']).select(BATCH_SELECT).maybeSingle(), 'Gagal melunaskan batch')
      : check<Row | null>(await db.from('sp_policy_orders').update({ payment_status: 'PAID', paid_at: receipt.paid_at, updated_at: nowIso })
        .eq('id', target.id).neq('payment_status', 'PAID').in('status', ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'ISSUED'])
        .select(ORDER_SELECT).maybeSingle(), 'Gagal melunaskan order');
    // null = berubah di antara baca dan tulis; baca ulang lalu putuskan.
    target = updated ?? await loadTarget();
  }
  if (closed()) {
    return toRefund('PAID_AFTER_CANCEL', `Tagihan ${p.externalId} dibayar setelah ${label} dibatalkan atau ditolak.`);
  }
  if (!paid()) throw new Error(`${label} belum bisa ditandai lunas (status ${target.status})`);

  // 4. Satu pembayaran pelunas per order/batch. Pembayaran kedua ditolak indeks
  //    unik di database, jadi dua pelunasan bersamaan pun ketahuan.
  const applied = await db.from('sp_payments').update({ applied_at: nowIso })
    .eq('id', payment.id).is('applied_at', null).select('id').maybeSingle();
  if (applied.error?.code === '23505') {
    return toRefund('DUPLICATE_PAYMENT', `${label} sudah lunas oleh pembayaran lain. Tagihan ${p.externalId} adalah pembayaran kedua.`);
  }
  if (!check(applied, 'Gagal menandai pembayaran pelunas')) return { outcome: 'ALREADY_APPLIED' };

  if (kind === 'batch') {
    check(await db.from('sp_b2b_batch_items').update({ status: 'READY', updated_at: nowIso })
      .eq('batch_id', target.id).eq('status', 'PENDING'), 'Gagal menyiapkan unit batch');
  }

  const settlement = kind === 'batch' ? 'NOT_APPLICABLE' as const : await verifySettlement(db, target, label);
  try {
    await deps.onPaid?.({ db, kind, target, amount: Number(p.amount), method: p.method });
  } catch (e) {
    console.error('[payments] kabar pembayaran gagal dikirim:', e instanceof Error ? e.message : String(e));
  }
  return { outcome: 'APPLIED', settlement };
}

/**
 * Pastikan trigger benar-benar mencairkan (atau siap mencairkan) penghasilan
 * agen. Trigger mengisi commission_credited_at pada UPDATE yang sama, jadi
 * order ISSUED + PAID tanpa kolom itu berarti trigger tidak ada atau gagal.
 */
// deno-lint-ignore no-explicit-any
async function verifySettlement(db: any, order: Row, label: string): Promise<Settlement> {
  let problem: string | null = null;
  let state: Settlement = 'SETTLED';
  if (order.status !== 'ISSUED') {
    state = 'WAITING_FOR_ISSUE';
    const ready = await checkSettlementReadiness(db);
    if (ready.ready === false) problem = ready.detail;
  } else if (!order.commission_credited_at) {
    state = 'NOT_SETTLED';
    problem = 'order sudah terbit dan lunas, tetapi commission_credited_at masih kosong';
  }
  if (problem) {
    console.error(`[payments] KOMISI TIDAK CAIR untuk ${label}: ${problem}`);
    await notifyAdmin(db, {
      type: 'SETTLEMENT_NOT_RUN',
      title: `Komisi belum cair otomatis (${label})`,
      body: `Pembayaran sudah tercatat, tetapi pencairan komisi oleh database tidak berjalan: ${problem}. Jangan mengkredit dompet secara manual sebelum penyebabnya jelas; pencairan otomatis bisa menyusul dan agen dibayar dua kali.`,
      orderId: order.id,
      metadata: { problem },
    });
  }
  return state;
}
