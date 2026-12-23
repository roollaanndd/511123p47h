// surveyPhotoMeta.ts — siapkan foto survei untuk dinilai Pathy (v2.26.0).
//
// Skor foto dihitung di server (verify-survey-photos). Sebagian sinyalnya
// hanya bisa dibaca dari BERKAS ASLI di perangkat, karena kompresi canvas
// membuangnya: nama berkas, jenis berkas asli, tanggal ambil, aplikasi edit,
// lokasi GPS, dan penanda gambar buatan AI (C2PA/IPTC/parameter generator).
//
// Modul ini:
//   1. membaca sinyal itu sekali dari berkas asli,
//   2. mengompres foto sekali (1600 px) dan MENGINGAT hasilnya, sehingga
//      foto yang dinilai saat pengecekan awal sama persis byte-nya dengan
//      foto yang diarsipkan bersama order. Itu membuat skor tidak berubah
//      ketika dinilai ulang setelah order dibuat.
//   3. mencatat meta untuk foto yang hanya tersimpan sebagai dataURL di
//      wizard (StepSurvey, B2B), supaya nama berkas asli tidak hilang.
//
// Semua fungsi di sini tidak pernah melempar.
import { parseJpegExif, type PhotoGps } from './photoExif';
import { c2paAiMarkers, type C2paSummary } from '../supabase/functions/_shared/surveyPhotoC2pa';

export interface SurveyPhotoClientMeta {
  file_name: string | null;
  original_mime: string | null;
  taken_at: string | null;
  software: string | null;
  device: string | null;
  gps: PhotoGps | null;
  ai_markers: string[];
  /**
   * v2.62.0: ringkasan Content Credentials (C2PA) dari berkas asli, dibaca
   * dengan @contentauth/c2pa-web (services/c2paReader.ts). null = belum dibaca.
   */
  c2pa?: C2paSummary | null;
}

export interface PreparedSurveyPhoto {
  /** Foto terkompresi (JPEG 1600 px) sebagai dataURL. */
  dataUrl: string;
  meta: SurveyPhotoClientMeta;
}

export const EMPTY_CLIENT_META: SurveyPhotoClientMeta = {
  file_name: null, original_mime: null, taken_at: null, software: null,
  device: null, gps: null, ai_markers: [], c2pa: null,
};

// Penanda yang ditulis generator gambar AI ke dalam berkas. C2PA saja BUKAN
// penanda AI (kamera dan aplikasi biasa juga menulisnya), jadi yang dicari
// adalah istilah sumber digital IPTC untuk media buatan AI dan jejak alat
// generator yang umum. Isi manifest C2PA dibaca terpisah dengan SDK resmi
// (withC2pa); hanya sumber digital AI di manifest yang menjadi penanda.
// geminiService dimuat saat dipakai, supaya modul ini tetap ringan dan
// fungsi murninya (scanAiMarkers, metaFromBytes) bisa diuji tanpa Supabase.
async function compressImageBase64(src: string, maxPx: number): Promise<string> {
  const mod = await import('./geminiService');
  return mod.compressImageBase64(src, maxPx);
}

const AI_MARKERS: Array<{ label: string; re: RegExp }> = [
  { label: 'IPTC: trainedAlgorithmicMedia', re: /trainedAlgorithmicMedia/ },
  { label: 'IPTC: compositeWithTrainedAlgorithmicMedia', re: /compositeWithTrainedAlgorithmicMedia/ },
  { label: 'Midjourney', re: /Midjourney/i },
  { label: 'DALL-E', re: /DALL[·\-_ ]?E/ },
  { label: 'Stable Diffusion', re: /Stable[ _-]?Diffusion/i },
  { label: 'Adobe Firefly', re: /Adobe Firefly/i },
  { label: 'Parameter generator (Steps/Sampler)', re: /Steps: ?\d+, ?Sampler:/ },
];

/** Cari penanda AI di bytes berkas (awal dan akhir berkas). */
export function scanAiMarkers(bytes: Uint8Array): string[] {
  try {
    const HEAD = 262_144;
    const TAIL = 65_536;
    const parts = bytes.length <= HEAD + TAIL
      ? [bytes]
      : [bytes.subarray(0, HEAD), bytes.subarray(bytes.length - TAIL)];
    let text = '';
    for (const p of parts) {
      for (let i = 0; i < p.length; i += 0x8000) {
        text += String.fromCharCode(...p.subarray(i, i + 0x8000));
      }
    }
    return AI_MARKERS.filter((m) => m.re.test(text)).map((m) => m.label);
  } catch {
    return [];
  }
}

function dataUrlBytes(dataUrl: string): Uint8Array | null {
  try {
    const body = dataUrl.split(',')[1] ?? '';
    const bin = atob(body);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return arr;
  } catch {
    return null;
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result ?? ''));
    r.onerror = () => reject(new Error('Gagal membaca berkas'));
    r.readAsDataURL(blob);
  });
}

