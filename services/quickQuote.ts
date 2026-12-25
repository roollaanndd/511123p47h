// Hitung cepat (Apps Mitra) — logika murni tanpa UI dan tanpa jaringan.
//
// Alur: pindai STNK → kendaraan dicocokkan ke database harga → pilih jaminan →
// kartu asuransi dengan premi, komisi dan koin → rincian per baris → simpan →
// lanjutkan ke wizard pembelian dengan semua data terisi.
//
// Angka WAJIB sama dengan wizard pembelian (VehicleUnderwritingWizard) dan
// server (create_policy_order). Karena itu berkas ini tidak punya rumus
// sendiri; ia hanya merangkai fungsi yang sama dengan wizard, dalam urutan
// yang sama:
//   calcPremium (tarif OJK aktif) → applyUwLoading (loading usia dari aturan
//   underwriting produk) → applyInsurerFees (biaya polis & materai produk) →
//   premiumBase (dasar komisi/koin/diskon: premi saja) → biaya aplikasi.
// services/__tests__/quickQuote.test.ts memeriksa kesetaraan itu.

import {
  calcPremium,
  getZone,
  getVehicleCategory,
  type AddOns,
  type CoverageType,
} from './ojkRates';
import { assessInsurerProduct, applyUwLoading, type LoadedBreakdown } from './purchaseEligibility';
import { applyInsurerFees } from './insurerFees';
import { buildPremiumLines, type PremiumLine } from './premiumLines';
import { premiumBase } from '../supabase/functions/_shared/agentEarnings';
import type { UwEvaluation, UwInput } from '../supabase/functions/_shared/underwriting';
import {
  MOTORCYCLE_DATABASE, VEHICLE_BRANDS, VEHICLE_DATABASE,
  getMarketValueForMotoYear, getMarketValueForYear, getModelsForBrand,
} from './vehicleDatabase';
import { motoBrandFrom } from './stnkFields';
import { lookupPlate } from './plateCodes';
import { AGENT_APPLICATION_FEE } from './agentFees';
import type { SpInsurerProduct, SpQuote } from './dbTypes';

// ─── Kendaraan ───────────────────────────────────────────────────────────────

export interface QuickQuoteVehicle {
  brand: string;
  model: string;
  year: number;
  /** Nomor polisi seperti di STNK, mis. "B 1234 KJT". */
  plate: string;
  /** Provinsi registrasi (menentukan zona tarif OJK). */
  province: string;
  /** Harga pertanggungan (rupiah). */
  sumInsured: number;
  color?: string;
  chassis?: string;
  engine?: string;
  /** Nama pemilik di STNK, hanya sebagai saran nama nasabah. */
  ownerName?: string;
}

export const EMPTY_ADDONS: AddOns = {
  flood: false,
  earthquake: false,
  riot: false,
  terrorism: false,
  tplLimit: 0,
  paDriver: false,
  paPassengerSeats: 0,
  authorizedWorkshop: false,
};

/**
 * Perluasan hanya ditawarkan untuk All Risk, sama dengan wizard pembelian.
 * Untuk TLO semuanya dimatikan supaya tidak ada perluasan yang ikut ditagih
 * tanpa terlihat di layar.
 */
export function addonsForCoverage(coverage: CoverageType, addons: AddOns): AddOns {
  if (coverage !== 'COMPREHENSIVE') return { ...EMPTY_ADDONS };
  return {
    ...EMPTY_ADDONS,
    ...addons,
    paPassengerSeats: Math.max(0, Math.min(7, Math.round(Number(addons.paPassengerSeats) || 0))),
    tplLimit: Math.max(0, Number(addons.tplLimit) || 0),
  };
}

// ─── Pencocokan STNK ke database harga ───────────────────────────────────────

/** Kata yang tidak membedakan model satu dengan yang lain. */
const STOP_WORDS = new Set(['ALL', 'NEW', 'THE', 'NEXT', 'GEN', 'BARU', 'MINIBUS', 'JEEP', 'SEDAN', 'MB', 'PU', 'TOYOTA']);

