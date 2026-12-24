// @vitest-environment node
// SEC-07: server menghitung ulang premi dasar. Order dari rumus wizard sendiri
// tidak boleh pernah ditandai.
import { describe, expect, it } from 'vitest';
import { checkMotorPremium, type PremiumCheckInput } from '../../supabase/functions/_shared/motorPremiumCheck';
import { BUILTIN_RATE_SET, type RateSet } from '../../supabase/functions/_shared/ojk';
import { termSchedule } from '../../supabase/functions/_shared/policyTerm';
import { calcPremium, getZone, PROVINCES, type CoverageType, type VehicleType, type Zone } from '../ojkRates';
import { applyUwLoading } from '../purchaseEligibility';
import { combineTermBreakdowns } from '../policyTermPricing';

/** Tarif aktif dari database (objek baru, isinya sama dengan bawaan). */
const ACTIVE: RateSet = { ...BUILTIN_RATE_SET, version: 'aktif' };
const NO_ADDONS = { flood: false, earthquake: false, riot: false, terrorism: false, tplLimit: 0, paDriver: false, paPassengerSeats: 0 };
const START = '2026-12-24';

/** Premi dasar seperti dihitung wizard agen dan nasabah. */
function wizardBase(v: VehicleType, c: CoverageType, si: number, zone: Zone, loading: number, years: number): number {
  return combineTermBreakdowns(termSchedule(START, years, si)
    .map((y) => applyUwLoading(calcPremium(v, c, y.sumInsured, zone, NO_ADDONS), loading))).basePremium;
}
const input = (o: Partial<PremiumCheckInput>): PremiumCheckInput => ({
  vehicleType: 'CAR', coverageType: 'COMPREHENSIVE', sumInsured: 300_000_000, zone: 2, province: 'DKI Jakarta',
  basePremium: wizardBase('CAR', 'COMPREHENSIVE', 300_000_000, 2, 0, 1),
  serverLoadingPct: 0, clientLoadingPct: 0, termYears: 1, startISO: START, ...o,
});
const check = (o: Partial<PremiumCheckInput> = {}, rs = ACTIVE) => checkMotorPremium(rs, input(o))!;

describe('order sah tidak pernah ditandai', () => {
  it('semua provinsi, jaminan, kategori harga, loading dan masa pertanggungan', () => {
    let n = 0;
    for (const vehicleType of ['CAR', 'MOTORCYCLE'] as const) {
      for (const coverageType of ['COMPREHENSIVE', 'TLO'] as const) {
        for (const province of PROVINCES) {
          const zone = getZone(province);
          for (const sumInsured of [17_333_333, 124_999_999, 125_000_000, 125_000_001, 231_456_789, 400_000_000, 799_999_999, 1_250_000_000]) {
            for (const loading of [0, 5, 10, 12.5, 25]) {
              for (const termYears of vehicleType === 'CAR' ? [1, 2, 3] : [1]) {
                const basePremium = wizardBase(vehicleType, coverageType, sumInsured, zone, loading, termYears);
                const r = check({ vehicleType, coverageType, province, zone, sumInsured, serverLoadingPct: loading, termYears, basePremium });
                if (r.verdict !== 'MATCH') throw new Error(JSON.stringify({ province, sumInsured, loading, termYears, r }));
                n++;
              }
            }
          }
        }
      }
    }
    expect(n).toBeGreaterThan(12_000);
  });

  it('spasi dan huruf besar di nama provinsi tidak mengubah hasil', () => {
    for (const province of ['DKI Jakarta ', '  dki   jakarta']) expect(check({ province })).toMatchObject({ verdict: 'MATCH', zone: 2 });
  });

  it('produk tanpa aturan underwriting memakai loading dari aplikasi', () => {
    expect(check({ serverLoadingPct: null, clientLoadingPct: 10, basePremium: wizardBase('CAR', 'COMPREHENSIVE', 300_000_000, 2, 10, 1) }).verdict).toBe('MATCH');
  });

  it('produk bukan kendaraan tidak diperiksa', () => {
    expect(checkMotorPremium(ACTIVE, input({ vehicleType: null, coverageType: 'TRAVEL' }))).toBeNull();
    expect(checkMotorPremium(ACTIVE, input({ coverageType: 'PA' }))).toBeNull();
  });
});

describe('premi yang diubah', () => {
  it('di bawah batas bawah OJK ditolak; tepat di batas bawah hanya ditandai', () => {
    const minimum = 300_000_000 * 0.0208;
    expect(check({ basePremium: 1 }).verdict).toBe('REJECT');
    expect(check({ basePremium: minimum - 11 })).toMatchObject({ verdict: 'REJECT', ojk_minimum: minimum });
    expect(check({ basePremium: minimum - 10 }).verdict).toBe('REVIEW');
    expect(check({ basePremium: minimum }).verdict).toBe('REVIEW');
  });

  it('selisih kecil atau terlalu mahal ditandai untuk staf, tidak ditolak', () => {
    const base = input({}).basePremium as number;
    expect(check({ basePremium: base + 10 }).verdict).toBe('MATCH');
    expect(check({ basePremium: base + 11 })).toMatchObject({ verdict: 'REVIEW', reasons: ['BASE_DIFFERS'], expected_base: base });
    expect(check({ basePremium: base * 2 }).verdict).toBe('REVIEW');
  });

  it('loading yang dihilangkan ketahuan', () => {
    expect(check({ serverLoadingPct: 10, clientLoadingPct: 0 }).verdict).toBe('REVIEW');
  });

  it('zona murah untuk provinsi mahal ketahuan', () => {
    const r = check({ province: 'Aceh', zone: 3, sumInsured: 100_000_000, basePremium: wizardBase('CAR', 'COMPREHENSIVE', 100_000_000, 3, 0, 1) });
    expect(r.verdict).toBe('REJECT');
    expect(r.reasons).toContain('ZONE_DIFFERS');
    expect(r.zone).toBe(1);
  });

  it('premi satu tahun untuk polis tiga tahun ditolak', () => {
    expect(check({ termYears: 3 }).verdict).toBe('REJECT');
  });

  it('tarif aktif tidak terbaca: ditandai, tidak ditolak dengan tarif cadangan', () => {
    expect(check({ basePremium: 1 }, BUILTIN_RATE_SET).verdict).toBe('REVIEW');
  });

  it('spasi di belakang provinsi mahal tidak melewati pemeriksaan', () => {
    const r = check({ province: 'Aceh ', zone: 3, sumInsured: 100_000_000, basePremium: 2_660_000 });
    expect(r).toMatchObject({ verdict: 'REJECT', zone: 1, ojk_minimum: 3_820_000 });
  });
});

describe('wilayah tidak dikenal', () => {
  it.each(['Region Lainnya', '', null, 'constructor'])('%s: selalu ditandai, tidak pernah lolos diam-diam atau ditolak karena zona', (province) => {
    for (const zone of [1, 2, 3] as Zone[]) {
      expect(check({ province, zone, basePremium: wizardBase('CAR', 'COMPREHENSIVE', 300_000_000, zone, 0, 1) }))
        .toMatchObject({ verdict: 'REVIEW', reasons: ['ZONE_UNKNOWN'], zone });
    }
    expect(check({ province, zone: null })).toMatchObject({ verdict: 'REVIEW', reasons: ['ZONE_UNKNOWN'], expected_base: null });
  });

  it('premi di bawah batas bawah semua zona tetap ditolak: provinsi asal-asalan bukan jalan keluar', () => {
    expect(check({ province: 'asal', zone: 3, basePremium: 1 }).verdict).toBe('REJECT');
  });
});
