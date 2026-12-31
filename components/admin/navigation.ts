// Model navigasi Admin CMS.
//
// 29 view lama tetap hidup dan tetap punya id sendiri — yang berubah hanya
// cara mencapainya: sidebar menampilkan 19 section dalam 6 grup, dan view
// yang saling berhubungan menjadi tab di dalam section. Dengan begitu tidak
// ada kapabilitas yang hilang, deep link lama tetap bekerja, dan badge
// antrean cukup dijumlahkan di level section.
//
// File ini sengaja bebas React: murni data, jadi tetap bisa diuji. Ikon tidak
// disimpan di sini — setiap tampilan merender ikon ilustrasi SurePath dari `id`
// item (ModuleIcon, kunci yang sama dengan Icon Manager).

import { UserRole } from '../../types';

// Admin Asuransi tidak punya menu di CMS (SEC-02): peran itu memakai /insurerapp.
const ALL_ROLES = Object.values(UserRole).filter(r => r !== UserRole.INSURANCE_ADMIN);

export interface NavSection {
  id: string;
  label: string;
  /** Urutan tab. Anak pertama adalah tujuan default saat section diklik. */
  childIds: string[];
}

export interface NavGroup {
  id: string;
  label: string;
  sections: NavSection[];
}

export const ADMIN_NAV: NavGroup[] = [
  // v2.23.0 — urutan grup mengikuti seberapa sering dibuka: kerja harian
  // (ringkasan, antrean polis & klaim, uang masuk/keluar) di atas, katalog
  // dan platform yang jarang diubah di bawah. Setiap view punya alamat
  // halaman sendiri — lihat adminRoutes.ts.
  {
    id: 'today',
    label: 'Hari Ini',
    sections: [
      { id: 'overview', label: 'Ringkasan', childIds: ['dashboard', 'ops_console', 'contact_leads', 'analytics'] },
      // v2.62.0 (Fase 2 usulan admin) — Antrean Review, Pesanan Polis dan
      // Dokumen dulu tiga menu untuk antrean polis yang sama. Sekarang satu
      // section "Antrean Kerja" dengan tab, di grup Hari Ini.
      { id: 'queue', label: 'Antrean Kerja', childIds: ['approvals', 'policy_orders', 'documents', 'endorsements'] },
    ],
  },
  {
    id: 'policies',
    label: 'Klaim',
    sections: [
      { id: 'claims', label: 'Klaim', childIds: ['claims_admin'] },
    ],
  },
  {
    id: 'money',
    label: 'Keuangan',
    sections: [
      { id: 'cash', label: 'Pembayaran & Penarikan', childIds: ['payments', 'withdrawals'] },
      { id: 'commission', label: 'Komisi', childIds: ['commission_ledger', 'manual_credit', 'credit_approvals'] },
      { id: 'finance', label: 'Laporan Keuangan', childIds: ['financial'] },
      // Pembukuan: jurnal berpasangan, mutasi bank, dan laporan akuntansi (docs/KEUANGAN_AKUNTANSI.md).
      { id: 'accounting', label: 'Pembukuan', childIds: ['acc_home', 'acc_requests', 'acc_bank', 'acc_insurer', 'acc_journal', 'acc_reports', 'acc_settings'] },
    ],
  },
  {
    id: 'partners',
    label: 'Mitra & Pengguna',
    sections: [
      { id: 'agents', label: 'Manajemen Mitra', childIds: ['agents', 'agent_agreements', 'tnc_admin'] },
      { id: 'b2b', label: 'Klien B2B', childIds: ['b2b'] },
      { id: 'workshops', label: 'Bengkel Rekanan', childIds: ['workshops'] },
      { id: 'users', label: 'Pengguna & Akses', childIds: ['user_mgmt', 'account_deletions'] },
    ],
  },
  {
    id: 'catalog',
    label: 'Katalog & Harga',
    sections: [
      { id: 'products', label: 'Produk & Tier', childIds: ['product_config', 'tier_promo'] },
      { id: 'insurers', label: 'Asuransi & Rate', childIds: ['insurers', 'ojk_rates', 'b2b_fleet_rates', 'b2b_plans'] },
      { id: 'vehicles', label: 'Harga Kendaraan', childIds: ['vehicle_pricelist'] },
    ],
  },
  {
    id: 'platform',
    label: 'Platform',
    sections: [
      { id: 'content', label: 'Konten Web', childIds: ['website_editor', 'portal_icons'] },
      // v2.23.0 — WA & Email CRM dipisah dari "AI & Pathy": keduanya kanal
      // pesan ke mitra/nasabah, bukan asisten AI.
      { id: 'comms', label: 'Komunikasi', childIds: ['wa_crm', 'email_crm'] },
      { id: 'ai', label: 'Pathy & AI', childIds: ['ai_admin', 'ai_finance', 'pathy_ai', 'pathy_logs'] },
      { id: 'audit', label: 'Jejak & Keamanan', childIds: ['activity_log', 'signup_log', 'security'] },
      { id: 'settings', label: 'Pengaturan', childIds: ['settings'] },
    ],
  },
];

