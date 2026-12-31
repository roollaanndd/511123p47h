// B2BPortal — tuan rumah Portal B2B (v2.86.0: rangka Meja kerja).
//
//   - Rangka bersama <PortalFrame>: rel menu, bar atas, menu bawah di HP
//   - Data dimuat sekali di sini, lalu disusun menjadi "berkas"
//     (services/berkas.ts) untuk Beranda, pencarian, hitungan dan notifikasi
//   - Setiap menu dan setiap berkas punya alamat sendiri (b2bRoutes.ts)
//   - Notifikasi membuka berkasnya, bukan daftar umum
//   - Sesi yang ditinggalkan dikunci: peringatan 25 menit, keluar 30 menit

import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, RefreshCw, Sun, Moon, LayoutGrid, MessageCircle } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language, UserRole } from '../../types';
import {
  getB2BSubmissions, getAllB2BSubmissions,
  getB2BQuotes, getAllB2BQuotes,
  getB2BBulkBatches, getB2BSubmissionDocuments, getMyB2BFleetRenewals, getB2BBulkBatch,
  getNotifications, markNotificationRead, markAllNotificationsRead,
  type SpB2BSubmission, type SpB2BQuote, type SpB2BBatch, type SpNotification,
} from '../../services/supabaseService';
import PathyChat, { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import { useDarkMode } from '../shared/theme';
import '../../src/styles/b2b-craft.css';
import '../../src/styles/dash-terrace.css';
import '../../src/styles/nav-patterns.css';
import {
  B2BAmbient, B2BToastProvider, B2BPageSkeleton, B2BConfirmModal, type B2BNavItem,
} from './dashboard/ui';
import type { B2BMobileTab, B2BMobileNavLabels } from './dashboard/mobileNav';
import PortalFrame, { type LabelRangka } from '../shared/meja/PortalFrame';
import LembarCari, { usePintasanCari, type AksiCari, type MenuCari, type UnitDitemukan } from '../shared/meja/LembarCari';
import LembarKabar, { type Kabar } from '../shared/meja/LembarKabar';
import { ikonKertas, type PaperIconName } from '../shared/meja/ikon';
import { kapan } from '../shared/meja/format';
import { Grup, Halaman, Kerangka, Kosong } from '../shared/meja/Halaman';
import { berkasDariNotifikasi, kelompokBerkas, susunBerkasB2B, type DokumenBerkas } from '../../services/berkas';

// Creation forms and long inputs: a stray horizontal swipe there would throw
// typed work away, so swipe navigation is off on these sections.
const SWIPE_EXCLUDE: string[] = ['new-unit', 'new-quote', 'new-bulk', 'new-single', 'profile'];
// Wizard order/penawaran: keluar dengan data terisi meminta konfirmasi dulu.
const WIZARD_SECTIONS: string[] = ['new-unit', 'new-quote'];
import B2BDashboard from './B2BDashboard';
import { B2B_SECTIONS, b2bAlamat, b2bBerkasFromLocation, b2bPathForSection, b2bSectionFromPath, isB2BPath } from './b2bRoutes';
import { lupakanRincianBatch } from './meja/PanelB2B';
import { lupakanAktivitas } from './meja/IsiB2B';
import B2BFleetCalendar from './B2BFleetCalendar';
import type { B2BUnitDraft } from './B2BUnitOrder';
import { getB2BClaims, type B2BClaim } from '../../services/b2bClaims';
import { KonteksLapor, type TujuanLapor } from './meja/konteksKlaim';
import { clearB2BOrderDraft, loadB2BOrderDraft } from '../../services/b2bOrderDraft';
import { indukMenuB2B, PILIHAN_BUAT, produkDariTujuan, SERUMPUN_B2B, serumpunB2B, type DuaBahasa, type ProdukAjuan } from './menuB2B';

const B2BBuat           = lazy(() => import('./B2BBuat'));
const B2BNewSubmission  = lazy(() => import('./B2BNewSubmission'));
const B2BUnitOrder      = lazy(() => import('./B2BUnitOrder'));
const B2BBulkImport     = lazy(() => import('./B2BBulkImport'));
const MenuB2B           = lazy(() => import('./meja/MenuB2B'));
const LaporKlaim        = lazy(() => import('./meja/LaporKlaim'));
const B2BProfile        = lazy(() => import('./B2BProfile'));
const B2BAuditLog       = lazy(() => import('./B2BAuditLog'));
const B2BPayments       = lazy(() => import('./B2BPayments'));
const B2BAnalytics      = lazy(() => import('./B2BAnalytics'));
const B2BDocuments      = lazy(() => import('./B2BDocuments'));
const B2BFaq            = lazy(() => import('./B2BFaq'));
// WA CRM (B2BWaCrm.tsx) sengaja tidak dipasang lagi: menu itu membuka inbox
// WhatsApp bersama SurePath ke setiap klien B2B (audit B2B). Alamat lama
// /b2bapps/wacrm tidak dikenal b2bRoutes dan jatuh ke Dashboard.
const WorkshopDirectory = lazy(() => import('../shared/WorkshopDirectory'));

interface Props {
  client: any;
  onLogout: () => void;
  lang: Language;
}

type Section =
  | 'dashboard'
  | 'fleet'
  | 'new' | 'new-quote' | 'new-unit' | 'new-single' | 'new-bulk'
  | 'submissions' | 'batches'
  | 'quotes' | 'claims'
  | 'workshops'
  | 'payments' | 'audit' | 'analytics' | 'documents' | 'faq'
  | 'profile';

const IDLE_WARN_MS = 25 * 60 * 1000;   // 25 min inactivity → show security warning
const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 min inactivity → auto-logout

const IKON_KABAR: Array<[RegExp, PaperIconName]> = [
  [/CLAIM/, 'claims'], [/ISSUED|POLICY/, 'policy'], [/QUOTE/, 'quote'], [/PAY|INVOICE/, 'wallet'], [/BULK|BATCH/, 'box'], [/B2B_UPDATE|SUBMISSION|REQUEST/, 'document'],
];
const ikonKabar = (type: string): PaperIconName => IKON_KABAR.find(([pola]) => pola.test(type))?.[1] ?? 'bell';

const B2BPortal: React.FC<Props> = ({ client, onLogout, lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const isMaster = client?.role === UserRole.MASTER_ADMIN;

  // v2.23.0 — menu aktif dibaca dari alamat (/b2bapps/quotes, dst.).
  const [activeId, setActiveId] = useState<Section>(
    () => (b2bSectionFromPath(window.location.pathname) ?? 'dashboard') as Section,
  );
  // v2.86.0 — berkas yang terbuka di Beranda atau di menunya juga punya alamat.
  const [bukaBerkas, setBukaBerkas] = useState<string | null>(() => b2bBerkasFromLocation(window.location));
  useEffect(() => () => { lupakanRincianBatch(); lupakanAktivitas(); }, []);
  // Setiap menu punya alamat sendiri: pindah menu menulis alamat (push),
  // pembukaan pertama merapikan alamat (replace), back/forward mengikuti
  // alamat. Hanya berlaku di wilayah /b2bapps — portal ini juga dipasang
  // sebagai catch-all untuk akun B2B, dan alamat di luar wilayahnya tidak
  // diubah di sini.
  const b2bUrlMounted = useRef(false);
  useEffect(() => {
    const here = window.location.pathname;
    const firstRun = !b2bUrlMounted.current;
    b2bUrlMounted.current = true;
    if (!isB2BPath(here)) return;
    const target = b2bAlamat(activeId, bukaBerkas);
    // Menu dan berkasnya sudah sama dengan alamat: biarkan (termasuk ?utm dan sejenisnya).
    if (here === target.split('?')[0] && b2bBerkasFromLocation(window.location) === bukaBerkas) return;
    if (firstRun) window.history.replaceState(window.history.state, '', target.includes('?') ? target : target + window.location.search);
    else window.history.pushState({ spB2BSection: activeId }, '', target);
  }, [activeId, bukaBerkas]);
  // Wizard order/penawaran melapor apakah ada isian yang belum dikirim.
  const wizardDirtyRef = useRef(false);
  const activeIdRef = useRef<Section>(activeId);
  activeIdRef.current = activeId;
  const [pendingLeave, setPendingLeave] = useState<null | (() => void)>(null);
  useEffect(() => {
    const onPopState = () => {
      const section = b2bSectionFromPath(window.location.pathname);
      if (!section) return;
      const current = activeIdRef.current;
      if (section !== current && wizardDirtyRef.current && WIZARD_SECTIONS.includes(current)) {
        // Tombol kembali browser tidak bisa menunggu modal; pakai dialog bawaan.
        if (!window.confirm(current === 'new-unit'
          ? 'Tinggalkan halaman ini? Data nasabah dan foto yang belum dikirim akan hilang.'
          : 'Tinggalkan halaman ini? Data order yang sudah Anda isi belum dikirim dan akan hilang.')) {
          window.history.pushState({ spB2BSection: current }, '', b2bPathForSection(current));
          return;
        }
        wizardDirtyRef.current = false;
      }
      setBukaBerkas(b2bBerkasFromLocation(window.location));
      setActiveId(section as Section);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [unitOrderDraft, setUnitOrderDraft] = useState<Partial<B2BUnitDraft> | null>(null);
  // Produk yang dipilih di halaman Buat pengajuan; formulirnya langsung mulai di sana.
  const [produkAjuan, setProdukAjuan] = useState<ProdukAjuan | null>(null);
  const [darkMode, setDarkMode] = useDarkMode();
  const [submissions, setSubmissions] = useState<SpB2BSubmission[]>([]);
  const [quotes, setQuotes] = useState<SpB2BQuote[]>([]);
  const [bulkBatches, setBulkBatches] = useState<SpB2BBatch[]>([]);
  const [dokumen, setDokumen] = useState<DokumenBerkas[]>([]);
  // v2.90.0 — klaim armada. `false` = server belum mengenal klaim B2B, jadi
  // tombol lapor disembunyikan dan menunya mengarahkan ke WhatsApp.
  const [klaim, setKlaim] = useState<B2BClaim[]>([]);
  const [klaimAktif, setKlaimAktif] = useState<boolean | null>(null);
  const [klaimGagal, setKlaimGagal] = useState(false);
  const [lapor, setLapor] = useState<{ buka: boolean; tujuan: TujuanLapor } | null>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorDetail, setLoadErrorDetail] = useState('');
  const [dataRefreshing, setDataRefreshing] = useState(false);
  const [lastDataUpdatedAt, setLastDataUpdatedAt] = useState<number | null>(null);
  const dataLoadInFlight = useRef(false);
  const lastDataSuccessAt = useRef(0);

  // In-app notifications (backed by sp_notifications via data-gateway)
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<SpNotification[]>([]);
  const [notifLoading, setNotifLoading] = useState(false);
  const [notifGagal, setNotifGagal] = useState(false);
  const [cariBuka, setCariBuka] = useState(false);
  usePintasanCari(() => setCariBuka(true));

  // Corporate session idle guard
  const lastActivityRef = useRef<number>(Date.now());
  const [idleWarningSec, setIdleWarningSec] = useState<number | null>(null);

  // Terpisah dari data utama: klaim yang gagal dimuat tidak menutup order.
  const loadKlaim = useCallback(async () => {
    try {
      const daftar = await getB2BClaims(isMaster ? { all: true } : {});
      setKlaimAktif(daftar !== null);
      setKlaim(daftar ?? []);
      setKlaimGagal(false);
    } catch (err) {
      console.error('Unable to load B2B claims:', err);
      setKlaimGagal(true);
    }
  }, [isMaster]);

  const loadData = useCallback(async (silent = false) => {
    if (!client?.id || dataLoadInFlight.current) return;
    dataLoadInFlight.current = true;
    if (silent) setDataRefreshing(true);
    setLoadError(false);
    setLoadErrorDetail('');
    let succeeded = false;
    const klaimDimuat = loadKlaim();
    try {
      if (isMaster) {
        const [subs, qs, batches, docs] = await Promise.all([
          getAllB2BSubmissions(),
          getAllB2BQuotes(),
          getB2BBulkBatches({ all: true }),
          getB2BSubmissionDocuments().catch(() => null),
        ]);
        if (docs) setDokumen(docs);
        setSubmissions(subs);
        setQuotes(qs);
        setBulkBatches(batches);
        succeeded = true;
      } else {
        const [subs, qs, batches, docs] = await Promise.all([
          getB2BSubmissions(client.id),
          getB2BQuotes(client.id),
          getB2BBulkBatches(),
          // Daftar dokumen hanya pelengkap: bila gagal, berkasnya tetap tampil.
          getB2BSubmissionDocuments().catch(() => null),
        ]);
        if (docs) setDokumen(docs);
        setSubmissions(subs);
        setQuotes(qs);
        setBulkBatches(batches);
        succeeded = true;
      }
    } catch (error) {
      console.error('Unable to load B2B portal data:', error);
      setLoadErrorDetail('Gagal memuat data. Silakan coba lagi nanti.');
      setLoadError(true);
    } finally {
      // Klaim ikut ditunggu supaya alamat klaim langsung terbuka, tetapi sebentar saja.
      await Promise.race([klaimDimuat, new Promise(beres => { window.setTimeout(beres, 2500); })]);
      setInitialLoading(false);
      setDataRefreshing(false);
      dataLoadInFlight.current = false;
      if (succeeded) {
        lastDataSuccessAt.current = Date.now();
        setLastDataUpdatedAt(lastDataSuccessAt.current);
      }
    }
  }, [client?.id, isMaster, loadKlaim]);

  const loadNotifications = useCallback(async () => {
    if (!client?.id) return;
    setNotifLoading(true);
    try {
      const items = await getNotifications(client.id);
      setNotifications(items);
      setNotifGagal(false);
    } catch (err) {
      console.error('Unable to load B2B notifications:', err);
      setNotifGagal(true);
    } finally {
      setNotifLoading(false);
    }
  }, [client?.id]);

  useEffect(() => { void loadData(); }, [loadData]);
  // Table changes are available through the authenticated gateway reads. B2B
  // clients cannot receive direct-table Realtime events, so refresh visible
  // sessions periodically and when users return to the portal.
  useEffect(() => {
    const refreshIfStale = () => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastDataSuccessAt.current < 15_000) return;
      void loadData(true);
    };
    const timer = window.setInterval(refreshIfStale, 60_000);
    document.addEventListener('visibilitychange', refreshIfStale);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshIfStale);
    };
  }, [loadData]);
  useEffect(() => {
    void loadNotifications();
    const poll = window.setInterval(() => { if (document.visibilityState === 'visible') void loadNotifications(); }, 60_000);
    // Catch up as soon as the tab is shown again.
    const onVisible = () => { if (document.visibilityState === 'visible') void loadNotifications(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); };
  }, [loadNotifications]);

  // Corporate session idle timeout watcher (25m warn, 30m auto-logout)
  useEffect(() => {
    const bump = () => {
      if (idleWarningSec === null) {
        lastActivityRef.current = Date.now();
      }
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'keydown', 'scroll', 'touchstart'];
    events.forEach(ev => window.addEventListener(ev, bump, { passive: true }));
    const timer = window.setInterval(() => {
      const idleMs = Date.now() - lastActivityRef.current;
      if (idleMs >= IDLE_LOGOUT_MS) {
        window.clearInterval(timer);
        setIdleWarningSec(null);
        onLogout();
      } else if (idleMs >= IDLE_WARN_MS) {
        setIdleWarningSec(Math.max(1, Math.ceil((IDLE_LOGOUT_MS - idleMs) / 1000)));
      }
    }, 1000);
    return () => {
      events.forEach(ev => window.removeEventListener(ev, bump));
      window.clearInterval(timer);
    };
  }, [idleWarningSec, onLogout]);

  const muatUlang = useCallback(() => { void loadData(true); void loadNotifications(); }, [loadData, loadNotifications]);

  const continueSession = () => {
    lastActivityRef.current = Date.now();
    setIdleWarningSec(null);
  };

  const selectNow = (id: string) => {
    if (id.startsWith('berkas:')) { setBukaBerkas(id.slice('berkas:'.length)); setActiveId('dashboard'); return; }
    setBukaBerkas(null);
    if (id === 'new-unit') setUnitOrderDraft(null);
    if (id.startsWith('new-single')) { setProdukAjuan(produkDariTujuan(id)); setActiveId('new-single'); return; }
    // Menu yang tidak dikenal (mis. WA CRM yang sudah dicabut) → Dashboard.
    setActiveId((B2B_SECTIONS as readonly string[]).includes(id) ? id as Section : 'dashboard');
  };

  // Keluar dari wizard dengan isian yang belum dikirim → konfirmasi dulu.
  const guardLeave = (go: () => void) => {
    if (wizardDirtyRef.current && WIZARD_SECTIONS.includes(activeIdRef.current)) {
      setPendingLeave(() => go);
      return;
    }
    go();
  };

  const handleSelect = (id: string) => guardLeave(() => selectNow(id));
  const handleWizardDirty = useCallback((dirty: boolean) => { wizardDirtyRef.current = dirty; }, []);

  const bahasa = lang === Language.EN ? 'EN' as const : 'ID' as const;
  const sisi = isMaster ? 'pantau' as const : 'b2b' as const;
  const berkas = useMemo(
    () => susunBerkasB2B({ batches: bulkBatches, submissions, quotes, dokumen, notifikasi: notifications, klaim }, sisi, bahasa),
    [bulkBatches, submissions, quotes, dokumen, notifications, klaim, sisi, bahasa],
  );
  // Satu hitungan untuk semua angka di menu: berkas yang menunggu pihak ini.
  const menungguAnda = useMemo(() => berkas.filter(b => kelompokBerkas(b, sisi) === 'anda').length, [berkas, sisi]);
  const klaimMenunggu = useMemo(() => berkas.filter(b => b.jenis === 'klaim' && kelompokBerkas(b, sisi) === 'anda').length, [berkas, sisi]);
  const unreadNotifCount = notifications.filter(n => !n.read).length;

  const p = (x: DuaBahasa) => x[lang === Language.EN ? 0 : 1];
  // Sepuluh tujuan. Halaman lain dibuka dari pintunya: lihat menuB2B.ts.
  const nav: B2BNavItem[] = useMemo(() => [
    { id: 'dashboard', label: t('Home', 'Beranda'), icon: ikonKertas('home'), badge: menungguAnda, groupLabel: t('Overview', 'Ikhtisar') },
    { id: 'fleet', label: t('Fleet Calendar', 'Kalender Armada'), icon: ikonKertas('calendar'), groupLabel: t('Overview', 'Ikhtisar') },
    { id: 'analytics', label: t('Analytics', 'Analitik'), icon: ikonKertas('trend'), groupLabel: t('Overview', 'Ikhtisar') },
    { id: 'new', label: t('Create a request', 'Buat pengajuan'), icon: ikonKertas('quote'), featured: true, groupLabel: t('Create', 'Aksi') },
    { id: 'batches', label: t('Activity', 'Riwayat'), icon: ikonKertas('history'), groupLabel: t('Operations', 'Operasional') },
    { id: 'claims', label: t('Claims', 'Klaim'), icon: ikonKertas('claims'), badge: klaimMenunggu, groupLabel: t('Operations', 'Operasional') },
    { id: 'payments', label: t('Payments', 'Pembayaran'), icon: ikonKertas('wallet'), groupLabel: t('Operations', 'Operasional') },
    { id: 'documents', label: t('Documents', 'Dokumen'), icon: ikonKertas('policy'), groupLabel: t('Operations', 'Operasional') },
    { id: 'faq', label: t('Help & FAQ', 'Bantuan & FAQ'), icon: ikonKertas('help'), groupLabel: t('Account', 'Akun') },
    { id: 'profile', label: t('Profile & Security', 'Profil & Keamanan'), icon: ikonKertas('profile'), groupLabel: t('Account', 'Akun') },
  ], [menungguAnda, klaimMenunggu, lang]);

  // Bottom tab bar below lg. Order = swipe order for the non-featured tabs
  // (Dashboard ⇄ Riwayat ⇄ Bayar); "Buat" is the raised centre action and
  // "Lainnya" grows the bar into the full menu.
  const mobileTabs: B2BMobileTab[] = useMemo(() => [
    {
      id: 'dashboard', label: t('Home', 'Beranda'), icon: ikonKertas('home'), matches: ['dashboard'], badge: menungguAnda,
      shortcuts: [
        { id: 'analytics', label: t('Analytics', 'Analitik'), icon: ikonKertas('trend') },
        { id: 'fleet', label: t('Fleet Calendar', 'Kalender Armada'), icon: ikonKertas('calendar') },
      ],
    },
    {
      id: 'batches', label: t('Activity', 'Riwayat'), icon: ikonKertas('history'), matches: ['batches', 'claims'],
      shortcuts: [
        ...SERUMPUN_B2B[0].isi.map(a => ({ id: a.id, label: p(a.nama ?? a.label), icon: ikonKertas(a.ikon) })),
        { id: 'claims', label: t('Claims', 'Klaim'), icon: ikonKertas('claims') },
      ],
    },
    {
      id: 'new', label: t('Create', 'Buat'), icon: ikonKertas('quote'), featured: true, matches: ['new'],
      shortcuts: PILIHAN_BUAT.filter(x => x.grup === 'kendaraan').map(x => ({ id: x.tuju, label: p(x.judul), icon: ikonKertas(x.ikon) })),
    },
    {
      id: 'payments', label: t('Payments', 'Bayar'), icon: ikonKertas('wallet'), matches: ['payments', 'documents'],
      shortcuts: [
        { id: 'payments', label: t('Payments', 'Pembayaran'), icon: ikonKertas('wallet') },
        { id: 'documents', label: t('Documents', 'Dokumen'), icon: ikonKertas('policy') },
      ],
    },
    { id: 'more', label: t('More', 'Lainnya'), icon: LayoutGrid, matches: [], opensMenu: true },
  ], [menungguAnda, lang]);

  const mobileLabels: B2BMobileNavLabels = useMemo(() => ({
    nav: t('B2B main navigation', 'Navigasi utama B2B'),
    menuTitle: t('All menus', 'Semua menu'),
    close: t('Close', 'Tutup'),
    search: t('Search menus', 'Cari menu'),
    searchPlaceholder: t('Search menus…', 'Cari menu…'),
    empty: t('No menu matches that search.', 'Tidak ada menu yang cocok.'),
    hint: t('Tip: hold a tab for shortcuts.', 'Tips: tahan tab untuk pintasan.'),
    openPalette: t('Open command palette', 'Buka palet perintah'),
    shortcutsTitle: (label: string) => t(`${label} shortcuts`, `Pintasan ${label}`),
  }), [lang]);

  const masterName = client?.name || 'Master Admin';
  const displayName = isMaster ? masterName : (client?.company_name ?? 'Company');
  const userCode = isMaster
    ? t('Master Admin · Monitor', 'Master Admin · Mode Pantau')
    : t('B2B Client', 'Klien B2B');
  const initials = (isMaster ? masterName : (client?.company_name ?? 'B2B'))
    .split(' ').slice(0, 2).map((w: string) => w[0] ?? '').join('').toUpperCase();

  const openPathy = () => window.dispatchEvent(new CustomEvent(PATHY_OPEN_EVENT));

  const labelRangka: LabelRangka = useMemo(() => ({
    menu: t('B2B main navigation', 'Navigasi utama B2B'),
    beranda: t('SurePath, go to Home', 'SurePath, ke Beranda'),
    cari: t('Search a plate, record, or menu', 'Cari pelat, berkas, atau menu'),
    cariPendek: t('Search', 'Cari'),
    kabar: (n: number) => (n ? t(`Notifications, ${n} unread`, `Notifikasi, ${n} belum dibaca`) : t('Notifications', 'Notifikasi')),
    temaTerang: t('Switch to light mode', 'Ganti ke mode terang'),
    temaGelap: t('Switch to dark mode', 'Ganti ke mode gelap'),
    akun: t('Profile & security', 'Profil dan keamanan'),
    tanya: t('Ask Pathy', 'Tanya Pathy'),
    keluar: t('Log out', 'Keluar'),
  }), [lang]);

  // Pencarian mengenal semua halaman, termasuk yang tidak punya baris di rel.
  const menuCari: MenuCari[] = useMemo(() => [
    ...nav.map(item => ({ id: item.id, label: item.label, grup: item.groupLabel ?? '', ikon: item.icon })),
    ...(isMaster ? [] : PILIHAN_BUAT.map(x => ({ id: x.tuju, label: p(x.judul), grup: t('Create a request', 'Buat pengajuan'), ikon: ikonKertas(x.ikon) }))),
    ...SERUMPUN_B2B.flatMap(s => s.isi.filter(a => !nav.some(n => n.id === a.id)).map(a => ({ id: a.id, label: p(a.nama ?? a.label), grup: p(s.induk), ikon: ikonKertas(a.ikon) }))),
  ], [nav, isMaster, lang]);

  const aksiCari: AksiCari[] = useMemo(() => [
    ...(isMaster ? [] : [
      { id: 'buat', label: t('Create a request', 'Buat pengajuan'), ikon: ikonKertas('quote'), onPilih: () => handleSelect('new') },
      ...(klaimAktif ? [{ id: 'lapor', label: t('Report a claim', 'Lapor klaim'), ikon: ikonKertas('claims'), onPilih: () => setLapor({ buka: true, tujuan: {} }) }] : []),
    ]),
    { id: 'pathy', label: t('Ask Pathy', 'Tanya Pathy'), ikon: MessageCircle, onPilih: openPathy },
    { id: 'segarkan', label: t('Refresh data', 'Perbarui data'), ikon: RefreshCw, onPilih: () => { void loadData(true); void loadNotifications(); } },
    { id: 'tema', label: darkMode ? t('Switch to light mode', 'Ganti ke mode terang') : t('Switch to dark mode', 'Ganti ke mode gelap'), ikon: darkMode ? Sun : Moon, onPilih: () => setDarkMode(!darkMode) },
    // handleSelect dibuat ulang tiap render, tetapi perilakunya sama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [darkMode, lang, isMaster, klaimAktif, loadData, loadNotifications, setDarkMode]);

  // Pelat dicari lewat daftar unit yang polisnya berjalan (gateway membatasi
  // hasilnya ke unit milik akun ini).
  // Unit yang masa pertanggungannya berjalan datang dari satu daftar; sisanya
  // (belum terbit, atau berakhir lebih dari setahun lagi) dari rincian batch.
  const muatUnit = useCallback(async (): Promise<UnitDitemukan[]> => {
    if (isMaster) return [];
    const jalan = await getMyB2BFleetRenewals(365);
    const hasil = new Map<string, UnitDitemukan>();
    const perBatch = new Map<string, number>();
    const simpan = (u: { id: string; plate_no: string | null; make: string | null; model: string | null; nasabah_name: string }, batchId: string, nomor: string | null) => {
      hasil.set(u.id, { id: u.id, pelat: u.plate_no ?? '', nama: [u.make, u.model].filter(Boolean).join(' ') || u.nasabah_name, ket: nomor ?? '', berkas: `batch-${batchId}` });
      perBatch.set(batchId, (perBatch.get(batchId) ?? 0) + 1);
    };
    jalan.forEach(u => simpan(u, u.batch_id, u.batch_number));
    const kurang = bulkBatches.filter(b => !['DRAFT', 'CANCELLED'].includes(b.status) && (perBatch.get(b.id) ?? 0) < b.item_count).slice(0, 12);
    const rinci = await Promise.all(kurang.map(b => getB2BBulkBatch(b.id)));
    rinci.forEach((r, i) => r?.items.forEach(u => simpan(u, kurang[i].id, kurang[i].batch_number)));
    return [...hasil.values()];
  }, [isMaster, bulkBatches]);

  const menuDariKabar = (type: string): string => {
    if (type.includes('CLAIM')) return 'claims';
    if (type.includes('BULK_ISSUED') || type.includes('POLICY') || type.includes('DOCUMENT')) return 'documents';
    if (type.includes('BULK') || type.includes('BATCH')) return 'batches';
    if (type.includes('QUOTE')) return 'quotes';
    if (type.includes('PAY') || type.includes('INVOICE')) return 'payments';
    if (type.includes('SUBMISSION') || type.includes('REQUEST') || type === 'B2B_UPDATE') return 'submissions';
    // Tipe lain: riwayat aktivitas, tempat setiap kejadian akun tercatat.
    return 'audit';
  };
  const handleNotificationTap = async (n: SpNotification) => {
    setNotifOpen(false);
    // Buka berkasnya bila notifikasi menyebut berkas yang memang ada di sini.
    const id = berkasDariNotifikasi(n);
    handleSelect(id && berkas.some(b => b.id === id) ? `berkas:${id}` : menuDariKabar(String(n.type ?? '')));
    if (!n.read) {
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x));
      await markNotificationRead(n.id);
    }
  };
  const kabar: Kabar[] = notifications.map(n => ({
    id: n.id, judul: n.title, isi: n.body ?? '', kapan: kapan(n.created_at, lang === Language.EN), baru: !n.read,
    ikon: ikonKabar(String(n.type ?? '')), onBuka: () => void handleNotificationTap(n),
  }));

  const tutupCari = useCallback(() => setCariBuka(false), []);
  const tutupKabar = useCallback(() => setNotifOpen(false), []);
  const handleMarkAllNotifs = async () => {
    if (!client?.id) return;
    await markAllNotificationsRead(client.id);
    setNotifications(prev => prev.map(x => ({ ...x, read: true })));
  };

  const bukaBerkasDari = useCallback((id: string) => handleSelect(`berkas:${id}`),
    // handleSelect dibuat ulang tiap render, tetapi perilakunya sama.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []);
  const bukaLapor = useMemo(() => (klaimAktif && !isMaster ? (tujuan: TujuanLapor) => setLapor({ buka: true, tujuan }) : null), [klaimAktif, isMaster]);
  const tutupLapor = useCallback(() => setLapor(l => (l ? { ...l, buka: false } : l)), []);
  // Klaim yang baru dikirim langsung terbuka di menunya, tanpa menunggu muat ulang.
  const klaimTerkirim = useCallback((k: B2BClaim) => {
    setLapor(null);
    setKlaim(p => [k, ...p.filter(x => x.id !== k.id)]);
    setActiveId('claims');
    setBukaBerkas(`klaim-${k.id}`);
    void loadKlaim();
  }, [loadKlaim]);
  /** Menu yang isinya milik satu klien: Master Admin diberi tahu di mana melihatnya. */
  const pantau = (judul: string, isi: string, tombol?: { label: string; onPilih: () => void }) => (
    <Halaman judul={judul}><Grup><Kosong ikon="lock" judul={t('Belongs to a client account', 'Milik akun klien')} isi={isi} tombol={tombol} /></Grup></Halaman>
  );

  const tunggu = <div className="mj-wadah mj-hal"><Kerangka angka label={t('Loading', 'Memuat')} /></div>;

  const renderContent = () => {
    if (isMaster) {
      const diAdmin = t('To see this for every client, open the Admin dashboard, then B2B.', 'Untuk melihatnya di semua klien, buka Dashboard Admin, lalu B2B.');
      if (activeId === 'new-quote') {
        return pantau(t('Work out the premium', 'Hitung premi'),
          t('Quotes are made from a client account, because the price uses that client\'s rates and data.', 'Penawaran dibuat dari akun klien, karena harganya memakai tarif dan data klien itu.'),
          { label: t('See client quotes', 'Lihat penawaran klien'), onPilih: () => handleSelect('quotes') });
      }
      if (activeId === 'new' || activeId === 'new-unit' || activeId === 'new-single' || activeId === 'new-bulk') {
        return pantau(t('Create a request', 'Buat pengajuan'), t('Orders and requests are made from a client account.', 'Order dan pengajuan dibuat dari akun klien.'),
          { label: t('See client requests', 'Lihat pengajuan klien'), onPilih: () => handleSelect('submissions') });
      }
      if (activeId === 'fleet') return pantau(t('Fleet Calendar', 'Kalender Armada'), diAdmin);
      if (activeId === 'payments') return pantau(t('Payments', 'Pembayaran'), diAdmin);
      if (activeId === 'documents') return pantau(t('Documents', 'Dokumen'), diAdmin);
      if (activeId === 'audit') return pantau(t('Activity Log', 'Riwayat Aktivitas'), diAdmin);
    }

    switch (activeId) {
      case 'fleet':
        return (
          <B2BFleetCalendar
            lang={lang} clientId={client?.id ?? ''} onBerkas={bukaBerkasDari}
            unitArmada={bulkBatches.filter(b => b.status === 'ISSUED').reduce((n, b) => n + (Number(b.item_count) || 0), 0)}
          />
        );

      case 'workshops':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <WorkshopDirectory variant="b2b" />
          </Suspense>
        );

      case 'dashboard':
        return (
          <B2BDashboard
            client={client}
            pantau={isMaster}
            berkas={berkas}
            bulkBatches={bulkBatches}
            notifikasi={notifications}
            buka={bukaBerkas}
            onBuka={setBukaBerkas}
            onNavigate={handleSelect}
            lang={lang}
            loading={initialLoading}
            refreshing={dataRefreshing}
            lastUpdatedAt={lastDataUpdatedAt}
            loadError={loadError}
            loadErrorDetail={loadErrorDetail}
            onRefresh={muatUlang}
          />
        );
      case 'new':
        return (
          <Suspense fallback={tunggu}>
            <B2BBuat
              clientId={client?.id ?? ''} lang={lang} onNavigate={handleSelect}
              onLanjutkan={() => { setUnitOrderDraft(loadB2BOrderDraft(client?.id)?.values ?? null); setActiveId('new-unit'); }}
            />
          </Suspense>
        );
      case 'new-quote':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BUnitOrder
              mode="quote"
              clientId={client?.id ?? ''}
              client={client}
              onDone={() => handleSelect('dashboard')}
              onBack={() => handleSelect('new')}
              onDirtyChange={handleWizardDirty}
              onUpgradeToOrder={(draft) => {
                setUnitOrderDraft(draft);
                setActiveId('new-unit');
              }}
              lang={lang}
            />
          </Suspense>
        );
      case 'new-unit':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BUnitOrder
              key={unitOrderDraft ? 'from-quote' : 'fresh'}
              mode="order"
              initialDraft={unitOrderDraft}
              clientId={client?.id ?? ''}
              client={client}
              onDone={() => guardLeave(() => { setUnitOrderDraft(null); void loadData(); selectNow('batches'); })}
              onBack={() => handleSelect('new')}
              onDirtyChange={handleWizardDirty}
              lang={lang}
            />
          </Suspense>
        );
      case 'new-single':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BNewSubmission
              key={produkAjuan ?? 'pilih'}
              produkAwal={produkAjuan}
              clientId={client?.id ?? ''}
              client={client}
              onDone={() => { void loadData(); handleSelect('submissions'); }}
              lang={lang}
            />
          </Suspense>
        );
      case 'new-bulk':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BBulkImport
              clientId={client?.id ?? ''}
              client={client}
              onDone={() => { void loadData(); handleSelect('batches'); }}
              lang={lang}
            />
          </Suspense>
        );
      case 'submissions': case 'batches': case 'quotes': case 'claims':
        return (
          <Suspense fallback={tunggu}>
            <MenuB2B
              menu={activeId}
              pantau={isMaster}
              clientId={client?.id ?? ''}
              perusahaan={isMaster ? t('All clients', 'Semua klien') : displayName}
              berkas={berkas}
              notifikasi={notifications}
              buka={bukaBerkas}
              onBuka={setBukaBerkas}
              onNavigate={handleSelect}
              lang={lang}
              memuat={initialLoading || (activeId === 'claims' && klaimAktif === null && !klaimGagal)}
              menyegarkan={dataRefreshing}
              gagal={loadError || (activeId === 'claims' && klaimGagal) ? loadErrorDetail || t('Check your connection, then try again.', 'Periksa koneksi internet Anda, lalu coba lagi.') : null}
              onUlang={muatUlang}
              klaimAktif={klaimAktif}
            />
          </Suspense>
        );
      case 'payments':
        return (
          <Suspense fallback={tunggu}>
            <B2BPayments lang={lang} onBerkas={bukaBerkasDari} />
          </Suspense>
        );
      case 'analytics':
        return (
          <Suspense fallback={tunggu}>
            <B2BAnalytics
              submissions={submissions}
              quotes={quotes}
              bulkBatches={bulkBatches}
              lang={lang}
              loading={initialLoading}
              onBerkas={bukaBerkasDari}
            />
          </Suspense>
        );
      case 'documents':
        return (
          <Suspense fallback={tunggu}>
            <B2BDocuments lang={lang} onBerkas={bukaBerkasDari} />
          </Suspense>
        );
      case 'audit':
        return (
          <Suspense fallback={tunggu}>
            <B2BAuditLog lang={lang} onBerkas={bukaBerkasDari} />
          </Suspense>
        );
      case 'faq':
        return (
          <Suspense fallback={tunggu}>
            <B2BFaq lang={lang} onNavigate={handleSelect} />
          </Suspense>
        );
      case 'profile':
        return (
          <Suspense fallback={tunggu}>
            <B2BProfile
              client={client}
              clientId={client?.id ?? ''}
              lang={lang}
              onLogout={onLogout}
              masterView={isMaster}
              onNavigate={handleSelect}
            />
          </Suspense>
        );
    }
  };

  // Halaman yang berbagi satu baris di rel saling berpindah dari sini, dan
  // formulir selalu bisa kembali ke pintunya. Dengan satu berkas terbuka di HP,
  // berkas itu punya tombol kembalinya sendiri.
  const serumpun = bukaBerkas ? null : serumpunB2B(activeId);
  const kepalaSerumpun = serumpun ? (
    <nav className="mj-serumpun mj-serumpun--tetap" aria-label={p(serumpun.induk)}>
      {serumpun.isi.map(a => (
        <a
          key={a.id} href={b2bPathForSection(a.id)} aria-current={a.id === activeId ? 'page' : undefined}
          onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); handleSelect(a.id); }}
        >{p(a.label)}</a>
      ))}
    </nav>
  ) : activeId === 'new-bulk' || activeId === 'new-single' ? (
    <button type="button" className="mj-b mj-kembali" data-kecil data-jenis="polos" onClick={() => handleSelect('new')}>
      <ChevronLeft size={17} aria-hidden />{t('Create a request', 'Buat pengajuan')}
    </button>
  ) : null;

  return (
    <B2BToastProvider>
      <div
        className="sp-b2b-root sp-icy-glass b2b-dvh-min relative transition-colors duration-200"
        style={{ fontFamily: 'var(--spc-font, Inter, system-ui, sans-serif)' }}
      >
        {/* Gerak dan gaya bersama layar B2B lain (tabel, skeleton, ripple). */}
        <B2BAmbient />
        <PortalFrame
          portal={isMaster ? t('B2B monitor', 'Pantau B2B') : 'Portal B2B'}
          menu={nav}
          aktif={indukMenuB2B(activeId)}
          onPilih={handleSelect}
          tabs={mobileTabs}
          labelTab={mobileLabels}
          label={labelRangka}
          akun={{ nama: displayName, ket: userCode, inisial: initials, pihak: isMaster ? 'sp' : 'b2b' }}
          onAkun={() => handleSelect('profile')}
          onKeluar={() => { clearB2BOrderDraft(client?.id); onLogout(); }}
          onCari={() => setCariBuka(true)}
          onKabar={() => { setNotifOpen(true); void loadNotifications(); }}
          kabarBaru={unreadNotifCount}
          gelap={darkMode}
          onTema={() => setDarkMode(!darkMode)}
          onTanya={openPathy}
          tanpaGeser={SWIPE_EXCLUDE.includes(activeId) ? [indukMenuB2B(activeId)] : undefined}
          onKembali={bukaBerkas ? () => setBukaBerkas(null) : null}
        >
          <PlatformBroadcastBanner target="b2b" className="mb-4 max-w-7xl mx-auto" />
          <PageTransition pageKey={activeId}>
            {kepalaSerumpun}
            <KonteksLapor.Provider value={bukaLapor}>{renderContent()}</KonteksLapor.Provider>
          </PageTransition>
        </PortalFrame>

        <LembarCari
          buka={cariBuka} onTutup={tutupCari} sisi={sisi} lang={bahasa} berkas={berkas} menu={menuCari} aksi={aksiCari}
          muatUnit={muatUnit} onBerkas={(id) => handleSelect(`berkas:${id}`)} onMenu={handleSelect}
        />
        <LembarKabar
          buka={notifOpen} onTutup={tutupKabar} kabar={kabar} memuat={notifLoading} gagal={notifGagal}
          onUlang={() => void loadNotifications()} onBacaSemua={() => void handleMarkAllNotifs()} en={lang === Language.EN}
        />

        {lapor && (
          <Suspense fallback={null}>
            <LaporKlaim buka={lapor.buka} tujuan={lapor.tujuan} bahasa={lang} onTutup={tutupLapor} onTerkirim={klaimTerkirim} />
          </Suspense>
        )}

        {/* Keluar dari wizard order/penawaran dengan isian yang belum dikirim */}
        <B2BConfirmModal
          open={pendingLeave !== null}
          title={t('Leave this order?', 'Tinggalkan order ini?')}
          description={pendingLeave && activeId === 'new-unit' && loadB2BOrderDraft(client?.id)
            ? t(
              'The vehicle and its cover are saved on this device for 7 days, so you can continue from Create a request. Customer details and photos are not saved.',
              'Kendaraan dan perlindungannya tersimpan 7 hari di perangkat ini, jadi bisa dilanjutkan dari Buat pengajuan. Data nasabah dan foto tidak ikut tersimpan.',
            )
            : t(
              'The details you entered have not been sent and will be lost.',
              'Data yang sudah Anda isi belum dikirim dan akan hilang.',
            )}
          confirmLabel={t('Leave', 'Tinggalkan')}
          cancelLabel={t('Keep editing', 'Lanjut mengisi')}
          variant="danger"
          onConfirm={() => {
            const go = pendingLeave;
            wizardDirtyRef.current = false;
            setPendingLeave(null);
            go?.();
          }}
          onCancel={() => setPendingLeave(null)}
        />

        {/* Corporate session idle security modal */}
        <B2BConfirmModal
          open={idleWarningSec !== null}
          title={t('Session expiring soon', 'Sesi akan berakhir')}
          description={
            <>
              {t(
                'For corporate data security, inactive sessions lock automatically. Your session will end in ',
                'Demi keamanan data korporat, sesi tidak aktif dikunci otomatis. Sesi Anda akan berakhir dalam ',
              )}
              <strong className="font-mono text-rose-600">
                {idleWarningSec != null
                  ? `${Math.floor(idleWarningSec / 60)}:${String(idleWarningSec % 60).padStart(2, '0')}`
                  : '0:00'}
              </strong>.
            </>
          }
          confirmLabel={t('Continue Session', 'Lanjutkan Sesi')}
          cancelLabel={t('Log Out Now', 'Keluar Sekarang')}
          variant="primary"
          onConfirm={continueSession}
          onCancel={onLogout}
        />

        {/* Pathy floating chat */}
        <PathyChat
          lang={lang}
          currentUser={{ name: client?.company_name, id: client?.id, role: client?.role }}
          hideLauncher
        />
      </div>
    </B2BToastProvider>
  );
};

/** Formulir dan direktori memakai huruf, kertas, dan kolom isian Meja kerja (meja.css bagian 10). */
const HAL_FORMULIR = new Set(['new-quote', 'new-unit', 'new-bulk', 'new-single', 'workshops']);

/* Smooth page transition: crisp vertical glide without blur layer trap, reduced-motion safe. */
const PageTransition: React.FC<{ pageKey: string; children: React.ReactNode }> = ({ pageKey, children }) => {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        className={HAL_FORMULIR.has(pageKey) ? 'mj-form' : undefined}
        initial={reduce ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.995 }}
        animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
        exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.997 }}
        transition={reduce ? { duration: 0.01 } : { duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

export default B2BPortal;
