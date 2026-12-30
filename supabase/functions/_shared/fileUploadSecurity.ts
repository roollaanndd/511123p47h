// fileUploadSecurity.ts — pemeriksaan berkas sebelum masuk storage.
//
// Gambar disusun ulang dari bagian yang memang gambar: EXIF (termasuk lokasi
// GPS), komentar, profil XMP, dan apa pun yang ditempel di belakang berkas
// tidak ikut tersimpan. Piksel tidak dikompres ulang, jadi foto yang dinilai AI
// dan dilihat asuransi sama dengan yang dikirim mitra.
//
// Sampai 30 Des 2026 langkah ini memakai pustaka imagescript, yang butuh kode
// native dan diimpor lewat variabel sehingga tidak pernah ikut terkirim ke
// Supabase. Semua unggahan gambar ditolak. Karena itu berkas ini sengaja tanpa
// pustaka luar.
export type RasterMime = 'image/jpeg' | 'image/png' | 'image/webp';

export interface NormalizedImage {
  bytes: Uint8Array;
  mime: RasterMime;
  ext: 'jpg' | 'png' | 'webp';
  width: number;
  height: number;
}

export function detectRasterMime(bytes: Uint8Array): RasterMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'image/png';
  if (bytes.length >= 12 && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return null;
}

function pngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return null;
  const read = (i: number) => bytes[i] * 0x1000000 + (bytes[i + 1] << 16) + (bytes[i + 2] << 8) + bytes[i + 3];
  return { width: read(16), height: read(20) };
}

function jpegDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) { i++; continue; }
    while (i < bytes.length && bytes[i] === 0xff) i++;
    if (i >= bytes.length) return null;
    const marker = bytes[i++];
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue;
    if (i + 1 >= bytes.length) return null;
    const length = (bytes[i] << 8) | bytes[i + 1];
    if (length < 2 || i + length > bytes.length) return null;
    if ([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(marker)) {
      if (length < 8) return null;
      return { height: (bytes[i + 3] << 8) | bytes[i + 4], width: (bytes[i + 5] << 8) | bytes[i + 6] };
    }
    i += length;
  }
  return null;
}

function webpDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 30) return null;
  const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
  if (chunk === 'VP8X') {
    const width = 1 + bytes[24] + (bytes[25] << 8) + (bytes[26] << 16);
    const height = 1 + bytes[27] + (bytes[28] << 8) + (bytes[29] << 16);
    return { width, height };
  }
  if (chunk === 'VP8L' && bytes[20] === 0x2f && bytes.length >= 25) {
    const width = 1 + (bytes[21] | ((bytes[22] & 0x3f) << 8));
    const height = 1 + ((bytes[22] >> 6) | (bytes[23] << 2) | ((bytes[24] & 0x0f) << 10));
    return { width, height };
  }
  if (chunk === 'VP8 ' && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
    return { width: ((bytes[26] | (bytes[27] << 8)) & 0x3fff), height: ((bytes[28] | (bytes[29] << 8)) & 0x3fff) };
  }
  return null;
}

const ascii = (bytes: Uint8Array, at: number, length: number): string =>
  String.fromCharCode(...bytes.subarray(at, at + length));

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}

/** Arah foto (1 sampai 8) dari EXIF; satu-satunya isi EXIF yang dipertahankan. */
function exifOrientation(payload: Uint8Array): number {
  if (payload.length < 22 || ascii(payload, 0, 6) !== 'Exif\0\0') return 1;
  const view = new DataView(payload.buffer, payload.byteOffset + 6, payload.length - 6);
  const little = view.getUint16(0) === 0x4949;
  if (!little && view.getUint16(0) !== 0x4d4d) return 1;
  const ifd = view.getUint32(4, little);
  if (ifd + 2 > view.byteLength) return 1;
  const count = view.getUint16(ifd, little);
  for (let i = 0; i < count; i++) {
    const at = ifd + 2 + i * 12;
    if (at + 12 > view.byteLength) return 1;
    if (view.getUint16(at, little) !== 0x0112) continue;
    const value = view.getUint16(at + 8, little);
    return value >= 1 && value <= 8 ? value : 1;
  }
  return 1;
}

