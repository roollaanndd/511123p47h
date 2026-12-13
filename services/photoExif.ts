// photoExif.ts — baca data perangkat dari foto JPEG asli, sebelum dikompres.
//
// Kompresi canvas (compressImageBase64) membuang EXIF, jadi tanggal ambil
// dan aplikasi edit harus dibaca dari berkas asli di sisi klien. Hasilnya
// disimpan di sp_documents.meta.exif dan dipakai verify-survey-photos sebagai
// sinyal tambahan ("dilaporkan perangkat"), tidak pernah sebagai bukti
// tunggal. Parser minimal tanpa dependensi: hanya IFD0 (Make, Model,
// Software), Exif IFD (DateTimeOriginal, OffsetTimeOriginal) dan GPS IFD
// (lintang dan bujur, v2.25.0: dipakai untuk mendeteksi foto dari lokasi
// yang berbeda dalam satu set).

export interface PhotoGps {
  lat: number;
  lng: number;
}

export interface PhotoExifMeta {
  taken_at: string | null;
  software: string | null;
  device: string | null;
  gps: PhotoGps | null;
}

const EMPTY: PhotoExifMeta = { taken_at: null, software: null, device: null, gps: null };
// Zona default bila perangkat tidak mencatat offset (pasar SurePath: WIB).
const DEFAULT_OFFSET = '+07:00';

