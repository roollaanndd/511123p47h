// c2paReader.ts — baca Content Credentials (C2PA) dari berkas foto asli di HP.
//
// Memakai @contentauth/c2pa-web (SDK resmi Content Authenticity Initiative,
// MIT): pembaca c2pa-rs dalam WebAssembly yang jalan di web worker.
//
// Biaya: WASM ±9,3 MB (±3,4 MB terkompresi). Karena itu:
//   - modul SDK dan WASM baru dimuat saat berkas benar-benar punya tanda
//     manifest (hasC2paMarker). Kebanyakan foto HP tidak punya, jadi tidak
//     ada unduhan sama sekali;
//   - dimuat sekali per sesi, lalu dipakai ulang;
//   - dibatasi waktu (READ_TIMEOUT_MS). Bila lewat atau gagal, hasilnya
//     UNREAD (catatan 0 poin), foto tetap bisa dipakai.
//
// Worker dimuat dari berkas sendiri (c2pa_worker.js) di https, karena CSP
// produksi (vercel.json) tidak mengizinkan worker dari blob:. Di dev (http
// localhost) SDK memakai worker blob bawaannya.
//
// Fungsi di sini tidak pernah melempar.
import {
  EMPTY_C2PA, hasC2paMarker, summarizeC2paStore, unreadC2pa, type C2paSummary,
} from '../supabase/functions/_shared/surveyPhotoC2pa';

export const READ_TIMEOUT_MS = 15_000;

type C2paModule = typeof import('@contentauth/c2pa-web');
type C2paHandle = Awaited<ReturnType<C2paModule['createC2pa']>>;

let handle: Promise<{ mod: C2paModule; c2pa: C2paHandle }> | null = null;

function loadC2pa(): Promise<{ mod: C2paModule; c2pa: C2paHandle }> {
  if (!handle) {
    handle = (async () => {
      const [mod, wasm, worker] = await Promise.all([
        import('@contentauth/c2pa-web'),
        import('@contentauth/c2pa-web/resources/c2pa.wasm?url'),
        import('@contentauth/c2pa-web/c2pa_worker?url'),
      ]);
      const workerUrl = new URL(worker.default, window.location.href);
      const c2pa = await mod.createC2pa({
        wasmSrc: wasm.default,
        ...(workerUrl.protocol === 'https:' ? { workerSrc: workerUrl } : {}),
      });
      return { mod, c2pa };
    })();
    // Gagal memuat (jaringan putus) boleh dicoba lagi di foto berikutnya.
    handle.catch(() => { handle = null; });
  }
  return handle;
}

class TimeoutError extends Error {}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new TimeoutError('timeout')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

/**
 * Ringkasan C2PA dari bytes berkas ASLI (sebelum kompresi, karena kompresi
 * canvas membuang manifest). `mime` = jenis berkas asli.
 */
export async function readC2paSummary(bytes: Uint8Array | null, mime: string | null): Promise<C2paSummary> {
  if (!bytes || !hasC2paMarker(bytes)) return { ...EMPTY_C2PA, editActions: [], tools: [] };
  let stage: 'load' | 'read' = 'load';
  try {
    return await withTimeout((async () => {
      const { mod, c2pa } = await loadC2pa();
      stage = 'read';
      const blob = new Blob([bytes as BlobPart], { type: mime || 'image/jpeg' });
      const reader = await mod.Reader.fromBlob(c2pa, mime || undefined, blob);
      if (!reader) return { ...EMPTY_C2PA, editActions: [], tools: [] };
      try {
        return summarizeC2paStore(await reader.manifestStore());
      } finally {
        await reader.free().catch(() => undefined);
      }
    })(), READ_TIMEOUT_MS);
  } catch (e) {
    if (e instanceof TimeoutError) return unreadC2pa('TIMEOUT');
    return unreadC2pa(stage === 'load' ? 'LOAD_FAILED' : 'READ_FAILED');
  }
}