const orientationSegment = (value: number): Uint8Array => new Uint8Array([
  0xff, 0xe1, 0x00, 0x22, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
  0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08,
  0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, value, 0x00, 0x00,
  0x00, 0x00, 0x00, 0x00,
]);

/** Foto biasa punya puluhan potongan. Ribuan potongan kecil hanya menghabiskan memori server. */
const MAX_PARTS = 4000;

function rebuildJpeg(bytes: Uint8Array): Uint8Array | null {
  const tables: Uint8Array[] = [];
  let orientation = 1;
  let frame = false;
  let quantization = false;
  let scans = 0;
  let seen = 0;
  let i = 2;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff || ++seen > MAX_PARTS) return null;
    while (i < bytes.length && bytes[i] === 0xff) i++;
    const marker = bytes[i++];
    if (marker === 0xd9) {
      if (!frame || !quantization || scans === 0) return null;
      return concat([
        bytes.subarray(0, 2),
        ...(orientation > 1 ? [orientationSegment(orientation)] : []),
        ...tables,
        new Uint8Array([0xff, 0xd9]),
      ]);
    }
    if (i + 2 > bytes.length) return null;
    const length = (bytes[i] << 8) | bytes[i + 1];
    if (length < 2 || i + length > bytes.length) return null;
    const payload = bytes.subarray(i + 2, i + length);
    const segment = () => concat([new Uint8Array([0xff, marker]), bytes.subarray(i, i + length)]);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (frame) return null;
      frame = true;
      tables.push(segment());
    } else if (marker === 0xdb || marker === 0xc4 || marker === 0xdd) {
      if (payload.length === 0) return null;
      if (marker === 0xdb) quantization = true;
      tables.push(segment());
    } else if (marker === 0xe1) {
      if (orientation === 1) orientation = exifOrientation(payload);
    } else if (marker === 0xe2 && ascii(payload, 0, 12) === 'ICC_PROFILE\0') {
      tables.push(segment());
    } else if (marker === 0xee && ascii(payload, 0, 5) === 'Adobe') {
      tables.push(segment());
    } else if (marker === 0xda) {
      if (!frame) return null;
      let end = i + length;
      const start = end;
      while (end + 1 < bytes.length
        && !(bytes[end] === 0xff && bytes[end + 1] !== 0x00 && !(bytes[end + 1] >= 0xd0 && bytes[end + 1] <= 0xd7))) end++;
      if (end + 1 >= bytes.length || end === start) return null;
      tables.push(concat([new Uint8Array([0xff, 0xda]), bytes.subarray(i, end)]));
      scans++;
      i = end;
      continue;
    } else if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) {
      return null;
    }
    i += length;
  }
  return null;
}

const CRC_TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const PNG_CHUNKS = new Set(['IHDR', 'PLTE', 'tRNS', 'sRGB', 'gAMA', 'cHRM', 'iCCP', 'IDAT', 'IEND']);

function rebuildPng(bytes: Uint8Array): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const parts = [bytes.subarray(0, 8)];
  let data = false;
  let seen = 0;
  for (let i = 8; i + 12 <= bytes.length;) {
    if (++seen > MAX_PARTS) return null;
    const length = view.getUint32(i);
    const end = i + 12 + length;
    if (end > bytes.length) return null;
    const type = ascii(bytes, i + 4, 4);
    if ((i === 8) !== (type === 'IHDR')) return null;
    if (PNG_CHUNKS.has(type)) {
      if (crc32(bytes.subarray(i + 4, i + 8 + length)) !== view.getUint32(i + 8 + length)) return null;
      parts.push(bytes.subarray(i, end));
    }
    if (type === 'IDAT') data = true;
    if (type === 'IEND') return data ? concat(parts) : null;
    i = end;
  }
  return null;
}

const WEBP_CHUNKS = new Set(['VP8 ', 'VP8L', 'VP8X', 'ALPH', 'ICCP']);

