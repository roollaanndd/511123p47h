// policyRevenue.ts — v2.20.0
//
// Aturan uang yang dipakai bersama server (data-gateway) dan klien (lewat
// impor relatif, seperti underwriting.ts):
//
// 1. resolveAgentFundedDiscount — "komisi = diskon": agen boleh memberi
//    diskon ke nasabah yang dipotong dari komisinya sendiri. Batasnya
//    min(max_discount_rate produk, tarif komisi agen). Komisi agen setelah
//    diskon = tarif komisi − tarif diskon. Tanpa kode promo.
// 2. computePolicyRevenue — snapshot pendapatan per order untuk tim finance:
//    komisi OJK dan pendapatan tambahan SurePath dari asuransi, dihitung dari
//    premium_basis (premi dasar + perluasan termasuk loading, sebelum diskon,
//    tanpa biaya polis/materai/aplikasi/kirim).
// 3. pickFinanceTerms — tarif yang berlaku untuk satu order: jenis produk
//    spesifik mengalahkan 'ALL', lalu effective_from terbaru yang tidak
//    melewati tanggal order.
//
// Fungsi murni, tanpa akses DB: diuji di services/__tests__/policyRevenue.test.ts.

export interface FinanceTerms {
  id: string;
  insurer_id: string;
  product_type: string;
  ojk_commission_rate: number | string;
  additional_income_rate: number | string;
  effective_from: string; // YYYY-MM-DD
}

export interface RevenueOrderInput {
  base_premium?: number | string | null;
  addon_premium?: number | string | null;
  admin_fee?: number | string | null;
  stamp_duty?: number | string | null;
  application_fee?: number | string | null;
  delivery_fee?: number | string | null;
  discount_amount?: number | string | null;
  total_premium?: number | string | null;
  commission_rate?: number | string | null;
  commission_amount?: number | string | null;
  coin_reward?: number | string | null;
}

export interface PolicyRevenue {
  premium_basis: number;
  policy_cost: number;
  stamp_duty: number;
  other_fees: number;
  discount_amount: number;
  total_payable: number;
  ojk_commission_rate: number;
  ojk_commission_amount: number;
  additional_income_rate: number;
  additional_income_amount: number;
  agent_commission_rate: number;
  agent_commission_amount: number;
  coin_reward: number;
}

const money = (v: unknown): number => {
  const n = Math.round(Number(v ?? 0));
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const rate = (v: unknown): number => {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(1, n);
};

export interface AgentDiscountInput {
  requestedRate: number;      // dari klien, 0..1
  commissionRate: number;     // tarif komisi agen sebelum diskon
  maxDiscountRate: number;    // max_discount_rate produk
  discountBasis: number;      // nominal yang didiskon
}

export interface AgentDiscount {
  discountRate: number;
  discountAmount: number;
  commissionRateAfter: number;
}

export function resolveAgentFundedDiscount(input: AgentDiscountInput): AgentDiscount {
  const commissionRate = rate(input.commissionRate);
  const cap = Math.min(rate(input.maxDiscountRate), commissionRate);
  const discountRate = Math.min(rate(input.requestedRate), cap);
  return {
    discountRate,
    discountAmount: Math.round(money(input.discountBasis) * discountRate),
    // Pembulatan 4 desimal agar 0.25 − 0.1 tidak menjadi 0.15000000000000002.
    commissionRateAfter: Math.max(0, Math.round((commissionRate - discountRate) * 10_000) / 10_000),
  };
}

export function pickFinanceTerms(
  terms: FinanceTerms[],
  insurerId: string | null | undefined,
  productType: string | null | undefined,
  asOfDate: string, // YYYY-MM-DD
): FinanceTerms | null {
  if (!insurerId) return null;
  const pt = String(productType ?? '').toUpperCase();
  const eligible = terms.filter(t =>
    t.insurer_id === insurerId &&
    (t.product_type === 'ALL' || t.product_type === pt) &&
    String(t.effective_from) <= asOfDate,
  );
  if (eligible.length === 0) return null;
  eligible.sort((a, b) => {
    const specA = a.product_type === 'ALL' ? 0 : 1;
    const specB = b.product_type === 'ALL' ? 0 : 1;
    if (specA !== specB) return specB - specA;
    return String(b.effective_from).localeCompare(String(a.effective_from));
  });
  return eligible[0];
}

export function computePolicyRevenue(order: RevenueOrderInput, terms: FinanceTerms | null): PolicyRevenue {
  const premiumBasis = money(order.base_premium) + money(order.addon_premium);
  const ojkRate = terms ? rate(terms.ojk_commission_rate) : 0;
  const addRate = terms ? rate(terms.additional_income_rate) : 0;
  return {
    premium_basis: premiumBasis,
    policy_cost: money(order.admin_fee),
    stamp_duty: money(order.stamp_duty),
    other_fees: money(order.application_fee) + money(order.delivery_fee),
    discount_amount: money(order.discount_amount),
    total_payable: money(order.total_premium),
    ojk_commission_rate: ojkRate,
    ojk_commission_amount: Math.round(premiumBasis * ojkRate),
    additional_income_rate: addRate,
    additional_income_amount: Math.round(premiumBasis * addRate),
    agent_commission_rate: rate(order.commission_rate),
    agent_commission_amount: money(order.commission_amount),
    coin_reward: money(order.coin_reward),
  };
}

/** Tanggal (WIB) sebuah timestamp, YYYY-MM-DD — tarif dipilih menurut tanggal order di Jakarta. */
export function jakartaDate(iso: string | Date | null | undefined): string {
  const d = iso ? new Date(iso) : new Date();
  const t = Number.isFinite(d.getTime()) ? d : new Date();
  return new Date(t.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
