// v2.19.0 — kelayakan produk asuransi di wizard pembelian Agent App.
//
// Menggabungkan batas usia lama di sp_insurer_products.max_vehicle_age_years
// dengan aturan underwriting per produk (uw_rules). Engine-nya sama dengan yang
// dipakai data-gateway saat order dibuat (supabase/functions/_shared/underwriting.ts),
// jadi yang dilihat agen di sini sama dengan yang diputuskan server.

import {
  evaluateUnderwriting,
  type UwEvaluation,
  type UwInput,
} from '../supabase/functions/_shared/underwriting';
import type { PremiumBreakdown } from './ojkRates';
import type { SpInsurerProduct } from './dbTypes';

export function assessInsurerProduct(product: SpInsurerProduct, input: UwInput): UwEvaluation {
  const ev = evaluateUnderwriting(product.uw_rules ?? null, input);
  const legacyMax = Number(product.max_vehicle_age_years ?? 0);
  if (legacyMax > 0 && ev.vehicleAge > legacyMax && !ev.findings.some(f => f.code === 'AGE_MAX')) {
    return {
      ...ev,
      decision: 'DECLINE',
      findings: [
        { code: 'AGE_MAX', severity: 'DECLINE', message: `Usia kendaraan ${ev.vehicleAge} tahun melebihi batas ${legacyMax} tahun.` },
        ...ev.findings,
      ],
    };
  }
  return ev;
}

export interface LoadedBreakdown extends PremiumBreakdown {
  loadingPct: number;
  loadingAmount: number;
}

/** Tambahkan loading usia (persen dari premi dasar) ke rincian premi OJK. */
export function applyUwLoading(breakdown: PremiumBreakdown, loadingPct: number): LoadedBreakdown {
  const pct = Number.isFinite(loadingPct) && loadingPct > 0 ? loadingPct : 0;
  const loadingAmount = Math.round(breakdown.basePremium * pct / 100);
  return {
    ...breakdown,
    basePremium: breakdown.basePremium + loadingAmount,
    total: breakdown.total + loadingAmount,
    loadingPct: pct,
    loadingAmount,
  };
}

const ORDER: Record<UwEvaluation['decision'], number> = { ACCEPT: 0, REFER: 1, DECLINE: 2 };

/** Urutan tampil: layak dulu, lalu perlu review, lalu yang ditolak. Stabil terhadap urutan admin. */
export function sortByEligibility<T extends { evaluation: UwEvaluation }>(rows: T[]): T[] {
  return rows
    .map((row, i) => ({ row, i }))
    .sort((a, b) => ORDER[a.row.evaluation.decision] - ORDER[b.row.evaluation.decision] || a.i - b.i)
    .map(x => x.row);
}
