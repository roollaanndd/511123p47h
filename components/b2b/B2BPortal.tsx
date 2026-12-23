// B2BPortal — dashboard shell host for the corporate portal.
//
// Desktop-first sidebar + topbar via <B2BShell> with:
//   - Theme-aware light & dark mode (--b2b-* tokens)
//   - Live in-app notification drawer (policy issued, quote updates)
//   - Corporate session idle guard (25-min warning + 5-min countdown → auto-logout)
//   - Command palette (⌘K) with quick actions + deep-linked section filters
//   - Smooth reduced-motion-safe page transitions
//   - Below lg (v2.9.32): bottom tab bar, push-over drawer, swipe between
//     tabs and back, shrinking topbar, collapsing title, hold for shortcuts

import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  MessageSquare, ShieldCheck, Bell, CheckCheck, RefreshCw, Sun, Moon, FileCheck, Layers, LayoutGrid, Calculator, Inbox,
} from 'lucide-react';
import {
  IcyBackdrop, GiHome, GiCalendar, GiAnalytics, GiCreate, GiQuote, GiOrderUnit, GiBulkImport, GiSubmission,
  GiBatches, GiQuotes, GiPayments, GiDocuments, GiWorkshop, GiAudit, GiHelp, GiCompany,
} from '../shared/glass';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language, UserRole } from '../../types';
import {
  getB2BSubmissions, getAllB2BSubmissions,
  getB2BQuotes, getAllB2BQuotes,
  getB2BBulkBatches, adminListB2BUsers,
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
  B2BAmbient, B2BShell, B2BGlass, B2BToastProvider, B2BCommandPalette,
  B2BPageSkeleton, B2BListSkeleton, B2BSidePanel, B2BConfirmModal, B2BPill, B2BButton,
  B2B_ICON_STROKE,
  type B2BNavItem, type B2BCommandAction,
} from './dashboard/ui';
import type { B2BMobileTab, B2BMobileNavLabels } from './dashboard/mobileNav';
import { EmptyState } from '../ui/EmptyState';

// Creation forms and long inputs: a stray horizontal swipe there would throw
// typed work away, so swipe navigation is off on these sections.
const SWIPE_EXCLUDE: string[] = ['new-unit', 'new-quote', 'new-bulk', 'new-single', 'profile'];
// Wizard order/penawaran: keluar dengan data terisi meminta konfirmasi dulu.
const WIZARD_SECTIONS: string[] = ['new-unit', 'new-quote'];
import B2BDashboard from './B2BDashboard';
import { B2B_SECTIONS, b2bPathForSection, b2bSectionFromPath, isB2BPath } from './b2bRoutes';
import B2BFleetCalendar from './B2BFleetCalendar';
import type { B2BUnitDraft } from './B2BUnitOrder';

const B2BNewSubmission  = lazy(() => import('./B2BNewSubmission'));
const B2BUnitOrder      = lazy(() => import('./B2BUnitOrder'));
const B2BBulkImport     = lazy(() => import('./B2BBulkImport'));
const B2BSubmissions    = lazy(() => import('./B2BSubmissions'));
const B2BBulkBatches    = lazy(() => import('./B2BBulkBatches'));
const B2BQuotes         = lazy(() => import('./B2BQuotes'));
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
  | 'new-quote' | 'new-unit' | 'new-single' | 'new-bulk'
  | 'submissions' | 'batches'
  | 'quotes'
  | 'workshops'
  | 'payments' | 'audit' | 'analytics' | 'documents' | 'faq'
  | 'profile';

const IDLE_WARN_MS = 25 * 60 * 1000;   // 25 min inactivity → show security warning
const IDLE_LOGOUT_MS = 30 * 60 * 1000; // 30 min inactivity → auto-logout

