// orderWrite.ts — tulis order dengan kunci optimis pada updated_at.
//
// vehicle_details adalah satu jsonb yang ditulis dari beberapa tempat (dokumen,
// persetujuan SPPA, hasil foto, keputusan, perbaikan). Membaca lalu menulis
// tanpa kunci bisa menghapus tulisan yang datang di antaranya. `build` menerima
// baris terbaru dan mengembalikan perubahan, atau jawaban untuk berhenti
// (mis. status sudah berubah).
import type { ActionResult, GatewayContext } from './types.ts';

// deno-lint-ignore no-explicit-any
export type OrderRow = Record<string, any>;
export type WriteOutcome =
  | { ok: true; before: OrderRow; after: OrderRow }
  | { ok: false; error: unknown }
  | { ok: false; stop: ActionResult };

const ATTEMPTS = 4;

export async function writeOrder(
  db: GatewayContext['db'],
  orderId: string,
  build: (order: OrderRow) => Promise<{ patch: OrderRow } | { stop: ActionResult }>,
): Promise<WriteOutcome> {
  for (let i = 0; i < ATTEMPTS; i++) {
    const { data: order, error } = await db.from('sp_policy_orders').select('*').eq('id', orderId).maybeSingle();
    if (error) return { ok: false, error };
    if (!order) return { ok: false, stop: { status: 404, body: { error: 'Order tidak ditemukan' } } };
    const built = await build(order as OrderRow);
    if ('stop' in built) return { ok: false, stop: built.stop };
    let q = db.from('sp_policy_orders')
      .update({ ...built.patch, updated_at: new Date().toISOString() })
      .eq('id', orderId).eq('status', order.status);
    q = order.updated_at ? q.eq('updated_at', order.updated_at) : q.is('updated_at', null);
    const { data: after, error: updErr } = await q.select('*').maybeSingle();
    if (updErr) return { ok: false, error: updErr };
    if (after) return { ok: true, before: order as OrderRow, after: after as OrderRow };
  }
  return { ok: false, stop: { status: 409, body: { error: 'Order ini baru saja berubah. Muat ulang, lalu coba lagi.', code: 'ORDER_CHANGED' } } };
}
