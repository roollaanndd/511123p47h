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
import { assessInsurerProduct } from './purchaseEligibility';
import type { SpInsurerProduct, SpPolicyOrder } from './dbTypes';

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

export interface RenewalPricing {
  base_premium: number;
  discount_amount: number;
  net_premium: number;
  total_premium: number;
  commission_amount: number;
  coin_reward: number;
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

export function assessRenewal(order: SpPolicyOrder, product: SpInsurerProduct, asOf: Date): RenewalAssessment {
  const input = renewalUwInput(order, asOf);
  const evaluation = assessInsurerProduct(product, input);
  const prevPct = previousLoadingPct(order);
  const newPct = evaluation.decision === 'DECLINE' ? prevPct : evaluation.loadingPct;

  const base = num(order.base_premium);
  const addon = num(order.addon_premium);
  const baseWithoutLoading = base / (1 + prevPct / 100);
  const newBase = Math.round(baseWithoutLoading * (1 + newPct / 100));
  const delta = newPct === prevPct ? 0 : newBase - base;

  const discountRate = num(order.discount_rate);
  const discountDelta = Math.round(delta * discountRate);
  const commissionDelta = Math.round(delta * num(order.commission_rate));
  const oldGross = base + addon;
  const coinReward = num(order.coin_reward);

  const pricing: RenewalPricing = {
    base_premium: base + delta,
    discount_amount: num(order.discount_amount) + discountDelta,
    net_premium: num(order.net_premium) + delta - discountDelta,
    total_premium: num(order.total_premium) + delta - discountDelta,
    commission_amount: num(order.commission_amount) + commissionDelta,
    coin_reward: oldGross > 0 && delta !== 0
      ? Math.floor(coinReward * (oldGross + delta) / oldGross)
      : coinReward,
  };

  const vd = { ...((order.vehicle_details ?? {}) as Vd) };
  delete vd.uw_server; // diisi ulang oleh server
  delete vd.photo_verification; // foto order lama tidak berlaku untuk perpanjangan
  // Persetujuan SPPA berlaku untuk satu order; perpanjangan butuh persetujuan baru.
  delete vd.sppa_consent;
  delete vd.sppa_agent_attestation;
  delete vd.sppa_submit_fp;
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
