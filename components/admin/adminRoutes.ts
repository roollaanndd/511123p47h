// Alamat halaman per menu Admin CMS (v2.23.0).
//
// Setiap view admin punya alamat sendiri di domain yang sama, mis.
// /admin/keuangan atau /admin/komisi/kredit-manual. Alasannya:
//   • menu bisa di-bookmark dan dibagikan ke rekan kerja;
//   • tombol back/forward browser berpindah antar menu;
//   • deep link tetap membuka layar yang benar setelah login.
// Sengaja TIDAK memakai subdomain: satu origin berarti satu sesi login, satu
// CSP, satu service worker dan satu manifest PWA (scope /admin).
//
// Bentuk alamat:
//   /admin                      → Dashboard (Ringkasan)
//   /admin/<section>            → tab pertama section tsb
//   /admin/<section>/<tab>      → tab lain di section yang sama
// Alamat lama yang masih beredar dialihkan (replaceState) ke bentuk kanonik:
//   /admin/<id-view-lama>       → mis. /admin/policy_orders → /admin/polis
//   garis miring di akhir, huruf besar, dan /admin/ringkasan → /admin
//
// File ini murni data + fungsi (tanpa React) supaya bisa diuji langsung.

import { ADMIN_NAV, LEGACY_LEAF_IDS, sectionForLeaf } from './navigation';

export const ADMIN_BASE = '/admin';

/** Slug alamat per section. Huruf kecil, kata dipisah tanda hubung. */
export const SECTION_SLUGS: Record<string, string> = {
  overview: 'ringkasan',
  queue: 'antrean',
  claims: 'klaim',
  cash: 'pembayaran',
  commission: 'komisi',
  finance: 'keuangan',
  agents: 'mitra',
  b2b: 'b2b',
  workshops: 'bengkel',
  users: 'pengguna',
  products: 'produk',
  insurers: 'asuransi',
  vehicles: 'kendaraan',
  content: 'konten',
  ai: 'ai',
  comms: 'komunikasi',
  audit: 'audit',
  settings: 'pengaturan',
};

/**
 * Slug tab untuk view yang BUKAN tab pertama section-nya. Tab pertama
 * memakai alamat section saja, jadi tidak perlu slug.
 */
export const TAB_SLUGS: Record<string, string> = {
  ops_console: 'konsol-operasi',
  contact_leads: 'prospek',
  analytics: 'analitik',
  policy_orders: 'polis',
  endorsements: 'endorsement',
  documents: 'dokumen',
  withdrawals: 'penarikan',
  manual_credit: 'kredit-manual',
  credit_approvals: 'persetujuan-kredit',
  agent_agreements: 'perjanjian',
  tnc_admin: 'syarat-ketentuan',
  tier_promo: 'tier-promo',
  ojk_rates: 'rate-ojk',
  b2b_fleet_rates: 'rate-fleet-b2b',
  b2b_plans: 'paket-b2b',
  portal_icons: 'ikon',
  ai_finance: 'asisten-keuangan',
  pathy_ai: 'tanya-pathy',
  pathy_logs: 'rekaman-pathy',
  email_crm: 'email',
  security: 'keamanan',
  account_deletions: 'hapus-akun',
};

/** Alamat kanonik sebuah view. View tak dikenal jatuh ke /admin. */
export function pathForLeaf(leafId: string): string {
  if (leafId === 'dashboard') return ADMIN_BASE;
  const section = sectionForLeaf(leafId);
  if (!section) return ADMIN_BASE;
  const sectionSlug = SECTION_SLUGS[section.id];
  if (!sectionSlug) return ADMIN_BASE;
  const isDefaultTab = section.childIds[0] === leafId;
  if (isDefaultTab) return `${ADMIN_BASE}/${sectionSlug}`;
  const tabSlug = TAB_SLUGS[leafId];
  return tabSlug ? `${ADMIN_BASE}/${sectionSlug}/${tabSlug}` : `${ADMIN_BASE}/${sectionSlug}`;
}

