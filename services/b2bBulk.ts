// B2B bulk fleet TLO import — client wrappers over the data-gateway actions
// in supabase/functions/data-gateway/actions/b2bBulk.ts, plus the dedicated
// DOKU payment-link edge function for a batch. See services/b2bFleetRating.ts
// for the rating engine and services/b2bBulkParser.ts for the file reader.
import { callGateway, supabase } from './db';
import { prepareB2BDocument } from './storage';
import type { VehicleClass, Zone, FleetCoverage, FleetAddOns } from './b2bFleetRating';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

// v2.28.x — pesan galat yang ramah untuk layar B2B. Galat mentah dari gateway
// ("Gateway error 502: …", "Failed to fetch", kode snake_case, teks Inggris)
// tidak pernah ditampilkan ke klien; pesan bisnis berbahasa Indonesia dari
// server diteruskan apa adanya. Pemanggil tetap mencatat galat mentah ke console.
export function b2bFriendlyError(raw: unknown, en = false): string {
  const msg = String((raw as { message?: unknown })?.message ?? raw ?? '').trim();
  const t = (e: string, i: string) => (en ? e : i);
  if (!msg) return t('Something went wrong. Please try again.', 'Terjadi kendala. Silakan coba lagi.');
  if (/timeout|timed out|aborted/i.test(msg)) {
    return t('The server took too long to respond. Please try again.', 'Server terlalu lama merespons. Silakan coba lagi.');
  }
  if (/failed to fetch|networkerror|network request failed|load failed|offline/i.test(msg)) {
    return t('Could not connect. Check your internet connection and try again.', 'Tidak dapat terhubung. Periksa koneksi internet Anda, lalu coba lagi.');
  }
  if (/not authenticated|invalid jwt|jwt expired|unauthori[sz]ed|\b401\b/i.test(msg)) {
    return t('Your session has ended. Please sign in again.', 'Sesi Anda sudah berakhir. Silakan masuk lagi.');
  }
  if (/forbidden|no b2b profile|\b403\b/i.test(msg)) {
    return t('Your account does not have access to this data.', 'Akun Anda tidak punya akses ke data ini.');
  }
  if (/too many|rate limit|\b429\b/i.test(msg)) {
    return t('Too many requests. Wait a moment, then try again.', 'Terlalu banyak permintaan. Tunggu sebentar, lalu coba lagi.');
  }
  if (/gateway error|\b50[0-4]\b|internal server error|service unavailable|bad gateway/i.test(msg)) {
    return t('The server is busy right now. Please try again shortly.', 'Server sedang sibuk. Silakan coba lagi sebentar lagi.');
  }
  // Teks yang tampak teknis atau berbahasa Inggris → pesan umum.
  const looksTechnical = /[a-z]+_[a-z_]+|\bnull\b|undefined|exception|stack|json|sql|violates|constraint|\{|\}/i.test(msg);
  const looksEnglish = /\b(the|failed|error|invalid|cannot|could not|unable|not found|required|must|please)\b/i.test(msg);
  if (!en && (looksTechnical || looksEnglish)) return 'Terjadi kendala saat memproses permintaan. Silakan coba lagi.';
  if (en && looksTechnical) return 'Something went wrong while processing the request. Please try again.';
  return msg;
}

/** Galat muat data B2B dengan pesan yang sudah ramah (lihat b2bFriendlyError). */
export class B2BLoadError extends Error {
  readonly raw: string;
  constructor(raw: unknown) {
    super(b2bFriendlyError(raw));
    this.name = 'B2BLoadError';
    this.raw = String((raw as { message?: unknown })?.message ?? raw ?? '');
  }
}

export type B2BBatchStatus = 'DRAFT' | 'SUBMITTED' | 'INVOICED' | 'PAID' | 'ISSUED' | 'CANCELLED';
export type B2BBatchItemStatus = 'PENDING' | 'READY' | 'ISSUED';

