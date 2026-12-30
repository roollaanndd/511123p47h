// Umur antrean di Antrean Kerja admin (v2.68.0, temuan audit admin 16 Des:
// daftar kerja tidak punya umur antrean, jadi admin tidak tahu mana yang
// mendesak). Murni, tanpa React, supaya mudah diuji.

import { lastRevision } from '../supabase/functions/_shared/orderRevision';

export const QUEUE_WARN_HOURS = 12;
export const QUEUE_SLA_HOURS = 24;

export type AgeTone = 'fresh' | 'warn' | 'late';

export interface QueueOrderLike {
  status?: string | null;
  created_at?: string | null;
  reviewed_at?: string | null;
  updated_at?: string | null;
  insurer_decision?: string | null;
  vehicle_details?: unknown;
}

const WAITING_REVIEW = new Set(['SUBMITTED', 'UNDER_REVIEW']);

/** Sejak kapan order menunggu tindakan admin, atau null bila tidak menunggu. */
export function waitingSince(o: QueueOrderLike): string | null {
  const s = String(o.status ?? '');
  // Order yang diperbaiki mitra menunggu lagi sejak dikirim ulang.
  if (WAITING_REVIEW.has(s)) return lastRevision(o.vehicle_details)?.at ?? o.created_at ?? null;
  // Disetujui, menunggu dokumen polis diterbitkan.
  if (s === 'APPROVED') return o.reviewed_at ?? o.updated_at ?? o.created_at ?? null;
  return null;
}

export interface QueueAge {
  hours: number;
  label: string;
  tone: AgeTone;
}

export function queueAge(since: string | null | undefined, now: number = Date.now()): QueueAge | null {
  if (!since) return null;
  const t = Date.parse(since);
  if (!Number.isFinite(t)) return null;
  const hours = Math.max(0, (now - t) / 3_600_000);
  const h = Math.floor(hours);
  const label = h < 1 ? 'kurang dari 1 jam' : h < 48 ? `${h} jam` : `${Math.floor(h / 24)} hari`;
  const tone: AgeTone = hours >= QUEUE_SLA_HOURS ? 'late' : hours >= QUEUE_WARN_HOURS ? 'warn' : 'fresh';
  return { hours, label, tone };
}

/** Urutkan dari yang paling lama menunggu; yang tidak menunggu di belakang. */
export function sortOldestWaitingFirst<T extends QueueOrderLike>(orders: T[]): T[] {
  const key = (o: T) => {
    const s = waitingSince(o);
    const t = s ? Date.parse(s) : NaN;
    return Number.isFinite(t) ? t : Number.POSITIVE_INFINITY;
  };
  return [...orders].sort((a, b) => key(a) - key(b));
}

export interface QueueSummary {
  waiting: number;
  late: number;
  oldest: QueueAge | null;
}

export function summarizeQueue(orders: QueueOrderLike[], now: number = Date.now()): QueueSummary {
  let waiting = 0;
  let late = 0;
  let oldest: QueueAge | null = null;
  for (const o of orders) {
    const age = queueAge(waitingSince(o), now);
    if (!age) continue;
    waiting++;
    if (age.tone === 'late') late++;
    if (!oldest || age.hours > oldest.hours) oldest = age;
  }
  return { waiting, late, oldest };
}
