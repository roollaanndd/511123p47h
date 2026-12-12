import { describe, it, expect } from 'vitest';
import { assessInsurerProduct, applyUwLoading, sortByEligibility } from '../purchaseEligibility';
import { OONA_BINDER_PRESETS, type UwInput } from '../../supabase/functions/_shared/underwriting';
import type { SpInsurerProduct } from '../dbTypes';
import type { PremiumBreakdown } from '../ojkRates';

const AS_OF = new Date(Date.UTC(2026, 11, 14));

const product = (over: Partial<SpInsurerProduct> = {}): SpInsurerProduct => ({
  id: 'p', insurer_id: 'i', product_type: 'CAR', vehicle_coverage: 'COMPREHENSIVE',
  base_commission_rate: 0.1, max_discount_rate: 0.05, coin_rate: 0.05, stamp_duty: 10000,
  policy_cost: 50000, authorized_garage_rate: 0, authorized_garage_max_age_years: 0, is_active: true,
  ...over,
});

const input = (over: Partial<UwInput> = {}): UwInput => ({
  make: 'Toyota', year: 2024, sumInsured: 300_000_000, vehicleClass: 'PASSENGER', useCategory: 'PRIVATE',
  isBrandNew: false, isEv: false, isSportCar: false, asOf: AS_OF, ...over,
});

describe('assessInsurerProduct', () => {
  it('accepts a product without rules or age limit', () => {
    expect(assessInsurerProduct(product(), input()).decision).toBe('ACCEPT');
  });

  it('declines on the legacy max_vehicle_age_years column even without uw_rules', () => {
    const ev = assessInsurerProduct(product({ max_vehicle_age_years: 5 }), input({ year: 2018 }));
    expect(ev.decision).toBe('DECLINE');
    expect(ev.findings[0].code).toBe('AGE_MAX');
  });

  it('applies the OONA binder rules stored on the product', () => {
    const p = product({ uw_rules: OONA_BINDER_PRESETS.COMPREHENSIVE });
    expect(assessInsurerProduct(p, input({ make: 'Mazda' })).decision).toBe('DECLINE');
    expect(assessInsurerProduct(p, input({ year: 2018 })).loadingPct).toBe(15);
  });
});

describe('applyUwLoading', () => {
  const base = { basePremium: 1_000_000, total: 1_100_000 } as PremiumBreakdown;
  it('adds the loading to base premium and total', () => {
    const b = applyUwLoading(base, 15);
    expect(b.loadingAmount).toBe(150_000);
    expect(b.basePremium).toBe(1_150_000);
    expect(b.total).toBe(1_250_000);
  });
  it('ignores zero, negative and invalid loading', () => {
    for (const pct of [0, -5, Number.NaN]) {
      const b = applyUwLoading(base, pct);
      expect(b.loadingAmount).toBe(0);
      expect(b.total).toBe(1_100_000);
    }
  });
});

describe('sortByEligibility', () => {
  it('orders accept, refer, decline and keeps admin order inside each group', () => {
    const row = (id: string, decision: 'ACCEPT' | 'REFER' | 'DECLINE') => ({ id, evaluation: { decision } as never });
    const sorted = sortByEligibility([row('a', 'DECLINE'), row('b', 'ACCEPT'), row('c', 'REFER'), row('d', 'ACCEPT')] as never[]);
    expect((sorted as { id: string }[]).map(r => r.id)).toEqual(['b', 'd', 'c', 'a']);
  });
});
