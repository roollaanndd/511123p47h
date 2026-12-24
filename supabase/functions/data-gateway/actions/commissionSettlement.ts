// commissionSettlement.ts: tombol "Bayar" di buku komisi.
//
// Kode aplikasi TIDAK PERNAH mengkredit komisi yang terhubung ke order dan
// TIDAK PERNAH menulis commission_credited_at. Trigger produksi
// sp_orders_payment_lifecycle mencairkan komisi, override dan koin sekaligus,
// satu kali, dalam satu transaksi. Fungsi ini hanya menyentuh baris order supaya
// trigger mencoba lagi, lalu membaca hasilnya. Balasan yang hilang di jalan
// aman: hasil selalu dibaca ulang, bukan ditebak.
import { safeError } from '../../_shared/errorMap.ts';

// deno-lint-ignore no-explicit-any
type Row = Record<string, any>;
export type SettleResult =
  | { ok: true; row: Row; already_credited: boolean }
  | { ok: false; status: number; body: { error: string; code: string } };

const refuse = (status: number, code: string, error: string): SettleResult => ({ ok: false, status, body: { error, code } });
const dbError = (e: unknown): SettleResult => { const s = safeError(e, 500); return { ok: false, status: s.status, body: s.body }; };

const NOT_THIS_ROW = 'Komisi order ini sudah selesai dicairkan, tetapi bukan lewat baris ini. Cek riwayat dompet agen, lalu batalkan baris ini bila dobel.';

// deno-lint-ignore no-explicit-any
export async function settleOrderCommission(db: any, commission: Row): Promise<SettleResult> {
  if (commission.status !== 'PENDING') {
    return refuse(409, 'COMMISSION_NOT_PENDING', 'Hanya komisi berstatus menunggu yang bisa dibayar.');
  }
  if (!commission.order_id) {
    return refuse(409, 'ORDER_NOT_SETTLED', 'Komisi ini tidak terhubung ke order. Gunakan Kredit Manual (persetujuan Master Admin).');
  }
  const orderId = String(commission.order_id);
  const readOrder = () => db.from('sp_policy_orders').select('*').eq('id', orderId).maybeSingle();
  const readRow = () => db.from('sp_commissions').select('*').eq('id', commission.id).maybeSingle();

  const { data: order, error: orderErr } = await readOrder();
  if (orderErr) return dbError(orderErr);
  if (!order) return refuse(409, 'ORDER_NOT_SETTLED', 'Order untuk komisi ini tidak ditemukan.');
  if (order.status !== 'ISSUED') {
    return refuse(409, 'ORDER_NOT_SETTLED', 'Polis belum terbit. Komisi cair otomatis setelah polis terbit dan premi lunas.');
  }
  if (order.payment_status !== 'PAID') {
    return refuse(409, 'ORDER_NOT_SETTLED', 'Premi nasabah belum lunas. Komisi cair otomatis begitu pembayarannya tercatat.');
  }
  if (!('commission_credited_at' in order)) {
    return refuse(503, 'SETTLEMENT_NOT_READY', 'Pencairan komisi oleh database belum aktif. Hubungi tim teknis SurePath.');
  }

  // Dompet pernah dikredit untuk order ini (jalur lama) tetapi barisnya masih
  // menunggu: cukup rapikan statusnya. Menyentuh order di sini akan membuat
  // trigger mengkredit sekali lagi.
  const { data: prior, error: priorErr } = await db.from('sp_wallet_transactions')
    .select('id').eq('agent_id', String(commission.agent_id)).eq('type', 'COMMISSION_CREDIT')
    .in('reference_id', [String(commission.id), orderId]).limit(1).maybeSingle();
  if (priorErr) return dbError(priorErr);
  if (prior) {
    const { data: other, error: otherErr } = await db.from('sp_commissions')
      .select('id').eq('order_id', orderId).eq('status', 'PAID').neq('id', commission.id).limit(1).maybeSingle();
    if (otherErr) return dbError(otherErr);
    if (other) return refuse(409, 'COMMISSION_ROW_NOT_SETTLED', NOT_THIS_ROW);
    const { data: marked, error: markErr } = await db.from('sp_commissions')
      .update({ status: 'PAID', paid_at: new Date().toISOString() })
      .eq('id', commission.id).eq('status', 'PENDING').select('*').maybeSingle();
    if (markErr) return dbError(markErr);
    if (marked) return { ok: true, row: marked, already_credited: true };
    // Dicairkan pihak lain di antara dua baca: laporkan keadaan sebenarnya.
    const { data: current } = await readRow();
    if (current?.status === 'PAID') return { ok: true, row: current, already_credited: true };
    return refuse(409, 'CONFLICT', 'Status komisi baru saja berubah. Muat ulang halaman.');
  }
  if (order.commission_credited_at) return refuse(409, 'COMMISSION_ROW_NOT_SETTLED', NOT_THIS_ROW);

  // Hanya menyentuh baris; syaratnya diulang supaya order yang baru dibatalkan
  // atau baru dicairkan pihak lain tidak ikut tersentuh.
  const { data: touched, error: touchErr } = await db.from('sp_policy_orders')
    .update({ updated_at: new Date().toISOString() })
    .eq('id', orderId).eq('status', 'ISSUED').eq('payment_status', 'PAID').is('commission_credited_at', null)
    .select('id').maybeSingle();

  const { data: after, error: afterErr } = await readOrder();
  if (afterErr) return dbError(afterErr);
  if (!after?.commission_credited_at) {
    if (touchErr) {
      console.error('settleOrderCommission: order update failed', orderId, touchErr.code ?? 'unknown');
      return refuse(500, 'COMMISSION_SETTLE_FAILED', 'Pencairan komisi belum berhasil. Muat ulang halaman, lalu pilih Bayar lagi. Mengulang aman, komisi hanya cair sekali.');
    }
    const { data: failure } = await db.from('sp_admin_notifications')
      .select('metadata').eq('type', 'COMMISSION_SETTLE_FAILED').eq('order_id', orderId)
      .order('created_at', { ascending: false }).limit(1).maybeSingle();
    if (!failure) {
      return refuse(503, 'SETTLEMENT_NOT_READY', 'Database tidak mencairkan komisi ini. Belum ada uang yang bergerak. Hubungi tim teknis SurePath.');
    }
    const state = String(failure.metadata?.sqlstate ?? '').replace(/[^0-9A-Z]/gi, '').slice(0, 5);
    return refuse(500, 'COMMISSION_SETTLE_FAILED',
      `Pencairan komisi gagal lagi dan dibatalkan utuh, jadi belum ada uang yang bergerak. Penyebabnya perlu diperbaiki dulu${state ? ` (kode ${state})` : ''}, lalu pilih Bayar lagi.`);
  }

  const { data: row, error: rowErr } = await readRow();
  if (rowErr) return dbError(rowErr);
  if (row?.status !== 'PAID') return refuse(409, 'COMMISSION_ROW_NOT_SETTLED', NOT_THIS_ROW);
  return { ok: true, row, already_credited: !touched && !touchErr };
}
