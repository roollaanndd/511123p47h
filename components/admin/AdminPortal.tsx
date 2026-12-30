// AdminPortal.tsx — tuan rumah /admin (v2.94.0: rangka Meja kerja).
//
// Rangkanya sama dengan Portal B2B dan Portal Asuransi: rel menu, bar atas,
// pencarian Ctrl K, notifikasi, dan menu bawah di HP. Semua pekerjaan yang
// menunggu SurePath dimuat sekali di sini (useBerkasAdmin) lalu dipakai Beranda,
// menu, hitungan di rel, dan pencarian, supaya angkanya sama di semua tempat.
//
// Yang tidak berubah: izin menu per peran (navigation.ts dan matriks di
// Pengaturan), alamat halaman (adminRoutes.ts), dan isi menu yang bukan berkas.
import React, { useState, useEffect, useMemo, useRef, useCallback, Component, lazy, Suspense } from 'react';
import '../../src/styles/portal-modernization.css';
import '../../src/styles/portal-clear.css';
import '../../src/styles/admin-craft.css';
import '../../src/styles/admin-v4.css';
import '../../src/styles/dash-terrace.css';
import '../../src/styles/meja.css';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BarChart3, Building2, ChevronLeft, ChevronRight, ExternalLink, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { UserRole } from '../../types';
import { kelompokBerkas, type JenisBerkas } from '../../services/berkas';
import { getAdminNotifications, markAdminNotificationRead, type SpAdminNotification } from '../../services/supabaseService';
import { useToast } from '../ui/Toast';
import { SurePathLogo } from '../Navbar';
import { APPS } from '../shared/AppSwitcher';
import { IconStyleProvider } from '../shared/iconStyle';
import { scrollPortalToTop } from '../shared/scrollReset';
import { applyDarkMode, readDarkMode } from '../shared/theme';
import ScreenWatermark, { maskIdentity } from '../shared/dna/ScreenWatermark';
import { OverlayPortal } from '../ui/OverlayPortal';
import PortalFrame, { type LabelRangka } from '../shared/meja/PortalFrame';
import LembarCari, { usePintasanCari, type AksiCari } from '../shared/meja/LembarCari';
import LembarKabar, { type Kabar } from '../shared/meja/LembarKabar';
import Lembar from '../shared/meja/Lembar';
import { kapan } from '../shared/meja/format';
import type { B2BMobileNavLabels } from '../b2b/dashboard/mobileNav';
import { ADMIN_MENU_ITEMS as MENU_ITEMS } from './navigation';
import { pathForLeaf, resolveAdminPath, isAdminPath, isPlainLeftClick, adminDocumentTitle } from './adminRoutes';
import { AdminToastProvider, AdminStyles, AdminPageSkeleton, ADMIN_VIEW_SKELETON_VARIANT } from './dashboard/ui';
import InsurerAppShortcut from './InsurerAppShortcut';
import BerandaAdmin from './meja/BerandaAdmin';
import { PenyediaAdmin } from './meja/PanelAdmin';
import { namaPeran } from '../../lib/namaAdmin';
import { useBerkasAdmin } from './meja/useBerkasAdmin';
import { adalahMenuBerkasAdmin, bacaIsiAlamat, tulisAlamatAdmin, type IsiAlamat } from './meja/alamatAdmin';
import { GRUP_TERLIPAT, MENU, menuSerumpun, menuUntukCari, susunRel, tabBawah } from './meja/menuAdmin';
import { ikonKabar, tujuanKabar } from './meja/kabarAdmin';

