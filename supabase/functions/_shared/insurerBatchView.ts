// insurerBatchView.ts: apa yang dilihat asuransi tentang order armada B2B.
//
// Asuransi menerbitkan polis induk dari daftar ini, jadi isinya data risiko tiap
// unit: tertanggung, kendaraan, jaminan, masa berlaku dan premi. Kontak dan
// nomor identitas nasabah, nomor kontrak pembiayaan, diskon, dan foto tetap di
// SurePath; asuransi memintanya ke SurePath bila perlu.
//
// Modul murni (tanpa Deno/Supabase) supaya diuji di vitest
// (services/__tests__/insurerBatchView.test.ts).

/** Kolom batch untuk Portal Asuransi. */
export const INSURER_BATCH_SELECT = [
  'id', 'batch_number', 'company_name', 'item_count', 'total_amount', 'status',
  'master_policy_number', 'master_policy_document_url', 'created_at', 'updated_at', 'issued_at',
].join(', ');

const UNIT_KEYS = [
  'id', 'row_no', 'nasabah_name', 'vehicle_class', 'vehicle_condition', 'make', 'model', 'model_year',
  'plate_no', 'chassis_no', 'engine_no', 'region_text', 'zone', 'coverage_type',
  'coverage_start_date', 'coverage_end_date', 'tenor_months', 'depreciation_rate',
  'total_premium', 'status', 'policy_number',
] as const;

/** Kolom unit untuk Portal Asuransi. financing_value = nilai pertanggungan. */
export const INSURER_BATCH_UNIT_SELECT = [...UNIT_KEYS, 'financing_value', 'addons'].join(', ');

const ADDON_FLAGS = ['flood', 'earthquake', 'srcc', 'terrorism', 'authorizedWorkshop', 'paDriver'] as const;
const ADDON_NUMBERS = ['tplLimit', 'paPassengerSeats'] as const;

/** Perluasan yang dipilih saja, dengan bentuk yang dikenal. */
export function pickBatchAddons(v: unknown): Record<string, boolean | number> {
  const out: Record<string, boolean | number> = {};
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return out;
  const src = v as Record<string, unknown>;
  for (const k of ADDON_FLAGS) if (src[k] === true) out[k] = true;
  for (const k of ADDON_NUMBERS) {
    const n = Number(src[k]);
    if (Number.isFinite(n) && n > 0) out[k] = n;
  }
  return out;
}

/** Satu unit untuk asuransi. Selalu salinan, hanya kolom di atas. */
export function toInsurerBatchUnit(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of UNIT_KEYS) out[k] = row[k] ?? null;
  out.sum_insured = row.financing_value ?? null;
  out.addons = pickBatchAddons(row.addons);
  return out;
}

export interface InsurerQuoteOutcome {
  status: string;
  premium_amount: number | null;
  valid_until: string | null;
  updated_at: string | null;
}

interface QuoteRow {
  assignment_id?: unknown;
  status?: unknown;
  premium_amount?: unknown;
  valid_until?: unknown;
  created_at?: unknown;
  updated_at?: unknown;
}

/**
 * Hasil penawaran asuransi ini sendiri, per penugasan. Penawaran dari asuransi
 * lain tidak punya assignment_id di `assignmentIds`, jadi tidak pernah ikut.
 */
export function ownQuoteByAssignment(rows: QuoteRow[], assignmentIds: Iterable<string>): Map<string, InsurerQuoteOutcome> {
  const milik = new Set(assignmentIds);
  const waktu = (r: QuoteRow) => Date.parse(String(r.created_at ?? '')) || 0;
  const out = new Map<string, InsurerQuoteOutcome>();
  for (const r of [...rows].sort((a, b) => waktu(a) - waktu(b))) {
    const id = typeof r.assignment_id === 'string' ? r.assignment_id : '';
    if (!milik.has(id)) continue;
    out.set(id, {
      status: String(r.status ?? ''),
      premium_amount: r.premium_amount === null || r.premium_amount === undefined ? null : Number(r.premium_amount),
      valid_until: r.valid_until ? String(r.valid_until) : null,
      updated_at: r.updated_at ? String(r.updated_at) : null,
    });
  }
  return out;
}