export interface SpB2BBatch {
  id: string;
  /** v2.20.0 — hanya di respons penugasan asuransi: unit mobil yang ditolak aturan underwriting asuransi itu. */
  uw_declined_count?: number;
  uw_declined_message?: string;
  batch_number: string;
  client_id: string;
  company_name: string;
  product_type: string;
  source_file_name: string | null;
  // v2.9.12 — provenance file sumber: PATH di bucket privat b2b-documents
  // (bukan URL), plus ukuran/MIME. Batch lama: null.
  source_file_path: string | null;
  source_file_size: number | null;
  source_file_mime: string | null;
  item_count: number;
  total_premium_gross: number;
  total_discount: number;
  total_premium_net: number;
  total_admin_fee: number;
  total_amount: number;
  status: B2BBatchStatus;
  insurer_id: string | null;
  insurer_name: string | null;
  master_policy_number: string | null;
  master_policy_document_url: string | null;
  master_policy_signed_url?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  issued_at: string | null;
}

export interface SpB2BBatchItem {
  id: string;
  batch_id: string;
  row_no: number;
  nasabah_name: string;
  nasabah_ktp: string | null;
  nasabah_phone: string | null;
  nasabah_address: string | null;
  contract_no: string | null;
  contract_date: string | null;
  tenor_months: number;
  financing_value: number;
  vehicle_class: VehicleClass;
  make: string | null;
  model: string | null;
  model_year: number | null;
  otr: number | null;
  plate_no: string | null;
  chassis_no: string | null;
  engine_no: string | null;
  bpkb_no: string | null;
  region_text: string | null;
  zone: Zone;
  coverage_type: string;
  rate: number;
  premium_gross: number;
  discount_rate: number;
  discount_amount: number;
  premium_after_discount: number;
  admin_fee: number;
  total_premium: number;
  flags: string[];
  status: B2BBatchItemStatus;
  policy_number: string | null;
  certificate_document_url: string | null;
  // v2.8.23 (order unit): periode pertanggungan, penyusutan multi-tahun, dan
  // apakah diskon dicetak di polis. Baris lama/impor massal: tanggal null,
  // depreciation_rate 0, premium_schedule [], discount_shown_on_policy true.
  coverage_start_date: string | null;
  coverage_end_date: string | null;
  depreciation_rate: number;
  premium_schedule: Array<{ year: number; months: number; sumInsured: number; premiumGross: number }>;
  discount_shown_on_policy: boolean;
  // v2.9.1 (order unit): perluasan, paket, foto. Baris lama: {}, 0, null, [].
  addons: FleetAddOns;
  addon_premium: number;
  plan_id: string | null;
  plan_loading: number;
  vehicle_photos: Array<{ slot: string; url: string; size_bytes?: number | null; uploaded_at?: string }>;
  /** v2.9.13 — order unit: BARU (BSTK/faktur) atau BEKAS (foto). Impor massal: BEKAS. */
  vehicle_condition: 'BARU' | 'BEKAS';
  /** v2.9.13 — tanggal berlaku copy polis yang dilampirkan (YYYY-MM-DD). */
  policy_copy_expiry: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateB2BBulkItemInput {
  rowNo: number;
  nasabahName: string;
  nasabahKtp?: string;
  nasabahPhone?: string;
  nasabahAddress?: string;
  contractNo?: string;
  contractDate?: string;
  tenorMonths: number;
  financingValue: number;
  vehicleClass: VehicleClass;
  commercialBody?: boolean;
  make?: string;
  model?: string;
  modelYear?: number;
  otr?: number;
  plateNo?: string;
  chassisNo?: string;
  engineNo?: string;
  bpkbNo?: string;
  regionText?: string;
  zone: Zone;
  flags?: string[];
  // Order unit saja (lihat actions/b2bBulk.ts → ClientItemInput).
  coverageStartDate?: string;
  multiYearDepreciation?: boolean;
  discountRate?: number;
  discountShownOnPolicy?: boolean;
  /** 'COMPREHENSIVE' hanya mobil & motor; bawaan TLO. */
  coverage?: FleetCoverage;
  /** v2.9.1 — perluasan, paket, foto. */
  addons?: FleetAddOns;
  planId?: string | null;
  vehiclePhotos?: Array<{ slot: string; url: string; size_bytes?: number }>;
  /** v2.9.13 — kondisi unit (BARU → BSTK/faktur, BEKAS → minimal 3 foto). */
  vehicleCondition?: 'BARU' | 'BEKAS';
  /** v2.9.13 — wajib bila slot copy-polis dilampirkan; harus >= hari ini. */
  policyCopyExpiry?: string;
}

export async function createB2BBulkBatch(input: {
  companyName: string;
  sourceFileName?: string;
  /** v2.9.12 — PATH storage file sumber yang diunggah dulu via uploadB2BBulkSourceFile. */
  sourceFile?: { path: string; size: number; mime: string };
  items: CreateB2BBulkItemInput[];
  /** v2.9.7 — pilihan asuransi klien. Server verifikasi dan simpan sebagai
   *  catatan batch; admin melihatnya saat meng-assign insurer. */
  preferredInsurerId?: string | null;
}): Promise<{ batch: SpB2BBatch; totals: Record<string, number> } | { error: string }> {
  const { data, error } = await callGateway('b2b_bulk_create_batch', {
    company_name: input.companyName,
    source_file_name: input.sourceFileName,
    source_file_path: input.sourceFile?.path,
    source_file_size: input.sourceFile?.size,
    source_file_mime: input.sourceFile?.mime,
    items: input.items,
    preferred_insurer_id: input.preferredInsurerId ?? undefined,
  });
  if (error) return { error };
  return data as { batch: SpB2BBatch; totals: Record<string, number> };
}

export async function getB2BBulkBatches(opts: { all?: boolean } = {}): Promise<SpB2BBatch[]> {
  const { data, error } = await callGateway('b2b_bulk_list_batches', opts.all ? { all: true } : {});
  // v2.8.6 — melempar, bukan []: pemanggil menampilkan panel Coba lagi.
  if (error) { console.error('getB2BBulkBatches:', error); throw new Error(error); }
  return (data ?? []) as SpB2BBatch[];
}

export interface B2BBulkPaymentSummary {
  invoice_url: string | null;
  status: string;
  created_at: string;
}

export interface B2BPlanSummary {
  name: string;
  code: string;
  loading_rate: number;
}

export async function getB2BBulkBatch(batchId: string): Promise<{
  batch: SpB2BBatch;
  items: SpB2BBatchItem[];
  payment: B2BBulkPaymentSummary | null;
  plans?: Record<string, B2BPlanSummary>;
} | null> {
  const { data, error } = await callGateway('b2b_bulk_get_batch', { batch_id: batchId });
  if (error) { console.error('getB2BBulkBatch:', error); return null; }
  return data as {
    batch: SpB2BBatch;
    items: SpB2BBatchItem[];
    payment: B2BBulkPaymentSummary | null;
    plans?: Record<string, B2BPlanSummary>;
  };
}

export async function adminGetAllB2BBulkBatches(): Promise<SpB2BBatch[]> {
  const { data, error } = await callGateway('admin_b2b_bulk_list_batches', {});
  if (error) { console.error('adminGetAllB2BBulkBatches:', error); return []; }
  return (data ?? []) as SpB2BBatch[];
}

// ─── B2B corporate users (admin provisioning, v2.7.56) ─────────────────────

export interface SpB2BUser {
  id: string;
  email: string;
  name: string | null;
  phone: string | null;
  company_name: string | null;
  company_reg_no: string | null;
  company_industry: string | null;
  verified: boolean | null;
  created_at: string | null;
  // v2.9.17 — status & optimistic lock. Field KYC (company_npwp,
  // company_address, pic_ktp) sengaja TIDAK ada di tipe daftar: hanya
  // adminGetB2BUser yang mengembalikannya lewat SpB2BUserDetail.
  b2b_deactivated_at?: string | null;
  b2b_deactivated_by?: string | null;
  b2b_profile_version?: number;
}

export interface SpB2BUserDetail extends SpB2BUser {
  company_npwp: string | null;
  company_address: string | null;
  pic_ktp: string | null;
}

/**
 * Daftarkan pengguna B2B baru. mode 'password': admin menyetel kata sandi
 * secara manual (hanya MASTER_ADMIN; sandi ditampilkan sekali dan berlaku
 * PERMANEN — pengguna langsung login dengannya, v2.8.8; require_change: true
 * mengembalikan perilaku wajib-ganti). mode 'invite': email undangan dikirim.
 */
export async function adminCreateB2BUser(input: {
  name: string;
  email: string;
  phone: string;
  company_name: string;
  company_reg_no?: string;
  company_industry?: string;
  company_npwp?: string;
  company_address?: string;
  pic_ktp?: string;
  mode: 'password' | 'invite';
  password?: string;
  require_change?: boolean;
}): Promise<{ data?: SpB2BUser & { id: string }; mode?: string; temp_password?: string | null; error?: string }> {
  return await callGateway('admin_create_b2b_user', input);
}

export async function adminListB2BUsers(): Promise<SpB2BUser[]> {
  const { data, error } = await callGateway('admin_list_b2b_users', {});
  if (error) { console.error('adminListB2BUsers:', error); return []; }
  return (data ?? []) as SpB2BUser[];
}

// ─── v2.9.17 — kelola pengguna B2B dari dashboard admin ────────────────────

/** Ambil field KYC lengkap. Hanya dipanggil saat modal edit dibuka. */
export async function adminGetB2BUser(userId: string): Promise<{ data?: SpB2BUserDetail; error?: string }> {
  return await callGateway('admin_get_b2b_user', { user_id: userId });
}

export interface B2BProfileEdit {
  name?: string;
  phone?: string;
  company_name?: string;
  company_reg_no?: string;
  company_industry?: string;
  company_npwp?: string;
  company_address?: string;
  pic_ktp?: string;
}

/**
 * Edit profil/KYC. `expectedVersion` wajib diisi dari data terakhir yang
 * dibaca; gateway menolak bila ada admin lain yang mengubah lebih dulu.
 */
export async function adminUpdateB2BUser(
  userId: string,
  expectedVersion: number,
  patch: B2BProfileEdit,
): Promise<{ data?: SpB2BUserDetail; error?: string; code?: string }> {
  return await callGateway('admin_update_b2b_user', {
    user_id: userId,
    expected_version: expectedVersion,
    ...patch,
  });
}

export async function adminSetB2BUserActive(
  userId: string,
  active: boolean,
): Promise<{ data?: SpB2BUser; error?: string; code?: string }> {
  return await callGateway('admin_set_b2b_user_active', { user_id: userId, active });
}

/**
 * Hard delete — MASTER_ADMIN saja. Gateway menolak bila masih ada batch dan
 * mengharuskan `confirmEmail` sama persis dengan email akun.
 */
export async function adminDeleteB2BUser(
  userId: string,
  confirmEmail: string,
): Promise<{ data?: { id: string; email: string }; error?: string; code?: string; batch_count?: number }> {
  return await callGateway('admin_delete_b2b_user', {
    user_id: userId,
    confirm_email: confirmEmail,
  });
}

export async function adminIssueB2BBulkBatch(input: {
  batchId: string;
  masterPolicyNumber: string;
  masterPolicyPath: string;
  insurerName?: string;
}): Promise<SpB2BBatch | null> {
  const { data, error } = await callGateway('admin_b2b_bulk_issue', {
    batch_id: input.batchId,
    master_policy_number: input.masterPolicyNumber,
    master_policy_path: input.masterPolicyPath,
    insurer_name: input.insurerName,
  });
  if (error) { console.error('adminIssueB2BBulkBatch:', error); return null; }
  return data as SpB2BBatch;
}

/** Admin: assign which insurer will issue a batch's master policy. */
export async function adminAssignB2BBulkInsurer(batchId: string, insurerId: string): Promise<SpB2BBatch | null> {
  const { data, error } = await callGateway('admin_b2b_bulk_assign_insurer', { batch_id: batchId, insurer_id: insurerId });
  if (error) { console.error('adminAssignB2BBulkInsurer:', error); return null; }
  return data as SpB2BBatch;
}

// ─── Corporate submission insurer routing ──────────────────────────────────

export interface SpB2BSubmissionInsurerAssignment {
  id: string;
  submission_id: string;
  insurer_id: string;
  status: 'ASSIGNED' | 'REQUEST_INFO' | 'QUOTED' | 'DECLINED';
  decision_notes: string | null;
  authorization_confirmed: boolean;
  authorization_confirmed_at: string | null;
  created_at: string;
  updated_at: string;
  quoted_at: string | null;
  insurer?: { id: string; name: string; logo_url: string | null } | null;
  quote?: {
    id: string;
    insurer_name: string;
    premium_amount: number;
    valid_until: string | null;
    terms: string | null;
    status: string;
    created_at: string;
  } | null;
}

export async function adminAssignB2BSubmissionInsurer(input: {
  submissionId: string;
  insurerId: string;
  authorizationConfirmed: boolean;
}): Promise<SpB2BSubmissionInsurerAssignment | null> {
  const { data, error } = await callGateway('admin_b2b_assign_submission_insurer', {
    submission_id: input.submissionId,
    insurer_id: input.insurerId,
    authorization_confirmed: input.authorizationConfirmed,
  });
  if (error) { console.error('adminAssignB2BSubmissionInsurer:', error); return null; }
  return data as SpB2BSubmissionInsurerAssignment;
}

export async function adminListB2BSubmissionInsurers(submissionId: string): Promise<SpB2BSubmissionInsurerAssignment[]> {
  const { data, error } = await callGateway('admin_b2b_list_submission_insurers', { submission_id: submissionId });
  if (error) { console.error('adminListB2BSubmissionInsurers:', error); throw new Error(error); }
  return (data ?? []) as SpB2BSubmissionInsurerAssignment[];
}

// ─── Document upload (reuses the b2b-documents bucket) ────────────────────

// FIX v2.9.12: file sumber klien sebelumnya diunggah fire-and-forget dan
// fungsi ini mengembalikan getPublicUrl() yang pasti 404 (bucket privat) —
// alamat file tidak pernah terekam, admin tidak bisa mengunduh ulang. Kini
// mengembalikan PATH storage + metadata (yang disimpan ke sp_b2b_batches lewat
// createB2BBulkBatch), dan pemanggil WAJIB menunggu hasilnya.
export interface B2BBulkSourceUpload {
  path: string;
  size: number;
  mime: string;
}

export async function uploadB2BBulkSourceFile(clientId: string, batchNumberHint: string, file: File): Promise<B2BBulkSourceUpload | { error: string }> {
  const ext = (file.name.split('.').pop() ?? 'bin').toLowerCase();
  // Sanitasi batchNumberHint mencegah path traversal
  const safeBatchHint = batchNumberHint.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `${clientId}/bulk-source/${safeBatchHint}-${Date.now()}.${ext}`;
  // Tipe MIME ditentukan dari ekstensi bila peramban tidak memberinya (lihat storage.ts).
  const prepared = prepareB2BDocument(file);
  if ('error' in prepared) { console.error('uploadB2BBulkSourceFile:', prepared.error); return { error: prepared.error }; }
  const { data, error } = await supabase.storage.from('b2b-documents').upload(path, prepared.file, { upsert: false, contentType: prepared.file.type });
  if (error || !data) {
    console.error('uploadB2BBulkSourceFile:', error);
    return { error: error?.message ?? 'Gagal mengunggah file sumber.' };
  }
  // data.path adalah path yang BENAR sesuai server (aman terhadap perbedaan
  // sanitasi); jangan bangun path manual di sisi klien.
  return { path: data.path, size: prepared.file.size, mime: prepared.file.type || 'application/octet-stream' };
}

/** Admin: minta tautan unduh berumur pendek untuk file sumber sebuah batch. */
export interface B2BBulkSourceDownload {
  file_name: string | null;
  file_size: number | null;
  file_mime: string | null;
  url: string;
}

export async function adminGetB2BBulkSourceUrl(batchId: string): Promise<B2BBulkSourceDownload | { error: string }> {
  const { data, error } = await callGateway('admin_b2b_bulk_source_url', { batch_id: batchId });
  if (error) return { error };
  return data as B2BBulkSourceDownload;
}

// ─── B2B activity log (v2.9.12) ────────────────────────────────────────────

export interface SpB2BActivityEntry {
  id: string;
  created_at: string;
  client_id: string | null;
  actor_role: string | null;
  actor_email: string | null;
  batch_id: string | null;
  batch_number: string | null;
  action: string;
  summary: string;
  detail: Record<string, unknown> | null;
  ip: string | null;
  user_agent: string | null;
}

export async function adminListB2BActivity(opts: { limit?: number; offset?: number; clientId?: string; batchId?: string } = {}): Promise<SpB2BActivityEntry[]> {
  const { data, error } = await callGateway('admin_b2b_activity_log', {
    limit: opts.limit,
    offset: opts.offset,
    client_id: opts.clientId,
    batch_id: opts.batchId,
  });
  if (error) { console.error('adminListB2BActivity:', error); return []; }
  return (data ?? []) as SpB2BActivityEntry[];
}

// v2.9.24 — roadmap #10: client-side audit log (B2B melihat aktivitas sendiri).
// Gateway memastikan client_id otomatis = caller sendiri.
export async function getMyB2BActivity(opts: { limit?: number; offset?: number } = {}): Promise<SpB2BActivityEntry[]> {
  const { data, error } = await callGateway('b2b_my_activity_log', {
    limit: opts.limit,
    offset: opts.offset,
  });
  if (error) { console.error('getMyB2BActivity:', error); throw new B2BLoadError(error); }
  return (data ?? []) as SpB2BActivityEntry[];
}

// v2.9.24 — roadmap #3: riwayat pembayaran B2B (batch + order).
export interface B2BPaymentEntry {
  id: string;
  batch_id: string | null;
  order_id: string | null;
  invoice_url: string | null;
  status: string;
  paid_amount: number | null;
  /** Tidak lagi dikirim gateway sejak v2.28.2 (biaya internal). */
  xendit_fee?: number | null;
  created_at: string;
  paid_at: string | null;
  expired_at: string | null;
  _kind: 'batch' | 'order';
  _title: string;
  _subtitle: string;
}

// v2.9.27 — paginasi diekspos: batas default 100, maks 200 per halaman.
// `has_more` dideteksi di pemanggil via `rows.length === limit` (pola yang
// sama dengan b2b_my_activity_log) — server tidak mengirim metadata terpisah
// agar respons tetap flat array yang backward-compatible dengan pemanggil lama.
export async function getMyB2BPayments(opts: { limit?: number; offset?: number } = {}): Promise<B2BPaymentEntry[]> {
  const { data, error } = await callGateway('b2b_my_payments', {
    limit: opts.limit,
    offset: opts.offset,
  });
  if (error) { console.error('getMyB2BPayments:', error); throw new B2BLoadError(error); }
  return (data ?? []) as B2BPaymentEntry[];
}

// v2.9.25 — roadmap #2: Documents Center. Mirip `getB2BBulkBatches` tetapi
// ikut menandatangani master_policy_document_url pada ISSUED batch, supaya
// layar dokumen dapat merender link unduh langsung.
export type SpB2BBatchWithSignedUrl = SpB2BBatch & { master_policy_signed_url?: string | null };

// Perbaikan audit B2B: daftar tidak lagi ditandatangani saat dimuat. URL
// bertanda tangan hanya berlaku 5 menit, jadi tautan yang dibuat saat layar
// dibuka sudah mati ketika klien memilih Unduh beberapa menit kemudian.
// Layar Dokumen kini meminta URL segar per batch saat dokumen dibuka
// (getMyB2BMasterPolicyUrl). Baris tetap memuat master_policy_document_url
// (PATH di bucket privat) sehingga layar tahu dokumen mana yang tersedia.
export async function getMyB2BBatchesWithDocuments(): Promise<SpB2BBatchWithSignedUrl[]> {
  const { data, error } = await callGateway('b2b_bulk_list_batches', {});
  if (error) { console.error('getMyB2BBatchesWithDocuments:', error); throw new B2BLoadError(error); }
  return (data ?? []) as SpB2BBatchWithSignedUrl[];
}

/** URL unduh polis induk yang segar (berlaku 5 menit), diminta saat dokumen dibuka. */
export async function getMyB2BMasterPolicyUrl(batchId: string): Promise<string | null> {
  const { data, error } = await callGateway('b2b_bulk_get_batch', { batch_id: batchId });
  if (error) { console.error('getMyB2BMasterPolicyUrl:', error); throw new B2BLoadError(error); }
  return (data as { batch?: { master_policy_signed_url?: string | null } } | null)?.batch?.master_policy_signed_url ?? null;
}

// FIX 2026-11-05: b2b-documents is a PRIVATE bucket. The previous version of
// this function uploaded directly with the browser client (which happened to
// satisfy the bucket's owner-folder INSERT policy because the path's first
// segment was the admin's own auth.uid()) and then called getPublicUrl() —
// which returns a URL that 404s on a private bucket. Uploads it via a
// service_role-issued signed upload URL instead (admin_b2b_bulk_request_upload_url)
// and returns the storage PATH, which admin_b2b_bulk_issue now expects and
// every reader resolves to a short-lived signed URL on demand.
export async function uploadB2BBulkMasterPolicy(batchId: string, file: File): Promise<string | null> {
  const { data, error } = await callGateway('admin_b2b_bulk_request_upload_url', { batch_id: batchId, file_name: file.name });
  if (error || !data) { console.error('uploadB2BBulkMasterPolicy: request_upload_url:', error); return null; }
  const { path, token } = data as { path: string; signed_url: string; token: string };
  const { error: upErr } = await supabase.storage.from('b2b-documents').uploadToSignedUrl(path, token, file, { contentType: file.type });
  if (upErr) { console.error('uploadB2BBulkMasterPolicy: upload:', upErr); return null; }
  return path;
}

// ─── Payment (dedicated edge function — one invoice per batch) ─────────────

export interface XenditInvoiceResult {
  invoice_url: string;
  xendit_invoice_id: string;
  external_id: string;
  status: string;
  reused?: boolean;
}

export async function createB2BBulkInvoice(batchId: string): Promise<XenditInvoiceResult | null> {
  try {
    const { data: { session } } = await supabase.auth.getSession();
    const token = session?.access_token ?? (import.meta.env.VITE_SUPABASE_ANON_KEY as string);
    const res = await fetch(`${SUPABASE_URL}/functions/v1/create-b2b-bulk-invoice`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
      body: JSON.stringify({ batch_id: batchId }),
    });
    if (!res.ok) {
      console.error('createB2BBulkInvoice error:', await res.text());
      return null;
    }
    return (await res.json()) as XenditInvoiceResult;
  } catch (err) {
    console.error('createB2BBulkInvoice error:', err);
    return null;
  }
}