function readAscii(view: DataView, offset: number, count: number): string {
  let s = '';
  for (let i = 0; i < count && offset + i < view.byteLength; i++) {
    const c = view.getUint8(offset + i);
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s.trim();
}

function readIfd(
  view: DataView, tiffStart: number, ifdOffset: number, little: boolean,
  wanted: Set<number>,
): Map<number, string | number | number[]> {
  const out = new Map<number, string | number | number[]>();
  const base = tiffStart + ifdOffset;
  if (base + 2 > view.byteLength) return out;
  const count = view.getUint16(base, little);
  if (count > 512) return out;
  for (let i = 0; i < count; i++) {
    const entry = base + 2 + i * 12;
    if (entry + 12 > view.byteLength) break;
    const tag = view.getUint16(entry, little);
    if (!wanted.has(tag)) continue;
    const type = view.getUint16(entry + 2, little);
    const num = view.getUint32(entry + 4, little);
    if (type === 2) { // ASCII
      const at = num <= 4 ? entry + 8 : tiffStart + view.getUint32(entry + 8, little);
      out.set(tag, readAscii(view, at, Math.min(num, 128)));
    } else if (type === 4) { // LONG (pointer Exif IFD / GPS IFD)
      out.set(tag, view.getUint32(entry + 8, little));
    } else if (type === 5 && num >= 1 && num <= 3) { // RATIONAL (derajat, menit, detik)
      const at = tiffStart + view.getUint32(entry + 8, little);
      if (at + num * 8 > view.byteLength) continue;
      const vals: number[] = [];
      for (let k = 0; k < num; k++) {
        const n = view.getUint32(at + k * 8, little);
        const d = view.getUint32(at + k * 8 + 4, little);
        vals.push(d === 0 ? NaN : n / d);
      }
      out.set(tag, vals);
    }
  }
  return out;
}

/** "2026:12:10 14:03:22" + "+07:00" → ISO; null bila tidak valid. */
export function exifDateToIso(raw: string | undefined | null, offset?: string | null): string | null {
  const m = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(raw ?? '');
  if (!m) return null;
  const off = offset && /^[+-]\d{2}:\d{2}$/.test(offset) ? offset : DEFAULT_OFFSET;
  const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${off}`;
  const t = Date.parse(iso);
  if (!Number.isFinite(t) || Number(m[1]) < 2000) return null;
  return new Date(t).toISOString();
}

/** [derajat, menit, detik] + "N"/"S"/"E"/"W" → angka desimal; null bila tidak valid. */
export function gpsToDecimal(parts: unknown, ref: unknown, max: number): number | null {
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const [d, m = 0, s = 0] = parts as number[];
  if (![d, m, s].every((v) => Number.isFinite(v))) return null;
  let v = d + m / 60 + s / 3600;
  const r = String(ref ?? '').toUpperCase();
  if (r === 'S' || r === 'W') v = -v;
  if (Math.abs(v) > max) return null;
  return Math.round(v * 1e6) / 1e6;
}

/** Parse EXIF dari bytes JPEG. Tidak pernah melempar. */
export function parseJpegExif(buf: ArrayBuffer): PhotoExifMeta {
  try {
    const view = new DataView(buf);
    if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return EMPTY;
    let p = 2;
    while (p + 4 <= view.byteLength) {
      const marker = view.getUint16(p);
      if ((marker & 0xff00) !== 0xff00) return EMPTY;
      const len = view.getUint16(p + 2);
      if (marker === 0xffe1 && readAscii(view, p + 4, 4) === 'Exif') {
        const tiff = p + 10;
        const little = view.getUint16(tiff) === 0x4949;
        if (view.getUint16(tiff + 2, little) !== 0x2a) return EMPTY;
        const ifd0 = readIfd(view, tiff, view.getUint32(tiff + 4, little), little,
          new Set([0x010f, 0x0110, 0x0131, 0x0132, 0x8769, 0x8825]));
        let taken: string | null = null;
        const exifPtr = ifd0.get(0x8769);
        if (typeof exifPtr === 'number') {
          const sub = readIfd(view, tiff, exifPtr, little, new Set([0x9003, 0x9011]));
          taken = exifDateToIso(sub.get(0x9003) as string, sub.get(0x9011) as string);
        }
        if (!taken) taken = exifDateToIso(ifd0.get(0x0132) as string);
        const make = (ifd0.get(0x010f) as string) || '';
        const model = (ifd0.get(0x0110) as string) || '';
        const device = (model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`).trim();
        const software = ((ifd0.get(0x0131) as string) || '').trim();
        let gps: PhotoGps | null = null;
        const gpsPtr = ifd0.get(0x8825);
        if (typeof gpsPtr === 'number') {
          const g = readIfd(view, tiff, gpsPtr, little, new Set([1, 2, 3, 4]));
          const lat = gpsToDecimal(g.get(2), g.get(1), 90);
          const lng = gpsToDecimal(g.get(4), g.get(3), 180);
          // 0,0 adalah nilai kosong yang sering ditulis perangkat, bukan lokasi.
          if (lat !== null && lng !== null && !(lat === 0 && lng === 0)) gps = { lat, lng };
        }
        return {
          taken_at: taken,
          software: software ? software.slice(0, 80) : null,
          device: device ? device.slice(0, 80) : null,
          gps,
        };
      }
      if (marker === 0xffda) break; // awal data gambar: tidak ada EXIF
      p += 2 + len;
    }
    return EMPTY;
  } catch {
    return EMPTY;
  }
}

/** Baca EXIF dari File/Blob atau dataURL JPEG. Tidak pernah melempar. */
export async function readPhotoExif(source: Blob | string | null | undefined): Promise<PhotoExifMeta> {
  try {
    if (!source) return EMPTY;
    if (typeof source === 'string') {
      if (!/^data:image\/jpe?g/i.test(source)) return EMPTY;
      const body = source.split(',')[1] ?? '';
      // Segmen EXIF selalu di awal berkas; 128 KB pertama sudah cukup.
      const head = atob(body.slice(0, 175_000));
      const arr = new Uint8Array(head.length);
      for (let i = 0; i < head.length; i++) arr[i] = head.charCodeAt(i);
      return parseJpegExif(arr.buffer);
    }
    const head = source.slice(0, 131_072);
    return parseJpegExif(await head.arrayBuffer());
  } catch {
    return EMPTY;
  }
}
