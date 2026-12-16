// insurerOrderQueue.ts — antrean pengajuan di portal Insurer (v2.43.0).
// Saringan sumber, urutan, halaman, lama menunggu, dan templat alasan
// keputusan. Murni (tanpa React) supaya bisa dites.
import { agentCodeSearchText } from './insurerAgentCode';

export type OrderSourceFilter = 'ALL' | 'MITRA' | 'LANGSUNG';
export type OrderSort = 'newest' | 'oldest' | 'premium';

export interface QueueOrder {
  id: string;
  status: string;
  order_number?: string | null;
  client_name?: string | null;
  product_name?: string | null;
  policy_number?: string | null;
  total_premium?: number | null;
  created_at: string;
  agent_code?: string | null;
  order_source?: 'MITRA' | 'LANGSUNG' | null;
}

export const ORDER_PAGE_SIZE = 20;

/** Pengajuan yang masih menunggu keputusan asuransi. */
export const WAITING_ORDER_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'REQUEST_INFO'];

export function orderSourceOf(o: Pick<QueueOrder, 'agent_code' | 'order_source'>): 'MITRA' | 'LANGSUNG' {
  return o.order_source === 'MITRA' || (o.agent_code ?? '').trim() ? 'MITRA' : 'LANGSUNG';
}

export function filterInsurerOrders<T extends QueueOrder>(
  orders: T[],
  opts: { status: string; query: string; source: OrderSourceFilter; sort: OrderSort },
): T[] {
  const q = opts.query.trim().toLowerCase();
  const out = orders.filter((o) => {
    if (opts.status !== 'ALL' && o.status !== opts.status) return false;
    if (opts.source !== 'ALL' && orderSourceOf(o) !== opts.source) return false;
    if (!q) return true;
    return [o.order_number, o.client_name, o.product_name, o.policy_number]
      .some((v) => (v ?? '').toLowerCase().includes(q))
      || agentCodeSearchText(o).includes(q);
  });
  const time = (o: QueueOrder) => Date.parse(o.created_at) || 0;
  out.sort((a, b) => {
    if (opts.sort === 'premium') return (b.total_premium ?? 0) - (a.total_premium ?? 0) || time(b) - time(a);
    return opts.sort === 'oldest' ? time(a) - time(b) : time(b) - time(a);
  });
  return out;
}

/** Potong daftar untuk halaman 1..n (tampil bertambah, bukan pindah halaman). */
export function pageOf<T>(list: T[], pages: number, size = ORDER_PAGE_SIZE): { items: T[]; hasMore: boolean; remaining: number } {
  const n = Math.max(1, Math.floor(pages)) * size;
  const items = list.slice(0, n);
  return { items, hasMore: list.length > n, remaining: Math.max(0, list.length - n) };
}

/**
 * Lama pengajuan menunggu keputusan, untuk label kecil di kartu.
 * Null bila status sudah diputuskan. `late` bila lewat 24 jam.
 */
export function waitingLabel(o: Pick<QueueOrder, 'status' | 'created_at'>, now = Date.now()): { text: string; late: boolean } | null {
  if (!WAITING_ORDER_STATUSES.includes(o.status)) return null;
  const t = Date.parse(o.created_at);
  if (!Number.isFinite(t)) return null;
  const mins = Math.max(0, Math.floor((now - t) / 60_000));
  const late = mins >= 24 * 60;
  if (mins < 60) return { text: `Menunggu ${Math.max(1, mins)} mnt`, late };
  const hours = Math.floor(mins / 60);
  if (hours < 24) return { text: `Menunggu ${hours} jam`, late };
  return { text: `Menunggu ${Math.floor(hours / 24)} hari`, late };
}

/** Templat catatan keputusan. Asuransi tetap bisa mengubah teksnya. */
export const ORDER_DECISION_TEMPLATES: Record<'REQUEST_INFO' | 'DECLINED', string[]> = {
  REQUEST_INFO: [
    'Foto kendaraan kurang jelas, mohon kirim ulang dengan pencahayaan cukup.',
    'Mohon lengkapi foto STNK yang masih berlaku.',
    'Mohon kirim foto nomor rangka dan nomor mesin.',
    'Mohon konfirmasi penggunaan kendaraan (pribadi atau usaha).',
  ],
  DECLINED: [
    'Kendaraan di luar ketentuan usia pertanggungan.',
    'Ditemukan kerusakan yang belum diperbaiki pada foto survei.',
    'Penggunaan kendaraan tidak sesuai produk yang diajukan.',
    'Nilai pertanggungan tidak sesuai harga pasar kendaraan.',
  ],
};

/** Tambahkan templat ke catatan tanpa menduplikasi kalimat yang sama. */
export function appendTemplate(notes: string, tpl: string): string {
  const cur = notes.trim();
  if (!cur) return tpl;
  if (cur.includes(tpl)) return cur;
  return `${cur} ${tpl}`;
}
