// Storage uploads: vehicle images, policy documents, insurer logos, website
// assets, agent avatars/KTP, B2B documents, order submission documents
// (STNK / survey photos / audit reports), and signed-URL resolution for
// private buckets.

import { supabase, callGateway } from './db';
import { UPLOAD_RULES, validateUpload } from './uploadGuard';
import { uploadToR2, getR2DownloadUrl, isR2Ref, r2Accepts } from './r2Upload';

const ALLOWED_IMAGE_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'heic'];
const ALLOWED_PDF_TYPES   = ['pdf'];

function safeExt(filename: string, allowed: string[], fallback: string): string {
  const raw = filename.split('.').pop()?.toLowerCase() ?? fallback;
  return allowed.includes(raw) ? raw : fallback;
}

// ─── Vehicle / policy uploads ─────────────────────────────────────────────────

export async function uploadVehicleImage(file: File, orderId: string): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.vehicleImage);
  if (!check.ok) { console.warn('uploadVehicleImage rejected:', check.reason); return null; }
  const ext  = safeExt(file.name, ALLOWED_IMAGE_TYPES, 'jpg');
  const path = `${orderId}/vehicle.${ext}`;
  const { error } = await supabase.storage
    .from('vehicle-images')
    .upload(path, file, { upsert: true });
  if (error) { console.error('uploadVehicleImage:', error); return null; }
  const { data } = supabase.storage.from('vehicle-images').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadClaimPhoto(file: File, userId: string, index: number): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.claimPhoto);
  if (!check.ok) { console.warn('uploadClaimPhoto rejected:', check.reason); return null; }
  const ext  = safeExt(file.name, ALLOWED_IMAGE_TYPES, 'jpg');
  const path = `${userId}/${Date.now()}-${index}.${ext}`;
  const { error } = await supabase.storage
    .from('claim-photos')
    .upload(path, file, { upsert: true });
  if (error) { console.error('uploadClaimPhoto:', error); return null; }
  // Bucket privat: URL bergaya publik ini hanya penanda lokasi objek. Tampilkan
  // lewat resolveDocumentUrl / SecureDocImage (signed URL berumur pendek).
  const { data } = supabase.storage.from('claim-photos').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadPolicyDocument(file: File, orderNumber: string): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.policyDocument);
  if (!check.ok) { console.warn('uploadPolicyDocument rejected:', check.reason); return null; }
  const ext = safeExt(file.name, ALLOWED_PDF_TYPES, 'pdf');
  const path = `${orderNumber}/policy.${ext}`;
  const { error } = await supabase.storage
    .from('policy-documents')
    .upload(path, file, { upsert: true, contentType: 'application/pdf' });
  if (error) { console.error('uploadPolicyDocument:', error); return null; }
  const { data } = await supabase.storage.from('policy-documents').getPublicUrl(path);
  return data.publicUrl;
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
  fileName: string,
): Promise<UploadedOrderDoc | null> {
  // Sanitasi fileName mencegah path traversal (mis. "../../etc/passwd")
  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180);
  const path = `${orderNumber}/${safeFileName}`;
  const { error } = await supabase.storage
    .from('order-documents')
    .upload(path, blob, { upsert: true, contentType: blob.type || 'application/octet-stream' });
  if (error) { console.error('uploadOrderDocumentObject:', error); return null; }
  return { path, size: blob.size, mime: blob.type || 'application/octet-stream' };
}

/** Arsipkan PDF perjanjian mitra ke bucket privat agent-docs. */
export async function uploadAgentAgreementPdfBlob(
  blob: Blob,
  agentId: string,
  agreementNo: string,
): Promise<{ path: string; size: number } | null> {
  const safeNo = agreementNo.replace(/[^A-Za-z0-9_-]/g, '_');
  const path = `${agentId}/agreement-${safeNo}.pdf`;
  const { error } = await supabase.storage
    .from('agent-docs')
    .upload(path, blob, { upsert: true, contentType: 'application/pdf' });
  if (error) { console.error('uploadAgentAgreementPdfBlob:', error); return null; }
  return { path, size: blob.size };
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
  const ext  = safeExt(file.name, ALLOWED_IMAGE_TYPES, 'png');
  const path = `${insurerId}/logo.${ext}`;
  const { error } = await supabase.storage
    .from('insurer-logos')
    .upload(path, file, { upsert: true });
  if (error) { console.error('uploadInsurerLogo:', error); return null; }
  const { data } = supabase.storage.from('insurer-logos').getPublicUrl(path);
  return data.publicUrl;
}

export async function uploadLogoImage(file: File): Promise<string | null> {
  const check = validateUpload(file, UPLOAD_RULES.siteLogo);
  if (!check.ok) { console.warn('uploadLogoImage rejected:', check.reason); return null; }
  const ext  = safeExt(file.name, ALLOWED_IMAGE_TYPES, 'png');
  const path = `logo/logo.${ext}`;
  const { error } = await supabase.storage
    .from('website-assets')
    .upload(path, file, { upsert: true });
  if (error) { console.error('uploadLogoImage:', error); return null; }
  const { data } = supabase.storage.from('website-assets').getPublicUrl(path);
  return data.publicUrl;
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

  const safeSectionKey = sectionKey.replace(/[^a-z0-9_-]/gi, '_').slice(0, 64);
  const path = `sections/${safeSectionKey}.${ext}`;
  const { error } = await supabase.storage
    .from('website-assets')
    .upload(path, file, { upsert: true, contentType, cacheControl: '3600' });
  if (error) { console.error('uploadSectionImage:', error); return null; }
  const { data } = supabase.storage.from('website-assets').getPublicUrl(path);
  return data.publicUrl;
}

