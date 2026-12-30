// orderFix.ts: mitra memperbaiki order yang ditolak atau diminta melengkapi.
//
// Berkas baru diunggah dan didaftarkan lebih dulu, lalu order dikirim ulang.
// Bila ada satu saja berkas yang gagal, order tidak dikirim ulang, supaya
// asuransi tidak menerima perbaikan yang setengah jadi. Aturan kolom, sudut
// foto dan alasan milik server (supabase/functions/_shared/orderRevision.ts).

import { callGateway } from './db';
import type { SpPolicyOrder } from './dbTypes';
import { compressImageBase64 } from './geminiService';
import { buildOrderDocPayload, dataUrlToBlob, fileToDataUrl } from './orderDocuments';
import { uploadOrderDocumentObject, type UploadedOrderDoc } from './storage';
import { prepareSurveyPhoto, type SurveyPhotoClientMeta } from './surveyPhotoMeta';
import { requestSurveyPhotoVerification } from './surveyPhotoVerification';
import { slotLabel, type RevisionErrors, type RevisionField } from '../supabase/functions/_shared/orderRevision';

export type FixDocKey = 'STNK' | 'KTP' | 'BSTK' | 'PRIOR_POLICY' | 'OTHER';

/** Dokumen yang bisa ditambah mitra. KTP diganti NPWP untuk nasabah perusahaan. */
export const FIX_DOCS: ReadonlyArray<{ key: FixDocKey; label: string; docType: string; kind?: string }> = [
  { key: 'STNK', label: 'STNK', docType: 'STNK' },
  { key: 'KTP', label: 'KTP atau NPWP', docType: 'KTP' },
  { key: 'BSTK', label: 'BSTK atau BAST', docType: 'OTHER', kind: 'BSTK' },
  { key: 'PRIOR_POLICY', label: 'Polis sebelumnya', docType: 'OTHER', kind: 'PRIOR_POLICY' },
  { key: 'OTHER', label: 'Dokumen lain', docType: 'OTHER' },
];

/** Satu berkas pilihan mitra: foto per sudut (`photo:front`) atau dokumen (`doc:STNK`). */
export type FixFileKey = `photo:${string}` | `doc:${FixDocKey}`;
export type FixFiles = Partial<Record<FixFileKey, File>>;

export const MAX_FIX_PDF_BYTES = 4 * 1024 * 1024;
const MAX_FIX_IMAGE_BYTES = 25 * 1024 * 1024;

export function fixFileLabel(key: FixFileKey): string {
  const [jenis, isi] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
  return jenis === 'photo' ? `Foto ${slotLabel(isi).toLowerCase()}` : FIX_DOCS.find((d) => d.key === isi)?.label ?? 'Dokumen lain';
}

/** Pesan salah untuk berkas yang dipilih, atau null bila bisa dipakai. */
export function fixFileProblem(key: FixFileKey, file: Pick<File, 'type' | 'size'>): string | null {
  const pdf = file.type === 'application/pdf';
  if (pdf && key.startsWith('photo:')) return 'Pilih foto, bukan PDF.';
  if (!pdf && !file.type.startsWith('image/')) return key.startsWith('photo:') ? 'Pilih berkas foto.' : 'Pilih foto atau PDF.';
  if (file.size <= 0) return 'Berkasnya kosong. Pilih berkas lain.';
  if (pdf && file.size > MAX_FIX_PDF_BYTES) return 'PDF paling besar 4 MB.';
  if (!pdf && file.size > MAX_FIX_IMAGE_BYTES) return 'Foto paling besar 25 MB.';
  return null;
}

type Uploaded = Parameters<typeof buildOrderDocPayload>[0][number];

