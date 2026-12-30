// insurerView.ts — apa yang boleh dilihat asuransi tentang sebuah order.
//
// Aturan bisnis (Roland, Des 2026): asuransi tidak boleh tahu data agen yang
// mengajukan order. Yang tersampaikan hanya KODE AGEN (mis. SP-20810), atau
// "Langsung" bila nasabah membeli sendiri. Selain itu asuransi tidak menerima:
//  - id/nama/telepon/email agen, id akun nasabah, reviewer internal;
//  - komisi, koin, diskon dan premi neto (diskon dibiayai dari komisi agen,
//    jadi angkanya membuka komisi);
//  - analisis AI internal (laporan fraud, rekomendasi admin) di vehicle_details;
//  - metadata berkas mentah (nama berkas asli, EXIF perangkat, GPS).
//
// v2.36 — SPPA lengkap untuk asuransi: data pemegang polis (KYC), pernyataan
// SPPA, rekam persetujuan nasabah (tanpa hash IP/perangkat) dan temuan per
// foto survei (tanpa path, GPS, perangkat, nama berkas asli). Kontak nasabah
// yang ternyata kontak agen pengaju dikosongkan saat dibaca (order lama).
//
// Modul ini murni (tanpa Deno/Supabase) supaya diuji di vitest
// (services/__tests__/insurerView.test.ts) dan dipakai data-gateway,
// insurer-partner-api dan submit-policy-insurer.

import { sharePhotoDetail, type ForensicPhotoInput } from './surveyPhotoForensics.ts';
import { stripAgentContactFromClient } from './clientContact.ts';
import { maskContacts, readInsurerRequest, revisionsForInsurer } from './orderRevision.ts';

/** Kolom order yang tidak pernah keluar ke asuransi, apa pun jalurnya. */
export const INSURER_HIDDEN_ORDER_FIELDS = [
  'agent_id', 'agent_name', 'agent_code', 'agent_phone', 'agent_email',
  'client_id', 'created_by', 'submitted_by', 'referral_code', 'referrer_id',
  'commission_rate', 'commission_amount', 'commission_credited_at', 'coin_reward',
  'reviewer_id', 'reviewer_notes',
  'discount_rate', 'discount_amount', 'net_premium', 'promo_code',
  'ai_admin_recommendation', 'ai_admin_confidence', 'ai_admin_risk_level',
  'ai_admin_reasoning', 'ai_admin_flags', 'ai_admin_reviewed_at',
  'sp_policy_id', 'deleted_at', 'insurer_review_token_id',
] as const;

/**
 * Kolom order yang dipilih untuk asuransi (halaman review bertoken dan portal).
 * agent_id ikut dipilih hanya untuk mencari kode agen, lalu dibuang oleh
 * toInsurerOrder(). Jangan pernah memakai select('*') untuk asuransi.
 */
export const INSURER_ORDER_SELECT = [
  'id', 'order_number', 'agent_id',
  'client_name', 'client_phone', 'client_email', 'client_ktp',
  'product_code', 'product_name', 'vehicle_type', 'vehicle_category', 'vehicle_details', 'vehicle_image_url',
  'ai_score', 'ai_verdict', 'ai_findings',
  'coverage_type', 'sum_insured', 'zone', 'addons',
  'base_premium', 'addon_premium', 'admin_fee', 'stamp_duty', 'application_fee', 'delivery_fee', 'total_premium', 'ojk_rate',
  'delivery_method', 'delivery_region',
  'start_date', 'end_date', 'status',
  'insurer_id', 'insurer_name', 'insurer_decision', 'insurer_decision_notes', 'insurer_decision_at',
  'policy_number', 'policy_document_url', 'policy_upload_deadline',
  'payment_status', 'payment_due_at', 'paid_at',
  'created_at', 'updated_at', 'reviewed_at', 'issued_at',
].join(', ');

const VEHICLE_KEYS = [
  'make', 'model', 'year', 'variant', 'color',
  'plate', 'plateCode', 'plateNum', 'plateSuffix',
  'chassis', 'engine', 'usage', 'province',
  // Nama lama yang masih dibaca sebagai cadangan oleh layar Insurer.
  'brand', 'plate_number', 'chassis_number', 'engine_number',
  // v2.49.0 — dokumen pengganti survei: BSTK mobil baru, copy polis lama (OONA).
  'bstk_attached', 'prior_policy_attached', 'prior_policy_insurer',
  // v2.55.0 — masa pertanggungan (tahun) yang dihitung server.
  'policy_term_years',
] as const;

const UW_KEYS = [
  'vehicle_class', 'use_category', 'is_brand_new', 'bstk_date', 'is_ev', 'is_sport_car',
  'leasing_company', 'loading_pct', 'survey', 'deductibles',
] as const;

