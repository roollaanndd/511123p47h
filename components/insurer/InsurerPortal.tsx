// InsurerPortal.tsx — Top-level shell for /insurerapp.
// 5-tab bottom-nav (Beranda/Polis/Klaim/Bayar/Profil) matching the
// operator app pattern. Auth via rolling 7-day token stored in
// sessionStorage (narrower blast radius than the localStorage the token
// previously lived in). Realtime subscriptions on sp_policy_orders +
// sp_payments fire popup toasts.

import React, { useState, useEffect } from 'react';
import { Home, FileText, ShieldAlert, Wallet, User } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import { scrollPortalToTop } from '../shared/scrollReset';
import PortalHeader from '../shared/PortalHeader';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import PortalTabBar, { type PortalTab } from '../shared/PortalTabBar';
import { supabase } from '../../services/supabaseService';
import { useToast } from '../ui';
import { AdminStyles } from '../admin/dashboard/ui';
import OnboardingFlow, { needsOnboarding } from '../OnboardingFlow';
import InsurerDashboard from './InsurerDashboard';
import InsurerOrders from './InsurerOrders';
import InsurerClaims from './InsurerClaims';
import InsurerPayments from './InsurerPayments';
import InsurerProfile from './InsurerProfile';
import InsurerNotifications from './InsurerNotifications';
import { useDarkMode } from '../shared/theme';
import '../../src/styles/portal-modernization.css';
import '../../src/styles/portal-clear.css';

interface Props {
  authToken: string;
  onLogout: () => void;
  lang: Language;
}

const TABS: { id: string; labelId: string; Icon: PortalTab['Icon']; glyph: PortalTab['glyph'] }[] = [
  { id: 'home',       labelId: 'Beranda', Icon: Home,        glyph: 'home' },
  { id: 'orders',     labelId: 'Polis',   Icon: FileText,    glyph: 'document' },
  { id: 'claims',     labelId: 'Klaim',   Icon: ShieldAlert, glyph: 'shield' },
  { id: 'payments',   labelId: 'Bayar',   Icon: Wallet,      glyph: 'payment' },
  { id: 'profile',    labelId: 'Profil',  Icon: User,        glyph: 'people' },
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
  void setInsurerName; // kept for future profile-name updates

  const handleTabChange = (rawTarget: string) => {
    const [tab, filter] = rawTarget.split(':');
    if (tab === 'orders') {
      setOrdersFilter(filter || undefined);
    }
    setTabKey(k => k + 1);
    setActiveTab(tab);
    scrollPortalToTop();
  };

  // ── Realtime: refresh + popup toast on new orders/payments/B2B/claims ─────
  useEffect(() => {
    if (!authToken) return;
    const channel = supabase
      .channel('insurer-realtime')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sp_policy_orders' },
        (payload: any) => {
          const row = payload.new;
          if (!row) return;
          setRefreshTick(t => t + 1);
          setUnreadCount(c => c + 1);
          toast.info(`Pengajuan polis baru: ${row.client_name ?? '-'} — ${row.product_name ?? '-'}`, { duration: 6000 });
        },
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'sp_policy_orders' },
        () => setRefreshTick(t => t + 1),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_payments' },
        () => setRefreshTick(t => t + 1),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_b2b_batches' },
        (payload: any) => {
          setRefreshTick(t => t + 1);
          if (payload.eventType === 'UPDATE' && payload.new?.status === 'PAID' && payload.new?.insurer_id) {
            setUnreadCount(c => c + 1);
            toast.info(`Batch B2B siap terbit: ${payload.new.batch_number ?? 'Batch'} (${payload.new.company_name ?? 'Korporat'})`, { duration: 6000 });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_b2b_submission_insurers' },
        (payload: any) => {
          setRefreshTick(t => t + 1);
          if (payload.eventType === 'INSERT') {
            setUnreadCount(c => c + 1);
            toast.info('Penugasan risiko korporat B2B baru diterima. Buka tab Korporat B2B.', { duration: 6000 });
          }
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_claims' },
        () => setRefreshTick(t => t + 1),
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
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
    <div className="sp-modern-app sp-insurer-premium min-h-screen bg-ds-bg dark:bg-ds-dk-bg text-ds-ink dark:text-ds-dk-ink transition-colors duration-300 font-sans">
      <AdminStyles />
      <div aria-hidden className="sp-ambient" />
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

      {/* Main Content */}
      <main className="relative z-10 pb-32 min-h-screen max-w-4xl mx-auto" style={{ paddingTop: "calc(4rem + env(safe-area-inset-top, 0px))" }}>
        <PlatformBroadcastBanner target="insurer" wrapperClassName="px-4 pt-3" />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${activeTab}-${tabKey}`}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={reduceMotion ? { duration: 0.01 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {renderTab()}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Floating bottom tab nav — bank-style pills (emerald identity) */}
      <PortalTabBar
        tabs={TABS.map(({ id, labelId, Icon, glyph }) => ({ id, label: labelId, Icon, glyph }))}
        activeId={activeTab}
        onSelect={handleTabChange}
        modernIcons
      />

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
  );
};

export default InsurerPortal;
