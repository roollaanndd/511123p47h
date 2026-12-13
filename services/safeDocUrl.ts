// Penjaga terakhir sebelum URL dokumen dipakai sebagai <img src> atau dibuka
// di tab baru. resolveDocumentUrl() mengembalikan URL apa adanya bila bukan
// URL storage yang dikenal, jadi nilai dari database atau gateway tidak boleh
// langsung masuk ke DOM tanpa dicek skemanya (CodeQL js/xss-through-dom).

const SAFE_RASTER_DATA_URI = /^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i;

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

/**
 * Mengembalikan URL yang aman untuk dibuka (https, http lokal, blob dari asal
 * yang sama, atau path relatif di asal yang sama). Selain itu null.
 */
export function safeDocumentHref(raw: string | null | undefined, origin = currentOrigin()): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//') || /[\r\n\t]/.test(trimmed)) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed, origin);
  } catch {
    return null;
  }
  // Hasil selalu disusun ulang dengan awalan skema yang tetap, jadi nilai
  // masukan tidak pernah menentukan skema URL yang dipakai browser.
  const rest = parsed.href.slice(parsed.protocol.length);
  if (parsed.protocol === 'https:') return 'https:' + rest;
  if (parsed.protocol === 'http:' && (isLocalHost(parsed.hostname) || parsed.origin === origin)) return 'http:' + rest;
  if (parsed.protocol === 'blob:' && trimmed.startsWith(`blob:${origin}/`)) {
    return 'blob:' + trimmed.slice('blob:'.length);
  }
  return null;
}

/** Seperti safeDocumentHref, ditambah data URI gambar raster untuk <img src>. */
export function safeDocumentImageSrc(raw: string | null | undefined, origin = currentOrigin()): string | null {
  const data = typeof raw === 'string' ? SAFE_RASTER_DATA_URI.exec(raw.trim()) : null;
  if (data) return 'data:image/' + data[1].toLowerCase() + ';base64,' + data[2].replace(/\s+/g, '');
  return safeDocumentHref(raw, origin);
}

function currentOrigin(): string {
  return typeof window !== 'undefined' && window.location ? window.location.origin : 'https://invalid.local';
}
