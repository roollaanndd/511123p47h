import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  OONA_BINDER_PRESETS,
  computeAgeLoadingPct,
  evaluateUnderwriting,
  sanitizeUwRules,
  workingDaysBetween,
  type UwInput,
} from '../../supabase/functions/_shared/underwriting';

const AS_OF = new Date('2026-12-14T03:00:00Z'); // Monday
const COMP = OONA_BINDER_PRESETS.COMPREHENSIVE;
const TLO = OONA_BINDER_PRESETS.TLO;

const base = (over: Partial<UwInput> = {}): UwInput => ({
  make: 'Toyota',
  year: 2024,
  sumInsured: 350_000_000,
  vehicleClass: 'PASSENGER',
  useCategory: 'PRIVATE',
  isBrandNew: false,
  isEv: false,
  isSportCar: false,
  asOf: AS_OF,
  ...over,
});

describe('evaluateUnderwriting — OONA binder', () => {
  it('accepts a 2-year-old private Toyota with no loading and asks for photos', () => {
    const r = evaluateUnderwriting(COMP, base());
    expect(r.decision).toBe('ACCEPT');
    expect(r.loadingPct).toBe(0);
    expect(r.survey).toBe('PHOTOS');
    expect(r.minPhotos).toBe(4);
  });

  it('declines Mazda in any year', () => {
    const r = evaluateUnderwriting(COMP, base({ make: 'Mazda' }));
    expect(r.decision).toBe('DECLINE');
    expect(r.findings.map(f => f.code)).toContain('MAKE_EXCLUDED');
  });

  it('accepts BMW up to 3 years, declines older', () => {
    expect(evaluateUnderwriting(COMP, base({ make: 'BMW', year: 2023 })).decision).toBe('ACCEPT');
    const old = evaluateUnderwriting(COMP, base({ make: 'BMW', year: 2022 }));
    expect(old.decision).toBe('DECLINE');
    expect(old.findings.map(f => f.code)).toContain('MAKE_AGE');
    expect(evaluateUnderwriting(COMP, base({ make: 'Mercedes Benz', year: 2021 })).decision).toBe('DECLINE');
  });

  it('enforces max age by vehicle class for All Risk', () => {
    expect(evaluateUnderwriting(COMP, base({ year: 2014 })).decision).toBe('ACCEPT'); // 12 yrs
    expect(evaluateUnderwriting(COMP, base({ year: 2013 })).decision).toBe('DECLINE'); // 13 yrs
    expect(evaluateUnderwriting(COMP, base({ year: 2016, vehicleClass: 'COMMERCIAL_VEHICLE' })).decision).toBe('ACCEPT'); // 10
    expect(evaluateUnderwriting(COMP, base({ year: 2015, vehicleClass: 'COMMERCIAL_VEHICLE' })).decision).toBe('DECLINE'); // 11
  });

  it('allows TLO up to 15 years with no loading', () => {
    const r = evaluateUnderwriting(TLO, base({ year: 2011 }));
    expect(r.decision).toBe('ACCEPT');
    expect(r.loadingPct).toBe(0);
    expect(evaluateUnderwriting(TLO, base({ year: 2010 })).decision).toBe('DECLINE');
  });

  it('applies OJK-style 5% per year loading from year 6', () => {
    expect(evaluateUnderwriting(COMP, base({ year: 2021 })).loadingPct).toBe(0); // 5 yrs
    expect(evaluateUnderwriting(COMP, base({ year: 2020 })).loadingPct).toBe(5); // 6 yrs
    expect(evaluateUnderwriting(COMP, base({ year: 2014 })).loadingPct).toBe(35); // 12 yrs
  });

  it('declines commercial uses, sport cars and excluded leasing clients', () => {
    for (const use of ['RENTAL', 'RIDE_HAILING', 'PUBLIC_TRANSPORT', 'AMBULANCE', 'COMMERCIAL'] as const) {
      expect(evaluateUnderwriting(COMP, base({ useCategory: use })).decision).toBe('DECLINE');
    }
    expect(evaluateUnderwriting(COMP, base({ useCategory: 'CORPORATE' })).decision).toBe('ACCEPT');
    expect(evaluateUnderwriting(COMP, base({ isSportCar: true })).decision).toBe('DECLINE');
    expect(evaluateUnderwriting(COMP, base({ leasingCompany: 'Mutiara Multi Finance' })).decision).toBe('DECLINE');
    expect(evaluateUnderwriting(COMP, base({ leasingCompany: 'BCA Finance' })).decision).toBe('ACCEPT');
  });

  it('declines sums insured above Rp 3 miliar', () => {
    expect(evaluateUnderwriting(COMP, base({ sumInsured: 3_000_000_000 })).decision).toBe('ACCEPT');
    expect(evaluateUnderwriting(COMP, base({ sumInsured: 3_000_000_001 })).decision).toBe('DECLINE');
  });

  it('covers EVs with an info note', () => {
    const r = evaluateUnderwriting(COMP, base({ isEv: true }));
    expect(r.decision).toBe('ACCEPT');
    expect(r.findings.map(f => f.code)).toContain('EV_CLAUSES');
  });

  it('skips photo survey for brand new cars within 7 working days of BSTK', () => {
    const ok = evaluateUnderwriting(COMP, base({ year: 2026, isBrandNew: true, bstkDate: '2026-12-07' }));
    expect(ok.survey).toBe('NON_SURVEY');
    expect(ok.minPhotos).toBeNull();
    const late = evaluateUnderwriting(COMP, base({ year: 2026, isBrandNew: true, bstkDate: '2026-12-01' }));
    expect(late.survey).toBe('PHOTOS');
    expect(late.decision).toBe('ACCEPT');
    const future = evaluateUnderwriting(COMP, base({ year: 2026, isBrandNew: true, bstkDate: '2026-12-20' }));
    expect(future.decision).toBe('REFER');
  });

  it('treats products without rules as unconfigured accept', () => {
    const r = evaluateUnderwriting(null, base({ make: 'Mazda' }));
    expect(r.decision).toBe('ACCEPT');
    expect(r.unconfigured).toBe(true);
  });
});

