// insurerClaimView.ts — apa yang boleh dilihat dan diputuskan asuransi atas klaim (v2.43.0).
//
// Aturan bisnis yang sama dengan order (lihat insurerView.ts): asuransi hanya
// tahu KODE AGEN, tidak pernah id, nama atau kontak agen, juga tidak id akun
// nasabah. Untuk klaim, yang tidak ikut keluar:
//  - user_id, agent_id, client_id (id akun);
//  - admin_notes (catatan internal SurePath);
//  - analisis AI internal: ai_fraud_score, ai_fraud_verdict, ai_photo_reports;
//  - URL foto mentah. Path foto diawali id akun pengunggah (nasabah atau agen),
//    jadi foto disalin ke folder netral `insurer-view/<id klaim>/` lalu baru
//    ditandatangani. Path itu hanya membawa id klaim.
//
// Modul ini murni (tanpa Deno/Supabase) supaya diuji di vitest
// (services/__tests__/insurerClaims.test.ts) dan dipakai data-gateway.

import { agentCodeFor, type AgentCodeInfo } from './insurerView.ts';

/** Kolom klaim yang dibaca untuk asuransi. agent_id hanya untuk mencari kode agen. */
export const INSURER_CLAIM_SELECT = [
  'id', 'claim_number', 'policy_id', 'policy_number', 'insurer_id', 'agent_id',
  'client_name', 'claim_type', 'product_type',
  'incident_date', 'date', 'location', 'chronology', 'description',
  'amount_estimated', 'amount_approved', 'status', 'adjuster_notes',
  'photo_urls', 'photos',
  'b2b_batch_id', 'b2b_item_id',
  'created_at', 'updated_at',
].join(', ');

/** Kolom yang tidak pernah keluar ke asuransi, apa pun jalurnya. */
export const INSURER_HIDDEN_CLAIM_FIELDS = [
  'user_id', 'agent_id', 'client_id', 'admin_notes',
  'ai_fraud_score', 'ai_fraud_verdict', 'ai_photo_reports', 'ai_analyzed_at',
  'photo_urls', 'photos', 'deleted_at', 'insurer_id',
] as const;

/** Ringkasan polis yang menyertai klaim (order milik asuransi ini). */
export interface InsurerClaimPolicy {
  order_number: string | null;
  policy_number: string | null;
  product_name: string | null;
  coverage_type: string | null;
  sum_insured: number | null;
  start_date: string | null;
  end_date: string | null;
}

export const INSURER_CLAIM_POLICY_SELECT =
  'id, order_number, policy_number, product_name, coverage_type, sum_insured, start_date, end_date, insurer_id, status';

/** Unit dan order B2B asal klaim. Tanpa KTP, telepon, dan alamat tertanggung. */
export interface InsurerClaimFleet {
  batch_id: string | null;
  batch_number: string | null;
  company_name: string | null;
  plate_no: string | null;
  vehicle: string | null;
  row_no: number | null;
}
export const INSURER_CLAIM_BATCH_SELECT = 'id, batch_number, company_name, master_policy_number, insurer_id';
export const INSURER_CLAIM_UNIT_SELECT =
  'id, batch_id, row_no, plate_no, make, model, model_year, coverage_type, coverage_start_date, coverage_end_date, financing_value, policy_number';

export type InsurerClaimStatus = 'SUBMITTED' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'PAID';

export interface InsurerClaimView {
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
  /** v2.90.0 — klaim unit armada B2B; null untuk klaim nasabah individual. */
  fleet: InsurerClaimFleet | null;
  agent_code: string | null;
  order_source: AgentCodeInfo['order_source'];
}

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v : null);

/** Daftar URL foto klaim (kolom baru photo_urls, lalu kolom lama photos). */
export function claimPhotoUrls(row: Record<string, unknown>): string[] {
  const fromArr = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.length > 0 && x.length <= 2048) : [];
  const a = fromArr(row.photo_urls);
  return (a.length > 0 ? a : fromArr(row.photos)).slice(0, 12);
}

/**
 * Path objek di bucket claim-photos dari URL Supabase Storage, atau null.
 * Hanya host storage proyek ini, hanya bucket claim-photos, tanpa segmen kosong
 * atau "..". Dipakai server sebelum menyalin foto ke folder netral.
 */
export function claimPhotoPath(url: string, storageHost: string): string | null {
  // URL() melipat ../ diam-diam, jadi tolak dot-segment di teks mentah dulu.
  if (/\/\.{1,2}(?:\/|$)/.test(url)) return null;
  let u: URL;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || !storageHost || u.host !== storageHost) return null;
  const m = u.pathname.match(/^\/storage\/v1\/object\/(?:public\/|sign\/|authenticated\/)?claim-photos\/(.+)$/);
  if (!m) return null;
  let path: string;
  try { path = decodeURIComponent(m[1]); } catch { return null; }
  const segs = path.split('/');
  if (segs.some((s) => s === '' || s === '.' || s === '..')) return null;
  if (segs[0] === 'insurer-view') return null;
  return path;
}

