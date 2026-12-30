// sppaConsent.ts — persetujuan SPPA oleh nasabah (dan atestasi agen).
//
// SPPA (Surat Permintaan Penutupan Asuransi) adalah permintaan NASABAH kepada
// penanggung. Di SurePath agen mengisi wizard atas nama nasabah, jadi nasabah
// harus membaca dan menyetujui sendiri isi SPPA sebelum pembayaran dibuka.
// Modul ini murni (Web Crypto saja) dan dipakai bersama oleh:
//   • data-gateway (aksi sppa: get/confirm publik, atestasi agen),
//   • _shared/xenditOrderInvoice.ts (gerbang sebelum invoice Xendit dibuat),
//   • klien (halaman /sppa/:token, lembar atestasi agen, cetak SPPA).
//
// Catatan bukti yang disimpan server di vehicle_details.sppa_consent:
//   versi teks, waktu, isi yang dicentang, nama yang diketik nasabah, sidik
//   SHA-256 atas isi SPPA kanonik, dan HMAC tersamar atas IP & user agent.
// Klien TIDAK PERNAH boleh menulis field ini (create_policy_order membuangnya).
// Lihat docs/SPPA.md.

import { PURCHASE_TERMS_VERSION } from './purchaseTerms.ts';
import { SPPA_DECLARATIONS } from './insuredKyc.ts';
import { REVISION_SERVER_FIELDS } from './orderRevision.ts';

export const SPPA_CONSENT_VERSION = 'sppa-consent-v1';
/** Label kunci HMAC sidik perangkat (ganti label = ganti kunci). */
export const SPPA_FP_LABEL = 'sppa-consent-fp-v1';
/** Tautan konfirmasi SPPA berlaku 7 hari. */
export const SPPA_LINK_TTL_SEC = 7 * 86_400;
export const SPPA_LINK_LABEL = 'sppa-link-v1';

/** Field vehicle_details yang hanya boleh ditulis server. */
export const SPPA_SERVER_ONLY_FIELDS = ['sppa_consent', 'sppa_agent_attestation', 'sppa_submit_fp'] as const;

export type SppaConsentMethod = 'CUSTOMER_LINK' | 'AGENT_ATTESTED';

export type CustomerConsentKey = 'sppa_read_true' | 'terms' | 'data_processing' | 'ai_photo_indicative';
export type AgentAttestationKey = 'customer_read_agreed' | 'customer_present' | 'paying_on_request';

/**
 * Centang yang wajib dipilih nasabah di halaman /sppa/:token. Setiap butir
 * terpisah (UU PDP: persetujuan untuk tujuan berbeda harus dapat dibedakan).
 */
export const CUSTOMER_CONSENT_ITEMS: ReadonlyArray<{ key: CustomerConsentKey; label: string }> = [
  {
    key: 'sppa_read_true',
    label: 'Saya sudah membaca seluruh SPPA di atas. Data dan pernyataannya benar, lengkap, dan sesuai dokumen asli. Saya paham keterangan yang tidak benar atau disembunyikan dapat membuat klaim tidak dibayar atau pertanggungan dibatalkan.',
  },
  {
    key: 'terms',
    label: 'Saya sudah membaca dan menyetujui Syarat & Ketentuan Pembelian SurePath, termasuk rincian premi dan biaya yang akan saya bayar.',
  },
  {
    key: 'data_processing',
    label: 'Saya menyetujui SurePath memproses data pribadi saya dan mengirimkan SPPA beserta foto kendaraan ke perusahaan asuransi dan penyedia pembayaran untuk penutupan asuransi ini.',
  },
  {
    key: 'ai_photo_indicative',
    label: 'Saya paham hasil penilaian foto oleh AI hanya indikatif dan bisa keliru. Keputusan akhir ada pada perusahaan asuransi.',
  },
];

/**
 * Atestasi agen bila pembayaran dilakukan di perangkat agen. Ini cadangan:
 * persetujuan nasabah sendiri lewat tautan tetap lebih kuat.
 */
