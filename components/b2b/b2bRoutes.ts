// Alamat halaman per menu Portal B2B (v2.23.0) — pola yang sama dengan
// Admin CMS (components/admin/adminRoutes.ts): satu domain, tanpa subdomain.
//
//   /b2bapps               → Dashboard
//   /b2bapps/<section>     → menu lain, mis. /b2bapps/quotes
//   /b2bapps/berkas/<id>   → Dashboard dengan satu berkas terbuka (v2.86.0),
//                            mis. /b2bapps/berkas/batch-<uuid>
//   /b2bapps/<menu>?berkas=<id> → berkas yang sama, terbuka di dalam menunya
//                            (v2.87.0: Order, Pengajuan, Penawaran;
//                            v2.90.0: Klaim)
//
// Slug memakai id section apa adanya (sudah huruf kecil + tanda hubung) karena
// portal ini dwibahasa: alamatnya netral bahasa, labelnya ikut bahasa pengguna.

import { bacaIdBerkas } from '../../services/berkas';

export const B2B_BASE = '/b2bapps';
const B2B_BERKAS = `${B2B_BASE}/berkas/`;

// 'wacrm' dicabut (audit B2B): /b2bapps/wacrm kini tidak dikenal sehingga
// portal membuka Dashboard dan merapikan alamatnya (replaceState).
export const B2B_SECTIONS = [
  'dashboard', 'fleet',
  // v2.112.0: satu pintu. Empat formulirnya tetap beralamat sendiri.
  'new', 'new-quote', 'new-unit', 'new-single', 'new-bulk',
  'submissions', 'batches', 'quotes', 'claims', 'workshops',
  'payments', 'audit', 'analytics', 'documents', 'faq', 'profile',
] as const;

export type B2BSection = typeof B2B_SECTIONS[number];

const KNOWN = new Set<string>(B2B_SECTIONS);

/** Menu yang isinya berkas: berkasnya terbuka di sebelah daftar menu itu. */
export const B2B_MENU_BERKAS = ['batches', 'submissions', 'quotes', 'claims'] as const;
export type B2BMenuBerkas = typeof B2B_MENU_BERKAS[number];
export const adalahMenuBerkas = (section: string): section is B2BMenuBerkas => (B2B_MENU_BERKAS as readonly string[]).includes(section);

export function isB2BPath(pathname: string): boolean {
  return pathname === B2B_BASE || pathname.startsWith(`${B2B_BASE}/`);
}

export function b2bPathForSection(section: string): string {
  return section === 'dashboard' || !KNOWN.has(section) ? B2B_BASE : `${B2B_BASE}/${section}`;
}

/** Section untuk sebuah pathname; null bila di luar /b2bapps atau tak dikenal. */
export function b2bSectionFromPath(pathname: string): B2BSection | null {
  const p = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  if (p === B2B_BASE) return 'dashboard';
  if (!p.startsWith(`${B2B_BASE}/`)) return null;
  if (b2bBerkasFromPath(p)) return 'dashboard';
  const rest = p.slice(B2B_BASE.length + 1);
  return KNOWN.has(rest) ? (rest as B2BSection) : null;
}

/** Berkas yang disebut alamat; null bila tidak ada atau bentuknya tidak dikenal. */
export function b2bBerkasFromPath(pathname: string): string | null {
  const p = pathname.toLowerCase().replace(/\/+$/, '');
  return p.startsWith(B2B_BERKAS) ? bacaIdBerkas(p.slice(B2B_BERKAS.length)) : null;
}

/** Berkas yang disebut alamat lengkap, di Beranda maupun di dalam menu. */
export function b2bBerkasFromLocation(loc: { pathname: string; search: string }): string | null {
  const section = b2bSectionFromPath(loc.pathname);
  return section && adalahMenuBerkas(section)
    ? bacaIdBerkas(new URLSearchParams(loc.search).get('berkas'))
    : b2bBerkasFromPath(loc.pathname);
}

/** Alamat halaman yang sedang tampil: menu, atau berkas yang terbuka di dalamnya. */
export function b2bAlamat(section: string, berkas: string | null): string {
  const aman = bacaIdBerkas(berkas);
  if (!aman) return b2bPathForSection(section);
  if (section === 'dashboard') return b2bBerkasPath(aman);
  return adalahMenuBerkas(section) ? `${b2bPathForSection(section)}?berkas=${aman}` : b2bPathForSection(section);
}

/** Alamat satu berkas. Isinya hanya id; server tetap memeriksa kepemilikannya. */
export function b2bBerkasPath(id: string): string {
  const aman = bacaIdBerkas(id);
  return aman ? `${B2B_BERKAS}${aman}` : B2B_BASE;
}
