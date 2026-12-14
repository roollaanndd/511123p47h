import { describe, expect, it } from 'vitest';
import { assessFleetUnits, describeDeclinedUnits } from '../../supabase/functions/_shared/fleetUnderwriting';
import { OONA_BINDER_PRESETS } from '../../supabase/functions/_shared/underwriting';

const AS_OF = new Date('2026-12-14T03:00:00Z');
const product = { uw_rules: OONA_BINDER_PRESETS.COMPREHENSIVE, max_vehicle_age_years: null };
const unit = (over: Record<string, unknown> = {}) => ({
  rowNo: 1, vehicleClass: 'CAR', make: 'Toyota', modelYear: 2024, otr: 350_000_000, financingValue: 300_000_000,
  commercialBody: false, vehicleCondition: 'BEKAS', ...over,
});

describe('assessFleetUnits', () => {
  it('menilai unit mobil dengan aturan binder dan melewati motor', () => {
    const r = assessFleetUnits(product, [unit(), unit({ rowNo: 2, vehicleClass: 'MOTORCYCLE', make: 'Mazda' })], AS_OF);
    expect(r).toHaveLength(1);
    expect(r[0].evaluation.decision).toBe('ACCEPT');
  });

  it('menolak merek yang dikecualikan dan menyebut barisnya', () => {
    const r = assessFleetUnits(product, [unit(), unit({ rowNo: 7, make: 'Mazda' })], AS_OF);
    const d = describeDeclinedUnits(r);
    expect(d.count).toBe(1);
    expect(d.message).toContain('Baris 7');
  });

  it('batas usia lama tetap berlaku', () => {
    const r = assessFleetUnits({ uw_rules: null, max_vehicle_age_years: 5 }, [unit({ modelYear: 2015 })], AS_OF);
    expect(r[0].evaluation.decision).toBe('DECLINE');
    expect(r[0].evaluation.findings[0].code).toBe('AGE_MAX');
  });

  it('tanpa produk → tidak ada penilaian', () => {
    expect(assessFleetUnits(null, [unit()], AS_OF)).toEqual([]);
  });
});