// Data pemegang polis untuk SPPA (lihat _shared/insuredKyc.ts).
const INSURED_KEYS = [
  'name', 'nik', 'phone', 'email', 'birth_date', 'occupation', 'address', 'city', 'postal_code',
] as const;

// Rekam persetujuan SPPA (lihat _shared/sppaConsent.ts). Hash IP/perangkat
// dan kecocokan perangkat dengan agen tetap di SurePath.
const CONSENT_KEYS = [
  'version', 'method', 'terms_version', 'content_hash', 'consented_at', 'items', 'typed_name', 'agent_code',
] as const;

// Ringkasan skor foto survei (lihat services/surveyPhotoVerification.ts
// SurveyScore). Daftar foto mentah (path, sha256, EXIF/GPS) tidak ikut.
const PHOTO_VERIFICATION_KEYS = [
  'status', 'score', 'threshold', 'summary', 'version', 'prompt_version', 'reference_time',
  'missing_slots', 'unread_slots', 'deductions', 'ai_available', 'checked_at',
] as const;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function pick(src: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in src && src[k] !== undefined) out[k] = src[k];
  return out;
}

/** Isian bebas tidak boleh menjadi jalan menitipkan kontak mitra. */
function maskTexts(src: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  for (const k of keys) if (typeof src[k] === 'string') src[k] = maskContacts(src[k] as string);
  return src;
}

/**
 * Data kendaraan untuk asuransi: identitas kendaraan + parameter underwriting
 * yang memang menentukan tarif. Laporan AI internal, temuan fraud dan catatan
 * tinjauan manual SurePath tidak ikut. Non-motor (null) tetap null.
 */
export function sanitizeVehicleDetailsForInsurer(vd: unknown): Record<string, unknown> | null {
  if (!isPlainObject(vd)) return null;
  const out = maskTexts(pick(vd, VEHICLE_KEYS), ['color', 'variant', 'usage']);
  if (isPlainObject(vd.uw)) out.uw = pick(vd.uw, UW_KEYS);
  if (isPlainObject(vd.photo_verification)) {
    const pv = pick(vd.photo_verification, PHOTO_VERIFICATION_KEYS);
    // Temuan per foto (slot, SHA-256, hasil baca, catatan forensik tanpa
    // perangkat/GPS/nama berkas) supaya laporan audit foto bisa dicetak.
    const photos = vd.photo_verification.photos;
    if (Array.isArray(photos)) {
      pv.photos = photos.filter(isPlainObject).map((p) => sharePhotoDetail(p as ForensicPhotoInput, 'INSURER'));
    }
    out.photo_verification = pv;
  }
  if (isPlainObject(vd.insured)) out.insured = maskTexts(pick(vd.insured, INSURED_KEYS), ['occupation', 'address', 'city']);
  if (isPlainObject(vd.declarations)) {
    const d: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(vd.declarations)) {
      if (typeof v === 'boolean' || (k === 'accepted_at' && typeof v === 'string')) d[k.slice(0, 60)] = v;
    }
    out.declarations = d;
  }
  for (const k of ['sppa_consent', 'sppa_agent_attestation'] as const) {
    if (isPlainObject(vd[k])) out[k] = pick(vd[k] as Record<string, unknown>, CONSENT_KEYS);
  }
  // Permintaan asuransi yang terakhir dan jejak perbaikan mitra (kontak di
  // dalam catatan mitra sudah disamarkan, lihat _shared/orderRevision.ts).
  const request = readInsurerRequest(vd);
  if (request) out.insurer_request = request;
  const revisions = revisionsForInsurer(vd);
  if (revisions.length > 0) out.revisions = revisions;
  return out;
}

// Jenis dokumen pelengkap yang boleh dikenali asuransi (bukan data agen).
const INSURER_DOC_KINDS = new Set(['BSTK', 'PRIOR_POLICY']);

/** Metadata dokumen untuk asuransi: slot foto, dan jenis dokumen pelengkap bila dikenal. */
export function sanitizeDocumentMetaForInsurer(meta: unknown): { slot: string | null; kind?: string } {
  // Nama sudut foto dari aplikasi: huruf, boleh diakhiri nomor urut pendek.
  const slot = isPlainObject(meta) && typeof meta.slot === 'string' && /^[a-z][a-z_-]{0,23}\d{0,2}$/i.test(meta.slot) ? meta.slot : null;
  const kind = isPlainObject(meta) && typeof meta.kind === 'string' && INSURER_DOC_KINDS.has(meta.kind) ? meta.kind : null;
  return kind ? { slot, kind } : { slot };
}

export type OrderSource = 'MITRA' | 'LANGSUNG';

export interface AgentCodeInfo {
  agent_code: string | null;
  order_source: OrderSource;
  /** Kontak agen pengaju, hanya untuk mengosongkan kontak nasabah yang sama. Tidak pernah dikirim. */
  contact?: { name?: unknown; phone?: unknown; email?: unknown; ktp?: unknown } | null;
}