export interface VisibleSection extends NavSection {
  /** Anak yang lolos filter peran/izin; selalu ≥1. */
  children: string[];
}

export interface VisibleGroup {
  group: NavGroup;
  sections: VisibleSection[];
}

/** Semua id view yang pernah ada di menu lama + leaf baru v2.8.0 — dipakai test cakupan. */
export const LEGACY_LEAF_IDS = [
  'dashboard', 'ops_console', 'analytics', 'contact_leads',
  'user_mgmt', 'account_deletions', 'payments', 'withdrawals',
  'policy_orders', 'approvals', 'claims_admin', 'endorsements', 'documents',
  'agents', 'agent_agreements', 'tnc_admin', 'commission_ledger', 'manual_credit', 'credit_approvals', 'b2b', 'workshops',
  'product_config', 'tier_promo', 'insurers', 'ojk_rates', 'b2b_fleet_rates', 'b2b_plans', 'financial',
  'acc_home', 'acc_requests', 'acc_bank', 'acc_insurer', 'acc_journal', 'acc_reports', 'acc_settings',
  'vehicle_pricelist', 'website_editor', 'portal_icons', 'ai_admin', 'ai_finance',
  'pathy_logs', 'pathy_ai', 'wa_crm', 'email_crm', 'activity_log', 'signup_log', 'security', 'settings',
] as const;

export const ALL_SECTION_IDS = ADMIN_NAV.flatMap(g => g.sections.map(s => s.id));

export const ALL_CHILD_IDS = ADMIN_NAV.flatMap(g => g.sections.flatMap(s => s.childIds));

export function sectionForLeaf(leafId: string): NavSection | undefined {
  for (const group of ADMIN_NAV) {
    for (const section of group.sections) {
      if (section.childIds.includes(leafId)) return section;
    }
  }
  return undefined;
}

export function groupForSection(sectionId: string): NavGroup | undefined {
  return ADMIN_NAV.find(g => g.sections.some(s => s.id === sectionId));
}

/**
 * Buang grup/section yang tidak punya satu pun anak yang boleh dilihat.
 * Urutan tab mengikuti `childIds`, bukan urutan izin.
 */
export function buildVisibleNav(allowedLeafIds: readonly string[]): VisibleGroup[] {
  const allowed = new Set(allowedLeafIds);
  const result: VisibleGroup[] = [];
  for (const group of ADMIN_NAV) {
    const sections: VisibleSection[] = [];
    for (const section of group.sections) {
      const children = section.childIds.filter(id => allowed.has(id));
      if (children.length > 0) sections.push({ ...section, children });
    }
    if (sections.length > 0) result.push({ group, sections });
  }
  return result;
}

// ── Definisi menu kanonik (dipindah dari AdminPortal) ────────────────────────
//
// Satu-satunya sumber kebenaran untuk: sidebar, izin per role di
// RolePermissionsView, dan command palette. Matriks izin di Pengaturan
// diturunkan dari sini — bukan disalin manual — supaya tidak bisa
// tidak-sinkron lagi (bug lama: 4 menu mati terdaftar, 11 menu nyata hilang,
// klik "Simpan" diam-diam mencabut akses menu yang tidak terdaftar).

export type AdminMenuItem =
  | { id: string; isSeparator: true; groupLabel: string; roles: readonly string[] }
  | { id: string; isSeparator?: false; label: string; roles: readonly string[] };

const PERAN_BUKU: readonly string[] = [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE, UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR];