/** "M/T" → "MT", "1,5" → "1.5", huruf besar, pisah per kata. */
export function modelTokens(text: string): string[] {
  const cleaned = text
    .toUpperCase()
    .replace(/(\d),(\d)/g, '$1.$2')
    .replace(/\b([AM])\s*\/\s*T\b/g, '$1T')
    .replace(/[^A-Z0-9.]+/g, ' ')
    .trim();
  if (!cleaned) return [];
  return cleaned
    .split(/\s+/)
    .map(t => t.replace(/^\.+|\.+$/g, ''))
    .filter(t => t && !STOP_WORDS.has(t));
}

/** Isi silinder STNK (cc) → token mesin, mis. 1496 → "1.5". */
export function engineToken(cc: number | null | undefined): string | null {
  const n = Number(cc);
  if (!Number.isFinite(n) || n < 600 || n > 8000) return null;
  return (Math.round(n / 100) / 10).toFixed(1);
}

export interface VehicleMatchCandidate {
  model: string;
  /** 0..1 — seberapa yakin model ini yang dimaksud STNK. */
  score: number;
  /** Nilai pasar database untuk tahun STNK, null bila tidak ada. */
  marketValue: number | null;
}

export interface VehicleMatchResult {
  brand: string | null;
  best: VehicleMatchCandidate | null;
  /** Maksimal 3 kandidat, terbaik dulu. */
  candidates: VehicleMatchCandidate[];
}

export interface VehicleMatchInput {
  brand?: string | null;
  model?: string | null;
  variant?: string | null;
  cylinderCc?: number | null;
  year?: number | null;
}

export function matchBrand(raw: string | null | undefined): string | null {
  const b = (raw ?? '').trim().toUpperCase();
  if (!b) return null;
  const exact = VEHICLE_BRANDS.find(x => x.toUpperCase() === b);
  if (exact) return exact;
  // "TOYOTA ASTRA" / "MERCEDES-BENZ" → nama merek terpanjang yang termuat.
  const contained = VEHICLE_BRANDS
    .filter(x => b.includes(x.toUpperCase()) || x.toUpperCase().includes(b))
    .sort((a, c) => c.length - a.length);
  return contained[0] ?? null;
}

/**
 * Cocokkan merek/tipe STNK ke model di database harga. Skor = 70% bagian kata
 * STNK yang ditemukan di nama model + 30% bagian kata model yang disebut STNK,
 * ditambah kode tipe STNK (codeStnk) bila sama. Model yang tidak dijual pada
 * tahun STNK sedikit diturunkan. Hasilnya deterministik: input yang sama
 * selalu memberi urutan yang sama (seri diurutkan menurut nama).
 */
export function matchVehicleFromStnk(input: VehicleMatchInput): VehicleMatchResult {
  const brand = matchBrand(input.brand);
  if (!brand) return { brand: null, best: null, candidates: [] };
  return rankModels(brand, VEHICLE_DATABASE[brand]?.models ?? [], input, (model, year) => getMarketValueForYear(brand, model, year));
}

/** Aturan yang sama untuk motor, dengan daftar harga motor (v2.79.0). */
export function matchMotoFromStnk(input: VehicleMatchInput): VehicleMatchResult {
  const brand = motoBrandFrom(input.brand);
  if (!brand) return { brand: null, best: null, candidates: [] };
  // Isi silinder motor tertulis di nama tipenya ("NMAX 155"), bukan "0.2".
  return rankModels(brand, MOTORCYCLE_DATABASE[brand]?.models ?? [], { ...input, cylinderCc: null }, (model, year) => getMarketValueForMotoYear(brand, model, year));
}

type RankedModel = { model: string; codeStnk?: string; refYear?: number; yearPrices?: Partial<Record<string, number>> };

