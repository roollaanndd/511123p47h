// v2.49.0 — "Masih punya copy polis sebelumnya?"
//
// Untuk produk mobil tertentu, salinan polis periode sebelumnya boleh
// menggantikan survei foto 5 sisi: foto kendaraan menjadi opsional dan order
// diperiksa admin (review manual) bersama salinan polis tersebut sebelum
// pembayaran dibuka.
//
// Pengaturannya per produk di Admin → Asuransi → Produk, disimpan di
// `sp_insurer_products.uw_rules.prior_policy_waiver`:
//   { enabled: boolean, accepted_insurers: string[] }
// `accepted_insurers` adalah asuransi asal polis sebelumnya yang diterima
// (nama yang dilihat agen). Bila produk belum diatur, berlaku bawaan: hanya
// produk OONA yang menerima, dan hanya polis sebelumnya dari OONA (keputusan
// Roland, 17 Des 2026). Wizard Agent App dan create_policy_order memakai
// fungsi yang sama, jadi gateway menolak order yang tidak sesuai pengaturan.

export interface UwPriorPolicyWaiver {
  /** Copy polis sebelumnya boleh menggantikan foto survei untuk produk ini. */
  enabled: boolean;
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
  acceptedInsurers: string[];
  /** ADMIN = diatur di produk; DEFAULT = bawaan (OONA saja). */
  source: 'ADMIN' | 'DEFAULT';
}

const DEFAULT_INSURER_CODES = new Set(['OONA']);
const DEFAULT_NAME_PATTERN = /\boona\b/i;
export const DEFAULT_PRIOR_POLICY_INSURER = 'OONA Insurance';

const norm = (v: unknown) => String(v ?? '').trim().replace(/\s+/g, ' ').toLowerCase();

/** True bila asuransi ini termasuk bawaan (OONA). */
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
  return { enabled: r.enabled === true, accepted_insurers: cleanInsurerList(r.accepted_insurers) };
}

/** Pengaturan yang berlaku untuk satu produk. */
export function resolvePriorPolicyWaiver(product?: PriorPolicyProduct | null): PriorPolicyWaiverConfig {
  if (!product) return { enabled: false, acceptedInsurers: [], source: 'DEFAULT' };
  const set = sanitizePriorPolicyWaiver(product.uw_rules?.prior_policy_waiver);
  if (set) {
    return { enabled: set.enabled && set.accepted_insurers.length > 0, acceptedInsurers: set.accepted_insurers, source: 'ADMIN' };
  }
  if (isDefaultPriorPolicyInsurer(product)) {
    const name = String(product.insurer_name ?? '').trim();
    return {
      enabled: true,
      acceptedInsurers: [DEFAULT_NAME_PATTERN.test(name) ? name : DEFAULT_PRIOR_POLICY_INSURER],
      source: 'DEFAULT',
    };
  }
  return { enabled: false, acceptedInsurers: [], source: 'DEFAULT' };
}

/** Nama asuransi persis seperti di daftar yang diterima, atau null bila tidak diterima. */
export function matchAcceptedPriorInsurer(config: PriorPolicyWaiverConfig, name: unknown): string | null {
  const k = norm(name);
  if (!config.enabled || !k) return null;
  return config.acceptedInsurers.find(a => norm(a) === k) ?? null;
}

/**
 * Asuransi asal polis sebelumnya yang dipakai: otomatis bila hanya satu yang
 * diterima, selain itu harus pilihan agen yang ada di daftar.
 */
export function effectivePriorInsurer(config: PriorPolicyWaiverConfig, chosen: unknown): string | null {
  if (!config.enabled) return null;
  if (config.acceptedInsurers.length === 1) return config.acceptedInsurers[0];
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
