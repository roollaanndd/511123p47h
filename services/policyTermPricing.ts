// v2.53.0 — premi polis multi-tahun (mobil baru + OONA, maks. 3 tahun).
//
// Premi tiap tahun dihitung dengan tarif OJK atas nilai pertanggungan tahun
// itu (turun MULTI_YEAR_SI_DEPRECIATION per tahun, lihat
// supabase/functions/_shared/policyTerm.ts). Premi dasar, loading dan
// perluasan dijumlahkan; biaya polis dan materai hanya sekali karena polisnya
// satu.

import type { LoadedBreakdown } from './purchaseEligibility';

export function combineTermBreakdowns(years: LoadedBreakdown[]): LoadedBreakdown {
  if (years.length === 0) throw new Error('combineTermBreakdowns: tidak ada tahun');
  const first = years[0];
  if (years.length === 1) return first;
  const sum = (pick: (b: LoadedBreakdown) => number) => years.reduce((a, b) => a + (pick(b) || 0), 0);
  const keys = Object.keys(first.addonsDetail) as Array<keyof LoadedBreakdown['addonsDetail']>;
  const addonsDetail = { ...first.addonsDetail };
  for (const k of keys) addonsDetail[k] = sum(b => Number(b.addonsDetail[k] ?? 0));
  const basePremium = sum(b => b.basePremium);
  const addonPremium = sum(b => b.addonPremium);
  return {
    ...first,
    basePremium,
    addonPremium,
    addonsDetail,
    loadingAmount: sum(b => b.loadingAmount),
    total: basePremium + addonPremium + first.adminFee + first.stampDuty,
  };
}