// Setiap menu dimuat saat dibuka, supaya halaman pertama tetap ringan.
const MenuAdmin = lazy(() => import('./meja/MenuAdmin'));
const AngkaBisnis = lazy(() => import('./meja/AngkaBisnis'));
const KeamananAdmin = lazy(() => import('./meja/KeamananAdmin'));
const LogPendaftaranAdmin = lazy(() => import('./meja/LogPendaftaranAdmin'));
const PengaturanAdmin = lazy(() => import('./meja/PengaturanAdmin'));
const AgentManagementView = lazy(() => import('./AdminViews').then(m => ({ default: m.AgentManagementView })));
const UserManagementView = lazy(() => import('./AdminViews').then(m => ({ default: m.UserManagementView })));
const PembayaranAdmin = lazy(() => import('./meja/PembayaranAdmin'));
const RingkasanKeuangan = lazy(() => import('./keuangan/RingkasanKeuangan'));
const CatatSetujui = lazy(() => import('./keuangan/CatatSetujui'));
const MutasiBank = lazy(() => import('./keuangan/MutasiBank'));
const SetoranAsuransi = lazy(() => import('./keuangan/SetoranAsuransi'));
const JurnalAdmin = lazy(() => import('./keuangan/JurnalAdmin'));
const LaporanAkuntansi = lazy(() => import('./keuangan/LaporanAkuntansi'));
const PengaturanPembukuan = lazy(() => import('./keuangan/PengaturanPembukuan'));
const OpsConsoleView = lazy(() => import('./OpsConsoleView'));
const PathyTranscriptsView = lazy(() => import('./PathyTranscriptsView'));
const PathyAiView = lazy(() => import('./PathyAiView'));
const ActivityLogView = lazy(() => import('./ActivityLogView'));
const ProductConfigAdmin = lazy(() => import('./ProductConfigAdmin'));
const FinancialAdmin = lazy(() => import('./FinancialAdmin'));
const CommissionLedger = lazy(() => import('./CommissionLedger'));
const ManualCommissionRequestView = lazy(() => import('./ManualCommissionRequest'));
const ManualCommissionApprovalView = lazy(() => import('./ManualCommissionApproval'));
const AgentAgreementsAdmin = lazy(() => import('./AgentAgreementsAdmin'));
const InsurerAdmin = lazy(() => import('./InsurerAdmin'));
const OjkRateAdmin = lazy(() => import('./OjkRateAdmin'));
const B2BFleetRateAdmin = lazy(() => import('./B2BFleetRateAdmin'));
const B2BPlansAdmin = lazy(() => import('./B2BPlansAdmin'));
const B2BAdminView = lazy(() => import('./B2BAdminView'));
const TncAdmin = lazy(() => import('./TncAdmin'));
const VehiclePricelistAdmin = lazy(() => import('./VehiclePricelistAdmin'));
const WebsiteEditorAdmin = lazy(() => import('./WebsiteEditorAdmin'));
const PortalIconManagerView = lazy(() => import('./PortalIconManager'));
const AIAdminView = lazy(() => import('./AIAdminView'));
const AIFinanceView = lazy(() => import('./AIFinanceView'));
const ContactLeadsAdmin = lazy(() => import('./ContactLeadsAdmin'));
const WorkshopDirectory = lazy(() => import('../shared/WorkshopDirectory'));
const DocumentsAdminView = lazy(() => import('./DocumentsAdminView'));
const TierPromoConfigAdmin = lazy(() => import('./TierPromoConfigAdmin'));
const AdminWaCrmView = lazy(() => import('./AdminWaCrmView'));
const AdminEmailCrmView = lazy(() => import('./AdminEmailCrmView'));
const AccountDeletionQueue = lazy(() => import('./AccountDeletionQueue'));

/** Identitas watermark: email tersamar + potongan ID, tanpa data pribadi utuh. */
function adminWatermarkIdentity(user: { email?: string | null; name?: string | null; id?: string | null } | null | undefined): string {
  const who = maskIdentity(user?.email || user?.name);
  const id = (user?.id ?? '').replace(/-/g, '').slice(0, 6);
  return id ? `${who} · ID ${id}` : who;
}

const AdminViewLoader: React.FC<{ tab: string }> = ({ tab }) => (
  <AdminPageSkeleton variant={ADMIN_VIEW_SKELETON_VARIANT[tab] ?? 'dashboard'} />
);

// ─── Settings error boundary ─────────────────────────────────────────────────
class SettingsErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  componentDidCatch(e: Error) { console.error('[Pengaturan]', e); }
  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="mj-hal"><div className="mj-kosong" role="alert">
        <h2>Pengaturan belum bisa dibuka</h2>
        <p>Coba lagi. Bila masih gagal, muat ulang halaman ini.</p>
        <button type="button" className="mj-b" data-jenis="utama" onClick={() => this.setState({ hasError: false })}>Coba lagi</button>
      </div></div>
    );
  }
}

