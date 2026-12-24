// InsurerPortal.tsx — Top-level shell for /insurerapp.
// 5-tab bottom-nav (Beranda/Polis/Klaim/Bayar/Profil) matching the
// operator app pattern. Auth via rolling 7-day token stored in
// sessionStorage (narrower blast radius than the localStorage the token
// previously lived in). A visibility-aware 5-minute gateway poll refreshes
// the active tab and fires popup toasts for new orders.

import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import { scrollPortalToTop } from '../shared/scrollReset';
import PortalHeader from '../shared/PortalHeader';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import PortalTabBar, { type PortalTab } from '../shared/PortalTabBar';
import { getInsurerDashboard } from '../../services/insurerService';
import { useToast, OverlayPortal, OverlayScope } from '../ui';
import { AdminStyles } from '../admin/dashboard/ui';
import OnboardingFlow, { needsOnboarding } from '../OnboardingFlow';
import InsurerDashboard from './InsurerDashboard';
import InsurerOrders from './InsurerOrders';
import InsurerClaims from './InsurerClaims';
import InsurerPayments from './InsurerPayments';
import InsurerProfile from './InsurerProfile';
import InsurerNotifications from './InsurerNotifications';
import { useDarkMode } from '../shared/theme';
import ScreenWatermark, { sessionMarker } from '../shared/dna/ScreenWatermark';
import PortalSideRail from '../shared/dna/PortalSideRail';
import '../../src/styles/portal-modernization.css';
import '../../src/styles/portal-clear.css';
import { IcyBackdrop, GiHome, GiPolicy, GiClaim, GiPayments, GiProfile } from '../shared/glass';

interface Props {
  authToken: string;
  onLogout: () => void;
  lang: Language;
}

const TABS: { id: string; labelId: string; Icon: PortalTab['Icon']; glyph: PortalTab['glyph'] }[] = [
  // Ikon keluarga Kristal (kaca es, v2.57.0). Ikon unggahan admin tetap menang
  // lewat ManagedPortalIcon di tab bar.
  { id: 'home',       labelId: 'Beranda', Icon: GiHome,     glyph: 'home' },
  { id: 'orders',     labelId: 'Polis',   Icon: GiPolicy,   glyph: 'document' },
  { id: 'claims',     labelId: 'Klaim',   Icon: GiClaim,    glyph: 'shield' },
  { id: 'payments',   labelId: 'Bayar',   Icon: GiPayments, glyph: 'payment' },
  { id: 'profile',    labelId: 'Profil',  Icon: GiProfile,  glyph: 'people' },
];

