// productAvailability.ts — Admin-controlled "Segera hadir" (coming soon) flag
// for every non-vehicle product, plus the readiness criteria an admin ticks
// before a product may be sold.
//
// Backed by `sp_website_config` (`section_key = 'product_availability'`), the
// same table the platform broadcast uses: public read for every portal, write
// only for admins (`website_config_admin_write` = is_admin()). No migration.
// Because the row is publicly readable, it holds only statuses, a short public
// note and yes/no criteria: never a partner name, a rate or a contract detail.
//
// Car and motorcycle are not listed: their buy flow is underwritten per insurer
// and has its own on/off switches in the insurer catalog.

import { fetchWebsiteSection, upsertWebsiteSection } from './website';

export const PRODUCT_AVAILABILITY_SECTION_KEY = 'product_availability';
export const SP_PRODUCT_AVAILABILITY_UPDATED = 'sp:product-availability-updated';

/** Products that already have a buy flow in the apps. */
export type FlowProductCode = 'TRAVEL' | 'PA' | 'MPAR' | 'LIFE';
/** Products announced as "Segera hadir" with no buy flow yet (v2.40.0). */
export type PlannedProductCode = 'HOME' | 'SHOP' | 'PROPERTY' | 'CARGO' | 'PET' | 'HEALTH' | 'CYBER';
export type GatedProductCode = FlowProductCode | PlannedProductCode;
export type ProductAvailabilityStatus = 'live' | 'coming_soon';

export interface GatedProductMeta {
  code: GatedProductCode;
  label: string;
  desc: string;
  /** True when the apps have a buy flow for it. Without one it can never be sold. */
  hasFlow: boolean;
}

export const GATED_PRODUCTS: ReadonlyArray<GatedProductMeta> = [
  { code: 'TRAVEL',   label: 'Asuransi Perjalanan',  desc: 'Domestik & internasional',              hasFlow: true },
  { code: 'PA',       label: 'Kecelakaan Diri',      desc: 'Umum & pelajar',                        hasFlow: true },
  { code: 'MPAR',     label: 'Gadget / MPAR',        desc: 'Elektronik & gadget',                   hasFlow: true },
  { code: 'LIFE',     label: 'Asuransi Jiwa',        desc: 'Jiwa, seumur hidup & unit link',        hasFlow: true },
  { code: 'HOME',     label: 'Asuransi Rumah',       desc: 'Rumah tinggal & isinya',                hasFlow: false },
  { code: 'SHOP',     label: 'Toko & Usaha',         desc: 'Toko, kios & usaha kecil',              hasFlow: false },
  { code: 'PROPERTY', label: 'Properti Komersial',   desc: 'Kantor, gudang & gedung usaha',         hasFlow: false },
  { code: 'CARGO',    label: 'Asuransi Kargo',       desc: 'Pengiriman barang darat, laut & udara', hasFlow: false },
  { code: 'PET',      label: 'Hewan Peliharaan',     desc: 'Biaya dokter hewan anjing & kucing',    hasFlow: false },
  { code: 'HEALTH',   label: 'Asuransi Kesehatan',   desc: 'Rawat inap & rawat jalan',              hasFlow: false },
  { code: 'CYBER',    label: 'Proteksi Siber',       desc: 'Penipuan online & pembobolan akun',     hasFlow: false },
];

export const FLOW_PRODUCTS = GATED_PRODUCTS.filter(p => p.hasFlow);
export const PLANNED_PRODUCTS = GATED_PRODUCTS.filter(p => !p.hasFlow);

/** What must be true before a product may be sold. Admin ticks each one. */
export type ReadinessCriterionId = 'partner' | 'regulator' | 'pricing' | 'documents' | 'claims' | 'flow_tested';