const LABEL: LabelRangka = {
  menu: 'Menu admin', beranda: 'SurePath, ke Beranda', cari: 'Cari nomor order, nama, pelat, atau menu', cariPendek: 'Cari',
  kabar: (n) => (n ? `Notifikasi, ${n} belum dibaca` : 'Notifikasi'), temaTerang: '', temaGelap: '',
  akun: 'Akun Anda', tanya: 'Tanya Pathy', keluar: 'Keluar',
};
const LABEL_TAB: B2BMobileNavLabels = {
  nav: 'Navigasi utama', menuTitle: 'Semua menu', close: 'Tutup', search: 'Cari menu', searchPlaceholder: 'Cari menu',
  empty: 'Tidak ada menu yang cocok.', hint: 'Pilih menu, atau cari namanya di bawah.', openPalette: 'Buka pencarian', shortcutsTitle: (l) => `Pintasan ${l}`,
};
/** Berkas mana yang dihitung di menu mana. */
const JENIS_MENU: Record<string, JenisBerkas[]> = {
  policy_orders: ['order'], approvals: ['order'], claims_admin: ['klaim'], withdrawals: ['penarikan'], endorsements: ['endorsemen'],
  b2b: ['batch', 'pengajuan'], tier_promo: ['tier'], agents: ['mitra'],
};
const KUNCI_LIPAT = 'sp_admin_collapsed_groups';
/** Menu yang terbuka digeser ke tempat yang terlihat bila barisnya lebih lebar dari layar. */
const kePandangan = (el: HTMLElement | null) => { if (el?.parentElement) el.parentElement.scrollLeft = el.offsetLeft - el.parentElement.offsetLeft - 16; };
const APLIKASI_LAIN = APPS.filter(a => a.id !== 'ADMIN');

interface AlamatAdmin extends IsiAlamat { menu: string }
const bacaAlamat = (): AlamatAdmin => {
  const menu = resolveAdminPath(window.location.pathname).leafId ?? 'dashboard';
  return { menu, ...bacaIsiAlamat(menu, window.location.search) };
};

