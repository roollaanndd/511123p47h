// Kunci persetujuan order saat foto survei DITOLAK (v2.63.0).
// Sama dengan services/approvalGuards.ts di klien; server tetap penjaganya.

export const PHOTO_OVERRIDE_PREFIX = '[Foto survei ditolak, tetap disetujui dengan alasan]';

export function photoRejected(row: { vehicle_type?: unknown; vehicle_details?: unknown } | null | undefined): boolean {
  if (!row) return false;
  if (String(row.vehicle_type ?? '').toUpperCase() === 'MOTORCYCLE') return false;
  const vd = row.vehicle_details;
  if (!vd || typeof vd !== 'object') return false;
  const pv = (vd as Record<string, unknown>).photo_verification;
  if (!pv || typeof pv !== 'object') return false;
  return String((pv as Record<string, unknown>).status ?? '') === 'DITOLAK';
}

/** Persetujuan yang melewati kunci wajib membawa alasan tertulis (minimal 10 huruf setelah awalan). */
export function hasPhotoOverride(notes: unknown): boolean {
  const n = String(notes ?? '').trim();
  if (!n.startsWith(PHOTO_OVERRIDE_PREFIX)) return false;
  return n.slice(PHOTO_OVERRIDE_PREFIX.length).trim().length >= 10;
}
