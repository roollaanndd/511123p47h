// ojkRateSet.ts: bentuk satu baris sp_ojk_rate_sets. Satu kolom per tabel tarif,
// sama dengan yang dibaca loadRateSet() (_shared/ojk.ts) dan applyOjkRateSet()
// (services/ojkRates.ts). Tidak mengimpor apa pun supaya bisa diuji di Vitest.

type Json = Record<string, unknown>;

const CATEGORIES = ['1', '2', '3', '4', '5'];
const ZONES = ['1', '2', '3'];
const CAR_TABLES = ['car_comp_min', 'car_comp_mid', 'car_comp_max', 'car_tlo_min', 'car_tlo_mid', 'car_tlo_max'];
const MOTO_RATES = ['moto_comp_min', 'moto_comp_mid', 'moto_comp_max'];
const MOTO_ZONE_TABLES = ['moto_tlo_min', 'moto_tlo_mid', 'moto_tlo_max'];
const NON_VEHICLE = ['TRAVEL', 'PA', 'MPAR'];

const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);
const isRate = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const isAmount = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;
const zoneRates = (v: unknown) => isObject(v) && Object.entries(v).every(([z, r]) => ZONES.includes(z) && isRate(r));

/**
 * Baris siap simpan dari kiriman Admin › Rate OJK. Tabel yang belum terisi
 * boleh kosong (draf); isi yang salah bentuk ditolak.
 */
export function parseOjkRateSet(params: Json): { row: Json } | { error: string } {
  const version = String(params.version ?? '').trim().slice(0, 80);
  if (!version) return { error: 'Nama versi wajib diisi' };
  const effectiveDate = String(params.effective_date ?? '').slice(0, 10) || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(effectiveDate) || Number.isNaN(Date.parse(effectiveDate))) return { error: 'Tanggal berlaku tidak valid' };

  const row: Json = {
    version,
    source_reference: String(params.source_reference ?? '').trim().slice(0, 200) || 'SEOJK No. 6/SEOJK.05/2017',
    effective_date: effectiveDate,
    notes: params.notes ? String(params.notes).slice(0, 2000) : null,
  };
  const take = (key: string, ok: (v: unknown) => boolean): string | null => {
    if (!ok(params[key])) return `Isi ${key} tidak valid`;
    row[key] = params[key];
    return null;
  };
  const problem =
    take('province_zones', (v) => isObject(v) && Object.values(v).every((z) => ZONES.includes(String(z))))
    ?? take('category_bands', (v) => isObject(v) && Object.entries(v).every(([c, n]) => CATEGORIES.includes(c) && isAmount(n)))
    ?? CAR_TABLES.reduce<string | null>((e, k) => e ?? take(k, (v) => isObject(v)
      && Object.entries(v).every(([c, zones]) => CATEGORIES.includes(c) && zoneRates(zones))), null)
    ?? MOTO_RATES.reduce<string | null>((e, k) => e ?? take(k, isRate), null)
    ?? MOTO_ZONE_TABLES.reduce<string | null>((e, k) => e ?? take(k, zoneRates), null)
    ?? take('addon_rates', (v) => isObject(v) && Object.values(v).every(isAmount))
    ?? take('non_vehicle_rates', isObject);
  return problem ? { error: problem } : { row };
}

/**
 * Bagian yang belum lengkap. Kalkulator membaca `tabel[kategori][zona]`
 * langsung, jadi versi dengan sel kosong tidak boleh menjadi versi aktif.
 */
export function missingOjkRates(row: Json): string[] {
  const full = (v: unknown, keys: string[], ok: (x: unknown) => boolean) => isObject(v) && keys.every((k) => ok(v[k]));
  const positive = (v: unknown) => Number(v) > 0 && Number.isFinite(Number(v));
  const byZone = (v: unknown) => full(v, ZONES, positive);
  return [
    ...(isObject(row.province_zones) && Object.keys(row.province_zones).length > 0 ? [] : ['province_zones']),
    ...(full(row.category_bands, ['1', '2', '3', '4'], positive) ? [] : ['category_bands']),
    ...CAR_TABLES.filter((k) => !full(row[k], CATEGORIES, byZone)),
    ...MOTO_RATES.filter((k) => !positive(row[k])),
    ...MOTO_ZONE_TABLES.filter((k) => !byZone(row[k])),
    ...(isObject(row.addon_rates) ? [] : ['addon_rates']),
    ...(full(row.non_vehicle_rates, NON_VEHICLE, isObject) ? [] : ['non_vehicle_rates']),
  ];
}
