export type RasterMime = 'image/jpeg' | 'image/png' | 'image/webp';
const IMAGE_SCRIPT_MODULE: string = 'npm:imagescript@1.3.0';

export interface NormalizedImage {
  bytes: Uint8Array;
  mime: 'image/jpeg' | 'image/png';
  ext: 'jpg' | 'png';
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

export async function normalizeRasterImage(
  input: Uint8Array,
  claimedMime: string,
  options: { maxBytes?: number; maxPixels?: number; maxEdge?: number; jpegQuality?: number } = {},
): Promise<NormalizedImage | null> {
  const maxBytes = options.maxBytes ?? 10 * 1024 * 1024;
  const maxPixels = options.maxPixels ?? 12_000_000;
  const maxEdge = options.maxEdge ?? 2400;
  if (!input.length || input.length > maxBytes) return null;
  const actualMime = detectRasterMime(input);
  if (!actualMime || actualMime !== claimedMime) return null;
  const dimensions = actualMime === 'image/jpeg' ? jpegDimensions(input)
    : actualMime === 'image/png' ? pngDimensions(input) : webpDimensions(input);
  if (!dimensions || dimensions.width < 1 || dimensions.height < 1 || dimensions.width * dimensions.height > maxPixels) return null;

  try {
    const { Image } = await import(/* @vite-ignore */ IMAGE_SCRIPT_MODULE);
    const image = await Image.decode(input);
    if (image.width !== dimensions.width || image.height !== dimensions.height) return null;
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    image.resize(Math.max(1, Math.round(image.width * scale)), Math.max(1, Math.round(image.height * scale)));
    if (actualMime === 'image/png') {
      return { bytes: await image.encode(), mime: 'image/png', ext: 'png', width: image.width, height: image.height };
    }
    return {
      bytes: await image.encodeJPEG(options.jpegQuality ?? 88),
      mime: 'image/jpeg', ext: 'jpg', width: image.width, height: image.height,
    };
  } catch {
    return null;
  }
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