export const AGENT_ATTESTATION_ITEMS: ReadonlyArray<{ key: AgentAttestationKey; label: string }> = [
  {
    key: 'customer_read_agreed',
    label: 'Nasabah sudah membaca sendiri seluruh isi SPPA dan Syarat & Ketentuan Pembelian, lalu menyatakan setuju.',
  },
  {
    key: 'customer_present',
    label: 'Saya mengisi SPPA berdasarkan keterangan dan dokumen asli dari nasabah, dan nasabah hadir atau terhubung langsung saat menyetujui.',
  },
  {
    key: 'paying_on_request',
    label: 'Pembayaran dilakukan atas permintaan nasabah. Saya paham atestasi palsu adalah pelanggaran berat dan dapat dilaporkan.',
  },
];

// ── Isi SPPA kanonik & sidik SHA-256 ──────────────────────────────────────

/** Baris order (sp_policy_orders) yang membentuk isi SPPA. */
export interface SppaOrderRow {
  order_number?: unknown;
  product_code?: unknown;
  product_name?: unknown;
  insurer_id?: unknown;
  insurer_name?: unknown;
  coverage_type?: unknown;
  vehicle_type?: unknown;
  sum_insured?: unknown;
  zone?: unknown;
  start_date?: unknown;
  end_date?: unknown;
  client_name?: unknown;
  client_phone?: unknown;
  client_email?: unknown;
  client_ktp?: unknown;
  base_premium?: unknown;
  addon_premium?: unknown;
  admin_fee?: unknown;
  stamp_duty?: unknown;
  application_fee?: unknown;
  delivery_fee?: unknown;
  delivery_method?: unknown;
  discount_amount?: unknown;
  total_premium?: unknown;
  addons?: unknown;
  vehicle_details?: unknown;
}

/** Kolom yang dibaca server untuk menyusun isi SPPA (select). */
export const SPPA_ORDER_COLUMNS = [
  'order_number', 'product_code', 'product_name', 'insurer_id', 'insurer_name', 'coverage_type',
  'vehicle_type', 'sum_insured', 'zone', 'start_date', 'end_date', 'client_name', 'client_phone',
  'client_email', 'client_ktp', 'base_premium', 'addon_premium', 'admin_fee', 'stamp_duty',
  'application_fee', 'delivery_fee', 'delivery_method', 'discount_amount', 'total_premium',
  'addons', 'vehicle_details',
] as const;

const s = (v: unknown): string | null => {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' && typeof v !== 'number' && typeof v !== 'boolean') return null;
  const t = String(v).replace(/\s+/g, ' ').trim();
  return t ? t : null;
};
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : {};

/** Kunci aktif dari `addons` (objek boolean/angka atau array string). */
function addonKeys(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map((x) => s(x)).filter((x): x is string => Boolean(x)).sort();
  const o = obj(raw);
  return Object.keys(o).filter((k) => {
    const v = o[k];
    return v === true || (typeof v === 'number' && v > 0) || (typeof v === 'string' && v !== '' && v !== '0' && v !== 'false');
  }).sort();
}

/**
 * Isi SPPA kanonik: hanya data yang disetujui nasabah, dengan bentuk tetap.
 * Urutan kunci tidak penting karena canonicalJson mengurutkannya.
 */
