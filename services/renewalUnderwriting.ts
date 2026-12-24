// v2.19.1 — underwriting & loading usia saat perpanjangan polis mobil
// (RenewalModal di Agent App).
//
// Sebelumnya perpanjangan menyalin order lama apa adanya: premi, profil
// kendaraan dan loading usia tahun lalu. Padahal kendaraan setahun lebih tua,
// jadi asuransi bisa menolaknya (batas usia) atau loading usianya naik. Modul
// ini menilai ulang order lama dengan aturan underwriting produk asuransi yang
// sama, lalu menyesuaikan premi dasar dengan selisih loading. Komponen lain
// (uang pertanggungan, perluasan, biaya) tetap disalin seperti sebelumnya.

import type { UwEvaluation, UwInput, UwUseCategory } from '../supabase/functions/_shared/underwriting';
import { UW_USE_CATEGORIES } from '../supabase/functions/_shared/underwriting';
import { applyUwLoading, assessInsurerProduct } from './purchaseEligibility';
import { calcPremium, PROVINCE_ZONES, type CoverageType, type VehicleType, type Zone } from './ojkRates';
import type { SpInsurerProduct, SpPolicyOrder } from './dbTypes';
import {
  addDaysISO, allDeclared, isValidEmail, isValidNik, jakartaTodayISO, type SppaDeclarations,
} from '../supabase/functions/_shared/insuredKyc';
import { policyEndISO, toIsoDate } from '../supabase/functions/_shared/policyTerm';

type Vd = Record<string, any>;

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

/** Loading usia yang dipakai order lama (hasil cek server lebih dulu). */
export function previousLoadingPct(order: Pick<SpPolicyOrder, 'vehicle_details'>): number {
  const vd = (order.vehicle_details ?? {}) as Vd;
  const fromServer = vd.uw_server?.loading_pct;
  const fromClient = vd.uw?.loading_pct;
  const pct = fromServer != null ? num(fromServer) : num(fromClient);
  return pct > 0 ? pct : 0;
}

/** Profil underwriting order lama, untuk dinilai ulang pada tanggal perpanjangan. */
export function renewalUwInput(order: SpPolicyOrder, asOf: Date): UwInput {
  const vd = (order.vehicle_details ?? {}) as Vd;
  const uw = (vd.uw ?? {}) as Vd;
  const knownUse = UW_USE_CATEGORIES.some(u => u.value === uw.use_category);
  const useCategory: UwUseCategory = knownUse
    ? uw.use_category
    : String(vd.usage ?? '').toUpperCase() === 'COMMERCIAL' ? 'COMMERCIAL'
    : String(vd.usage ?? '').toUpperCase() === 'SOCIAL' ? 'SOCIAL'
    : 'PRIVATE';
  return {
    make: String(vd.make ?? ''),
    year: num(vd.year) || asOf.getFullYear(),
    sumInsured: num(order.sum_insured),
    vehicleClass: uw.vehicle_class === 'COMMERCIAL_VEHICLE' ? 'COMMERCIAL_VEHICLE' : 'PASSENGER',
    useCategory,
    // Setahun setelah polis pertama kendaraan tidak lagi baru.
    isBrandNew: false,
    bstkDate: null,
    isEv: uw.is_ev === true,
    isSportCar: uw.is_sport_car === true,
    leasingCompany: typeof uw.leasing_company === 'string' ? uw.leasing_company : null,
    paPassengerSeats: num((order.addons as Vd | null)?.paPassengerSeats),
    asOf,
  };
}

/**
 * Bukti dan persetujuan yang hanya berlaku untuk satu order. Perpanjangan tidak
 * boleh membawanya: nasabah menyatakan ulang, dan foto atau copy polis lama
 * bukan bukti kondisi kendaraan sekarang.
 */
const ONE_ORDER_ONLY = [
  'uw_server', 'photo_verification', 'prior_policy_attached', 'prior_policy_insurer',
  'declarations', 'sppa_consent', 'sppa_agent_attestation', 'sppa_submit_fp', 'policy_term_years',
] as const;

/** Salinan vehicle_details order lama tanpa bukti dan persetujuannya. */
export function freshVehicleDetails(order: Pick<SpPolicyOrder, 'vehicle_details'>): Vd {
  const vd = { ...((order.vehicle_details ?? {}) as Vd) };
  for (const k of ONE_ORDER_ONLY) delete vd[k];
  return vd;
}

/** Periode baru: sehari setelah polis lama berakhir, atau hari ini bila sudah lewat. */
export function renewalPeriod(order: Pick<SpPolicyOrder, 'end_date'>, today = jakartaTodayISO()): { start: string; end: string } {
  const oldEnd = toIsoDate(order.end_date);
  const next = oldEnd ? addDaysISO(oldEnd, 1) : today;
  const start = next > today ? next : today;
  return { start, end: policyEndISO(start) };
}