const PHOTO_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif']);

/** Path netral untuk salinan foto yang ditandatangani untuk asuransi. */
export function neutralClaimPhotoPath(claimId: string, index: number, sourcePath: string): string {
  const raw = (sourcePath.split('.').pop() ?? '').toLowerCase();
  const ext = PHOTO_EXT.has(raw) ? raw : 'jpg';
  return `insurer-view/${claimId}/${index + 1}.${ext}`;
}

/** Bentuk klaim yang dikirim ke asuransi. Selalu objek baru dengan kolom yang diizinkan saja. */
export function toInsurerClaim(
  row: Record<string, unknown>,
  info?: AgentCodeInfo | null,
  policy?: Record<string, unknown> | null,
  armada?: { batch: Record<string, unknown>; unit: Record<string, unknown> | null } | null,
): InsurerClaimView {
  const resolved = info ?? agentCodeFor(null);
  // Polis unit armada ada di order B2B, bukan di sp_policy_orders.
  const u = armada?.unit ?? null;
  const polisArmada = armada ? {
    order_number: armada.batch.batch_number,
    policy_number: str(u?.policy_number) ?? str(armada.batch.master_policy_number),
    product_name: null, coverage_type: u?.coverage_type, sum_insured: u?.financing_value,
    start_date: u?.coverage_start_date, end_date: u?.coverage_end_date,
  } : null;
  const polis: Record<string, unknown> | null = policy ?? polisArmada;
  return {
    id: String(row.id ?? ''),
    claim_number: str(row.claim_number),
    client_name: str(row.client_name),
    claim_type: str(row.claim_type),
    product_type: str(row.product_type),
    incident_date: str(row.incident_date) ?? str(row.date),
    location: str(row.location),
    chronology: str(row.chronology) ?? str(row.description),
    amount_estimated: num(row.amount_estimated),
    amount_approved: num(row.amount_approved),
    status: String(row.status ?? 'SUBMITTED'),
    adjuster_notes: str(row.adjuster_notes),
    photo_count: claimPhotoUrls(row).length,
    created_at: str(row.created_at),
    updated_at: str(row.updated_at),
    policy: polis
      ? {
          order_number: str(polis.order_number),
          policy_number: str(polis.policy_number) ?? str(row.policy_number),
          product_name: str(polis.product_name),
          coverage_type: str(polis.coverage_type),
          sum_insured: num(polis.sum_insured),
          start_date: str(polis.start_date),
          end_date: str(polis.end_date),
        }
      : (str(row.policy_number)
          ? { order_number: null, policy_number: str(row.policy_number), product_name: null, coverage_type: null, sum_insured: null, start_date: null, end_date: null }
          : null),
    fleet: armada ? {
      batch_id: str(armada.batch.id),
      batch_number: str(armada.batch.batch_number),
      company_name: str(armada.batch.company_name),
      plate_no: str(u?.plate_no),
      vehicle: [u?.make, u?.model, u?.model_year].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ') || null,
      row_no: num(u?.row_no),
    } : null,
    agent_code: resolved.agent_code,
    order_source: resolved.order_source,
  };
}

/**
 * Klaim milik asuransi ini: insurer_id klaim sama, atau klaim lama tanpa
 * insurer_id yang menunjuk polis milik asuransi ini.
 */
export function claimBelongsToInsurer(
  claim: { insurer_id?: unknown; policy_id?: unknown },
  insurerId: string,
  insurerOrderIds: ReadonlySet<string>,
): boolean {
  if (!insurerId) return false;
  if (claim.insurer_id) return String(claim.insurer_id) === insurerId;
  return typeof claim.policy_id === 'string' && insurerOrderIds.has(claim.policy_id);
}

// ── Keputusan asuransi ───────────────────────────────────────────────────────

export type InsurerClaimAction = 'REVIEW' | 'APPROVE' | 'REJECT';

/** Status yang masih bisa diputuskan asuransi. Disetujui, ditolak dan dibayar sudah final. */
export const INSURER_DECIDABLE_STATUSES: readonly InsurerClaimStatus[] = ['SUBMITTED', 'UNDER_REVIEW'];

export const MAX_CLAIM_AMOUNT = 10_000_000_000;

export interface InsurerClaimDecisionInput {
  action: unknown;
  notes?: unknown;
  amount_approved?: unknown;
}

export type InsurerClaimDecision =
  | { ok: true; status: InsurerClaimStatus; updates: Record<string, unknown>; notes: string | null; amount: number | null }
  | { ok: false; error: string; code: 400 | 409 };