const InsurerPortal: React.FC<Props> = ({ authToken, onLogout, lang }) => {
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState('home');
  const [ordersFilter, setOrdersFilter] = useState<string | undefined>(undefined);
  const [showOnboarding, setShowOnboarding] = useState(() => needsOnboarding('INSURER'));
  const [tabKey, setTabKey] = useState(0);
  const [darkMode, setDarkMode] = useDarkMode();
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [refreshTick, setRefreshTick] = useState(0);
  const [insurerName, setInsurerName] = useState(() => sessionStorage.getItem('SUREPATH_INSURER_NAME') ?? 'Insurer');
  const [insurerLogo, setInsurerLogo] = useState<string | null>(null);
  // Penanda sesi untuk watermark: potongan hash token, bukan token atau email.
  const [sessionMark, setSessionMark] = useState('');

  useEffect(() => {
    let alive = true;
    void sessionMarker(authToken).then(m => { if (alive) setSessionMark(m ?? ''); });
    return () => { alive = false; };
  }, [authToken]);

  const handleTabChange = (rawTarget: string) => {
    const [tab, filter] = rawTarget.split(':');
    if (tab === 'orders') {
      setOrdersFilter(filter || undefined);
    }
    setTabKey(k => k + 1);
    setActiveTab(tab);
    scrollPortalToTop();
  };

  // ── Pembaruan berkala: refresh + toast pengajuan baru ─────────────────────
  // v2.28.2: dulu pakai Supabase Realtime, tetapi insurer tidak punya sesi
  // Supabase dan tabel sp_* menolak akses langsung (deny_direct_gateway_only),
  // jadi event realtime tidak pernah sampai. Sekarang portal memeriksa
  // dashboard lewat gateway setiap 5 menit selama tab terlihat, dan saat tab
  // kembali dibuka. Tab aktif hanya dimuat ulang bila ada perubahan, agar
  // tetap jauh di bawah batas 60 permintaan/jam per IP.
  useEffect(() => {
    if (!authToken) return;
    let cancelled = false;
    let lastCheck = Date.now();
    let fingerprint: string | null = null;
    let knownIds: Set<string> | null = null;
    let knownB2b: { pendingBatches: number; pendingSubmissions: number } | null = null;

    const check = async () => {
      lastCheck = Date.now();
      try {
        const d = await getInsurerDashboard(authToken);
        if (cancelled) return;
        if (d.insurer?.name) {
          setInsurerName(d.insurer.name);
          try { sessionStorage.setItem('SUREPATH_INSURER_NAME', d.insurer.name); } catch { /* ignore */ }
        }
        setInsurerLogo(d.insurer?.logo_url ?? null);
        const b2b = d.b2b ?? { pendingBatches: 0, pendingSubmissions: 0 };
        const next = `${b2b.pendingBatches}:${b2b.pendingSubmissions}|`
          + d.orders.map(o => `${o.id}:${o.status}:${o.insurer_decision ?? ''}`).sort().join('|');
        if (knownB2b && b2b.pendingSubmissions > knownB2b.pendingSubmissions) {
          toast.info('Penugasan risiko korporat B2B baru diterima. Buka tab Polis, lalu Corporate B2B.', { duration: 6000 });
          setUnreadCount(c => c + 1);
        }
        if (knownB2b && b2b.pendingBatches > knownB2b.pendingBatches) {
          toast.info('Batch B2B siap terbit. Buka tab Polis, lalu Batch B2B.', { duration: 6000 });
          setUnreadCount(c => c + 1);
        }
        knownB2b = b2b;
        const ids = new Set(d.orders.map(o => o.id));
        if (knownIds) {
          const fresh = d.orders.filter(o => !knownIds!.has(o.id));
          if (fresh.length === 1) {
            toast.info(`Pengajuan polis baru: ${fresh[0].client_name ?? '-'} — ${fresh[0].product_name ?? '-'}`, { duration: 6000 });
          } else if (fresh.length > 1) {
            toast.info(`${fresh.length} pengajuan polis baru masuk.`, { duration: 6000 });
          }
          if (fresh.length) setUnreadCount(c => c + fresh.length);
        }
        if (fingerprint !== null && next !== fingerprint) setRefreshTick(t => t + 1);
        fingerprint = next;
        knownIds = ids;
      } catch {
        // Diam: tab aktif menampilkan galatnya sendiri saat dimuat ulang.
      }
    };

    check();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') check();
    }, 5 * 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheck > 60_000) check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [authToken, toast]);

  const renderTab = () => {
    switch (activeTab) {
      case 'home':
        return <InsurerDashboard authToken={authToken} lang={lang} onNavigate={handleTabChange} refreshTick={refreshTick} />;
      case 'orders':
        return <InsurerOrders authToken={authToken} lang={lang} refreshTick={refreshTick} initialFilter={ordersFilter} />;
      case 'claims':
        return <InsurerClaims authToken={authToken} lang={lang} refreshTick={refreshTick} />;
      case 'payments':
        return <InsurerPayments authToken={authToken} lang={lang} refreshTick={refreshTick} />;
      case 'profile':
        return <InsurerProfile authToken={authToken} lang={lang} onLogout={onLogout} insurerName={insurerName}
                 darkMode={darkMode} onToggleDark={() => setDarkMode(!darkMode)} />;
      default:
        return null;
    }
  };

  return (
    <OverlayScope className="sp-modern-app sp-insurer-premium sp-icy-glass font-sans text-ds-ink dark:text-ds-dk-ink">
    <div className="sp-modern-app sp-insurer-premium sp-icy-glass sp-portal-railed min-h-[100dvh] bg-ds-bg dark:bg-ds-dk-bg text-ds-ink dark:text-ds-dk-ink transition-colors duration-300 font-sans">
      <AdminStyles />
      <IcyBackdrop />
      {showOnboarding && (
        <OnboardingFlow role="INSURER" lang={lang === Language.EN ? 'EN' : 'ID'} onComplete={() => setShowOnboarding(false)} />
      )}

      {/* Top Header */}
      <PortalHeader
        portalLabel="Insurer"
        userName={insurerName}
        unreadCount={unreadCount}
        onBellClick={() => setShowNotifications(true)}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode(!darkMode)}
        onAvatarClick={() => handleTabChange('profile')}
        labels={{ notifications: 'Notifikasi', theme: 'Ganti tema', profile: 'Profil' }}
      />

      {/* Navigasi samping layar lebar (lg+), co-brand mitra asuransi */}
      <PortalSideRail
        tabs={TABS.map(({ id, labelId, Icon }) => ({ id, label: labelId, Icon }))}
        activeId={activeTab}
        onSelect={handleTabChange}
        portalLabel="Portal Insurer"
        partnerName={insurerName}
        partnerLogoUrl={insurerLogo}
        ariaLabel="Navigasi portal insurer"
      />

      {/* Main Content */}
      <main className="relative z-10 pb-32 lg:pb-12 min-h-[100dvh] max-w-4xl mx-auto lg:max-w-6xl lg:pl-[16rem]" style={{ paddingTop: "calc(4rem + env(safe-area-inset-top, 0px))" }}>
        <PlatformBroadcastBanner target="insurer" wrapperClassName="px-4 pt-3" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${activeTab}-${tabKey}`}
            // Geser + skala halus tanpa `filter` (filter memutus blur kaca anak).
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.995 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.997 }}
            transition={reduceMotion ? { duration: 0.01 } : { duration: 0.26, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {renderTab()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating bottom tab nav — bank-style pills (emerald identity); disembunyikan di lg+ */}
      <div className="sp-portal-tabbar">
        <PortalTabBar
          tabs={TABS.map(({ id, labelId, Icon, glyph }) => ({ id, label: labelId, Icon, glyph }))}
          activeId={activeTab}
          onSelect={handleTabChange}
          modernIcons
        />
      </div>

      {/* Watermark tipis: logo + identitas tersamar, agar tangkapan layar bisa dilacak.
          Di lapisan sendiri supaya tetap menutupi sheet detail (NIK, telepon). */}
      <OverlayPortal layer="watermark">
        <ScreenWatermark identity={sessionMark ? `${insurerName} · sesi ${sessionMark}` : insurerName} />
      </OverlayPortal>

      {/* Notification drawer */}
      {showNotifications && (
        <InsurerNotifications
          authToken={authToken}
          lang={lang}
          onClose={() => { setShowNotifications(false); setUnreadCount(0); }}
          onNavigate={handleTabChange}
        />
      )}
    </div>
    </OverlayScope>
  );
};

export default InsurerPortal;