describe('helpers', () => {
  it('counts working days after the start date', () => {
    expect(workingDaysBetween('2026-12-07', AS_OF)).toBe(5); // Tue..Fri + Mon
    expect(workingDaysBetween('2026-12-14', AS_OF)).toBe(0);
    expect(workingDaysBetween('2026-12-15', AS_OF)).toBe(-1);
    expect(Number.isNaN(workingDaysBetween('bad', AS_OF))).toBe(true);
  });

  it('supports flat loadings', () => {
    const rules = sanitizeUwRules({ version: 1, age_loadings: [{ vehicle_class: 'ALL', from_age: 6, to_age: 10, rate_pct: 5, per_year: false }] });
    expect(computeAgeLoadingPct(rules, 'PASSENGER', 8)).toBe(5);
    expect(computeAgeLoadingPct(rules, 'PASSENGER', 11)).toBe(0);
  });

  it('sanitizes untrusted rule JSON', () => {
    const r = sanitizeUwRules({
      version: 99,
      max_sum_insured: '-5',
      excluded_use_categories: ['RENTAL', 'DROP TABLE'],
      deductibles: [{ label: 'x', value: '' }, { label: 'Partial', value: 'Rp 300.000' }],
      evil: true,
    }) as unknown as Record<string, unknown>;
    expect(r.version).toBe(1);
    expect(r.max_sum_insured).toBe(0);
    expect(r.excluded_use_categories).toEqual(['RENTAL']);
    expect(r.deductibles).toEqual([{ label: 'Partial', value: 'Rp 300.000' }]);
    expect(r.evil).toBeUndefined();
    expect(sanitizeUwRules('not json')).toBeNull();
    expect(sanitizeUwRules(null)).toBeNull();
  });

  it('keeps the presets stable through sanitize', () => {
    expect(sanitizeUwRules(COMP)).toEqual(COMP);
    expect(sanitizeUwRules(TLO)).toEqual(TLO);
  });
});

describe('migration seed parity', () => {
  it('seeds exactly the OONA presets', () => {
    const sql = readFileSync(resolve(__dirname, '../../supabase/migrations/20261213_oona_underwriting_rules.sql'), 'utf8');
    expect(sql).toContain(`'${JSON.stringify(COMP).replace(/'/g, "''")}'::jsonb`);
    expect(sql).toContain(`'${JSON.stringify(TLO).replace(/'/g, "''")}'::jsonb`);
  });
});
