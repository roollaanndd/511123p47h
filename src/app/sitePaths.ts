// ─── Alamat situs publik (v2.70.0) ───────────────────────────────────────────
//
// Satu daftar untuk dua hal: route publik (public.tsx) dan transisi halaman
// (services/pageTransition.ts), yang hanya berlaku antar halaman situs, bukan
// saat masuk atau keluar portal aplikasi.

/** Halaman situs dengan komponen sendiri (lihat MARKETING_PAGES di public.tsx). */
export const MARKETING_PATHS = ['/products', '/ai', '/perusahaan', '/how-it-works', '/about', '/contact'] as const;

/** Halaman info statis (`/careers`, `/privacy`, …) yang dirender StaticInfoPage. */
export const STATIC_PAGES = ['careers', 'agents', 'partnership', 'privacy', 'terms', 'security', 'cookie', 'refund'] as const;

const PRODUCT_RE = /^\/product\/(car|travel|pa|property|health|climate)$/;
const BLOG_RE = /^\/blog(?:\/[a-z0-9-]+)?$/;

/** Apakah pathname ini halaman situs publik (beranda, produk, blog, info, kalkulator)? */
export function isWebsitePath(pathname: string): boolean {
  const p = pathname.split(/[?#]/)[0] || '/';
  if (p === '/' || p === '/kalkulator') return true;
  if ((MARKETING_PATHS as readonly string[]).includes(p)) return true;
  if ((STATIC_PAGES as readonly string[]).some(s => p === `/${s}`)) return true;
  return PRODUCT_RE.test(p) || BLOG_RE.test(p);
}
