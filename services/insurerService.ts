// ─────────────────────────────────────────────────────────────────────────────
// insurerService.ts — typed API wrappers for the Insurer App.
//
// All calls go through the data-gateway edge function using the insurer's
// auth token (NOT a Supabase JWT). The token is passed in the params, not
// the Authorization header — the gateway's insurer_* actions validate it
// server-side.
// ─────────────────────────────────────────────────────────────────────────────

import { supabase } from './db';
import type { InsurerRequestInput } from './insurerOrderQueue';

const GATEWAY_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/data-gateway`;

// Token-based gateway call (no JWT required)
async function callGatewayToken<T = any>(action: string, params: Record<string, unknown> = {}): Promise<{ data?: T; error?: string }> {
  // v2.10.2: timeout 15 dtk (sama seperti callGateway) — sebelumnya permintaan
  // yang menggantung membuat tombol "Masuk" berputar tanpa akhir.
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(GATEWAY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, params }),
      signal: ctrl.signal,
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok && !body?.error) return { error: `HTTP ${res.status}` };
    return body;
  } catch (e: any) {
    return { error: e?.name === 'AbortError' ? 'Koneksi lambat. Coba lagi.' : (e?.message ?? 'Network error') };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Login Insurer dengan email terdaftar (v2.10.2). Server selalu menjawab
 * "terkirim" agar tidak membocorkan email mana yang terdaftar.
 */
export async function requestInsurerLoginCode(email: string): Promise<void> {
  const { error } = await callGatewayToken('insurer_request_login_code', { email });
  if (error) throw new Error(error);
}

export async function verifyInsurerLoginCode(
  email: string,
  code: string,
): Promise<{ token: string; insurer_name: string; expires_at: string }> {
  const { data, error } = await callGatewayToken<{ token: string; insurer_name: string; expires_at: string }>(
    'insurer_verify_login_code', { email, code },
  );
  if (error || !data?.token) throw new Error(error ?? 'Kode salah atau sudah kedaluwarsa.');
  return data;
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface InsurerProfile {
  id: string;
  code?: string | null;
  name: string;
  description?: string | null;
  highlight_bullets?: string[] | null;
  featured?: boolean;
  logo_url?: string | null;
  admin_name?: string | null;
  admin_email?: string | null;
  pic_name?: string | null;
  pic_email?: string | null;
  pic_phone?: string | null;
}

export interface InsurerOrder {
  id: string;
  order_number: string | null;
  client_name: string;
  client_phone: string | null;
  client_email?: string | null;
  product_name: string;
  product_code: string;
  coverage_type: string;
  sum_insured: number | null;
  total_premium: number | null;
  /** Kode agen pengaju (mis. SP-20810). Satu-satunya data agen yang diterima asuransi. */
  agent_code?: string | null;
  /** MITRA = lewat agen SurePath, LANGSUNG = nasabah membeli sendiri. */
  order_source?: 'MITRA' | 'LANGSUNG';
  addons?: Record<string, any> | null;
  start_date?: string | null;
  end_date?: string | null;
  ai_score?: number | null;
  ai_verdict?: string | null;
  status: string;
  insurer_decision?: 'APPROVED' | 'REQUEST_INFO' | 'DECLINED' | null;
  insurer_decision_notes?: string | null;
  insurer_decision_at?: string | null;
  policy_number: string | null;
  policy_document_url: string | null;
  vehicle_image_url: string | null;
  vehicle_details: Record<string, any> | null;
  payment_due_at?: string | null;
  payment_status?: string | null;
  created_at: string;
  reviewed_at: string | null;
  issued_at: string | null;
  // v2.35.0 — kolom SPPA lengkap dari get_insurer_dashboard.
  client_ktp?: string | null;
  vehicle_type?: string | null;
  zone?: number | null;
  vehicle_category?: string | null;
  ojk_rate?: number | null;
  base_premium?: number | null;
  addon_premium?: number | null;
  admin_fee?: number | null;
  stamp_duty?: number | null;
  application_fee?: number | null;
  delivery_method?: string | null;
  delivery_region?: string | null;
  delivery_fee?: number | null;
  discount_rate?: number | null;
  paid_at?: string | null;
}

export interface InsurerKpi {
  total: number;
  pending: number;
  approved: number;
  request_info: number;
  declined: number;
  issued: number;
}

export interface InsurerDashboard {
  insurer: InsurerProfile;
  orders: InsurerOrder[];
  kpi: InsurerKpi;
  b2b?: {
    pendingBatches: number;
    pendingSubmissions: number;
  };
  token_expires_at?: string;
}

export interface InsurerPayment {
  id: string;
  order_id: string;
  order_number: string | null;
  client_name: string | null;
  product_name: string | null;
  total_premium: number | null;
  amount: number;
  currency: string;
  status: string;
  payment_method: string | null;
  payment_channel: string | null;
  paid_amount: number | null;
  paid_at: string | null;
  created_at: string;
  updated_at: string | null;
}

// ── API ──────────────────────────────────────────────────────────────────────

export async function getInsurerDashboard(token: string): Promise<InsurerDashboard> {
  const { data, error } = await callGatewayToken<InsurerDashboard>('get_insurer_dashboard', { token });
  if (error) throw new Error(error);
  return normalizeInsurerDashboard(data);
}

const EMPTY_KPI: InsurerKpi = { total: 0, pending: 0, approved: 0, request_info: 0, declined: 0, issued: 0 };

/**
 * A partial or malformed gateway payload (missing `orders`, `kpi` or
 * `insurer`) used to crash the whole insurer portal on `data.orders.slice`.
 * Normalise to a safe empty dashboard instead, so the screen shows its empty
 * state and the user can retry.
 */
export function normalizeInsurerDashboard(raw: unknown): InsurerDashboard {
  const d = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}) as Partial<InsurerDashboard>;
  const kpi = (d.kpi && typeof d.kpi === 'object' ? d.kpi : {}) as Partial<InsurerKpi>;
  return {
    ...d,
    insurer: (d.insurer ?? {}) as InsurerProfile,
    orders: Array.isArray(d.orders) ? d.orders : [],
    kpi: Object.fromEntries(
      (Object.keys(EMPTY_KPI) as Array<keyof InsurerKpi>).map(k => [k, Number(kpi[k]) || 0]),
    ) as unknown as InsurerKpi,
  } as InsurerDashboard;
}

// FIX v2.7.56 (audit): logout portal insurer kini menghapus token di server
// (gateway action insurer_logout) — bukan hanya membersihkan sessionStorage.
export async function insurerLogout(token: string): Promise<void> {
  await callGatewayToken('insurer_logout', { token });
}

export async function submitInsurerDecisionAuthed(
  token: string,
  orderId: string,
  action: 'APPROVED' | 'REQUEST_INFO' | 'DECLINED',
  notes: string,
  /** Hanya untuk REQUEST_INFO: jenis permintaan dan sudut fotonya. */
  request?: InsurerRequestInput,
): Promise<void> {
  const { error } = await callGatewayToken('insurer_submit_decision_authed', { token, order_id: orderId, action, notes, ...(request ? { request } : {}) });
  if (error) throw new Error(error);
}

/**
 * Keputusan lewat tautan review sekali pakai (/review/<token>). Tokennya sekali
 * pakai: keputusan berikutnya, setelah order diperbaiki, lewat portal.
 */
export async function submitInsurerReviewDecision(
  token: string,
  action: 'APPROVED' | 'REQUEST_INFO' | 'DECLINED',
  notes: string,
  request?: InsurerRequestInput,
): Promise<void> {
  const { error } = await callGatewayToken('submit_insurer_decision', { token, action, notes, ...(request ? { request } : {}) });
  if (error) throw new Error(error);
}

export async function listInsurerPayments(token: string): Promise<InsurerPayment[]> {
  const { data, error } = await callGatewayToken<{ payments: InsurerPayment[] }>('insurer_list_payments', { token });
  if (error) throw new Error(error);
  return data?.payments ?? [];
}

export interface InsurerOrderDocument {
  id: string;
  doc_type: string;
  bucket: string;
  path: string;
  mime_type: string | null;
  size_bytes: number | null;
  meta: Record<string, any> | null;
  created_at: string;
  signed_url: string | null;
}

/**
 * Dokumen pelengkap pengajuan (STNK, foto survey, laporan audit foto) untuk
 * satu order milik insurer ini, plus signed URL e-polis bila sudah terbit.
 * Signed URL diterbitkan server (TTL 300 s).
 */
export async function listInsurerOrderDocuments(
  token: string,
  orderNumber: string,
): Promise<{ documents: InsurerOrderDocument[]; policySignedUrl: string | null }> {
  const { data, error } = await callGatewayToken<{ order_number: string; documents: InsurerOrderDocument[]; policy_signed_url?: string | null }>(
    'insurer_list_order_documents',
    { token, order_number: orderNumber },
  );
  if (error) throw new Error(error);
  return { documents: data?.documents ?? [], policySignedUrl: data?.policy_signed_url ?? null };
}

// ─── Corporate B2B underwriting queue ──────────────────────────────────────

export interface InsurerB2BSubmission {
  id: string;
  client_id: string;
  product_type: string;
  company_name: string;
  pic_name: string;
  pic_phone: string;
  pic_email: string | null;
  submission_data: Record<string, unknown> | null;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface InsurerB2BSubmissionAssignment {
  id: string;
  submission_id: string;
  insurer_id: string;
  status: 'ASSIGNED' | 'REQUEST_INFO' | 'QUOTED' | 'DECLINED';
  decision_notes: string | null;
  created_at: string;
  updated_at: string;
  quoted_at: string | null;
  /** v2.89.0: hasil penawaran asuransi ini sendiri. Tidak ada pada server lama. */
  quote?: { status: string; premium_amount: number | null; valid_until: string | null; updated_at: string | null } | null;
  submission: InsurerB2BSubmission & {
    documents?: Array<{
      id: string;
      doc_type: string;
      file_name: string;
      file_size: number | null;
      mime_type: string | null;
      uploaded_at: string;
      signed_url: string | null;
    }>;
  };
}

export async function listInsurerB2BSubmissions(token: string): Promise<InsurerB2BSubmissionAssignment[]> {
  const { data, error } = await callGatewayToken<InsurerB2BSubmissionAssignment[]>('insurer_list_b2b_submissions', { token });
  if (error) throw new Error(error);
  return Array.isArray(data) ? data : [];
}

export async function submitInsurerB2BDecision(
  token: string,
  assignmentId: string,
  input: {
    decision: 'QUOTE' | 'REQUEST_INFO' | 'DECLINE';
    premiumAmount?: number;
    validUntil?: string;
    terms?: string;
    coverageDetails?: Record<string, unknown>;
    notes?: string;
  },
): Promise<void> {
  const { error } = await callGatewayToken('insurer_submit_b2b_quote', {
    token,
    assignment_id: assignmentId,
    decision: input.decision,
    premium_amount: input.premiumAmount,
    valid_until: input.validUntil,
    terms: input.terms,
    coverage_details: input.coverageDetails,
    notes: input.notes,
  });
  if (error) throw new Error(error);
}

// ─── B2B bulk batches assigned to this insurer ─────────────────────────────

export interface InsurerBulkBatch {
  id: string;
  batch_number: string;
  company_name: string;
  item_count: number;
  total_amount: number;
  status: 'PAID' | 'ISSUED';
  master_policy_number: string | null;
  master_policy_signed_url: string | null;
  created_at: string;
  updated_at?: string;
  /** v2.55.0 — ringkasan periode unit di batch (dihitung server). */
  period_summary?: {
    start_min: string | null;
    end_max: string | null;
    /** jumlah unit per jangka waktu (bulan), mis. { "12": 8, "36": 2 } */
    terms: Record<string, number>;
    multi_year_units: number;
    /** penyusutan TSI per tahun tertinggi di unit multi-tahun (0 = tanpa penyusutan) */
    multi_year_depreciation?: number;
  } | null;
}

export async function listInsurerBulkBatches(token: string): Promise<InsurerBulkBatch[]> {
  const { data, error } = await callGatewayToken<InsurerBulkBatch[]>('insurer_list_bulk_batches', { token });
  if (error) throw new Error(error);
  return Array.isArray(data) ? data : [];
}

/** Satu unit armada B2B yang boleh dilihat asuransi (lihat _shared/insurerBatchView.ts). */
export interface InsurerBatchUnit {
  id: string;
  row_no: number;
  nasabah_name: string;
  vehicle_class: 'MOTORCYCLE' | 'CAR' | 'HEAVY_EQUIPMENT';
  vehicle_condition: 'BARU' | 'BEKAS' | null;
  make: string | null;
  model: string | null;
  model_year: number | null;
  plate_no: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  region_text: string | null;
  zone: number;
  coverage_type: string;
  coverage_start_date: string | null;
  coverage_end_date: string | null;
  tenor_months: number;
  depreciation_rate: number | null;
  sum_insured: number;
  addons: Record<string, boolean | number>;
  total_premium: number;
  status: string;
  policy_number: string | null;
}

/**
 * Unit satu batch milik asuransi ini. `null` berarti server belum mengenal
 * aksinya (versi sebelum v2.89.0), jadi layar tidak menyebutnya gangguan.
 */
export async function listInsurerBatchUnits(token: string, batchId: string): Promise<InsurerBatchUnit[] | null> {
  const { data, error } = await callGatewayToken<InsurerBatchUnit[]>('insurer_list_batch_units', { token, batch_id: batchId });
  if (error && /unknown action|missing bearer token/i.test(error)) return null;
  if (error) throw new Error(error);
  return Array.isArray(data) ? data : [];
}

/**
 * Uploads a master-policy PDF for a bulk batch and finalizes issuance. The
 * insurer app has no Supabase session (bearer token only), so this goes
 * through a service_role-issued signed upload URL rather than a direct
 * client upload — the private b2b-documents bucket's owner-folder RLS has
 * no way to recognize a token-authed caller.
 */
export async function uploadInsurerBulkMasterPolicy(
  token: string,
  batchId: string,
  file: File,
  policyNumber: string,
): Promise<void> {
  const { data: signed, error: signErr } = await callGatewayToken<{ path: string; signed_url: string; token: string }>(
    'insurer_bulk_request_upload_url', { token, batch_id: batchId, file_name: file.name },
  );
  if (signErr || !signed) throw new Error(signErr ?? 'Gagal membuat signed upload URL');

  const { error: upErr } = await supabase.storage.from('b2b-documents').uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type });
  if (upErr) throw new Error(upErr.message);

  const { error } = await callGatewayToken('insurer_upload_bulk_master_policy', {
    token, batch_id: batchId, master_policy_path: signed.path, master_policy_number: policyNumber,
  });
  if (error) throw new Error(error);
}

export async function uploadInsurerPolicy(
  token: string,
  orderId: string,
  file: File,
  policyNumber: string,
): Promise<void> {
  // v2.28.2: insurer tidak punya sesi Supabase, jadi unggah langsung ke
  // policy-documents (privat, INSERT khusus admin) selalu ditolak RLS.
  // Gateway menerbitkan URL unggah bertanda tangan untuk satu path di folder
  // nomor order, sama seperti alur master polis B2B.
  const { data: signed, error: signErr } = await callGatewayToken<{ path: string; token: string }>(
    'insurer_policy_request_upload_url',
    { token, order_id: orderId, file_name: file.name },
  );
  if (signErr || !signed) throw new Error(signErr ?? 'Gagal menyiapkan unggahan.');

  const { error: upErr } = await supabase.storage
    .from('policy-documents')
    .uploadToSignedUrl(signed.path, signed.token, file, { contentType: 'application/pdf' });
  if (upErr) throw new Error(`Upload gagal: ${upErr.message}`);

  // URL objek (bucket privat): penampil dokumen menukarnya jadi signed URL.
  const { data: urlData } = supabase.storage.from('policy-documents').getPublicUrl(signed.path);

  const { error } = await callGatewayToken('insurer_upload_policy', {
    token,
    order_id: orderId,
    policy_document_url: urlData.publicUrl,
    policy_number: policyNumber,
  });
  if (error) throw new Error(error);
}

export interface UpdateInsurerProfilePayload {
  description?: string | null;
  highlight_bullets?: string[];
  logo_url?: string | null;
  pic_name?: string | null;
  pic_email?: string | null;
  pic_phone?: string | null;
}

/**
 * Self-service insurer profile update (brief info, highlight bullets, PIC contacts, logo URL).
 * Syncs directly to sp_insurers so Agent Apps & B2B Portal cards reflect changes immediately.
 */
export async function updateInsurerProfile(
  token: string,
  payload: UpdateInsurerProfilePayload,
): Promise<InsurerProfile> {
  const { data, error } = await callGatewayToken<InsurerProfile>('insurer_update_profile', {
    token,
    ...payload,
  });
  if (error || !data) throw new Error(error ?? 'Gagal menyimpan profil perusahaan asuransi.');
  return data;
}

const LOGO_MAX_BYTES = 2 * 1024 * 1024;
const LOGO_MAX_EDGE = 1024;

/**
 * Perkecil gambar besar (sisi terpanjang 1024 px, WebP) sebelum diunggah.
 * Mengembalikan file asli bila browser tidak mendukung kanvas/createImageBitmap;
 * pemanggil lalu menolak dengan pesan batas ukuran yang jelas.
 */
export async function shrinkLogoImage(file: File): Promise<File> {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, LOGO_MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));
    if (!blob || blob.type !== 'image/webp') return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'logo';
    return new File([blob], `${base}.webp`, { type: 'image/webp' });
  } catch {
    return file;
  }
}

/**
 * Upload to a private staging bucket, then let the gateway normalize and
 * publish a fresh image under `insurer-logos`.
 */
export async function uploadInsurerProfileLogo(
  token: string,
  file: File,
): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Format logo harus PNG, JPG, atau WebP.');
  }
  // Foto dari kamera ponsel biasanya 3-6 MB. Perkecil dulu di perangkat
  // supaya tidak ditolak batas 2 MB bucket.
  if (file.size > LOGO_MAX_BYTES) file = await shrinkLogoImage(file);
  if (file.size > LOGO_MAX_BYTES) {
    throw new Error('Ukuran file logo maksimal 2 MB.');
  }

  const { data: signed, error: signErr } = await callGatewayToken<{ path: string; token: string }>(
    'insurer_logo_request_upload_url',
    { token, file_name: file.name, content_type: file.type },
  );
  if (signErr || !signed) throw new Error(signErr ?? 'Gagal menyiapkan unggahan logo.');

  const { error: upErr } = await supabase.storage
    .from('insurer-logo-staging')
    .uploadToSignedUrl(signed.path, signed.token, file, { contentType: file.type, upsert: true });
  if (upErr) throw new Error(`Upload logo gagal: ${upErr.message}`);

  const updated = await updateInsurerProfile(token, { logo_url: `staging:${signed.path}` });
  if (!updated.logo_url) throw new Error('Logo tidak berhasil diterbitkan.');
  return updated.logo_url;
}