function rankModels(
  brand: string, models: RankedModel[], input: VehicleMatchInput, priceOf: (model: string, year: number) => number | null,
): VehicleMatchResult {
  const year = Number(input.year) || null;
  const rawType = [input.model, input.variant].filter(Boolean).join(' ');
  const query = new Set(modelTokens(rawType));
  const eng = engineToken(input.cylinderCc);
  if (eng) query.add(eng);
  const typeUpper = rawType.toUpperCase().replace(/\s+/g, ' ').trim();

  const scored = models.map(m => {
    const mt = new Set(modelTokens(m.model));
    let hit = 0;
    for (const t of query) if (mt.has(t)) hit += 1;
    const recall = query.size ? hit / query.size : 0;
    let modelHit = 0;
    for (const t of mt) if (query.has(t)) modelHit += 1;
    const precision = mt.size ? modelHit / mt.size : 0;
    let score = 0.7 * recall + 0.3 * precision;
    if (m.codeStnk && typeUpper && typeUpper.includes(m.codeStnk.toUpperCase())) score = Math.max(score, 0.98);
    if (year && score > 0) {
      const sold = m.yearPrices ? Object.prototype.hasOwnProperty.call(m.yearPrices, String(year)) : false;
      if (!sold && m.refYear && m.refYear < year) score -= 0.08;
    }
    return { model: m.model, score: Math.max(0, Math.min(1, Math.round(score * 100) / 100)) };
  });

  const candidates = scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score || a.model.localeCompare(b.model))
    .slice(0, 3)
    .map(s => ({ ...s, marketValue: year ? priceOf(s.model, year) : null }));

  return { brand, best: candidates[0] ?? null, candidates };
}

/** Skor di bawah ini dianggap belum cocok: agen diminta memilih model sendiri. */
export const MATCH_CONFIDENT = 0.6;

/** Selisih minimal dengan tipe kedua. STNK yang hanya menulis "AVANZA" cocok
 *  dengan belasan tipe yang harganya berbeda jauh, jadi tidak boleh ditebak. */
export const MATCH_GAP = 0.06;

/** Tipe yang boleh terisi sendiri: cukup mirip dan jelas lebih mirip dari yang lain. */
export function confidentMatch(m: VehicleMatchResult): VehicleMatchCandidate | null {
  const [first, second] = m.candidates;
  if (!first || first.score < MATCH_CONFIDENT) return null;
  if (second && Math.round((first.score - second.score) * 100) < Math.round(MATCH_GAP * 100)) return null;
  return first;
}

/** Provinsi registrasi dari nomor polisi; `fallback` (wilayah dari OCR) bila kode tidak dikenal. */
export function provinceFromPlate(plate: string | null | undefined, fallback?: string | null): string {
  const hit = plate ? lookupPlate(plate) : null;
  return hit?.province ?? (fallback ?? '');
}

/** Rentang nilai pasar ±5%, rumus yang sama dengan Penawaran dan wizard nasabah. */
export function marketRange(brand: string, model: string, year: number): { min: number; max: number; mid: number } | null {
  if (!brand || !model) return null;
  const mid = getMarketValueForYear(brand, model, year);
  if (!mid) return null;
  return { min: Math.round(mid * 0.95), max: Math.round(mid * 1.05), mid };
}

export { getModelsForBrand, VEHICLE_BRANDS };

// ─── Harga per asuransi (sama dengan wizard) ─────────────────────────────────

/**
 * Data underwriting yang belum ditanyakan di hitung cepat diasumsikan sama
 * dengan Penawaran: mobil penumpang, pemakaian pribadi, bukan mobil baru,
 * listrik atau sport. Asumsi ini ditulis di layar; wizard pembelian menilai
 * ulang dengan profil risiko lengkap.
 */
export function quickQuoteUwInput(vehicle: Pick<QuickQuoteVehicle, 'brand' | 'year' | 'sumInsured'>, addons: AddOns): UwInput {
  return {
    make: vehicle.brand,
    year: Number(vehicle.year) || new Date().getFullYear(),
    sumInsured: vehicle.sumInsured,
    vehicleClass: 'PASSENGER',
    useCategory: 'PRIVATE',
    isBrandNew: false,
    isEv: false,
    isSportCar: false,
    paPassengerSeats: addons.paPassengerSeats,
  };
}

