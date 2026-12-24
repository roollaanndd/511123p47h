// Penjaga terakhir sebelum URL dokumen dipakai sebagai <img src> atau dibuka
// di tab baru. resolveDocumentUrl() mengembalikan URL apa adanya bila bukan
// URL storage yang dikenal, jadi nilai dari database atau gateway tidak boleh
// langsung masuk ke DOM tanpa dicek skemanya (CodeQL js/xss-through-dom).

const SAFE_RASTER_DATA_URI = /^data:image\/(png|jpe?g|webp|gif);base64,([a-z0-9+/=\s]+)$/i;
const STATIC_BASE = 'https://surepath.invalid';

function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1';
}

function isSameOriginAsWindow(targetOrigin: string): boolean {
  if (typeof window === 'undefined' || !window.location) return false;
  return targetOrigin === window.location.origin;
}

/**
 * Mengembalikan URL yang aman untuk dibuka (https, http lokal, blob dari asal
 * yang sama, atau path relatif di asal yang sama). Selain itu null.
 */
export function safeDocumentHref(raw: string | null | undefined, explicitOrigin?: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.startsWith('//') || /[\r\n\t<>"']/.test(trimmed)) return null;

  // Relative same-origin path (e.g. "/assets/ktp.png")
  if (trimmed.startsWith('/')) {
    let rel: URL;
    try {
      rel = new URL(trimmed, explicitOrigin ?? STATIC_BASE);
    } catch {
      return null;
    }
    if (explicitOrigin) {
      if (rel.origin !== new URL(explicitOrigin).origin) return null;
      return rel.toString();
    }
    if (rel.origin !== STATIC_BASE) return null;
    return `${rel.pathname}${rel.search}${rel.hash}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol === 'https:') return parsed.toString();
  if (parsed.protocol === 'http:') {
    const allowedOrigin = explicitOrigin ? parsed.origin === explicitOrigin : isSameOriginAsWindow(parsed.origin);
    if (isLocalHost(parsed.hostname) || allowedOrigin) return parsed.toString();
    return null;
  }
  if (parsed.protocol === 'blob:') {
    let inner: URL;
    try {
      inner = new URL(parsed.pathname);
    } catch {
      return null;
    }
    const allowedOrigin = explicitOrigin ? inner.origin === explicitOrigin : isSameOriginAsWindow(inner.origin);
    if (allowedOrigin) return parsed.toString();
    return null;
  }
  return null;
}

/** Seperti safeDocumentHref, ditambah data URI gambar raster untuk <img src>. */
export function safeDocumentImageSrc(raw: string | null | undefined, explicitOrigin?: string): string | null {
  const data = typeof raw === 'string' ? SAFE_RASTER_DATA_URI.exec(raw.trim()) : null;
  if (data) return 'data:image/' + data[1].toLowerCase() + ';base64,' + data[2].replace(/\s+/g, '');
  return safeDocumentHref(raw, explicitOrigin);
}