// Peta balik dibangun sekali dari data di atas, jadi tidak bisa tidak-sinkron.
const PATH_TO_LEAF = new Map<string, string>();
for (const group of ADMIN_NAV) {
  for (const section of group.sections) {
    for (const leafId of section.childIds) {
      PATH_TO_LEAF.set(pathForLeaf(leafId), leafId);
    }
    // Alamat section selalu membuka tab pertamanya — termasuk /admin/ringkasan.
    const sectionSlug = SECTION_SLUGS[section.id];
    if (sectionSlug) PATH_TO_LEAF.set(`${ADMIN_BASE}/${sectionSlug}`, section.childIds[0]);
  }
}

const LEGACY_IDS = new Set<string>(LEGACY_LEAF_IDS);

// v2.62.0 — alamat sebelum Antrean Kerja digabung, supaya bookmark lama tetap
// membuka layar yang sama dan dialihkan ke alamat kanonik yang baru.
const LEGACY_PATH_ALIASES: Record<string, string> = {
  [`${ADMIN_BASE}/review`]: 'approvals',
  [`${ADMIN_BASE}/polis`]: 'policy_orders',
  [`${ADMIN_BASE}/polis/endorsement`]: 'endorsements',
  [`${ADMIN_BASE}/polis/dokumen`]: 'documents',
};

export interface AdminPathResolution {
  /** View yang dituju, atau null bila alamat tidak dikenal. */
  leafId: string | null;
  /** Alamat kanonik untuk view tsb (null bila tidak dikenal). */
  canonicalPath: string | null;
}

/** true bila pathname berada di wilayah Admin CMS (/admin atau /admin/...). */
export function isAdminPath(pathname: string): boolean {
  return pathname === ADMIN_BASE || pathname.startsWith(`${ADMIN_BASE}/`);
}

function normalise(pathname: string): string {
  let p = pathname;
  try { p = decodeURIComponent(p); } catch { /* alamat rusak: pakai apa adanya */ }
  p = p.toLowerCase().replace(/\/+/g, '/').replace(/\/+$/, '');
  return p || '/';
}

/** Terjemahkan pathname menjadi view admin + alamat kanoniknya. */
export function resolveAdminPath(pathname: string): AdminPathResolution {
  const p = normalise(pathname);
  if (!isAdminPath(p)) return { leafId: null, canonicalPath: null };
  if (p === ADMIN_BASE) return { leafId: 'dashboard', canonicalPath: ADMIN_BASE };

  const direct = PATH_TO_LEAF.get(p);
  if (direct) return { leafId: direct, canonicalPath: pathForLeaf(direct) };

  const alias = LEGACY_PATH_ALIASES[p];
  if (alias) return { leafId: alias, canonicalPath: pathForLeaf(alias) };

  // Alamat lama: /admin/<id-view> (mis. /admin/policy_orders atau
  // /admin/policy-orders). Hanya satu segmen yang dikenali.
  const rest = p.slice(ADMIN_BASE.length + 1);
  if (!rest.includes('/')) {
    const legacy = rest.replace(/-/g, '_');
    if (LEGACY_IDS.has(legacy)) return { leafId: legacy, canonicalPath: pathForLeaf(legacy) };
  }

  return { leafId: null, canonicalPath: null };
}

/**
 * Klik kiri biasa tanpa tombol pengubah. Klik lain (Ctrl/Cmd/Shift/Alt atau
 * tombol tengah) diserahkan ke browser supaya "buka di tab baru" tetap jalan.
 */
export function isPlainLeftClick(event: {
  button: number; metaKey: boolean; ctrlKey: boolean; shiftKey: boolean; altKey: boolean;
  defaultPrevented?: boolean;
}): boolean {
  return !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** Judul tab browser untuk sebuah view admin. */
export function adminDocumentTitle(leafId: string, label?: string): string {
  const name = leafId === 'dashboard' ? 'Dashboard' : (label ?? 'Admin CMS');
  return `${name} · Admin SurePath`;
}