export function buildSppaContent(order: SppaOrderRow): Record<string, unknown> {
  const vd = obj(order.vehicle_details);
  const uw = obj(vd.uw);
  const ins = obj(vd.insured);
  const dec = obj(vd.declarations);
  const deductibles = Array.isArray(uw.deductibles)
    ? (uw.deductibles as unknown[]).map((d) => ({ label: s(obj(d).label), value: s(obj(d).value) }))
    : [];
  return {
    order_number: s(order.order_number),
    product: { code: s(order.product_code), name: s(order.product_name) },
    insurer: { id: s(order.insurer_id), name: s(order.insurer_name) },
    coverage_type: s(order.coverage_type),
    vehicle_type: s(order.vehicle_type),
    sum_insured: num(order.sum_insured),
    zone: num(order.zone),
    period: { start: s(order.start_date), end: s(order.end_date) },
    policyholder: {
      name: s(ins.name) ?? s(order.client_name),
      nik: s(ins.nik) ?? s(order.client_ktp),
      phone: s(ins.phone) ?? s(order.client_phone),
      email: s(ins.email) ?? s(order.client_email),
      birth_date: s(ins.birth_date),
      occupation: s(ins.occupation),
      address: s(ins.address),
      city: s(ins.city),
      postal_code: s(ins.postal_code),
    },
    vehicle: {
      make: s(vd.make),
      model: s(vd.model),
      variant: s(vd.variant),
      year: s(vd.year),
      color: s(vd.color),
      plate: s(vd.plate),
      chassis: s(vd.chassis_number) ?? s(vd.chassis),
      engine: s(vd.engine_number) ?? s(vd.engine),
      province: s(vd.province),
      use_category: s(uw.use_category) ?? s(vd.usage),
      is_brand_new: uw.is_brand_new === true,
      bstk_date: s(uw.bstk_date),
      leasing_company: s(uw.leasing_company),
      deductibles,
    },
    premium: {
      base: num(order.base_premium),
      addon: num(order.addon_premium),
      policy_cost: num(order.admin_fee),
      stamp_duty: num(order.stamp_duty),
      application_fee: num(order.application_fee),
      delivery_fee: num(order.delivery_fee),
      discount: num(order.discount_amount),
      total: num(order.total_premium),
      addons: addonKeys(order.addons),
    },
    delivery_method: s(order.delivery_method),
    declarations: Object.fromEntries(SPPA_DECLARATIONS.map(({ key }) => [key, dec[key] === true])),
  };
}

