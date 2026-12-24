// Admin Portal 2.0 — Dashboard: pusat komando bisnis, bukan papan KPI.
//
// Reinvented visual language (hero editorial overview, financial
// intelligence charts, business growth insights, activity feed) over the
// SAME data path as before: buildDashboardModel() (dashboardData.ts) and
// adminStats/claims/withdrawals/tierPending/notifications, all already
// fetched by AdminPortal. No new gateway calls, no invented numbers —
// `topAgents` was already in AdminStats and unused here; `notifications` is
// newly passed down from AdminPortal's existing poll, nothing new fetched.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from 'recharts';
import {
  ArrowDownRight, ArrowUpRight, ChevronRight, RefreshCw, CheckCircle2,
  Eye, EyeOff, Download, Search, X,
} from 'lucide-react';
import { getAllOrders } from '../../services/orders';
import type { AdminStats, OnlineUsersResult, SpAdminNotification } from '../../services/supabaseService';
import type { SpClaim, SpPolicyOrder, Withdrawal } from '../../services/dbTypes';
import { formatIDR } from '../car-wizard/WizardUI';
import { formatIDRCompact } from '../../src/i18n';
import { buildDashboardModel, groupProducts, type DashboardTask } from './dashboardData';
import { adminNotifMeta, adminNotifTimeAgo } from './notifMeta';
import { avgClaimTatHours, oldestOpenClaimHours, renewalRiskCount, conversion7d } from '../../services/adminMetrics';
import {
  ADMIN_HIDE_AMOUNTS_KEY,
  buildDashboardSnapshotCsv,
  maskCurrencyDisplay,
} from '../../services/adminSecurity';
import SlaTimer from '../shared/SlaTimer';
import DnaActionTiles, { type DnaActionTile } from '../shared/dna/DnaActionTiles';
import { SpHeaderArt } from '../shared/dna/SpGlyph';
import ModuleIcon from '../shared/ModuleIcon';
import {
  AdminStyles, AdminCountUp, AdminSkeletonHero, AdminSkeletonKpiRow,
  AdminAgePill, AdminLiveDot, AdminRangeToggle, AdminSegmentedTabs,
  AdminFocusBar, AdminSidePanel, AdminSparkline,
  triggerAdminRipple, useAdminToast,
  currentShift, shiftGreeting,
} from './dashboard/ui';
import AdminTodayActions from './dashboard/AdminTodayActions';

type TaskFilter = 'ALL' | DashboardTask['kind'];

function routeForAdminNotif(type?: string | null): string {
  const t = String(type ?? '').toUpperCase();
  if (t.includes('CLAIM')) return 'claims_admin';
  if (t.includes('WITHDRAWAL')) return 'withdrawals';
  if (t.includes('TIER')) return 'tier_promo';
  if (t.includes('B2B')) return 'b2b';
  if (t === 'NEW_AGENT') return 'agents';
  if (t === 'NEW_CUSTOMER') return 'user_mgmt';
  return 'policy_orders';
}

interface AdminDashboardProps {
  adminStats: AdminStats | null;
  claims: SpClaim[] | null;
  withdrawals: (Withdrawal & { agent_name?: string })[] | null;
  tierPending: number;
  onlineUsers: OnlineUsersResult | null;
  notifications?: SpAdminNotification[];
  currentUser: { name?: string; email?: string } | null;
  onNavigate: (tab: string) => void;
  /** v2.72.0 — tab yang boleh dibuka role ini. Kosong = semua (MASTER_ADMIN, tes). */
  allowedTabs?: ReadonlySet<string>;
  userRole?: string;
}

