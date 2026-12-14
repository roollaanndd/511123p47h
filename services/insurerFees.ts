/**
 * v2.20.0 — satu aturan biaya polis & materai untuk semua alur pembelian
 * (wizard agen, Quick Quote, wizard nasabah) dan server (create_policy_order).
 *
 * Bila produk asuransi mengisi policy_cost / stamp_duty di Admin, nilai itu
 * MENGGANTIKAN biaya admin & materai bawaan tarif OJK (bukan ditambahkan),
 * jadi nasabah tidak membayar materai dua kali. Kosong (null) = tetap memakai
 * nilai bawaan. Contoh OONA: Rp 45.000 + Rp 10.000 = Rp 55.000.
 */
export interface InsurerFeeConfig {
  policy_cost?: number | string | null;
  stamp_duty?: number | string | null;
}

export interface FeeBreakdown {
  adminFee: number;
  stampDuty: number;
  total: number;
}

const fee = (v: number | string | null | undefined, fallback: number): number =>
  v == null || v === '' ? fallback : Math.max(0, Math.round(Number(v)) || 0);

export function applyInsurerFees<T extends FeeBreakdown>(breakdown: T, config?: InsurerFeeConfig | null): T {
  const adminFee = fee(config?.policy_cost, breakdown.adminFee);
  const stampDuty = fee(config?.stamp_duty, breakdown.stampDuty);
  return {
    ...breakdown,
    adminFee,
    stampDuty,
    total: breakdown.total - breakdown.adminFee - breakdown.stampDuty + adminFee + stampDuty,
  };
}
