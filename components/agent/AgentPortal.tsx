import React, { useCallback, useMemo, useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import '../../src/styles/portal-modernization.css';
// Harus SETELAH portal-modernization.css: lapisan "Kaca Pagi" menimpa kanvas
// dan permukaan lama di bawah .ag-app.
import '../../src/styles/agent-glass.css';
// v2.107.0: panduan penunjuk mitra baru (kelasnya sendiri, urutan tidak berpengaruh).
import '../../src/styles/agent-coach.css';
import '../../src/styles/nav-patterns.css';
// Lapisan Terrace (v2.15.0): pita kepala, nada kategori, kartu kepala layar.
import '../../src/styles/agent-terrace.css';
import '../../src/styles/agent-dna.css';
// v2.44.0 — Agent App selalu terang: tanpa latar/kartu/tombol gelap (hanya teks boleh gelap).
import '../../src/styles/agent-light.css';
// v2.73.0: latar bersih putih dan abu (permintaan pemilik).
import '../../src/styles/agent-clean.css';
// v2.75.0: kepala bukit kertas dan satu set bayangan, tekan, dan garis. Selalu terakhir.
import '../../src/styles/agent-bukit.css';
// v2.81.0: nav bar bawah "Punggung bukit".
import '../../src/styles/agent-nav.css';
// v2.80.0: ikon kertas berwarna dan geraknya saat disentuh.
import '../../src/styles/agent-icons.css';
import { Language } from '../../types';
import { AgTopBar, AgDock, type AgDockTab, type AgMenuItem, type AgDockLabels } from './ui/shell';
import { AgFocusBarProvider, type AgFocusBarState } from './ui/focusBar';
import AgCoach from './coach/AgCoach';
import {
  PushDrawer,
  SwipeEdgeIndicator,
  neighbourTab,
  useNavHistory,
  useSwipeNavigation,
  type ShortcutItem,
} from '../shared/nav';
import { AgHomeSkeleton, AgIcon, AgTile } from './ui/kit';
import { usePaperIconPlay } from './ui/PaperIcon';
import { tierLayers, useDayPart, warmHeroArt } from './ui/BukitHero';
import { scrollPortalToTop } from '../shared/scrollReset';
import { agentHashForScreen, agentScreenFromHash, isForeignHash } from './agentRoutes';
import {
  supabase,
  getAgentCommissions,
  getAgentClients,
  getAgentStats,
  getNotifications,
  getMyAgreementStatus,
  getMyAccountTrust,
  getMyWallet,
  type SpCommission,
  type SpClient,
  type AgentStats,
} from '../../services/supabaseService';
import AgentAgreementGate from './AgentAgreementGate';
import AgentPinGate from './AgentPinGate';
import PartnerReadyProvider, { type TrustSnapshot } from './ready/PartnerReadyProvider';
import { usePartnerReady, type PartnerContact } from './ready/partnerReady';
import { cachedPinConfigured, getAgentPinStatus, markAgentPinUnlocked } from '../../services/agentPin';
import { AgentOnboardingChecklistCard, AgentLockedFeature } from './AgentVerificationPending';
import AgentActivated from './AgentActivated';
import {
  buildOnboardingChecklist, markActivationSeen, notePendingSeen, shouldShowActivation,
  type KeyValueStore, type OnboardingStep,
} from '../../services/agentOnboardingChecklist';
import type { AccountTrustProfile } from '../../services/users';
import AgentHome from './AgentHome';
import AgentGame, { type GameOpening } from './game/AgentGame';
import { readTurnHash } from './game/link';
import { AGENT_GAMES } from './game/registry';
import AgentCRM from './AgentCRM';
import AgentQuoteBuilder from './AgentQuoteBuilder';
import AgentQuickQuote from './quick/AgentQuickQuote';
import AgentWalletView, { AgentWithdraw } from './AgentWallet';
import { forgetDompet } from './dompet/useDompet';
import AgentLeaderboard from './AgentLeaderboard';
import AgentClaims from './AgentClaims';
import { AgentNotifications, type SpNotification } from './AgentNotifications';
import AgentProfile from './AgentProfile';
import RenewalManager from './RenewalManager';
import AgentNetwork from './AgentNetwork';
import AgentEndorsements from './AgentEndorsements';
import AgentOrderStatus from './AgentOrderStatus';
import PathyChat, { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import { needsOnboarding, onboardingKey } from '../onboardingState';
import AgentIntroCard from './AgentIntroCard';
import AgentWelcomeTour from './AgentWelcomeTour';
import { AgentInstallNudge } from './AgentInstallNudge';
import { PemutarPopup, usePopupIklan } from '../shared/iklan/usePopupIklan';
import { readAskRecord, recordAsk } from '../../services/agentInstall';
import { claimPortalViewportLock } from '../../services/appViewport';
import { useTapHaptics } from '../ui/useHaptic';
import { OverlayPortal, OverlayScope } from '../ui';
import { useTierDefinitions, getTierByCode } from '../../hooks/useTierDefinitions';
import { useDarkMode } from '../shared/theme';

interface Props {
  agent: any;
  onLogout: () => void;
  lang: Language;
}

// Nav bar bawah: lima tujuan, urutan tetap sejak v2.9.0. "Jual" adalah
// matahari di tengah (dulu bernama "Buat"): aksi utama mitra.
const TABS: AgDockTab[] = [
  { id: 'home',       label: 'Beranda', icon: 'home' },
  { id: 'policy',     label: 'Polis',   icon: 'policy' },
  { id: 'quotes',     label: 'Jual',    icon: 'plus', create: true },
  { id: 'commission', label: 'Dompet',  icon: 'wallet' },
  { id: 'profile',    label: 'Profil',  icon: 'profile' },
];

// Urutan layar untuk arah transisi: pindah ke layar yang lebih kanan masuk
// dari kanan, sebaliknya dari kiri.
// Daftar game dan tiap permainannya; aturan layarnya sama.
const GAME_SCREENS = ['game', ...AGENT_GAMES.map(g => `game-${g.id}`)];
const SCREEN_ORDER = ['home', ...GAME_SCREENS, 'clients', 'claims', 'renewals', 'network', 'leaderboard', 'endorsements', 'policy', 'quotes', 'quick', 'commission', 'wallet', 'profile'];

// #4 Geser antar tab: hanya tab dock tingkat atas. "Jual" sengaja dilewati —
// itu formulir, dan geser horizontal di tengah formulir terlalu mudah memicu
// pindah layar tanpa sengaja. Layar lain (Klien, Klaim, …) adalah layar
// turunan: di sana geser ke kanan berarti kembali (#10).
const SWIPE_TABS = ['home', 'policy', 'commission', 'profile'] as const;
const SWIPE_EXCLUDE = new Set(['quotes', 'quick', 'wallet', 'profile', ...GAME_SCREENS]);

/** localStorage yang aman dipanggil: null kalau diblokir (mode privat, WebView). */
function agentStore(): KeyValueStore | null {
  try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; }
}

/**
 * Layar yang terkunci selama operator belum menyetujui mitranya: hanya Dompet,
 * karena isinya memindahkan uang (agent_request_withdrawal). Sejak v2.93.0 layar
 * Jual selalu terbuka; syarat order diminta tepat sebelum order (ready/).
 */
const LOCKED_WHILE_PENDING: Record<string, string> = { commission: 'Dompet', wallet: 'Dompet' };
const lockedScreens = (pending: boolean): Record<string, string> => (pending ? LOCKED_WHILE_PENDING : {});

/** Kartu "Lengkapi akun": tiap baris membuka lembar yang sama dengan saat dipakai. */
const PartnerChecklist: React.FC<Omit<React.ComponentProps<typeof AgentOnboardingChecklistCard>, 'onOpenStep'> & { onOpenProfile?: () => void }> = ({ onOpenProfile, ...card }) => {
  const { complete } = usePartnerReady();
  const open = (step: OnboardingStep) => {
    if (step.opens === 'phone' || step.opens === 'agreement') complete(step.opens);
    else onOpenProfile?.();
  };
  return <AgentOnboardingChecklistCard {...card} onOpenStep={open} />;
};

// Polis tab: order tracking + quote builder toggle
/** Layar dengan kepala bukit kertas (ui/BukitHero). */
const HERO_SCREENS = new Set(['home', 'commission', 'leaderboard', 'profile', ...GAME_SCREENS]);
/** Layar yang isinya datang dari portal, jadi pesan gagal muatnya juga dari portal. */
const PORTAL_DATA_SCREENS = new Set(['home', 'profile', 'quotes', 'quick']);

/**
 * Layar dalam tidak punya tab sendiri di dock. Seperti aplikasi native,
 * indikator dock tetap menunjuk tab induknya supaya mitra selalu tahu sedang
 * berada di bagian mana (v2.17.1). v2.47.0: induknya mengikuti kelompok
 * bagian — Klaim, Perpanjangan dan Endorsemen di Polis; Peringkat di Dompet;
 * Jaringan di Profil. v2.77.0: Komisi dan Tarik dana jadi satu layar Dompet.
 */
const DOCK_PARENT: Record<string, string> = {
  clients: 'home',
  quick: 'home',
  ...Object.fromEntries(GAME_SCREENS.map(id => [id, 'home'])),
  claims: 'policy',
  renewals: 'policy',
  endorsements: 'policy',
  wallet: 'commission',
  leaderboard: 'commission',
  network: 'profile',
};

/**
 * v2.47.0 "Rapi penuh": pengganti rel menu atas. Layar yang satu kelompok
 * dengan tab dock dipilih lewat pilihan bagian di bawah judul.
 */
const AGENT_SEGMENT_GROUPS: Record<'policy' | 'commission', string[]> = {
  policy: ['policy', 'claims', 'renewals', 'endorsements'],
  commission: ['commission', 'leaderboard'],
};

/** Alur fokus: tanpa dock, dengan tombol tutup di kiri atas. */
// v2.77.0: Tarik dana juga alur fokus; Dompet satu layar, formulirnya terpisah.
const AGENT_FOCUS_SCREENS = new Set(['quotes', 'quick', 'wallet', ...GAME_SCREENS]);

/** Layar turunan tanpa kelompok: tombol kembali menggantikan avatar. */
const AGENT_BACK_SCREENS = new Set(['clients', 'network']);

function segmentGroupOf(screen: string): 'policy' | 'commission' | null {
  if (AGENT_SEGMENT_GROUPS.policy.includes(screen)) return 'policy';
  if (AGENT_SEGMENT_GROUPS.commission.includes(screen)) return 'commission';
  return null;
}

const PolicyAndQuotes: React.FC<{
  agentId: string; agent: any; clients: SpClient[]; lang: Language; onNavigate: (tab: string) => void;
  /** Order yang dibuka langsung dari notifikasi (mis. e-polis terbit). */
  focusOrderId?: string | null;
}> = ({ agentId, agent, clients, lang, focusOrderId = null }) => {
  const [showQuoteBuilder, setShowQuoteBuilder] = React.useState(false);
  if (showQuoteBuilder) {
    return (
      <AgentQuoteBuilder
        agentId={agentId}
        clients={clients}
        lang={lang}
        onBack={() => setShowQuoteBuilder(false)}
        agent={agent}
        quoteOnly
      />
    );
  }
  return (
    <div className="px-4 pb-8 pt-4">
      <AgentOrderStatus
        agentId={agentId}
        lang={lang}
        focusOrderId={focusOrderId}
        onCreate={() => setShowQuoteBuilder(true)}
      />
    </div>
  );
};

const AgentPortal: React.FC<Props> = ({ agent: account, onLogout, lang }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  // Nama yang baru diisi saat mengirim penawaran langsung dipakai di semua layar.
  const [savedName, setSavedName] = useState('');
  const agent = useMemo(() => (savedName ? { ...account, name: savedName } : account), [account, savedName]);

  // v2.30.2 — layar dibaca dari alamat (/agapps#klien, dst.), jadi muat ulang
  // tetap di layar yang sama. Lihat agentRoutes.ts.
  const [activeTab, setActiveTab] = useState(
    () => agentScreenFromHash(typeof window === 'undefined' ? '' : window.location.hash) ?? 'home',
  );
  // Giliran game dari rekan lewat tautan (`#main-…`). Alamatnya langsung
  // diganti alamat layar game; isinya menunggu di sini sampai layarnya mengambil.
  const [gameOpening, setGameOpening] = useState<GameOpening | null>(
    () => readTurnHash(typeof window === 'undefined' ? '' : window.location.hash),
  );
  // v2.81.0: pengenalan tidak terbuka sendiri. Selama belum pernah dibuka atau
  // ditutup, kartunya ada di Beranda; setelah itu tetap bisa dibuka dari Profil.
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [introPending, setIntroPending] = useState(() => {
    const pending = needsOnboarding('AGENT');
    // Kunjungan pertama setelah mendaftar tidak langsung disambut lembar pasang
    // aplikasi; ajakannya mulai besok, dan kartu pasang tetap ada di Beranda.
    if (pending && !readAskRecord()) recordAsk();
    return pending;
  });
  const closeIntro = () => {
    try { localStorage.setItem(onboardingKey('AGENT'), '1'); } catch { /* mode privat */ }
    setIntroPending(false);
  };
  // Perjanjian versi aktif: null = belum diketahui, false = belum disetujui.
  const [agreementOk, setAgreementOk] = useState<boolean | null>(null);
  // Akun belum diverifikasi operator → mode terbatas (lihat AgentVerificationPending).
  // Fail-OPEN dengan sengaja: server tetap penjaga setiap aksi berisiko, jadi
  // menebak "belum terverifikasi" saat jaringan gagal hanya akan mengunci mitra
  // sah dari fitur yang sebenarnya boleh mereka pakai.
  const [pendingVerification, setPendingVerification] = useState(false);
  // v2.60.0 — Mitra dengan data KYC lengkap boleh order sebelum disetujui.
  // Fail-open seperti pendingVerification: server tetap penjaganya.
  const [canOrder, setCanOrder] = useState(true);
  // v2.38.0 — profil untuk daftar langkah mitra baru dan layar "akun aktif".
  const [trustProfile, setTrustProfile] = useState<AccountTrustProfile | null>(null);
  const [trustRead, setTrustRead] = useState(false);
  const [showActivated, setShowActivated] = useState(false);
  const [tabKey, setTabKey] = useState(0);
  const [screenDir, setScreenDir] = useState<'forward' | 'back'>('forward');
  // v2.46.0 — mode gelap kembali (pemilik: "mode gelap tidak masalah, asal tampak
  // premium"). Tampilan dua mode: src/styles/agent-light.css.
  const [darkMode, setDarkMode] = useDarkMode();
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationPopup, setNotificationPopup] = useState<SpNotification | null>(null);
  const seenNotificationIds = useRef<Set<string>>(new Set());
  // #7 Laci akun push-over (dibuka dari avatar).
  const [accountOpen, setAccountOpen] = useState(false);
  // #10 Tumpukan "kembali" untuk geser-kembali di mana saja.
  const { popBack } = useNavHistory(activeTab);
  const mainRef = useRef<HTMLElement>(null);
  const swipeBackRef = useRef<HTMLDivElement>(null);
  const swipeNextRef = useRef<HTMLDivElement>(null);

  const [agentTier, setAgentTier] = useState<string | null>(() => (agent as any)?.tier ?? null);
  const { tiers } = useTierDefinitions();
  const myTierDef = getTierByCode(tiers, agentTier);
  const dayPart = useDayPart();
  const myTierLayers = tierLayers(myTierDef);
  useEffect(() => { warmHeroArt(myTierLayers, dayPart); }, [myTierLayers, dayPart]);
  // Angka Dompet terakhir hanya hidup selama portal terbuka (keluar akun = hilang).
  useEffect(() => forgetDompet, []);
  const [stats, setStats] = useState<AgentStats>({
    totalCommissionMonth: 0,
    totalCommissionAllTime: 0,
    clientsCount: 0,
    policiesCount: 0,
    pendingCommission: 0,
  });
  const [commissions, setCommissions] = useState<SpCommission[]>([]);
  // Saldo dompet komisi untuk kartu ringkasan di beranda. null = belum terbaca;
  // kartunya menampilkan "—" dan mengatakannya, tidak pernah menebak angka nol.
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [clients, setClients] = useState<SpClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataLoadError, setDataLoadError] = useState(false);

  // Check whether this agent has signed the current agreement version.
  //
  // 2026-11-23 — gerbang ini dulu menyamakan "pengecekan gagal" dengan "belum
  // menandatangani" (fail-closed sejak v1.42.0), sehingga mitra yang sudah
  // setuju tetap ditanya setiap kali gateway/ jaringan bermasalah. Sekarang
  // tiga keadaan dibedakan:
  //   • required=false            → perjanjian tidak berlaku (admin/operator
  //                                 membuka app mitra dalam mode pantau)
  //   • required=true + rekaman   → sudah setuju, jangan tanya lagi
  //   • required=true, tanpa rekaman → memang belum setuju untuk versi aktif
  //   • error                     → tidak tahu; jangan tahan aplikasi dengan
  //                                 tuduhan "belum tanda tangan"
  useEffect(() => {
    let cancelled = false;
    getMyAgreementStatus()
      .then(status => {
        if (cancelled) return;
        if (!status.required) {
          setAgreementOk(true);
          setShowOnboarding(false);
          return;
        }
        if (status.error) {
          console.warn('getMyAgreementStatus: pengecekan gagal, gerbang dilewati', status.error);
          setAgreementOk(true);
          return;
        }
        setAgreementOk(!!status.agreement);
        // Agen existing yang sudah menandatangani perjanjian >24 jam lalu tidak
        // perlu melihat layar onboarding lagi meski buka di perangkat/browser baru.
        const acceptedMs = status.agreement?.accepted_at ? Date.parse(status.agreement.accepted_at) : NaN;
        if (Number.isFinite(acceptedMs) && Date.now() - acceptedMs > 24 * 60 * 60 * 1000) {
          try { localStorage.setItem(onboardingKey('AGENT'), '1'); } catch { /* ignore */ }
          setShowOnboarding(false);
        }
      })
      .catch(() => { if (!cancelled) setAgreementOk(true); });
    return () => { cancelled = true; };
  }, []);

  // Tier kepercayaan datang dari server (`get_my_profile` → `trust_tier`), jadi
  // aturan tier — termasuk masa tenggang akun lama — hidup di satu tempat saja.
  // Selama menunggu verifikasi, dibaca ulang saat pindah layar supaya daftar
  // langkah ikut berubah setelah mitra mengunggah KTP di Profil.
  const trustTurn = useRef(0);
  const reloadTrust = useCallback(async (): Promise<TrustSnapshot | null> => {
    const turn = ++trustTurn.current;
    const trust = await getMyAccountTrust().catch(() => null); // fail-open, lihat catatan pada state di atas
    if (turn === trustTurn.current) setTrustRead(true);
    if (!trust) return null;
    const now = { pending: trust.tier < 2, canOrder: trust.canOrder, profile: trust.profile ?? null };
    if (turn !== trustTurn.current) return now;
    setPendingVerification(now.pending);
    setCanOrder(now.canOrder);
    setTrustProfile(now.profile);
    const store = agentStore();
    if (now.pending) notePendingSeen(store, agent?.id);
    else if (shouldShowActivation(store, agent?.id, trust.tier)) setShowActivated(true);
    return now;
  }, [agent?.id]);
  useEffect(() => {
    void reloadTrust();
    return () => { trustTurn.current += 1; };
    // Selama menunggu, dibaca ulang setiap pindah layar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reloadTrust, pendingVerification ? activeTab : null]);

  const saveContact = useCallback((c: Partial<PartnerContact>) => {
    if (c.name) setSavedName(c.name);
    if (c.phone) setTrustProfile(p => ({ ...p, phone: c.phone }));
  }, []);

  // v2.93.0: PIN dibuat saat Dompet pertama dibuka, atau dari Profil. Akun yang
  // sudah punya PIN tetap diminta PIN-nya oleh App.tsx, seperti sebelumnya.
  const [pinSetup, setPinSetup] = useState<'dompet' | 'profil' | null>(null);
  const inDompet = trustRead && (activeTab === 'commission' || activeTab === 'wallet') && !lockedScreens(pendingVerification)[activeTab];
  useEffect(() => {
    if (!inDompet || !agent?.id || agent.role !== 'AGENT') return;
    let cancelled = false;
    const known = cachedPinConfigured(agent.id);
    if (known === false) setPinSetup('dompet');
    else if (known === null) {
      getAgentPinStatus(agent.id)
        .then(s => { if (!cancelled && !s.configured) setPinSetup('dompet'); })
        .catch(() => { /* tidak tahu: jangan menyuruh membuat PIN yang mungkin sudah ada */ });
    }
    return () => { cancelled = true; };
  }, [inDompet, agent?.id, agent?.role]);

  const closeActivated = () => {
    markActivationSeen(agentStore(), agent?.id);
    setShowActivated(false);
  };

  const loadData = async () => {
    if (!agent?.id) return;
    setLoading(true);
    setDataLoadError(false);
    try {
      // Keep each dashboard panel independent: a notification outage should not
      // hide otherwise healthy commission, client, or policy data.
      const results = await Promise.allSettled([
        getAgentStats(agent.id, true),
        getAgentCommissions(agent.id, true),
        getAgentClients(agent.id, true),
        getNotifications(agent.id, true),
        getMyWallet(true),
      ]);
      const [statsResult, commissionsResult, clientsResult, notificationsResult, walletResult] = results;
      const hasError = results.some(result => result.status === 'rejected');

      if (statsResult.status === 'fulfilled') setStats(statsResult.value);
      else console.error('Error loading agent stats:', statsResult.reason);

      if (commissionsResult.status === 'fulfilled') setCommissions(commissionsResult.value);
      else console.error('Error loading agent commissions:', commissionsResult.reason);

      if (clientsResult.status === 'fulfilled') setClients(clientsResult.value);
      else console.error('Error loading agent clients:', clientsResult.reason);

      if (notificationsResult.status === 'fulfilled') {
        setUnreadCount(notificationsResult.value.filter(n => !n.read).length);
      } else {
        console.error('Error loading agent notifications:', notificationsResult.reason);
      }

      if (walletResult.status === 'fulfilled') setWalletBalance(walletResult.value?.balance ?? 0);
      else console.error('Error loading agent wallet:', walletResult.reason);

      // Tier is optional metadata; a failure here should not break the dashboard.
      try {
        const { data: tierData, error: tierError } = await supabase
          .from('sp_users')
          .select('tier')
          .eq('id', agent.id)
          .single();
        if (tierError) {
          console.error('Error loading optional agent tier metadata:', tierError);
        } else if (tierData?.tier) {
          setAgentTier(tierData.tier);
        }
      } catch (tierError) {
        console.error('Error loading optional agent tier metadata:', tierError);
      }
      setDataLoadError(hasError);
    } catch (err) {
      console.error('Error loading agent data:', err);
      setDataLoadError(true);
    } finally {
      setLoading(false);
    }
  };

  // Apps Mitra harus terasa seperti aplikasi: tanpa pinch/double-tap zoom,
  // juga saat portal dibuka lewat navigasi SPA dari dokumen situs (index.html).
  useEffect(() => claimPortalViewportLock(), []);

  // Getar ringan di setiap menu, tab dan pilihan yang ditekan (v2.41.0).
  // Bisa dimatikan di Profil › Getar saat menekan; diam di iPhone.
  useTapHaptics();

  useEffect(() => { loadData(); }, [agent?.id]);

  // ── Tier freshness (fixes "admin changed my tier but the app still shows
  // the old one") ──────────────────────────────────────────────────────────
  // loadData() only runs on mount, and mobile PWA agents keep the JS session
  // alive for days — a tier assigned meanwhile was invisible until a full
  // reload. This lightweight refresher re-reads sp_users.tier when the app
  // regains focus and every 5 minutes while visible. It intentionally does
  // NOT touch the heavy dashboard loaders.
  useEffect(() => {
    if (!agent?.id) return;
    let cancelled = false;
    const refreshTier = async () => {
      try {
        const { data, error } = await supabase
          .from('sp_users')
          .select('tier')
          .eq('id', agent.id)
          .single();
        if (!cancelled && !error && data) {
          const next = (data as any).tier ?? null;
          setAgentTier(prev => (prev === next ? prev : next));
        }
      } catch { /* tier is optional — never surface this */ }
    };
    const onVisible = () => { if (document.visibilityState === 'visible') refreshTier(); };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', onVisible);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') refreshTier();
    }, 5 * 60 * 1000);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', onVisible);
      window.clearInterval(intervalId);
    };
  }, [agent?.id]);

  // Account-scoped notification polling. Existing unread items update the badge
  // on login; only newly-arrived items trigger a popup while this account is active.
  useEffect(() => {
    if (!agent?.id) return;
    let cancelled = false;
    let initialized = false;

    const refreshNotifications = async () => {
      try {
        const items = await getNotifications(agent.id, true);
        if (cancelled) return;
        const currentIds = new Set(items.map(item => item.id));
        if (!initialized) {
          seenNotificationIds.current = currentIds;
          const firstUnread = items.find(item => !item.read);
          if (firstUnread) setNotificationPopup(firstUnread);
          initialized = true;
        } else {
          const fresh = items.find(item => !seenNotificationIds.current.has(item.id));
          if (fresh) setNotificationPopup(fresh);
          seenNotificationIds.current = currentIds;
        }
        setUnreadCount(items.filter(item => !item.read).length);
      } catch (error) {
        // Notifications are non-critical; never interrupt the agent workflow.
        console.error('Unable to refresh agent notifications:', error);
      }
    };

    seenNotificationIds.current = new Set();
    void refreshNotifications();
    // Background tabs don't poll; returning to the tab catches up at once.
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refreshNotifications();
    }, 30000);
    const onVisible = () => { if (document.visibilityState === 'visible') void refreshNotifications(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      seenNotificationIds.current = new Set();
    };
  }, [agent?.id]);

  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  // Judul dan tombol mundur milik alur yang sedang terbuka (jual polis, penawaran).
  const [focusBar, setFocusBar] = useState<AgFocusBarState | null>(null);
  const [quoteDeepLink, setQuoteDeepLink] = useState<{
    intent?: 'calculator' | 'quote' | 'buy' | null;
    product?: 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR' | null;
    clientId?: string | null;
  }>({});

  const handleTabChange = (rawTarget: string) => {
    let tab = rawTarget;
    if (!rawTarget.startsWith('policy:order:')) setFocusOrderId(null);
    if (rawTarget === 'quotes:calc' || rawTarget === 'quotes:calculator') {
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'calculator', product: null, clientId: null });
    } else if (rawTarget === 'quotes:quote') {
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'quote', product: null, clientId: null });
    } else if (rawTarget === 'quotes:buy') {
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'buy', product: null, clientId: null });
    } else if (rawTarget.startsWith('quotes:buy:')) {
      const prod = rawTarget.slice('quotes:buy:'.length) as 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR';
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'buy', product: prod, clientId: null });
    } else if (rawTarget.startsWith('quotes:client:')) {
      const cid = rawTarget.slice('quotes:client:'.length);
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'quote', clientId: cid || null, product: null });
    } else if (rawTarget.startsWith('policy:order:')) {
      // Notifikasi order (mis. e-polis terbit) membuka order itu langsung.
      tab = 'policy';
      setFocusOrderId(rawTarget.slice('policy:order:'.length) || null);
      setQuoteDeepLink({});
    } else if (rawTarget.startsWith('quotes:')) {
      const prod = rawTarget.slice('quotes:'.length) as 'CAR' | 'MOTORCYCLE' | 'TRAVEL' | 'PA' | 'MPAR';
      tab = 'quotes';
      setQuoteDeepLink({ intent: 'quote', product: prod, clientId: null });
    } else {
      // 'quotes' tanpa tujuan lain adalah pintu Jual (lihat case 'quotes').
      setQuoteDeepLink({});
    }
    // FIX audit 13 Des 2026: notifikasi renewal menautkan 'policies' (tidak ada
    // case-nya → layar kosong). Petakan alias, dan tujuan tak dikenal → Beranda.
    if (tab === 'policies') tab = 'policy';
    if (!SCREEN_ORDER.includes(tab)) tab = 'home';
    // Di layar game kabar baru tampil di panelnya; yang lama cukup di lonceng.
    if (GAME_SCREENS.includes(tab)) setNotificationPopup(null);
    setScreenDir(SCREEN_ORDER.indexOf(tab) < SCREEN_ORDER.indexOf(activeTab) ? 'back' : 'forward');
    setTabKey(k => k + 1);
    setActiveTab(tab);
    scrollPortalToTop();
  };

  // v2.30.2 — Setiap layar punya alamat (DESIGN_SYSTEM §15). Pindah layar
  // menulis entri riwayat, jadi tombol kembali browser dan tombol kembali
  // Android berpindah ke layar sebelumnya, bukan menutup aplikasi. Pembukaan
  // pertama hanya merapikan alamat. Hash milik login Supabase tidak disentuh.
  const screenUrlMounted = useRef(false);
  const screenFromPop = useRef(false);
  const activeTabRef = useRef(activeTab);
  useEffect(() => {
    activeTabRef.current = activeTab;
    const firstRun = !screenUrlMounted.current;
    screenUrlMounted.current = true;
    if (screenFromPop.current) { screenFromPop.current = false; return; }
    const { hash, pathname, search } = window.location;
    if (isForeignHash(hash)) return;
    const target = agentHashForScreen(activeTab);
    if (hash === target || (target === '' && hash === '#')) return;
    const url = pathname + search + target;
    if (firstRun) window.history.replaceState(window.history.state, '', url);
    else window.history.pushState({ spAgentScreen: activeTab }, '', url);
  }, [activeTab]);
  useEffect(() => {
    const onPopState = () => {
      const screen = agentScreenFromHash(window.location.hash);
      const current = activeTabRef.current;
      const turn = readTurnHash(window.location.hash);
      if (turn && screen) {
        setGameOpening(turn);
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search + agentHashForScreen(screen));
      }
      if (!screen || screen === current) return;
      screenFromPop.current = true;
      setScreenDir(SCREEN_ORDER.indexOf(screen) < SCREEN_ORDER.indexOf(current) ? 'back' : 'forward');
      setQuoteDeepLink({});
      setTabKey(k => k + 1);
      setActiveTab(screen);
      scrollPortalToTop();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Daftar tujuan untuk lembar "Semua fitur" di dock (v2.47.0: rel menu atas
  // yang dulu memakai daftar ini sudah dihapus). Item pertama sengaja bernama
  // "Ringkasan", bukan "Beranda" — nama itu milik dock.
  const menu: AgMenuItem[] = [
    { id: 'home',         label: t('Overview', 'Ringkasan'),     icon: 'spark',        managedId: 'home' },
    { id: 'quick',        label: t('Quick quote', 'Hitung cepat'), icon: 'calculator' },
    { id: 'clients',      label: t('Clients', 'Klien'),          icon: 'clients',      managedId: 'clients' },
    { id: 'claims',       label: t('Claims', 'Klaim'),           icon: 'claims',       managedId: 'claims' },
    { id: 'renewals',     label: t('Renewals', 'Perpanjangan'),  icon: 'renewals',     managedId: 'renewals' },
    { id: 'network',      label: t('Network', 'Jaringan'),       icon: 'network',      managedId: 'network' },
    { id: 'leaderboard',  label: t('Ranking', 'Peringkat'),      icon: 'rank',         managedId: 'leaderboard' },
    { id: 'endorsements', label: t('Endorsements', 'Endorsemen'), icon: 'endorsements', managedId: 'endorsements' },
    { id: 'wallet',       label: t('Withdraw', 'Tarik Dana'),    icon: 'withdraw',     managedId: 'withdraw' },
    { id: 'game',         label: t('Games', 'Game'), icon: 'game' },
    { id: 'pathy',        label: 'Pathy',                        icon: 'pathy',        managedId: 'pathy', onPress: () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT)) },
  ];

  const screenTitle: Record<string, string> = {
    policy: t('Policies & quotes', 'Polis & Penawaran'),
    clients: t('Clients', 'Klien'),
    quotes: t('Sell', 'Jual'),
    quick: t('Quick quote', 'Hitung cepat'),
    claims: t('Claims', 'Klaim'),
    commission: t('Wallet', 'Dompet'),
    wallet: t('Withdraw', 'Tarik dana'),
    leaderboard: t('Ranking', 'Peringkat'),
    renewals: t('Renewals', 'Perpanjangan'),
    network: t('Network', 'Jaringan'),
    endorsements: t('Endorsements', 'Endorsemen'),
    profile: t('Profile', 'Profil'),
    game: t('Game', 'Game'),
  };
  const greeting = {
    pagi: t('Good morning', 'Selamat pagi'),
    siang: t('Good afternoon', 'Selamat siang'),
    sore: t('Good evening', 'Selamat sore'),
    malam: t('Good night', 'Selamat malam'),
  }[dayPart];
  const firstName = (agent?.name ?? 'Mitra').split(' ')[0];
  const openNotifications = () => { setNotificationPopup(null); setShowNotifications(true); };
  const openPathy = () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT));

  // #3 + #6 Isi lembar menu yang tumbuh dari dock: semua tujuan, dicari dari
  // kolom di dasarnya. Nama untuk tujuan dock dibuat berbeda dari label dock
  // ("Polis & Penawaran", bukan "Polis") — dan tidak ada "Beranda" — supaya
  // teks dock tetap unik di layar.
  const dockMenu: AgMenuItem[] = [
    menu[0],
    { id: 'policy',     label: t('Policies & quotes', 'Polis & Penawaran'), icon: 'policy',     managedId: 'policy' },
    { id: 'quotes',     label: t('Sell a policy', 'Jual polis'),            icon: 'quote',      managedId: 'quotes' },
    { id: 'commission', label: t('Commission & wallet', 'Komisi & dompet'), icon: 'commission', managedId: 'commission' },
    ...menu.slice(1, -1),
    { id: 'profile',    label: t('Profile & account', 'Profil & Akun'),     icon: 'profile',    managedId: 'profile' },
    menu[menu.length - 1],
  ];

  // #8 Tahan ikon dock untuk pintasan.
  const sc = (id: string, label: string, icon: React.ComponentProps<typeof AgIcon>['name'], run: () => void): ShortcutItem => ({
    id, label, icon: <AgIcon name={icon} size={17} strokeWidth={1.9} />, onSelect: run,
  });
  const dockShortcuts: Partial<Record<string, ShortcutItem[]>> = {
    home: [
      sc('sc-pathy', t('Ask Pathy', 'Tanya Pathy'), 'pathy', openPathy),
      sc('sc-notif', t('Notifications', 'Notifikasi'), 'bell', openNotifications),
      sc('sc-clients', t('Clients', 'Klien'), 'clients', () => handleTabChange('clients')),
    ],
    policy: [
      sc('sc-claims', t('Claims', 'Klaim'), 'claims', () => handleTabChange('claims')),
      sc('sc-renewals', t('Renewals', 'Perpanjangan'), 'renewals', () => handleTabChange('renewals')),
      sc('sc-endorse', t('Endorsements', 'Endorsemen'), 'endorsements', () => handleTabChange('endorsements')),
    ],
    quotes: [
      sc('sc-car', t('Sell car cover', 'Jual polis mobil'), 'car', () => handleTabChange('quotes:buy:CAR')),
      sc('sc-motor', t('Sell motorcycle cover', 'Jual polis motor'), 'motor', () => handleTabChange('quotes:buy:MOTORCYCLE')),
      sc('sc-quick', t('Quick quote', 'Hitung cepat'), 'calculator', () => handleTabChange('quick')),
      sc('sc-quote', t('PDF quote', 'Penawaran PDF'), 'quote', () => handleTabChange('quotes:quote')),
    ],
    commission: [
      sc('sc-commission', t('Wallet', 'Dompet'), 'wallet', () => handleTabChange('commission')),
      sc('sc-withdraw', t('Withdraw', 'Tarik dana'), 'withdraw', () => handleTabChange('wallet')),
      sc('sc-rank', t('Ranking', 'Peringkat'), 'rank', () => handleTabChange('leaderboard')),
    ],
    profile: [
      sc('sc-account', t('Account menu', 'Menu akun'), 'settings', () => setAccountOpen(true)),
      sc('sc-network', t('Network', 'Jaringan'), 'network', () => handleTabChange('network')),
      sc('sc-clients-2', t('Clients', 'Klien'), 'clients', () => handleTabChange('clients')),
    ],
  };
  const dockLabels: AgDockLabels = {
    shortcutsTitle: (label) => t(`${label} shortcuts`, `Pintasan ${label}`),
    allFeatures: t('All features', 'Semua fitur'),
    close: t('Close', 'Tutup'),
    search: t('Search features', 'Cari fitur'),
    searchPlaceholder: t('Search features…', 'Cari fitur…'),
    empty: t('No feature matches that search.', 'Tidak ada fitur yang cocok.'),
    hint: t('Tip: hold a menu icon for shortcuts.', 'Tips: tahan ikon menu di bawah untuk pintasan.'),
  };

  // #4 Geser antar tab dock tingkat atas · #10 geser ke kanan di layar turunan
  // = kembali. Di tab paling kiri, geser ke kanan membuka laci akun (#7).
  const onSwipeTab = (SWIPE_TABS as readonly string[]).includes(activeTab);
  const nextTab = onSwipeTab ? neighbourTab(SWIPE_TABS, activeTab, 'left') : null;
  const prevTab = onSwipeTab ? neighbourTab(SWIPE_TABS, activeTab, 'right') : null;
  usePaperIconPlay();
  // Mitra lama yang sudah aktif, tetapi belum menyetujui versi perjanjian sekarang.
  const mustSignAgain = agreementOk === false && trustProfile?.tc_accepted === true && !pendingVerification;
  useSwipeNavigation(mainRef, {
    // Screens with inline forms (new quote, bank account / withdrawal amount,
    // profile edit) never swipe away — matches B2B's SWIPE_EXCLUDE.
    enabled: !SWIPE_EXCLUDE.has(activeTab) && !showNotifications && !accountOpen && !showOnboarding && !mustSignAgain,
    onSwipeLeft: nextTab ? () => handleTabChange(nextTab) : null,
    onSwipeRight: onSwipeTab
      ? (prevTab ? () => handleTabChange(prevTab) : () => setAccountOpen(true))
      : () => handleTabChange(popBack() ?? 'home'),
    indicators: { left: swipeBackRef, right: swipeNextRef },
  });

  const renderTab = () => {
    const lockedLabel = lockedScreens(pendingVerification)[activeTab];
    if (lockedLabel) {
      return (
        <AgentLockedFeature
          lang={lang}
          feature={lockedLabel}
          onOpenProfile={() => handleTabChange('profile')}
        />
      );
    }
    switch (activeTab) {
      case 'home':
        return (
          <AgentHome
            agent={agent}
            agentId={agent?.id ?? ''}
            stats={stats}
            recentCommissions={commissions.slice(0, 5)}
            onNavigate={handleTabChange}
            lang={lang}
            agentTier={agentTier}
            walletBalance={walletBalance}
            notices={notices}
            loadFailed={dataLoadError}
            orderLocked={pendingVerification && !canOrder}
          />
        );
      case 'policy':
        return (
          <PolicyAndQuotes
            agentId={agent?.id ?? ''}
            agent={agent}
            clients={clients}
            lang={lang}
            onNavigate={handleTabChange}
            focusOrderId={focusOrderId}
          />
        );
      case 'clients':
        return (
          <AgentCRM
            agentId={agent?.id ?? ''}
            lang={lang}
            onQuoteForClient={(client) => handleTabChange(`quotes:client:${client.id}`)}
          />
        );
      case 'quotes':
        return (
          <AgentQuoteBuilder
            agentId={agent?.id ?? ''}
            clients={clients}
            lang={lang}
            onBack={() => handleTabChange('home')}
            agent={agent}
            quoteOnly
            // Pintu Jual: tanpa tujuan khusus, layarnya langsung kamera STNK.
            initialIntent={quoteDeepLink.intent ?? 'buy'}
            initialProduct={quoteDeepLink.product ?? (quoteDeepLink.intent ? null : 'CAR')}
            initialClientId={quoteDeepLink.clientId ?? null}
            onPlay={() => handleTabChange('game')}
            onNavigate={handleTabChange}
          />
        );
      case 'quick':
        return (
          <AgentQuickQuote
            agentId={agent?.id ?? ''}
            agent={agent}
            clients={clients}
            lang={lang}
            onBack={() => handleTabChange('home')}
            onOrderCreated={() => handleTabChange('policy')}
          />
        );
      case 'game':
      case 'game-catur':
      case 'game-kuis':
      case 'game-beda':
      case 'game-kata':
      case 'game-tumpuk':
      case 'game-tegel':
      case 'game-ular':
      case 'game-congklak':
        return (
          <AgentGame
            agentId={agent?.id ?? ''}
            game={AGENT_GAMES.find(g => `game-${g.id}` === activeTab)?.id ?? null}
            onOpenGame={(g, opening) => { setGameOpening(opening ?? null); handleTabChange(`game-${g}`); }}
            onExit={() => handleTabChange('game')}
            news={notificationPopup}
            onOpenNews={openNotifications}
            onDismissNews={() => setNotificationPopup(null)}
            opening={gameOpening}
            onOpened={() => setGameOpening(null)}
          />
        );
      case 'claims':
        return <AgentClaims agentId={agent?.id ?? ''} lang={lang} />;
      case 'commission':
        return <AgentWalletView agentId={agent?.id ?? ''} lang={lang} onNavigate={handleTabChange} notices={notices} />;
      case 'wallet':
        return <AgentWithdraw agentId={agent?.id ?? ''} onNavigate={handleTabChange} onBack={goBack} />;
      case 'leaderboard':
        return (
          <AgentLeaderboard
            agentId={agent?.id ?? ''}
            agentName={agent?.name ?? ''}
            lang={lang}
            agentTier={agentTier}
            notices={notices}
          />
        );
      case 'renewals':
        return (
          <RenewalManager
            agentId={agent?.id ?? ''}
            lang={lang}
            agent={agent}
          />
        );
      case 'network':
        return (
          <AgentNetwork
            agentId={agent?.id ?? ''}
            lang={lang}
            agent={agent}
          />
        );
      case 'endorsements':
        return <AgentEndorsements agentId={agent?.id ?? ''} lang={lang} />;
      case 'profile':
        return (
          <AgentProfile
            agent={agent}
            agentId={agent?.id ?? ''}
            lang={lang}
            onLogout={onLogout}
            onNavigate={handleTabChange}
            agentTier={agentTier}
            notices={notices}
            darkMode={darkMode}
            onDarkMode={setDarkMode}
            onOpenIntro={() => setShowOnboarding(true)}
            onCreatePin={() => setPinSetup('profil')}
          />
        );
      default:
        return null;
    }
  };

  const reduceMotion = useReducedMotion();
  // Pop-up bergaya iklan (services/popupIklan.ts): hanya di Beranda yang sudah jadi.
  const popup = usePopupIklan('app');

  // v2.47.0 "Rapi penuh" — apa yang tampil di kiri atas dan di bawah judul.
  const screenLocked = !!lockedScreens(pendingVerification)[activeTab];
  const focusMode = AGENT_FOCUS_SCREENS.has(activeTab) && !screenLocked;
  // Game bisa dibuka dari Order terkirim; menutupnya tidak kembali ke formulir order kosong.
  const goBack = () => handleTabChange(activeTab === 'game' ? 'home' : popBack() ?? DOCK_PARENT[activeTab] ?? 'home');
  // Alur fokus menitipkan judul dan tombol mundurnya ke bar atas (ui/focusBar).
  const flowBar = focusMode ? focusBar : null;
  const topLeading = AGENT_FOCUS_SCREENS.has(activeTab)
    ? flowBar?.onBack
      ? { kind: 'back' as const, label: activeTab.startsWith('game-') ? t('Back', 'Kembali') : t('Previous step', 'Langkah sebelumnya'), onPress: flowBar.onBack }
      : { kind: 'close' as const, label: t('Close', 'Tutup'), onPress: goBack }
    : AGENT_BACK_SCREENS.has(activeTab)
      ? { kind: 'back' as const, label: t('Back', 'Kembali'), onPress: goBack }
      : undefined;
  const segmentLabel: Record<string, string> = {
    policy: t('Policies', 'Polis'),
    claims: t('Claims', 'Klaim'),
    renewals: t('Renewals', 'Perpanjangan'),
    endorsements: t('Endorsements', 'Endorsemen'),
    commission: t('Wallet', 'Dompet'),
    leaderboard: t('Ranking', 'Peringkat'),
  };
  const segGroup = segmentGroupOf(activeTab);
  const topSegments = segGroup ? {
    label: segGroup === 'policy' ? t('Policy sections', 'Bagian Polis') : t('Wallet sections', 'Bagian Dompet'),
    items: AGENT_SEGMENT_GROUPS[segGroup].map(id => ({ id, label: segmentLabel[id] })),
    activeId: activeTab,
    onSelect: handleTabChange,
  } : undefined;
  // Kabar untuk mitra: pengumuman, gagal muat, dan langkah mitra baru.
  const notices = (
    <div className="ag-notices">
    <PlatformBroadcastBanner target="agent" wrapperClassName="px-4 pt-2" />
    {/* Layar lain membaca datanya sendiri dan punya pesan galat sendiri. */}
    {dataLoadError && PORTAL_DATA_SCREENS.has(activeTab) && (
      <div role="alert" aria-live="polite" className="ag-glass ag-glass--strong mx-4 mb-4 mt-3 p-4">
        <p className="text-sm font-semibold" style={{ color: 'var(--ag-ink)' }}>{t('Some data could not be loaded', 'Sebagian data belum bisa dimuat')}</p>
        <p className="ag-caption mt-1">{t('What you see still works. Check your connection, then try again.', 'Yang tampil tetap bisa dipakai. Periksa koneksi, lalu coba lagi.')}</p>
        <button type="button" onClick={() => void loadData()} disabled={loading} className="ag-btn ag-btn--primary ag-btn--sm ag-press mt-3">
          {t('Try again', 'Coba lagi')}
        </button>
      </div>
    )}
    {/* Hanya di Beranda, Profil, dan layar yang masih terkunci: di layar jualan
        datanya diminta sendiri saat dipakai. */}
    {pendingVerification && (activeTab === 'home' || activeTab === 'profile' || screenLocked) && (
      <div className="pt-3">
        <PartnerChecklist
          lang={lang}
          checklist={buildOnboardingChecklist(trustProfile, { agreementOk })}
          onOpenProfile={() => handleTabChange('profile')}
          canOrder={canOrder}
        />
      </div>
    )}
    {introPending && activeTab === 'home' && <AgentIntroCard lang={lang} onOpen={() => setShowOnboarding(true)} onDismiss={closeIntro} />}
    </div>
  );

  // Tinggi bar: baris judul ±3.6rem, ditambah ±2.75rem bila ada pilihan bagian.
  // Latar kepala bukit memanjang sendiri ke belakang bar (.agb-hero::before).
  const mainTop = topSegments ? '6.85rem' : '4rem';

  // Layar penuh hanya untuk mitra lama yang harus menyetujui versi perjanjian baru.
  // Mitra baru menyetujuinya sebelum order pertama (ready/OrderAgreementSheet).
  if (mustSignAgain) {
    return <AgentAgreementGate agent={agent} lang={lang} onAccepted={() => setAgreementOk(true)} onLogout={onLogout} />;
  }

  const slideOffset = screenDir === 'back' ? -24 : 24;

  return (
    <PartnerReadyProvider
      agent={agent} lang={lang} agreementOk={agreementOk}
      trust={{ pending: pendingVerification, canOrder, profile: trustProfile }}
      onRefresh={reloadTrust} onAgreed={() => setAgreementOk(true)} onContactSaved={saveContact}
    >
    <OverlayScope className="sp-modern-app sp-agent-premium ag-app font-sans text-ds-ink dark:text-ds-dk-ink">
    <div
      data-screen={activeTab}
      className="sp-modern-app sp-agent-premium ag-app min-h-screen text-ds-ink dark:text-ds-dk-ink transition-colors duration-300 font-sans"
    >
      {/* Pita kepala per layar: langit hijau di belakang kepala bukit, putih di layar lain */}
      <div aria-hidden className="ag-stage-backdrop" data-screen={activeTab} data-part={dayPart} />
      {/* Cahaya ambient lembut di belakang kartu kaca */}
      <div aria-hidden className="ag-aurora"><i /><i /><i /></div>
      {showOnboarding && (
        <AgentWelcomeTour
          lang={lang === Language.EN ? 'EN' : 'ID'}
          agentName={agent?.name}
          pendingVerification={pendingVerification}
          canOrder={canOrder}
          onComplete={(target) => {
            setShowOnboarding(false);
            closeIntro();
            // Tur sudah punya langkah pasang: hitung sebagai ajakan pertama,
            // supaya lembar AgentInstallNudge tidak langsung bertanya lagi.
            recordAsk();
            if (target) handleTabChange(target);
          }}
        />
      )}
      {/* v2.38.0 — sekali, saat mitra yang tadinya menunggu sudah diverifikasi. */}
      <AgentActivated
        lang={lang}
        open={showActivated && !showOnboarding}
        agentCode={trustProfile?.agent_code ?? agent?.agent_code}
        referralCode={trustProfile?.referral_code}
        onClose={closeActivated}
        onStartQuote={() => handleTabChange('quotes')}
      />
      {/* Ajakan pasang aplikasi: tidak bersamaan dengan pengenalan atau kabar akun aktif. */}
      {agreementOk !== null && !showOnboarding && !showActivated && !popup.aktif && <AgentInstallNudge userId={agent?.id} lang={lang} />}
      {popup.rencana && (
        <PemutarPopup
          rencana={popup.rencana} tempat="app" en={lang === Language.EN} onMain={() => handleTabChange('game')}
          siap={activeTab === 'home' && !loading && agreementOk !== null && trustRead && !showOnboarding && !showActivated && !showNotifications && !accountOpen && !pinSetup}
        />
      )}

      {/* Bar atas adaptif: bening menyatu di atas kanopi lengkung, berubah jadi kaca saat scroll */}
      <AgTopBar
        eyebrow={flowBar?.steps ? (flowBar.eyebrow ?? '') : flowBar?.eyebrow ?? (activeTab === 'home' ? `${greeting},` : `${t('SurePath Partner', 'SurePath Mitra')} · ${agent?.agent_code ?? 'SP-AGT'}`)}
        title={flowBar?.title ?? (activeTab === 'home' ? firstName : (screenTitle[activeTab] ?? firstName))}
        initial={(agent?.name?.[0] ?? 'M').toUpperCase()}
        // Lencana tier hanya di Beranda: di layar lain ruangnya dipakai judul layar.
        badge={activeTab === 'home' && myTierDef && !myTierDef.is_default ? (
          <span className="ag-chip shrink-0" style={{ color: myTierDef.color, background: `${myTierDef.color}26` }}>
            <span aria-hidden="true">{myTierDef.emoji}</span> {myTierDef.name}
          </span>
        ) : undefined}
        unreadCount={unreadCount}
        // Di alur fokus lonceng tidak ditampilkan: yang berguna di sana hanya bantuan.
        onBellClick={focusMode ? undefined : openNotifications}
        onPathy={openPathy}
        onAvatarClick={() => setAccountOpen(true)}
        heroStage={HERO_SCREENS.has(activeTab) || flowBar?.hero === true}
        avatarExpanded={accountOpen}
        labels={{
          notifications: t('Notifications', 'Notifikasi'),
          pathy: t('Ask Pathy', 'Tanya Pathy'),
          profile: t('Account menu', 'Menu akun'),
        }}
        // v2.47.0: tanpa rel menu atas. Layar dalam dapat tombol kembali/tutup,
        // layar sekelompok dengan Polis atau Dompet dapat pilihan bagian.
        leading={topLeading}
        segments={topSegments}
        steps={flowBar?.steps}
        en={lang === Language.EN}
      />

      {/* Main Content */}
      <main
        ref={mainRef}
        className={`relative z-10 min-h-screen nav-push-layer ${focusMode ? 'pb-12' : 'pb-36'}`}
        data-focus={focusMode || undefined}
        style={{ paddingTop: `calc(${mainTop} + env(safe-area-inset-top, 0px))` }}
      >
        {loading && activeTab === 'home' ? (
          <AgHomeSkeleton label={t('Loading your dashboard…', 'Memuat dashboard…')} />
        ) : (
          <>
            {/* Layar berkepala bukit menaruh kabar ini di bawah kepalanya. Layar
                yang masih terkunci tidak punya kepala, jadi kabarnya tetap di sini. */}
            {(!HERO_SCREENS.has(activeTab) || screenLocked) && notices}
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${activeTab}-${tabKey}`}
                data-sp-anim
                data-dir={screenDir}
                className="ag-screen"
                initial={reduceMotion ? { opacity: 1 } : { opacity: 0, x: slideOffset }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduceMotion ? { opacity: 0 } : { opacity: 0, x: -slideOffset * 0.5, transition: { duration: 0.12, ease: 'easeOut' } }}
                transition={reduceMotion ? { duration: 0.01 } : { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
              >
                <AgFocusBarProvider onChange={setFocusBar}>{renderTab()}</AgFocusBarProvider>
              </motion.div>
            </AnimatePresence>
          </>
        )}
      </main>

      {/* Alur fokus (buat penawaran, hitung cepat): dock disembunyikan supaya
          formulir punya layar penuh; keluar lewat tombol tutup di kiri atas. */}
      {!focusMode && (
      <AgDock
        tabs={TABS}
        activeId={activeTab}
        indicatorId={DOCK_PARENT[activeTab]}
        onSelect={handleTabChange}
        lockedIds={pendingVerification ? Object.keys(lockedScreens(pendingVerification)) : undefined}
        lockedHint={t('awaiting verification', 'menunggu verifikasi')}
        shortcuts={dockShortcuts}
        menu={dockMenu}
        labels={dockLabels}
      />
      )}

      {/* v2.107.0 — panduan penunjuk untuk mitra yang baru pertama menjual. */}
      {agent?.id && <AgCoach accountId={String(agent.id)} />}

      {/* #10 / #4 Gelembung tepi layar yang mengikuti jari saat menggeser. */}
      <SwipeEdgeIndicator ref={swipeBackRef} side="left" />
      <SwipeEdgeIndicator ref={swipeNextRef} side="right" />

      {/* #7 Laci akun push-over — mendorong seluruh app ke kanan. */}
      <PushDrawer
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        label={t('Account menu', 'Menu akun')}
        closeLabel={t('Close account menu', 'Tutup menu akun')}
        className="ag-account-drawer"
      >
        <div className="flex items-start gap-3 px-5 pt-6 pb-5">
          <span className="ag-avatar shrink-0" aria-hidden="true" style={{ width: 52, height: 52, fontSize: '1.25rem' }}>
            {(agent?.name?.[0] ?? 'M').toUpperCase()}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold tracking-[-0.02em]">{agent?.name ?? t('Partner', 'Mitra')}</p>
            <p className="ag-caption mt-0.5 truncate">{agent?.agent_code ?? 'SP-AGT'}</p>
            {myTierDef && !myTierDef.is_default && (
              <span className="ag-chip mt-2 inline-flex" style={{ color: myTierDef.color, background: `${myTierDef.color}26` }}>
                <span aria-hidden="true">{myTierDef.emoji}</span> {myTierDef.name}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setAccountOpen(false)}
            aria-label={t('Close', 'Tutup')}
            className="ag-iconbtn ag-press shrink-0"
          >
            <AgIcon name="close" size={17} />
          </button>
        </div>
        <div className="flex-1 space-y-1 px-3">
          {([
            ['profile', t('My profile', 'Profil saya'), 'profile', () => handleTabChange('profile')],
            ['commission', t('Commission & wallet', 'Komisi & dompet'), 'wallet', () => handleTabChange('commission')],
            ['wallet', t('Withdraw', 'Tarik dana'), 'withdraw', () => handleTabChange('wallet')],
            ['notifications', unreadCount > 0 ? t(`Notifications (${unreadCount})`, `Notifikasi (${unreadCount})`) : t('Notifications', 'Notifikasi'), 'bell', openNotifications],
            ['pathy', t('Ask Pathy', 'Tanya Pathy'), 'pathy', openPathy],
          ] as const).map(([id, label, icon, run]) => (
            <button
              key={id}
              type="button"
              className="ag-account-drawer__row"
              onClick={() => { setAccountOpen(false); run(); }}
            >
              <AgTile icon={icon} size={36} />
              <span className="min-w-0 flex-1 truncate">{label}</span>
              <AgIcon name="chevron" size={16} className="opacity-40" />
            </button>
          ))}
        </div>
        <div className="mt-4 border-t px-3 pt-3 pb-5" style={{ borderColor: 'var(--ag-hairline)' }}>
          <button type="button" className="ag-account-drawer__row" onClick={() => { setAccountOpen(false); onLogout(); }}>
            <span className="ag-tile h-9 w-9 shrink-0" aria-hidden="true"><AgIcon name="logout" size={18} /></span>
            <span className="min-w-0 flex-1 truncate">{t('Log out', 'Keluar')}</span>
          </button>
          <p className="ag-caption mt-3 px-3">{t('Swipe left to close.', 'Geser ke kiri untuk menutup.')}</p>
        </div>
      </PushDrawer>

      {/* Notification drawer */}
      {showNotifications && (
        <OverlayPortal>
        <AgentNotifications
          agentId={agent?.id ?? ''}
          lang={lang}
          onClose={() => {
            setShowNotifications(false);
            void getNotifications(agent?.id ?? '', true)
              .then(items => setUnreadCount(items.filter(item => !item.read).length))
              .catch(() => {});
          }}
          onNavigate={handleTabChange}
        />
        </OverlayPortal>
      )}

      {notificationPopup && !GAME_SCREENS.includes(activeTab) && !showNotifications && !showOnboarding && (
        <div className="fixed right-4 z-[60] w-[min(22rem,calc(100vw-2rem))] animate-in fade-in slide-in-from-bottom-2"
          style={{ bottom: `calc(env(safe-area-inset-bottom, 0px) + ${focusMode ? '1.25rem' : '6.75rem'})` }}
          role="status" aria-live="polite">
          <div className="ag-glass ag-glass--strong p-4" style={{ boxShadow: 'var(--ag-shadow-lift)' }}>
            <div className="flex items-start gap-3">
              <AgTile icon="bell" size={40} managedId="notifications" />
              <button type="button" className="min-w-0 flex-1 text-left"
                onClick={() => { setNotificationPopup(null); setShowNotifications(true); }}>
                <span className="block text-xs font-semibold" style={{ color: 'var(--ag-orange-ink)' }}>{t('New notification', 'Notifikasi baru')}</span>
                <span className="mt-1 block text-sm font-bold text-ds-ink">{notificationPopup.title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-ds-ink2">{notificationPopup.body}</span>
                <span className="mt-2 block text-xs font-bold text-ds-green">{t('View notifications', 'Lihat notifikasi')}</span>
              </button>
              <button type="button" aria-label={t('Dismiss notification popup', 'Tutup popup notifikasi')}
                onClick={() => setNotificationPopup(null)}
                className="min-h-8 min-w-8 rounded-full text-ds-ink3 hover:bg-ds-card2 flex items-center justify-center">
                <span aria-hidden="true">×</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* v2.76.0: tidak ada tombol melayang. Pathy dibuka dari bar atas, jadi
          tidak menutupi "Unduh CSV", foto KTP, atau kartu di tepi kanan. */}
      <PathyChat lang={lang} hideLauncher currentUser={{ name: agent.name, id: agent.id, role: agent.role }} />
    </div>
    </OverlayScope>
    {pinSetup && (
      <AgentPinGate
        mode="setup"
        userId={agent?.id ?? ''}
        email={agent?.email}
        name={agent?.name}
        onUnlocked={() => { markAgentPinUnlocked(agent?.id ?? ''); setPinSetup(null); }}
        onLogout={onLogout}
        onLater={() => {
          // Tanpa PIN, Dompet tetap tertutup; dari Profil cukup kembali ke Profil.
          if (pinSetup === 'dompet') handleTabChange('home');
          setPinSetup(null);
        }}
      />
    )}
    </PartnerReadyProvider>
  );
};

export default AgentPortal;