const STATUS_STYLE: Record<string, { label: string; className: string }> = {
  SUBMITTED:    { label: 'Diajukan',     className: 'bg-amber-500/10 text-amber-800 dark:text-amber-300 border-amber-500/20' },
  UNDER_REVIEW: { label: 'Ditinjau',     className: 'bg-teal-500/10 text-teal-800 dark:text-teal-300 border-teal-500/20' },
  APPROVED:     { label: 'Disetujui',    className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20' },
  ISSUED:       { label: 'Terbit',       className: 'bg-emerald-600/10 text-emerald-700 border-emerald-600/20' },
  REJECTED:     { label: 'Ditolak',      className: 'bg-rose-500/10 text-rose-700 dark:text-rose-200 border-rose-500/20' },
  CANCELLED:    { label: 'Dibatalkan',   className: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20' },
};

const TASK_META: Record<DashboardTask['kind'], { iconId: string; className: string; label: string }> = {
  order:      { iconId: 'policy_orders', className: 'bg-amber-500/10 text-amber-800 dark:text-amber-300',   label: 'Polis' },
  claim:      { iconId: 'claims_admin', className: 'bg-rose-500/10 text-rose-700 dark:text-rose-200',     label: 'Klaim' },
  withdrawal: { iconId: 'withdrawals', className: 'bg-teal-500/10 text-teal-800 dark:text-teal-300',     label: 'Penarikan' },
  tier:       { iconId: 'tier_promo', className: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300', label: 'Tier' },
};

// Palet produk: lime sebagai aksen pertama (sesuai brief, dipakai hemat),
// sisanya dari token semantik yang sudah ada — bukan palet baru.
const PRODUCT_COLORS = ['#076653', '#1F8F80', '#F59E0B', '#2E9B5F', '#737373'];

const DAY_MS = 86_400_000;

function withinDays(iso: string | undefined, days: number): boolean {
  if (!iso) return false;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) && t >= Date.now() - days * DAY_MS;
}

const idr = (n: number) => formatIDR(Math.round(n));

/* ──────────────────────────────────────────────────────────────────────────
   Custom chart tooltip — brand-consistent card with tiny slide-in animation.
   Replaces recharts' default white box. Works for Area (one series) and
   Pie (per-slice via payload.name).
────────────────────────────────────────────────────────────────────────── */
const AdmChartTooltip: React.FC<{
  active?: boolean;
  payload?: any[];
  label?: string;
  valueFormatter?: (n: number) => string;
  valueLabel?: string;
  suffix?: string;
  accent?: string;
  useLabelFromPayload?: boolean;
}> = ({ active, payload, label, valueFormatter, valueLabel, suffix, accent = '#076653', useLabelFromPayload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const entry = payload[0];
  const value = typeof entry.value === 'number' ? entry.value : 0;
  const displayValue = valueFormatter ? valueFormatter(value) : `${value}${suffix ?? ''}`;
  const displayLabel = useLabelFromPayload ? (entry.payload?.label ?? entry.name) : label;

  return (
    <div
      className="pointer-events-none rounded-xl bg-ds-card border border-ds-border shadow-[0_8px_24px_-12px_rgba(28,28,28,0.25)] px-3 py-2"
      style={{
        animation: 'adm-fade-up .18s cubic-bezier(.2,.8,.2,1) both',
        borderLeft: `3px solid ${accent}`,
      }}
    >
      {displayLabel && <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest leading-tight">{displayLabel}</p>}
      <p className="text-sm font-black tabular-nums mt-0.5" style={{ color: accent, fontVariantNumeric: 'tabular-nums' }}>
        {displayValue}
      </p>
      {valueLabel && <p className="text-2xs text-ds-ink3 mt-0.5">{valueLabel}</p>}
    </div>
  );
};
const dayLabel = (iso?: string) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return new Intl.DateTimeFormat('id-ID', { day: '2-digit', month: 'short' }).format(d);
};

const AdminDashboard: React.FC<AdminDashboardProps> = ({
  adminStats, claims, withdrawals, tierPending, onlineUsers, notifications, currentUser, onNavigate: navigateRaw,
  allowedTabs, userRole,
}) => {
  // v2.72.0 — Beranda per role: kartu, ubin dan tautan hanya untuk layar yang
  // boleh dibuka role ini. Dulu Keuangan melihat "Review Polis" dan admin
  // asuransi melihat "Penarikan", lalu klik berakhir di layar tanpa akses.
  const canOpen = (tab: string) => !allowedTabs || allowedTabs.has(tab);
  const onNavigate = (tab: string) => { if (canOpen(tab)) navigateRaw(tab); };
  const financeFirst = /^FINANCE/.test(String(userRole ?? ''));
  const toast = useAdminToast();
  const [orders, setOrders] = useState<SpPolicyOrder[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [range, setRange] = useState<30 | 90 | 365>(30);
  const [loading, setLoading] = useState(true);
  const [taskFilter, setTaskFilter] = useState<TaskFilter>('ALL');
  const [recentQuery, setRecentQuery] = useState('');
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try { return sessionStorage.getItem(ADMIN_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });

  const toggleHideAmounts = useCallback(() => {
    setHideAmounts(prev => {
      const next = !prev;
      try { sessionStorage.setItem(ADMIN_HIDE_AMOUNTS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const fmtMoney = useCallback(
    (n: number) => maskCurrencyDisplay(idr(n), hideAmounts),
    [hideAmounts],
  );
  const fmtMoneyCompact = useCallback(
    (n: number) => maskCurrencyDisplay(formatIDRCompact(n), hideAmounts),
    [hideAmounts],
  );

  const loadInFlight = useRef(false);
  const load = useCallback(async (silent = false) => {
    if (loadInFlight.current) return;
    loadInFlight.current = true;
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const rows = await getAllOrders(500, true);
      setOrders(rows);
      setUpdatedAt(new Date());
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat pesanan.');
    } finally {
      if (!silent) setLoading(false);
      loadInFlight.current = false;
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const model = useMemo(() => buildDashboardModel({
    orders: orders ?? [],
    claims: claims ?? [],
    withdrawals: withdrawals ?? [],
    tierPending,
    activeAgents: adminStats?.activeAgents ?? 0,
  }), [orders, claims, withdrawals, tierPending, adminStats?.activeAgents]);

  const scopedOrders = useMemo(
    () => (orders ?? []).filter(o => withinDays(o.created_at, range)),
    [orders, range],
  );
  const products = useMemo(() => groupProducts(scopedOrders), [scopedOrders]);
  const productTotal = products.reduce((n, p) => n + p.count, 0);
  const pieData = useMemo(
    () => products.map((p, i) => ({ ...p, fill: PRODUCT_COLORS[i % PRODUCT_COLORS.length] })),
    [products],
  );

  const handleExportSnapshot = useCallback(() => {
    const rows = scopedOrders;
    if (!rows.length) {
      toast.info(`Belum ada pesanan pada rentang ${range} hari terakhir untuk diekspor.`);
      return;
    }
    const csv = buildDashboardSnapshotCsv(rows);
    const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `surepath-admin-ringkasan-${range}h-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Snapshot ${rows.length} pesanan berhasil diekspor.`);
  }, [scopedOrders, range, toast]);

  const now = useMemo(() => updatedAt ?? new Date(), [updatedAt]);
  const monthName = new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(now);
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const firstWeekday = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7; // Senin = 0
  const renewalByDay = new Map(model.renewals.map(r => [r.day, r.count]));

  const deltaBadge = (value: number | null) => {
    if (value === null) return <span className="text-2xs font-bold text-neutral-400">—</span>;
    const good = value >= 0;
    const Icon = value >= 0 ? ArrowUpRight : ArrowDownRight;
    return (
      <span className={`inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-2xs font-semibold ${
        good
          ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
          : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300'
      }`}>
        <Icon size={11} /> {Math.abs(value)}%
      </span>
    );
  };

  // Per-day series for secondary KPI inline sparklines (last 7 days). Pure
  // derivation from the already-fetched arrays — no new fetches.
  const sevenDaySeries = useMemo(() => {
    const dayKey = (iso: string | null | undefined) => {
      if (!iso) return '';
      const d = new Date(iso);
      return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    };
    const days: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * DAY_MS);
      days.push(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
    }
    const bucket = (items: { created_at?: string | null }[]) => {
      const counts: Record<string, number> = Object.fromEntries(days.map(k => [k, 0]));
      for (const it of items) {
        const k = dayKey(it.created_at);
        if (k in counts) counts[k]++;
      }
      return days.map(k => counts[k]);
    };
    return {
      orders: bucket(orders ?? []),
      claims: bucket(claims ?? []),
      withdrawals: bucket(withdrawals ?? []),
    };
  }, [orders, claims, withdrawals]);

  const secondaryStats = [
    { label: 'Total Pesanan', value: String(model.totals.orders), iconId: 'policy_orders', sub: `${model.totals.pendingOrders} perlu keputusan`, tab: 'policy_orders', series: sevenDaySeries.orders },
    { label: 'Klaim Menunggu', value: String(model.totals.pendingClaims), iconId: 'claims_admin', sub: `${claims?.length ?? 0} klaim total`, tab: 'claims_admin', series: sevenDaySeries.claims },
    { label: 'Penarikan Pending', value: String(model.totals.pendingWithdrawals), iconId: 'withdrawals', sub: fmtMoneyCompact(model.totals.withdrawalAmount), tab: 'withdrawals', series: sevenDaySeries.withdrawals },
    { label: 'Mitra Aktif', value: String(model.totals.activeAgents), iconId: 'agents', sub: `${model.totals.tierPending} tier menunggu`, tab: 'agents', series: undefined as number[] | undefined },
  ].filter(k => canOpen(k.tab));

  // Aksi cepat — ubin perisai DNA (v2.34.0). Navigasi Admin tetap ikon garis
  // (IconStyleProvider "line"); perisai hanya di deretan aksi Beranda.
  // iconId lama dipakai sebagai managedId agar unggahan Icon Manager berlaku.
  const allQuickActions: DnaActionTile[] = [
    { id: 'approvals',    label: 'Review Polis',  glyph: 'tinjau',   tint: 'forest', managedId: 'approvals',    count: model.totals.pendingOrders,      onClick: () => onNavigate('approvals') },
    { id: 'claims_admin', label: 'Antrean Klaim', glyph: 'klaim',    tint: 'leaf',   managedId: 'claims_admin', count: model.totals.pendingClaims,      onClick: () => onNavigate('claims_admin') },
    { id: 'withdrawals',  label: 'Penarikan',     glyph: 'tarik',    tint: 'gold',   managedId: 'withdrawals',  count: model.totals.pendingWithdrawals, onClick: () => onNavigate('withdrawals') },
    { id: 'financial',    label: 'Keuangan',      glyph: 'keuangan', tint: 'gold',   managedId: 'financial',    onClick: () => onNavigate('financial') },
    { id: 'user_mgmt',    label: 'Pengguna',      glyph: 'klien',    tint: 'leaf',   managedId: 'user_mgmt',    onClick: () => onNavigate('user_mgmt') },
    { id: 'activity_log', label: 'Audit Log',     glyph: 'audit',    tint: 'forest', managedId: 'activity_log', onClick: () => onNavigate('activity_log') },
  ];
  const quickActions = allQuickActions.filter(a => canOpen(a.id));

  // Mitra terbaik: adminStats.topAgents sudah dihitung server-side (getAdminStats)
  // dan sebelumnya tidak dipakai di mana pun pada dashboard — bukan data baru.
  const topAgents = (adminStats?.topAgents ?? []).slice(0, 5);

  const recentNotifications = (notifications ?? []).slice(0, 6);

  const shift = currentShift(now);
  const greeting = shiftGreeting(shift);
  const firstName = (currentUser?.name ?? currentUser?.email ?? 'Admin').split(' ')[0];

  // ── Contextual shift copy — what matters right now ──────────────────────
  // Morning: overnight pile. Midday: today's pace. Evening: tomorrow prep.
  // Numbers are already in `model` / props, not fetched here.
  const urgentApprovals = (orders ?? []).filter(o =>
    (o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW') &&
    o.created_at && Date.now() - new Date(o.created_at).getTime() > 24 * DAY_MS / 24
  ).length;
  const bigWithdrawals = (withdrawals ?? []).filter(w =>
    (w.status === 'PENDING_L1' || w.status === 'PENDING_L2' || w.status === 'PENDING_L3')
    && (w.amount ?? 0) >= 25_000_000
  ).length;

  const shiftLine = shift === 'morning'
    ? (urgentApprovals > 0
        ? `${urgentApprovals} approval menumpuk sejak semalam. Mulai dari antrean review untuk membuka hari.`
        : 'Antrean bersih. Gunakan pagi ini untuk tinjauan tier dan rekonsiliasi.')
    : shift === 'midday'
      ? `${model.totals.pendingOrders} ajuan menunggu${bigWithdrawals > 0 ? `, ${bigWithdrawals} penarikan ≥25jt perlu keputusan Anda` : ''}.`
      : `Rangkum hari ini: ${model.totals.orders} pesanan, ${fmtMoney(model.totals.issuedPremium)} premi. Persiapkan antrean besok.`;

  // ── Hero skeleton while the initial orders fetch is in-flight ───────────
  // The props (adminStats, claims, withdrawals) can still be null on first
  // render; show the full skeleton stack instead of a half-populated hero.
  const bootLoading = loading && !orders;

  // ── Smart task sort — age weighted by amount for Tugas Saya queue ───────
  // Old sort was pure age; a Rp 10jt withdrawal at 2h beats a Rp 500k at 5h.
  // `model.tasks` already carries amount + ageDays, so we re-rank here only.
  const smartTasks = useMemo(() => {
    const score = (t: DashboardTask) => t.ageDays * 0.6 + Math.min(10, (t.amount ?? 0) / 1_000_000) * 0.4;
    return model.tasks.slice().sort((a, b) => score(b) - score(a));
  }, [model.tasks]);

  const filteredTasks = useMemo(
    () => (taskFilter === 'ALL' ? smartTasks : smartTasks.filter(t => t.kind === taskFilter)),
    [smartTasks, taskFilter],
  );

  const taskFilterOptions = useMemo(() => {
    const counts = {
      ALL: smartTasks.length,
      order: smartTasks.filter(t => t.kind === 'order').length,
      claim: smartTasks.filter(t => t.kind === 'claim').length,
      withdrawal: smartTasks.filter(t => t.kind === 'withdrawal').length,
      tier: smartTasks.filter(t => t.kind === 'tier').length,
    };
    return [
      { id: 'ALL' as const, label: 'Semua', count: counts.ALL },
      { id: 'order' as const, label: 'Polis', count: counts.order },
      { id: 'claim' as const, label: 'Klaim', count: counts.claim },
      { id: 'withdrawal' as const, label: 'Tarik', count: counts.withdrawal },
      { id: 'tier' as const, label: 'Tier', count: counts.tier },
    ].filter(opt => opt.id === 'ALL' || opt.count > 0);
  }, [smartTasks]);

  const filteredRecent = useMemo(() => {
    const q = recentQuery.trim().toLowerCase();
    if (!q) return model.recent;
    return (orders ?? [])
      .filter(o =>
        (o.client_name ?? '').toLowerCase().includes(q) ||
        (o.order_number ?? '').toLowerCase().includes(q) ||
        (o.product_name ?? o.product_code ?? '').toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [model.recent, orders, recentQuery]);

  // ── Calendar side panel — opens on day click ────────────────────────────
  // Uses the same `end_date` field dashboardData.renewalDays groups by,
  // so the dot count and the panel list stay in sync by construction.
  const [calendarDay, setCalendarDay] = useState<number | null>(null);
  const expiringOnDay = useMemo(() => {
    if (calendarDay === null) return [];
    return (orders ?? []).filter(o => {
      if (o.status !== 'ISSUED' || !o.end_date) return false;
      const d = new Date(o.end_date);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === calendarDay;
    });
  }, [calendarDay, orders, now]);

  return (
    <div className="space-y-6 animate-fade-in">
      <AdminStyles />

      {/* Sticky focus bar — only mounts when there are urgent approvals
          waiting > 24h; dismissible per session so it never nags once an
          operator has acknowledged it. */}
      {urgentApprovals > 0 && canOpen('approvals') && (
        <AdminFocusBar
          message={`${urgentApprovals} approval sudah menunggu lebih dari 24 jam${bigWithdrawals > 0 ? `, ${bigWithdrawals} penarikan ≥25jt butuh keputusan` : ''}.`}
          actionLabel="Buka antrean"
          onAction={() => onNavigate('approvals')}
        />
      )}

      {bootLoading ? (
        <>
          <AdminSkeletonHero />
          <AdminSkeletonKpiRow count={2} />
          <AdminSkeletonKpiRow />
        </>
      ) : (
      <>
      {/* Perlu tindakan hari ini — antrean yang menunggu keputusan, di atas segalanya (v2.48.0) */}
      <AdminTodayActions
        pendingOrders={model.totals.pendingOrders}
        pendingClaims={model.totals.pendingClaims}
        pendingWithdrawals={model.totals.pendingWithdrawals}
        tierPending={model.totals.tierPending}
        lateOrders={urgentApprovals}
        allowedTabs={allowedTabs}
        role={userRole}
        onNavigate={onNavigate}
      />

      {/* ── Executive overview: satu hero editorial, bukan 4 kartu kembar ── */}
      {/* Kepala DNA "Jalur Perlindungan" (v2.34.0): gradasi hutan, cahaya
          daun dan Garis Jalur yang sama dengan Apps Mitra. */}
      <section className="sp-dna sp-dna-hero p-6 text-white sm:p-7">
        <div aria-hidden="true" className="sp-dna-hero__layers">
          <SpHeaderArt />
        </div>
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 flex-1">
            <p className="text-2xs font-black uppercase tracking-[0.24em] text-ds-admin-lime">
              {greeting}, {firstName}
            </p>
            {/* Contextual shift line — tells the operator what to work on
                first, instead of generic "Premi Diterbitkan" above a figure. */}
            <p className="mt-2 max-w-[560px] text-sm font-semibold text-white/85 sm:text-[15px]">
              {shiftLine}
            </p>
            <p className="mt-5 text-2xs font-bold uppercase tracking-widest text-white/60">Premi Diterbitkan</p>
            <p className="sp-dna-num mt-1 text-4xl sm:text-5xl">
              {hideAmounts
                ? 'Rp ••••••••'
                : <AdminCountUp value={model.totals.issuedPremium} format={idr} />}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {deltaBadge(model.deltas.premium)}
              <span className="text-xs text-white/70">vs 30 hari sebelumnya</span>
              <span className="text-white/30">·</span>
              <AdminLiveDot updatedAt={updatedAt} />
              {onlineUsers && onlineUsers.total > 0 && (
                <span className="text-2xs text-white/50">· {onlineUsers.total} online</span>
              )}
            </div>
          </div>

          {/* Sparkline tren 6 bulan — recharts, data sama dengan model.months */}
          <div className="flex w-full flex-col gap-2 lg:w-[280px]">
            <div className="flex items-center justify-between text-2xs font-semibold text-white/70">
              <span>Tren premi 6 bulan</span>
              <div className="flex items-center gap-1.5">
                <img
                  src="/art/agent/hero-policy.svg"
                  alt=""
                  aria-hidden="true"
                  width={26}
                  height={26}
                  className="pointer-events-none select-none opacity-90"
                />
                <ModuleIcon id="analytics" size={20} />
              </div>
            </div>
            <div className="h-16 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={model.months} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
                  <defs>
                    <linearGradient id="heroSparkline" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#8DC63F" stopOpacity={0.38} />
                      <stop offset="100%" stopColor="#8DC63F" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="premium"
                    stroke="#8DC63F"
                    strokeWidth={2.2}
                    fill="url(#heroSparkline)"
                    isAnimationActive
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
            <div className="flex items-center justify-between text-2xs font-semibold text-white/55">
              <span>{model.months[0]?.label}</span>
              <span>{model.months[model.months.length - 1]?.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <AdminRangeToggle
              ariaLabel="Rentang data"
              value={range}
              onChange={v => setRange(v)}
              options={[
                { value: 30, label: '30 hari' },
                { value: 90, label: '90 hari' },
                { value: 365, label: '1 tahun' },
              ]}
            />
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); toggleHideAmounts(); }}
              aria-label={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              title={hideAmounts ? 'Tampilkan nominal (mode presentasi nonaktif)' : 'Sembunyikan nominal (mode presentasi)'}
              aria-pressed={hideAmounts}
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm transition-colors hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              {hideAmounts ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); handleExportSnapshot(); }}
              aria-label="Ekspor snapshot CSV"
              title={`Ekspor CSV (${range} hari terakhir)`}
              className="adm-ripple adm-press flex h-9 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 text-2xs font-black uppercase tracking-widest text-white backdrop-blur-sm transition-colors hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              <Download size={13} />
              <span className="hidden sm:inline">CSV</span>
            </button>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); void load(); }}
              aria-label="Muat ulang dashboard"
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm transition-colors hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </section>

      {/* ── Aksi cepat: ubin perisai DNA ── */}
      <DnaActionTiles items={quickActions} ariaLabel="Aksi cepat dashboard" />
      </>
      )}

      {loadError && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3">
          <p className="text-xs font-bold text-rose-700 dark:text-rose-200">Dashboard gagal memuat pesanan: {loadError}</p>
          <button onClick={() => void load()} className="text-2xs font-black uppercase tracking-widest text-rose-700 dark:text-rose-200 hover:text-rose-700">
            Coba lagi
          </button>
        </div>
      )}

      {(orders?.length ?? 0) >= 500 && (
        <div role="status" className="rounded-2xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs font-medium text-amber-800 dark:text-amber-200">
          Dashboard memakai maksimal 500 order terbaru untuk tren dan ekspor. Buka Daftar Polis untuk menelusuri data lainnya.
        </div>
      )}

      {/* ── Operational intelligence: apa yang butuh perhatian sekarang ── */}
      <div className="sp-stagger-cards grid gap-4 md:grid-cols-2">
        {canOpen('approvals') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('approvals'); }}
          className="adm-ripple adm-press group relative overflow-hidden rounded-3xl p-5 text-left text-white shadow-ds-md hover:-translate-y-0.5 hover:shadow-ds-lg"
          style={{
            background: 'linear-gradient(120deg, var(--ds-admin-forest), var(--ds-admin-emerald))',
            ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.28)',
          }}
        >
          <p className="text-xs font-semibold text-ds-admin-lime-tint">Perlu keputusan</p>
          <p className="mt-2 text-3xl font-bold leading-none tabular-nums">{model.totals.pendingOrders}</p>
          <p className="mt-2 max-w-[240px] text-xs text-white/80">
            Pesanan menunggu review. Setiap hari tunggu menunda penerbitan polis.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-white">
            Buka antrean <ChevronRight size={13} className="transition-transform group-hover:translate-x-1" />
          </span>
        </button>
        )}

        {canOpen('withdrawals') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('withdrawals'); }}
          className={`${financeFirst ? 'order-first ' : ''}adm-ripple adm-press group relative overflow-hidden rounded-3xl border border-ds-border p-5 text-left shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-amber-400/50`}
          style={{ background: 'linear-gradient(120deg, var(--ds-admin-warm-white), #ffffff)' }}
        >
          <p className="text-xs font-semibold text-amber-800 dark:text-amber-300">Penarikan mitra</p>
          <p className="mt-2 text-3xl font-bold leading-none text-ds-ink tabular-nums">{model.totals.pendingWithdrawals}</p>
          <p className="mt-2 max-w-[260px] text-xs text-ds-ink3">
            Menunggu persetujuan berlapis, total {fmtMoney(model.totals.withdrawalAmount)}.
          </p>
          <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-amber-700">
            Tinjau penarikan <ChevronRight size={13} className="transition-transform group-hover:translate-x-1" />
          </span>
        </button>
        )}
      </div>

      {/* Statistik sekunder: kompak, dengan sparkline tren 7-hari sebagai
          rhythm indicator. Sparkline ditampilkan hanya di metric yang punya
          data per-hari — Mitra Aktif tidak punya breakdown harian jadi
          tetap tanpa sparkline, sehingga grid tetap konsisten tanpa
          placeholder bohongan. */}
      <div className="sp-stagger-cards grid grid-cols-2 gap-4 xl:grid-cols-4">
        {secondaryStats.map(kpi => {
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate(kpi.tab); }}
              className="adm-ripple adm-press rounded-3xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-sm transition-[transform,box-shadow,border-color] hover:-translate-y-0.5 hover:shadow-ds-md hover:border-ds-green/40"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                  <ModuleIcon id={kpi.iconId} size={30} />
                </span>
                {kpi.series && kpi.series.some(v => v > 0) && (
                  <AdminSparkline data={kpi.series} width={64} height={22} stroke="#076653" className="mt-1" />
                )}
              </div>
              <p className="mt-3 text-xs font-semibold text-ds-ink3">{kpi.label}</p>
              <p className="mt-1 text-xl font-bold tracking-tight text-ds-ink tabular-nums" style={{ fontVariantNumeric: 'tabular-nums' }}>{kpi.value}</p>
              <p className="mt-1 text-2xs font-medium text-ds-ink3">{kpi.sub}</p>
            </button>
          );
        })}
      </div>

      {/* Service quality (roadmap #9/#10): clickable cards routing straight
          to the queue each metric tracks. */}
      <div className="sp-stagger-cards grid grid-cols-2 gap-4 xl:grid-cols-4">
        {canOpen('claims_admin') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('claims_admin'); }}
          className="adm-ripple adm-press rounded-3xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-ds-green/40"
        >
          <p className="text-xs font-semibold text-ds-ink3">Rata-rata TAT Klaim Dibayar</p>
          <p className="mt-1 text-xl font-bold tracking-tight text-ds-ink tabular-nums">
            {(() => { const h = avgClaimTatHours(claims ?? []); return h === null ? '—' : h >= 48 ? `${(h / 24).toFixed(1)} hari` : `${Math.round(h)} jam`; })()}
          </p>
          <p className="mt-1 text-2xs font-medium text-ds-ink3">diajukan → dibayar</p>
        </button>
        )}
        {canOpen('claims_admin') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('claims_admin'); }}
          className="adm-ripple adm-press rounded-3xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-ds-green/40"
        >
          <p className="text-xs font-semibold text-ds-ink3">Klaim Tertua Menunggu</p>
          <div className="mt-1.5">
            {(() => { const h = oldestOpenClaimHours(claims ?? []); return h === null
              ? <span className="text-xl font-bold tracking-tight text-ds-ink">—</span>
              : <SlaTimer hours={h} targetHours={24} />; })()}
          </div>
          <p className="mt-1 text-2xs font-medium text-ds-ink3">SLA review 24 jam</p>
        </button>
        )}
        {canOpen('policy_orders') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('policy_orders'); }}
          className="adm-ripple adm-press rounded-3xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-ds-green/40"
        >
          <p className="text-xs font-semibold text-ds-ink3">Risiko Perpanjangan</p>
          <p className="mt-1 text-xl font-bold tracking-tight text-ds-ink tabular-nums">{renewalRiskCount(orders ?? [])}</p>
          <p className="mt-1 text-2xs font-medium text-ds-ink3">polis ≤7 hari / kedaluwarsa</p>
        </button>
        )}
        {canOpen('analytics') && (
        <button
          type="button"
          onClick={(e) => { triggerAdminRipple(e); onNavigate('analytics'); }}
          className="adm-ripple adm-press rounded-3xl border border-ds-border bg-ds-card p-4 text-left shadow-ds-sm hover:-translate-y-0.5 hover:shadow-ds-md hover:border-ds-green/40"
        >
          <p className="text-xs font-semibold text-ds-ink3">Konversi 7 Hari</p>
          <p className="mt-1 text-xl font-bold tracking-tight text-ds-ink tabular-nums">
            {(() => { const c = conversion7d(orders ?? []); return c === null ? '—' : `${Math.round(c * 100)}%`; })()}
          </p>
          <p className="mt-1 text-2xs font-medium text-ds-ink3">pesanan → diterbitkan</p>
        </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="space-y-5 xl:col-span-8">

          {/* Financial intelligence: tren premi + komposisi produk, recharts interaktif */}
          <section className="rounded-[1.75rem] border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black tracking-tight text-ds-ink">Financial Intelligence</h2>
                <p className="text-2xs text-ds-ink3">Tren premi & komposisi produk — {range} hari terakhir</p>
              </div>
              {canOpen('financial') && (
              <button onClick={() => onNavigate('financial')} className="text-2xs font-black uppercase tracking-widest text-ds-admin-forest hover:underline">
                Laporan
              </button>
              )}
            </div>

            <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_200px]">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={model.months} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <defs>
                      <linearGradient id="premiumTrend" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#076653" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#076653" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      cursor={{ stroke: '#076653', strokeOpacity: 0.3, strokeWidth: 1, strokeDasharray: '3 3' }}
                      content={(props: any) => <AdmChartTooltip {...props} valueFormatter={idr} valueLabel="Premi" accent="#076653" />}
                    />
                    <Area
                      type="monotone"
                      dataKey="premium"
                      stroke="#076653"
                      strokeWidth={2.5}
                      fill="url(#premiumTrend)"
                      dot={{ r: 3, fill: '#076653', strokeWidth: 0 }}
                      activeDot={{ r: 5, fill: '#076653', stroke: '#fff', strokeWidth: 2 }}
                      isAnimationActive
                      animationDuration={900}
                      animationEasing="ease-out"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              <div className="flex flex-col items-center gap-3">
                <div className="relative h-36 w-36">
                  {pieData.length > 0 && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                      <span className="text-xl font-black tracking-tight tabular-nums text-ds-ink" style={{ fontVariantNumeric: 'tabular-nums' }}>{productTotal}</span>
                      <span className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Pesanan</span>
                    </div>
                  )}
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData.length ? pieData : [{ key: 'empty', label: 'Belum ada data', count: 1, fill: '#E5E7EB' }]}
                        dataKey="count"
                        nameKey="label"
                        innerRadius={42}
                        outerRadius={64}
                        paddingAngle={2}
                        isAnimationActive
                        animationDuration={900}
                        animationBegin={120}
                        animationEasing="ease-out"
                      >
                        {(pieData.length ? pieData : [{ key: 'empty', fill: '#E5E7EB' }]).map(p => (
                          <Cell key={p.key} fill={p.fill} stroke="none" />
                        ))}
                      </Pie>
                      {pieData.length > 0 && (
                        <Tooltip
                          content={(props: any) => <AdmChartTooltip {...props} suffix=" pesanan" accent="#076653" useLabelFromPayload />}
                        />
                      )}
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-full space-y-1.5">
                  {products.length === 0 && <p className="text-center text-2xs text-ds-ink3">Belum ada data.</p>}
                  {pieData.map(p => (
                    <div key={p.key} className="flex items-center gap-2 text-2xs">
                      <span className="h-2 w-2 flex-shrink-0 rounded-full" style={{ background: p.fill }} />
                      <span className="min-w-0 flex-1 truncate font-semibold text-ds-ink2">{p.label}</span>
                      <span className="font-black text-ds-ink">{p.count}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Pesanan terbaru */}
          <section className="rounded-[1.75rem] border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black tracking-tight text-ds-ink">Pesanan Terbaru</h2>
                <p className="text-2xs text-ds-ink3">{productTotal} pesanan pada {range} hari terakhir</p>
              </div>
              <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
                <div className="relative flex-1 sm:w-48 max-w-xs">
                  <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
                  <input
                    value={recentQuery}
                    onChange={e => setRecentQuery(e.target.value)}
                    placeholder="Cari nasabah / nomor…"
                    aria-label="Cari pesanan terbaru"
                    className="w-full rounded-xl border border-ds-border bg-ds-card2 pl-8 pr-7 py-1.5 text-xs text-ds-ink placeholder-ds-ink3 focus:outline-none focus:border-ds-admin-forest"
                  />
                  {recentQuery && (
                    <button
                      type="button"
                      onClick={() => setRecentQuery('')}
                      aria-label="Hapus pencarian pesanan"
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-ds-ink3 hover:text-ds-ink"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); onNavigate('policy_orders'); }}
                  className="adm-ripple adm-press rounded-lg px-2 py-1 text-2xs font-black uppercase tracking-widest text-ds-admin-forest hover:bg-ds-admin-lime-tint/60 whitespace-nowrap"
                >
                  Lihat semua
                </button>
              </div>
            </div>

            <div className="mt-4 min-w-0">
              {loading && !orders ? (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map(i => <div key={i} className="h-10 animate-pulse rounded-xl bg-ds-card2" />)}
                </div>
              ) : filteredRecent.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ds-border py-10">
                  <ModuleIcon id="policy_orders" size={36} />
                  <p className="mt-2 text-xs font-bold text-ds-ink2">
                    {recentQuery ? 'Tidak ada pesanan yang cocok' : 'Belum ada pesanan'}
                  </p>
                  <p className="text-2xs text-ds-ink3">
                    {recentQuery ? 'Coba kata kunci nasabah atau nomor lain.' : 'Pesanan dari agen akan muncul di sini.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="adm-table w-full min-w-[560px] text-left">
                    <thead>
                      <tr className="text-2xs uppercase tracking-wider text-ds-ink3">
                        <th className="pb-2 font-black">Nasabah</th>
                        <th className="pb-2 font-black">Nomor</th>
                        <th className="pb-2 text-right font-black">Premi</th>
                        <th className="pb-2 text-right font-black">Status</th>
                        <th className="pb-2 text-right font-black">Tanggal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-ds-border">
                      {filteredRecent.map(o => {
                        const st = STATUS_STYLE[o.status] ?? STATUS_STYLE.SUBMITTED;
                        const ageMs = o.created_at ? Date.now() - new Date(o.created_at).getTime() : 0;
                        const ageHours = ageMs / 3_600_000;
                        // Overdue flag: anything still pending > 24h.
                        const overdue = (o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW') && ageHours > 24;
                        return (
                          <tr
                            key={o.id}
                            onClick={() => onNavigate('policy_orders')}
                            className="cursor-pointer text-xs transition-colors hover:bg-ds-card2"
                          >
                            <td className="py-2.5 pr-3 pl-3">
                              <p className="truncate font-bold text-ds-ink">{o.client_name ?? '—'}</p>
                              <p className="truncate text-2xs text-ds-ink3">{o.product_name ?? o.product_code ?? '—'}</p>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-2xs text-ds-ink2">{o.order_number ?? '—'}</td>
                            <td className="py-2.5 pr-3 text-right font-bold text-ds-ink tabular-nums" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoneyCompact(o.total_premium ?? 0)}</td>
                            <td className="py-2.5 pr-3 text-right">
                              <span className="inline-flex items-center gap-1.5 justify-end">
                                {overdue && <AdminAgePill hours={ageHours} />}
                                <span className={`inline-flex rounded-full border px-2 py-0.5 text-2xs font-black ${st.className}`}>{st.label}</span>
                              </span>
                            </td>
                            <td className="py-2.5 text-right text-2xs text-ds-ink3">{dayLabel(o.created_at)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Business growth insights: mitra terbaik — data nyata dari getAdminStats */}
          <section className="rounded-[1.75rem] border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-black tracking-tight text-ds-ink">Mitra Terbaik</h2>
                <p className="text-2xs text-ds-ink3">Berdasarkan premi yang dihasilkan</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                <ModuleIcon id="tier_promo" size={30} />
              </span>
            </div>

            <div className="mt-4 space-y-2">
              {topAgents.length === 0 ? (
                <p className="py-6 text-center text-2xs text-ds-ink3">Belum ada data performa mitra.</p>
              ) : topAgents.map((a, i) => (
                <button
                  key={a.agent_id}
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); onNavigate('agents'); }}
                  className="adm-ripple adm-press flex w-full items-center gap-3 rounded-2xl border border-transparent px-2 py-2 text-left transition-colors hover:border-ds-border hover:bg-ds-card2"
                >
                  <span className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full bg-ds-admin-forest text-2xs font-black text-white">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="truncate text-xs font-bold text-ds-ink">{a.name}</span>
                    <span className="block text-2xs text-ds-ink3">{a.orders} pesanan</span>
                  </span>
                  <span className="flex-shrink-0 text-xs font-black text-ds-ink tabular-nums">{fmtMoneyCompact(a.premium)}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        <div className="space-y-5 xl:col-span-4">

          {/* Activity intelligence: notifikasi platform, clickable ke modul terkait */}
          <section className="rounded-[1.75rem] border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-sm font-black tracking-tight text-ds-ink">Aktivitas Terbaru</h2>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                <ModuleIcon id="notifications" size={30} />
              </span>
            </div>
            <div className="mt-3 space-y-1">
              {recentNotifications.length === 0 ? (
                <p className="py-6 text-center text-2xs text-ds-ink3">Belum ada aktivitas.</p>
              ) : recentNotifications.map(n => {
                const meta = adminNotifMeta(n.type);
                const targetTab = routeForAdminNotif(n.type);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); onNavigate(targetTab); }}
                    className="adm-ripple adm-press group flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-ds-card2"
                  >
                    <span className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg bg-ds-card2 ${meta.cls}`}>
                      <ModuleIcon id={meta.iconId} size={24} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-bold text-ds-ink">{n.title}</span>
                      <span className="block text-2xs text-ds-ink3">{adminNotifTimeAgo(n.created_at)}</span>
                    </span>
                    <ChevronRight size={13} className="mt-1.5 flex-shrink-0 text-ds-ink3 opacity-0 transition-[opacity,transform] group-hover:opacity-100 group-hover:translate-x-0.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* Kalender jatuh tempo */}
          <section className="rounded-3xl border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-ds-ink">Jatuh Tempo</h2>
                <p className="text-2xs capitalize text-ds-ink3">{monthName}</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                <ModuleIcon id="renewal" size={30} />
              </span>
            </div>

            <div className="mt-4 grid grid-cols-7 gap-1 text-center">
              {['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'].map(d => (
                <span key={d} className="pb-1 text-2xs font-semibold text-ds-ink3">{d}</span>
              ))}
              {Array.from({ length: firstWeekday }).map((_, i) => <span key={`pad-${i}`} />)}
              {Array.from({ length: daysInMonth }).map((_, i) => {
                const day = i + 1;
                const count = renewalByDay.get(day) ?? 0;
                const isToday = day === now.getDate();
                const clickable = count > 0;
                return (
                  <button
                    key={day}
                    type="button"
                    disabled={!clickable}
                    onClick={(e) => { if (clickable) { triggerAdminRipple(e); setCalendarDay(day); } }}
                    className={`relative adm-press flex h-8 items-center justify-center rounded-lg text-2xs font-semibold tabular-nums transition-colors ${
                      isToday ? 'bg-ds-admin-forest text-white' : count > 0 ? 'adm-ripple bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 cursor-pointer' : 'text-ds-ink2 cursor-default'
                    }`}
                    title={count > 0 ? `${count} polis berakhir — klik untuk detail` : undefined}
                  >
                    {day}
                    {count > 0 && !isToday && (
                      <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-amber-500" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="mt-4 flex items-center justify-between rounded-2xl bg-ds-card2 px-3 py-2.5">
              <div>
                <p className="text-lg font-bold leading-none text-ds-ink tabular-nums">{model.renewalCount}</p>
                <p className="text-2xs text-ds-ink3">polis berakhir bulan ini</p>
              </div>
              <button
                type="button"
                onClick={(e) => { triggerAdminRipple(e); onNavigate('policy_orders'); }}
                className="adm-ripple adm-press rounded-lg px-2 py-1 text-xs font-semibold text-ds-admin-forest hover:bg-ds-admin-lime-tint/60"
              >
                Lihat
              </button>
            </div>
          </section>

          {/* Tugas saya */}
          <section className="rounded-3xl border border-ds-border bg-ds-card p-5 shadow-ds-sm">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-ds-ink">Tugas Saya</h2>
                <p className="text-2xs text-ds-ink3">Diprioritaskan berdasarkan umur & nominal</p>
              </div>
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ds-admin-lime-tint text-ds-admin-forest">
                <ModuleIcon id="approvals" size={30} />
              </span>
            </div>

            {taskFilterOptions.length > 1 && (
              <div className="mt-3">
                <AdminSegmentedTabs<TaskFilter>
                  layoutId="adm-dash-task-tabs"
                  ariaLabel="Filter jenis tugas"
                  value={taskFilter}
                  onChange={setTaskFilter}
                  options={taskFilterOptions}
                  className="w-full"
                />
              </div>
            )}

            <div className="mt-4 space-y-2">
              {filteredTasks.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-ds-border py-8">
                  <CheckCircle2 size={28} className="text-ds-admin-forest" />
                  <p className="mt-2 text-xs font-bold text-ds-ink2">Tidak ada tugas menunggu</p>
                  <p className="text-2xs text-ds-ink3">Semua antrean bersih.</p>
                </div>
              ) : filteredTasks.map(task => {
                const meta = TASK_META[task.kind];
                const hours = Math.max(1, Math.round((task.ageDays ?? 0) * 24));
                return (
                  <div
                    key={task.id}
                    className="group flex w-full items-center gap-3 rounded-2xl border border-transparent px-2 py-2 transition-colors hover:border-ds-border hover:bg-ds-card2"
                  >
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); onNavigate(task.tab); }}
                      className="adm-ripple adm-press flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left"
                    >
                      <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${meta.className}`}>
                        <ModuleIcon id={meta.iconId} size={28} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-ds-ink">{task.title}</span>
                          <span className="flex-shrink-0 rounded-full bg-ds-card2 px-1.5 py-0.5 text-2xs font-black uppercase tracking-wider text-ds-ink3">{meta.label}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-2xs text-ds-ink3">
                          <span className="truncate">{task.subtitle}</span>
                          {task.amount ? <span className="flex-shrink-0 tabular-nums">· {fmtMoneyCompact(task.amount)}</span> : null}
                        </span>
                      </span>
                    </button>
                    <AdminAgePill hours={hours} />
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); onNavigate(task.tab); }}
                      aria-label="Buka"
                      className="adm-press p-1 rounded text-ds-ink3 hover:text-ds-admin-forest hover:bg-ds-admin-lime-tint transition-colors"
                    >
                      <ChevronRight size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Calendar day side panel — opens when the operator clicks a day
          with expiring policies. Lists the policies that expire that day. */}
      <AdminSidePanel
        open={calendarDay !== null}
        onClose={() => setCalendarDay(null)}
        title={calendarDay !== null ? `Polis berakhir — ${calendarDay} ${new Intl.DateTimeFormat('id-ID', { month: 'long' }).format(now)}` : ''}
        subtitle={`${expiringOnDay.length} polis · total ${fmtMoney(expiringOnDay.reduce((s, o) => s + (o.total_premium ?? 0), 0))}`}
      >
        {expiringOnDay.length === 0 ? (
          <p className="text-xs text-ds-ink3 text-center py-8">Tidak ada polis yang berakhir hari ini.</p>
        ) : (
          <div className="space-y-2">
            {expiringOnDay.map(o => {
              const st = STATUS_STYLE[o.status] ?? STATUS_STYLE.SUBMITTED;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={(e) => { triggerAdminRipple(e); setCalendarDay(null); onNavigate('policy_orders'); }}
                  className="adm-ripple adm-press w-full flex items-center justify-between gap-3 rounded-xl border border-ds-border bg-ds-card2/60 p-3 text-left transition-colors hover:border-ds-admin-forest/40 hover:bg-ds-admin-lime-tint/40"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-ds-ink truncate">{o.client_name ?? '—'}</p>
                    <p className="text-2xs text-ds-ink3 truncate">
                      <span className="font-mono">{o.order_number ?? '—'}</span> · {o.product_name ?? o.product_code ?? '—'}
                    </p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="font-black text-sm text-ds-ink tabular-nums" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtMoneyCompact(o.total_premium ?? 0)}</p>
                    <span className={`mt-1 inline-flex rounded-full border px-2 py-0.5 text-2xs font-black ${st.className}`}>{st.label}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </AdminSidePanel>
    </div>
  );
};

export default AdminDashboard;