/**
 * Kode agen per id pengaju. Pengaju berperan AGENT dengan kode → kode itu;
 * selain itu (nasabah membeli sendiri, admin, agen tanpa kode) → tanpa kode.
 * Agen tanpa kode tetap MITRA supaya asuransi tahu order datang dari mitra.
 */
export function agentCodeFor(user: { role?: unknown; agent_code?: unknown } | null | undefined): AgentCodeInfo {
  if (!user || String(user.role ?? '').toUpperCase() !== 'AGENT') {
    return { agent_code: null, order_source: 'LANGSUNG' };
  }
  const code = typeof user.agent_code === 'string' && user.agent_code.trim() ? user.agent_code.trim() : null;
  return { agent_code: code, order_source: 'MITRA' };
}

export type InsurerOrderView<T> = T & AgentCodeInfo;

/** Bentuk order yang dikirim ke asuransi. Selalu salinan. */
export function toInsurerOrder<T extends Record<string, unknown>>(order: T, info?: AgentCodeInfo | null): InsurerOrderView<T>;
export function toInsurerOrder(order: null | undefined, info?: AgentCodeInfo | null): null;
export function toInsurerOrder<T extends Record<string, unknown>>(
  order: T | null | undefined,
  info?: AgentCodeInfo | null,
): InsurerOrderView<T> | null {
  if (!order) return null;
  const out: Record<string, unknown> = { ...order };
  for (const k of INSURER_HIDDEN_ORDER_FIELDS) delete out[k];
  if ('vehicle_details' in out) out.vehicle_details = sanitizeVehicleDetailsForInsurer(out.vehicle_details);
  if (info?.contact) blankAgentContact(out, info.contact);
  const resolved: AgentCodeInfo = info ?? { agent_code: null, order_source: 'LANGSUNG' };
  out.agent_code = resolved.agent_code;
  out.order_source = resolved.order_source;
  return out as InsurerOrderView<T>;
}

/**
 * Order lama bisa menyimpan kontak agen sebagai kontak nasabah (sebelum
 * create_policy_order mengosongkannya). Saat dibaca untuk asuransi, telepon,
 * email dan NIK itu dikosongkan, juga di data pemegang polis.
 */
function blankAgentContact(out: Record<string, unknown>, agent: NonNullable<AgentCodeInfo['contact']>): void {
  const top = stripAgentContactFromClient({
    agent,
    client: { name: out.client_name, phone: out.client_phone, email: out.client_email, ktp: out.client_ktp },
  });
  for (const k of top.dropped) out[`client_${k}`] = null;
  const vd = out.vehicle_details;
  if (isPlainObject(vd) && isPlainObject(vd.insured)) {
    const ins = vd.insured;
    const r = stripAgentContactFromClient({ agent, client: { name: ins.name ?? out.client_name, phone: ins.phone, email: ins.email, ktp: ins.nik } });
    if (r.dropped.length > 0) {
      const next: Record<string, unknown> = { ...ins };
      for (const k of r.dropped) delete next[k === 'ktp' ? 'nik' : k];
      out.vehicle_details = { ...vd, insured: next };
    }
  }
}

/** Klien DB minimal yang dibutuhkan pencarian kode agen. */
// deno-lint-ignore no-explicit-any
type MinimalDb = { from: (table: string) => any };

/**
 * Cari kode agen untuk sekumpulan order (satu query). Kegagalan baca tidak
 * pernah membuka data agen; order dianggap tanpa kode.
 */
export async function lookupAgentCodes(
  db: MinimalDb,
  agentIds: Array<unknown>,
): Promise<Map<string, AgentCodeInfo>> {
  const ids = [...new Set(agentIds.filter((v) => typeof v === 'string' && v).map(String))];
  const map = new Map<string, AgentCodeInfo>();
  if (ids.length === 0) return map;
  try {
    const { data, error } = await db.from('sp_users').select('id, role, agent_code, name, phone, email, ktp').in('id', ids);
    if (error) return map;
    for (const u of (data ?? []) as Array<{ id: string; role?: string; agent_code?: string | null; name?: string; phone?: string; email?: string; ktp?: string }>) {
      map.set(String(u.id), { ...agentCodeFor(u), contact: { name: u.name, phone: u.phone, email: u.email, ktp: u.ktp } });
    }
  } catch {
    // Diam: tanpa kode lebih aman daripada gagal total.
  }
  return map;
}

/** Ubah banyak order sekaligus ke bentuk asuransi, dengan kode agen. */
export async function toInsurerOrders<T extends Record<string, unknown>>(
  db: MinimalDb,
  orders: T[] | null | undefined,
): Promise<InsurerOrderView<T>[]> {
  const rows = orders ?? [];
  const codes = await lookupAgentCodes(db, rows.map((o) => o.agent_id));
  return rows.map((o) => toInsurerOrder(o, codes.get(String(o.agent_id ?? '')) ?? null));
}