export const READINESS_CRITERIA: ReadonlyArray<{ id: ReadinessCriterionId; label: string; hint: string }> = [
  { id: 'partner',     label: 'Kerja sama dengan perusahaan asuransi ditandatangani', hint: 'Perjanjian kerja sama atau binder sudah berlaku.' },
  { id: 'regulator',   label: 'Produk dilaporkan atau disetujui OJK',                  hint: 'Dikonfirmasi perusahaan asuransi pemilik produk.' },
  { id: 'pricing',     label: 'Tarif premi, komisi dan aturan underwriting disetujui', hint: 'Tertulis dari perusahaan asuransi, bukan perkiraan internal.' },
  { id: 'documents',   label: 'Polis standar, RIPLAY dan syarat & ketentuan siap',     hint: 'Dokumen yang akan dibaca dan disetujui nasabah.' },
  { id: 'claims',      label: 'Alur dan kontak klaim disepakati',                      hint: 'Siapa menerima klaim, dokumen apa yang diminta, berapa lama.' },
  { id: 'flow_tested', label: 'Alur beli diuji sampai pembayaran',                     hint: 'Di Apps Mitra dan aplikasi nasabah, dengan polis uji.' },
] as const;

export type ReadinessCriteria = Record<ReadinessCriterionId, boolean>;

const GATED_MAP = new Map<string, GatedProductMeta>(GATED_PRODUCTS.map(p => [p.code, p]));
export const MAX_COMING_SOON_NOTE = 140;

export interface ProductAvailabilityEntry {
  status: ProductAvailabilityStatus;
  /** Optional short line shown to the user, e.g. "Mitra asuransi sedang disiapkan". */
  note: string;
  criteria: ReadinessCriteria;
}

export interface ProductAvailabilityConfig {
  products: Record<GatedProductCode, ProductAvailabilityEntry>;
  updatedAt?: string;
}

/** Shown on a product that has no admin setting yet. */
export const DEFAULT_COMING_SOON_NOTE = 'Mitra asuransi sedang disiapkan';

export function emptyCriteria(): ReadinessCriteria {
  return { partner: false, regulator: false, pricing: false, documents: false, claims: false, flow_tested: false };
}

/** How many criteria are met, out of how many. */
export function criteriaProgress(criteria: ReadinessCriteria | null | undefined): { done: number; total: number } {
  const total = READINESS_CRITERIA.length;
  if (!criteria) return { done: 0, total };
  return { done: READINESS_CRITERIA.filter(c => criteria[c.id] === true).length, total };
}

/**
 * Why a product may not be sold yet, or null when it may. A product with no
 * buy flow is never sellable; one with a flow needs every criterion ticked.
 */
export function sellBlocker(code: GatedProductCode, criteria: ReadinessCriteria | null | undefined): string | null {
  const meta = GATED_MAP.get(code);
  if (!meta) return 'Produk tidak dikenal';
  if (!meta.hasFlow) return 'Alur beli produk ini belum dibuat';
  const { done, total } = criteriaProgress(criteria);
  if (done < total) return `Baru ${done} dari ${total} kriteria terpenuhi`;
  return null;
}

/**
 * Default when the admin has not saved a setting (v2.38.1): every product is
 * "Segera hadir" with no criteria met. A product opens only once an admin
 * ticks all criteria and sets it to "Dijual" in Ops Console.
 */
export function defaultProductAvailability(): ProductAvailabilityConfig {
  const products = {} as Record<GatedProductCode, ProductAvailabilityEntry>;
  for (const { code } of GATED_PRODUCTS) {
    products[code] = { status: 'coming_soon', note: DEFAULT_COMING_SOON_NOTE, criteria: emptyCriteria() };
  }
  return { products };
}

export function isGatedProduct(code: string | null | undefined): code is GatedProductCode {
  return !!code && GATED_MAP.has(code);
}

function parseCriteria(raw: unknown): ReadinessCriteria {
  const out = emptyCriteria();
  if (!raw || typeof raw !== 'object') return out;
  for (const { id } of READINESS_CRITERIA) out[id] = (raw as Record<string, unknown>)[id] === true;
  return out;
}