export interface QuickQuotePrice {
  product: SpInsurerProduct;
  evaluation: UwEvaluation;
  /** Rincian setelah loading usia dan biaya polis/materai produk. */
  breakdown: LoadedBreakdown;
  /** Dasar komisi, koin dan diskon: premi pokok (termasuk loading) + perluasan. */
  premiumBase: number;
  baseCommRate: number;
  maxDiscount: number;
  discountRateApplied: number;
  discountAmount: number;
  effectiveCommRate: number;
  /** Komisi agen setelah diskon (estimasi; server yang menentukan). */
  commissionAmount: number;
  /** Koin tier agen (estimasi; server yang menentukan). */
  coins: number;
  applicationFee: number;
  deliveryFee: number;
  /** Total yang dibayar nasabah. */
  payable: number;
  lines: PremiumLine[];
}

export interface PriceArgs {
  product: SpInsurerProduct;
  vehicle: Pick<QuickQuoteVehicle, 'brand' | 'year' | 'sumInsured' | 'province'>;
  coverage: CoverageType;
  addons: AddOns;
  /** Diskon yang diminta agen (0..1); dibatasi seperti di wizard. */
  discountRate?: number;
  /** Tarif koin tier agen (0..1), dari useMyTierCoinRate. */
  tierCoinRate?: number;
  /** Hitung cepat mengasumsikan e-polis digital (0). */
  deliveryFee?: number;
}

/** Batas diskon produk: min(max_discount_rate, komisi produk, 25%). */
export function productDiscountCap(product: Pick<SpInsurerProduct, 'base_commission_rate' | 'max_discount_rate'>): number {
  const commCap = Math.min(0.25, Number(product.base_commission_rate ?? 0.10));
  return Math.max(0, Math.min(Number(product.max_discount_rate ?? 0), commCap));
}

export function priceQuickQuote(args: PriceArgs): QuickQuotePrice | null {
  const { product, vehicle, coverage } = args;
  if (!vehicle.province || !(vehicle.sumInsured > 0)) return null;
  const addons = addonsForCoverage(coverage, args.addons);
  const evaluation = assessInsurerProduct(product, quickQuoteUwInput(vehicle, addons));
  const zone = getZone(vehicle.province);
  const breakdown = applyInsurerFees(
    applyUwLoading(calcPremium('CAR', coverage, vehicle.sumInsured, zone, addons), evaluation.loadingPct),
    product,
  );
  // Sama dengan agentPricing() di wizard.
  const base = premiumBase(breakdown);
  const baseCommRate = Math.min(0.25, product.base_commission_rate ?? 0.10);
  const maxDiscount = Math.max(0, Math.min(product.max_discount_rate ?? 0, baseCommRate));
  const discountRateApplied = Math.max(0, Math.min(Number(args.discountRate) || 0, maxDiscount));
  const discountAmount = Math.round(base * discountRateApplied);
  const effectiveCommRate = Math.max(0, baseCommRate - discountRateApplied);
  const deliveryFee = Math.max(0, Math.round(Number(args.deliveryFee) || 0));
  const applicationFee = AGENT_APPLICATION_FEE;
  const payable = breakdown.total - discountAmount + applicationFee + deliveryFee;
  const tierCoinRate = Math.max(0, Number(args.tierCoinRate) || 0);

  const lines = buildPremiumLines({
    sumInsured: vehicle.sumInsured,
    coverage,
    baseRate: breakdown.rate,
    basePremium: breakdown.basePremium - breakdown.loadingAmount,
    loadingPct: breakdown.loadingPct,
    loadingAmount: breakdown.loadingAmount,
    addonsDetail: breakdown.addonsDetail,
    tplLimit: addons.tplLimit,
    paPassengerSeats: addons.paPassengerSeats,
    adminFee: breakdown.adminFee,
    stampDuty: breakdown.stampDuty,
    applicationFee,
    deliveryFee,
    discountAmount,
    discountRate: discountRateApplied,
  }).lines;

  return {
    product,
    evaluation,
    breakdown,
    premiumBase: base,
    baseCommRate,
    maxDiscount,
    discountRateApplied,
    discountAmount,
    effectiveCommRate,
    commissionAmount: Math.round(base * effectiveCommRate),
    coins: Math.floor(base * tierCoinRate / 1000),
    applicationFee,
    deliveryFee,
    payable,
    lines,
  };
}

