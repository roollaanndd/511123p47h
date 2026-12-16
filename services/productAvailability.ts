// productAvailability.ts — Admin-controlled "Segera hadir" (coming soon) flag
// for the non-vehicle products (Travel, Kecelakaan Diri, Gadget/MPAR, Jiwa).
//
// Backed by `sp_website_config` (`section_key = 'product_availability'`), the
// same table the platform broadcast uses: public read for every portal, write
// only for admins (`website_config_admin_write` = is_admin()). No migration.
//
// Car and motorcycle are not listed: their buy flow is underwritten per insurer
// and has its own on/off switches in the insurer catalog.

import { fetchWebsiteSection, upsertWebsiteSection } from './website';

export const PRODUCT_AVAILABILITY_SECTION_KEY = 'product_availability';
export const SP_PRODUCT_AVAILABILITY_UPDATED = 'sp:product-availability-updated';

export type GatedProductCode = 'TRAVEL' | 'PA' | 'MPAR' | 'LIFE';
export type ProductAvailabilityStatus = 'live' | 'coming_soon';

export const GATED_PRODUCTS: ReadonlyArray<{ code: GatedProductCode; label: string; desc: string }> = [
  { code: 'TRAVEL', label: 'Asuransi Perjalanan', desc: 'Domestik & internasional' },
  { code: 'PA',     label: 'Kecelakaan Diri',     desc: 'Umum & pelajar' },
  { code: 'MPAR',   label: 'Gadget / MPAR',       desc: 'Elektronik & gadget' },
  { code: 'LIFE',   label: 'Asuransi Jiwa',       desc: 'Jiwa, seumur hidup & unit link' },
] as const;

const GATED_SET = new Set<string>(GATED_PRODUCTS.map(p => p.code));
export const MAX_COMING_SOON_NOTE = 140;

export interface ProductAvailabilityEntry {
  status: ProductAvailabilityStatus;
  /** Optional short line shown to the user, e.g. "Mitra asuransi sedang disiapkan". */
  note: string;
}

export interface ProductAvailabilityConfig {
  products: Record<GatedProductCode, ProductAvailabilityEntry>;
  updatedAt?: string;
}

/** Shown on a product that has no admin setting yet. */
export const DEFAULT_COMING_SOON_NOTE = 'Mitra asuransi sedang disiapkan';

/**
 * Default when the admin has not saved a setting (v2.36.1): all four products
 * are "Segera hadir". Their quotes, insurer names and order flow are not yet
 * backed by a signed insurer, so they stay closed until an admin opens one in
 * Ops Console. A product the admin sets to "Dijual" is stored explicitly.
 */
export function defaultProductAvailability(): ProductAvailabilityConfig {
  return {
    products: {
      TRAVEL: { status: 'coming_soon', note: DEFAULT_COMING_SOON_NOTE },
      PA:     { status: 'coming_soon', note: DEFAULT_COMING_SOON_NOTE },
      MPAR:   { status: 'coming_soon', note: DEFAULT_COMING_SOON_NOTE },
      LIFE:   { status: 'coming_soon', note: DEFAULT_COMING_SOON_NOTE },
    },
  };
}

export function isGatedProduct(code: string | null | undefined): code is GatedProductCode {
  return !!code && GATED_SET.has(code);
}

/** Normalizes a stored `sp_website_config` row. A product with no stored entry keeps the default (Segera hadir); a stored entry with an unknown status reads as live. */
export function parseProductAvailabilityRow(row: any | null | undefined): ProductAvailabilityConfig {
  const out = defaultProductAvailability();
  const extra = row && row.extra_json && typeof row.extra_json === 'object' ? row.extra_json : {};
  const stored = extra.products && typeof extra.products === 'object' ? extra.products : {};
  for (const { code } of GATED_PRODUCTS) {
    const raw = stored[code];
    if (!raw || typeof raw !== 'object') continue;
    out.products[code] = {
      status: raw.status === 'coming_soon' ? 'coming_soon' : 'live',
      note: typeof raw.note === 'string' ? raw.note.trim().slice(0, MAX_COMING_SOON_NOTE) : '',
    };
  }
  if (row && typeof row.updated_at === 'string') out.updatedAt = row.updated_at;
  return out;
}

export function isProductComingSoon(
  config: ProductAvailabilityConfig | null | undefined,
  code: string | null | undefined,
): boolean {
  if (!config || !isGatedProduct(code)) return false;
  return config.products[code]?.status === 'coming_soon';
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
    const entry = config.products[code] ?? { status: 'live', note: '' };
    products[code] = {
      status: entry.status === 'coming_soon' ? 'coming_soon' : 'live',
      note: (entry.note ?? '').trim().slice(0, MAX_COMING_SOON_NOTE),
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
