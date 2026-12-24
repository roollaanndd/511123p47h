// Dari hasil baca STNK ke isian kendaraan di Agent App (v2.79.0).
//
// Dipakai Jual polis, Hitung cepat, dan Penawaran, supaya mobil yang sama
// selalu mendapat nilai yang sama. Modul murni: tanpa jaringan dan tanpa UI.
import type { StnkOcrResult } from './stnkOcr';
import type { StnkVehicleKind } from './stnkFields';
import { tidyPlate } from './stnkFields';
import { getMarketValueForMotoYear, getMarketValueForYear } from './vehicleDatabase';
import {
  confidentMatch, matchMotoFromStnk, matchVehicleFromStnk, provinceFromPlate,
  type VehicleMatchCandidate, type VehicleMatchResult,
} from './quickQuote';

type StnkRead = Pick<StnkOcrResult, 'brand' | 'model' | 'variant' | 'year' | 'plate' | 'region' | 'color' | 'vin' | 'engineNo'>
  & Partial<Pick<StnkOcrResult, 'modelRead' | 'kind' | 'cylinderCc' | 'ownerName'>>;

export interface StnkVehicle {
  kind: StnkVehicleKind;
  /** Jenis dari STNK berbeda dengan menu yang dibuka mitra. */
  kindSwitched: boolean;
  make: string;
  /** Kosong bila tipenya belum pasti; mitra memilih dari `candidates`. */
  model: string;
  /** 0 bila tahun tidak terbaca. Tidak pernah diisi tahun ini diam-diam. */
  year: number;
  plate: string;
  plateCode: string;
  plateNum: string;
  plateSuffix: string;
  province: string;
  color: string;
  chassis: string;
  engine: string;
  match: VehicleMatchResult;
  candidates: VehicleMatchCandidate[];
}

/** Kemiripan di bawah ini tidak membantu mitra memilih, jadi tidak ditawarkan. */
const WORTH_SHOWING = 0.45;

/**
 * Nilai pasar menurut merek, tipe, DAN tahun. Tanpa tahun hasilnya null:
 * nilai mobil baru tidak boleh dipakai untuk mobil lama (premi dan nilai
 * pertanggungannya ikut salah).
 */
export function vehicleValue(kind: StnkVehicleKind, make: string, model: string, year: number): number | null {
  if (!make || !model || !(year >= 1980)) return null;
  const value = kind === 'CAR' ? getMarketValueForYear(make, model, year) : getMarketValueForMotoYear(make, model, year);
  return value && value > 0 ? value : null;
}

export function vehicleFromStnk(read: StnkRead, opened: StnkVehicleKind, provinces: readonly string[]): StnkVehicle {
  const kind = read.kind ?? opened;
  const input = {
    brand: read.brand,
    // Tipe asli dari STNK, bukan tebakan pertama dari daftar model.
    model: read.modelRead ?? read.model,
    variant: read.variant,
    cylinderCc: read.cylinderCc,
    year: read.year,
  };
  const match = kind === 'CAR' ? matchVehicleFromStnk(input) : matchMotoFromStnk(input);
  const sure = confidentMatch(match);
  const candidates = match.candidates.filter(c => c.score >= WORTH_SHOWING);
  const plate = tidyPlate(read.plate) ?? '';
  const [plateCode = '', plateNum = '', plateSuffix = ''] = plate.split(' ');
  const region = read.region && provinces.includes(read.region) ? read.region : null;
  const province = provinceFromPlate(plate, region);
  return {
    kind,
    kindSwitched: kind !== opened,
    make: match.brand ?? '',
    // Tipe yang tidak ada di daftar harga tetap ditulis apa adanya.
    model: sure?.model ?? (candidates.length === 0 ? (read.modelRead ?? read.model ?? '').trim() : ''),
    year: read.year ?? 0,
    plate, plateCode, plateNum, plateSuffix,
    province: provinces.includes(province) ? province : '',
    color: read.color ?? '',
    chassis: read.vin ?? '',
    engine: read.engineNo ?? '',
    match,
    candidates: sure && candidates.length === 1 ? [] : candidates,
  };
}

/** Isian penentu harga yang masih kosong, dengan kata yang dibaca mitra. */
export function missingVehicleFields(v: { make: string; model: string; year: number; province: string; sumInsured: number }, kind: StnkVehicleKind = 'CAR'): string[] {
  return [
    !v.make && 'merek',
    !v.model && 'tipe',
    !(v.year >= 1980) && 'tahun',
    !v.province && 'wilayah',
    !(v.sumInsured > 0) && (kind === 'CAR' ? 'nilai mobil' : 'nilai motor'),
  ].filter((x): x is string => Boolean(x));
}

/** ["merek","tahun","wilayah"] menjadi "merek, tahun, dan wilayah". */
export function listWords(words: string[]): string {
  if (words.length <= 1) return words[0] ?? '';
  if (words.length === 2) return `${words[0]} dan ${words[1]}`;
  return `${words.slice(0, -1).join(', ')}, dan ${words[words.length - 1]}`;
}
