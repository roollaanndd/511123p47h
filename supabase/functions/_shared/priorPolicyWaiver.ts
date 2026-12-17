// v2.49.0, v2.51.0 (asal polis bebas) — "Masih punya copy polis sebelumnya?"
//
// Untuk produk mobil tertentu, salinan polis periode sebelumnya boleh
// menggantikan survei foto 5 sisi: foto kendaraan menjadi opsional dan order
// diperiksa admin (review manual) bersama salinan polis tersebut sebelum
// pembayaran dibuka.
//
// Pengaturannya per produk di Admin → Asuransi → Produk, disimpan di
// `sp_insurer_products.uw_rules.prior_policy_waiver`:
//   { enabled: boolean, any_insurer?: boolean, accepted_insurers: string[] }
// `any_insurer` = polis sebelumnya boleh dari asuransi mana pun. Bila false,
// hanya asuransi di `accepted_insurers` (nama yang dilihat agen).
// Bila produk belum diatur, berlaku bawaan (keputusan Roland, 17 Des 2026):
// opsi ini hanya ada saat membeli produk OONA, dan copy polisnya boleh dari
// asuransi mana pun. Produk lain tidak menerimanya sampai admin mengaktifkan.
// Wizard Agent App dan create_policy_order memakai fungsi yang sama, jadi
// gateway menolak order yang tidak sesuai pengaturan.

export interface UwPriorPolicyWaiver {
  /** Copy polis sebelumnya boleh menggantikan foto survei untuk produk ini. */
  enabled: boolean;
  /** Polis sebelumnya boleh dari asuransi mana pun (daftar diabaikan). */
  any_insurer?: boolean;
  /** Asuransi asal polis sebelumnya yang diterima, mis. "OONA Insurance". */
  accepted_insurers: string[];
}

export interface PriorPolicyProduct {
  insurer_code?: string | null;
  insurer_name?: string | null;
  uw_rules?: { prior_policy_waiver?: UwPriorPolicyWaiver | null } | null;
}

export interface PriorPolicyWaiverConfig {
  enabled: boolean;
  /** Asal polis bebas; nama asuransi asal hanya catatan (opsional). */
  anyInsurer: boolean;
  acceptedInsurers: string[];
  /** ADMIN = diatur di produk; DEFAULT = bawaan (OONA saja). */
  source: 'ADMIN' | 'DEFAULT';
}

const DEFAULT_INSURER_CODES = new Set(['OONA']);
const DEFAULT_NAME_PATTERN = /\boona\b/i;
export const DEFAULT_PRIOR_POLICY_INSURER = 'OONA Insurance';

const norm = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** True bila produk dari asuransi ini menerima copy polis secara bawaan (OONA). */
export function isDefaultPriorPolicyInsurer(insurer?: { insurer_code?: string | null; insurer_name?: string | null } | null): boolean {
  if (!insurer) return false;
  const code = String(insurer.insurer_code ?? '').trim().toUpperCase();
  if (code && DEFAULT_INSURER_CODES.has(code)) return true;
  return DEFAULT_NAME_PATTERN.test(String(insurer.insurer_name ?? ''));
}

/**
 * Bersihkan daftar asuransi: trim, buang kosong dan duplikat (tanpa beda huruf
 * besar). Sama persis dengan sanitizeUwRules di _shared/underwriting.ts (diuji).
 */
export function cleanInsurerList(raw: unknown, maxItems = 30, maxLen = 120): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw
    .map(x => String(x ?? '').replace(/\p{Cc}/gu, ' ').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems)
    .map(x => x.replace(/\s+/g, ' '))
    .filter(x => { const k = x.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}

/** Normalisasi nilai mentah dari form admin / gateway. null = belum diatur. */
export function sanitizePriorPolicyWaiver(raw: unknown): UwPriorPolicyWaiver | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  return {
    enabled: r.enabled === true,
    any_insurer: r.any_insurer === true,
    accepted_insurers: cleanInsurerList(r.accepted_insurers),
  };
}

/** Nama asuransi asal yang diketik agen, dibersihkan; '' bila kosong. */
export function cleanPriorInsurerName(raw: unknown, maxLen = 120): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\p{Cc}/gu, ' ').trim().slice(0, maxLen).replace(/\s+/g, ' ').trim();
}

/** Pengaturan yang berlaku untuk satu produk. */
export function resolvePriorPolicyWaiver(product?: PriorPolicyProduct | null): PriorPolicyWaiverConfig {
  const off: PriorPolicyWaiverConfig = { enabled: false, anyInsurer: false, acceptedInsurers: [], source: 'DEFAULT' };
  if (!product) return off;
  const set = sanitizePriorPolicyWaiver(product.uw_rules?.prior_policy_waiver);
  if (set) {
    const any = set.any_insurer === true;
    return {
      enabled: set.enabled && (any || set.accepted_insurers.length > 0),
      anyInsurer: any,
      acceptedInsurers: any ? [] : set.accepted_insurers,
      source: 'ADMIN',
    };
  }
  if (isDefaultPriorPolicyInsurer(product)) {
    return { enabled: true, anyInsurer: true, acceptedInsurers: [], source: 'DEFAULT' };
  }
  return off;
}

/**
 * Nama asal polis yang diterima: untuk daftar, nama persis seperti di daftar;
 * untuk "asuransi mana pun", nama yang diketik agen (boleh ''). null = ditolak.
 */
export function matchAcceptedPriorInsurer(config: PriorPolicyWaiverConfig, name: unknown): string | null {
  if (!config.enabled) return null;
  if (config.anyInsurer) return cleanPriorInsurerName(name);
  const k = norm(name);
  if (!k) return null;
  return config.acceptedInsurers.find(a => norm(a) === k) ?? null;
}

/**
 * Asuransi asal polis sebelumnya yang dipakai. Asal bebas: nama ketikan agen
 * (boleh kosong, ''). Daftar satu asuransi: otomatis. Daftar lebih dari satu:
 * harus pilihan agen yang ada di daftar. null = belum memenuhi syarat.
 */
export function effectivePriorInsurer(config: PriorPolicyWaiverConfig, chosen: unknown): string | null {
  if (!config.enabled) return null;
  if (!config.anyInsurer && config.acceptedInsurers.length === 1) return config.acceptedInsurers[0];
  return matchAcceptedPriorInsurer(config, chosen);
}

/**
 * Langkah foto boleh dilewati lewat copy polis hanya bila produk menerima,
 * asal polis sebelumnya ada di daftar, salinannya sudah dilampirkan, dan tidak
 * ada foto yang diunggah. Bila ada foto, foto itu tetap dinilai seperti biasa.
 */
export function priorPolicySkipsPhotos(input: {
  config: PriorPolicyWaiverConfig;
  priorInsurer: unknown;
  hasPriorPolicy: boolean;
  photoCount: number;
}): boolean {
  return effectivePriorInsurer(input.config, input.priorInsurer) !== null
    && input.hasPriorPolicy
    && input.photoCount === 0;
}
