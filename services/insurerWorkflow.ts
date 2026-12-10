// insurerWorkflow.ts — tahap kerja pengajuan di mata PENANGGUNG.
//
// Murni data underwriting: modul ini sengaja tidak menyentuh agen, komisi, atau
// akun pengaju. Dipakai beranda Portal Insurer untuk papan alur dan antrean
// "perlu aksi" (keputusan → e-polis → terbit).

export type InsurerStage = 'DECISION' | 'INFO' | 'EPOLICY' | 'ISSUED' | 'CLOSED';

export interface WorkflowOrder {
  id: string;
  status: string;
  insurer_decision?: 'APPROVED' | 'REQUEST_INFO' | 'DECLINED' | null;
  policy_document_url?: string | null;
  created_at: string;
  insurer_decision_at?: string | null;
  issued_at?: string | null;
}

export type SlaLevel = 'ok' | 'warn' | 'late';

export const SLA_WARN_HOURS = 24;
export const SLA_LATE_HOURS = 72;

export function insurerStage(o: WorkflowOrder): InsurerStage {
  if (o.status === 'ISSUED' || (o.status === 'APPROVED' && o.policy_document_url)) return 'ISSUED';
  if (o.status === 'APPROVED') return 'EPOLICY';
  if (o.status === 'REJECTED' || o.status === 'CANCELLED') return 'CLOSED';
  if (o.status === 'UNDER_REVIEW' && o.insurer_decision === 'REQUEST_INFO') return 'INFO';
  return 'DECISION';
}

/** Jam sejak waktu acuan (dibulatkan ke bawah, tidak pernah negatif). */
export function ageHours(iso: string | null | undefined, now: number = Date.now()): number {
  const t = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((now - t) / 3_600_000));
}

export function slaLevel(hours: number): SlaLevel {
  return hours >= SLA_LATE_HOURS ? 'late' : hours >= SLA_WARN_HOURS ? 'warn' : 'ok';
}

export function ageLabel(hours: number): string {
  if (hours < 1) return 'baru saja';
  if (hours < 24) return `${hours} jam`;
  return `${Math.floor(hours / 24)} hari`;
}

export function summarizeWorkflow<T extends WorkflowOrder>(orders: T[], now: number = Date.now()): {
  counts: Record<InsurerStage, number>;
  decisionQueue: Array<{ order: T; hours: number; level: SlaLevel }>;
  epolicyQueue: Array<{ order: T; hours: number; level: SlaLevel }>;
  lateCount: number;
} {
  const counts: Record<InsurerStage, number> = { DECISION: 0, INFO: 0, EPOLICY: 0, ISSUED: 0, CLOSED: 0 };
  const decisionQueue: Array<{ order: T; hours: number; level: SlaLevel }> = [];
  const epolicyQueue: Array<{ order: T; hours: number; level: SlaLevel }> = [];
  for (const order of orders) {
    const stage = insurerStage(order);
    counts[stage] += 1;
    if (stage === 'DECISION') {
      const hours = ageHours(order.created_at, now);
      decisionQueue.push({ order, hours, level: slaLevel(hours) });
    } else if (stage === 'EPOLICY') {
      const hours = ageHours(order.insurer_decision_at ?? order.created_at, now);
      epolicyQueue.push({ order, hours, level: slaLevel(hours) });
    }
  }
  decisionQueue.sort((a, b) => b.hours - a.hours);
  epolicyQueue.sort((a, b) => b.hours - a.hours);
  const lateCount = [...decisionQueue, ...epolicyQueue].filter((x) => x.level === 'late').length;
  return { counts, decisionQueue, epolicyQueue, lateCount };
}