/**
 * Alasan sebuah polis tidak bisa diperpanjang dengan menyalin order lama; null
 * bila bisa. Premi polis multi-tahun adalah jumlah premi beberapa tahun, dan
 * harga kendaraannya sudah turun jauh, jadi menyalinnya ke polis 1 tahun akan
 * menagih nasabah berlipat. Harga barunya hanya bisa diisi di penawaran baru.
 */
export function renewalBlocker(order: Pick<SpPolicyOrder, 'vehicle_details' | 'start_date' | 'end_date'>): string | null {
  const years = num(((order.vehicle_details ?? {}) as Vd).policy_term_years);
  const start = toIsoDate(order.start_date);
  const end = toIsoDate(order.end_date);
  const days = start && end ? (Date.parse(end) - Date.parse(start)) / 86_400_000 : 0;
  if (years <= 1 && days <= 400) return null;
  return 'Polis ini berlaku lebih dari 1 tahun, jadi harga kendaraan dan preminya harus dihitung baru untuk 1 tahun. Buat penawaran baru untuk nasabah ini.';
}

/** Pernyataan SPPA hanya tentang kendaraan; produk lain tidak memakainya. */
export const renewalNeedsDeclarations = (order: Pick<SpPolicyOrder, 'vehicle_type'>): boolean => !!order.vehicle_type;

/** Yang diisi agen bersama nasabah untuk setiap perpanjangan. */
export interface RenewalConfirmation {
  email: string;
  nik: string;
  phone: string;
  declarations: Partial<SppaDeclarations>;
}

/** Yang masih kurang sebelum perpanjangan bisa diajukan; null bila lengkap. */
export function renewalMissing(order: SpPolicyOrder, c: RenewalConfirmation): string | null {
  const blocker = renewalBlocker(order);
  if (blocker) return blocker;
  if (!renewalNeedsDeclarations(order)) return null;
  if (!isValidNik(c.nik.trim())) return 'Isi NIK nasabah 16 digit sesuai KTP.';
  if (c.phone.replace(/\D/g, '').length < 9) return 'Isi nomor HP nasabah yang aktif.';
  if (!isValidEmail(c.email)) return 'Isi email nasabah yang benar untuk kiriman e-polis.';
  if (!allDeclared(c.declarations)) return 'Tanyakan semua pernyataan ke nasabah, lalu centang.';
  return null;
}

/** Payload create_policy_order untuk perpanjangan. */
export function buildRenewalOrder(
  order: SpPolicyOrder, agentId: string, c: RenewalConfirmation, renewal: RenewalAssessment | null, today?: string,
  repriced?: RenewalPricing | null,
): Omit<SpPolicyOrder, 'id' | 'order_number' | 'created_at' | 'updated_at'> {
  const { start, end } = renewalPeriod(order, today);
  const vd = renewal ? renewal.vehicleDetails : freshVehicleDetails(order);
  const vehicle = renewalNeedsDeclarations(order);
  const contact = { phone: c.phone.trim(), email: c.email.trim(), nik: c.nik.trim() };
  const pricing = repriced ?? renewal?.pricing;
  return {
    agent_id: agentId,
    client_id: order.client_id,
    client_name: order.client_name,
    client_phone: contact.phone || order.client_phone,
    client_email: contact.email || order.client_email,
    client_ktp: contact.nik || order.client_ktp,
    product_code: order.product_code,
    product_name: order.product_name,
    vehicle_type: order.vehicle_type,
    vehicle_details: vehicle
      ? {
        ...vd,
        insured: { ...((vd.insured ?? {}) as Vd), name: order.client_name, ...contact },
        declarations: { ...c.declarations, accepted_at: new Date().toISOString() },
      }
      : vd,
    coverage_type: order.coverage_type,
    sum_insured: order.sum_insured,
    zone: order.zone,
    vehicle_category: order.vehicle_category,
    addons: order.addons ?? {},
    base_premium: pricing?.base_premium ?? order.base_premium,
    addon_premium: order.addon_premium,
    admin_fee: order.admin_fee,
    stamp_duty: order.stamp_duty,
    // Total di layar memuat keduanya; server menghitung ulang total dari payload.
    application_fee: order.application_fee,
    delivery_fee: order.delivery_fee,
    total_premium: pricing?.total_premium ?? order.total_premium,
    ojk_rate: pricing?.ojk_rate ?? order.ojk_rate,
    discount_rate: order.discount_rate,
    discount_amount: pricing?.discount_amount ?? order.discount_amount,
    net_premium: pricing?.net_premium ?? order.net_premium,
    commission_rate: order.commission_rate,
    commission_amount: pricing?.commission_amount ?? order.commission_amount,
    coin_reward: pricing?.coin_reward ?? order.coin_reward,
    start_date: start,
    end_date: end,
    status: 'SUBMITTED',
    insurer_id: order.insurer_id,
    insurer_name: order.insurer_name,
  } as Omit<SpPolicyOrder, 'id' | 'order_number' | 'created_at' | 'updated_at'>;
}

