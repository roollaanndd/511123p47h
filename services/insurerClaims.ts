// insurerClaims.ts — layanan dan helper menu Klaim di portal Insurer (v2.43.0).
//
// Server (data-gateway, _shared/insurerClaimView.ts) hanya mengirim kode agen,
// tidak pernah id akun, nama atau kontak agen. Helper di bawah murni supaya
// bisa diuji tanpa React.
import { agentCodeSearchText } from './insurerAgentCode';

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL ?? '';
const GATEWAY_URL = `${SUPABASE_URL}/functions/v1/data-gateway`;

export interface InsurerClaimPolicy {
  order_number: string | null;
  policy_number: string | null;
  product_name: string | null;
  coverage_type: string | null;
  sum_insured: number | null;
  start_date: string | null;
  end_date: string | null;
}

export interface InsurerClaim {
  id: string;
  claim_number: string | null;
  client_name: string | null;
  claim_type: string | null;
  product_type: string | null;
  incident_date: string | null;
  location: string | null;
  chronology: string | null;
  amount_estimated: number | null;
  amount_approved: number | null;
  status: string;
  adjuster_notes: string | null;
  photo_count: number;
  created_at: string | null;
  updated_at: string | null;
  policy: InsurerClaimPolicy | null;
  agent_code: string | null;
  order_source: 'MITRA' | 'LANGSUNG';
}

export type InsurerClaimAction = 'REVIEW' | 'APPROVE' | 'REJECT';

async function callToken<T>(action: string, params: Record<string, unknown>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, params }),
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body?.error) throw new Error(String(body?.error ?? `Gagal (${res.status})`));
    return body.data as T;
  } catch (e: any) {
    if (e?.name === 'AbortError') throw new Error('Koneksi lambat. Coba lagi.', { cause: e });
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export async function listInsurerClaims(token: string): Promise<InsurerClaim[]> {
  const d = await callToken<{ claims?: InsurerClaim[] }>('insurer_list_claims', { token });
  return Array.isArray(d?.claims) ? d.claims : [];
}

export async function getInsurerClaimPhotos(token: string, claimId: string): Promise<Array<{ index: number; signed_url: string | null }>> {
  const d = await callToken<{ photos?: Array<{ index: number; signed_url: string | null }> }>('insurer_claim_photos', { token, claim_id: claimId });
  return Array.isArray(d?.photos) ? d.photos : [];
}

export async function decideInsurerClaim(
  token: string,
  claimId: string,
  action: InsurerClaimAction,
  input: { notes?: string; amount_approved?: number | null },
): Promise<{ status: string; amount_approved: number | null; adjuster_notes: string | null }> {
  return callToken('insurer_update_claim', {
    token, claim_id: claimId, action,
    notes: input.notes ?? '',
    amount_approved: input.amount_approved ?? null,
  });
}

// ── Helper layar ────────────────────────────────────────────────────────────

export type ClaimTone = 'new' | 'review' | 'ok' | 'bad' | 'paid';

const STATUS: Record<string, { label: string; tone: ClaimTone }> = {
  SUBMITTED: { label: 'Baru', tone: 'new' },
  UNDER_REVIEW: { label: 'Ditinjau', tone: 'review' },
  APPROVED: { label: 'Disetujui', tone: 'ok' },
  REJECTED: { label: 'Ditolak', tone: 'bad' },
  PAID: { label: 'Dibayarkan', tone: 'paid' },
};

export function claimStatusMeta(status: string): { label: string; tone: ClaimTone } {
  return STATUS[status] ?? { label: status || '-', tone: 'review' };
}

export const OPEN_CLAIM_STATUSES = ['SUBMITTED', 'UNDER_REVIEW'];

export type ClaimFilter = 'open' | 'done' | 'all';

export function filterInsurerClaims<T extends InsurerClaim>(claims: T[], filter: ClaimFilter, query: string): T[] {
  const q = query.trim().toLowerCase();
  return claims.filter((c) => {
    const open = OPEN_CLAIM_STATUSES.includes(c.status);
    if (filter === 'open' && !open) return false;
    if (filter === 'done' && open) return false;
    if (!q) return true;
    return [
      c.claim_number, c.client_name, c.policy?.policy_number, c.policy?.order_number, c.location,
    ].some((v) => (v ?? '').toLowerCase().includes(q)) || agentCodeSearchText(c).includes(q);
  });
}

/** "Rp 10.500.000" → 10500000; kosong atau tanpa angka → null. */
export function parseRupiahInput(raw: string): number | null {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
  if (!digits) return null;
  const n = Number(digits);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export const fmtRupiah = (n: number | null | undefined): string =>
  n === null || n === undefined ? '-' : `Rp ${Math.round(n).toLocaleString('id-ID')}`;

/** Templat alasan yang sering dipakai, supaya keputusan cepat dan seragam. */
export const CLAIM_REASON_TEMPLATES: Record<'REVIEW' | 'REJECT', string[]> = {
  REVIEW: [
    'Mohon kirim foto kerusakan dari jarak dekat dan jauh.',
    'Mohon kirim salinan SIM dan STNK yang berlaku.',
    'Mohon kirim surat keterangan kepolisian.',
    'Mohon kirim estimasi biaya dari bengkel.',
  ],
  REJECT: [
    'Kerusakan tidak termasuk dalam jaminan polis.',
    'Kejadian di luar masa berlaku polis.',
    'Dokumen pendukung tidak lengkap setelah diminta.',
    'Kerusakan tidak sesuai dengan kronologi yang dilaporkan.',
  ],
};
