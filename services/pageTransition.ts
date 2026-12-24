// ─── Transisi halaman situs (v2.68.0) ────────────────────────────────────────
//
// Pindah halaman di situs publik memakai View Transitions API bila tersedia
// (Chrome/Edge 111+, Safari 18+): halaman lama memudar, halaman baru masuk
// dengan geser 8px. Gayanya di styles.css (::view-transition-*). Browser lain,
// atau pengguna dengan prefers-reduced-motion, tetap memakai animasi #root
// (.sp-page-enter) yang sudah ada di App.tsx.
//
// Hanya mengubah CARA tampilan berganti. Urutan pushState → setState →
// scrollTo di App.tsx tetap sama; `update` selalu dipanggil tepat sekali.

import { flushSync } from 'react-dom';
import { isWebsitePath } from '../src/app/sitePaths';

type StartViewTransition = (cb: () => void) => { finished: Promise<void> };

function reducedMotion(): boolean {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
}

/** Perlu animasi antar halaman untuk perpindahan ini? */
export function shouldAnimatePageChange(from: string, to: string): boolean {
  if (from === to) return false;
  return isWebsitePath(from) && isWebsitePath(to);
}

function supportsViewTransition(): boolean {
  return typeof document !== 'undefined'
    && typeof (document as unknown as { startViewTransition?: unknown }).startViewTransition === 'function';
}

/**
 * True bila perpindahan ini dianimasikan oleh View Transitions, sehingga
 * animasi #root lama (.sp-page-enter di App.tsx) tidak perlu ikut berjalan.
 */
export function usesViewTransition(from: string, to: string): boolean {
  return supportsViewTransition() && shouldAnimatePageChange(from, to) && !reducedMotion();
}

/**
 * Jalankan `update` (yang mengganti halaman) di dalam view transition bila
 * perpindahan ini antar halaman situs dan browser mendukungnya.
 */
export function runPageTransition(from: string, to: string, update: () => void): void {
  const doc = typeof document === 'undefined'
    ? null
    : (document as unknown as { startViewTransition?: StartViewTransition });
  if (!doc?.startViewTransition || !usesViewTransition(from, to)) {
    update();
    return;
  }
  let ran = false;
  const once = () => { if (!ran) { ran = true; flushSync(update); } };
  try {
    const vt = doc.startViewTransition.call(document, once);
    // Transisi yang dibatalkan browser (mis. tab tersembunyi) tetap harus mengganti halaman.
    vt.finished.catch(() => { /* animasi gagal: halaman sudah berganti */ }).finally(once);
  } catch {
    once();
  }
}
