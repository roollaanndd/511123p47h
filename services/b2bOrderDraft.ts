// Draf order satu kendaraan di Portal B2B (v2.112.0): disimpan di perangkat
// ini, per akun, 7 hari. Pola yang sama dengan draf penawaran mitra
// (services/quoteDraft.ts).
//
// Isinya hanya kendaraan dan perlindungannya. Nama, kontak, alamat, nomor
// polisi, nomor rangka dan mesin, serta foto tidak pernah ditulis ke
// penyimpanan perangkat. Keluar akun menghapusnya; sesi yang terkunci sendiri
// tidak, supaya isian yang ditinggal 30 menit bisa dilanjutkan.
import type { B2BUnitDraft } from '../components/b2b/B2BUnitOrder';

const PREFIX = 'surepath:b2b-order-draft:';
export const B2B_ORDER_DRAFT_DAYS = 7;
const MAX_AGE_MS = B2B_ORDER_DRAFT_DAYS * 24 * 60 * 60 * 1000;

/** Hanya kolom ini yang boleh masuk ke penyimpanan perangkat. */
const FIELDS = [
  'vehicleClass', 'vehicleCondition', 'coverage', 'make', 'model', 'modelYear', 'zoneOverride',
  'financingValue', 'otr', 'commercialBody', 'startDate', 'tenorMonths', 'discountPct', 'discountShown',
  'planId', 'preferredInsurerId', 'addons',
] as const satisfies ReadonlyArray<keyof B2BUnitDraft>;

export type B2BOrderDraftValues = Pick<B2BUnitDraft, typeof FIELDS[number]>;
export interface B2BOrderDraft { updatedAt: string; values: Partial<B2BOrderDraftValues> }

const hariIni = (now: number) => {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export function loadB2BOrderDraft(clientId: string | undefined, now = Date.now()): B2BOrderDraft | null {
  if (!clientId) return null;
  try {
    const raw = localStorage.getItem(PREFIX + clientId);
    if (!raw) return null;
    const isi = JSON.parse(raw) as { version?: number; updatedAt?: string; values?: Record<string, unknown> };
    const umur = now - Date.parse(isi?.updatedAt ?? '');
    if (isi?.version !== 1 || !isi.values || !(umur < MAX_AGE_MS)) {
      localStorage.removeItem(PREFIX + clientId);
      return null;
    }
    const values: Record<string, unknown> = {};
    for (const key of FIELDS) if (isi.values[key] !== undefined) values[key] = isi.values[key];
    // Tanggal efektif yang sudah lewat tidak dipakai lagi; formulir mulai dari hari ini.
    if (typeof values.startDate === 'string' && values.startDate < hariIni(now)) delete values.startDate;
    return { updatedAt: isi.updatedAt!, values: values as Partial<B2BOrderDraftValues> };
  } catch {
    return null;
  }
}

/** true bila tersimpan; false bila isinya masih kosong atau perangkat menolak. */
export function saveB2BOrderDraft(clientId: string | undefined, draft: Partial<B2BUnitDraft>, now = Date.now()): boolean {
  if (!clientId || (!draft.make && !draft.otr && !draft.financingValue)) return false;
  const values: Record<string, unknown> = {};
  for (const key of FIELDS) if (draft[key] !== undefined) values[key] = draft[key];
  try {
    localStorage.setItem(PREFIX + clientId, JSON.stringify({ version: 1, updatedAt: new Date(now).toISOString(), values }));
    return true;
  } catch {
    // Mode privat atau penyimpanan penuh tidak boleh menghalangi order.
    return false;
  }
}

export function clearB2BOrderDraft(clientId: string | undefined): void {
  if (!clientId) return;
  try { localStorage.removeItem(PREFIX + clientId); } catch { /* abaikan */ }
}
