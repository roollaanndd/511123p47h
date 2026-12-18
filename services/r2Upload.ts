// Klien unggah ke Cloudflare R2 lewat URL bertanda tangan dari data-gateway.
//
// Alur: r2_upload_url (kunci dibuat server) → PUT langsung dari peramban ke R2
// → r2_confirm_upload (mendaftarkan berkas di sp_documents). Unduhan lewat
// r2_download_url (URL pendek, tercatat). Berkas tidak pernah melewati server kita.
//
// R2 baru hidup setelah secret R2_* terpasang di Edge Functions. Selama belum,
// gateway menjawab "belum dikonfigurasi" dan pemanggil jatuh ke Supabase Storage
// (hasil `unavailable`), sehingga unggahan tidak pernah putus.
import { callGateway } from './db';

export type R2Purpose = 'order-document' | 'claim-document' | 'agent-document';

export const R2_KEY_PREFIX = 'r2:';
export const R2_MAX_BYTES = 10 * 1024 * 1024;

const MIME_BY_PURPOSE: Record<R2Purpose, readonly string[]> = {
  'order-document': ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  'claim-document': ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'],
  'agent-document': ['image/jpeg', 'image/png', 'application/pdf'],
};

export type R2UploadResult =
  | { ok: true; key: string; ref: string }
  | { ok: false; unavailable: true }
  | { ok: false; unavailable: false; error: string };

export interface R2UploadInput {
  purpose: R2Purpose;
  entityId: string;
  docType: string;
  file: Blob;
}

/** Berkas ini boleh dikirim ke R2? (jenis & ukuran sesuai aturan gateway) */
export function r2Accepts(purpose: R2Purpose, file: Blob): boolean {
  return MIME_BY_PURPOSE[purpose].includes((file.type || '').toLowerCase())
    && file.size > 0 && file.size <= R2_MAX_BYTES;
}

/** Rujukan tersimpan di kolom URL: `r2:<key>`; dikenali oleh resolveDocumentUrl. */
export const toR2Ref = (key: string): string => `${R2_KEY_PREFIX}${key}`;
export const isR2Ref = (v: string | null | undefined): boolean => !!v && v.startsWith(R2_KEY_PREFIX);
export const keyFromR2Ref = (ref: string): string => ref.slice(R2_KEY_PREFIX.length);

const isNotConfigured = (msg?: string) => /belum dikonfigurasi/i.test(msg ?? '');

export async function uploadToR2(input: R2UploadInput): Promise<R2UploadResult> {
  const { purpose, entityId, docType, file } = input;
  if (!r2Accepts(purpose, file)) return { ok: false, unavailable: false, error: 'Jenis atau ukuran berkas tidak diizinkan' };

  const mime = file.type.toLowerCase();
  const signed = await callGateway('r2_upload_url', {
    purpose, entity_id: entityId, doc_type: docType, mime_type: mime, size_bytes: file.size,
  });
  if (signed.error) {
    if (isNotConfigured(signed.error)) return { ok: false, unavailable: true };
    return { ok: false, unavailable: false, error: signed.error };
  }
  const d = signed.data as { key?: string; upload_url?: string; headers?: Record<string, string> } | undefined;
  if (!d?.key || !d.upload_url) return { ok: false, unavailable: false, error: 'Respons URL unggah tidak lengkap' };

  let res: Response;
  try {
    res = await fetch(d.upload_url, { method: 'PUT', headers: { 'Content-Type': mime }, body: file });
  } catch (e: any) {
    return { ok: false, unavailable: false, error: `Unggah gagal: ${e?.message ?? 'jaringan'}` };
  }
  if (!res.ok) return { ok: false, unavailable: false, error: `Unggah ditolak penyimpanan (${res.status})` };

  const confirmed = await callGateway('r2_confirm_upload', {
    key: d.key, purpose, mime_type: mime, size_bytes: file.size,
  });
  if (confirmed.error) return { ok: false, unavailable: false, error: confirmed.error };
  const finalKey = String(confirmed.data?.key ?? d.key);
  return { ok: true, key: finalKey, ref: toR2Ref(finalKey) };
}

/** URL unduh pendek (5 menit). null bila ditolak. */
export async function getR2DownloadUrl(refOrKey: string): Promise<string | null> {
  const key = isR2Ref(refOrKey) ? keyFromR2Ref(refOrKey) : refOrKey;
  const { data, error } = await callGateway('r2_download_url', { key });
  if (error) { console.warn('getR2DownloadUrl:', error); return null; }
  return (data as { signed_url?: string } | undefined)?.signed_url ?? null;
}
