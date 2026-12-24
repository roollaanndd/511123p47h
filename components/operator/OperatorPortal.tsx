// ─────────────────────────────────────────────────────────────────────────────
// OperatorPortal.tsx — Top-level shell for /operatorapp (internal staff).
//
// Layout matches the agent app: glass header + bottom-nav (Beranda / Polis /
// Klaim / Tarik / Profil) + main scroll area. Realtime subscriptions on
// sp_admin_notifications + sp_policy_orders + sp_claims + sp_withdrawals fire
// popup toasts + bump the bell badge count.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useState, useEffect, useRef } from 'react';
import '../../src/styles/portal-modernization.css';
import '../../src/styles/portal-clear.css';
import { Home, FileText, ShieldAlert, Wallet, User, UserCheck } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import { scrollPortalToTop } from '../shared/scrollReset';
import PortalHeader from '../shared/PortalHeader';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import PortalTabBar, { type PortalTab } from '../shared/PortalTabBar';
import { AdminStyles } from '../admin/dashboard/ui';
import { supabase } from '../../services/supabaseService';
import { useToast, OverlayScope } from '../ui';
import OnboardingFlow, { needsOnboarding } from '../OnboardingFlow';
import OperatorDashboard from './OperatorDashboard';
import OperatorOrders from './OperatorOrders';
import OperatorClaims from './OperatorClaims';
import OperatorWithdrawals from './OperatorWithdrawals';
import OperatorAgents from './OperatorAgents';
import OperatorProfile from './OperatorProfile';
import OperatorNotifications from './OperatorNotifications';
import { useDarkMode } from '../shared/theme';

interface Props {
  operator: any;
  onLogout: () => void;
  lang: Language;
}

const TABS: { id: string; labelId: string; Icon: PortalTab['Icon']; glyph: PortalTab['glyph'] }[] = [
  { id: 'home',         labelId: 'Beranda', Icon: Home,        glyph: 'home' },
  { id: 'orders',       labelId: 'Polis',   Icon: FileText,    glyph: 'document' },
  { id: 'claims',       labelId: 'Klaim',   Icon: ShieldAlert, glyph: 'shield' },
  { id: 'withdrawals',  labelId: 'Tarik',   Icon: Wallet,      glyph: 'withdraw' },
  { id: 'agents',       labelId: 'Agen',    Icon: UserCheck,   glyph: 'network' },
  { id: 'profile',      labelId: 'Profil',  Icon: User,        glyph: 'people' },
];

