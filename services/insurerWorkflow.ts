// insurerWorkflow.ts — tahap kerja pengajuan di mata PENANGGUNG.
//
// Murni data underwriting: modul ini sengaja tidak menyentuh agen, komisi, atau
// akun pengaju. Dipakai Meja kerja (services/berkas.ts) dan daftar Polis; umur
// berkas dan batas terlambat 24 jam ada di services/berkas.ts.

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

export function insurerStage(o: WorkflowOrder): InsurerStage {
  if (o.status === 'ISSUED' || (o.status === 'APPROVED' && o.policy_document_url)) return 'ISSUED';
  if (o.status === 'APPROVED') return 'EPOLICY';
  if (o.status === 'REJECTED' || o.status === 'CANCELLED') return 'CLOSED';
  if (o.status === 'UNDER_REVIEW' && o.insurer_decision === 'REQUEST_INFO') return 'INFO';
  return 'DECISION';
}
