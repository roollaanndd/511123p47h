import { describe, expect, it } from 'vitest';
import { applyInsurerFees } from '../insurerFees';

const ojk = { adminFee: 50_000, stampDuty: 10_000, total: 5_060_000, basePremium: 5_000_000 };

describe('applyInsurerFees', () => {
  it('keeps the OJK defaults when the product has no fees configured', () => {
    expect(applyInsurerFees(ojk, null)).toEqual(ojk);
    expect(applyInsurerFees(ojk, { policy_cost: null, stamp_duty: null })).toEqual(ojk);
  });

  it('replaces (not adds) admin fee and stamp duty — OONA totals Rp 55.000', () => {
    const r = applyInsurerFees(ojk, { policy_cost: 45_000, stamp_duty: 10_000 });
    expect(r.adminFee).toBe(45_000);
    expect(r.stampDuty).toBe(10_000);
    expect(r.total).toBe(5_055_000);
    expect(r.basePremium).toBe(5_000_000);
  });

  it('treats invalid or negative fees as zero, like the server', () => {
    const r = applyInsurerFees(ojk, { policy_cost: Number.NaN, stamp_duty: -5 });
    expect(r.adminFee).toBe(0);
    expect(r.stampDuty).toBe(0);
    expect(r.total).toBe(5_000_000);
  });
});
