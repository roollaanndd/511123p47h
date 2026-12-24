// motorPremiumCheck.ts — hitung ulang premi dasar kendaraan di server (SEC-07).
//
// Aplikasi mengirim base_premium. Server menghitungnya lagi dari tarif OJK
// aktif, harga pertanggungan, wilayah, loading usia dan masa pertanggungan:
//   - di bawah batas bawah OJK (di luar pembulatan)  → REJECT,
//   - berbeda dari hitungan server, atau provinsinya tidak dikenal
//     (ZONE_UNKNOWN)                                 → REVIEW, disimpan di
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

const tidy = (v: unknown) => String(v ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

/** Zona OJK sebuah provinsi, tanpa peduli spasi berlebih dan huruf besar. null = tidak dikenal. */
function provinceZone(rs: RateSet, province: unknown): Zone | null {
  const wanted = tidy(province);
  if (!wanted) return null;
  return Object.entries(rs.provinceZones).find(([name]) => tidy(name) === wanted)?.[1] ?? null;
}

/** null = bukan kendaraan bertarif OJK (perjalanan, PA, dan lain-lain). */
export function checkMotorPremium(rs: RateSet, i: PremiumCheckInput): PremiumCheck | null {
  const vehicleType = String(i.vehicleType ?? '') as VehicleType;
  const coverage = String(i.coverageType ?? '') as CoverageType;
  if (!['CAR', 'MOTORCYCLE'].includes(vehicleType) || !['COMPREHENSIVE', 'TLO'].includes(coverage)) return null;

  const base = Math.round(Number(i.basePremium));
  const sumInsured = Number(i.sumInsured);
  // Wilayah mengikuti provinsi bila dikenal. Bila tidak (wizard nasabah
  // menyimpan "Region Lainnya" untuk plat tak dikenal), angka zona dari aplikasi
  // dipakai menghitung, tetapi order selalu ditandai ZONE_UNKNOWN.
  const known = provinceZone(rs, i.province);
  const claimed = [1, 2, 3].includes(Number(i.zone)) ? Number(i.zone) as Zone : null;
  const zone = known ?? claimed;
  const loading = i.serverLoadingPct ?? pct(i.clientLoadingPct);
  const out: PremiumCheck = {
    verdict: 'MATCH', reasons: [], submitted_base: base, expected_base: null, ojk_minimum: null,
    zone, loading_pct: loading, term_years: i.termYears, rate_set_version: rs.version,
  };

  const total = (z: Zone, band: OjkBand, loadingPct: number) => termSchedule(i.startISO, i.termYears, sumInsured).reduce((sum, y) => {
    const category = vehicleType === 'CAR' ? getVehicleCategory(rs, y.sumInsured) : 1;
    const premium = Math.round(y.sumInsured * getBaseRateByBand(rs, vehicleType, coverage, z, category, band));
    return sum + premium + Math.round(premium * loadingPct / 100);
  }, 0);
  if (zone !== null) out.expected_base = total(zone, 'MID', loading);
  // Loading adalah aturan tiap asuransi, bukan OJK, jadi tidak ikut batas bawah.
  // Wilayah tidak dikenal: batas bawah termurah dari semua zona, supaya zona yang
  // belum pasti tidak pernah menjadi alasan penolakan.
  out.ojk_minimum = known !== null ? total(known, 'MIN', 0)
    : Math.min(...([1, 2, 3] as Zone[]).map((z) => total(z, 'MIN', 0)));

  if (known === null) out.reasons.push('ZONE_UNKNOWN');
  if (known !== null && claimed !== null && known !== claimed) out.reasons.push('ZONE_DIFFERS');
  if (out.expected_base !== null && Math.abs(base - out.expected_base) > PREMIUM_ROUNDING_IDR) out.reasons.push('BASE_DIFFERS');
  if (base < out.ojk_minimum - PREMIUM_ROUNDING_IDR) out.reasons.push('BELOW_OJK_MINIMUM');
  if (out.reasons.length) out.verdict = 'REVIEW';
  // Tarif cadangan bawaan berarti tarif aktif tidak terbaca: jangan menolak
  // order dengan angka yang belum tentu berlaku.
  if (out.reasons.includes('BELOW_OJK_MINIMUM') && rs !== BUILTIN_RATE_SET) out.verdict = 'REJECT';
  return out;
}