export type QuickQuoteSort = 'recommended' | 'cheapest' | 'commission';

const DECISION_ORDER: Record<UwEvaluation['decision'], number> = { ACCEPT: 0, REFER: 1, DECLINE: 2 };

/**
 * Harga semua produk aktif. Yang ditolak underwriting selalu paling bawah.
 * "recommended" mengikuti urutan admin (seperti wizard), lainnya menurut
 * total bayar atau komisi. Seri diurutkan menurut urutan admin supaya stabil.
 */
export function priceAllProducts(
  products: SpInsurerProduct[],
  args: Omit<PriceArgs, 'product'>,
  sort: QuickQuoteSort = 'recommended',
): QuickQuotePrice[] {
  const rows = products
    .map((product, i) => ({ i, price: priceQuickQuote({ ...args, product }) }))
    .filter((r): r is { i: number; price: QuickQuotePrice } => r.price !== null);
  const key = (p: QuickQuotePrice) =>
    sort === 'cheapest' ? p.payable : sort === 'commission' ? -p.commissionAmount : 0;
  return rows
    .sort((a, b) =>
      DECISION_ORDER[a.price.evaluation.decision] - DECISION_ORDER[b.price.evaluation.decision]
      || key(a.price) - key(b.price)
      || a.i - b.i)
    .map(r => r.price);
}

/** Total bayar termurah di antara asuransi yang tidak ditolak (untuk lencana "Termurah"). */
export function cheapestEligibleId(rows: QuickQuotePrice[]): string | null {
  let best: QuickQuotePrice | null = null;
  for (const r of rows) {
    if (r.evaluation.decision === 'DECLINE') continue;
    if (!best || r.payable < best.payable) best = r;
  }
  return best?.product.id ?? null;
}

export const coverageLabel = (c: CoverageType): string => (c === 'COMPREHENSIVE' ? 'All Risk' : 'TLO');

/** Nama perluasan aktif untuk ringkasan satu baris. */
export function addonSummary(addons: AddOns): string[] {
  const out: string[] = [];
  if (addons.flood) out.push('Banjir');
  if (addons.earthquake) out.push('Gempa');
  if (addons.riot) out.push('SRCC');
  if (addons.terrorism) out.push('Terorisme');
  if (addons.authorizedWorkshop) out.push('Bengkel resmi');
  if (addons.tplLimit > 0) out.push(`TPL Rp ${Math.round(addons.tplLimit / 1_000_000)} jt`);
  if (addons.paDriver) out.push('PA pengemudi');
  if (addons.paPassengerSeats > 0) out.push(`PA ${addons.paPassengerSeats} penumpang`);
  return out;
}

export { getVehicleCategory };

// ─── Simpan & muat (sp_quotes.quote_data) ────────────────────────────────────

export const QUICK_QUOTE_KIND = 'QUICK_QUOTE';
export const QUICK_QUOTE_VALID_DAYS = 14;

/**
 * Bentuk yang disimpan di sp_quotes.quote_data lewat aksi gateway save_quote
 * (agen pemilik saja, dibatasi 64 KB). Tidak ada tabel baru.
 */