// ─── B2B fleet rate sets (admin-editable; see actions/b2bSettings.ts) ──────
// Covers only what services/b2bFleetRating.ts's calcBulkPremium() doesn't
// already get from the active sp_ojk_rate_sets row: pickup/truck rate, heavy
// equipment rate, the two discount rates, the three admin fees, and the
// minimum premium floor.

export interface SpB2BFleetRateSet {
  id: string;
  version: string;
  source_reference: string;
  effective_date: string;
  is_active: boolean;
  rates: {
    pickupTruckTloMin: Record<'1' | '2' | '3', number>;
    heavyEquipmentRate: number;
    discountRateStandard: number;
    discountRateHeavy: number;
    adminFeeMotorcycle: number;
    adminFeeCar: number;
    adminFeeHeavy: number;
    minPremiumGross: number;
  };
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export async function getActiveB2BFleetRateConfig(): Promise<SpB2BFleetRateSet | null> {
  const { data, error } = await callGateway('get_active_b2b_fleet_rate_config', {});
  if (error) { console.error('getActiveB2BFleetRateConfig:', error); return null; }
  return (data as SpB2BFleetRateSet | null) ?? null;
}

export async function adminListB2BFleetRateSets(): Promise<SpB2BFleetRateSet[]> {
  const { data, error } = await callGateway('admin_list_b2b_fleet_rate_sets', {});
  if (error) { console.error('adminListB2BFleetRateSets:', error); return []; }
  return (data ?? []) as SpB2BFleetRateSet[];
}

export async function adminSaveB2BFleetRateSet(input: Partial<SpB2BFleetRateSet> & { id?: string; version: string; rates: SpB2BFleetRateSet['rates'] }): Promise<SpB2BFleetRateSet | null> {
  const { data, error } = await callGateway('admin_save_b2b_fleet_rate_set', input);
  if (error) { console.error('adminSaveB2BFleetRateSet:', error); return null; }
  return data as SpB2BFleetRateSet;
}

export async function adminActivateB2BFleetRateSet(id: string): Promise<boolean> {
  const { error } = await callGateway('admin_activate_b2b_fleet_rate_set', { id });
  if (error) { console.error('adminActivateB2BFleetRateSet:', error); return false; }
  return true;
}

export async function adminDeleteB2BFleetRateSet(id: string): Promise<boolean> {
  const { error } = await callGateway('admin_delete_b2b_fleet_rate_set', { id });
  if (error) { console.error('adminDeleteB2BFleetRateSet:', error); return false; }
  return true;
}

// ─── B2B Plans (paket asuransi B2B, v2.9.1) ────────────────────────────────

export interface SpB2BPlan {
  id: string;
  code: string;
  name: string;
  description: string | null;
  loading_rate: number;        // 0.10 = +10% di atas premi setelah diskon
  benefits: string[];
  pros: string[];              // v2.9.2 — kelebihan
  cons: string[];              // v2.9.2 — kekurangan / batasan
  is_active: boolean;
  sort_order: number;
  // v2.9.15 — kustomisasi kartu paket clay (via gateway).
  accent_color?: string | null;
  icon?: string | null;
  featured?: boolean;
  created_at: string;
  updated_at: string;
}

export async function listActiveB2BPlans(): Promise<SpB2BPlan[]> {
  const { data, error } = await callGateway('list_active_b2b_plans', {});
  if (error) { console.error('listActiveB2BPlans:', error); return []; }
  return (data ?? []) as SpB2BPlan[];
}

export async function adminListB2BPlans(): Promise<SpB2BPlan[]> {
  const { data, error } = await callGateway('admin_list_b2b_plans', {});
  if (error) { console.error('adminListB2BPlans:', error); return []; }
  return (data ?? []) as SpB2BPlan[];
}

export async function adminSaveB2BPlan(input: {
  id?: string;
  code: string;
  name: string;
  description?: string | null;
  loading_rate: number;
  benefits: string[];
  pros?: string[];
  cons?: string[];
  is_active?: boolean;
  sort_order?: number;
  accent_color?: string | null;
  icon?: string;
  featured?: boolean;
}): Promise<SpB2BPlan | null> {
  const { data, error } = await callGateway('admin_save_b2b_plan', input);
  if (error) { console.error('adminSaveB2BPlan:', error); return null; }
  return data as SpB2BPlan;
}

export async function adminDeleteB2BPlan(id: string): Promise<{ success: boolean; deactivated?: boolean }> {
  const { data, error } = await callGateway('admin_delete_b2b_plan', { id });
  if (error) { console.error('adminDeleteB2BPlan:', error); return { success: false }; }
  return (data ?? { success: false }) as { success: boolean; deactivated?: boolean };
}

// ─── Batch lifecycle & fleet renewal (v2.9.28) ─────────────────────────────
// Server-side actions only for now: the portal screens that consume these are
// a separate frontend increment (see docs/B2B_BATCH_LIFECYCLE.md).

export async function cancelMyB2BBatch(batchId: string, reason?: string): Promise<boolean> {
  const { error } = await callGateway('b2b_bulk_cancel_batch', { batch_id: batchId, reason: reason ?? null });
  if (error) { console.error('cancelMyB2BBatch:', error); return false; }
  return true;
}

export async function adminCancelB2BBatch(batchId: string, reason?: string): Promise<boolean> {
  const { error } = await callGateway('admin_b2b_bulk_cancel_batch', { batch_id: batchId, reason: reason ?? null });
  if (error) { console.error('adminCancelB2BBatch:', error); return false; }
  return true;
}

export async function adminExpireStaleB2BBatches(olderThanDays = 7): Promise<{ scanned: number; expired: number } | null> {
  const { data, error } = await callGateway('admin_b2b_expire_stale_batches', { older_than_days: olderThanDays });
  if (error) { console.error('adminExpireStaleB2BBatches:', error); return null; }
  return (data ?? null) as { scanned: number; expired: number } | null;
}

export interface B2BFleetRenewalItem {
  id: string;
  batch_id: string;
  batch_number: string | null;
  row_no: number;
  nasabah_name: string;
  plate_no: string | null;
  make: string | null;
  model: string | null;
  coverage_end_date: string;
  days_remaining: number;
  urgency: 'CRITICAL' | 'SOON' | 'PLANNED';
}

export async function getMyB2BFleetRenewals(withinDays = 90): Promise<B2BFleetRenewalItem[]> {
  const { data, error } = await callGateway('b2b_fleet_renewals', { within_days: withinDays });
  if (error) { console.error('getMyB2BFleetRenewals:', error); throw new B2BLoadError(error); }
  return ((data as { items?: B2BFleetRenewalItem[] } | null)?.items ?? []) as B2BFleetRenewalItem[];
}

export interface B2BBatchAging {
  as_of: string;
  window_days: number;
  row_count: number;
  truncated: boolean;
  buckets: Array<{ key: string; label: string; batches: number; amount: number }>;
  by_status: Record<string, { batches: number; amount: number }>;
}

export async function adminGetB2BBatchAging(days = 180): Promise<B2BBatchAging | null> {
  const { data, error } = await callGateway('admin_b2b_batch_aging', { days });
  if (error) { console.error('adminGetB2BBatchAging:', error); return null; }
  return (data ?? null) as B2BBatchAging | null;
}
