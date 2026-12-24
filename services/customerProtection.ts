// Status perlindungan nasabah, dihitung hanya dari order di server.
//
// Aturan: perlindungan hanya disebut "aktif" bila polisnya sudah terbit
// (ISSUED) dan hari ini masih di dalam masa berlakunya. Order yang masih
// diproses, dibatalkan, ditolak, atau polis yang sudah berakhir bukan
// perlindungan, dan layar tidak boleh menyebutnya begitu.

import type { SpPolicyOrder } from './dbTypes';
import { localTodayISO, toIsoDate } from '../supabase/functions/_shared/policyTerm';

/** Order yang masih berjalan dan belum menjadi polis. */
const IN_PROCESS = new Set(['SUBMITTED', 'UNDER_REVIEW', 'APPROVED']);

type OrderLike = Pick<SpPolicyOrder, 'status' | 'start_date' | 'end_date'>;

/** Keadaan sebuah polis yang sudah terbit terhadap hari ini. */
export type IssuedPhase = 'ACTIVE' | 'NOT_STARTED' | 'ENDED' | 'NO_PERIOD';

export function issuedPhase(order: OrderLike, now: Date = new Date()): IssuedPhase | null {
  if (order.status !== 'ISSUED') return null;
  const end = toIsoDate(order.end_date);
  if (!end) return 'NO_PERIOD';
  const today = localTodayISO(now);
  if (end < today) return 'ENDED';
  const start = toIsoDate(order.start_date);
  return start && start > today ? 'NOT_STARTED' : 'ACTIVE';
}

export const isActivePolicy = (order: OrderLike, now?: Date): boolean =>
  issuedPhase(order, now) === 'ACTIVE';

export type CustomerProtection<T extends OrderLike> =
  /** Ada polis berlaku; `until` = tanggal berakhir yang paling dekat. */
  | { kind: 'ACTIVE'; policies: T[]; nearest: T; until: string }
  /** Polis sudah terbit, tetapi belum mulai atau masa berlakunya tidak tercatat. */
  | { kind: 'ISSUED'; order: T; startsOn: string | null }
  /** Belum ada polis, pengajuan terbaru masih berjalan. */
  | { kind: 'PROCESSING'; order: T; count: number }
  /** Tidak ada perlindungan. `endedOn` terisi bila polis terakhir sudah berakhir. */
  | { kind: 'NONE'; endedOn: string | null };

/** `orders` diurutkan dari yang terbaru, seperti jawaban get_my_orders. */
export function customerProtection<T extends OrderLike>(orders: T[], now: Date = new Date()): CustomerProtection<T> {
  const active = orders
    .filter(o => isActivePolicy(o, now))
    .sort((a, b) => toIsoDate(a.end_date)!.localeCompare(toIsoDate(b.end_date)!));
  if (active.length > 0) {
    return { kind: 'ACTIVE', policies: active, nearest: active[0], until: toIsoDate(active[0].end_date)! };
  }

  const issued = orders.find(o => ['NOT_STARTED', 'NO_PERIOD'].includes(issuedPhase(o, now) ?? ''));
  if (issued) {
    return {
      kind: 'ISSUED',
      order: issued,
      startsOn: issuedPhase(issued, now) === 'NOT_STARTED' ? toIsoDate(issued.start_date) : null,
    };
  }

  const running = orders.filter(o => IN_PROCESS.has(o.status));
  if (running.length > 0) return { kind: 'PROCESSING', order: running[0], count: running.length };

  const ended = orders
    .filter(o => issuedPhase(o, now) === 'ENDED')
    .map(o => toIsoDate(o.end_date)!)
    .sort();
  return { kind: 'NONE', endedOn: ended.at(-1) ?? null };
}

/** Label status order untuk nasabah. "Aktif" hanya untuk polis yang berlaku. */
export function customerOrderStatusLabel(order: OrderLike, now: Date = new Date()): { id: string; en: string } {
  switch (issuedPhase(order, now)) {
    case 'ACTIVE': return { id: 'Polis aktif', en: 'Active' };
    case 'NOT_STARTED': return { id: 'Polis terbit, belum mulai', en: 'Issued, not started' };
    case 'ENDED': return { id: 'Polis berakhir', en: 'Ended' };
    case 'NO_PERIOD': return { id: 'Polis terbit', en: 'Issued' };
    default: break;
  }
  switch (order.status) {
    case 'SUBMITTED': return { id: 'Menunggu pemeriksaan', en: 'Pending review' };
    case 'UNDER_REVIEW': return { id: 'Sedang diperiksa', en: 'Under review' };
    case 'APPROVED': return { id: 'Disetujui, polis belum terbit', en: 'Approved, not issued yet' };
    case 'REJECTED': return { id: 'Ditolak', en: 'Rejected' };
    case 'CANCELLED': return { id: 'Dibatalkan', en: 'Cancelled' };
    default: return { id: String(order.status), en: String(order.status) };
  }
}