export interface RenewalPricing {
  base_premium: number;
  discount_amount: number;
  net_premium: number;
  total_premium: number;
  commission_amount: number;
  coin_reward: number;
  /** Hanya bila premi dihitung ulang dari tarif OJK terbaru. */
  ojk_rate?: number;
}

export interface RenewalAssessment {
  evaluation: UwEvaluation;
  previousLoadingPct: number;
  newLoadingPct: number;
  /** Selisih premi dasar karena loading berubah (positif = naik). */
  loadingDelta: number;
  pricing: RenewalPricing;
  /** vehicle_details untuk order perpanjangan (profil UW diperbarui). */
  vehicleDetails: Vd;
}

/** Premi order lama setelah premi dasarnya bergeser `delta`. Komponen lain disalin. */
function repriceBase(order: SpPolicyOrder, delta: number): RenewalPricing {
  const base = num(order.base_premium);
  const discountDelta = Math.round(delta * num(order.discount_rate));
  const oldGross = base + num(order.addon_premium);
  const coinReward = num(order.coin_reward);
  return {
    base_premium: base + delta,
    discount_amount: num(order.discount_amount) + discountDelta,
    net_premium: num(order.net_premium) + delta - discountDelta,
    total_premium: num(order.total_premium) + delta - discountDelta,
    commission_amount: num(order.commission_amount) + Math.round(delta * num(order.commission_rate)),
    coin_reward: oldGross > 0 && delta !== 0
      ? Math.floor(coinReward * (oldGross + delta) / oldGross)
      : coinReward,
  };
}

/**
 * Premi perpanjangan dari tarif OJK yang aktif sekarang, dipakai saat server
 * menolak premi lama (PREMIUM_BELOW_OJK). Rumus premi dasarnya sama dengan
 * wizard dan pemeriksaan server. null = datanya tidak cukup untuk dihitung.
 */
export function recalculateRenewal(order: SpPolicyOrder, renewal: RenewalAssessment | null): RenewalPricing | null {
  const vehicle = String(order.vehicle_type ?? '') as VehicleType;
  const coverage = String(order.coverage_type ?? '') as CoverageType;
  const sumInsured = num(order.sum_insured);
  if (!['CAR', 'MOTORCYCLE'].includes(vehicle) || !['COMPREHENSIVE', 'TLO'].includes(coverage) || sumInsured <= 0) return null;
  const province = String(((order.vehicle_details ?? {}) as Vd).province ?? '');
  const zone = Object.hasOwn(PROVINCE_ZONES, province) ? PROVINCE_ZONES[province] : num(order.zone);
  if (![1, 2, 3].includes(zone)) return null;
  const fresh = applyUwLoading(calcPremium(vehicle, coverage, sumInsured, zone as Zone, {
    flood: false, earthquake: false, riot: false, terrorism: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0,
  }), renewal?.newLoadingPct ?? previousLoadingPct(order));
  return { ...repriceBase(order, fresh.basePremium - num(order.base_premium)), ojk_rate: fresh.rate };
}

export function assessRenewal(order: SpPolicyOrder, product: SpInsurerProduct, asOf: Date): RenewalAssessment {
  const input = renewalUwInput(order, asOf);
  const evaluation = assessInsurerProduct(product, input);
  const prevPct = previousLoadingPct(order);
  const newPct = evaluation.decision === 'DECLINE' ? prevPct : evaluation.loadingPct;

  const base = num(order.base_premium);
  const baseWithoutLoading = base / (1 + prevPct / 100);
  const newBase = Math.round(baseWithoutLoading * (1 + newPct / 100));
  const delta = newPct === prevPct ? 0 : newBase - base;

  const pricing = repriceBase(order, delta);

  const vd = freshVehicleDetails(order);
  vd.uw = {
    ...(vd.uw ?? {}),
    vehicle_class: input.vehicleClass,
    use_category: input.useCategory,
    is_brand_new: false,
    bstk_date: null,
    loading_pct: newPct,
    decision: evaluation.decision,
  };

  return { evaluation, previousLoadingPct: prevPct, newLoadingPct: newPct, loadingDelta: delta, pricing, vehicleDetails: vd };
}