export interface QuickQuoteData {
  kind: typeof QUICK_QUOTE_KIND;
  version: 1;
  vehicle: QuickQuoteVehicle;
  coverage: CoverageType;
  addons: AddOns;
  insurer: { id: string; code: string | null; name: string | null; logo_url: string | null };
  insurer_product_id: string;
  discount_rate: number;
  customer_name: string;
  customer_phone: string;
  /** Untuk asisten Pathy (pengingat follow-up membaca kolom ini). */
  vehicle_description: string;
  province: string;
  sum_insured: number;
  match: { source: 'STNK' | 'MANUAL'; score: number | null };
  pricing: {
    payable: number;
    premium_base: number;
    discount_amount: number;
    commission_estimate: number;
    coins_estimate: number;
    loading_pct: number;
    decision: UwEvaluation['decision'];
    lines: Array<Pick<PremiumLine, 'key' | 'label' | 'note' | 'amount' | 'group'>>;
  };
  valid_until: string;
  saved_at: string;
}

export function vehicleDescription(v: Pick<QuickQuoteVehicle, 'brand' | 'model' | 'year' | 'plate'>): string {
  return [v.brand, v.model, v.year ? String(v.year) : '', v.plate ? `(${v.plate})` : ''].filter(Boolean).join(' ').slice(0, 160);
}

/** Nama simpanan: "Nama nasabah · Plat", atau kendaraan bila nama kosong. */
export function quickQuoteTitle(customerName: string, v: Pick<QuickQuoteVehicle, 'brand' | 'model' | 'plate'>): string {
  const name = customerName.trim();
  const plate = v.plate.trim();
  if (name && plate) return `${name} · ${plate}`;
  if (name) return name;
  return [plate, `${v.brand} ${v.model}`.trim()].filter(Boolean).join(' · ') || 'Hitung cepat';
}

export function buildQuickQuoteData(args: {
  vehicle: QuickQuoteVehicle;
  coverage: CoverageType;
  addons: AddOns;
  price: QuickQuotePrice;
  customerName?: string;
  customerPhone: string;
  match: QuickQuoteData['match'];
  now?: Date;
}): QuickQuoteData {
  const now = args.now ?? new Date();
  const p = args.price;
  const addons = addonsForCoverage(args.coverage, args.addons);
  return {
    kind: QUICK_QUOTE_KIND,
    version: 1,
    vehicle: { ...args.vehicle },
    coverage: args.coverage,
    addons,
    insurer: {
      id: p.product.insurer_id,
      code: p.product.insurer_code || null,
      name: p.product.insurer_name || null,
      logo_url: p.product.insurer_logo_url || null,
    },
    insurer_product_id: p.product.id,
    discount_rate: p.discountRateApplied,
    customer_name: (args.customerName ?? '').trim().slice(0, 120),
    customer_phone: args.customerPhone.trim().slice(0, 30),
    vehicle_description: vehicleDescription(args.vehicle),
    province: args.vehicle.province,
    sum_insured: args.vehicle.sumInsured,
    match: args.match,
    pricing: {
      payable: p.payable,
      premium_base: p.premiumBase,
      discount_amount: p.discountAmount,
      commission_estimate: p.commissionAmount,
      coins_estimate: p.coins,
      loading_pct: p.breakdown.loadingPct,
      decision: p.evaluation.decision,
      lines: p.lines.map(l => ({ key: l.key, label: l.label, note: l.note, amount: l.amount, group: l.group })),
    },
    valid_until: new Date(now.getTime() + QUICK_QUOTE_VALID_DAYS * 86_400_000).toISOString(),
    saved_at: now.toISOString(),
  };
}

const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const bool = (v: unknown): boolean => v === true;

/**
 * Baca kembali hitungan cepat dari baris sp_quotes. Baris lain (Penawaran
 * biasa, Pathy) menghasilkan null. Semua kolom dibaca defensif karena
 * quote_data adalah jsonb bebas.
 */