// ─── Agent Avatar & KTP Upload ────────────────────────────────────────────────

export async function uploadAgentAvatar(agentId: string, base64: string): Promise<string | null> {
  const parts = base64.split(',');
  const byteStr = atob(parts[1] ?? parts[0]);
  if (byteStr.length <= 0 || byteStr.length > UPLOAD_RULES.avatar.maxBytes) {
    console.warn('uploadAgentAvatar rejected: invalid avatar size');
    return null;
  }
  const arr = new Uint8Array(byteStr.length);
  for (let i = 0; i < byteStr.length; i++) arr[i] = byteStr.charCodeAt(i);
  const blob = new Blob([arr], { type: 'image/jpeg' });
  const path = `${agentId}/avatar.jpg`;
  const { error } = await supabase.storage.from('agent-profiles').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
  if (error) { console.error('uploadAgentAvatar:', error); return null; }
  const { data } = supabase.storage.from('agent-profiles').getPublicUrl(path);
  // Add cache-busting timestamp so the browser fetches the new image
  // instead of showing the old cached version
  const cacheBustUrl = `${data.publicUrl}?t=${Date.now()}`;
  await callGateway('update_my_profile', { profile_photo_url: cacheBustUrl }).then(() => {}, () => {});
  return cacheBustUrl;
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
  const rawExt = file.name.split('.').pop() ?? 'jpg';
  // Hanya ekstensi huruf, tanpa path traversal
  const ext = rawExt.replace(/[^a-z0-9]/gi, '').slice(0, 10) || 'jpg';
  const path = `${agentId}/ktp.${ext}`;
  const { error } = await supabase.storage.from('agent-docs').upload(path, file, { upsert: true, contentType: file.type });
  if (error) { console.error('uploadAgentKtp:', error); return null; }
  const { data } = supabase.storage.from('agent-docs').getPublicUrl(path);
  await callGateway('update_my_profile', { ktp_document_url: data.publicUrl }).catch(() => {});
  return data.publicUrl;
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

  // Sanitasi docType agar tidak bisa digunakan untuk path traversal
  // (mis. "../../etc/passwd"). Hanya alfanumerik, underscore, strip, max 64 char.
  const safeDocType = docType.replace(/[^a-z0-9_-]/gi, '_').slice(0, 64);
  const ext  = (file.name.split('.').pop() ?? 'bin').toLowerCase();
  const path = `${clientId}/${submissionId}/${safeDocType}-${Date.now()}.${ext}`;

  const { error: upErr } = await supabase.storage
    .from('b2b-documents')
    .upload(path, prepared.file, { upsert: false, contentType: prepared.file.type });
  if (upErr) {
    console.error('uploadB2BDocument storage:', upErr);
    lastB2BUploadError = `Unggah ditolak server: ${upErr.message}`;
    return null;
  }

  const { error: dbErr } = await supabase.from('sp_b2b_documents').insert({
    submission_id: submissionId,
    doc_type:      docType,
    file_name:     file.name,
    file_path:     path,
    file_size:     file.size,
    mime_type:     prepared.file.type,
  });
  if (dbErr) console.warn('sp_b2b_documents insert:', dbErr);

  return path;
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
  const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase();
  const safeSlot = (slot || 'foto').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'foto';
  const path = `${clientId}/vehicle-photos/${safeSlot}-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('b2b-documents')
    .upload(path, prepared.file, { upsert: false, contentType: prepared.file.type });
  if (upErr) return { error: `Unggah ditolak server: ${upErr.message}` };
  // 60 hari (= 5_184_000 detik) — cukup bagi admin memroses order, tidak
  // mengekspos file lebih lama dari yang perlu.
  const { data, error } = await supabase.storage
    .from('b2b-documents')
    .createSignedUrl(path, 60 * 24 * 60 * 60);
  if (error || !data?.signedUrl) return { error: `Gagal membuat URL foto: ${error?.message ?? 'URL kosong'}` };
  return { url: data.signedUrl, size_bytes: prepared.file.size };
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
  const ext = (file.name.split('.').pop() ?? 'pdf').toLowerCase();
  const safeSlot = (slot || 'dokumen').replace(/[^a-z0-9-]/gi, '').slice(0, 24) || 'dokumen';
  const path = `${clientId}/unit-documents/${safeSlot}-${Date.now()}.${ext}`;
  const { error: upErr } = await supabase.storage
    .from('b2b-documents')
    .upload(path, prepared.file, { upsert: false, contentType: prepared.file.type });
  if (upErr) return { error: `Unggah ditolak server: ${upErr.message}` };
  const { data, error } = await supabase.storage
    .from('b2b-documents')
    .createSignedUrl(path, 60 * 24 * 60 * 60);
  if (error || !data?.signedUrl) return { error: `Gagal membuat URL lampiran: ${error?.message ?? 'URL kosong'}` };
  return { url: data.signedUrl, size_bytes: prepared.file.size };
}

/** Upload an app navigation icon managed from the admin dashboard. */
export async function uploadPortalIcon(file: File, iconKey: string): Promise<string | null> {
  const ext = safeExt(file.name, ALLOWED_IMAGE_TYPES, 'png');
  const safeIconKey = iconKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const path = `app-icons/${safeIconKey}-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from('website-assets').upload(path, file, {
    upsert: false,
    contentType: file.type || 'image/png',
    cacheControl: '31536000',
  });
  if (error) { console.error('uploadPortalIcon:', error); return null; }
  const { data } = supabase.storage.from('website-assets').getPublicUrl(path);
  return data.publicUrl;
}
