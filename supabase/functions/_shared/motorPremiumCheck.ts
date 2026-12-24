// motorPremiumCheck.ts — hitung ulang premi dasar kendaraan di server (SEC-07).
//
// Aplikasi mengirim base_premium. Server menghitungnya lagi dari tarif OJK
// aktif, harga pertanggungan, wilayah, loading usia dan masa pertanggungan:
//   - di bawah batas bawah OJK (di luar pembulatan)  → REJECT,
//   - berbeda dari hitungan server                   → REVIEW, disimpan di
//     vehicle_details.premium_check untuk staf,
//   - sama                                           → MATCH.
//
// Rumusnya sama dengan wizard: calcPremium (band MID) per tahun atas
// termSchedule, dibulatkan, lalu loading per tahun dibulatkan.
//
// Batasannya: harga pertanggungan dan premi perluasan tidak diperiksa di sini.

import {
  BUILTIN_RATE_SET, getBaseRateByBand, getVehicleCategory,
  type CoverageType, type OjkBand, type RateSet, type VehicleType, type Zone,
} from './ojk.ts';
import { termSchedule } from './policyTerm.ts';

/** Selisih pembulatan yang masih dianggap sama. Batas toleransi = keputusan owner. */
export const PREMIUM_ROUNDING_IDR = 10;

export interface PremiumCheckInput {
  vehicleType: unknown;
  coverageType: unknown;
  sumInsured: unknown;
  zone: unknown;
  province: unknown;
  basePremium: unknown;
  /** Dari aturan underwriting di server; null bila produk tidak punya aturan. */
  serverLoadingPct: number | null;
  clientLoadingPct: unknown;
  termYears: number;
  startISO: string;
}

export type PremiumCheckReason = 'BASE_DIFFERS' | 'BELOW_OJK_MINIMUM' | 'ZONE_DIFFERS' | 'ZONE_UNKNOWN';

export interface PremiumCheck {
  verdict: 'MATCH' | 'REVIEW' | 'REJECT';
  reasons: PremiumCheckReason[];
  submitted_base: number;
  expected_base: number | null;
  ojk_minimum: number | null;
  zone: number | null;
  loading_pct: number;
  term_years: number;
  rate_set_version: string;
}

const pct = (v: unknown): number => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };

/** null = bukan kendaraan bertarif OJK (perjalanan, PA, dan lain-lain). */
export function checkMotorPremium(rs: RateSet, i: PremiumCheckInput): PremiumCheck | null {
  const vehicleType = String(i.vehicleType ?? '') as VehicleType;
  const coverage = String(i.coverageType ?? '') as CoverageType;
  if (!['CAR', 'MOTORCYCLE'].includes(vehicleType) || !['COMPREHENSIVE', 'TLO'].includes(coverage)) return null;

  const base = Math.round(Number(i.basePremium));
  const sumInsured = Number(i.sumInsured);
  // Wilayah mengikuti provinsi bila dikenal; angka zona dari aplikasi hanya
  // cadangan (wizard nasabah menyimpan nama daerah untuk plat tak dikenal).
  const province = String(i.province ?? '');
  const known = Object.hasOwn(rs.provinceZones, province) ? rs.provinceZones[province] : null;
  const claimed = [1, 2, 3].includes(Number(i.zone)) ? Number(i.zone) as Zone : null;
  const zone = known ?? claimed;
  const loading = i.serverLoadingPct ?? pct(i.clientLoadingPct);
  const out: PremiumCheck = {
    verdict: 'MATCH', reasons: [], submitted_base: base, expected_base: null, ojk_minimum: null,
    zone, loading_pct: loading, term_years: i.termYears, rate_set_version: rs.version,
  };
  if (zone === null) return { ...out, verdict: 'REVIEW', reasons: ['ZONE_UNKNOWN'] };

  const total = (band: OjkBand, loadingPct: number) => termSchedule(i.startISO, i.termYears, sumInsured).reduce((sum, y) => {
    const category = vehicleType === 'CAR' ? getVehicleCategory(rs, y.sumInsured) : 1;
    const premium = Math.round(y.sumInsured * getBaseRateByBand(rs, vehicleType, coverage, zone, category, band));
    return sum + premium + Math.round(premium * loadingPct / 100);
  }, 0);
  out.expected_base = total('MID', loading);
  // Loading adalah aturan tiap asuransi, bukan OJK, jadi tidak ikut batas bawah.
  out.ojk_minimum = total('MIN', 0);

  if (known !== null && claimed !== null && known !== claimed) out.reasons.push('ZONE_DIFFERS');
  if (Math.abs(base - out.expected_base) > PREMIUM_ROUNDING_IDR) out.reasons.push('BASE_DIFFERS');
  if (base < out.ojk_minimum - PREMIUM_ROUNDING_IDR) out.reasons.push('BELOW_OJK_MINIMUM');
  if (out.reasons.length) out.verdict = 'REVIEW';
  // Tarif cadangan bawaan berarti tarif aktif tidak terbaca: jangan menolak
  // order dengan angka yang belum tentu berlaku.
  if (out.reasons.includes('BELOW_OJK_MINIMUM') && rs !== BUILTIN_RATE_SET) out.verdict = 'REJECT';
  return out;
}
