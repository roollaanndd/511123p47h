// _shared/ojk.ts — mesin tarif OJK untuk edge function pathy-agent.
//
// Cerminan Deno dari services/ojkRates.ts. Sumber kebenaran runtime adalah
// baris aktif sp_ojk_rate_sets (dikelola CMS OJK Rate admin); tabel bawaan
// ini hanya fallback bila fetch gagal.
//
// PERINGATAN: kalau salah satu tabel diubah, ubah keduanya.
// services/__tests__/pathy.test.ts menguji paritas kedua mesin.

export interface OjkRateSet {
  version: string;
  car_comp_min: Record<string, Record<string, number>>;
  car_comp_mid: Record<string, Record<string, number>>;
  car_comp_max: Record<string, Record<string, number>>;
  car_tlo_min: Record<string, Record<string, number>>;
  car_tlo_mid: Record<string, Record<string, number>>;
  car_tlo_max: Record<string, Record<string, number>>;
  addon_rates: Record<string, number>;
}

// Fallback OJK rate table (MIN band) — digunakan ketika database tidak tersedia.
const FALLBACK_RATE_SET: OjkRateSet = {
  version: 'fallback-1.0',
  car_comp_min: {
    '1': { '1': 0.0238, '2': 0.0255, '3': 0.0281 },
    '2': { '1': 0.0281, '2': 0.0306, '3': 0.0340 },
    '3': { '1': 0.0340, '2': 0.0374, '3': 0.0416 },
  },
  car_comp_mid: {
    '1': { '1': 0.0272, '2': 0.0298, '3': 0.0333 },
    '2': { '1': 0.0333, '2': 0.0367, '3': 0.0408 },
    '3': { '1': 0.0408, '2': 0.0452, '3': 0.0502 },
  },
  car_comp_max: {
    '1': { '1': 0.0306, '2': 0.0340, '3': 0.0385 },
    '2': { '1': 0.0385, '2': 0.0428, '3': 0.0476 },
    '3': { '1': 0.0476, '2': 0.0530, '3': 0.0588 },
  },
  car_tlo_min: {
    '1': { '1': 0.0039, '2': 0.0042, '3': 0.0046 },
    '2': { '1': 0.0046, '2': 0.0050, '3': 0.0056 },
    '3': { '1': 0.0056, '2': 0.0061, '3': 0.0068 },
  },
  car_tlo_mid: {
    '1': { '1': 0.0046, '2': 0.0050, '3': 0.0056 },
    '2': { '1': 0.0056, '2': 0.0061, '3': 0.0068 },
    '3': { '1': 0.0068, '2': 0.0074, '3': 0.0083 },
  },
  car_tlo_max: {
    '1': { '1': 0.0056, '2': 0.0061, '3': 0.0068 },
    '2': { '1': 0.0068, '2': 0.0074, '3': 0.0083 },
    '3': { '1': 0.0083, '2': 0.0092, '3': 0.0102 },
  },
  addon_rates: {
    flood: 0.15,
    earthquake: 0.12,
    srcc_comp: 0.0005,
    srcc_tlo: 0.00035,
    terrorism_comp: 0.0005,
    terrorism_tlo: 0.00035,
    authorized_workshop: 0.002,
    pa_driver: 0.005,
    pa_passenger: 0.001,
  },
};

export async function loadRateSet(db: any): Promise<OjkRateSet> {
  try {
    const { data, error } = await db
      .from('sp_ojk_rate_sets')
      .select('*')
      .eq('is_active', true)
      .order('effective_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error || !data) return FALLBACK_RATE_SET;

    const raw = data as any;
    return {
      version: raw.version ?? 'db-' + raw.effective_date,
      car_comp_min: raw.car_comp_min ?? FALLBACK_RATE_SET.car_comp_min,
      car_comp_mid: raw.car_comp_mid ?? FALLBACK_RATE_SET.car_comp_mid,
      car_comp_max: raw.car_comp_max ?? FALLBACK_RATE_SET.car_comp_max,
      car_tlo_min: raw.car_tlo_min ?? FALLBACK_RATE_SET.car_tlo_min,
      car_tlo_mid: raw.car_tlo_mid ?? FALLBACK_RATE_SET.car_tlo_mid,
      car_tlo_max: raw.car_tlo_max ?? FALLBACK_RATE_SET.car_tlo_max,
      addon_rates: raw.addon_rates ?? FALLBACK_RATE_SET.addon_rates,
    };
  } catch {
    return FALLBACK_RATE_SET;
  }
}

export function getBaseRate(
  rateSet: OjkRateSet,
  coverage: 'COMPREHENSIVE' | 'TLO',
  band: 'MIN' | 'MID' | 'MAX',
  zone: number,
  category: number,
): number {
  const key = String(zone ?? 2);
  const catKey = String(category ?? 1);
  const table = coverage === 'COMPREHENSIVE'
    ? band === 'MIN'
      ? rateSet.car_comp_min
      : band === 'MID'
        ? rateSet.car_comp_mid
        : rateSet.car_comp_max
    : band === 'MIN'
      ? rateSet.car_tlo_min
      : band === 'MID'
        ? rateSet.car_tlo_mid
        : rateSet.car_tlo_max;
  const row = table[key];
  return row?.[catKey] ?? 0.0238;
}