/** Baca meta dari bytes berkas asli. */
export function metaFromBytes(bytes: Uint8Array | null, fileName: string | null, mime: string | null): SurveyPhotoClientMeta {
  if (!bytes) return { ...EMPTY_CLIENT_META, file_name: fileName, original_mime: mime };
  const exif = parseJpegExif(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return {
    file_name: fileName ? fileName.slice(0, 160) : null,
    original_mime: mime ? mime.toLowerCase().slice(0, 40) : null,
    taken_at: exif.taken_at,
    software: exif.software,
    device: exif.device,
    gps: exif.gps,
    ai_markers: scanAiMarkers(bytes),
  };
}

/**
 * Tambahkan ringkasan C2PA ke meta. Penanda AI dari C2PA digabung ke
 * ai_markers (aturan AI_METADATA yang sudah ada), tanpa duplikat.
 */
export function withC2pa(meta: SurveyPhotoClientMeta, c2pa: C2paSummary | null): SurveyPhotoClientMeta {
  if (!c2pa) return meta;
  const markers = [...meta.ai_markers];
  for (const m of c2paAiMarkers(c2pa)) if (!markers.includes(m)) markers.push(m);
  return { ...meta, ai_markers: markers, c2pa };
}

async function readC2pa(bytes: Uint8Array | null, mime: string | null): Promise<C2paSummary | null> {
  try {
    const mod = await import('./c2paReader');
    return await mod.readC2paSummary(bytes, mime);
  } catch {
    return null;
  }
}

// ── Catatan meta untuk foto yang disimpan wizard sebagai dataURL ────────────
// Kunci: dataURL itu sendiri (string identik = foto identik).
const registry = new Map<string, SurveyPhotoClientMeta>();
const REGISTRY_MAX = 40;

/**
 * Baca berkas yang baru dipilih pengguna: kembalikan dataURL aslinya dan
 * catat meta-nya, supaya meta tetap ada walau wizard hanya menyimpan dataURL.
 */
export async function readSurveyPhotoFile(file: File): Promise<{ dataUrl: string; meta: SurveyPhotoClientMeta }> {
  let meta: SurveyPhotoClientMeta = { ...EMPTY_CLIENT_META, file_name: file.name || null, original_mime: file.type || null };
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    meta = metaFromBytes(bytes, file.name || null, file.type || null);
    meta = withC2pa(meta, await readC2pa(bytes, file.type || null));
  } catch { /* meta minimal sudah cukup */ }
  const dataUrl = await blobToDataUrl(file);
  rememberSurveyPhotoMeta(dataUrl, meta);
  return { dataUrl, meta };
}

export function rememberSurveyPhotoMeta(dataUrl: string, meta: SurveyPhotoClientMeta): void {
  if (!dataUrl) return;
  if (registry.size >= REGISTRY_MAX) {
    const first = registry.keys().next().value;
    if (first !== undefined) registry.delete(first);
  }
  registry.set(dataUrl, meta);
}

export function recalledSurveyPhotoMeta(dataUrl: string): SurveyPhotoClientMeta | null {
  return registry.get(dataUrl) ?? null;
}

// ── Kompresi yang diingat ───────────────────────────────────────────────────
const preparedFiles = new WeakMap<File, Promise<PreparedSurveyPhoto>>();
const preparedStrings = new Map<string, Promise<PreparedSurveyPhoto>>();

async function prepareFromDataUrl(source: string, known: SurveyPhotoClientMeta | null): Promise<PreparedSurveyPhoto> {
  const mime = /^data:([^;,]+)/.exec(source)?.[1] ?? null;
  let meta = known;
  if (!meta) {
    const bytes = dataUrlBytes(source);
    meta = withC2pa(metaFromBytes(bytes, null, mime), await readC2pa(bytes, mime));
  }
  const dataUrl = await compressImageBase64(source, 1600);
  return { dataUrl, meta };
}

/**
 * Siapkan satu foto survei: meta dari berkas asli + foto terkompresi.
 * Hasil untuk sumber yang sama selalu sama (diingat), jadi pengecekan awal
 * dan arsip order memakai byte yang identik.
 */
export function prepareSurveyPhoto(source: File | string): Promise<PreparedSurveyPhoto> {
  if (typeof source === 'string') {
    const hit = preparedStrings.get(source);
    if (hit) return hit;
    const p = prepareFromDataUrl(source, recalledSurveyPhotoMeta(source));
    if (preparedStrings.size >= REGISTRY_MAX) {
      const first = preparedStrings.keys().next().value;
      if (first !== undefined) preparedStrings.delete(first);
    }
    preparedStrings.set(source, p);
    return p;
  }
  const hit = preparedFiles.get(source);
  if (hit) return hit;
  const p = (async () => {
    const { dataUrl: raw, meta } = await readSurveyPhotoFile(source);
    const dataUrl = await compressImageBase64(raw, 1600);
    return { dataUrl, meta };
  })();
  preparedFiles.set(source, p);
  return p;
}
