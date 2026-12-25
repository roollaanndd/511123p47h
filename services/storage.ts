// Storage uploads: vehicle images, policy documents, insurer logos, website
// assets, agent avatars/KTP, B2B documents, order submission documents
// (STNK / survey photos / audit reports), and signed-URL resolution for
// private buckets.

import { supabase, callGateway } from './db';
import { UPLOAD_RULES, validateUpload } from './uploadGuard';
import { uploadToR2, getR2DownloadUrl, isR2Ref, r2Accepts } from './r2Upload';

export async function uploadFileViaGateway(
  blob: Blob,
  bucket: string,
  entityId: string,
  extra: Record<string, unknown> = {},
  maxBytes = 4 * 1024 * 1024,
): Promise<{ path: string; url: string; signed_url?: string | null; size_bytes: number; mime: string } | null> {
  if (blob.size > maxBytes) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, Math.min(i + 0x8000, bytes.length)));
  }
  const response = await callGateway('upload_validated_document', {
    bucket, entity_id: entityId, mime_type: blob.type.toLowerCase(), file_b64: btoa(binary), ...extra,
  });
  if (response.error) { console.error('uploadFileViaGateway:', response.error); return null; }
  return response.data ?? null;
}

// ─── Vehicle / policy uploads ─────────────────────────────────────────────────

export async function uploadVehicleImage(file: File, orderId: string): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.vehicleImage);
  if (!check.ok) { console.warn('uploadVehicleImage rejected:', check.reason); return null; }
  const uploaded = await uploadFileViaGateway(file, 'vehicle-images', orderId);
  return uploaded?.url ?? null;
}

export async function uploadClaimPhoto(file: File, userId: string, _index: number): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.claimPhoto);
  if (!check.ok) { console.warn('uploadClaimPhoto rejected:', check.reason); return null; }
  const uploaded = await uploadFileViaGateway(file, 'claim-photos', userId);
  if (!uploaded) return null;
  // Bucket privat: URL bergaya publik ini hanya penanda lokasi objek. Tampilkan
  // lewat resolveDocumentUrl / SecureDocImage (signed URL berumur pendek).
  return uploaded.url;
}

export async function uploadPolicyDocument(file: File, orderNumber: string): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.policyDocument);
  if (!check.ok) { console.warn('uploadPolicyDocument rejected:', check.reason); return null; }
  const uploaded = await uploadFileViaGateway(file, 'policy-documents', orderNumber);
  return uploaded?.url ?? null;
}

// ─── Order submission documents (private bucket `order-documents`) ──────────
// Audit 28 Okt 2026: STNK, foto survey, dan laporan audit foto kini diarsipkan
// per order. Bucket ini privat — unduhan memakai signed URL yang diterbitkan
// data-gateway setelah validasi kepemilikan (lihat resolveDocumentUrl).

export interface UploadedOrderDoc {
  path: string;
  size: number;
  mime: string;
}

/** URL kanonik objek privat (diselesaikan menjadi signed URL saat dilihat). */
export function orderDocCanonicalUrl(path: string): string {
  const base = import.meta.env.VITE_SUPABASE_URL ?? '';
  return `${base}/storage/v1/object/order-documents/${path}`;
}

export async function uploadOrderDocumentObject(
  blob: Blob,
  orderNumber: string,
  _fileName: string,
): Promise<UploadedOrderDoc | null> {
  const uploaded = await uploadFileViaGateway(blob, 'order-documents', orderNumber);
  if (uploaded) return { path: uploaded.path, size: uploaded.size_bytes, mime: uploaded.mime };
  return null;
}

/** Arsipkan PDF perjanjian mitra ke bucket privat agent-docs. */
export async function uploadAgentAgreementPdfBlob(
  blob: Blob,
  agentId: string,
  _agreementNo: string,
): Promise<{ path: string; size: number } | null> {
  const uploaded = await uploadFileViaGateway(blob, 'agent-docs', agentId, { document_kind: 'agreement' });
  return uploaded ? { path: uploaded.path, size: uploaded.size_bytes } : null;
}

