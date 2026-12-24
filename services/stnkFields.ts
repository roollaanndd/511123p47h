// Isian STNK yang dibaca AI, dirapikan dengan aturan tetap (v2.79.0).
//
// Modul murni: tanpa jaringan dan tanpa UI, supaya semua portal yang memakai
// services/stnkOcr.ts mendapat aturan yang sama dan aturannya bisa diuji.
//
// Prinsipnya satu: yang tidak terbaca tetap kosong. Sebelumnya merek kosong
// menjadi merek pertama di daftar, dan tahun kosong menjadi tahun ini, sehingga
// premi dihitung dari data yang tidak pernah ada di STNK.
import { MOTORCYCLE_DATABASE, MOTO_BRANDS, VEHICLE_BRANDS, VEHICLE_DATABASE } from './vehicleDatabase';

export type StnkVehicleKind = 'CAR' | 'MOTORCYCLE';

/** "B1234SPT", "b 1234-spt" dan "B.1234.SPT" menjadi "B 1234 SPT". Selain itu null. */
export function tidyPlate(raw: string | null | undefined): string | null {
  const m = (raw ?? '').trim().toUpperCase().match(/^([A-Z]{1,2})[\s.\-_]*(\d{1,4})[\s.\-_]*([A-Z]{1,3})$/);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : null;
}

/**
 * Tahun pembuatan. STNK sering menulis "2019 / 2019" (pembuatan / perakitan),
 * dan huruf O kadang terbaca sebagai angka nol. Di luar 1980 sampai tahun depan
 * dianggap tidak terbaca.
 */
export function readYear(raw: string | number | null | undefined, now = new Date()): number | null {
  const text = String(raw ?? '').toUpperCase();
  // Tanpa huruf lain selain O, "2O19" pasti angka; "OKT 2019" dibiarkan.
  const digits = /^[\dO\s/.\-]+$/.test(text) ? text.replace(/O/g, '0') : text;
  for (const part of digits.split(/\D+/)) {
    const year = part.length === 4 ? Number(part) : 0;
    if (year >= 1980 && year <= now.getFullYear() + 1) return year;
  }
  return null;
}

function brandIn(list: string[], raw: string | null | undefined): string | null {
  const text = (raw ?? '').trim().toUpperCase();
  // Satu huruf cocok dengan hampir semua merek, jadi dianggap tidak terbaca.
  if (text.length < 2) return null;
  const exact = list.find(b => b.toUpperCase() === text);
  if (exact) return exact;
  // "TOYOTA ASTRA" memuat "Toyota"; "MERCEDES" termuat di "Mercedes-Benz".
  return list
    .filter(b => text.includes(b.toUpperCase()) || (text.length >= 3 && b.toUpperCase().includes(text)))
    .sort((a, b) => b.length - a.length)[0] ?? null;
}

export const carBrandFrom = (raw: string | null | undefined): string | null => brandIn(VEHICLE_BRANDS, raw);
export const motoBrandFrom = (raw: string | null | undefined): string | null => brandIn(MOTO_BRANDS, raw);

const firstWord = (text: string): string => text.toUpperCase().split(/[^A-Z0-9-]+/).filter(Boolean)[0] ?? '';

/**
 * STNK ini milik mobil atau motor? Dipakai agar STNK motor yang difoto dari
 * menu Mobil tidak dijual sebagai mobil. null berarti tidak bisa dipastikan,
 * dan pilihan mitra yang berlaku.
 */
export function vehicleKindFrom(fields: {
  brand?: string | null; model?: string | null; chassisType?: string | null; cylinderCc?: number | null;
}): StnkVehicleKind | null {
  const body = (fields.chassisType ?? '').toUpperCase();
  if (/SEPEDA MOTOR|SPD\.? ?MOTOR|SCOOTER|SKUTER|RODA ?(2|DUA)|\bR ?2\b/.test(body)) return 'MOTORCYCLE';
  if (/MINIBUS|MICRO ?BUS|SEDAN|JEEP|\bJIP\b|\bMPV\b|\bSUV\b|HATCHBACK|PICK ?UP|TRUCK|TRUK|MOBIL|\bBUS\b|RODA ?(4|EMPAT)/.test(body)) return 'CAR';

  const car = carBrandFrom(fields.brand);
  const moto = motoBrandFrom(fields.brand);
  if (moto && !car) return 'MOTORCYCLE';
  if (car && !moto) return 'CAR';

  // Honda dan Suzuki membuat keduanya: nama tipe yang membedakan.
  const word = firstWord(fields.model ?? '');
  if (moto && word.length >= 3) {
    if (MOTORCYCLE_DATABASE[moto]?.models.some(m => firstWord(m.model) === word)) return 'MOTORCYCLE';
    if (car && VEHICLE_DATABASE[car]?.models.some(m => m.model.toUpperCase().split(/\s+/).includes(word))) return 'CAR';
  }
  const cc = Number(fields.cylinderCc);
  if (Number.isFinite(cc) && cc >= 50 && cc < 600) return 'MOTORCYCLE';
  if (Number.isFinite(cc) && cc >= 900) return moto && !car ? 'MOTORCYCLE' : 'CAR';
  return null;
}
