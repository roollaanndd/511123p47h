// Nama isian pengajuan dan penawaran korporat, dipakai menu Pengajuan,
// Penawaran dan berkas di Beranda supaya kata-katanya sama di semua layar.
import { Language } from '../../../types';
import { formatIDR } from '../../car-wizard/WizardUI';

export const MONEY_FIELDS = new Set(['fleet_value', 'contract_value', 'bond_amount', 'claim_limit']);
export const DATA_FIELD_LABELS: Record<string, [string, string]> = {
  num_vehicles:  ['Vehicles', 'Jumlah Kendaraan'],
  vehicle_types: ['Vehicle Types', 'Jenis Kendaraan'],
  fleet_value:   ['Fleet Value', 'Nilai Armada'],
  coverage_type: ['Coverage', 'Pertanggungan'],
  locations:     ['Locations', 'Lokasi Operasional'],
  bond_type:     ['Bond Type', 'Jenis Jaminan'],
  project_name:  ['Project', 'Nama Proyek'],
  project_owner: ['Project Owner', 'Pemilik Proyek'],
  contract_value:['Contract Value', 'Nilai Kontrak'],
  bond_amount:   ['Bond Amount', 'Nilai Jaminan'],
  bond_period:   ['Bond Period (days)', 'Periode Jaminan (hari)'],
  num_employees: ['Employees', 'Jumlah Karyawan'],
  age_min:       ['Min Age', 'Usia Min'],
  age_max:       ['Max Age', 'Usia Maks'],
  dependants:    ['Dependants', 'Tanggungan'],
  benefit_plan:  ['Benefit Plan', 'Paket Manfaat'],
  claim_limit:   ['Annual Limit', 'Limit Klaim/Orang'],
  npwp:          ['NPWP', 'NPWP'],
  industry:      ['Industry', 'Industri'],
  coverage_start:   ['Effective date', 'Tanggal efektif'],
  policy_term:      ['Coverage length', 'Masa pertanggungan'],
  vehicle_condition:['Vehicle condition', 'Kondisi kendaraan'],
};

const COVERAGE_LABEL: Record<string, [en: string, id: string]> = {
  coverage_type: ['Coverage type', 'Jenis pertanggungan'],
  deductible:    ['Deductible', 'Risiko sendiri'],
  unit_count:    ['Units', 'Jumlah unit'],
  sum_insured:   ['Sum insured', 'Nilai pertanggungan'],
  period_months: ['Period', 'Periode'],
  territory:     ['Territory', 'Wilayah'],
};
const COVERAGE_TYPE_LABEL: Record<string, string> = {
  COMPREHENSIVE: 'Komprehensif', TLO: 'Total Loss Only (TLO)',
};
const MONEY_KEYS = new Set(['deductible', 'sum_insured', 'premium', 'premium_amount']);

export const coverageLabel = (key: string, lang: Language) => {
  const pair = COVERAGE_LABEL[key];
  if (!pair) return key.replace(/_/g, ' ').replace(/^./, c => c.toUpperCase());
  return lang === Language.EN ? pair[0] : pair[1];
};
export const coverageValue = (key: string, value: unknown) => {
  if (typeof value === 'number' && MONEY_KEYS.has(key)) return formatIDR(value);
  if (typeof value === 'number') return value.toLocaleString('id-ID');
  if (typeof value === 'string') return COVERAGE_TYPE_LABEL[value] ?? value;
  return String(value);
};

/** Isi pengajuan siap tampil: [label, nilai], tanpa kolom teknis dan kosong. */
export function barisPengajuan(data: Record<string, unknown> | null | undefined, lang: Language): Array<[string, string]> {
  return Object.entries(data ?? {})
    .filter(([k, v]) => !k.startsWith('_') && !k.endsWith('_ids') && !k.endsWith('_id') && v !== null && v !== undefined && v !== '' && typeof v !== 'object')
    .map(([k, v]) => {
      const pair = DATA_FIELD_LABELS[k];
      const label = pair ? (lang === Language.EN ? pair[0] : pair[1]) : k.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
      const nilai = MONEY_FIELDS.has(k) && Number.isFinite(Number(v)) ? formatIDR(Number(v))
        : typeof v === 'boolean' ? (v ? (lang === Language.EN ? 'Yes' : 'Ya') : (lang === Language.EN ? 'No' : 'Tidak')) : String(v);
      return [label, nilai];
    });
}
