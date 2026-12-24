import { portalShellFor } from './pwaNavigation';

/**
 * Alamat yang perlu disimpan service worker sesudah kunjungan PERTAMA.
 * Kunjungan itu dimuat sebelum service worker mengendalikan halaman, jadi
 * cangkang portal (/agapps) dan layarnya belum lewat cache mana pun.
 * Query dan hash tidak ikut: bisa memuat token masuk.
 */
export function urlsToWarm(page: { origin: string; pathname: string }, loaded: string[]): string[] {
  const assets = loaded.filter(url => url.startsWith(`${page.origin}/assets/`) && /\.(?:js|css)$/.test(url));
  const shell = portalShellFor(page.pathname) ? [page.origin + page.pathname] : [];
  return [...new Set([...shell, ...assets])];
}

/** Kirim ke rute cache Workbox (pesan bawaan CACHE_URLS). */
export async function warmCacheAfterFirstVisit(): Promise<void> {
  const { active } = await navigator.serviceWorker.ready;
  const loaded = performance.getEntriesByType('resource').map(entry => entry.name);
  active?.postMessage({ type: 'CACHE_URLS', payload: { urlsToCache: urlsToWarm(window.location, loaded) } });
}

/**
 * index.tsx dan boot.tsx menangani `vite:preloadError` dengan menghapus cache,
 * mencabut service worker, lalu memuat ulang: benar untuk aset basi sesudah
 * rilis, tetapi saat offline itu mematikan app. Saat offline cukup biarkan
 * layar galat yang tampil. Harus dipasang sebelum kedua penangan itu.
 */
export function keepWorkerWhenOffline(): void {
  window.addEventListener('vite:preloadError', event => {
    if (!navigator.onLine) event.stopImmediatePropagation();
  });
}