export function parseQuickQuote(row: Pick<SpQuote, 'quote_data'>): QuickQuoteData | null {
  const d = row?.quote_data as Record<string, unknown> | null | undefined;
  if (!d || typeof d !== 'object' || d.kind !== QUICK_QUOTE_KIND || d.version !== 1) return null;
  const v = (d.vehicle ?? {}) as Record<string, unknown>;
  const a = (d.addons ?? {}) as Record<string, unknown>;
  const ins = (d.insurer ?? {}) as Record<string, unknown>;
  const pr = (d.pricing ?? {}) as Record<string, unknown>;
  const m = (d.match ?? {}) as Record<string, unknown>;
  const coverage: CoverageType = d.coverage === 'TLO' ? 'TLO' : 'COMPREHENSIVE';
  const productId = str(d.insurer_product_id, 64);
  const vehicle: QuickQuoteVehicle = {
    brand: str(v.brand, 60),
    model: str(v.model, 120),
    year: Math.round(num(v.year)),
    plate: str(v.plate, 20),
    province: str(v.province, 60),
    sumInsured: Math.max(0, Math.round(num(v.sumInsured))),
    color: str(v.color, 40) || undefined,
    chassis: str(v.chassis, 40) || undefined,
    engine: str(v.engine, 40) || undefined,
    ownerName: str(v.ownerName, 120) || undefined,
  };
  if (!vehicle.brand || !vehicle.model || !productId) return null;
  const decision = pr.decision === 'REFER' || pr.decision === 'DECLINE' ? pr.decision : 'ACCEPT';
  const lines = Array.isArray(pr.lines) ? pr.lines.slice(0, 30).map((l: unknown) => {
    const x = (l ?? {}) as Record<string, unknown>;
    const group: PremiumLine['group'] = x.group === 'extension' || x.group === 'fee' || x.group === 'discount' ? x.group : 'premium';
    return { key: str(x.key, 40), label: str(x.label, 80), note: str(x.note, 160) || undefined, amount: Math.round(num(x.amount)), group };
  }) : [];
  return {
    kind: QUICK_QUOTE_KIND,
    version: 1,
    vehicle,
    coverage,
    addons: addonsForCoverage(coverage, {
      flood: bool(a.flood),
      earthquake: bool(a.earthquake),
      riot: bool(a.riot),
      terrorism: bool(a.terrorism),
      tplLimit: num(a.tplLimit),
      paDriver: bool(a.paDriver),
      paPassengerSeats: num(a.paPassengerSeats),
      authorizedWorkshop: bool(a.authorizedWorkshop),
    }),
    insurer: {
      id: str(ins.id, 64),
      code: str(ins.code, 40) || null,
      name: str(ins.name, 120) || null,
      logo_url: str(ins.logo_url, 500) || null,
    },
    insurer_product_id: productId,
    discount_rate: Math.max(0, Math.min(0.25, num(d.discount_rate))),
    customer_name: str(d.customer_name, 120),
    customer_phone: str(d.customer_phone, 30),
    vehicle_description: str(d.vehicle_description, 160),
    province: vehicle.province,
    sum_insured: vehicle.sumInsured,
    match: { source: m.source === 'STNK' ? 'STNK' : 'MANUAL', score: m.score == null ? null : num(m.score) },
    pricing: {
      payable: Math.round(num(pr.payable)),
      premium_base: Math.round(num(pr.premium_base)),
      discount_amount: Math.round(num(pr.discount_amount)),
      commission_estimate: Math.round(num(pr.commission_estimate)),
      coins_estimate: Math.round(num(pr.coins_estimate)),
      loading_pct: num(pr.loading_pct),
      decision,
      lines,
    },
    valid_until: str(d.valid_until, 40),
    saved_at: str(d.saved_at, 40),
  };
}

export function isQuickQuoteExpired(data: Pick<QuickQuoteData, 'valid_until'>, now = new Date()): boolean {
  const t = Date.parse(data.valid_until);
  return Number.isFinite(t) && t < now.getTime();
}

// ─── Ke wizard pembelian ─────────────────────────────────────────────────────

/** Bentuk `initialQuote` VehicleUnderwritingWizard (dibatasi ke kolom yang dipakai). */
export interface WizardPrefill {
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  province?: string;
  brand?: string;
  model?: string;
  year?: number;
  price?: number;
  coverage?: CoverageType;
  addons?: Partial<AddOns>;
  discountRate?: number;
  plate?: string;
  chassis?: string;
  engine?: string;
  color?: string;
  insurerId?: string;
  insurerProductId?: string;
  stnkFile?: File | null;
}