// policy-documents dan agent-docs privat dengan policy klien masing-masing
// (admin/owner boleh menandatangani dari browser). order-documents justru
// TANPA policy SELECT klien — signed URL-nya diterbitkan data-gateway
// (documents_signed_url) setelah pemeriksaan kepemilikan order server-side.
const SIGNED_URL_BUCKETS = new Set(['policy-documents', 'agent-docs', 'claim-photos']);
const GATEWAY_SIGNED_BUCKETS = new Set(['order-documents']);
// e-polis: policy storage mencocokkan client_id/agent_id order dengan auth.uid(),
// padahal sebagian akun punya id sp_users yang berbeda dari id auth-nya. Gateway
// memeriksa kedua id (caller.ownerIds), jadi unduhan e-polis lewat gateway dulu
// — untuk URL publik maupun privat, karena unggahan insurer menyimpan bentuk publik.
const GATEWAY_FIRST_BUCKETS = new Set(['policy-documents']);

async function signViaGateway(bucket: string, path: string, expiresIn: number): Promise<string | null> {
  const { data, error } = await callGateway('documents_signed_url', {
    bucket,
    path,
    expires_in: expiresIn,
  });
  const signedUrl = (data as any)?.signed_url as string | undefined;
  if (error || !signedUrl) {
    console.warn('resolveDocumentUrl(gateway):', error ?? 'no signed_url');
    return null;
  }
  return signedUrl;
}

export async function resolveDocumentUrl(rawUrl: string | null | undefined, expiresIn = 300): Promise<string | null> {
  if (!rawUrl) return null;
  if (isR2Ref(rawUrl)) return getR2DownloadUrl(rawUrl);
  // Cocokkan URL objek publik maupun privat: /object/{bucket}/... dan
  // /object/public/{bucket}/...
  const match = rawUrl.match(/\/storage\/v1\/object\/(?:public\/)?([^/]+)\/(.+)$/);
  if (!match) return rawUrl;
  const [, bucket, encodedPath] = match;
  const isPrivate = !rawUrl.includes('/storage/v1/object/public/');
  if (isPrivate && GATEWAY_SIGNED_BUCKETS.has(bucket)) {
    // Unduhan order-documents hanya lewat gateway (validasi kepemilikan).
    return signViaGateway(bucket, decodeURIComponent(encodedPath).split('?')[0], expiresIn);
  }
  if (GATEWAY_FIRST_BUCKETS.has(bucket)) {
    const viaGateway = await signViaGateway(bucket, decodeURIComponent(encodedPath).split('?')[0], expiresIn);
    if (viaGateway) return viaGateway;
    // Gateway menolak/tidak tersedia: coba tanda tangan langsung (admin & pemilik
    // yang id-nya cocok tetap bisa), tanpa pernah mengembalikan URL mentah.
  }
  if (!SIGNED_URL_BUCKETS.has(bucket)) return rawUrl;
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(decodeURIComponent(encodedPath).split('?')[0], expiresIn);
  if (error) { console.error('resolveDocumentUrl:', error); return null; }
  return data.signedUrl;
}

// ─── Insurer & website uploads ────────────────────────────────────────────────

export async function uploadInsurerLogo(insurerId: string, file: File): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.siteLogo);
  if (!check.ok) { console.warn('uploadInsurerLogo rejected:', check.reason); return null; }
  const uploaded = await uploadFileViaGateway(file, 'insurer-logos', insurerId);
  return uploaded?.url ?? null;
}

export async function uploadLogoImage(file: File): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.siteLogo);
  if (!check.ok) { console.warn('uploadLogoImage rejected:', check.reason); return null; }
  const uploaded = await uploadFileViaGateway(file, 'website-assets', 'site-logo', { asset_type: 'logo' });
  return uploaded?.url ?? null;
}

const WEBSITE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const WEBSITE_IMAGE_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

export async function uploadSectionImage(file: File, sectionKey: string): Promise<string | null> {
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = WEBSITE_IMAGE_TYPES[ext];
  if (
    !contentType ||
    file.size <= 0 ||
    file.size > WEBSITE_IMAGE_MAX_BYTES ||
    (file.type !== '' && file.type !== contentType)
  ) {
    console.warn('uploadSectionImage: unsupported image type or size');
    return null;
  }

  const normalizedFile = file.type ? file : new File([file], file.name, { type: contentType });
  const uploaded = await uploadFileViaGateway(normalizedFile, 'website-assets', sectionKey, { asset_type: 'section' }, WEBSITE_IMAGE_MAX_BYTES);
  return uploaded?.url ?? null;
}

