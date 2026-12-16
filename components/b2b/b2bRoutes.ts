// Alamat halaman per menu Portal B2B (v2.23.0) — pola yang sama dengan
// Admin CMS (components/admin/adminRoutes.ts): satu domain, tanpa subdomain.
//
//   /b2bapps               → Dashboard
//   /b2bapps/<section>     → menu lain, mis. /b2bapps/quotes
//
// Slug memakai id section apa adanya (sudah huruf kecil + tanda hubung) karena
// portal ini dwibahasa: alamatnya netral bahasa, labelnya ikut bahasa pengguna.

export const B2B_BASE = '/b2bapps';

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
  const rest = p.slice(B2B_BASE.length + 1);
  return KNOWN.has(rest) ? (rest as B2BSection) : null;
}

// v2.32.0 — Menu portal diringkas dari 11 menjadi 7 (permintaan Roland,
// audit B2B). Setiap menu memuat satu atau beberapa section; section yang
// berbagi menu tampil sebagai tab di atas halaman. Alamat tiap section tidak
// berubah, jadi tautan lama (/b2bapps/analytics, /b2bapps/audit, …) tetap
// terbuka di menu barunya. Section pertama adalah tujuan saat menu diklik.
export const B2B_MENU = [
  { id: 'menu-home',    sections: ['dashboard', 'analytics'] },
  { id: 'menu-create',  sections: ['new-unit', 'new-quote', 'new-bulk', 'new-single'] },
  { id: 'menu-orders',  sections: ['batches', 'submissions', 'quotes'] },
  { id: 'payments',     sections: ['payments'] },
  { id: 'documents',    sections: ['documents'] },
  { id: 'menu-fleet',   sections: ['fleet', 'workshops'] },
  { id: 'menu-account', sections: ['profile', 'audit', 'faq'] },
] as const satisfies ReadonlyArray<{ id: string; sections: readonly B2BSection[] }>;

export type B2BMenuId = typeof B2B_MENU[number]['id'];

/** Menu yang memuat section ini; null bila section tidak dikenal. */
export function b2bMenuForSection(section: string): (typeof B2B_MENU)[number] | null {
  return B2B_MENU.find(m => (m.sections as readonly string[]).includes(section)) ?? null;
}

/** Section lain yang tampil sebagai tab bersama section ini (termasuk dirinya). */
export function b2bSiblingSections(section: string): readonly B2BSection[] {
  const menu = b2bMenuForSection(section);
  return menu ? menu.sections : [];
}