function fmtNotifTime(iso: string | undefined, lang: Language): string {
  if (!iso) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (diffMin < 1) return lang === Language.EN ? 'Just now' : 'Baru saja';
  if (diffMin < 60) return lang === Language.EN ? `${diffMin}m ago` : `${diffMin} mnt lalu`;
  const h = Math.floor(diffMin / 60);
  if (h < 24) return lang === Language.EN ? `${h}h ago` : `${h} jam lalu`;
  return lang === Language.EN ? `${Math.floor(h / 24)}d ago` : `${Math.floor(h / 24)} hr lalu`;
}

const B2BPortal: React.FC<Props> = ({ client, onLogout, lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const isMaster = client?.role === UserRole.MASTER_ADMIN;

  // v2.23.0 — menu aktif dibaca dari alamat (/b2bapps/quotes, dst.).
  const [activeId, setActiveId] = useState<Section>(
    () => (b2bSectionFromPath(window.location.pathname) ?? 'dashboard') as Section,
  );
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
    const target = b2bPathForSection(activeId);
    if (here === target) return;
    if (firstRun) window.history.replaceState(window.history.state, '', target + window.location.search);
    else window.history.pushState({ spB2BSection: activeId }, '', target);
  }, [activeId]);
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
        if (!window.confirm('Tinggalkan halaman ini? Data order yang sudah Anda isi belum dikirim dan akan hilang.')) {
          window.history.pushState({ spB2BSection: current }, '', b2bPathForSection(current));
          return;
        }
        wizardDirtyRef.current = false;
      }
      setActiveId(section as Section);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [unitOrderDraft, setUnitOrderDraft] = useState<Partial<B2BUnitDraft> | null>(null);
  const [batchInitialFilter, setBatchInitialFilter] = useState<string>('ALL');
  const [darkMode, setDarkMode] = useDarkMode();
  const [submissions, setSubmissions] = useState<SpB2BSubmission[]>([]);
  const [quotes, setQuotes] = useState<SpB2BQuote[]>([]);
  const [bulkBatches, setBulkBatches] = useState<SpB2BBatch[]>([]);
  const [companyByClient, setCompanyByClient] = useState<Record<string, string>>({});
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

  // Corporate session idle guard
  const lastActivityRef = useRef<number>(Date.now());
  const [idleWarningSec, setIdleWarningSec] = useState<number | null>(null);

  const loadData = useCallback(async (silent = false) => {
    if (!client?.id || dataLoadInFlight.current) return;
    dataLoadInFlight.current = true;
    if (silent) setDataRefreshing(true);
    setLoadError(false);
    setLoadErrorDetail('');
    let succeeded = false;
    try {
      if (isMaster) {
        const [subs, qs, batches, clients] = await Promise.all([
          getAllB2BSubmissions(),
          getAllB2BQuotes(),
          getB2BBulkBatches({ all: true }),
          adminListB2BUsers(),
        ]);
        setSubmissions(subs);
        setQuotes(qs);
        setBulkBatches(batches);
        setCompanyByClient(Object.fromEntries(
          clients.map(c => [c.id, c.company_name || c.name || '—']),
        ));
        succeeded = true;
      } else {
        const [subs, qs, batches] = await Promise.all([
          getB2BSubmissions(client.id),
          getB2BQuotes(client.id),
          getB2BBulkBatches(),
        ]);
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
      setInitialLoading(false);
      setDataRefreshing(false);
      dataLoadInFlight.current = false;
      if (succeeded) {
        lastDataSuccessAt.current = Date.now();
        setLastDataUpdatedAt(lastDataSuccessAt.current);
      }
    }
  }, [client?.id, isMaster]);

  const loadNotifications = useCallback(async () => {
    if (!client?.id) return;
    setNotifLoading(true);
    try {
      const items = await getNotifications(client.id);
      setNotifications(items);
    } catch (err) {
      console.error('Unable to load B2B notifications:', err);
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

  const continueSession = () => {
    lastActivityRef.current = Date.now();
    setIdleWarningSec(null);
  };

  const selectNow = (id: string) => {
    if (id.startsWith('batches:')) {
      setBatchInitialFilter(id.slice('batches:'.length) || 'ALL');
      setActiveId('batches');
      return;
    }
    if (id === 'new-order' || id === 'new-unit') { setUnitOrderDraft(null); setActiveId('new-unit'); return; }
    if (id === 'history')   { setBatchInitialFilter('ALL'); setActiveId('batches'); return; }
    if (id === 'batches')   { setBatchInitialFilter('ALL'); }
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

  const pendingRequests = submissions.filter(s => s.status === 'SUBMITTED' || s.status === 'REVIEWING').length;
  const pendingQuotes = quotes.filter(q => q.status === 'PENDING').length;
  const actionBatches = bulkBatches.filter(b => b.status === 'SUBMITTED' || b.status === 'INVOICED').length;
  const unreadNotifCount = notifications.filter(n => !n.read).length;

  const nav: B2BNavItem[] = useMemo(() => [
    { id: 'dashboard', label: t('Dashboard', 'Dashboard'), icon: GiHome, groupLabel: t('Overview', 'Ikhtisar') },
    { id: 'fleet', label: t('Fleet Calendar', 'Kalender Armada'), icon: GiCalendar, groupLabel: t('Overview', 'Ikhtisar') },
    { id: 'analytics', label: t('Analytics', 'Analitik'), icon: GiAnalytics, groupLabel: t('Overview', 'Ikhtisar') },
    {
      id: 'new-order',
      label: t('Create order', 'Buat order'),
      icon: GiCreate,
      featured: true,
      groupLabel: t('Create', 'Aksi'),
      children: [
        { id: 'new-quote',  label: t('Calculator & Quote', 'Kalkulator & Penawaran'), icon: GiQuote },
        { id: 'new-unit',   label: t('Unit (Vehicle)', 'Order Unit'), icon: GiOrderUnit },
        { id: 'new-bulk',   label: t('Bulk Import', 'Impor Massal'), icon: GiBulkImport },
        { id: 'new-single', label: t('Other Request', 'Pengajuan Lain'), icon: GiSubmission },
      ],
    },
    {
      id: 'history',
      label: t('Activity', 'Riwayat'),
      icon: GiBatches,
      badge: pendingRequests + pendingQuotes + actionBatches,
      groupLabel: t('Operations', 'Operasional'),
      children: [
        { id: 'batches',     label: t('Orders & Batches', 'Order Unit & Batch'), icon: GiBatches },
        { id: 'submissions', label: t('Requests', 'Pengajuan'), icon: GiSubmission },
        { id: 'quotes',      label: t('Quotes', 'Penawaran'), icon: GiQuotes },
      ],
    },
    { id: 'payments', label: t('Payments', 'Pembayaran'), icon: GiPayments, groupLabel: t('Operations', 'Operasional') },
    { id: 'documents', label: t('Documents', 'Dokumen'), icon: GiDocuments, groupLabel: t('Operations', 'Operasional') },
    { id: 'workshops', label: t('Workshop directory', 'Direktori Bengkel'), icon: GiWorkshop, groupLabel: t('Operations', 'Operasional') },
    { id: 'audit', label: t('Activity Log', 'Riwayat Aktivitas'), icon: GiAudit, groupLabel: t('Account', 'Akun') },
    { id: 'faq', label: t('Help & FAQ', 'Bantuan & FAQ'), icon: GiHelp, groupLabel: t('Account', 'Akun') },
    { id: 'profile', label: t('Profile & Security', 'Profil & Keamanan'), icon: GiCompany, groupLabel: t('Account', 'Akun') },
  ], [pendingRequests, pendingQuotes, actionBatches, lang]);

  // Bottom tab bar below lg. Order = swipe order for the non-featured tabs
  // (Dashboard ⇄ Riwayat ⇄ Bayar); "Buat" is the raised centre action and
  // "Lainnya" grows the bar into the full menu.
  const mobileTabs: B2BMobileTab[] = useMemo(() => [
    {
      id: 'dashboard', label: t('Home', 'Dashboard'), icon: GiHome, matches: ['dashboard'],
      shortcuts: [
        { id: 'analytics', label: t('Analytics', 'Analitik'), icon: GiAnalytics },
        { id: 'fleet', label: t('Fleet Calendar', 'Kalender Armada'), icon: GiCalendar },
      ],
    },
    {
      id: 'batches', label: t('Activity', 'Riwayat'), icon: GiBatches, matches: ['batches', 'submissions', 'quotes'],
      badge: pendingRequests + pendingQuotes + actionBatches,
      shortcuts: [
        { id: 'batches', label: t('Orders & Batches', 'Order Unit & Batch'), icon: GiBatches },
        { id: 'submissions', label: t('Requests', 'Pengajuan'), icon: GiSubmission },
        { id: 'quotes', label: t('Quotes', 'Penawaran'), icon: GiQuotes },
      ],
    },
    {
      id: 'new-unit', label: t('Create', 'Buat'), icon: GiCreate, featured: true,
      matches: ['new-unit', 'new-quote', 'new-bulk', 'new-single'],
      shortcuts: [
        { id: 'new-quote', label: t('Calculator & Quote', 'Kalkulator & Penawaran'), icon: GiQuote },
        { id: 'new-unit', label: t('Unit Order', 'Order Unit'), icon: GiOrderUnit },
        { id: 'new-bulk', label: t('Bulk Import', 'Impor Massal'), icon: GiBulkImport },
        { id: 'new-single', label: t('Other Request', 'Pengajuan Lain'), icon: GiSubmission },
      ],
    },
    {
      id: 'payments', label: t('Payments', 'Bayar'), icon: GiPayments, matches: ['payments', 'documents'],
      shortcuts: [
        { id: 'payments', label: t('Payments', 'Pembayaran'), icon: GiPayments },
        { id: 'documents', label: t('Documents', 'Dokumen'), icon: GiDocuments },
        { id: 'audit', label: t('Activity Log', 'Riwayat Aktivitas'), icon: GiAudit },
      ],
    },
    { id: 'more', label: t('More', 'Lainnya'), icon: LayoutGrid, matches: [], opensMenu: true },
  ], [pendingRequests, pendingQuotes, actionBatches, lang]);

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

  const breadcrumb = useMemo((): string[] => {
    const root = t('Portal B2B', 'Portal B2B');
    const crOverview = t('Overview', 'Ikhtisar');
    const crCreate = t('Create', 'Aksi');
    const crOps = t('Operations', 'Operasional');
    const crAccount = t('Account', 'Akun');
    switch (activeId) {
      case 'dashboard':   return [root, crOverview, t('Dashboard', 'Dashboard')];
      case 'fleet':       return [root, crOverview, t('Fleet Calendar', 'Kalender Armada')];
      case 'analytics':   return [root, crOverview, t('Analytics', 'Analitik')];
      case 'new-quote':   return [root, crCreate, t('Calculator & Quote', 'Kalkulator & Penawaran')];
      case 'new-unit':    return [root, crCreate, t('Unit Order', 'Order Unit')];
      case 'new-single':  return [root, crCreate, t('Other Request', 'Pengajuan Lain')];
      case 'new-bulk':    return [root, crCreate, t('Bulk Import', 'Impor Massal')];
      case 'submissions': return [root, crOps, t('Requests', 'Pengajuan')];
      case 'batches':     return [root, crOps, t('Orders & Batches', 'Order Unit & Batch')];
      case 'quotes':      return [root, crOps, t('Quotes', 'Penawaran')];
      case 'payments':    return [root, crOps, t('Payments', 'Pembayaran')];
      case 'documents':   return [root, crOps, t('Documents', 'Dokumen')];
      case 'workshops':   return [root, crOps, t('Workshop directory', 'Direktori Bengkel')];
      case 'audit':       return [root, crAccount, t('Activity Log', 'Riwayat Aktivitas')];
      case 'faq':         return [root, crAccount, t('Help & FAQ', 'Bantuan & FAQ')];
      case 'profile':     return [root, crAccount, t('Profile & Security', 'Profil & Keamanan')];
    }
    return [root];
  }, [activeId, lang]);

  const masterName = client?.name || 'Master Admin';
  const displayName = isMaster ? masterName : (client?.company_name ?? 'Company');
  const userCode = isMaster
    ? t('Master Admin · Monitor', 'Master Admin · Mode Pantau')
    : t('B2B Client', 'Klien B2B');
  const initials = (isMaster ? masterName : (client?.company_name ?? 'B2B'))
    .split(' ').slice(0, 2).map((w: string) => w[0] ?? '').join('').toUpperCase();

  const openPathy = () => window.dispatchEvent(new CustomEvent(PATHY_OPEN_EVENT));

  const commandActions: B2BCommandAction[] = useMemo(() => [
    {
      id: 'cmd-pathy',
      label: t('Ask Pathy AI Assistant', 'Tanya Asisten Pathy AI'),
      group: t('Quick Action', 'Aksi Cepat'),
      icon: MessageSquare,
      onRun: openPathy,
    },
    {
      id: 'cmd-notifs',
      label: t('Open Notifications', 'Buka Notifikasi'),
      group: t('Quick Action', 'Aksi Cepat'),
      icon: Bell,
      onRun: () => { setNotifOpen(true); void loadNotifications(); },
    },
    {
      id: 'cmd-refresh',
      label: t('Refresh Portal Data', 'Muat Ulang Data Portal'),
      group: t('Quick Action', 'Aksi Cepat'),
      icon: RefreshCw,
      onRun: () => { void loadData(); void loadNotifications(); },
    },
    {
      id: 'cmd-theme',
      label: darkMode ? t('Switch to Light Mode', 'Beralih ke Mode Terang') : t('Switch to Dark Mode', 'Beralih ke Mode Gelap'),
      group: t('Appearance', 'Tampilan'),
      icon: darkMode ? Sun : Moon,
      onRun: () => setDarkMode(!darkMode),
    },
  ], [darkMode, lang, loadData, loadNotifications, setDarkMode]);

  const handleNotificationTap = async (n: SpNotification) => {
    if (!n.read) {
      await markNotificationRead(n.id);
      setNotifications(prev => prev.map(x => x.id === n.id ? { ...x, read: true } : x));
    }
    const type = String(n.type ?? '');
    if (type.includes('BULK_ISSUED')) {
      handleSelect('documents');
      setNotifOpen(false);
    } else if (type.includes('BULK') || type.includes('BATCH')) {
      handleSelect('batches');
      setNotifOpen(false);
    } else if (type.includes('QUOTE')) {
      handleSelect('quotes');
      setNotifOpen(false);
    } else if (type.includes('PAY') || type.includes('INVOICE')) {
      handleSelect('payments');
      setNotifOpen(false);
    } else if (type.includes('SUBMISSION') || type.includes('REQUEST')) {
      handleSelect('submissions');
      setNotifOpen(false);
    } else if (type.includes('POLICY') || type.includes('DOCUMENT')) {
      handleSelect('documents');
      setNotifOpen(false);
    } else {
      // Tipe lain: buka riwayat aktivitas, tempat setiap kejadian akun tercatat.
      handleSelect('audit');
      setNotifOpen(false);
    }
  };

  const handleMarkAllNotifs = async () => {
    if (!client?.id) return;
    await markAllNotificationsRead(client.id);
    setNotifications(prev => prev.map(x => ({ ...x, read: true })));
  };

  const renderContent = () => {
    if (isMaster && (activeId === 'new-unit' || activeId === 'new-quote' || activeId === 'new-single' || activeId === 'new-bulk')) {
      const isQuote = activeId === 'new-quote';
      return (
        <div className="max-w-md mx-auto mt-8">
          <B2BGlass className="p-6 text-center space-y-3">
            <div className="mx-auto w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--sp-brand-emerald, #2B8040) 12%, transparent)' }}>
              <ShieldCheck size={18} className="text-emerald-700" />
            </div>
            <p className="font-black text-sm text-neutral-900">{t('Monitor Mode', 'Mode Pantau')}</p>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isQuote
                ? t('The calculator and quotes are made from a B2B client account, because the price uses that client\'s rates and data. As Master Admin you can review every client quote in Quotes.',
                    'Kalkulator dan penawaran dibuat dari akun klien B2B, karena harganya memakai tarif dan data klien itu. Sebagai Master Admin, Anda dapat melihat semua penawaran klien di menu Penawaran.')
                : t('Submissions are created by B2B client accounts. As Master Admin you can review all client submissions in Requests and Quotes.',
                    'Pengajuan dibuat oleh akun klien B2B. Sebagai Master Admin, Anda dapat memantau seluruh ajuan klien pada Pengajuan dan Penawaran.')}
            </p>
            <div className="pt-1">
              <B2BButton variant="ghost" icon={isQuote ? FileCheck : Inbox} onClick={() => handleSelect(isQuote ? 'quotes' : 'submissions')}>
                {isQuote ? t('Open Quotes', 'Buka Penawaran') : t('Open Requests', 'Buka Pengajuan')}
              </B2BButton>
            </div>
          </B2BGlass>
        </div>
      );
    }
    if (isMaster && activeId === 'fleet') {
      return (
        <div className="max-w-md mx-auto mt-8">
          <B2BGlass className="p-6 text-center space-y-3">
            <div className="mx-auto w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--sp-brand-emerald, #2B8040) 12%, transparent)' }}>
              <ShieldCheck size={18} className="text-emerald-700" />
            </div>
            <p className="font-black text-sm text-neutral-900">{t('Monitor Mode', 'Mode Pantau')}</p>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {t('The fleet calendar shows one client\'s own units. Renewals for every client are visible under CMS → B2B → Bulk Batches.',
                 'Kalender armada menampilkan unit milik satu klien. Perpanjangan seluruh klien dapat dilihat pada CMS → B2B → Bulk Batches.')}
            </p>
          </B2BGlass>
        </div>
      );
    }

    switch (activeId) {
      case 'fleet':
        return <B2BFleetCalendar lang={lang} clientId={client?.id ?? ''} />;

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
            submissions={submissions}
            quotes={quotes}
            bulkBatches={bulkBatches}
            onNavigate={handleSelect}
            onNavigateBulk={handleSelect}
            onPathyOpen={openPathy}
            companyByClient={companyByClient}
            lang={lang}
            loading={initialLoading}
            refreshing={dataRefreshing}
            lastUpdatedAt={lastDataUpdatedAt}
            loadError={loadError}
            loadErrorDetail={loadErrorDetail}
            onRetry={() => { void loadData(); }}
            onRefresh={() => { void loadData(true); }}
          />
        );
      case 'new-quote':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BUnitOrder
              mode="quote"
              clientId={client?.id ?? ''}
              client={client}
              onDone={() => handleSelect('dashboard')}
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
              onDirtyChange={handleWizardDirty}
              lang={lang}
            />
          </Suspense>
        );
      case 'new-single':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
            <B2BNewSubmission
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
      case 'submissions':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BSubmissions
              clientId={client?.id ?? ''}
              lang={lang}
              onNavigate={(tab) => handleSelect(tab)}
              allClients={isMaster}
            />
          </Suspense>
        );
      case 'batches':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BBulkBatches
              clientId={client?.id ?? ''}
              lang={lang}
              allClients={isMaster}
              initialStatusFilter={batchInitialFilter}
              onNavigate={handleSelect}
            />
          </Suspense>
        );
      case 'quotes':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BQuotes
              clientId={client?.id ?? ''}
              lang={lang}
              companyName={client?.company_name}
              allClients={isMaster}
              companyByClient={companyByClient}
              onQuoteChanged={() => { void loadData(); }}
            />
          </Suspense>
        );
      case 'payments':
        if (isMaster) {
          return (
            <div className="max-w-md mx-auto mt-8">
              <B2BGlass className="p-6 text-center space-y-3">
                <div className="mx-auto w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--sp-brand-emerald, #2B8040) 12%, transparent)' }}>
                  <ShieldCheck size={18} className="text-emerald-700" />
                </div>
                <p className="font-black text-sm text-neutral-900">{t('Monitor Mode', 'Mode Pantau')}</p>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {t('Payments for all clients are visible in the Admin Bulk Batches view.',
                     'Pembayaran seluruh klien dapat dilihat pada CMS Admin, tab Bulk Batches.')}
                </p>
              </B2BGlass>
            </div>
          );
        }
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BPayments lang={lang} />
          </Suspense>
        );
      case 'analytics':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="dashboard" />}>
            <B2BAnalytics
              submissions={submissions}
              quotes={quotes}
              bulkBatches={bulkBatches}
              lang={lang}
              loading={initialLoading}
            />
          </Suspense>
        );
      case 'documents':
        if (isMaster) {
          return (
            <div className="max-w-md mx-auto mt-8">
              <B2BGlass className="p-6 text-center space-y-3">
                <div className="mx-auto w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--sp-brand-emerald, #2B8040) 12%, transparent)' }}>
                  <ShieldCheck size={18} className="text-emerald-700" />
                </div>
                <p className="font-black text-sm text-neutral-900">{t('Monitor Mode', 'Mode Pantau')}</p>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {t('Documents for all clients are visible under CMS → B2B → Bulk Batches.',
                     'Dokumen seluruh klien dapat dilihat pada CMS → B2B → Bulk Batches.')}
                </p>
              </B2BGlass>
            </div>
          );
        }
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BDocuments lang={lang} />
          </Suspense>
        );
      case 'audit':
        if (isMaster) {
          return (
            <div className="max-w-md mx-auto mt-8">
              <B2BGlass className="p-6 text-center space-y-3">
                <div className="mx-auto w-11 h-11 rounded-2xl flex items-center justify-center" style={{ background: 'color-mix(in srgb, var(--sp-brand-emerald, #2B8040) 12%, transparent)' }}>
                  <ShieldCheck size={18} className="text-emerald-700" />
                </div>
                <p className="font-black text-sm text-neutral-900">{t('Monitor Mode', 'Mode Pantau')}</p>
                <p className="text-xs text-neutral-600 leading-relaxed">
                  {t('Full activity log for every client is available under CMS → B2B → Aktivitas.',
                     'Log aktivitas seluruh klien tersedia di CMS → B2B → Aktivitas.')}
                </p>
              </B2BGlass>
            </div>
          );
        }
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BAuditLog lang={lang} />
          </Suspense>
        );
      case 'faq':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="list" />}>
            <B2BFaq lang={lang} onNavigate={handleSelect} />
          </Suspense>
        );
      case 'profile':
        return (
          <Suspense fallback={<B2BPageSkeleton variant="form" />}>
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

  return (
    <B2BToastProvider>
      <div
        className="sp-b2b-root sp-icy-glass b2b-dvh-min relative transition-colors duration-200"
        style={{ fontFamily: 'var(--spc-font, Inter, system-ui, sans-serif)' }}
      >
        <IcyBackdrop />
        <B2BAmbient />
        <B2BCommandPalette nav={nav} onSelect={handleSelect} extraActions={commandActions} />

        <B2BShell
          nav={nav}
          activeId={activeId}
          onSelect={handleSelect}
          user={{ name: displayName, code: userCode, initials }}
          breadcrumb={breadcrumb}
          onLogout={onLogout}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode(!darkMode)}
          onBellClick={() => { setNotifOpen(true); void loadNotifications(); }}
          bellCount={unreadNotifCount}
          mobileTabs={mobileTabs}
          mobileLabels={mobileLabels}
          swipeExcludeIds={SWIPE_EXCLUDE}
          rightSlot={
            <button
              type="button"
              onClick={openPathy}
              data-pressable
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-ds-on-green transition-transform hover:scale-[1.02] active:scale-95"
              style={{ background: 'var(--spc-primary)' }}
              aria-label={t('Ask Pathy', 'Tanya Pathy')}
            >
              <MessageSquare size={13} strokeWidth={B2B_ICON_STROKE} />
              <span className="hidden sm:inline">Pathy</span>
            </button>
          }
        >
          <PlatformBroadcastBanner target="b2b" className="mb-4 max-w-7xl mx-auto" />
          <PageTransition pageKey={activeId}>
            {renderContent()}
          </PageTransition>
        </B2BShell>

        {/* Corporate in-app notification slide-over */}
        <B2BSidePanel
          open={notifOpen}
          onClose={() => setNotifOpen(false)}
          title={t('Notifications', 'Notifikasi')}
          subtitle={
            unreadNotifCount > 0
              ? t(`${unreadNotifCount} unread updates`, `${unreadNotifCount} pembaruan belum dibaca`)
              : t('All caught up', 'Semua notifikasi sudah terbaca')
          }
          footer={
            unreadNotifCount > 0 ? (
              <button
                type="button"
                onClick={handleMarkAllNotifs}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors"
              >
                <CheckCheck size={14} strokeWidth={B2B_ICON_STROKE} /> {t('Mark all as read', 'Tandai semua sudah dibaca')}
              </button>
            ) : undefined
          }
        >
          {notifLoading && notifications.length === 0 ? (
            <B2BListSkeleton rows={4} />
          ) : notifications.length === 0 ? (
            <EmptyState
              pose="celebrate"
              title={t('No notifications yet', 'Belum ada notifikasi')}
              description={t('Master policy issuances and quote updates will appear here.',
                             'Penerbitan polis induk dan pembaruan penawaran akan muncul di sini.')}
            />
          ) : (
            <ul className="space-y-2 b2b-stagger">
              {notifications.map((n) => {
                const isPolicy = String(n.type ?? '').includes('ISSUED');
                return (
                  <li key={n.id}>
                    <button
                      type="button"
                      data-pressable
                      onClick={() => void handleNotificationTap(n)}
                      className={`w-full text-left p-3.5 b2b-concentric-inner b2b-alpha-border transition-all hover:border-emerald-300 ${
                        n.read
                          ? 'bg-white/50 opacity-80'
                          : 'bg-emerald-50/40'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                          isPolicy ? 'bg-emerald-100 text-emerald-700' : 'bg-teal-100 text-teal-700'
                        }`}>
                          {isPolicy ? <FileCheck size={14} strokeWidth={B2B_ICON_STROKE} /> : <Layers size={14} strokeWidth={B2B_ICON_STROKE} />}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="text-xs font-black text-neutral-900 truncate flex-1">{n.title}</p>
                            {!n.read && <B2BPill tone="accent">{t('New', 'Baru')}</B2BPill>}
                          </div>
                          <p className="text-xs text-neutral-600 mt-1 leading-relaxed">{n.body}</p>
                          <p className="text-2xs text-neutral-400 mt-1.5">{fmtNotifTime(n.created_at, lang)}</p>
                        </div>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </B2BSidePanel>

        {/* Keluar dari wizard order/penawaran dengan isian yang belum dikirim */}
        <B2BConfirmModal
          open={pendingLeave !== null}
          title={t('Leave this order?', 'Tinggalkan order ini?')}
          description={t(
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

/* Smooth page transition: crisp vertical glide without blur layer trap, reduced-motion safe. */
const PageTransition: React.FC<{ pageKey: string; children: React.ReactNode }> = ({ pageKey, children }) => {
  const reduce = useReducedMotion();
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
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