function rebuildWebp(bytes: Uint8Array, canvas: { width: number; height: number }): Uint8Array | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const total = 8 + view.getUint32(4, true);
  if (total > bytes.length) return null;
  const parts: Uint8Array[] = [];
  let pixels = false;
  let seen = 0;
  for (let i = 12; i + 8 <= total;) {
    if (++seen > MAX_PARTS) return null;
    const type = ascii(bytes, i, 4);
    const length = view.getUint32(i + 4, true);
    const end = i + 8 + length;
    if (end > total) return null;
    if (type === 'ANIM' || type === 'ANMF') return null;
    if (WEBP_CHUNKS.has(type)) {
      const chunk = new Uint8Array(8 + length + (length % 2));
      chunk.set(bytes.subarray(i, end));
      // Tanda EXIF, XMP, dan animasi dimatikan karena potongannya dibuang.
      if (type === 'VP8X') chunk[8] &= 0x30;
      if (type === 'VP8 ' || type === 'VP8L') {
        // Ukuran yang diperiksa ada di kepala berkas; isinya harus sama besar.
        const lead = new Uint8Array(30);
        lead.set(bytes.subarray(0, 12));
        lead.set(bytes.subarray(i, Math.min(end, i + 18)), 12);
        const frame = webpDimensions(lead);
        if (pixels || !frame || frame.width !== canvas.width || frame.height !== canvas.height) return null;
        pixels = true;
      }
      parts.push(chunk);
    }
    i = end + (length % 2);
  }
  if (!pixels) return null;
  const body = concat(parts);
  const head = new Uint8Array(12);
  head.set(bytes.subarray(0, 12));
  new DataView(head.buffer).setUint32(4, body.length + 4, true);
  return concat([head, body]);
}

const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' } as const;

/** Periksa gambar dan susun ulang tanpa metadata. null = bukan gambar yang sah. */
export async function normalizeRasterImage(
  input: Uint8Array,
  claimedMime: string,
  options: { maxBytes?: number; maxPixels?: number } = {},
): Promise<NormalizedImage | null> {
  const maxBytes = options.maxBytes ?? 10 * 1024 * 1024;
  const maxPixels = options.maxPixels ?? 12_000_000;
  if (!input.length || input.length > maxBytes) return null;
  const mime = detectRasterMime(input);
  if (!mime || mime !== claimedMime) return null;
  const dimensions = mime === 'image/jpeg' ? jpegDimensions(input)
    : mime === 'image/png' ? pngDimensions(input) : webpDimensions(input);
  if (!dimensions || dimensions.width < 1 || dimensions.height < 1 || dimensions.width * dimensions.height > maxPixels) return null;

  let bytes: Uint8Array | null = null;
  try {
    bytes = mime === 'image/jpeg' ? rebuildJpeg(input) : mime === 'image/png' ? rebuildPng(input) : rebuildWebp(input, dimensions);
  } catch {
    return null; // Panjang potongan menunjuk ke luar berkas.
  }
  return bytes ? { bytes, mime, ext: EXT[mime], ...dimensions } : null;
}

export function matchesFileSignature(bytes: Uint8Array, mime: string): boolean {
  if (mime.startsWith('image/')) return detectRasterMime(bytes) === mime;
  if (mime === 'application/pdf') {
    const head = new TextDecoder().decode(bytes.subarray(0, Math.min(bytes.length, 1024)));
    const tail = new TextDecoder().decode(bytes.subarray(Math.max(0, bytes.length - 2048)));
    return bytes.length >= 8 && head.includes('%PDF-') && tail.includes('%%EOF');
  }
  if (mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  }
  if (mime === 'application/vnd.ms-excel') {
    return bytes.length >= 8 && bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0;
  }
  if (mime === 'application/zip') {
    return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b
      && ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06));
  }
  if (mime === 'text/csv') return bytes.length > 0 && !bytes.subarray(0, Math.min(bytes.length, 4096)).includes(0);
  return false;
}
