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

const RELOADED_AT = 'sp_chunk_reload_ts';
const RELOAD_GAP_MS = 30_000;
const PROBE_TIMEOUT_MS = 10_000;
const ACTIVATE_TIMEOUT_MS = 30_000;

/** Skrip entri yang sedang berjalan, mis. "/assets/agent-AbC123.js". Kosong di server dev. */
const runningEntry = (): string | null =>
  document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;

/**
 * Tanya server: apakah rilisnya sudah berganti? Nama berkas entri memuat hash
 * isinya, jadi cangkang terbaru yang tidak lagi menyebut entri kita berarti
 * layar yang gagal dimuat memang sudah tidak ada. Server yang tidak menjawab
 * bukan bukti apa pun. Query membuat permintaan ini tidak dijawab pra-cache.
 */
async function serverHasNewRelease(): Promise<boolean> {
  const entry = runningEntry();
  // Entri `agent-….js` selalu dimuat oleh agent.html (rollupOptions.input).
  const shell = entry?.match(/\/assets\/([a-z]+)-/)?.[1];
  if (!entry || !shell) return false;
  const abort = new AbortController();
  const timer = window.setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(`/${shell}.html?rilis=${Date.now()}`, { cache: 'no-store', signal: abort.signal });
    if (!response.ok) return false;
    const html = await response.text();
    return html.includes(`/assets/${shell}-`) && !html.includes(entry);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timer);
  }
}

/** Pasang service worker rilis baru. False bila unduhannya gagal: yang lama tetap bertugas. */
async function activateNewWorker(): Promise<boolean> {
  const registration = await navigator.serviceWorker?.getRegistration();
  if (!registration) return true;
  try {
    await registration.update();
  } catch {
    return false;
  }
  const worker = registration.installing ?? registration.waiting;
  if (!worker) return true;
  return new Promise(resolve => {
    const timer = window.setTimeout(() => resolve(false), ACTIVATE_TIMEOUT_MS);
    const check = () => {
      if (worker.state !== 'activated' && worker.state !== 'redundant') return;
      window.clearTimeout(timer);
      resolve(worker.state === 'activated');
    };
    worker.addEventListener('statechange', check);
    check();
  });
}

let recovering = false;

/**
 * Sebuah layar gagal dimuat (`vite:preloadError`). Dua sebab yang tampak sama:
 *   • jaringan putus, juga saat `navigator.onLine` masih true (ada sinyal,
 *     tanpa data): jangan sentuh apa pun, salinan offline justru dibutuhkan;
 *   • rilis baru sudah menggantikan berkasnya: pasang service worker baru,
 *     buang aset lama, muat ulang sekali.
 * Service worker tidak pernah dicabut di sini.
 */
export async function recoverFromMissingChunk(): Promise<void> {
  if (recovering) return;
  recovering = true;
  try {
    let last = 0;
    try { last = Number(sessionStorage.getItem(RELOADED_AT) ?? 0); } catch { /* penyimpanan diblokir */ }
    if (Date.now() - last < RELOAD_GAP_MS) return;
    if (!(await serverHasNewRelease()) || !(await activateNewWorker())) return;
    try { sessionStorage.setItem(RELOADED_AT, String(Date.now())); } catch { /* penyimpanan diblokir */ }
    if ('caches' in window) await caches.delete('sp-assets').catch(() => false);
    window.location.reload();
  } finally {
    recovering = false;
  }
}

/** Dipasang sekali oleh index.tsx dan src/entries/boot.tsx. */
export function installMissingChunkRecovery(): void {
  window.addEventListener('vite:preloadError', () => { void recoverFromMissingChunk(); });
}
