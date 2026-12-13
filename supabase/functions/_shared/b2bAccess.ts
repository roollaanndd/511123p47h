/**
 * b2bAccess.ts — siapa yang boleh melihat data B2B lintas klien (v2.28.2).
 *
 * `isAdmin` di data-gateway memuat INSURANCE_ADMIN. Peran itu dipakai untuk
 * dua hal yang berbeda: staf SurePath yang mengelola rate dan antrean, dan
 * (sejak v2.18.6) staf perusahaan asuransi yang ditautkan ke satu insurer lewat
 * `auth.users.app_metadata.insurer_id`. Staf asuransi tidak boleh membuka batch,
 * KTP, alamat, berkas sumber atau log aktivitas milik semua klien korporat,
 * jadi aksi B2B lintas klien memakai pemeriksaan ini, bukan `isAdmin` saja.
 *
 * Modul ini sengaja tanpa impor Deno supaya bisa diuji di vitest.
 */

export interface B2BAccessCaller {
  isAdmin: boolean;
  role: string | null;
  insurerId?: string | null;
}

/** Akun yang ditautkan ke satu perusahaan asuransi (bukan staf SurePath). */
export function isInsurerLinkedAccount(caller: B2BAccessCaller): boolean {
  return Boolean(caller.insurerId && String(caller.insurerId).trim());
}

/** Staf SurePath yang boleh mengelola data B2B semua klien. */
export function isB2BStaff(caller: B2BAccessCaller): boolean {
  return Boolean(caller.isAdmin) && !isInsurerLinkedAccount(caller);
}

/** Ambil insurer_id dari app_metadata (hanya bisa ditulis server). */
export function insurerIdFromAppMetadata(appMetadata: unknown): string | null {
  if (!appMetadata || typeof appMetadata !== 'object') return null;
  const raw = (appMetadata as Record<string, unknown>).insurer_id;
  if (typeof raw !== 'string') return null;
  const v = raw.trim();
  return v ? v : null;
}

/**
 * Dokumen pengajuan B2B harus berada di folder `<client_id>/<submission_id>/`.
 * Baris dokumen ditulis klien, jadi jalur dari baris itu tidak boleh dipercaya
 * sebelum ditandatangani dengan service role.
 */
export function isSubmissionDocumentPath(filePath: unknown, clientId: unknown, submissionId: unknown): boolean {
  if (typeof filePath !== 'string' || typeof clientId !== 'string' || typeof submissionId !== 'string') return false;
  if (!clientId || !submissionId) return false;
  if (filePath.includes('..') || filePath.startsWith('/') || filePath.includes('\\')) return false;
  return filePath.startsWith(`${clientId}/${submissionId}/`) && filePath.length > clientId.length + submissionId.length + 2;
}
