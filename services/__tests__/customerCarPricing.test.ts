import { describe, it, expect } from 'vitest';
import { priceCustomerCarProduct } from '../customerCarPricing';
import { calcPremium, type PremiumBreakdown } from '../ojkRates';

// Rincian OJK tetap: premi dasar 6.000.000, perluasan 1.000.000, admin & materai bawaan.
const calc: PremiumBreakdown = {
  vehicleType: 'CAR', coverageType: 'COMPREHENSIVE', zone: 1, category: 3,
  sumInsured: 300_000_000, rate: 0.02, basePremium: 6_000_000, addonPremium: 1_000_000,
  adminFee: 50_000, stampDuty: 10_000, total: 7_060_000,
  addonsDetail: { flood: 1_000_000, earthquake: 0, riot: 0, terrorism: 0, tpl: 0, paDriver: 0, paPassenger: 0 },
};

describe('priceCustomerCarProduct', () => {
  it('keeps the pre-v2.19.1 total when there is no loading and no discount', () => {
    const r = priceCustomerCarProduct(calc, { policy_cost: 50_000, stamp_duty: 10_000 }, null, 0, 6_000, 20_000);
    expect(r.loadingAmount).toBe(0);
    expect(r.basicPremium).toBe(6_000_000);
    // base + perluasan + admin + materai + aplikasi + kirim
    expect(r.totalPayable).toBe(6_000_000 + 1_000_000 + 50_000 + 10_000 + 6_000 + 20_000);
  });

  it('adds age loading to the base premium only, and keeps the split visible', () => {
    const r = priceCustomerCarProduct(calc, { policy_cost: 50_000, stamp_duty: 10_000 }, null, 10, 0, 0);
    expect(r.basicPremiumBeforeLoading).toBe(6_000_000);
    expect(r.loadingAmount).toBe(600_000);
    expect(r.basicPremium).toBe(6_600_000);
    expect(r.expansionTotal).toBe(1_000_000);
    expect(r.totalPayable).toBe(6_600_000 + 1_000_000 + 60_000);
  });

  it("uses the product's own admin fee and stamp duty instead of the defaults", () => {
    const r = priceCustomerCarProduct(calc, { policy_cost: 100_000, stamp_duty: 0 }, null, 0, 0, 0);
    expect(r.adminFee).toBe(100_000);
    expect(r.stampDuty).toBe(0);
    expect(r.totalPayable).toBe(7_000_000 + 100_000);
  });

  it('caps the discount at the product maximum and lowers commission by the same rate', () => {
    const r = priceCustomerCarProduct(calc, { max_discount_rate: 0.05, base_commission_rate: 0.15 }, { type: 'PERCENT', value: 20 }, 0, 0, 0);
    expect(r.discountRateApplied).toBeCloseTo(0.05);
    expect(r.discountAmount).toBe(Math.round(7_060_000 * 0.05));
    expect(r.commissionRate).toBeCloseTo(0.10);
  });

  it('gives no discount when the product allows none', () => {
    const r = priceCustomerCarProduct(calc, { max_discount_rate: null }, { type: 'PERCENT', value: 10 }, 0, 0, 0);
    expect(r.discountAmount).toBe(0);
  });

  it('ignores a negative or invalid loading', () => {
    expect(priceCustomerCarProduct(calc, null, null, -5, 0, 0).loadingAmount).toBe(0);
    expect(priceCustomerCarProduct(calc, null, null, Number.NaN, 0, 0).loadingAmount).toBe(0);
  });

  it('matches calcPremium output end to end', () => {
    const real = calcPremium('CAR', 'COMPREHENSIVE', 250_000_000, 1, { flood: true, earthquake: false, riot: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0 });
    const r = priceCustomerCarProduct(real, { policy_cost: real.adminFee, stamp_duty: real.stampDuty }, null, 0, 0, 0);
    expect(r.totalPayable).toBe(real.total);
  });
});