async function uploadOne(orderNumber: string, key: FixFileKey, file: File): Promise<Uploaded> {
  const isi = key.slice(key.indexOf(':') + 1);
  if (key.startsWith('photo:')) {
    const fileName = `survey-${isi}.jpg`;
    const prepared = await prepareSurveyPhoto(file);
    const photo: SurveyPhotoClientMeta = prepared.meta;
    const uploaded = await uploadOrderDocumentObject(dataUrlToBlob(prepared.dataUrl), orderNumber, fileName);
    return { docType: 'SURVEY_PHOTO', fileName, uploaded, slot: isi, photo };
  }
  const doc = FIX_DOCS.find((d) => d.key === isi) ?? FIX_DOCS[FIX_DOCS.length - 1];
  const base = doc.key.toLowerCase().replace(/_/g, '-');
  let uploaded: UploadedOrderDoc | null;
  let fileName: string;
  if (file.type === 'application/pdf') {
    fileName = `${base}.pdf`;
    uploaded = await uploadOrderDocumentObject(file, orderNumber, fileName);
  } else {
    fileName = `${base}.jpg`;
    uploaded = await uploadOrderDocumentObject(dataUrlToBlob(await compressImageBase64(await fileToDataUrl(file), 1600)), orderNumber, fileName);
  }
  return { docType: doc.docType, fileName, uploaded, kind: doc.kind };
}

export interface AttachFixResult {
  /** Berkas yang sudah terdaftar di order; tidak perlu dikirim lagi. */
  done: FixFileKey[];
  failed: FixFileKey[];
}

/** Unggah dan daftarkan berkas. Tidak melempar: yang gagal kembali sebagai daftar. */
export async function attachFixFiles(orderNumber: string, files: FixFiles): Promise<AttachFixResult> {
  const entries = (Object.entries(files) as Array<[FixFileKey, File | undefined]>).filter((e): e is [FixFileKey, File] => Boolean(e[1]));
  const failed: FixFileKey[] = [];
  const sent: Array<{ key: FixFileKey; upload: Uploaded }> = [];
  for (const [key, file] of entries) {
    try {
      const upload = await uploadOne(orderNumber, key, file);
      if (upload.uploaded) sent.push({ key, upload }); else failed.push(key);
    } catch (e) {
      console.warn('[orderFix] unggah:', e instanceof Error ? e.message : e);
      failed.push(key);
    }
  }
  if (sent.length === 0) return { done: [], failed };
  const { error } = await callGateway('orders_attach_documents', {
    order_number: orderNumber, docs: buildOrderDocPayload(sent.map((s) => s.upload), orderNumber),
  });
  if (error) {
    console.warn('[orderFix] daftar dokumen:', error);
    return { done: [], failed: [...failed, ...sent.map((s) => s.key)] };
  }
  // Foto baru dinilai ulang di server; hasilnya tersimpan di order, tidak ditunggu.
  if (sent.some((s) => s.upload.docType === 'SURVEY_PHOTO')) void requestSurveyPhotoVerification(orderNumber);
  return { done: sent.map((s) => s.key), failed };
}

export interface ResubmitResult {
  ok: boolean;
  order: SpPolicyOrder | null;
  sppaNeeded: boolean;
  /** Kosong bila berhasil. */
  error: string;
  code: string | null;
  fields: RevisionErrors;
  slots: string[];
}

const GAGAL_KIRIM = 'Perbaikan belum terkirim. Periksa koneksi internet, lalu coba lagi.';

/** Kirim ulang order. Server memeriksa pemilik, kolom, foto yang diminta, dan alasannya. */
export async function resubmitOrder(orderId: string, changes: Partial<Record<RevisionField, string>>, note: string): Promise<ResubmitResult> {
  const res = await callGateway('resubmit_order', { order_id: orderId, changes, note }) as {
    data?: { order?: SpPolicyOrder; sppa_needed?: boolean }; error?: string; code?: string; fields?: RevisionErrors; slots?: string[];
  };
  if (res.data?.order) return { ok: true, order: res.data.order, sppaNeeded: Boolean(res.data.sppa_needed), error: '', code: null, fields: {}, slots: [] };
  const raw = typeof res.error === 'string' ? res.error : '';
  // Server versi lama belum mengenal aksi ini; jangan tampilkan pesan teknisnya.
  const error = /unknown action|forbidden: admin/i.test(raw)
    ? 'Kirim ulang belum aktif di server SurePath. Coba lagi beberapa saat lagi.'
    : !raw || /^gateway error|request timeout|failed to fetch|network|load failed/i.test(raw) ? GAGAL_KIRIM : raw;
  return { ok: false, order: null, sppaNeeded: false, error, code: res.code ?? null, fields: res.fields ?? {}, slots: res.slots ?? [] };
}