// ─── Agent Avatar & KTP Upload ────────────────────────────────────────────────

export async function uploadAgentAvatar(base64: string): Promise<string | null> {
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(base64);
  if (!match || match[1].length > Math.ceil(UPLOAD_RULES.avatar.maxBytes / 3) * 4) {
    console.warn('uploadAgentAvatar rejected: invalid avatar size');
    return null;
  }
  const { data, error } = await callGateway('upload_my_avatar', { image_b64: match[1] });
  if (error) { console.warn('uploadAgentAvatar:', error); return null; }
  return (data as any)?.profile_photo_url ?? null;
}

export async function uploadAgentKtp(agentId: string, file: File): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.ktp);
  if (!check.ok) { console.warn('uploadAgentKtp rejected:', check.reason); return null; }
  // R2 lebih dulu bila aktif; jatuh ke Supabase Storage bila belum dikonfigurasi.
  if (r2Accepts('agent-document', file)) {
    const r2 = await uploadToR2({ purpose: 'agent-document', entityId: agentId, docType: 'KTP', file });
    if (r2.ok) {
      await callGateway('update_my_profile', { ktp_document_url: r2.ref }).catch(() => {});
      return r2.ref;
    }
    if ('error' in r2) console.warn('uploadAgentKtp(R2):', r2.error);
  }
  const uploaded = await uploadFileViaGateway(file, 'agent-docs', agentId);
  if (!uploaded) return null;
  await callGateway('update_my_profile', { ktp_document_url: uploaded.url }).catch(() => {});
  return uploaded.url;
}

// ─── B2B Document Upload ──────────────────────────────────────────────────────

// Bucket `b2b-documents` hanya menerima daftar tipe MIME tertentu dan maksimum
// 10 MB. Di sebagian perangkat (Windows tanpa Office, beberapa peramban ponsel)
// `file.type` untuk .xlsx/.xls/.csv KOSONG atau "application/octet-stream",
// sehingga penyimpanan menolaknya walau filenya sah. Tipe ditentukan dari
// ekstensi bila peramban tidak memberinya.
export const B2B_DOC_MAX_BYTES = 10 * 1024 * 1024;
const B2B_DOC_MIME_BY_EXT: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  csv: 'text/csv',
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  zip: 'application/zip',
};
export const B2B_DOC_ACCEPT = [
  ...Object.keys(B2B_DOC_MIME_BY_EXT).map(e => `.${e}`),
  ...new Set(Object.values(B2B_DOC_MIME_BY_EXT)),
].join(',');

/** File dengan tipe MIME yang diterima bucket, atau alasan (Indonesia) kenapa tidak bisa diunggah. */
export function prepareB2BDocument(file: File): { file: File } | { error: string } {
  const ext = (file.name.split('.').pop() ?? '').toLowerCase();
  const allowed = new Set(Object.values(B2B_DOC_MIME_BY_EXT));
  const mime = allowed.has(file.type) ? file.type : B2B_DOC_MIME_BY_EXT[ext];
  if (!mime) return { error: `Jenis file .${ext || '?'} tidak didukung. Gunakan PDF, JPG, PNG, Excel (.xlsx/.xls), CSV, atau ZIP.` };
  if (file.size > B2B_DOC_MAX_BYTES) return { error: `Ukuran file ${(file.size / 1024 / 1024).toFixed(1)} MB melebihi batas 10 MB.` };
  if (file.size === 0) return { error: 'File kosong (0 byte).' };
  return { file: mime === file.type ? file : new File([file], file.name, { type: mime }) };
}

/** Alasan kegagalan terakhir uploadB2BDocument — untuk ditampilkan ke pengguna. */
let lastB2BUploadError = '';
export const getLastB2BUploadError = (): string => lastB2BUploadError;

