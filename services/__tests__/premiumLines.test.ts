import { describe, it, expect } from 'vitest';
import { calcPremium } from '../ojkRates';
import { buildPremiumLines, buildStoredOrderLines, splitStoredOrderAddons } from '../premiumLines';

const SI = 300_000_000;
const addons = { flood: true, earthquake: true, riot: true, terrorism: true, tplLimit: 50_000_000, paDriver: true, paPassengerSeats: 4 };

describe('premiumLines (v2.26.0)', () => {
  it('lists every add-on on its own line and the lines add up to the total', () => {
    const calc = calcPremium('CAR', 'COMPREHENSIVE', SI, 1, addons);
    const { lines, total } = buildPremiumLines({
      sumInsured: SI, coverage: 'COMPREHENSIVE', baseRate: calc.rate,
      basePremium: calc.basePremium, addonsDetail: calc.addonsDetail,
      tplLimit: 50_000_000, paPassengerSeats: 4, authorizedWorkshop: true,
      adminFee: 45_000, stampDuty: 10_000, applicationFee: 6_000, deliveryFee: 10_000,
    });
    const keys = lines.map(l => l.key);
    expect(keys).toEqual(['base', 'authorized', 'flood', 'earthquake', 'riot', 'terrorism', 'tpl',
      'paDriver', 'paPassenger', 'admin', 'stamp', 'application', 'delivery']);
    expect(total).toBe(calc.basePremium + calc.addonPremium + 45_000 + 10_000 + 6_000 + 10_000);
    expect(lines.find(l => l.key === 'flood')!.note).toBe('0,15% × harga kendaraan');
    expect(lines.find(l => l.key === 'authorized')!.amount).toBe(0);
  });

  it('shows loading and discount as separate lines', () => {
    const calc = calcPremium('CAR', 'TLO', SI, 2, { ...addons, flood: false });
    const { lines, total } = buildPremiumLines({
      sumInsured: SI, coverage: 'TLO', basePremium: calc.basePremium, loadingAmount: 5_000, loadingPct: 5,
      addonsDetail: calc.addonsDetail, adminFee: 50_000, stampDuty: 10_000, discountAmount: 20_000, discountRate: 0.1,
    });
    expect(lines.some(l => l.key === 'flood')).toBe(false);
    expect(lines.find(l => l.key === 'loading')!.amount).toBe(5_000);
    expect(lines.find(l => l.key === 'discount')!.amount).toBe(-20_000);
    expect(total).toBe(calc.basePremium + 5_000 + calc.addonPremium + 60_000 - 20_000);
  });

  it('splits a stored order only when the recomputed add-ons match what was billed', () => {
    const calc = calcPremium('CAR', 'COMPREHENSIVE', SI, 3, addons);
    const order = { addons, sum_insured: SI, coverage_type: 'COMPREHENSIVE', zone: 3, addon_premium: calc.addonPremium };
    const split = splitStoredOrderAddons(order);
    expect(split?.detail).toEqual(calc.addonsDetail);
    expect(splitStoredOrderAddons({ ...order, addon_premium: calc.addonPremium + 1_000 })).toBeNull();
    // bentuk addons wizard nasabah (srcc, tpl, paPassenger)
    const customer = splitStoredOrderAddons({
      ...order,
      addons: { flood: true, earthquake: true, srcc: true, terrorism: true, tpl: 50_000_000, paDriver: 1, paPassenger: 1, paPassengerSeats: 4 },
    });
    expect(customer?.detail).toEqual(calc.addonsDetail);
  });

  it('falls back to one honest line when the split is unknown', () => {
    const { lines } = buildPremiumLines({
      sumInsured: SI, coverage: 'COMPREHENSIVE', basePremium: 1_000_000, addonPremiumTotal: 250_000,
      adminFee: 50_000, stampDuty: 10_000,
    });
    expect(lines.find(l => l.key === 'addons')?.amount).toBe(250_000);
  });
});


describe('buildStoredOrderLines (v2.26.0)', () => {
  it('splits loading from the OJK base premium and reconciles to the stored total', () => {
    const calc = calcPremium('CAR', 'COMPREHENSIVE', SI, 1, addons);
    const loading = Math.round(calc.basePremium * 0.05);
    const total = calc.basePremium + loading + calc.addonPremium + 45_000 + 10_000 + 6_000 - 30_000;
    const { lines, total: sum } = buildStoredOrderLines({
      addons, sum_insured: SI, coverage_type: 'COMPREHENSIVE', zone: 1, ojk_rate: calc.rate,
      base_premium: calc.basePremium + loading, addon_premium: calc.addonPremium,
      admin_fee: 45_000, stamp_duty: 10_000, application_fee: 6_000, delivery_fee: 0,
      discount_amount: 30_000, total_premium: total,
    });
    expect(lines.find(l => l.key === 'base')!.amount).toBe(calc.basePremium);
    expect(lines.find(l => l.key === 'loading')!.amount).toBe(loading);
    expect(lines.some(l => l.key === 'adjustment')).toBe(false);
    expect(sum).toBe(total);
  });

  it('shows any gap against the stored total as its own line', () => {
    const { lines, total } = buildStoredOrderLines({
      sum_insured: SI, base_premium: 1_000_000, admin_fee: 50_000, stamp_duty: 10_000, total_premium: 1_086_000,
    });
    expect(lines.find(l => l.key === 'adjustment')!.amount).toBe(26_000);
    expect(total).toBe(1_086_000);
  });
});