/**
 * Semua yang sudah ditangkap hitung cepat dibawa ke wizard, jadi agen tidak
 * mengetik dua kali. Wizard tetap menilai ulang kelayakan dengan profil risiko
 * lengkap dan melepas asuransi bila ternyata tidak memenuhi syarat.
 */
export function toWizardPrefill(
  data: QuickQuoteData,
  extra: { clientId?: string; clientName?: string; stnkFile?: File | null } = {},
): WizardPrefill {
  const v = data.vehicle;
  return {
    clientId: extra.clientId,
    clientName: extra.clientName ?? (data.customer_name || undefined),
    clientPhone: data.customer_phone || undefined,
    province: v.province,
    brand: v.brand,
    model: v.model,
    year: v.year,
    price: v.sumInsured,
    coverage: data.coverage,
    addons: addonsForCoverage(data.coverage, data.addons),
    discountRate: data.discount_rate,
    plate: v.plate,
    chassis: v.chassis ?? '',
    engine: v.engine ?? '',
    color: v.color ?? '',
    insurerId: data.insurer.id || undefined,
    insurerProductId: data.insurer_product_id,
    stnkFile: extra.stnkFile ?? null,
  };
}

// ─── Teks untuk nasabah (WhatsApp) ───────────────────────────────────────────

const rupiah = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;

/**
 * Pesan untuk nasabah. Komisi dan koin agen TIDAK pernah ikut, begitu juga
 * diskon dalam bentuk komisi: nasabah hanya melihat harga dan rinciannya.
 */
export function buildQuickQuoteShareText(
  data: QuickQuoteData,
  opts: { customerName?: string; agentName?: string; agentCode?: string; agentPhone?: string },
): string {
  const v = data.vehicle;
  const valid = Date.parse(data.valid_until);
  const validText = Number.isFinite(valid)
    ? new Date(valid).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
    : '';
  const extras = addonSummary(data.addons);
  const out: string[] = [
    `*Hitungan premi asuransi mobil*`,
    opts.customerName ? `Untuk: ${opts.customerName}` : '',
    ``,
    `Kendaraan: ${v.brand} ${v.model} ${v.year}${v.plate ? ` (${v.plate})` : ''}`,
    `Harga pertanggungan: ${rupiah(v.sumInsured)}`,
    `Jaminan: ${coverageLabel(data.coverage)}${extras.length ? ` + ${extras.join(', ')}` : ''}`,
    `Asuransi: ${data.insurer.name ?? '-'}`,
    ``,
    `*Rincian*`,
    ...data.pricing.lines.map(l => `- ${l.label}: ${l.amount < 0 ? '-' : ''}${rupiah(Math.abs(l.amount))}`),
    ``,
    `*Total bayar: ${rupiah(data.pricing.payable)}* per tahun`,
    validText ? `Berlaku sampai ${validText}.` : '',
    `Ini hitungan awal. Harga akhir mengikuti survei foto kendaraan dan persetujuan asuransi.`,
    ``,
    opts.agentName ? `${opts.agentName}${opts.agentCode ? ` (${opts.agentCode})` : ''} · Mitra SurePath` : 'Mitra SurePath',
    opts.agentPhone ? `WhatsApp ${opts.agentPhone}` : '',
    `myinsurepath.com`,
  ];
  return out.filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();
}

/** Nomor HP Indonesia → format wa.me (62…). Kosong bila tidak valid. */
export function waNumber(phone: string): string {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits.length >= 10 ? digits : '';
  if (digits.startsWith('0')) return digits.length >= 9 ? `62${digits.slice(1)}` : '';
  if (digits.startsWith('8')) return digits.length >= 8 ? `62${digits}` : '';
  return '';
}

export function whatsappUrl(phone: string, text: string): string {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}