export const ADMIN_MENU_ITEMS: AdminMenuItem[] = [
  // OVERVIEW
  { id: '_sep1', isSeparator: true, groupLabel: 'Overview',           roles: ALL_ROLES },
  { id: 'dashboard',        label: 'Dashboard', roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE] },
  { id: 'ops_console',      label: 'Konsol Operasi',           roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE] },
  { id: 'analytics',        label: 'Analitik',      roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE] },
  // v2.8.0 — antrean prospek form kontak publik (gap analysis: fitur operator
  // yang belum tercermin di admin; backend list/update_contact_leads sudah ada).
  { id: 'contact_leads',    label: 'Prospek Kontak',            roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // NASABAH & TRANSAKSI
  // Menu cleanup 2026-10-26 (before→after map in the redesign report):
  //  - 'users' (BizAdminView) removed — duplicate directory; its partner
  //    leaderboard now lives as the "Partner Aktif" tab of Kelola Akun.
  //  - 'transactions' (LedgerView) removed — a third read-only aggregation of
  //    data already managed in Pembayaran, Komisi and Penarikan.
  //  - 'reports' merged into 'financial' as its "Laporan Periode" tab.
  { id: '_sep2', isSeparator: true, groupLabel: 'Nasabah & Transaksi', roles: ALL_ROLES },
  { id: 'user_mgmt',        label: 'Pengguna & Akses',           roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // v2.28.0 — antrean hapus akun nasabah/mitra. Peran sama dengan gate
  // isCoreAdmin di data-gateway/actions/accountDeletion.ts.
  { id: 'account_deletions', label: 'Hapus Akun',              roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'payments',         label: 'Pembayaran Premi',      roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE, UserRole.ADMIN] },
  { id: 'withdrawals',      label: 'Penarikan Mitra',        roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE, UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR, UserRole.ADMIN] },
  // POLIS & KLAIM
  //  - 'inventory' (honest "module not connected" stub) removed from nav — a
  //    dead-end menu item; the component stays for future re-wiring.
  { id: '_sep3', isSeparator: true, groupLabel: 'Polis & Klaim',      roles: ALL_ROLES },
  { id: 'policy_orders',    label: 'Pesanan Polis',        roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'approvals',        label: 'Review Polis',  roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'claims_admin',     label: 'Antrean Klaim',     roles: [UserRole.MASTER_ADMIN] },
  { id: 'endorsements',     label: 'Endorsement',        roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'documents',        label: 'Dokumen',       roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // MITRA & KOMISI
  { id: '_sep4', isSeparator: true, groupLabel: 'Mitra & Komisi',     roles: ALL_ROLES },
  { id: 'agents',           label: 'Manajemen Mitra',        roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'agent_agreements', label: 'Perjanjian Mitra',     roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'tnc_admin',        label: 'Syarat & Ketentuan',   roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'commission_ledger',label: 'Buku Komisi',           roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE, UserRole.ADMIN] },
  // v2.7.58 — kredit manual untuk polis offline (two-person rule).
  // `manual_credit`: Finance/Admin/MASTER_ADMIN bisa mengajukan.
  // `credit_approvals`: hanya MASTER_ADMIN yang menyetujui / menolak.
  { id: 'manual_credit',    label: 'Kredit Manual',    roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE, UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR, UserRole.ADMIN] },
  { id: 'credit_approvals', label: 'Approval Kredit Manual', roles: [UserRole.MASTER_ADMIN] },
  { id: 'b2b',              label: 'Pengajuan B2B',       roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // v2.9.19 — direktori bengkel rekanan. Peran harus sama persis dengan
  // WORKSHOP_DIRECTORY_ROLES di data-gateway/actions/workshopPartners.ts
  // (dikecuali B2B_CLIENT yang punya portal sendiri).
  { id: 'workshops',        label: 'Direktori Bengkel', roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // PRODUK & ASURANSI
  { id: '_sep5', isSeparator: true, groupLabel: 'Produk & Asuransi',  roles: ALL_ROLES },
  { id: 'product_config',   label: 'Produk',         roles: [UserRole.MASTER_ADMIN] },
  { id: 'tier_promo',       label: 'Tier & Promo',             roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE_MANAGER] },
  { id: 'insurers',         label: 'Perusahaan Asuransi',       roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'ojk_rates',        label: 'Rate OJK',     roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'b2b_fleet_rates',  label: 'Rate Fleet B2B', roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE_MANAGER] },
  { id: 'b2b_plans',        label: 'Paket B2B',       roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN, UserRole.FINANCE_MANAGER] },
  // 'financial' absorbs the former 'reports' menu; ADMIN gains access to match
  // the reports audience it replaces.
  { id: 'financial',        label: 'Laporan Keuangan',      roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE, UserRole.ADMIN] },
  // Pembukuan. Peran sama dengan sp_acc_require('LIHAT') di database dan
  // PERAN_BUKU di accounting-api. OPERATOR sengaja tidak ada.
  { id: 'acc_home',         label: 'Ringkasan Keuangan',    roles: PERAN_BUKU },
  { id: 'acc_requests',     label: 'Catat & Setujui',       roles: PERAN_BUKU },
  { id: 'acc_bank',         label: 'Mutasi Bank',           roles: PERAN_BUKU },
  { id: 'acc_insurer',      label: 'Setoran & Komisi Asuransi', roles: PERAN_BUKU },
  { id: 'acc_journal',      label: 'Jurnal',                roles: PERAN_BUKU },
  { id: 'acc_reports',      label: 'Laba Rugi & Neraca',    roles: PERAN_BUKU },
  { id: 'acc_settings',     label: 'Pengaturan Pembukuan',  roles: PERAN_BUKU },
  // PLATFORM
  { id: '_sep6', isSeparator: true, groupLabel: 'Platform',           roles: ALL_ROLES },
  { id: 'vehicle_pricelist',label: 'Database Kendaraan',             roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'website_editor',   label: 'Editor Website',         roles: [UserRole.MASTER_ADMIN] },
  { id: 'portal_icons',     label: 'Icon Manager',       roles: [UserRole.MASTER_ADMIN] },
  { id: 'ai_admin',         label: 'Asisten AI Admin',             roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'ai_finance',       label: 'Asisten AI Keuangan',             roles: [UserRole.MASTER_ADMIN, UserRole.FINANCE] },
  { id: 'pathy_logs',       label: 'Rekaman Pathy',   roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // v2.8.0 — Pathy sebagai asisten operasional admin (toolset read-only).
  { id: 'pathy_ai',         label: 'Tanya Pathy',           roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'wa_crm',           label: 'WA CRM & Otomasi',      roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  // v2.11.0 — Email CRM (Resend): template, kampanye, riwayat. Admin inti saja:
  // kampanye menjangkau seluruh pengguna dan riwayat memuat alamat email.
  { id: 'email_crm',        label: 'Email CRM',      roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'activity_log',     label: 'Jejak Aktivitas',        roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'signup_log',       label: 'Log Pendaftaran',        roles: [UserRole.MASTER_ADMIN, UserRole.ADMIN] },
  { id: 'security',         label: 'Keamanan',     roles: [UserRole.MASTER_ADMIN] },
  { id: 'settings',         label: 'Pengaturan',    roles: [UserRole.MASTER_ADMIN] },
];

/** Leaf menu (tanpa separator) — satu-satunya daftar id yang sah. */
export const MENU_LEAF_ITEMS = ADMIN_MENU_ITEMS.filter(
  (m): m is Extract<AdminMenuItem, { isSeparator?: false }> => !m.isSeparator,
);

/** Matriks izin di Pengaturan diturunkan dari sini — anti-drift. */
export const PERMISSION_MENU_IDS: ReadonlyArray<{ id: string; label: string }> =
  MENU_LEAF_ITEMS.map(m => ({ id: m.id, label: m.label }));

/** Set id leaf yang diizinkan default untuk sebuah role (dari deklarasi menu). */
export function defaultPermissionsFor(role: string): string[] {
  return MENU_LEAF_ITEMS.filter(m => m.roles.includes(role)).map(m => m.id);
}

/** Kunci localStorage untuk override izin per role. */
export const SP_ROLE_PERMISSIONS_KEY = 'SP_ROLE_PERMISSIONS';

// ── Bar navigasi bawah per role (v2.62.0) ───────────────────────────────────
//
// Dulu empat tujuan yang sama untuk semua role (Ringkasan, Review, Polis,
// Klaim), jadi tim Keuangan hanya melihat Ringkasan di bar bawah karena
// tiga lainnya tidak boleh mereka buka. Sekarang tiap role punya tujuan
// tersibuknya sendiri, lalu sisa kursi diisi menu lain yang boleh dibuka.

export interface BottomNavItem { id: string; label: string }

const BOTTOM_NAV_LABEL: Record<string, string> = {
  dashboard: 'Ringkasan',
  approvals: 'Antrean',
  policy_orders: 'Polis',
  claims_admin: 'Klaim',
  withdrawals: 'Penarikan',
  payments: 'Pembayaran',
  commission_ledger: 'Komisi',
  financial: 'Laporan',
  agents: 'Mitra',
  ops_console: 'Operasi',
};

const FINANCE_ROLES = new Set<string>([UserRole.FINANCE, UserRole.FINANCE_MANAGER, UserRole.FINANCE_DIRECTOR]);

export const BOTTOM_NAV_PREFERENCE: Record<'finance' | 'default', string[]> = {
  finance: ['dashboard', 'withdrawals', 'payments', 'commission_ledger', 'financial'],
  default: ['dashboard', 'approvals', 'claims_admin', 'agents', 'policy_orders'],
};

/** Empat tujuan bar bawah untuk role ini, hanya yang boleh dibuka. */
export function bottomNavFor(role: string, allowedLeafIds: ReadonlySet<string>, slots = 4): BottomNavItem[] {
  const key = FINANCE_ROLES.has(role) ? 'finance' : 'default';
  const picked: string[] = [];
  for (const id of BOTTOM_NAV_PREFERENCE[key]) {
    if (picked.length >= slots) break;
    if (allowedLeafIds.has(id)) picked.push(id);
  }
  // Isi kursi kosong dengan menu lain yang boleh dibuka, urut sidebar.
  for (const id of ALL_CHILD_IDS) {
    if (picked.length >= slots) break;
    if (allowedLeafIds.has(id) && !picked.includes(id) && BOTTOM_NAV_LABEL[id]) picked.push(id);
  }
  return picked.map(id => ({ id, label: BOTTOM_NAV_LABEL[id] ?? id }));
}
