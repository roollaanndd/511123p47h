import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import '../../src/styles/portal-modernization.css';
import { ShieldCheck, Plane, AlertCircle, ArrowRight, RefreshCw, House, ShieldPlus, FileWarning, History } from 'lucide-react';
import { Language } from '../../types';
import { IcPathy } from '../shared/CustomerIcons';
import PortalHeader from '../shared/PortalHeader';
import PortalTabBar, { type PortalTab } from '../shared/PortalTabBar';
import { scrollPortalToTop } from '../shared/scrollReset';
import { useDarkMode } from '../shared/theme';
import NotificationDrawer from '../shared/NotificationDrawer';
import UserProfile from '../UserProfile';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
// ── Performance: lazy-load heavy wizards + chat so they don't bloat the
//    initial CustomerPortal chunk. Each is ~50-150 KB; loading all 7 eagerly
//    adds ~700 KB to the initial bundle. Now they only load when the customer
//    actually opens them.
const ClaimManager = lazy(() => import('../ClaimManager'));
const CarInsuranceWizard = lazy(() => import('../CarInsuranceWizard'));
const TravelInsuranceWizard = lazy(() => import('../TravelInsuranceWizard'));
const PAInsuranceWizard = lazy(() => import('../PAInsuranceWizard'));
const MPARInsuranceWizard = lazy(() => import('../MPARInsuranceWizard'));
const CustomInsuranceWizard = lazy(() => import('../CustomInsuranceWizard'));
const HealthChat = lazy(() => import('../HealthChat'));
const ContactPage = lazy(() => import('../ContactPage'));
import { PageTransition } from '../car-wizard/WizardUI';
import { getCustomerOrders, getCustomerClaims, getNotifications, type SpPolicyOrder, type SpClaim, type SpNotification } from '../../services/supabaseService';
import { HeroCard, AICard, StatCard, SectionLabel, FeaturedCard } from '../shared/cards';
import { EmptyStateSearch } from '../shared/Illustrations';
import { ClayCard, ReferralCard, SkeletonList } from '../ui';
import PromoBanner from '../PromoBanner';
import { buildRenewalQueue, TIER_LABEL_ID, TIER_LABEL_EN, TIER_COLOR, formatEndDate } from '../../services/renewalEngine';
import { parkRenewalPrefill } from '../../services/renewalHandoff';
import ClaimTimeline from '../shared/ClaimTimeline';
import PathyChat, { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import PlatformBroadcastBanner from '../shared/PlatformBroadcastBanner';
import { ComingSoonPill, UpcomingProductsList, useProductAvailability } from '../shared/ProductComingSoon';
import { isProductComingSoon } from '../../services/productAvailability';
import { CLAIM_OPEN_EVENT } from '../../services/claimHandoff';
import OrderDetailSheet from './OrderDetailSheet';
import OnboardingFlow, { needsOnboarding } from '../OnboardingFlow';
import ModuleIcon from '../shared/ModuleIcon';
import { moduleIcon } from '../shared/ModuleIcon';

// Lightweight Suspense fallback — matches the portal's general feel
const WizardLoader = () => (
  <div className="flex items-center justify-center min-h-[60vh]">
    <div className="w-10 h-10 rounded-full border-4 border-ds-green/20 border-t-ds-green animate-spin" />
  </div>
);

interface Props {
  currentUser: any;
  onLogout: () => void;
  lang: Language;
  products: any[];
}

// Bottom nav — same shape as the agent portal: two tabs, a raised centre
// action, two tabs. The centre slot opens Pathy (the service front door since
// v2.3.0) rather than switching page. Profil lives on the header avatar, as it
// does in the agent portal.
const PATHY_TAB = 'pathy';

const TABS: { id: string; labelEn: string; labelId: string; Icon: PortalTab['Icon']; center?: boolean; overlay?: boolean }[] = [
  { id: 'home',     labelEn: 'Home',    labelId: 'Beranda', Icon: House },
  { id: 'products', labelEn: 'Buy',     labelId: 'Beli',    Icon: ShieldPlus },
  { id: PATHY_TAB,  labelEn: 'Pathy',   labelId: 'Pathy',   Icon: IcPathy, center: true, overlay: true },
  { id: 'claim',    labelEn: 'Claim',   labelId: 'Klaim',   Icon: FileWarning },
  { id: 'history',  labelEn: 'History', labelId: 'Riwayat', Icon: History },
];

const CustomerPortal: React.FC<Props> = ({ currentUser, onLogout, lang, products }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;
  // Admin marks non-vehicle products "Segera hadir" (Ops Console). While Travel
  // is not sold, the home screen stops promoting it.
  const { config: productAvailability } = useProductAvailability();
  const travelSoon = isProductComingSoon(productAvailability, 'TRAVEL');
  const PRODUCT_CODE_BY_ID: Record<string, string> = { travel: 'TRAVEL', pa: 'PA', mpar: 'MPAR' };
  const buySub = (() => {
    const parts = [t('Car', 'Mobil')];
    if (!travelSoon) parts.push('Travel');
    if (!isProductComingSoon(productAvailability, 'MPAR')) parts.push('Gadget');
    return parts.length === 1 ? t('Car and more soon', 'Mobil, produk lain segera hadir') : parts.join(', ');
  })();
  const [showOnboarding, setShowOnboarding] = useState(() => needsOnboarding('CUSTOMER'));
  const scrollRef = useRef<HTMLDivElement>(null);

  const [activePage, setActivePage] = useState('home');
  const [darkMode, setDarkMode] = useDarkMode();
  const [latestPolicy, setLatestPolicy] = useState<SpPolicyOrder | null>(null);
  const [customerPolicies, setCustomerPolicies] = useState<SpPolicyOrder[]>([]);
  const [customerClaims, setCustomerClaims] = useState<SpClaim[]>([]);
  const [notifications, setNotifications] = useState<SpNotification[]>([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [initialLoaded, setInitialLoaded] = useState(false);
  const [dataLoadError, setDataLoadError] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<SpPolicyOrder | null>(null);

  const loadCustomerData = useCallback(async () => {
    if (!currentUser?.id) {
      setInitialLoaded(true);
      return;
    }
    setRefreshing(true);
    setDataLoadError(false);
    try {
      // Load each customer panel independently so one unavailable endpoint
      // does not discard successful policy, claim, or notification results.
      const [orders, claims, notifs] = await Promise.allSettled([
        getCustomerOrders(currentUser.id, true),
        getCustomerClaims(currentUser.id, true),
        getNotifications(currentUser.id, true),
      ]);
      const hasError = [orders, claims, notifs].some(result => result.status === 'rejected');
      if (orders.status === 'fulfilled') {
        setCustomerPolicies(orders.value);
        setLatestPolicy(orders.value[0] ?? null);
      } else {
        console.error('Error loading customer policies:', orders.reason);
      }
      if (claims.status === 'fulfilled') setCustomerClaims(claims.value);
      else console.error('Error loading customer claims:', claims.reason);
      if (notifs.status === 'fulfilled') setNotifications(notifs.value);
      else console.error('Error loading customer notifications:', notifs.reason);
      setDataLoadError(hasError);
    } catch (err) {
      console.error('Error loading customer data:', err);
      setDataLoadError(true);
    } finally {
      setRefreshing(false);
      setInitialLoaded(true);
    }
  }, [currentUser?.id]);

  useEffect(() => {
    loadCustomerData();
  }, [loadCustomerData]);

  useEffect(() => {
    if (activePage === 'history') loadCustomerData();
  }, [activePage]); // eslint-disable-line react-hooks/exhaustive-deps

  const unreadCount = useMemo(
    () => notifications.filter(n => !n.read).length,
    [notifications],
  );

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 11) return t('Good Morning', 'Selamat Pagi');
    if (hour < 15) return t('Good Afternoon', 'Selamat Siang');
    if (hour < 19) return t('Good Afternoon', 'Selamat Sore');
    return t('Good Evening', 'Selamat Malam');
  }, [lang]);

  // Order yang dibuka dari notifikasi ('history:order:<id>', mis. e-polis terbit).
  const [focusOrderId, setFocusOrderId] = useState<string | null>(null);
  const navigate = (page: string) => {
    if (page.startsWith('history:order:')) {
      setFocusOrderId(page.slice('history:order:'.length) || null);
      page = 'history';
    }
    setActivePage(page);
    scrollPortalToTop(scrollRef.current);
  };
  useEffect(() => {
    if (!focusOrderId || !currentUser?.id) return;
    let cancelled = false;
    // Ambil data segar: notifikasi bisa datang sebelum daftar di layar diperbarui,
    // dan e-polis harus langsung bisa diunduh dari lembar yang terbuka.
    getCustomerOrders(currentUser.id, true)
      .then(list => {
        if (cancelled) return;
        setCustomerPolicies(list);
        const match = list.find(o => o.id === focusOrderId);
        if (match) setSelectedOrder(match);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setFocusOrderId(null); });
    return () => { cancelled = true; };
  }, [focusOrderId, currentUser?.id]);

  // The drawer marks notifications read on its own — resync the header badge
  // when it closes.
  const refreshNotifications = useCallback(() => {
    if (!currentUser?.id) return;
    getNotifications(currentUser.id).then(setNotifications).catch(() => {});
  }, [currentUser?.id]);

  // Pathy is an overlay, not a page — the centre tab and the AI cards open it.
  const openPathy = () => window.dispatchEvent(new Event(PATHY_OPEN_EVENT));

  const handleTabSelect = (id: string) => {
    if (id === PATHY_TAB) { openPathy(); return; }
    navigate(id);
  };

  // Pathy prepares a claim and parks the prefill; this switches to the claim
  // form so the user lands straight on it. Submission still happens there.
  useEffect(() => {
    const open = () => navigate('claim');
    window.addEventListener(CLAIM_OPEN_EVENT, open);
    return () => window.removeEventListener(CLAIM_OPEN_EVENT, open);
  }, []);

  const activeTab = TABS.find(t => t.id === activePage)?.id
    ?? (activePage.startsWith('buy-') ? 'products' : activePage === 'bot' ? 'home' : activePage);

  const isFullscreen = activePage.startsWith('buy-') || activePage === 'bot';

  const renderContent = () => {
    switch (activePage) {
      case 'home': {
        const coverageLabels = Array.from(new Set(customerPolicies.map(p => {
          const code = (p.product_code ?? '').toUpperCase();
          if (p.vehicle_type === 'CAR' || code.includes('CAR') || code.includes('AUTO')) return t('Vehicle Protection', 'Proteksi Kendaraan');
          if (code.includes('TRAVEL')) return t('Travel Protection', 'Proteksi Perjalanan');
          if (code.includes('PA')) return t('Personal Accident', 'Kecelakaan Diri');
          if (code.includes('MPAR') || code.includes('GADGET')) return t('Property & Gadget', 'Properti & Gadget');
          if (code.includes('HEALTH')) return t('Health Protection', 'Proteksi Kesehatan');
          return p.product_name || t('Active Protection', 'Proteksi Aktif');
        }))).slice(0, 3);
        const totalPremium = customerPolicies.reduce((s, p) => s + (p.total_premium ?? 0), 0);
        const homeDaysLeft = latestPolicy?.end_date
          ? Math.max(0, Math.ceil((new Date(latestPolicy.end_date).getTime() - Date.now()) / (1000 * 60 * 60 * 24)))
          : 0;
        // The tile used to read "SISA HARI / 365 / ke perpanjangan", which only
        // restated its own label — and "perpanjangan" is 12 letters in a tile
        // 71px wide, so it broke mid-word ("perpanjang / an"). The renewal date
        // fits, and tells the customer something the label does not.
        const homeRenewalDate = latestPolicy?.end_date
          ? new Date(latestPolicy.end_date).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
          : null;
        // Retention circle (roadmap #2): the renewal queue drives the
        // countdown card below — most urgent expiring policy first.
        const renewalQueue = buildRenewalQueue(customerPolicies);
        const topRenewal = renewalQueue[0] ?? null;
        return (
            <div className="space-y-6 pb-4">
              {/* Greeting row */}
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-ds-ink3 font-medium">{timeGreeting},</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <h3 className="text-2xl font-black text-ds-ink tracking-tight leading-tight">
                      {currentUser?.name?.split(' ')[0]}
                    </h3>
{typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) && (
                    <span className="px-2 py-0.5 rounded-full text-2xs font-black text-white" style={{ background: '#187038' }}>
                      {Math.max(0, Math.min(100, currentUser.trustScore))}
                    </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('profile')}
                  aria-label={t('Open profile', 'Buka profil')}
                  className="relative cursor-pointer active:scale-95 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2 focus-visible:ring-offset-ds-bg"
                >
                  <div className="w-11 h-11 bg-ds-green rounded-2xl flex items-center justify-center text-ds-on-green font-black text-base shadow-ds-green ring-4 ring-ds-green/10">
                    {currentUser?.name?.[0]}
                  </div>
                  <div className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-ds-bg" style={{ background: '#00C896' }} />
                </button>
              </div>

              {/* AVG-Style Polished White Protection Hub (no dark slab in light mode) */}
              <section className="relative overflow-hidden rounded-[26px] border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-5 text-slate-900 dark:text-white shadow-[0_16px_40px_-18px_rgba(28, 28, 28,0.12)]">
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-transparent via-[#00C16A] to-transparent opacity-80" />
                <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -top-12 h-32 bg-[radial-gradient(ellipse_at_top,rgba(0,193,106,0.10),transparent_70%)]" />

                <div className="relative z-10 flex items-center justify-between gap-3">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 dark:border-emerald-500/25 bg-emerald-50 dark:bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    <ShieldCheck size={13} className="text-emerald-600 dark:text-emerald-400" />
                    <span>{latestPolicy ? t('Protection Active', 'Proteksi Aktif') : t('Protection Status', 'Status Proteksi')}</span>
                  </span>
                  <span className="text-[11px] font-semibold text-slate-400">
                    {customerPolicies.length > 0
                      ? t(`${customerPolicies.length} active`, `${customerPolicies.length} polis aktif`)
                      : t('Ready to protect', 'Siap lindungi')}
                  </span>
                </div>

                {/* Centered AVG-Style Dual-Ring Circular Protection Gauge */}
                <div className="relative z-10 mt-5 flex flex-col items-center text-center">
                  <div className="relative h-[116px] w-[116px]">
                    <div aria-hidden="true" className="absolute inset-2 rounded-full bg-emerald-50/75 dark:bg-emerald-500/10" />
                    <svg viewBox="0 0 100 100" className="relative h-full w-full -rotate-90" role="img" aria-label={t('Protection score meter', 'Meter skor proteksi')}>
                      <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(28, 28, 28,0.07)" strokeWidth="7" className="dark:stroke-white/10" />
                      {typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) ? (
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#00C16A" strokeWidth="7" strokeLinecap="round"
                          strokeDasharray={263.89}
                          strokeDashoffset={263.89 * (1 - Math.max(0, Math.min(100, currentUser.trustScore)) / 100)}
                          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
                        />
                      ) : (
                        <circle
                          cx="50" cy="50" r="42" fill="none" stroke="#00C16A" strokeWidth="7" strokeLinecap="round"
                          strokeDasharray={263.89}
                          strokeDashoffset={263.89 * (latestPolicy ? 0.15 : 0.65)}
                          className="transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none"
                        />
                      )}
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      {typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) ? (
                        <>
                          <span className="text-[1.85rem] font-black leading-none tracking-tight text-slate-900 dark:text-white tabular-nums">
                            {Math.round(Math.max(0, Math.min(100, currentUser.trustScore)))}
                          </span>
                          <span className="mt-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">/ 100</span>
                        </>
                      ) : (
                        <ShieldCheck size={34} className="text-emerald-600 dark:text-emerald-400" />
                      )}
                    </div>
                  </div>

                  <h4 className="mt-3.5 text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore)
                      ? (currentUser.trustScore >= 80
                          ? t('You are well protected', 'Kamu terlindungi dengan baik')
                          : currentUser.trustScore >= 50
                            ? t('Good start — strengthen coverage', 'Perlindungan baik — bisa ditingkatkan')
                            : t('Build your protection shield', 'Mulai bangun perisai proteksi'))
                      : (latestPolicy ? t('Your protection is active', 'Proteksi kamu aktif') : t('Protect what matters most', 'Lindungi aset berhargamu'))}
                  </h4>
                  <p className="mt-1 max-w-[18rem] text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {latestPolicy
                      ? t('All active policy documents & claim tools are ready in one tap.', 'Seluruh e-Polis aktif dan layanan klaim siap Anda buka kapan saja.')
                      : t('Choose vehicle, travel, or personal protection with instant OJK pricing.', 'Pilih proteksi kendaraan, perjalanan, atau diri dengan tarif resmi OJK.')}
                  </p>

                  {latestPolicy && coverageLabels.length > 0 && (
                    <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                      {coverageLabels.map(label => (
                        <span key={label} className="rounded-full border border-slate-200/80 dark:border-white/10 bg-slate-50 dark:bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                          {label}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* AVG Signature Full-Pill Primary CTA */}
                  <button
                    type="button"
                    onClick={() => navigate(latestPolicy ? 'history' : 'products')}
                    className="mt-4 inline-flex w-full min-h-12 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#00C46C] to-[#2B8040] px-6 text-sm font-semibold text-white shadow-[0_12px_24px_-10px_rgba(0,168,89,0.42)] hover:brightness-105 active:scale-[0.98] transition-[filter,transform]"
                  >
                    <span>{latestPolicy ? t('View My Policies', 'Lihat Riwayat Polis') : t('Explore Protection Plans', 'Mulai Proteksi Sekarang')}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </section>

              {/* My Protection — 3 metrics */}
              {latestPolicy && (
                <div>
                  <SectionLabel>{t('My Protection', 'Proteksi Saya')}</SectionLabel>
                  <ClayCard padding="md" variant="default">
                    <div className="grid grid-cols-3 gap-3">
                      <StatCard label={t('Total Premium', 'Total Premi')} value={formatIDRCompact(totalPremium)} sub={t('all policies', 'semua polis')} />
                      <StatCard label={t('Active', 'Aktif')} value={customerPolicies.length} sub={t('policies', 'polis')} />
                      <StatCard label={t('Days Left', 'Sisa Hari')} value={homeDaysLeft} sub={homeRenewalDate ?? t('no date yet', 'belum ada')} progress={(homeDaysLeft / 365) * 100} />
                    </div>
                  </ClayCard>
                </div>
              )}

              {/* Renewal — retention circle */}
              {topRenewal && (() => {
                const src = customerPolicies.find(p => p.id === topRenewal.orderId);
                const label = lang === Language.EN ? TIER_LABEL_EN[topRenewal.tier] : TIER_LABEL_ID[topRenewal.tier];
                const when = topRenewal.daysLeft < 0
                  ? t(`Expired ${formatEndDate(topRenewal.endDate)}`, `Kedaluwarsa ${formatEndDate(topRenewal.endDate)}`)
                  : lang === Language.EN
                    ? `${topRenewal.daysLeft} days left · until ${formatEndDate(topRenewal.endDate, 'EN')}`
                    : `${topRenewal.daysLeft} hari lagi · s.d. ${formatEndDate(topRenewal.endDate)}`;
                return (
                  <div>
                    <SectionLabel>{t('Renewal', 'Perpanjangan')}</SectionLabel>
                    <div className="rounded-2xl border bg-white dark:bg-ds-card2 p-4 shadow-xs" style={{ borderColor: `${TIER_COLOR[topRenewal.tier]}55` }}>
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-2xs font-semibold" style={{ color: TIER_COLOR[topRenewal.tier] }}>{label}</span>
                          <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{topRenewal.productName}</p>
                          <p className="text-xs text-ds-ink3 mt-0.5">{when}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (!src) return;
                            parkRenewalPrefill({ order_number: src.order_number, product_name: src.product_name, vehicle: src.vehicle_details });
                            navigate('buy-car');
                          }}
                          className="flex-shrink-0 rounded-full bg-[#00A859] hover:bg-[#2B8040] px-4 py-2.5 text-xs font-semibold text-white active:scale-95 transition-transform cursor-pointer"
                        >
                          {t('Renew', 'Perpanjang')}
                        </button>
                      </div>
                      {renewalQueue.length > 1 && (
                        <p className="text-2xs text-ds-ink3 mt-2 mb-0">
                          {t(`${renewalQueue.length - 1} more policy expiring soon`, `${renewalQueue.length - 1} polis lain mendekati jatuh tempo`)}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* AVG-Style 2×2 Crisp White Protection Modules */}
              <div>
                <SectionLabel>{t('Protection Modules', 'Layanan Utama')}</SectionLabel>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    {
                      id: 'buy',
                      label: t('Buy Protection', 'Beli Proteksi'),
                      sub: buySub,
                      iconId: 'product' as const,
                      tint: 'bg-emerald-50 dark:bg-emerald-500/15',
                      onClick: () => navigate('products'),
                    },
                    {
                      id: 'claim',
                      label: t('File a Claim', 'Ajukan Klaim'),
                      sub: t('Photo upload & tracking', 'Foto & pantau cepat'),
                      iconId: 'claims' as const,
                      tint: 'bg-rose-50 dark:bg-rose-500/15',
                      onClick: () => navigate('claim'),
                    },
                    {
                      id: 'history',
                      label: t('My Policies', 'Polis Saya'),
                      sub: customerPolicies.length > 0 ? t(`${customerPolicies.length} policies`, `${customerPolicies.length} polis tersimpan`) : t('e-Policy & receipts', 'e-Polis & kwitansi'),
                      iconId: 'policy' as const,
                      tint: 'bg-ds-card2',
                      onClick: () => navigate('history'),
                    },
                    {
                      id: 'pathy',
                      label: t('Ask Pathy AI', 'Tanya Pathy AI'),
                      sub: t('24/7 policy assistant', 'Asisten polis 24/7'),
                      iconId: 'pathy' as const,
                      tint: 'bg-emerald-50 dark:bg-emerald-500/15',
                      onClick: openPathy,
                    },
                  ].map(mod => {
                    const Icon = moduleIcon(mod.iconId);
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={mod.onClick}
                        className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 p-4 text-left shadow-[0_6px_20px_-12px_rgba(28, 28, 28,0.1)] hover:border-emerald-400/60 active:scale-[0.97] transition-[border-color,transform] flex flex-col gap-2.5"
                      >
                        <span className={`grid h-11 w-11 place-items-center rounded-2xl ${mod.tint}`}>
                          <Icon size={26} />
                        </span>
                        <div>
                          <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-tight">{mod.label}</p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">{mod.sub}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Pathy AI card */}
              <AICard
                message={latestPolicy
                  ? t(
                      `Hi ${currentUser?.name?.split(' ')[0]}, your ${latestPolicy.product_name} is active. File a claim anytime by uploading incident photos.`,
                      `Halo ${currentUser?.name?.split(' ')[0]}, polis ${latestPolicy.product_name} kamu aktif. Lapor klaim kapan saja dengan mengunggah foto kejadian.`
                    )
                  : t(
                      'Apply for motor, travel, or property protection online and track claims from one place.',
                      'Ajukan proteksi kendaraan, perjalanan, atau barang secara online dan pantau klaim dari satu tempat.'
                    )}
                suggestion={latestPolicy && !travelSoon ? { label: t('Add baggage delay coverage', 'Tambah proteksi bagasi'), onClick: () => navigate('buy-travel') } : undefined}
                cta={{ label: t('Chat with Pathy', 'Chat dengan Pathy'), onClick: openPathy }}
              />

              {/* Referral card — "Ajak Teman" (v1: share + attribution) */}
              <ReferralCard
                referralCode={currentUser?.nodeId ?? currentUser?.agent_code}
                customerName={currentUser?.name?.split(' ')[0]}
              />

              {/* Featured for you (hidden while Travel is "Segera hadir") */}
              {!travelSoon && (
              <div>
                <SectionLabel>{t('Featured for You', 'Pilihan Untukmu')}</SectionLabel>
                <FeaturedCard
                  eyebrow={t('Travel', 'Perjalanan')}
                  title={t('Travel Protected Everywhere', 'Terlindungi di Mana Saja')}
                  subtitle={t('Global coverage from Rp 45k/trip', 'Proteksi global mulai Rp 45rb/trip')}
                  cta={{ label: t('Get Covered', 'Lindungi Sekarang'), onClick: () => navigate('buy-travel') }}
                  illustration={<Plane size={120} className="text-white/15 rotate-12" strokeWidth={1.2} />}
                />
              </div>
              )}

              {/* Recent Activity */}
              {(customerPolicies.length > 0 || customerClaims.length > 0) && (
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-xs font-semibold text-ds-ink3">{t('Recent Activity', 'Aktivitas Terbaru')}</p>
                    <button onClick={() => navigate('history')} className="text-xs font-semibold text-ds-green">{t('All', 'Semua')}</button>
                  </div>
                  <div className="sp-glass rounded-2xl overflow-hidden">
                    {customerPolicies.slice(0, 2).map((p, i) => (
                      <div key={p.id} className={`flex items-center gap-3 px-4 py-3 ${i < customerPolicies.slice(0, 2).length - 1 || customerClaims.length > 0 ? 'border-b border-ds-border' : ''}`}>
                        <div className="w-10 h-10 rounded-xl bg-ds-green-tint flex items-center justify-center flex-shrink-0">
                          <ModuleIcon id="policy" size={30} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-ds-ink truncate">{p.product_name}</p>
                          <p className="text-2xs text-ds-ink3">{new Date(p.created_at ?? '').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        </div>
                        <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full ${p.status === 'ISSUED' ? 'bg-ds-green-tint text-ds-green' : 'bg-ds-amber-lt text-ds-amber'}`}>
                          {p.status}
                        </span>
                      </div>
                    ))}
                    {customerClaims.slice(0, 1).map((c) => (
                      <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                        <div className="w-10 h-10 rounded-xl bg-ds-red-lt flex items-center justify-center flex-shrink-0">
                          <ModuleIcon id="claims" size={30} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-bold text-ds-ink truncate">{t('Claim', 'Klaim')} #{c.claim_number ?? c.id.slice(0, 8)}</p>
                          <p className="text-2xs text-ds-ink3">{new Date(c.created_at ?? '').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}</p>
                        </div>
                        <span className="text-2xs font-semibold px-2 py-0.5 rounded-full bg-ds-red-lt text-ds-red">{c.status}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
        );
      }

      case 'products':
        return (
          <PageTransition>
            <div className="space-y-5 pb-32 pt-2">
              {/* Header */}
              <div>
                <p className="text-xs font-semibold text-ds-ink3 mb-1">{t('Protection Centre', 'Pusat Proteksi')}</p>
                <h2 className="text-2xl font-bold tracking-tight text-ds-ink">
                  {t('Choose Your', 'Pilih')} <span className="text-ds-green">{t('Protection', 'Proteksi')}</span>
                </h2>
              </div>

              {/* AI recommendation strip (only while Travel is sold) */}
              {!travelSoon && (
              <div className="flex items-center gap-3 px-4 py-3 rounded-2xl bg-ds-green-tint">
                <ModuleIcon id="pathy" size={28} className="flex-shrink-0" />
                <p className="text-xs font-semibold text-ds-green flex-1">{t('Pathy recommends: add Travel protection — fits your profile', 'Pathy rekomendasikan: tambah proteksi Travel — sesuai profilmu')}</p>
                <button onClick={() => navigate('buy-travel')} className="flex-shrink-0">
                  <ArrowRight size={14} className="text-ds-green" />
                </button>
              </div>
              )}

              {/* Product cards */}
              <div className="grid grid-cols-1 gap-3.5">
                {(products ?? []).filter(p => p?.id).map((p, pIdx) => (
                  <div
                    key={p.id}
                    onClick={() => p.active && navigate(`buy-${p.id}`)}
                    style={{ animationDelay: `${pIdx * 60}ms` }}
                    className={`group relative sp-glass rounded-3xl p-4 pl-5 flex items-center gap-4 transition-[transform,box-shadow] duration-200 overflow-hidden animate-fade-in ${p.active ? 'cursor-pointer hover:-translate-y-0.5 hover:shadow-ds-md active:scale-[0.99]' : 'opacity-40 grayscale pointer-events-none'}`}
                  >
                    {/* left color rail — product identity */}
                    <div className={`absolute left-0 top-3 bottom-3 w-1.5 rounded-r-full ${p.bg ?? 'bg-ds-card2'} opacity-80`} />
                    {/* subtle watermark */}
                    <div className={`absolute -right-4 -bottom-6 opacity-[0.05] group-hover:opacity-[0.09] transition-opacity duration-300 ${p.color ?? 'text-ds-ink3'}`}>
                      {p.icon && React.createElement(p.icon, { size: 104, strokeWidth: 1.4 })}
                    </div>
                    {/* icon tile */}
                    <div className={`relative z-10 w-14 h-14 rounded-2xl flex items-center justify-center flex-shrink-0 ${p.bg ?? 'bg-ds-card2'} ${p.color ?? 'text-ds-ink3'} shadow-ds-sm ring-1 ring-black/5 transition-shadow duration-200`}>
                      {p.icon && React.createElement(p.icon, { size: 26, strokeWidth: 2 })}
                    </div>
                    <div className="flex-1 min-w-0 relative z-10">
                      <div className="flex items-center gap-2 mb-1">
                        <h4 className="font-bold text-[0.95rem] text-ds-ink tracking-tight">{p.title}</h4>
                        {PRODUCT_CODE_BY_ID[p.id] && isProductComingSoon(productAvailability, PRODUCT_CODE_BY_ID[p.id])
                          ? <ComingSoonPill />
                          : p.tech && <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-ds-green-tint text-ds-green">{p.tech}</span>}
                      </div>
                      <p className="text-xs text-ds-ink2 leading-relaxed line-clamp-2">{p.desc}</p>
                    </div>
                    {p.active && (
                      <div className="relative z-10 w-9 h-9 rounded-full bg-ds-green text-ds-on-green flex items-center justify-center flex-shrink-0 shadow-ds-green group-hover:translate-x-0.5 transition-transform duration-200">
                        <ArrowRight size={15} />
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Products announced, no buy flow yet */}
              <UpcomingProductsList config={productAvailability} exclude={['HEALTH']} title={t('Coming soon', 'Segera hadir')} />
            </div>
          </PageTransition>
        );

      case 'claim':
        return (
          <PageTransition>
            <div className="pb-32">
              {/* Pre-claim hero */}
              <HeroCard variant="navy" className="mb-4">
                <p className="text-2xs font-semibold text-white/70 mb-1">{t('Claim Assistant', 'Asisten Klaim')}</p>
                <h3 className="text-lg font-bold text-white mb-1">{t('File a Claim', 'Lapor Klaim')}</h3>
                <p className="text-[12px] text-white/75 leading-snug">{t('Upload incident photos and track claim review progress step by step.', 'Unggah foto kejadian dan pantau proses peninjauan klaim langkah demi langkah.')}</p>
              </HeroCard>
              <ClaimManager onComplete={() => navigate('home')} lang={lang} currentUser={currentUser} />
            </div>
          </PageTransition>
        );

      case 'history': {
        const totalValue = customerPolicies.reduce((s, p) => s + (p.total_premium ?? 0), 0);
        const activePolicies = customerPolicies.filter(p => p.status === 'ISSUED');
        const pendingClaims = customerClaims.filter(c => c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW');
        const policyStatusMap: Record<string,{label:string;cls:string}> = {
          SUBMITTED:    { label: t('Pending Review','Menunggu Review'), cls: 'bg-ds-amber-lt text-ds-amber' },
          UNDER_REVIEW: { label: t('Under Review','Sedang Dikaji'),    cls: 'bg-ds-blue-lt text-ds-blue' },
          APPROVED:     { label: t('Approved','Disetujui'),             cls: 'bg-ds-blue-lt text-ds-blue' },
          ISSUED:       { label: t('Active','Polis Aktif'),             cls: 'bg-ds-green-tint text-ds-green' },
          REJECTED:     { label: t('Rejected','Ditolak'),               cls: 'bg-ds-red-lt text-ds-red' },
          CANCELLED:    { label: t('Cancelled','Dibatalkan'),           cls: 'bg-ds-card2 text-ds-ink3' },
        };
        const claimStatusMap: Record<string,{label:string;cls:string}> = {
          SUBMITTED:    { label: t('Submitted','Diajukan'),       cls: 'bg-ds-amber-lt text-ds-amber' },
          UNDER_REVIEW: { label: t('Under Review','Sedang Dikaji'),cls: 'bg-ds-blue-lt text-ds-blue' },
          APPROVED:     { label: t('Approved','Disetujui'),       cls: 'bg-ds-green-tint text-ds-green' },
          REJECTED:     { label: t('Rejected','Ditolak'),         cls: 'bg-ds-red-lt text-ds-red' },
          PAID:         { label: t('Paid','Dibayarkan'),          cls: 'bg-ds-purple-lt text-ds-purple' },
        };
        return (
          <PageTransition>
            <div className="space-y-5 pb-32 pt-2">
              {/* Summary hero */}
              <HeroCard>
                <p className="text-xs font-semibold text-white/80 mb-3">{t('My Protection Wallet', 'Dompet Proteksi Saya')}</p>
                <div className="flex gap-6">
                  <div>
                    <p className="text-2xs text-white/70">{t('Total Premium', 'Total Premi')}</p>
                    <p className="text-xl font-bold text-white tabular-nums">{formatIDR(totalValue)}</p>
                  </div>
                  <div className="w-px bg-white/15" />
                  <div>
                    <p className="text-2xs text-white/70">{t('Active', 'Aktif')}</p>
                    <p className="text-xl font-bold text-ds-green-on-dark tabular-nums">{activePolicies.length}</p>
                  </div>
                  <div className="w-px bg-white/15" />
                  <div>
                    <p className="text-2xs text-white/70">{t('Pending', 'Proses')}</p>
                    <p className="text-xl font-bold tabular-nums" style={{ color: '#F5B942' }}>{pendingClaims.length}</p>
                  </div>
                </div>
              </HeroCard>

              {/* Protection score — consistent with the home dashboard */}
              <section className="relative overflow-hidden rounded-3xl border border-emerald-500/15 bg-gradient-to-r from-[#0B4539] to-[#08785A] p-4 text-white shadow-[0_12px_32px_rgba(3,72,53,0.14)]">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/15 bg-white/10">
                    <ModuleIcon id="security" size={38} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-2xs font-semibold text-emerald-100/85">{t('Protection score','Skor proteksi')}</p>
                    <p className="mt-0.5 text-sm font-bold">{typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) ? (currentUser.trustScore >= 80 ? t('Strong account score','Skor akun kuat') : currentUser.trustScore >= 50 ? t('Room to improve','Masih bisa ditingkatkan') : t('Build your protection profile','Lengkapi profil proteksi')) : t('Score not available','Skor belum tersedia')}</p>
                    <p className="mt-0.5 text-[11px] text-white/75">{t('Account score · not a measure of policy benefits','Skor akun · bukan ukuran manfaat polis')}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold leading-none tabular-nums">{typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) ? Math.round(Math.max(0,Math.min(100,currentUser.trustScore))) : '—'}</p>
                    <p className="mt-1 text-2xs font-semibold text-white/70">/ 100</p>
                  </div>
                </div>
                {typeof currentUser?.trustScore === 'number' && Number.isFinite(currentUser.trustScore) && <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-emerald-300 transition-[width] duration-1000 ease-out motion-reduce:transition-none" style={{width:`${Math.max(0,Math.min(100,currentUser.trustScore))}%`}} /></div>}
              </section>

              {/* Policies */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-ds-ink3 flex items-center gap-1.5">
                    <ModuleIcon id="policy" size={20} />
                    {t('My Policies', 'Polis Saya')}
                  </p>
                  <button
                    type="button"
                    onClick={() => loadCustomerData()}
                    aria-label={t('Refresh', 'Muat Ulang')}
                    className="w-9 h-9 rounded-full bg-ds-card2 flex items-center justify-center active:scale-90 transition-transform"
                  >
                    <RefreshCw size={14} className={`text-ds-ink3 ${refreshing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
                {!initialLoaded ? (
                  <SkeletonList rows={2} />
                ) : customerPolicies.length === 0 ? (
                  <div className="p-8 bg-ds-card rounded-2xl border border-dashed border-ds-border flex flex-col items-center text-center gap-3">
                    <EmptyStateSearch size={100} />
                    <p className="text-ds-ink2 text-sm font-semibold">{t('No policies yet.', 'Belum ada polis.')}</p>
                    <button onClick={() => navigate('products')} className="px-5 py-2 bg-ds-green text-ds-on-green rounded-xl font-semibold text-xs shadow-ds-green active:scale-95 transition-transform">
                      {t('Browse Plans', 'Lihat Paket')}
                    </button>
                  </div>
                ) : customerPolicies.map((p, i) => {
                  const pDesc: Record<string,string> = {
                    SUBMITTED:'Menunggu konfirmasi penanggung', UNDER_REVIEW:'Sedang dikaji oleh penanggung',
                    APPROVED:'Disetujui — menunggu penerbitan polis', ISSUED:'Polis aktif & berlaku',
                    REJECTED:'Pengajuan ditolak oleh penanggung', CANCELLED:'Pengajuan dibatalkan',
                  };
                  const meta = policyStatusMap[p.status] ?? { label: p.status, cls: 'bg-ds-card2 text-ds-ink3' };
                  return (
                    <div key={i} onClick={() => setSelectedOrder(p)} className="sp-glass rounded-2xl p-4 flex items-center justify-between cursor-pointer active:scale-[0.98] transition-transform">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-ds-green-tint flex items-center justify-center flex-shrink-0">
                          <ModuleIcon id={p.vehicle_type === 'CAR' ? 'car_protection' : 'policy'} size={32} />
                        </div>
                        <div>
                          <p className="text-sm font-bold text-ds-ink">{p.policy_number ?? p.order_number ?? p.id.slice(0,8).toUpperCase()}</p>
                          <p className="text-xs text-ds-ink3">{p.product_code}{p.end_date ? ` · ${t('Exp','Exp')} ${new Date(p.end_date).toLocaleDateString('id-ID')}` : ''}</p>
                          {pDesc[p.status] && <p className="text-2xs text-ds-ink3 mt-0.5">{pDesc[p.status]}</p>}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-sm font-bold text-ds-green tabular-nums">{formatIDR(p.total_premium)}</p>
                        <span className={`text-2xs font-semibold px-2 py-0.5 rounded-full mt-1 inline-block ${meta.cls}`}>{meta.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Claims */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-ds-ink3 flex items-center gap-1.5">
                  <AlertCircle size={12} className="text-ds-red" />
                  {t('My Claims', 'Klaim Saya')}
                </p>
                {customerClaims.length === 0 ? (
                  <div className="p-8 bg-ds-card rounded-2xl border border-dashed border-ds-border flex flex-col items-center text-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-ds-red-lt flex items-center justify-center">
                      <AlertCircle size={22} className="text-ds-red" />
                    </div>
                    <p className="text-ds-ink2 text-sm font-bold">{t('No claims submitted.', 'Belum ada klaim.')}</p>
                  </div>
                ) : customerClaims.map((c, i) => {
                  const cmeta = claimStatusMap[c.status] ?? { label: c.status, cls: 'bg-ds-card2 text-ds-ink2' };
                  return (
                    <div key={i} className="sp-glass rounded-2xl p-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-ds-red-lt flex items-center justify-center flex-shrink-0">
                            <AlertCircle size={18} className="text-ds-red" />
                          </div>
                          <div>
                            <p className="text-sm font-black text-ds-ink">{c.policy_number ?? c.claim_number ?? t('Claim','Klaim')}</p>
                            <p className="text-xs text-ds-ink3">{new Date(c.created_at ?? '').toLocaleDateString('id-ID')} · {c.location}</p>
                          </div>
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className="text-sm font-black text-ds-red">{formatIDR(c.amount_estimated ?? 0)}</p>
                          <span className={`text-2xs font-black px-2 py-0.5 rounded-full mt-1 inline-block ${cmeta.cls}`}>{cmeta.label}</span>
                        </div>
                      </div>
                      {/* Moment-of-truth stepper: the customer sees the claim MOVE. */}
                      <ClaimTimeline status={c.status} createdAt={c.created_at} updatedAt={c.updated_at} lang={lang} />
                    </div>
                  );
                })}
              </div>
            </div>
          </PageTransition>
        );
      }

      case 'profile':
        return (
          <PageTransition>
            <UserProfile currentUser={currentUser} lang={lang} onLogout={onLogout} />
          </PageTransition>
        );

      case 'contact':
        return (
          <PageTransition>
            <ContactPage lang={lang} />
          </PageTransition>
        );

      case 'bot':
        return <HealthChat onBack={() => navigate('home')} lang={lang} />;

      case 'buy-car':
        return <CarInsuranceWizard onComplete={() => { loadCustomerData(); navigate('home'); }} currentUser={currentUser} lang={lang} />;
      case 'buy-travel':
        return <TravelInsuranceWizard onComplete={() => { loadCustomerData(); navigate('home'); }} currentUser={currentUser} lang={lang} />;
      case 'buy-pa':
        return <PAInsuranceWizard onComplete={() => { loadCustomerData(); navigate('home'); }} currentUser={currentUser} lang={lang} />;
      case 'buy-mpar':
        return <MPARInsuranceWizard onComplete={() => { loadCustomerData(); navigate('home'); }} currentUser={currentUser} lang={lang} />;
      case 'buy-health-ind':
        return <HealthChat onBack={() => navigate('home')} lang={lang} />;

      default:
        if (activePage.startsWith('buy-custom_')) {
          const productId = activePage.replace('buy-', '');
          return <CustomInsuranceWizard onComplete={() => { loadCustomerData(); navigate('home'); }} currentUser={currentUser} lang={lang} productId={productId} />;
        }
        return null;
    }
  };

  return (
    <div className="sp-modern-app min-h-screen bg-[#F7F9FB] dark:bg-ds-dk-bg text-ds-ink transition-colors duration-300 font-sora">
      <div aria-hidden className="sp-ambient" />
      {showOnboarding && (
        <OnboardingFlow role="CUSTOMER" lang={lang === Language.EN ? 'EN' : 'ID'} onComplete={() => setShowOnboarding(false)} />
      )}

      {!isFullscreen && (
        <PortalHeader
          portalLabel={t('Customer', 'Nasabah')}
          userName={currentUser?.name ?? 'Nasabah'}
          userCode={currentUser?.nodeId ?? 'SP-USER'}
          unreadCount={unreadCount}
          onBellClick={() => setShowNotifications(true)}
          darkMode={darkMode}
          onToggleDark={() => setDarkMode(!darkMode)}
          onAvatarClick={() => navigate('profile')}
          labels={{
            notifications: t('Notifications', 'Notifikasi'),
            theme: t('Toggle theme', 'Ganti tema'),
            profile: t('Profile', 'Profil'),
          }}
        />
      )}

      {/* Main content */}
      <main
        ref={scrollRef}
        className={isFullscreen ? 'relative z-10 h-screen overflow-y-auto' : 'relative z-10 pb-28 px-5 min-h-screen overflow-y-auto no-scrollbar'}
        style={!isFullscreen ? { paddingTop: 'calc(4.75rem + env(safe-area-inset-top, 0px))' } : undefined}
      >
        <div className={isFullscreen ? '' : 'max-w-2xl mx-auto'}>
          {!isFullscreen && (
            <div className="mb-3">
              <PromoBanner />
            </div>
          )}
          {dataLoadError && (
            <div role="alert" aria-live="polite" className="mb-4 rounded-2xl border border-ds-amber/30 bg-ds-amber/10 p-4">
              <p className="text-sm font-bold text-ds-ink">{t('Some information could not be refreshed.', 'Sebagian informasi belum berhasil dimuat.')}</p>
              <p className="mt-1 text-xs text-ds-ink3">{t('Your available information remains visible. Try refreshing to check again.', 'Informasi yang tersedia tetap ditampilkan. Coba muat ulang untuk memeriksa kembali.')}</p>
              <button type="button" onClick={() => void loadCustomerData()} disabled={refreshing} className="mt-3 min-h-10 rounded-xl bg-ds-green px-4 py-2 text-xs font-black text-ds-on-green disabled:opacity-50">
                {refreshing ? t('Refreshing…', 'Memuat ulang…') : t('Refresh data', 'Muat ulang data')}
              </button>
            </div>
          )}
          {!isFullscreen && (
            <PlatformBroadcastBanner target="customer" wrapperClassName="pb-2" />
          )}
          <Suspense fallback={<WizardLoader />}>
            <div key={activePage} className="sp-page-enter">
              {renderContent()}
            </div>
          </Suspense>
        </div>
      </main>

      {!isFullscreen && (
        <PortalTabBar
          tabs={TABS.map(tab => ({ ...tab, label: lang === Language.EN ? tab.labelEn : tab.labelId }))}
          activeId={activeTab}
          onSelect={handleTabSelect}
          modernIcons
        />
      )}

      {/* Floating Pathy assistant */}
      {!isFullscreen && (
        <PathyChat
          lang={lang}
          currentUser={{ name: currentUser.name, id: currentUser.id, role: currentUser.role }}
          hideLauncher
        />
      )}

      {/* Notification drawer */}
      {showNotifications && (
        <NotificationDrawer
          userId={currentUser?.id}
          lang={lang}
          onClose={() => { setShowNotifications(false); refreshNotifications(); }}
          onNavigate={navigate}
        />
      )}

      {/* Order detail sheet */}
      {selectedOrder && (
        <OrderDetailSheet
          order={selectedOrder}
          lang={lang}
          onClose={() => setSelectedOrder(null)}
          onCancelled={() => { setSelectedOrder(null); loadCustomerData(); }}
          onResubmit={(page) => { setSelectedOrder(null); navigate(page); }}
        />
      )}
    </div>
  );
};

export default CustomerPortal;
