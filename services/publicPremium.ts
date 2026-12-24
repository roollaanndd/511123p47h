// Satu sumber hitungan untuk dua kalkulator publik (widget beranda dan
// /kalkulator). Keduanya memakai tarif dan pembagian wilayah di ojkRates.ts,
// yang juga dipakai mesin premi, jadi mobil yang sama selalu dapat angka sama.
//
// Dasar yang dipakai: nilai tengah antara batas bawah dan batas atas tarif OJK.
// Sebut dasar itu di layar; jangan menulis "tarif resmi" tanpa keterangan.

import { useSyncExternalStore } from 'react';
import {
  getBaseRateByBand, getOjkRatesVersion, getVehicleCategory, subscribeOjkRates,
  type CoverageType, type OjkBand, type Zone,
} from './ojkRates';

export const PUBLIC_RATE_BAND: OjkBand = 'MID';

export const PUBLIC_BASIS_LABEL = {
  id: 'Dihitung dari nilai tengah tarif OJK',
  en: 'Based on the midpoint of the OJK rate range',
} as const;

export const PUBLIC_BASIS_NOTE = {
  id: 'OJK menetapkan batas bawah dan batas atas (SE OJK No.6/SEOJK.05/2017). Angka ini memakai nilai tengahnya, belum termasuk perluasan jaminan, biaya polis dan materai. Premi akhir ditentukan perusahaan asuransi.',
  en: 'OJK sets a lower and an upper limit (SE OJK No.6/SEOJK.05/2017). This figure uses the midpoint and excludes coverage extensions, policy fee and stamp duty. The insurer sets the final premium.',
} as const;

export interface PublicZone { zone: Zone; label: string; labelEn: string; desc: string; descEn: string }

/** Penjelasan wilayah; uji memastikan tiap daerah cocok dengan PROVINCE_ZONES. */
export const PUBLIC_ZONES: readonly PublicZone[] = [
  { zone: 1, label: 'Wilayah 1', labelEn: 'Region 1', desc: 'Sumatera, Kepulauan Riau, Bangka Belitung', descEn: 'Sumatra, Riau Islands, Bangka Belitung' },
  { zone: 2, label: 'Wilayah 2', labelEn: 'Region 2', desc: 'Jakarta, Banten, Jawa Barat', descEn: 'Jakarta, Banten, West Java' },
  { zone: 3, label: 'Wilayah 3', labelEn: 'Region 3', desc: 'Jateng, DIY, Jatim, Bali, NTB, NTT, Kalimantan, Sulawesi, Maluku, Papua', descEn: 'Central Java, Yogyakarta, East Java, Bali, Nusa Tenggara, Kalimantan, Sulawesi, Maluku, Papua' },
];

export interface PublicEstimate { ratePct: number; annual: number; monthly: number }

export function publicPremiumEstimate(input: { hargaJuta: number; zone: Zone; coverage: CoverageType }): PublicEstimate {
  const sumInsured = Math.max(0, input.hargaJuta) * 1_000_000;
  const rate = getBaseRateByBand('CAR', input.coverage, input.zone, getVehicleCategory(sumInsured), PUBLIC_RATE_BAND);
  const annual = Math.round(sumInsured * rate);
  return { ratePct: rate * 100, annual, monthly: Math.round(annual / 12) };
}

export const formatPublicRate = (ratePct: number): string =>
  `${ratePct.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 3 })}%`;

/** Hitungan ikut diperbarui saat tabel tarif aktif dari server selesai dimuat. */
export function usePublicPremium(input: { hargaJuta: number; zone: Zone; coverage: CoverageType }): PublicEstimate {
  useSyncExternalStore(subscribeOjkRates, getOjkRatesVersion, getOjkRatesVersion);
  return publicPremiumEstimate(input);
}