// ─── Main component ───────────────────────────────────────────────────────────
const AdminPortal = ({
  onLogout, userRole, currentUser, navigate,
}: {
  onLogout: () => void;
  userRole: UserRole;
  currentUser?: any;
  /** navigate() milik App, untuk pindah ke aplikasi SurePath lain. */
  navigate?: (path: string) => void;
}) => {
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  // Menu, berkas yang terbuka, dan tampilannya dibaca dari alamat halaman, supaya
  // tautan, bookmark, dan tombol kembali membuka layar yang benar.
  const [alamat, setAlamat] = useState<AlamatAdmin>(bacaAlamat);
  const activeTab = alamat.menu;
  const [cariBuka, setCariBuka] = useState(false);
  const [kabarBuka, setKabarBuka] = useState(false);
  const [akunBuka, setAkunBuka] = useState(false);
  const [asuransiBuka, setAsuransiBuka] = useState(false);
  // Hanya Master Admin yang boleh membuka Portal Asuransi (server memeriksa lagi)
  // dan berpindah ke aplikasi SurePath lain.
  const bolehAsuransi = userRole === UserRole.MASTER_ADMIN;
  const pindahAplikasi = useCallback((path: string) => { if (navigate) navigate(path); else window.location.assign(path); }, [navigate]);
  usePintasanCari(() => setCariBuka(true));

  // Admin selalu terang. Kunci tema milik portal lain tidak ditulis: class dark
  // hanya dipadamkan selama Admin terbuka, lalu dikembalikan saat ditutup.
  useEffect(() => {
    applyDarkMode(false);
    return () => { applyDarkMode(readDarkMode()); };
  }, []);

  // ── Izin menu per peran ───────────────────────────────────────────────────
  // Izin tersimpan yang kosong dianggap salah atur, bukan "tidak boleh melihat
  // apa pun": kalau tidak, satu salah pilih di matriks izin mengunci seluruh
  // peran dari menu dan dari Pengaturan yang bisa memperbaikinya.
  const [permsVersion, setPermsVersion] = useState(0);
  useEffect(() => {
    const onPermsChanged = () => setPermsVersion(v => v + 1);
    window.addEventListener('sp-admin-perms-changed', onPermsChanged);
    return () => window.removeEventListener('sp-admin-perms-changed', onPermsChanged);
  }, []);
  const allowedKey = useMemo(() => {
    const bawaan = MENU_ITEMS.filter(m => !m.isSeparator && m.roles.includes(userRole)).map(m => m.id);
    if (userRole === UserRole.MASTER_ADMIN || permsVersion < 0) return bawaan.sort().join(',');
    try {
      const perms: Record<string, string[]> = JSON.parse(localStorage.getItem('SP_ROLE_PERMISSIONS') ?? '{}');
      const allowed = perms[userRole];
      if (allowed?.length) return MENU_ITEMS.filter(m => !m.isSeparator && allowed.includes(m.id)).map(m => m.id).sort().join(',');
    } catch { /* izin tersimpan rusak: pakai bawaan */ }
    return bawaan.sort().join(',');
  }, [userRole, permsVersion]);
  const izin = useMemo<ReadonlySet<string>>(() => new Set(allowedKey ? allowedKey.split(',') : []), [allowedKey]);

  // ── Alamat ────────────────────────────────────────────────────────────────
  // History API dipakai langsung (bukan navigate() milik App) supaya ganti menu
  // tidak memicu ulang transisi halaman level root; App tetap sinkron lewat
  // popstate saat tombol kembali dipakai.
  const pergi = useCallback((tab: string, isi: Partial<IsiAlamat> = {}) => {
    setAlamat({ menu: tab, berkas: isi.berkas ?? null, lihat: isi.lihat ?? null });
    const target = tulisAlamatAdmin(tab, isi);
    if (window.location.pathname + window.location.search !== target) window.history.pushState({ spAdminTab: tab }, '', target);
  }, []);
  const pilihMenu = useCallback((tab: string) => { pergi(tab); scrollPortalToTop(); }, [pergi]);
  useEffect(() => {
    const onPopState = () => {
      if (!isAdminPath(window.location.pathname)) return;
      setAlamat(bacaAlamat());
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  // Klik biasa ditangani di dalam app; Ctrl/Cmd/Shift-klik dan klik tengah
  // dibiarkan ke browser supaya "buka di tab baru" tetap jalan.
  const menuLink = (id: string) => ({
    href: pathForLeaf(id),
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (!isPlainLeftClick(event)) return;
      event.preventDefault();
      pilihMenu(id);
    },
  });
  // Menu yang tidak diizinkan (mis. dari tautan admin lain) kembali ke Beranda;
  // alamat lama diganti ke bentuk kanonik tanpa menambah entri history.
  useEffect(() => {
    if (activeTab !== 'dashboard' && !izin.has(activeTab)) {
      setAlamat({ menu: 'dashboard', berkas: null, lihat: null });
      if (isAdminPath(window.location.pathname)) window.history.replaceState(window.history.state, '', pathForLeaf('dashboard'));
      return;
    }
    const here = window.location.pathname;
    const canonical = pathForLeaf(activeTab);
    if (isAdminPath(here) && here !== canonical) {
      window.history.replaceState(window.history.state, '', canonical + window.location.search + window.location.hash);
    }
  }, [activeTab, izin]);
  // Judul tab browser. Ditunda satu tick karena App menulis judul SEO generik
  // di effect induk yang berjalan setelah effect anak ini.
  useEffect(() => {
    const id = window.setTimeout(() => { document.title = adminDocumentTitle(activeTab, MENU[activeTab]?.label); }, 0);
    return () => window.clearTimeout(id);
  }, [activeTab]);

  // ── Pekerjaan ─────────────────────────────────────────────────────────────
  const { berkas, data, punyaSumber, memuat, menyegarkan, gagalUntuk, belum, diperbarui, muat } = useBerkasAdmin(izin);
  const anda = useMemo(() => berkas.filter(b => kelompokBerkas(b, 'sp') === 'anda'), [berkas]);
  const hitung = useCallback((id: string) => {
    if (id === 'dashboard') return anda.length;
    const jenis = JENIS_MENU[id];
    return jenis ? anda.filter(b => jenis.includes(b.jenis)).length : 0;
  }, [anda]);
  const bukaBerkas = useCallback((id: string | null) => pergi('dashboard', { berkas: id }), [pergi]);

  // Berkas baru di giliran SurePath: satu pemberitahuan singkat, bisa langsung dibuka.
  const dikenal = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (memuat) { dikenal.current = null; return; }
    const lama = dikenal.current;
    dikenal.current = new Set(anda.map(b => b.id));
    if (!lama) return;
    const baru = anda.filter(b => !lama.has(b.id));
    if (baru.length === 1) toast.info(`Berkas baru menunggu keputusan: ${baru[0].judul}`, { duration: 6000, action: { label: 'Buka', onClick: () => bukaBerkas(baru[0].id) } });
    else if (baru.length > 1) toast.info(`${baru.length} berkas baru menunggu keputusan.`, { duration: 6000 });
  }, [anda, memuat, toast, bukaBerkas]);

  // ── Notifikasi ────────────────────────────────────────────────────────────
  const [notifikasi, setNotifikasi] = useState<SpAdminNotification[]>([]);
  const [kabarMemuat, setKabarMemuat] = useState(true);
  const [kabarGagal, setKabarGagal] = useState(false);
  const kabarTerakhir = useRef<string | null>(null);
  const muatKabar = useCallback(() => {
    getAdminNotifications(false, true)
      .then(r => {
        setNotifikasi(r);
        setKabarGagal(false);
        // Kabar baru berarti ada order, klaim, atau jawaban baru: muat pekerjaannya sekarang.
        const teratas = r[0]?.id ?? '';
        if (kabarTerakhir.current !== null && kabarTerakhir.current !== teratas) muat();
        kabarTerakhir.current = teratas;
      })
      .catch(() => setKabarGagal(true))
      .finally(() => setKabarMemuat(false));
  }, [muat]);
  useEffect(() => {
    muatKabar();
    const jam = window.setInterval(() => { if (document.visibilityState === 'visible') muatKabar(); }, 60_000);
    return () => window.clearInterval(jam);
  }, [muatKabar]);
  const tandaiDibaca = useCallback((ids: string[]) => {
    if (!ids.length) return;
    setNotifikasi(lama => lama.map(n => (ids.includes(n.id) ? { ...n, read: true } : n)));
    void Promise.allSettled(ids.map(id => markAdminNotificationRead(id)));
  }, []);
  const kabar = useMemo<Kabar[]>(() => notifikasi.slice(0, 40).map(n => ({
    id: n.id, judul: n.title, isi: n.body, kapan: kapan(n.created_at), baru: !n.read, ikon: ikonKabar(n),
    onBuka: () => {
      setKabarBuka(false);
      if (!n.read) tandaiDibaca([n.id]);
      const tujuan = tujuanKabar(n);
      if (tujuan.menu && izin.has(tujuan.menu)) { pergi(tujuan.menu, { berkas: tujuan.berkas }); scrollPortalToTop(); }
    },
  })), [notifikasi, tandaiDibaca, izin, pergi]);
  const kabarBaru = notifikasi.filter(n => !n.read).length;

  // ── Rel, menu bawah, dan pencarian ────────────────────────────────────────
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>(() => {
    try {
      const raw = sessionStorage.getItem(KUNCI_LIPAT);
      return raw === null ? GRUP_TERLIPAT : Object.fromEntries(raw.split('|').filter(Boolean).map(g => [g, true]));
    } catch { return GRUP_TERLIPAT; }
  });
  const gantiLipat = useCallback((grup: string) => {
    setCollapsedGroups(lama => {
      const baru = { ...lama, [grup]: !lama[grup] };
      try { sessionStorage.setItem(KUNCI_LIPAT, Object.keys(baru).filter(g => baru[g]).join('|')); } catch { /* mode privat browser */ }
      return baru;
    });
  }, []);
  const rel = useMemo(() => susunRel(izin, hitung), [izin, hitung]);
  const tabs = useMemo(() => tabBawah(userRole, izin, hitung), [userRole, izin, hitung]);
  const menuCari = useMemo(() => menuUntukCari(izin), [izin]);
  const aksiCari = useMemo<AksiCari[]>(() => [
    { id: 'segarkan', label: 'Perbarui data', ikon: RefreshCw, onPilih: muat },
    { id: 'angka', label: 'Angka bisnis', ikon: BarChart3, onPilih: () => pergi('dashboard', { lihat: 'angka' }) },
    ...(bolehAsuransi ? [
      { id: 'asuransi', label: 'Buka Portal Asuransi', ikon: Building2, onPilih: () => setAsuransiBuka(true) },
      ...APLIKASI_LAIN.map(a => ({ id: `app-${a.id}`, label: `Buka ${a.id_}`, ikon: a.Icon, onPilih: () => pindahAplikasi(a.path) })),
    ] : []),
  ], [muat, pergi, bolehAsuransi, pindahAplikasi]);

  // ── Tangkapan layar dan cetak (v2.8.8) ────────────────────────────────────
  // Pencegah di tingkat tampilan, bukan pengaman: keamanan sesungguhnya ada di
  // RLS dan pemeriksaan server. PrintScreen menutup isi sesaat dan menimpa
  // clipboard, Ctrl/Cmd+P diblokir, dan @media print menyembunyikan halaman.
  const [privacyShield, setPrivacyShield] = useState(false);
  const shieldTimerRef = useRef<number | null>(null);
  useEffect(() => {
    const tripShield = () => {
      setPrivacyShield(true);
      if (shieldTimerRef.current) window.clearTimeout(shieldTimerRef.current);
      shieldTimerRef.current = window.setTimeout(() => setPrivacyShield(false), 1600);
      navigator.clipboard?.writeText('Isi dashboard SurePath dilindungi. Tangkapan layar tidak diizinkan.').catch(() => {});
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'PrintScreen' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'p' && e.type === 'keydown')) {
        e.preventDefault();
        tripShield();
      }
    };
    // PrintScreen di Windows sering hanya memicu keyup, jadi keduanya dipasang.
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
      if (shieldTimerRef.current) window.clearTimeout(shieldTimerRef.current);
    };
  }, []);

  const tutupCari = useCallback(() => setCariBuka(false), []);
  const tutupKabar = useCallback(() => setKabarBuka(false), []);
  const tutupAkun = useCallback(() => setAkunBuka(false), []);
  const tutupAsuransi = useCallback(() => setAsuransiBuka(false), []);
  const nama = String(currentUser?.name ?? '').trim() || namaPeran(userRole);
  const konteks = useMemo(() => ({ peran: String(userRole), bukaMenu: pilihMenu, bolehMenu: (id: string) => izin.has(id) }), [userRole, pilihMenu, izin]);

  // ── Isi halaman ───────────────────────────────────────────────────────────
  const isiMeja = { nama, berkas, buka: alamat.berkas, memuat, menyegarkan, gagal: gagalUntuk(activeTab), diperbarui, onUlang: muat };
  // Satu halaman angka: dari Beranda, dari menu Angka bisnis, dan sebagai Beranda
  // bagi peran yang tidak punya pekerjaan berkas.
  const angkaBisnis = activeTab === 'analytics' || (activeTab === 'dashboard' && (alamat.lihat === 'angka' || !punyaSumber));
  const kelolaB2B = activeTab === 'b2b' && alamat.lihat === 'kelola';
  const isiMenu = () => {
    switch (activeTab) {
      case 'contact_leads':    return <ContactLeadsAdmin />;
      case 'user_mgmt':        return <UserManagementView />;
      case 'account_deletions': return <AccountDeletionQueue />;
      case 'agents':           return <AgentManagementView />;
      case 'agent_agreements': return <AgentAgreementsAdmin />;
      case 'financial':        return <FinancialAdmin />;
      case 'insurers':         return <InsurerAdmin />;
      case 'ojk_rates':        return <OjkRateAdmin />;
      case 'b2b_fleet_rates':  return <B2BFleetRateAdmin />;
      case 'b2b_plans':        return <B2BPlansAdmin />;
      case 'tnc_admin':        return <TncAdmin />;
      case 'vehicle_pricelist':return <VehiclePricelistAdmin />;
      case 'commission_ledger':return <CommissionLedger />;
      case 'manual_credit':    return <ManualCommissionRequestView />;
      case 'credit_approvals': return <ManualCommissionApprovalView />;
      case 'payments':         return <PembayaranAdmin onBerkas={izin.has('policy_orders') ? (id) => { bukaBerkas(id); scrollPortalToTop(); } : undefined} />;
      case 'acc_home':         return <RingkasanKeuangan onMenu={pilihMenu} />;
      case 'acc_requests':     return <CatatSetujui />;
      case 'acc_bank':         return <MutasiBank onMenu={pilihMenu} />;
      case 'acc_insurer':      return <SetoranAsuransi />;
      case 'acc_journal':      return <JurnalAdmin />;
      case 'acc_reports':      return <LaporanAkuntansi />;
      case 'acc_settings':     return <PengaturanPembukuan />;
      case 'documents':        return <DocumentsAdminView />;
      case 'b2b':              return <B2BAdminView />;
      case 'workshops':        return <WorkshopDirectory variant="admin" />;
      case 'product_config':   return <ProductConfigAdmin />;
      case 'tier_promo':       return <TierPromoConfigAdmin />;
      case 'website_editor':   return <WebsiteEditorAdmin />;
      case 'portal_icons':     return <IconStyleProvider value="illustrated"><PortalIconManagerView /></IconStyleProvider>;
      case 'ai_admin':         return <AIAdminView />;
      case 'ai_finance':       return <AIFinanceView />;
      case 'ops_console':      return <OpsConsoleView />;
      case 'pathy_logs':       return <PathyTranscriptsView />;
      case 'pathy_ai':         return <PathyAiView currentUser={currentUser} />;
      case 'wa_crm':           return <AdminWaCrmView />;
      case 'email_crm':        return <AdminEmailCrmView />;
      case 'activity_log':     return <ActivityLogView />;
      case 'signup_log':       return <LogPendaftaranAdmin />;
      case 'security':         return <KeamananAdmin />;
      case 'settings':         return <SettingsErrorBoundary><PengaturanAdmin peran={String(userRole)} /></SettingsErrorBoundary>;
      default:                 return null;
    }
  };

  /** Kepala menu yang bukan berkas: nama, satu kalimat, dan menu serumpunnya di HP. */
  const kepala = (judul: string, ket: string, kembali?: { label: string; onPilih: () => void }) => {
    const serumpun = kembali ? [] : menuSerumpun(activeTab, izin);
    const menunggu = JENIS_MENU[activeTab] && !kembali ? hitung(activeTab) : 0;
    return (
      <div className="mj-hal mj-kepala-menu">
        {kembali && <button type="button" className="mj-b" data-kecil data-jenis="polos" onClick={kembali.onPilih}><ChevronLeft size={17} aria-hidden />{kembali.label}</button>}
        <header className="mj-kepala"><div><h1>{judul}</h1><p>{ket}</p></div></header>
        {menunggu > 0 && (
          <button type="button" className="mj-pesan" onClick={() => pilihMenu('dashboard')}>
            <span>{menunggu} permintaan menunggu keputusan Anda.</span><b>Buka di Beranda</b>
          </button>
        )}
        {serumpun.length > 1 && (
          <nav className="mj-serumpun" aria-label="Menu serumpun">
            {serumpun.map(id => <a key={id} {...menuLink(id)} ref={id === activeTab ? kePandangan : undefined} aria-current={id === activeTab ? 'page' : undefined}>{MENU[id].pendek ?? MENU[id].label}</a>)}
          </nav>
        )}
      </div>
    );
  };

  const renderContent = () => {
    if (activeTab === 'dashboard' && !angkaBisnis) {
      return <BerandaAdmin {...isiMeja} belum={belum} onBuka={bukaBerkas} onAngka={() => { if (izin.has('analytics')) pergi('analytics'); else pergi('dashboard', { lihat: 'angka' }); scrollPortalToTop(); }} />;
    }
    if (adalahMenuBerkasAdmin(activeTab) && !kelolaB2B) {
      const menu = activeTab;
      return (
        <MenuAdmin
          {...isiMeja} menu={menu} onBuka={(id) => pergi(menu, { berkas: id })}
          onKelola={menu === 'b2b' ? () => { pergi('b2b', { lihat: 'kelola' }); scrollPortalToTop(); } : undefined}
        />
      );
    }
    if (angkaBisnis) {
      return (
        <AngkaBisnis
          peran={String(userRole)} data={data} berkas={berkas} memuat={memuat} menyegarkan={menyegarkan} gagal={gagalUntuk('dashboard')} belum={belum} diperbarui={diperbarui}
          onUlang={muat} onBerkas={(id) => { bukaBerkas(id); scrollPortalToTop(); }} onKembali={punyaSumber ? () => pilihMenu('dashboard') : undefined}
        />
      );
    }
    return (
      <>
        {kelolaB2B
          ? kepala('Kelola klien korporat', 'Pengguna, pengajuan asuransi jiwa, dan jejak order klien B2B.', { label: 'Kembali ke pekerjaan', onPilih: () => pilihMenu('b2b') })
          : kepala(MENU[activeTab].label, MENU[activeTab].ket)}
        <div className="mj-form mj-menu">{isiMenu()}</div>
      </>
    );
  };
  const kunciHal = `${activeTab}:${angkaBisnis ? 'angka' : kelolaB2B ? 'kelola' : ''}`;

  return (
    <AdminToastProvider>
    <AdminStyles />
    <IconStyleProvider value="line">
    <div className="sp-modern-app sp-admin-root adm4 min-h-[100dvh] font-sans text-ds-ink">
      {/* Watermark tipis (v2.48.0): logo + identitas admin tersamar agar tangkapan layar bisa dilacak */}
      {/* Di atas lembar dan dialog juga, karena data nasabah justru terbuka di sana. */}
      <OverlayPortal layer="watermark"><ScreenWatermark identity={adminWatermarkIdentity(currentUser)} /></OverlayPortal>
      <div aria-hidden className="sp-admin-watermark pointer-events-none select-none fixed inset-0 z-[5] flex items-center justify-center overflow-hidden">
        <div className="flex flex-col items-center opacity-[0.014]">
          <SurePathLogo className="w-44 h-auto grayscale" />
        </div>
      </div>
      {privacyShield && (
        <div className="pointer-events-none fixed inset-0 z-[1200] bg-emerald-950/95 backdrop-blur-md flex flex-col items-center justify-center gap-2.5 text-center px-6">
          <ShieldAlert size={40} className="text-emerald-300" />
          <p className="text-base font-bold text-white">Tangkapan layar dinonaktifkan</p>
          <p className="text-sm text-emerald-100">Isi dashboard ini hanya untuk tim SurePath.</p>
        </div>
      )}

      <PortalFrame
        portal="Admin" menu={rel} aktif={activeTab} onPilih={pilihMenu} tabs={tabs} labelTab={LABEL_TAB} label={LABEL}
        akun={{ nama, ket: namaPeran(userRole), inisial: nama.charAt(0).toUpperCase() || 'A', pihak: 'sp' }}
        onAkun={() => setAkunBuka(true)} onKeluar={onLogout} onCari={() => setCariBuka(true)} onKabar={() => { setKabarBuka(true); muatKabar(); }} kabarBaru={kabarBaru}
        gelap={false} alamatMenu={pathForLeaf} lipat={{ tutup: collapsedGroups, onGanti: gantiLipat }}
        kaki={bolehAsuransi ? <button type="button" className="mj-rel__item" onClick={() => setAsuransiBuka(true)}><Building2 size={18} aria-hidden /><span>Portal Asuransi</span><ExternalLink size={15} aria-hidden /></button> : undefined}
        tanpaGeser={['website_editor', 'settings', 'product_config', 'tnc_admin', 'manual_credit', 'email_crm', 'wa_crm', 'ai_admin', 'ai_finance', 'pathy_ai']}
        onKembali={alamat.berkas ? () => pergi(activeTab) : alamat.lihat ? () => pilihMenu(activeTab) : null}
      >
        <PenyediaAdmin value={konteks}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={kunciHal}
              initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.995 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.997 }}
              transition={reduceMotion ? { duration: 0.01 } : { duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
            >
              <Suspense fallback={<AdminViewLoader tab={activeTab} />}>{renderContent()}</Suspense>
            </motion.div>
          </AnimatePresence>
        </PenyediaAdmin>
      </PortalFrame>

      <LembarCari buka={cariBuka} onTutup={tutupCari} sisi="sp" lang="ID" berkas={berkas} menu={menuCari} aksi={aksiCari} onBerkas={bukaBerkas} onMenu={pilihMenu} />
      <LembarKabar
        buka={kabarBuka} onTutup={tutupKabar} kabar={kabar} memuat={kabarMemuat} gagal={kabarGagal} onUlang={muatKabar}
        onBacaSemua={() => tandaiDibaca(notifikasi.filter(n => !n.read).map(n => n.id))}
      />
      {bolehAsuransi && <InsurerAppShortcut buka={asuransiBuka} onTutup={tutupAsuransi} />}
      <Lembar
        buka={akunBuka} onTutup={tutupAkun} judul="Akun Anda" labelTutup="Tutup"
        kaki={<button type="button" className="mj-b" onClick={onLogout}><LogOut size={18} aria-hidden />Keluar</button>}
      >
        <dl className="mj-data">
          <div><dt>Nama</dt><dd>{nama}</dd></div>
          {currentUser?.email && <div><dt>Email</dt><dd>{currentUser.email}</dd></div>}
          <div><dt>Peran</dt><dd>{namaPeran(userRole)}</dd></div>
          <div><dt>Menu yang bisa dibuka</dt><dd>{rel.reduce((n, m) => n + (m.children?.length ?? 1), 0)}</dd></div>
        </dl>
        {bolehAsuransi && (
          <section className="mj-seksi" aria-labelledby="admin-pindah-app">
            <h3 id="admin-pindah-app">Pindah aplikasi</h3>
            <div className="mj-pilihan">
              {APLIKASI_LAIN.map(({ id, path, id_, Icon }) => (
                <button key={id} type="button" onClick={() => { setAkunBuka(false); pindahAplikasi(path); }}>
                  <span className="mj-pilihan__logo"><Icon size={19} aria-hidden /></span><span>{id_}</span><ChevronRight size={17} aria-hidden />
                </button>
              ))}
            </div>
          </section>
        )}
      </Lembar>
    </div>
    </IconStyleProvider>
    </AdminToastProvider>
  );
};

export default AdminPortal;
