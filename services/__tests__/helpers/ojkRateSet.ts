// Baris sp_ojk_rate_sets lengkap untuk uji, dari tarif bawaan server.
import { BUILTIN_RATE_SET as B } from '../../../supabase/functions/_shared/ojk.ts';

export const DEFAULT_OJK_RATE_SET = {
  version: 'uji-v1', source_reference: B.sourceReference, effective_date: '2026-01-01',
  province_zones: B.provinceZones, category_bands: B.categoryBands,
  car_comp_min: B.carCompMin, car_comp_mid: B.carCompMid, car_comp_max: B.carCompMax,
  car_tlo_min: B.carTloMin, car_tlo_mid: B.carTloMid, car_tlo_max: B.carTloMax,
  moto_comp_min: B.motoCompMin, moto_comp_mid: B.motoCompMid, moto_comp_max: B.motoCompMax,
  moto_tlo_min: B.motoTloMin, moto_tlo_mid: B.motoTloMid, moto_tlo_max: B.motoTloMax,
  addon_rates: B.addonRates,
  non_vehicle_rates: { TRAVEL: { domestic: { min: 0.0014 } }, PA: { bands: { min: 30_000 } }, MPAR: { bands: { min: 0.025 } } },
  notes: null,
};
