import { describe, it, expect } from 'vitest';
import { assessRenewal, previousLoadingPct, renewalUwInput } from '../renewalUnderwriting';
import { assessInsurerProduct } from '../purchaseEligibility';
import { OONA_BINDER_PRESETS } from '../../supabase/functions/_shared/underwriting';
import type { SpInsurerProduct, SpPolicyOrder } from '../dbTypes';

const RENEW_AT = new Date(Date.UTC(2027, 11, 14));

const product = (over: Partial<SpInsurerProduct> = {}): SpInsurerProduct => ({
  id: 'p', insurer_id: 'oona', product_type: 'CAR', vehicle_coverage: 'COMPREHENSIVE',
  base_commission_rate: 0.1, max_discount_rate: 0.05, coin_rate: 0.05, stamp_duty: 10000,
  policy_cost: 50000, authorized_garage_rate: 0, authorized_garage_max_age_years: 0, is_active: true,
  uw_rules: OONA_BINDER_PRESETS.COMPREHENSIVE,
  ...over,
});

const order = (over: Partial<SpPolicyOrder> = {}): SpPolicyOrder => ({
  id: 'o1', agent_id: 'a', client_name: 'Budi', product_code: 'CAR_INSURANCE', product_name: 'Mobil',
  vehicle_type: 'CAR', coverage_type: 'COMPREHENSIVE', sum_insured: 200_000_000,
  vehicle_details: { make: 'Toyota', year: 2021, usage: 'PERSONAL', uw: { vehicle_class: 'PASSENGER', use_category: 'PRIVATE', loading_pct: 0 } },
  addons: {}, base_premium: 4_000_000, addon_premium: 500_000, admin_fee: 50_000, stamp_duty: 10_000,
  total_premium: 4_560_000, discount_rate: 0, discount_amount: 0, net_premium: 4_500_000,
  commission_rate: 0.1, commission_amount: 450_000, coin_reward: 225,
  ...over,
} as unknown as SpPolicyOrder);

describe('previousLoadingPct', () => {
  it('prefers the server-checked loading', () => {
    expect(previousLoadingPct(order({ vehicle_details: { uw: { loading_pct: 5 }, uw_server: { loading_pct: 10 } } } as any))).toBe(10);
    expect(previousLoadingPct(order({ vehicle_details: { uw: { loading_pct: 5 } } } as any))).toBe(5);
    expect(previousLoadingPct(order({ vehicle_details: {} } as any))).toBe(0);
  });
});

describe('renewalUwInput', () => {
  it('treats a renewed car as no longer brand new and keeps the use category', () => {
    const i = renewalUwInput(order({ vehicle_details: { make: 'Toyota', year: 2026, uw: { is_brand_new: true, bstk_date: '2026-11-01', use_category: 'RENTAL' } } } as any), RENEW_AT);
    expect(i.isBrandNew).toBe(false);
    expect(i.bstkDate).toBeNull();
    expect(i.useCategory).toBe('RENTAL');
  });

  it('falls back to the legacy usage field for older orders', () => {
    expect(renewalUwInput(order({ vehicle_details: { make: 'X', year: 2020, usage: 'COMMERCIAL' } } as any), RENEW_AT).useCategory).toBe('COMMERCIAL');
  });
});

describe('assessRenewal', () => {
  it('keeps the price when the loading does not change', () => {
    const r = assessRenewal(order({ vehicle_details: { make: 'Toyota', year: 2024 } } as any), product(), RENEW_AT);
    expect(r.loadingDelta).toBe(0);
    expect(r.pricing.base_premium).toBe(4_000_000);
    expect(r.pricing.total_premium).toBe(4_560_000);
  });

  it('declines a car that is now older than the insurer allows', () => {
    const r = assessRenewal(order({ vehicle_details: { make: 'Toyota', year: 2014 } } as any), product(), RENEW_AT);
    expect(r.evaluation.decision).toBe('DECLINE');
  });

  it('recomputes the base premium from the new age loading', () => {
    const o = order({ vehicle_details: { make: 'Toyota', year: 2020, uw: { loading_pct: 5 } } } as any);
    const expectedPct = assessInsurerProduct(product(), renewalUwInput(o, RENEW_AT)).loadingPct;
    expect(expectedPct).toBeGreaterThan(5);
    const r = assessRenewal(o, product(), RENEW_AT);
    const newBase = Math.round((4_000_000 / 1.05) * (1 + expectedPct / 100));
    expect(r.newLoadingPct).toBe(expectedPct);
    expect(r.pricing.base_premium).toBe(newBase);
    expect(r.pricing.total_premium).toBe(4_560_000 + (newBase - 4_000_000));
    expect(r.pricing.commission_amount).toBe(450_000 + Math.round((newBase - 4_000_000) * 0.1));
    expect(r.vehicleDetails.uw.loading_pct).toBe(expectedPct);
    expect(r.vehicleDetails.uw_server).toBeUndefined();
  });

  it('applies the order discount rate to the extra premium', () => {
    const o = order({ discount_rate: 0.05, discount_amount: 225_000, net_premium: 4_275_000, total_premium: 4_335_000, vehicle_details: { make: 'Toyota', year: 2020, uw: { loading_pct: 5 } } } as any);
    const r = assessRenewal(o, product(), RENEW_AT);
    const disc = Math.round(r.loadingDelta * 0.05);
    expect(r.pricing.discount_amount).toBe(225_000 + disc);
    expect(r.pricing.total_premium).toBe(4_335_000 + r.loadingDelta - disc);
  });
});