/**
 * Validasi keputusan asuransi atas satu klaim.
 *  - REVIEW: mulai tinjau (dari Diajukan), catatan opsional untuk minta dokumen.
 *  - APPROVE: nilai disetujui wajib (> 0, tidak melebihi batas).
 *  - REJECT: alasan wajib minimal 10 karakter.
 * Dibayar (PAID) tetap wewenang tim keuangan SurePath.
 */
export function decideInsurerClaim(
  current: { status?: unknown },
  input: InsurerClaimDecisionInput,
  nowIso: string,
): InsurerClaimDecision {
  const status = String(current.status ?? '');
  if (!(INSURER_DECIDABLE_STATUSES as readonly string[]).includes(status)) {
    return { ok: false, error: `Klaim sudah final (status: ${status || '-'}).`, code: 409 };
  }
  const action = String(input.action ?? '').toUpperCase();
  const notes = typeof input.notes === 'string' ? input.notes.trim().slice(0, 2000) : '';
  const base: Record<string, unknown> = { updated_at: nowIso };

  if (action === 'REVIEW') {
    if (status === 'UNDER_REVIEW' && !notes) {
      return { ok: false, error: 'Klaim sudah dalam peninjauan. Tulis catatan bila ingin meminta dokumen tambahan.', code: 400 };
    }
    const updates = { ...base, status: 'UNDER_REVIEW' };
    if (notes) Object.assign(updates, { adjuster_notes: notes });
    return { ok: true, status: 'UNDER_REVIEW', updates, notes: notes || null, amount: null };
  }

  if (action === 'APPROVE') {
    const raw = input.amount_approved;
    const amount = typeof raw === 'number' ? raw : Number(String(raw ?? '').replace(/[^\d]/g, ''));
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Isi nilai klaim yang disetujui.', code: 400 };
    if (amount > MAX_CLAIM_AMOUNT) return { ok: false, error: 'Nilai klaim melebihi batas.', code: 400 };
    const rounded = Math.round(amount);
    const updates: Record<string, unknown> = { ...base, status: 'APPROVED', amount_approved: rounded };
    if (notes) updates.adjuster_notes = notes;
    return { ok: true, status: 'APPROVED', updates, notes: notes || null, amount: rounded };
  }

  if (action === 'REJECT') {
    if (notes.length < 10) return { ok: false, error: 'Tulis alasan penolakan (minimal 10 karakter).', code: 400 };
    return { ok: true, status: 'REJECTED', updates: { ...base, status: 'REJECTED', adjuster_notes: notes }, notes, amount: null };
  }

  return { ok: false, error: 'Aksi tidak dikenal.', code: 400 };
}

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

/** Teks notifikasi untuk nasabah dan agen setelah keputusan asuransi. */
export function insurerClaimNotice(
  decision: { status: InsurerClaimStatus; notes: string | null; amount: number | null },
  claim: { claim_type?: unknown; claim_number?: unknown },
  insurerName: string,
): { customer: { title: string; body: string }; agent: { title: string; body: string } } {
  const ref = str(claim.claim_number) ?? String(claim.claim_type ?? 'klaim').toLowerCase();
  const by = insurerName.trim() || 'Asuransi';
  const note = decision.notes ? ` Catatan: ${decision.notes.slice(0, 200)}` : '';
  if (decision.status === 'APPROVED') {
    const amt = decision.amount ? ` senilai ${rupiah(decision.amount)}` : '';
    return {
      customer: { title: 'Klaim Disetujui', body: `${by} menyetujui klaim ${ref}${amt}. SurePath akan memproses pembayarannya.${note}` },
      agent: { title: 'Klaim Nasabah Disetujui', body: `${by} menyetujui klaim ${ref} nasabah Anda${amt}.` },
    };
  }
  if (decision.status === 'REJECTED') {
    return {
      customer: { title: 'Klaim Ditolak', body: `${by} menolak klaim ${ref}.${note}` },
      agent: { title: 'Klaim Nasabah Ditolak', body: `${by} menolak klaim ${ref} nasabah Anda.${note}` },
    };
  }
  return decision.notes
    ? {
        customer: { title: 'Klaim Perlu Dokumen Tambahan', body: `${by} sedang meninjau klaim ${ref}.${note}` },
        agent: { title: 'Klaim Nasabah Perlu Dokumen', body: `${by} meminta dokumen tambahan untuk klaim ${ref} nasabah Anda.${note}` },
      }
    : {
        customer: { title: 'Klaim Sedang Ditinjau', body: `${by} mulai meninjau klaim ${ref}.` },
        agent: { title: 'Klaim Nasabah Ditinjau', body: `${by} mulai meninjau klaim ${ref} nasabah Anda.` },
      };
}
