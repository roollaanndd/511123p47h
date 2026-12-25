// Alamat halaman per menu Portal B2B (v2.23.0) — pola yang sama dengan
// Admin CMS (components/admin/adminRoutes.ts): satu domain, tanpa subdomain.
//
//   /b2bapps               → Dashboard
//   /b2bapps/<section>     → menu lain, mis. /b2bapps/quotes
//   /b2bapps/berkas/<id>   → Dashboard dengan satu berkas terbuka (v2.85.0),
//                            mis. /b2bapps/berkas/batch-<uuid>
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
  'new-quote', 'new-unit', 'new-single', 'new-bulk',
  'submissions', 'batches', 'quotes', 'workshops',
  'payments', 'audit', 'analytics', 'documents', 'faq', 'profile',
] as const;

export type B2BSection = typeof B2B_SECTIONS[number];

const KNOWN = new Set<string>(B2B_SECTIONS);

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

/** Alamat satu berkas. Isinya hanya id; server tetap memeriksa kepemilikannya. */
export function b2bBerkasPath(id: string): string {
  const aman = bacaIdBerkas(id);
  return aman ? `${B2B_BERKAS}${aman}` : B2B_BASE;
}