const OperatorPortal: React.FC<Props> = ({ operator, onLogout, lang }) => {
  const toast = useToast();
  const reduce = useReducedMotion();
  const [activeTab, setActiveTab] = useState('home');
  const [ordersFilter, setOrdersFilter] = useState<string | undefined>(undefined);
  const [showOnboarding, setShowOnboarding] = useState(() => needsOnboarding('OPERATOR'));
  const [darkMode, setDarkMode] = useDarkMode();
  const [showNotifications, setShowNotifications] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  // bump on every realtime event so child components can refetch
  const [refreshTick, setRefreshTick] = useState(0);
  const lastNotifIdRef = useRef<string | null>(null);

  const handleTabChange = (rawTab: string) => {
    const [tab, filter] = rawTab.split(':');
    if (tab === 'orders') {
      setOrdersFilter(filter || undefined);
    }
    setActiveTab(tab);
    scrollPortalToTop();
  };

  // ── Realtime: refresh queue + popup toast on new admin notifications ───────
  useEffect(() => {
    if (!operator?.supabaseId && !operator?.id) return;
    const channel = supabase
      .channel('operator-admin-notifications')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'sp_admin_notifications' },
        (payload: any) => {
          const row = payload.new;
          if (!row) return;
          // Skip echo of the most recently seen notif (de-dupe)
          if (lastNotifIdRef.current === row.id) return;
          lastNotifIdRef.current = row.id;
          setUnreadCount(c => c + 1);
          setRefreshTick(t => t + 1);
          // Popup toast — pick variant by type
          const type = String(row.type ?? '');
          const variant: 'success' | 'info' | 'warning' =
            type === 'NEW_PAYMENT' || type === 'POLICY_ISSUED' || type === 'B2B_BULK_PAID' || type === 'B2B_BULK_ISSUED' || type === 'INSURER_APPROVED'
              ? 'success'
              : type === 'NEW_CLAIM' || type === 'NEW_WITHDRAWAL' || type === 'INSURER_DECLINED' || type === 'INSURER_REVIEW_OVERDUE'
                ? 'warning'
                : 'info';
          const title = String(row.title ?? 'Notifikasi baru');
          const body  = String(row.body ?? '');
          const message = `${title}${body ? ' — ' + body : ''}`;
          if (variant === 'success') toast.success(message, { duration: 6000 });
          else if (variant === 'warning') toast.warning(message, { duration: 6000 });
          else toast.info(message, { duration: 6000 });
        },
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_policy_orders' },
        () => setRefreshTick(t => t + 1),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_claims' },
        () => setRefreshTick(t => t + 1),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_withdrawals' },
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
        () => setRefreshTick(t => t + 1),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sp_b2b_submissions' },
        () => setRefreshTick(t => t + 1),
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [operator?.id, operator?.supabaseId, toast]);

  const onNotificationsOpen = () => {
    setShowNotifications(true);
  };

  const onNotificationsClose = () => {
    setShowNotifications(false);
    setRefreshTick(t => t + 1);
    setTimeout(() => setUnreadCount(0), 300);
  };

  const renderTab = () => {
    switch (activeTab) {
      case 'home':
        return (
          <OperatorDashboard
            operator={operator}
            lang={lang}
            onNavigate={handleTabChange}
            onOpenNotifications={onNotificationsOpen}
            refreshTick={refreshTick}
          />
        );
      case 'orders':
        return <OperatorOrders operator={operator} lang={lang} refreshTick={refreshTick} initialFilter={ordersFilter} />;
      case 'claims':
        return <OperatorClaims operator={operator} lang={lang} refreshTick={refreshTick} />;
      case 'withdrawals':
        return <OperatorWithdrawals operator={operator} lang={lang} refreshTick={refreshTick} />;
      case 'agents':
        return <OperatorAgents operator={operator} lang={lang} refreshTick={refreshTick} />;
      case 'profile':
        return <OperatorProfile operator={operator} lang={lang} onLogout={onLogout}
                 darkMode={darkMode} onToggleDark={() => setDarkMode(!darkMode)} />;
      default:
        return null;
    }
  };

  return (
    <OverlayScope className="sp-modern-app sp-operator-premium font-sans antialiased text-ds-ink dark:text-ds-dk-ink">
    <div className="sp-modern-app sp-operator-premium min-h-screen bg-ds-bg dark:bg-ds-dk-bg text-ds-ink dark:text-ds-dk-ink transition-colors duration-300 font-sans antialiased">
      <AdminStyles />
      <div aria-hidden className="sp-ambient" />
      {showOnboarding && (
        <OnboardingFlow role="OPERATOR" lang={lang === Language.EN ? 'EN' : 'ID'} onComplete={() => setShowOnboarding(false)} />
      )}

      {/* Top Header */}
      <PortalHeader
        portalLabel="Operator"
        userName={operator?.name ?? 'Operator'}
        userCode={operator?.nodeId ?? 'SP-OP'}
        unreadCount={unreadCount}
        onBellClick={onNotificationsOpen}
        darkMode={darkMode}
        onToggleDark={() => setDarkMode(!darkMode)}
        onAvatarClick={() => handleTabChange('profile')}
        labels={{ notifications: 'Notifikasi', theme: 'Ganti tema', profile: 'Profil' }}
      />

      {/* Main Content — smooth Admin-aligned page transitions (no z-index or filter trap over fixed sheets/lightboxes) */}
      <main className="relative pb-[calc(6rem+env(safe-area-inset-bottom))] min-h-screen" style={{ paddingTop: "calc(4rem + env(safe-area-inset-top, 0px))" }}>
        <div className="max-w-4xl mx-auto">
          <PlatformBroadcastBanner target="operator" wrapperClassName="px-4 pt-3" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activeTab}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={reduce ? { duration: 0 } : { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            >
              {renderTab()}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Floating bottom tab nav */}
      <PortalTabBar
        tabs={TABS.map(({ id, labelId, Icon, glyph }) => ({ id, label: labelId, Icon, glyph }))}
        activeId={activeTab}
        onSelect={handleTabChange}
        modernIcons
      />

      {/* Notification drawer */}
      {showNotifications && (
        <OperatorNotifications
          lang={lang}
          onClose={onNotificationsClose}
          onNavigate={handleTabChange}
        />
      )}
    </div>
    </OverlayScope>
  );
};

export default OperatorPortal;
