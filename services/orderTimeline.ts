// orderTimeline.ts — linimasa status order polis (v2.35.0).
//
// Gateway `get_order_timeline` mengirim fakta mentah (stempel waktu order,
// pembayaran, dan perubahan status dari audit log). Modul ini menyusunnya
// menjadi langkah yang dibaca agen: Diajukan → Ditinjau → Keputusan asuransi →
// Dibayar → Polis terbit. Penyusunan murni supaya bisa diuji tanpa jaringan.
//
// Order yang ditolak belum selesai: mitra memperbaikinya lalu mengirim ulang
// (resubmit_order). Jadi langkah yang menolak ditandai merah, langkah sesudahnya
// tetap menunggu, dan layarnya terus diperbarui.

import { callGateway } from './db';

export interface OrderTimelineEvent {
  at: string;
  from: string | null;
  to: string;
}

export interface OrderTimelineFacts {
  order_id: string;
  order_number: string;
  status: string;
  created_at: string | null;
  reviewed_at: string | null;
  insurer_decision: string | null;
  insurer_decision_at: string | null;
  payment_status: string | null;
  paid_at: string | null;
  issued_at: string | null;
  policy_number: string | null;
  cancel_reason: string | null;
  /** Mitra sudah memperbaiki atas keputusan asuransi, jadi asuransi yang memutuskan lagi. */
  back_to_insurer?: boolean;
  events: OrderTimelineEvent[];
}

export type TimelineStepKey = 'SUBMITTED' | 'REVIEWED' | 'INSURER' | 'PAID' | 'ISSUED' | 'CLOSED';
export type TimelineStepState = 'done' | 'current' | 'pending' | 'failed' | 'skipped';

export interface TimelineStep {
  key: TimelineStepKey;
  label: string;
  /** Keterangan singkat di bawah label, mis. "Disetujui". */
  detail: string | null;
  at: string | null;
  state: TimelineStepState;
}

export interface OrderTimeline {
  steps: TimelineStep[];
  /** 0..1, porsi langkah yang selesai (untuk bilah progres). */
  progress: number;
  /** Tidak ada lagi yang berubah: polling bisa berhenti. */
  isFinal: boolean;
  events: Array<OrderTimelineEvent & { label: string }>;
}

const STATUS_LABEL_ID: Record<string, string> = {
  SUBMITTED: 'Diajukan',
  UNDER_REVIEW: 'Sedang ditinjau',
  APPROVED: 'Disetujui',
  ISSUED: 'Polis terbit',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
};

export function statusLabelId(status: string | null | undefined): string {
  const s = String(status ?? '').toUpperCase();
  return STATUS_LABEL_ID[s] ?? (s ? s.replace(/_/g, ' ').toLowerCase() : '-');
}

const up = (v: string | null | undefined) => String(v ?? '').toUpperCase();

function firstEventAt(events: OrderTimelineEvent[], statuses: string[]): string | null {
  const hit = events.find((e) => statuses.includes(up(e.to)));
  return hit?.at ?? null;
}

export function isPaid(f: Pick<OrderTimelineFacts, 'paid_at' | 'payment_status'>): boolean {
  return Boolean(f.paid_at) || ['PAID', 'WAIVED'].includes(up(f.payment_status));
}

