import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  MULTI_YEAR_MAX_YEARS,
  addMonthsISO,
  allowedTermYears,
  isMultiYearEligible,
  maxTermMonths,
  needsMultiYearSubmission,
  normalizeTermYears,
  policyEndISO,
  termMonthsError,
  termSchedule,
  termYearsError,
  toIsoDate,
} from '../../supabase/functions/_shared/policyTerm';
import { combineTermBreakdowns } from '../policyTermPricing';
import { applyUwLoading } from '../purchaseEligibility';
import { calcPremium } from '../ojkRates';
import { buildPremiumLines } from '../premiumLines';

const oonaNew = { insurerCode: 'OONA', vehicleType: 'CAR', isBrandNew: true };

describe('policyTerm — aturan masa pertanggungan (owner 18 Des 2026)', () => {
  it('mobil baru + OONA boleh 1-3 tahun', () => {
    expect(isMultiYearEligible(oonaNew)).toBe(true);
    expect(allowedTermYears(oonaNew)).toEqual([1, 2, 3]);
    expect(maxTermMonths(oonaNew)).toBe(36);
    expect(termYearsError(3, oonaNew)).toBeNull();
  });

  it('nama asuransi dipakai bila kode kosong', () => {
    expect(isMultiYearEligible({ insurerName: 'OONA Insurance', vehicleType: 'CAR', isBrandNew: true })).toBe(true);
    expect(isMultiYearEligible({ insurerName: 'Zoona Insurance', vehicleType: 'CAR', isBrandNew: true })).toBe(false);
  });

  it('asuransi lain, mobil bekas, motor dan produk lain hanya 1 tahun', () => {
    for (const ctx of [
      { insurerCode: 'SOMPO', vehicleType: 'CAR', isBrandNew: true },
      { insurerCode: 'OONA', vehicleType: 'CAR', isBrandNew: false },
      { insurerCode: 'OONA', vehicleType: 'MOTORCYCLE', isBrandNew: true },
      { insurerCode: 'OONA', vehicleType: null, isBrandNew: true },
    ]) {
      expect(allowedTermYears(ctx)).toEqual([1]);
      expect(termYearsError(2, ctx)).toMatch(/hanya untuk mobil baru dengan asuransi OONA/);
      expect(termYearsError(1, ctx)).toBeNull();
      expect(termMonthsError(12, ctx)).toBeNull();
      expect(termMonthsError(6, ctx)).toBeNull();
      expect(termMonthsError(18, ctx)).toMatch(/12 bulan/);
    }
  });

  it('tenor B2B lebih dari 36 bulan ditolak walau OONA mobil baru', () => {
    expect(termMonthsError(36, oonaNew)).toBeNull();
    expect(termMonthsError(48, oonaNew)).toMatch(/36 bulan/);
  });

  it('masa pertanggungan di luar 1..3 tidak valid', () => {
    expect(normalizeTermYears(undefined)).toBe(1);
    expect(normalizeTermYears('2')).toBe(2);
    expect(normalizeTermYears(0)).toBeNull();
    expect(normalizeTermYears(4)).toBeNull();
    expect(normalizeTermYears(1.5)).toBeNull();
  });

  it('tanggal akhir: tanggal yang sama N tahun kemudian, 29 Feb jadi 28 Feb', () => {
    expect(policyEndISO('2026-12-18')).toBe('2027-12-18');
    expect(policyEndISO('2026-12-18', 3)).toBe('2029-12-18');
    expect(policyEndISO('2028-02-29', 1)).toBe('2029-02-28');
    expect(addMonthsISO('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonthsISO('2026-12-18', 6)).toBe('2027-06-18');
  });

  it('timestamp ISO dari wizard lama dibaca sebagai tanggal', () => {
    expect(toIsoDate('2026-12-18T01:02:03.000Z')).toBe('2026-12-18');
    expect(toIsoDate('2026-12-18')).toBe('2026-12-18');
    expect(toIsoDate('18/12/2026')).toBeNull();
    expect(toIsoDate(null)).toBeNull();
  });

  it('jadwal multi-tahun: nilai pertanggungan turun 10% per tahun', () => {
    const s = termSchedule('2026-12-18', 3, 300_000_000);
    expect(s.map(r => r.sumInsured)).toEqual([300_000_000, 270_000_000, 243_000_000]);
    expect(s[2]).toMatchObject({ start: '2028-12-18', end: '2029-12-18' });
  });
});

describe('policyTerm — B2B (owner 18 Des 2026: OONA & Intra Asia, Zurich lewat Pengajuan)', () => {
  const b2b = (insurerCode: string, isBrandNew = true) => ({ insurerCode, vehicleType: 'CAR', isBrandNew, channel: 'B2B' as const });

  it('OONA dan Intra Asia boleh sampai 36 bulan untuk mobil baru', () => {
    expect(maxTermMonths(b2b('OONA'))).toBe(36);
    expect(maxTermMonths(b2b('intra'))).toBe(36);
    expect(termMonthsError(36, b2b('intra'))).toBeNull();
    expect(isMultiYearEligible({ insurerName: 'Intra Asia', vehicleType: 'CAR', isBrandNew: true, channel: 'B2B' })).toBe(true);
  });

  it('Intra Asia tetap 1 tahun di Agent App dan wizard nasabah', () => {
    expect(allowedTermYears({ insurerCode: 'intra', vehicleType: 'CAR', isBrandNew: true })).toEqual([1]);
  });

  it('Zurich multi-tahun ditolak dengan arahan ke Pengajuan', () => {
    for (const code of ['ZAI', 'zurich']) {
      expect(maxTermMonths(b2b(code))).toBe(12);
      expect(needsMultiYearSubmission(b2b(code))).toBe(true);
      expect(termMonthsError(24, b2b(code))).toMatch(/Pengajuan/);
    }
    expect(termMonthsError(48, b2b('ZAI'))).not.toMatch(/Pengajuan/);
  });

  it('mobil bekas dan asuransi lain tetap 12 bulan', () => {
    expect(termMonthsError(24, b2b('OONA', false))).toMatch(/OONA atau Intra Asia/);
    expect(termMonthsError(24, b2b('sompo'))).toMatch(/OONA atau Intra Asia/);
    expect(needsMultiYearSubmission(b2b('ZAI', false))).toBe(false);
  });
});

describe('premi multi-tahun', () => {
  const addons = { flood: true, earthquake: false, riot: false, terrorism: false, tplLimit: 10_000_000, paDriver: true, paPassengerSeats: 0 };

  it('premi tiap tahun dijumlahkan, biaya polis dan materai sekali', () => {
    const years = termSchedule('2026-12-18', 3, 300_000_000)
      .map(y => applyUwLoading(calcPremium('CAR', 'COMPREHENSIVE', y.sumInsured, 2, addons), 0));
    const combined = combineTermBreakdowns(years);
    const sumBase = years.reduce((a, y) => a + y.basePremium, 0);
    const sumAddon = years.reduce((a, y) => a + y.addonPremium, 0);
    expect(combined.basePremium).toBe(sumBase);
    expect(combined.addonPremium).toBe(sumAddon);
    expect(combined.addonsDetail.tpl).toBe(years[0].addonsDetail.tpl * 3);
    expect(combined.adminFee).toBe(years[0].adminFee);
    expect(combined.total).toBe(sumBase + sumAddon + years[0].adminFee + years[0].stampDuty);
    expect(combined.sumInsured).toBe(300_000_000);
  });

  it('satu tahun tidak berubah', () => {
    const one = applyUwLoading(calcPremium('CAR', 'TLO', 200_000_000, 1, addons), 0);
    expect(combineTermBreakdowns([one])).toBe(one);
  });

  it('rincian premi menyebut jumlah tahun', () => {
    const { lines } = buildPremiumLines({
      sumInsured: 300_000_000, coverage: 'COMPREHENSIVE', baseRate: 0.0261, basePremium: 1, adminFee: 0, stampDuty: 0, termYears: 3,
    });
    expect(lines[0].note).toMatch(/jumlah 3 tahun/);
  });
});

import { periodMonths, periodLengthLabel, periodPhase } from '../../components/shared/PolicyPeriodSummary';

describe('PolicyPeriodSummary helpers', () => {
  it('lama periode dari tanggal', () => {
    expect(periodMonths('2026-12-18', '2027-12-18')).toBe(12);
    expect(periodMonths('2026-12-18', '2029-12-18')).toBe(36);
    expect(periodMonths('2027-01-31', '2027-07-31')).toBe(6);
    expect(periodMonths('2028-02-29', '2029-02-28')).toBe(12);
    expect(periodLengthLabel(36)).toBe('3 tahun');
    expect(periodLengthLabel(18)).toBe('18 bulan');
  });

  it('status periode', () => {
    const now = new Date(2026, 11, 18);
    expect(periodPhase('2026-12-20', '2027-12-20', 'ID', now).key).toBe('upcoming');
    expect(periodPhase('2026-12-18', '2027-12-18', 'ID', now).label).toBe('Berlaku, sisa 365 hari');
    expect(periodPhase('2025-12-01', '2026-12-01', 'ID', now).key).toBe('ended');
  });
});

describe('teks FAQ B2B', () => {
  it('menyebut batas masa pertanggungan yang sama dengan aturan server', () => {
    const src = readFileSync(join(process.cwd(), 'components/b2b/B2BFaq.tsx'), 'utf8');
    expect(src).not.toMatch(/6 tahun|6 years/);
    expect(src).toContain(`sampai ${MULTI_YEAR_MAX_YEARS} tahun dengan OONA atau Intra Asia`);
  });
});