export async function uploadB2BDocument(
  submissionId: string,
  clientId: string,
  file: File,
  docType: string
): Promise<string | null> {
  lastB2BUploadError = '';
  const prepared = prepareB2BDocument(file);
  if ('error' in prepared) { lastB2BUploadError = prepared.error; return null; }

  const uploaded = await uploadFileViaGateway(prepared.file, 'b2b-documents', clientId, {
    namespace: 'submission', record_id: submissionId, slot: docType,
  }, B2B_DOC_MAX_BYTES);
  if (!uploaded) {
    lastB2BUploadError = 'Unggah ditolak server. Periksa format dan ukuran file.';
    return null;
  }

  const { error: dbErr } = await supabase.from('sp_b2b_documents').insert({
    submission_id: submissionId,
    doc_type:      docType,
    file_name:     file.name,
    file_path:     uploaded.path,
    file_size:     uploaded.size_bytes,
    mime_type:     uploaded.mime,
  });
  if (dbErr) {
    // Tanpa baris ini asuransi dan admin tidak bisa melihat berkasnya, jadi
    // unggahan tidak boleh dilaporkan berhasil (v2.86.0).
    console.error('sp_b2b_documents insert:', dbErr);
    lastB2BUploadError = 'Dokumen terunggah tetapi belum tercatat di pengajuan. Coba unggah sekali lagi.';
    return null;
  }

  return uploaded.path;
}


/** v2.9.1 — foto kendaraan B2B. Diunggah ke bucket b2b-documents di bawah
 *  prefix `${clientId}/vehicle-photos/${slot}-${ts}.ext`; signed URL berlaku
 *  60 hari dikembalikan agar admin bisa melihat langsung tanpa akses khusus. */
export async function uploadB2BVehiclePhoto(
  clientId: string,
  slot: string,
  file: File,
): Promise<{ url: string; size_bytes: number } | { error: string }> {
  const prepared = prepareB2BDocument(file);
  if ('error' in prepared) return { error: prepared.error };
  // Hanya gambar yang diterima — PDF, Excel, ZIP tidak bermakna sebagai foto.
  if (!prepared.file.type.startsWith('image/')) {
    return { error: 'Foto kendaraan harus berupa JPG atau PNG.' };
  }
  const safeSlot = (slot || 'foto').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'foto';
  const uploaded = await uploadFileViaGateway(prepared.file, 'b2b-documents', clientId, { namespace: 'vehicle-photo', slot: safeSlot }, B2B_DOC_MAX_BYTES);
  if (!uploaded?.signed_url) return { error: 'Unggah atau validasi gambar gagal.' };
  return { url: uploaded.signed_url, size_bytes: uploaded.size_bytes };
}

/** v2.9.13 — lampiran order unit B2B selain foto (BSTK/faktur/copy polis).
 *  Sama seperti foto: private bucket + signed URL 60 hari, tanpa tulis ke
 *  tabel submissions (order satuan hidup sebagai batch, bukan submission). */
export async function uploadB2BUnitDocument(
  clientId: string,
  slot: string,
  file: File,
): Promise<{ url: string; size_bytes: number } | { error: string }> {
  const prepared = prepareB2BDocument(file);
  if ('error' in prepared) return { error: prepared.error };
  if (!/^image\//.test(prepared.file.type) && prepared.file.type !== 'application/pdf') {
    return { error: 'Lampiran harus berupa PDF, JPG, atau PNG.' };
  }
  const safeSlot = (slot || 'dokumen').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'dokumen';
  const uploaded = await uploadFileViaGateway(prepared.file, 'b2b-documents', clientId, { namespace: 'unit-document', slot: safeSlot }, B2B_DOC_MAX_BYTES);
  if (!uploaded?.signed_url) return { error: 'Unggah atau validasi lampiran gagal.' };
  return { url: uploaded.signed_url, size_bytes: uploaded.size_bytes };
}

/** Upload an app navigation icon managed from the admin dashboard. */
export async function uploadPortalIcon(file: File, iconKey: string): Promise<string | null> {
  const uploaded = await uploadFileViaGateway(file, 'website-assets', iconKey, { asset_type: 'portal-icon' });
  return uploaded?.url ?? null;
}
