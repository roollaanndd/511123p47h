// fleetUnderwriting.ts — v2.20.0
//
// Aturan underwriting produk asuransi (uw_rules + batas usia lama) untuk unit
// B2B. Dipakai data-gateway saat batch dibuat dengan pilihan asuransi dan saat
// admin menugaskan asuransi ke batch, dengan engine yang sama dengan wizard
// agen dan nasabah. Hanya unit mobil (CAR) yang dinilai; motor dan alat berat
// tidak punya aturan di binder.
//
// Data unit B2B tidak memuat jenis pemakaian, mobil listrik atau sport, jadi
// diasumsikan: pemakaian korporat (bodi komersial → kendaraan niaga), bukan
// listrik, bukan sport. Asumsi ini ikut di pesan agar admin bisa menilai.

import { evaluateUnderwriting, sanitizeUwRules, type UwEvaluation } from './underwriting.ts';

export interface FleetUnitForUw {
  rowNo: number;
  vehicleClass: string;            // 'CAR' | 'MOTORCYCLE' | 'HEAVY_EQUIPMENT'
  make?: string | null;
  modelYear?: number | null;
  otr?: number | null;
  financingValue?: number | null;
  commercialBody?: boolean | null;
  vehicleCondition?: string | null; // 'BARU' | 'BEKAS'
  paPassengerSeats?: number | null;
}

export interface FleetProductRules {
  uw_rules?: unknown;
  max_vehicle_age_years?: number | string | null;
}

export interface FleetUnitAssessment {
  rowNo: number;
  evaluation: UwEvaluation;
}

export function assessFleetUnits(product: FleetProductRules | null, units: FleetUnitForUw[], asOf?: Date): FleetUnitAssessment[] {
  if (!product) return [];
  const rules = product.uw_rules ? sanitizeUwRules(product.uw_rules) : null;
  const legacyMax = Number(product.max_vehicle_age_years ?? 0);
  const out: FleetUnitAssessment[] = [];
  for (const u of units) {
    if (u.vehicleClass !== 'CAR') continue;
    const commercial = u.commercialBody === true;
    let evaluation = evaluateUnderwriting(rules, {
      make: String(u.make ?? ''),
      year: Number(u.modelYear) || (asOf ?? new Date()).getFullYear(),
      sumInsured: Number(u.otr) > 0 ? Number(u.otr) : Number(u.financingValue ?? 0),
      vehicleClass: commercial ? 'COMMERCIAL_VEHICLE' : 'PASSENGER',
      useCategory: commercial ? 'COMMERCIAL' : 'CORPORATE',
      isBrandNew: u.vehicleCondition === 'BARU',
      isEv: false,
      isSportCar: false,
      paPassengerSeats: Number(u.paPassengerSeats ?? 0),
      asOf,
    });
    if (legacyMax > 0 && evaluation.vehicleAge > legacyMax && !evaluation.findings.some(f => f.code === 'AGE_MAX')) {
      evaluation = {
        ...evaluation,
        decision: 'DECLINE',
        findings: [
          { code: 'AGE_MAX', severity: 'DECLINE', message: `Usia kendaraan ${evaluation.vehicleAge} tahun melebihi batas ${legacyMax} tahun.` },
          ...evaluation.findings,
        ],
      };
    }
    out.push({ rowNo: u.rowNo, evaluation });
  }
  return out;
}

/** Ringkasan unit yang ditolak, untuk pesan galat atau peringatan admin. */
export function describeDeclinedUnits(assessments: FleetUnitAssessment[], limit = 5): { count: number; message: string } {
  const declined = assessments.filter(a => a.evaluation.decision === 'DECLINE');
  const lines = declined.slice(0, limit).map(a => {
    const reasons = a.evaluation.findings.filter(f => f.severity === 'DECLINE').map(f => f.message).join(' ');
    return `Baris ${a.rowNo}: ${reasons}`;
  });
  const more = declined.length > limit ? ` (+${declined.length - limit} baris lain)` : '';
  return { count: declined.length, message: lines.join(' ') + more };
}