/**
 * Normalizes a stored `sp_website_config` row. A product with no stored entry
 * keeps the default (Segera hadir). A stored "live" counts only when the
 * product has a buy flow and every criterion is ticked; otherwise it reads as
 * "Segera hadir", so nothing unready is sold by a hand-edited row.
 */
export function parseProductAvailabilityRow(row: any | null | undefined): ProductAvailabilityConfig {
  const out = defaultProductAvailability();
  const extra = row && row.extra_json && typeof row.extra_json === 'object' ? row.extra_json : {};
  const stored = extra.products && typeof extra.products === 'object' ? extra.products : {};
  for (const { code } of GATED_PRODUCTS) {
    const raw = stored[code];
    if (!raw || typeof raw !== 'object') continue;
    const criteria = parseCriteria(raw.criteria);
    const wantsLive = raw.status === 'live';
    out.products[code] = {
      status: wantsLive && sellBlocker(code, criteria) === null ? 'live' : 'coming_soon',
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, MAX_COMING_SOON_NOTE) : '',
      criteria,
    };
  }
  if (row && typeof row.updated_at === 'string') out.updatedAt = row.updated_at;
  return out;
}

export function isProductComingSoon(
  config: ProductAvailabilityConfig | null | undefined,
  code: string | null | undefined,
): boolean {
  if (!isGatedProduct(code)) return false;
  if (!config) return !GATED_MAP.get(code)!.hasFlow;
  return config.products[code]?.status !== 'live';
}

export function comingSoonNote(config: ProductAvailabilityConfig | null | undefined, code: string | null | undefined): string {
  if (!config || !isGatedProduct(code)) return '';
  return config.products[code]?.note ?? '';
}

let cached: { value: ProductAvailabilityConfig; fetchedAt: number } | null = null;
let inflight: Promise<ProductAvailabilityConfig> | null = null;
const CACHE_TTL_MS = 45_000;

export function clearProductAvailabilityCache(): void {
  cached = null;
  inflight = null;
}

/** Last value read this session, if any. Lets a screen render without a flash. */
export function peekProductAvailability(): ProductAvailabilityConfig | null {
  return cached?.value ?? null;
}

export async function fetchProductAvailability(force = false): Promise<ProductAvailabilityConfig> {
  if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) return cached.value;
  if (!force && inflight) return inflight;
  inflight = (async () => {
    try {
      const row = await fetchWebsiteSection(PRODUCT_AVAILABILITY_SECTION_KEY);
      const parsed = parseProductAvailabilityRow(row);
      cached = { value: parsed, fetchedAt: Date.now() };
      return parsed;
    } catch {
      // Read error: keep the last value, else the default (Segera hadir), so a
      // product that is not backed by an insurer is never sold by accident.
      return cached?.value ?? defaultProductAvailability();
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

export async function saveProductAvailability(
  config: ProductAvailabilityConfig,
): Promise<{ ok: true; data: ProductAvailabilityConfig } | { ok: false; error: string }> {
  const products: Record<string, ProductAvailabilityEntry> = {};
  for (const { code } of GATED_PRODUCTS) {
    const entry = config.products[code];
    const criteria = parseCriteria(entry?.criteria);
    const live = entry?.status === 'live' && sellBlocker(code, criteria) === null;
    products[code] = {
      status: live ? 'live' : 'coming_soon',
      note: (entry?.note ?? '').trim().slice(0, MAX_COMING_SOON_NOTE),
      criteria,
    };
  }
  const row = await upsertWebsiteSection({
    section_key: PRODUCT_AVAILABILITY_SECTION_KEY,
    is_visible: true,
    bg_type: 'none',
    extra_json: { products },
  });
  if (!row) return { ok: false, error: 'Gagal menyimpan status produk. Periksa hak akses admin.' };
  const saved = parseProductAvailabilityRow(row);
  cached = { value: saved, fetchedAt: Date.now() };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SP_PRODUCT_AVAILABILITY_UPDATED, { detail: saved }));
  }
  return { ok: true, data: saved };
}
