// v2.19.1 — harga per produk asuransi mobil di wizard Nasabah (CarInsuranceWizard).
//
// Satu fungsi untuk dua tempat: kartu tiap asuransi di langkah "Pilih Perusahaan"
// dan rincian premi produk yang dipilih (footer, ringkasan, pembayaran, payload
// order). Sebelumnya kartu menghitung sendiri `netPremium + biaya admin + materai`
// sementara total bayar dihitung dengan rumus lain, jadi angka di kartu bisa
// berbeda dari angka yang ditagih. Kini keduanya memakai rumus yang sama.
//
// Rumus tidak diubah dari sebelum v2.19.1 kecuali satu hal: loading usia
// kendaraan dari aturan underwriting produk (uw_rules) ditambahkan ke premi
// dasar, sama seperti wizard Agen (services/purchaseEligibility.applyUwLoading).

import type { PremiumBreakdown } from './ojkRates';
import { promoDiscount, type PromoTerms } from '../supabase/functions/_shared/promoDiscount';

export interface CustomerCarProductTerms {
  policy_cost?: number | null;
  stamp_duty?: number | null;
  base_commission_rate?: number | null;
  max_discount_rate?: number | null;
}

export interface CustomerCarPricing {
  /** Premi dasar OJK + loading usia (yang dikirim sebagai base_premium). */
  basicPremium: number;
  /** Premi dasar OJK sebelum loading. */
  basicPremiumBeforeLoading: number;
  loadingPct: number;
  loadingAmount: number;
  expansionTotal: number;
  discountRateApplied: number;
  discountAmount: number;
  adminFee: number;
  stampDuty: number;
  netPremium: number;
  totalPayable: number;
  commissionRate: number;
  maxDiscountRate: number;
}

const nonNeg = (v: unknown, fallback = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

export function priceCustomerCarProduct(
  calc: PremiumBreakdown,
  product: CustomerCarProductTerms | null,
  promo: PromoTerms | null,
  loadingPct: number,
  applicationFee: number,
  deliveryFee: number,
): CustomerCarPricing {
  const pct = Number.isFinite(loadingPct) && loadingPct > 0 ? loadingPct : 0;
  const loadingAmount = Math.round(calc.basePremium * pct / 100);

  const adminFee = product?.policy_cost != null ? nonNeg(product.policy_cost) : calc.adminFee;
  const stampDuty = product?.stamp_duty != null ? nonNeg(product.stamp_duty) : calc.stampDuty;
  const baseCommRate = product?.base_commission_rate != null ? nonNeg(product.base_commission_rate) : 0.10;
  const maxDiscountRate = nonNeg(product?.max_discount_rate);

  // Dasar potongan = seluruh tagihan sebelum potongan, sama dengan create_policy_order.
  const grossPayable = calc.total + loadingAmount + adminFee + stampDuty + applicationFee + deliveryFee - calc.adminFee - calc.stampDuty;
  const { rate: discountRateApplied, amount: discountAmount } = promoDiscount(promo, grossPayable, maxDiscountRate);
  const netPremium = calc.total + loadingAmount - discountAmount;
  // calc.total sudah memuat biaya admin & materai bawaan (Rp 50.000 + Rp 10.000);
  // keduanya diganti dengan nilai produk yang dipilih.
  const totalPayable = grossPayable - discountAmount;

  return {
    basicPremium: calc.basePremium + loadingAmount,
    basicPremiumBeforeLoading: calc.basePremium,
    loadingPct: pct,
    loadingAmount,
    expansionTotal: calc.addonPremium,
    discountRateApplied,
    discountAmount,
    adminFee,
    stampDuty,
    netPremium,
    totalPayable,
    commissionRate: baseCommRate - discountRateApplied,
    maxDiscountRate,
  };
}
