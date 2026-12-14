import { describe, expect, it } from 'vitest';
import {
  computePolicyRevenue,
  jakartaDate,
  pickFinanceTerms,
  resolveAgentFundedDiscount,
  type FinanceTerms,
} from '../../supabase/functions/_shared/policyRevenue';

describe('resolveAgentFundedDiscount (komisi = diskon)', () => {
  it('OONA: diskon penuh 25% menghabiskan komisi agen', () => {
    const r = resolveAgentFundedDiscount({ requestedRate: 0.25, commissionRate: 0.25, maxDiscountRate: 0.25, discountBasis: 5_055_000 });
    expect(r.discountRate).toBe(0.25);
    expect(r.discountAmount).toBe(1_263_750);
    expect(r.commissionRateAfter).toBe(0);
  });

  it('diskon dibatasi max_discount_rate produk dan komisi agen', () => {
    expect(resolveAgentFundedDiscount({ requestedRate: 0.3, commissionRate: 0.25, maxDiscountRate: 0.15, discountBasis: 1_000_000 }).discountRate).toBe(0.15);
    expect(resolveAgentFundedDiscount({ requestedRate: 0.3, commissionRate: 0.1, maxDiscountRate: 0.25, discountBasis: 1_000_000 }).discountRate).toBe(0.1);
  });

  it('sisa komisi dibulatkan tanpa galat desimal', () => {
    const r = resolveAgentFundedDiscount({ requestedRate: 0.1, commissionRate: 0.25, maxDiscountRate: 0.25, discountBasis: 1_000_000 });
    expect(r.commissionRateAfter).toBe(0.15);
    expect(r.discountAmount).toBe(100_000);
  });

  it('nilai tidak valid menjadi 0', () => {
    const r = resolveAgentFundedDiscount({ requestedRate: Number.NaN, commissionRate: -1, maxDiscountRate: 0.25, discountBasis: 1_000_000 });
    expect(r).toEqual({ discountRate: 0, discountAmount: 0, commissionRateAfter: 0 });
  });
});

const term = (over: Partial<FinanceTerms>): FinanceTerms => ({
  id: 't', insurer_id: 'oona', product_type: 'ALL', ojk_commission_rate: 0.25, additional_income_rate: 0.25, effective_from: '2026-12-13', ...over,
});

describe('pickFinanceTerms', () => {
  it('jenis produk spesifik mengalahkan ALL', () => {
    const terms = [term({ id: 'all' }), term({ id: 'car', product_type: 'CAR', effective_from: '2026-01-01' })];
    expect(pickFinanceTerms(terms, 'oona', 'car', '2026-12-20')?.id).toBe('car');
  });

  it('memakai effective_from terbaru yang tidak melewati tanggal order', () => {
    const terms = [term({ id: 'old', effective_from: '2026-01-01' }), term({ id: 'new', effective_from: '2027-01-01' })];
    expect(pickFinanceTerms(terms, 'oona', 'CAR', '2026-12-20')?.id).toBe('old');
    expect(pickFinanceTerms(terms, 'oona', 'CAR', '2027-01-01')?.id).toBe('new');
  });

  it('tanpa tarif untuk asuransi itu → null', () => {
    expect(pickFinanceTerms([term({})], 'other', 'CAR', '2026-12-20')).toBeNull();
    expect(pickFinanceTerms([term({})], null, 'CAR', '2026-12-20')).toBeNull();
  });
});

describe('computePolicyRevenue', () => {
  it('OONA 25% + 25% dihitung dari premi dasar + perluasan, tanpa biaya', () => {
    const r = computePolicyRevenue({
      base_premium: 4_500_000, addon_premium: 500_000, admin_fee: 45_000, stamp_duty: 10_000,
      application_fee: 0, delivery_fee: 0, discount_amount: 1_263_750, total_premium: 3_791_250,
      commission_rate: 0, commission_amount: 0, coin_reward: 505,
    }, term({}));
    expect(r.premium_basis).toBe(5_000_000);
    expect(r.ojk_commission_amount).toBe(1_250_000);
    expect(r.additional_income_amount).toBe(1_250_000);
    expect(r.policy_cost).toBe(45_000);
    expect(r.stamp_duty).toBe(10_000);
    expect(r.total_payable).toBe(3_791_250);
  });

  it('tanpa tarif tercatat → pendapatan 0, data order tetap tersimpan', () => {
    const r = computePolicyRevenue({ base_premium: 1_000_000 }, null);
    expect(r.ojk_commission_rate).toBe(0);
    expect(r.ojk_commission_amount).toBe(0);
    expect(r.premium_basis).toBe(1_000_000);
  });
});

describe('jakartaDate', () => {
  it('memakai tanggal WIB', () => {
    expect(jakartaDate('2026-12-12T18:30:00Z')).toBe('2026-12-13');
    expect(jakartaDate('2026-12-12T16:59:00Z')).toBe('2026-12-12');
  });
});