export function buildOrderTimeline(f: OrderTimelineFacts): OrderTimeline {
  const status = up(f.status);
  const events = [...(f.events ?? [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const decision = up(f.insurer_decision);
  const cancelled = status === 'CANCELLED';
  // Portal Asuransi menyimpan DECLINED; catatan lama dari API mitra REJECTED.
  const declined = decision === 'DECLINED' || decision === 'REJECTED';
  const rejected = status === 'REJECTED';
  const rejectedBySurepath = rejected && !declined;
  const asked = status === 'UNDER_REVIEW' && decision === 'REQUEST_INFO';
  const approved = !rejected && (decision === 'APPROVED' || ['APPROVED', 'ISSUED'].includes(status));
  const reachedReview = ['UNDER_REVIEW', 'APPROVED', 'ISSUED'].includes(status) || Boolean(f.reviewed_at) || Boolean(f.back_to_insurer) || declined;
  const paid = isPaid(f);
  const issued = status === 'ISSUED' || Boolean(f.issued_at);

  const steps: TimelineStep[] = [
    { key: 'SUBMITTED', label: 'Diajukan', detail: null, at: f.created_at, state: 'done' },
    {
      key: 'REVIEWED',
      label: 'Ditinjau SurePath',
      detail: rejectedBySurepath ? 'Ditolak, perlu diperbaiki' : null,
      at: f.reviewed_at ?? firstEventAt(events, rejectedBySurepath ? ['REJECTED'] : ['UNDER_REVIEW', 'APPROVED']),
      state: rejectedBySurepath ? 'failed' : reachedReview ? 'done' : 'pending',
    },
    {
      key: 'INSURER',
      label: 'Keputusan asuransi',
      detail: approved ? 'Disetujui' : declined ? 'Ditolak, perlu diperbaiki' : asked ? 'Meminta tambahan' : null,
      at: rejectedBySurepath ? null : f.insurer_decision_at ?? firstEventAt(events, ['APPROVED']),
      state: approved ? 'done' : declined ? 'failed' : 'pending',
    },
    {
      key: 'PAID',
      label: 'Dibayar',
      detail: up(f.payment_status) === 'WAIVED' && !f.paid_at ? 'Dibebaskan' : paid ? null : issued ? 'Menunggu pembayaran' : null,
      at: f.paid_at,
      state: paid ? 'done' : 'pending',
    },
    {
      key: 'ISSUED',
      label: 'Polis terbit',
      detail: f.policy_number ? `No. ${f.policy_number}` : null,
      at: f.issued_at ?? firstEventAt(events, ['ISSUED']),
      state: issued ? 'done' : 'pending',
    },
  ];

  if (cancelled) {
    for (const s of steps) if (s.state === 'pending') s.state = 'skipped';
    steps.push({
      key: 'CLOSED',
      label: 'Dibatalkan',
      detail: f.cancel_reason ? String(f.cancel_reason).slice(0, 140) : null,
      at: firstEventAt(events, [status]),
      state: 'failed',
    });
  } else if (!rejected) {
    // Langkah aktif: langkah pertama yang belum selesai. Polis bisa terbit
    // sebelum dibayar (tagihan agen 30 hari), jadi "Dibayar" tetap aktif.
    const next = steps.find((s) => s.state === 'pending');
    if (next) next.state = 'current';
  }

  const counted = steps.filter((s) => s.key !== 'CLOSED');
  const done = counted.filter((s) => s.state === 'done').length;
  const progress = cancelled ? 1 : done / counted.length;
  const isFinal = cancelled || (issued && paid);

  return {
    steps,
    progress,
    isFinal,
    events: events.map((e) => ({ ...e, label: statusLabelId(e.to) })),
  };
}

/** Status yang tidak akan berubah lagi, dari baris order saja (tanpa linimasa). */
export function isFinalOrder(o: { status?: string | null; paid_at?: string | null; payment_status?: string | null }): boolean {
  const s = up(o.status);
  if (s === 'CANCELLED') return true;
  return s === 'ISSUED' && isPaid({ paid_at: o.paid_at ?? null, payment_status: o.payment_status ?? null });
}

export async function getOrderTimeline(orderId: string): Promise<{ timeline: OrderTimeline | null; facts: OrderTimelineFacts | null; error: string | null }> {
  const res = await callGateway('get_order_timeline', { order_id: orderId });
  const facts = res.data as OrderTimelineFacts | undefined;
  if (res.error || !facts?.order_id) return { timeline: null, facts: null, error: res.error ?? 'Linimasa belum bisa dimuat.' };
  return { timeline: buildOrderTimeline(facts), facts, error: null };
}