/** JSON dengan kunci terurut di setiap tingkat (deterministik). */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'number') return Number.isFinite(value) ? JSON.stringify(value) : 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v)).join(',')}]`;
  if (typeof value === 'object') {
    const o = value as Record<string, unknown>;
    return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
  }
  return 'null';
}

const enc = new TextEncoder();

function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(text) as BufferSource));
}

/** Sidik isi SPPA: SHA-256 atas JSON kanonik + versi S&K yang berlaku. */
export async function sppaContentHash(order: SppaOrderRow, termsVersion: string = PURCHASE_TERMS_VERSION): Promise<string> {
  return sha256Hex(canonicalJson({ sppa: buildSppaContent(order), terms_version: termsVersion }));
}

export const CONTENT_HASH_RE = /^[0-9a-f]{64}$/;

/**
 * Sidik perangkat tersamar: HMAC-SHA256(kunci turunan secret, nilai), 32 hex.
 * Ruang IPv4 kecil, jadi SHA-256 polos bisa ditebak; HMAC dengan kunci server
 * tidak. Nilai kosong menghasilkan null.
 */
export async function fingerprintHash(secret: string, value: string | null | undefined): Promise<string | null> {
  const v = String(value ?? '').trim();
  if (!v || !secret) return null;
  const baseKey = await crypto.subtle.importKey('raw', enc.encode(secret) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const derived = await crypto.subtle.sign('HMAC', baseKey, enc.encode(SPPA_FP_LABEL) as BufferSource);
  const key = await crypto.subtle.importKey('raw', derived, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(v.slice(0, 512)) as BufferSource)).slice(0, 32);
}

// ── Validasi masukan klien ────────────────────────────────────────────────

export type ConsentCheck<K extends string> =
  | { ok: true; items: Record<K, true> }
  | { ok: false; missing: K[]; error: string };

function checkItems<K extends string>(
  raw: unknown,
  list: ReadonlyArray<{ key: K }>,
  error: string,
): ConsentCheck<K> {
  const src = obj(raw);
  const missing = list.filter(({ key }) => src[key] !== true).map(({ key }) => key);
  if (missing.length > 0) return { ok: false, missing, error };
  return { ok: true, items: Object.fromEntries(list.map(({ key }) => [key, true])) as Record<K, true> };
}

/** Hanya kunci dikenal, nilai harus persis `true` (bukan "true", 1, dst.). */
export function checkCustomerConsent(raw: unknown): ConsentCheck<CustomerConsentKey> {
  return checkItems(raw, CUSTOMER_CONSENT_ITEMS, 'Centang semua pernyataan persetujuan sebelum melanjutkan.');
}

export function checkAgentAttestation(raw: unknown): ConsentCheck<AgentAttestationKey> {
  return checkItems(raw, AGENT_ATTESTATION_ITEMS, 'Centang semua pernyataan atestasi sebelum membayar.');
}

const normName = (v: unknown) => String(v ?? '')
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Nama yang diketik nasabah harus sama dengan nama pemegang polis (abaikan huruf besar/tanda baca). */
export function typedNameMatches(typed: unknown, policyholderName: unknown): boolean {
  const a = normName(typed);
  return a.length >= 2 && a === normName(policyholderName);
}

// ── Catatan persetujuan ───────────────────────────────────────────────────

export interface SppaConsentRecord {
  version: typeof SPPA_CONSENT_VERSION;
  method: SppaConsentMethod;
  terms_version: string;
  content_hash: string;
  consented_at: string;
  items: Record<string, true>;
  /** Nasabah: nama yang diketik sebagai tanda persetujuan. */
  typed_name?: string;
  /** Agen: hanya kode agen (asuransi tidak boleh menerima data pribadi agen). */
  agent_code?: string | null;
  ip_hash: string | null;
  ua_hash: string | null;
  /** Persetujuan nasabah dari jaringan/perangkat yang sama dengan pengajuan agen. */
  agent_device_match?: { ip: boolean; ua: boolean } | null;
}

export function buildConsentRecord(input: {
  method: SppaConsentMethod;
  items: Record<string, true>;
  contentHash: string;
  nowIso: string;
  ipHash: string | null;
  uaHash: string | null;
  typedName?: string | null;
  agentCode?: string | null;
  submitFp?: { ip_hash?: unknown; ua_hash?: unknown } | null;
  termsVersion?: string;
}): SppaConsentRecord {
  const rec: SppaConsentRecord = {
    version: SPPA_CONSENT_VERSION,
    method: input.method,
    terms_version: input.termsVersion ?? PURCHASE_TERMS_VERSION,
    content_hash: input.contentHash,
    consented_at: input.nowIso,
    items: { ...input.items },
    ip_hash: input.ipHash,
    ua_hash: input.uaHash,
  };
  if (input.method === 'CUSTOMER_LINK') {
    rec.typed_name = String(input.typedName ?? '').replace(/\s+/g, ' ').trim().slice(0, 200);
    const fp = input.submitFp;
    rec.agent_device_match = fp
      ? {
        ip: Boolean(input.ipHash) && fp.ip_hash === input.ipHash,
        ua: Boolean(input.uaHash) && fp.ua_hash === input.uaHash,
      }
      : null;
  } else {
    rec.agent_code = input.agentCode ? String(input.agentCode).slice(0, 40) : null;
  }
  return rec;
}

/** Baca catatan tersimpan; null bila tidak ada atau bentuknya rusak. */
export function readConsentRecord(raw: unknown): SppaConsentRecord | null {
  const r = obj(raw);
  if (r.version !== SPPA_CONSENT_VERSION) return null;
  if (r.method !== 'CUSTOMER_LINK' && r.method !== 'AGENT_ATTESTED') return null;
  if (typeof r.content_hash !== 'string' || !CONTENT_HASH_RE.test(r.content_hash)) return null;
  if (typeof r.consented_at !== 'string' || Number.isNaN(Date.parse(r.consented_at))) return null;
  if (typeof r.terms_version !== 'string') return null;
  return r as unknown as SppaConsentRecord;
}

/** Order SPPA = order wizard agen yang membawa pernyataan SPPA. */
export function requiresSppaConsent(vehicleDetails: unknown): boolean {
  const vd = obj(vehicleDetails);
  return Boolean(vd.declarations && typeof vd.declarations === 'object');
}

export type ConsentGate =
  | { ok: true; record: SppaConsentRecord | null }
  | { ok: false; code: 'SPPA_CONSENT_REQUIRED' | 'SPPA_CONTENT_CHANGED'; error: string };

/**
 * Gerbang sebelum invoice dibuat. Order non-SPPA lolos tanpa syarat (alur lama
 * tetap jalan). Order SPPA butuh catatan persetujuan yang sidiknya sama
 * dengan isi order saat ini.
 */
export async function evaluateConsentGate(order: SppaOrderRow): Promise<ConsentGate> {
  if (!requiresSppaConsent(order.vehicle_details)) return { ok: true, record: null };
  const rec = readConsentRecord(obj(order.vehicle_details).sppa_consent);
  if (!rec) {
    return {
      ok: false,
      code: 'SPPA_CONSENT_REQUIRED',
      error: 'Nasabah belum menyetujui SPPA. Kirim tautan SPPA ke nasabah untuk dibaca dan disetujui sebelum membayar.',
    };
  }
  const current = await sppaContentHash(order, rec.terms_version);
  if (current !== rec.content_hash) {
    return {
      ok: false,
      code: 'SPPA_CONTENT_CHANGED',
      error: 'Isi SPPA berubah setelah disetujui. Nasabah perlu membaca dan menyetujui ulang.',
    };
  }
  return { ok: true, record: rec };
}

/**
 * Datanya diperbaiki setelah nasabah setuju, dan nasabah belum menyetujui isi
 * yang baru. Polis tidak boleh terbit sebelum itu.
 */
export function reconsentMissing(vd: unknown): boolean {
  const o = obj(vd);
  return requiresSppaConsent(vd) && Array.isArray(o.sppa_consent_history) && o.sppa_consent_history.length > 0 && !readConsentRecord(o.sppa_consent);
}
export const RECONSENT_ERROR = {
  error: 'Data order ini diperbaiki setelah nasabah setuju. E-polis bisa terbit setelah nasabah menyetujui SPPA yang baru.',
  code: 'SPPA_RECONSENT_REQUIRED',
} as const;

/** Buang field khusus server dari vehicle_details kiriman klien. */
export function stripSppaServerFields<T extends Record<string, unknown>>(vd: T): T {
  const out = { ...vd } as Record<string, unknown>;
  for (const k of [...SPPA_SERVER_ONLY_FIELDS, ...REVISION_SERVER_FIELDS]) delete out[k];
  return out as T;
}

// ── Penyamaran untuk halaman publik ───────────────────────────────────────

export function maskNik(v: unknown): string {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length < 8) return d ? '*'.repeat(d.length) : '-';
  return `${d.slice(0, 4)}${'*'.repeat(d.length - 8)}${d.slice(-4)}`;
}

export function maskPhone(v: unknown): string {
  const d = String(v ?? '').replace(/\D/g, '');
  if (d.length < 7) return d ? '*'.repeat(d.length) : '-';
  return `${d.slice(0, 4)}${'*'.repeat(d.length - 7)}${d.slice(-3)}`;
}

export function maskEmail(v: unknown): string {
  const t = String(v ?? '').trim();
  const at = t.indexOf('@');
  if (at < 1) return t ? '***' : '-';
  const user = t.slice(0, at);
  return `${user.slice(0, Math.min(2, user.length))}${'*'.repeat(Math.max(1, user.length - 2))}${t.slice(at)}`;
}
