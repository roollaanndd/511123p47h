// Admin Portal 2.0 — Command Dashboard: ringkasan bisnis level MASTER_ADMIN.
//
// Sebelumnya layar ini hanya menampilkan 4 KPI generik + daftar tombol tanpa
// aksi (lihat git blame) — jauh di bawah kualitas AdminDashboard.tsx (dibangun
// di PR #332). Rebuild ini memakai bahasa visual yang sama (hero editorial
// ALTITUDE, grafik recharts interaktif, panel data nyata, stagger transition)
// tapi dengan sudut pandang pemilik platform: kesehatan bisnis menyeluruh,
// keputusan tertunda yang paling berisiko, dan postur keamanan — bukan
// sekadar duplikat AdminDashboard.
//
// Semua angka berasal dari sumber data nyata yang sudah ada:
//   - getAdminStats() / getAllOrders()  → services/orders.ts
//   - getAllClaims()                    → services/claims.ts
//   - getAdminWithdrawals()             → services/wallet.ts
//   - getTierChangeRequests()           → services/wallet.ts
//   - getAdminNotifications()          → services/notifications.ts
//   - getOnlineUsers() / getSecurityStats() → services/website.ts
// buildDashboardModel()/groupProducts() (dashboardData.ts) menghitung tren,
// komposisi produk, dan antrean prioritas dari baris yang sama dipakai
// AdminDashboard — tidak ada multiplier atau angka "contoh".
//
// Admin (termasuk workspace MASTER_ADMIN) terang-saja (design.md §4) — tidak
// ada varian dark di sini.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip,
} from 'recharts';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, ClipboardCheck, Clock, Coins, FileText, LogIn, RefreshCw,
  ShieldAlert, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import { adminNotifMeta, adminNotifTimeAgo } from '../../notifMeta';
import { buildDashboardModel, groupProducts, type DashboardTask } from '../../dashboardData';
import {
  getAdminStats, getAllOrders, getAllClaims, getAdminWithdrawals, getTierChangeRequests,
  getAdminNotifications, getOnlineUsers, getSecurityStats,
  type AdminStats, type OnlineUsersResult, type SecurityStats, type SpAdminNotification,
} from '../../../../services/supabaseService';
import type { SpClaim, SpPolicyOrder, Withdrawal } from '../../../../services/dbTypes';
import { formatIDR } from '../../../car-wizard/WizardUI';
import { formatIDRCompact } from '../../../../src/i18n';
import ModuleIcon from '../../../shared/ModuleIcon';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

// Satu keluarga hijau logo + netral: grafik tenang, tidak warna-warni.
const PRODUCT_COLORS = ['#187038', '#5FA845', '#A6D65F', '#8C9A86', '#D4D9D1'];
const idr = (n: number) => formatIDR(Math.round(n));

const TASK_META: Record<DashboardTask['kind'], { iconId: string; className: string; label: string }> = {
  order:      { iconId: 'policy_orders', className: '', label: 'Polis' },
  claim:      { iconId: 'claims_admin', className: '', label: 'Klaim' },
  withdrawal: { iconId: 'withdrawals', className: '', label: 'Penarikan' },
  tier:       { iconId: 'tier_promo', className: '', label: 'Tier' },
};

export const CommandDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [orders, setOrders] = useState<SpPolicyOrder[] | null>(null);
  const [claims, setClaims] = useState<SpClaim[]>([]);
  const [withdrawals, setWithdrawals] = useState<(Withdrawal & { agent_name?: string })[]>([]);
  const [tierPending, setTierPending] = useState(0);
  const [notifications, setNotifications] = useState<SpAdminNotification[]>([]);
  const [onlineUsers, setOnlineUsers] = useState<OnlineUsersResult | null>(null);
  const [security, setSecurity] = useState<SecurityStats | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [range, setRange] = useState<30 | 90 | 365>(30);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const results = await Promise.allSettled([
        getAdminStats(),
        getAllOrders(500, true),
        getAllClaims(),
        getAdminWithdrawals(200, true),
        getTierChangeRequests('PENDING'),
        getAdminNotifications(),
        getOnlineUsers(),
        getSecurityStats(),
      ]);
      const [s, o, c, w, t, n, ou, sec] = results;
      if (s.status === 'fulfilled') setAdminStats(s.value);
      if (o.status === 'fulfilled') setOrders(o.value); else setLoadError(String((o as PromiseRejectedResult).reason?.message ?? 'Gagal memuat pesanan.'));
      if (c.status === 'fulfilled') setClaims(c.value);
      if (w.status === 'fulfilled') setWithdrawals(w.value);
      if (t.status === 'fulfilled') setTierPending(t.value.length);
      if (n.status === 'fulfilled') setNotifications(n.value);
      if (ou.status === 'fulfilled') setOnlineUsers(ou.value);
      if (sec.status === 'fulfilled') setSecurity(sec.value);
      setUpdatedAt(new Date());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const model = useMemo(() => buildDashboardModel({
    orders: orders ?? [],
    claims,
    withdrawals,
    tierPending,
    activeAgents: adminStats?.activeAgents ?? 0,
  }), [orders, claims, withdrawals, tierPending, adminStats?.activeAgents]);

  const DAY_MS = 86_400_000;
  const withinRange = useCallback((iso: string | undefined) => {
    if (!iso) return false;
    const t = new Date(iso).getTime();
    return Number.isFinite(t) && t >= Date.now() - range * DAY_MS;
  }, [range]);

  const scopedOrders = useMemo(() => (orders ?? []).filter(o => withinRange(o.created_at)), [orders, withinRange]);
  const products = useMemo(() => groupProducts(scopedOrders), [scopedOrders]);
  const pieData = useMemo(() => products.map((p, i) => ({ ...p, fill: PRODUCT_COLORS[i % PRODUCT_COLORS.length] })), [products]);

  const topAgents = (adminStats?.topAgents ?? []).slice(0, 5);
  const recentNotifications = notifications.slice(0, 6);
  const priorityTasks = model.tasks.slice(0, 5);

  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 11 ? 'Selamat pagi' : hour < 15 ? 'Selamat siang' : hour < 19 ? 'Selamat sore' : 'Selamat malam';
  const firstName = (currentUser?.name ?? currentUser?.email ?? 'Master Admin').split(' ')[0];

  // Lencana delta di atas pita hutan: latar kaca, teks terang (kontras ≥4.5:1 di #187038).
  const deltaBadge = (value: number | null) => {
    if (value === null) return <span className="text-[13px] text-white/60">—</span>;
    const good = value >= 0;
    const Icon = good ? ArrowUpRight : ArrowDownRight;
    return (
      <span className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[12.5px] font-semibold tabular-nums ${
        good ? 'bg-[#D9F0C2] text-[#11552A]' : 'bg-[#FFE3DA] text-[#9A2B12]'
      }`}>
        <Icon size={13} strokeWidth={2} /> {Math.abs(value)}%
      </span>
    );
  };

  const onlineByRole = Object.entries(onlineUsers?.byRole ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 5);

  const card = 'rounded-[14px] border border-[#EAEAEA] bg-white shadow-[0_1px_2px_rgba(16,24,16,0.04)]';
  const cardHead = (title: string, sub?: string, action?: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#161616]">{title}</h2>
        {sub && <p className="mt-0.5 text-[13px] text-neutral-500">{sub}</p>}
      </div>
      {action}
    </div>
  );
  const rowIcon = (id: string) => (
    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg border border-[#EDEDED] bg-[#FAFAFA] text-neutral-600">
      <ModuleIcon id={id} size={26} />
    </span>
  );

  return (
    <WorkspaceShell
      workspace="command"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={
        <>
          <label className="sr-only" htmlFor="command-range">Rentang data</label>
          <select
            id="command-range"
            value={range}
            onChange={e => setRange(Number(e.target.value) as 30 | 90 | 365)}
            className="h-9 rounded-lg border border-[#EAEAEA] bg-white px-3 text-[13px] font-medium text-neutral-700 outline-none transition-colors hover:border-neutral-300 focus:border-[#187038]"
          >
            <option value={30}>30 hari</option>
            <option value={90}>90 hari</option>
            <option value={365}>1 tahun</option>
          </select>
          <button
            onClick={() => void load()}
            className="flex h-9 items-center gap-1.5 rounded-lg border border-[#EAEAEA] bg-white px-3 text-[13px] font-medium text-neutral-700 transition-colors hover:border-neutral-300 active:scale-[0.97]"
          >
            <RefreshCw size={14} strokeWidth={1.75} className={loading ? 'animate-spin' : ''} />
            <span className="hidden sm:inline">Muat ulang</span>
          </button>
        </>
      }
    >
      <div className="animate-fade-in space-y-5">

        {/* ── Ringkasan premi di pita hutan (src/styles/dash-terrace.css) ──
               v2.16.0: kartu putih ini dulu sama persis dengan kartu lain di
               bawahnya, jadi angka terpenting platform tidak punya bobot visual.
               Pita hutan + cahaya matahari memberi satu titik fokus; sisa layar
               tetap putih (design.md §1: aksen hijau yang disiplin, terang-saja). */}
        <section className="dt-band p-5 sm:p-7">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-end">
            <div className="min-w-0">
              <span className="dt-band__eyebrow">
                <span className="dt-band__dot" aria-hidden />
                {greeting}, {firstName}
              </span>
              <p className="mt-5 text-[13px] font-medium text-[#E9F6DD]/85">Premi diterbitkan · seluruh platform</p>
              <p className="dt-num mt-1.5 text-[40px] sm:text-[48px] font-bold leading-none text-white">
                {idr(model.totals.issuedPremium)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-[13px] text-[#E9F6DD]/80">
                {deltaBadge(model.deltas.premium)}
                <span>vs 30 hari sebelumnya</span>
                {updatedAt && <span className="text-[#E9F6DD]/60">· diperbarui {updatedAt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}</span>}
                {onlineUsers && onlineUsers.total > 0 && <span className="text-[#E9F6DD]/60">· {onlineUsers.total} online</span>}
              </div>
            </div>
            <div className="min-w-0 rounded-2xl border border-white/15 bg-white/[0.07] p-4 backdrop-blur-sm">
              <div className="flex items-center justify-between text-[12.5px] text-[#E9F6DD]/80">
                <span className="font-medium">Tren premi 6 bulan</span>
                <span className="tabular-nums">{model.months[0]?.label} – {model.months[model.months.length - 1]?.label}</span>
              </div>
              <div className="mt-2 h-24 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={model.months} margin={{ top: 6, right: 2, bottom: 0, left: 2 }}>
                    <defs>
                      <linearGradient id="commandHeroSparkline" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#B7DE8A" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#B7DE8A" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <Tooltip
                      formatter={(value: number) => [idr(value), 'Premi']}
                      contentStyle={{ borderRadius: 10, border: '1px solid #EAEAEA', fontSize: 12, boxShadow: '0 8px 24px -12px rgba(0,0,0,.2)' }}
                    />
                    <Area type="monotone" dataKey="premium" stroke="#D9F0C2" strokeWidth={2.25} fill="url(#commandHeroSparkline)" isAnimationActive />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </section>

        {loadError && (
          <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
            <p className="text-[13px] font-medium text-rose-700">Gagal memuat sebagian data: {loadError}</p>
            <button onClick={() => void load()} className="text-[13px] font-semibold text-rose-700 hover:underline">Coba lagi</button>
          </div>
        )}

        {/* ── Metrik utama: satu strip, dua pertama = butuh tindakan ──
               v2.16.0: tiap metrik punya ubin ikon bernada (identitas tetap),
               dan metrik yang butuh tindakan diberi latar nada + angka berwarna —
               dulu hanya titik oranye 6px yang nyaris tak terlihat. */}
        <section className={`${card} grid grid-cols-2 divide-[#EFEFEF] overflow-hidden lg:grid-cols-6 lg:divide-x [&>*]:min-w-0`}>
          {([
            { label: 'Perlu keputusan', value: String(model.totals.pendingOrders), sub: 'Pesanan menunggu review', urgent: model.totals.pendingOrders > 0, tone: 'dt-tone-sun', Icon: ClipboardCheck },
            { label: 'Penarikan mitra', value: String(model.totals.pendingWithdrawals), sub: `Total ${formatIDRCompact(model.totals.withdrawalAmount)}`, urgent: model.totals.pendingWithdrawals > 0, tone: 'dt-tone-clay', Icon: Wallet },
            { label: 'Total pesanan', value: String(adminStats?.totalOrders ?? model.totals.orders), sub: 'Seluruh status', tone: 'dt-tone-forest', Icon: FileText },
            { label: 'Mitra aktif', value: String(model.totals.activeAgents), sub: `${model.totals.tierPending} tier menunggu`, tone: 'dt-tone-jade', Icon: Users },
            { label: 'Komisi tertunda', value: adminStats ? formatIDRCompact(adminStats.pendingCommissions) : '—', sub: 'Perlu review', tone: 'dt-tone-leaf', Icon: Coins },
            { label: 'Klaim menunggu', value: String(model.totals.pendingClaims), sub: `${claims.length} klaim total`, urgent: model.totals.pendingClaims > 0, tone: 'dt-tone-plum', Icon: ShieldAlert },
          ] as { label: string; value: string; sub: string; urgent?: boolean; tone: string; Icon: LucideIcon }[]).map((m, i) => (
            <div
              key={m.label}
              className={`${m.tone} px-5 py-4 ${i >= 2 ? 'border-t border-[#EFEFEF] lg:border-t-0' : ''} ${i % 2 === 1 ? 'border-l border-[#EFEFEF] lg:border-l-0' : ''}`}
              style={m.urgent ? { background: 'var(--dt-tint)' } : undefined}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-[13px] font-medium text-neutral-600 leading-snug">{m.label}</p>
                <span className={`${m.tone} dt-tile !h-8 !w-8 !rounded-[10px]`}>
                  <m.Icon size={15} strokeWidth={2.2} aria-hidden />
                </span>
              </div>
              <p
                className="dt-num mt-2 text-[26px] font-bold leading-none text-[#161616]"
                style={m.urgent ? { color: 'var(--dt-ink)' } : undefined}
              >
                {m.value}
              </p>
              <p className="mt-1.5 truncate text-[12.5px] text-neutral-500">{m.sub}</p>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-5 xl:col-span-8">

            <section className={`${card} p-5 sm:p-6`}>
              {cardHead('Premi & komposisi produk', `${range} hari terakhir, seluruh platform`)}
              <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_210px]">
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={model.months} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <defs>
                        <linearGradient id="commandPremiumTrend" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#187038" stopOpacity={0.18} />
                          <stop offset="100%" stopColor="#187038" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <Tooltip
                        formatter={(value: number) => [idr(value), 'Premi']}
                        labelFormatter={(label: string) => label}
                        contentStyle={{ borderRadius: 10, border: '1px solid #EAEAEA', fontSize: 12, boxShadow: '0 8px 24px -12px rgba(0,0,0,.2)' }}
                      />
                      <Area type="monotone" dataKey="premium" stroke="#187038" strokeWidth={2} fill="url(#commandPremiumTrend)" dot={{ r: 2.5, fill: '#187038', strokeWidth: 0 }} isAnimationActive />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="flex flex-col items-center gap-4">
                  <div className="h-32 w-32">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData.length ? pieData : [{ key: 'empty', label: 'Belum ada data', count: 1, fill: '#EFEFEF' }]}
                          dataKey="count"
                          nameKey="label"
                          innerRadius={44}
                          outerRadius={62}
                          paddingAngle={pieData.length > 1 ? 2 : 0}
                          isAnimationActive
                        >
                          {(pieData.length ? pieData : [{ key: 'empty', fill: '#EFEFEF' }]).map(p => (
                            <Cell key={p.key} fill={p.fill} stroke="none" />
                          ))}
                        </Pie>
                        {pieData.length > 0 && (
                          <Tooltip
                            formatter={(value: number, _n, entry: any) => [`${value} pesanan`, entry?.payload?.label]}
                            contentStyle={{ borderRadius: 10, border: '1px solid #EAEAEA', fontSize: 12 }}
                          />
                        )}
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="w-full space-y-2">
                    {products.length === 0 && <p className="text-center text-[13px] text-neutral-400">Belum ada pesanan di rentang ini.</p>}
                    {pieData.map(p => (
                      <div key={p.key} className="flex items-center gap-2 text-[13px]">
                        <span className="h-2 w-2 flex-shrink-0 rounded-sm" style={{ background: p.fill }} />
                        <span className="min-w-0 flex-1 truncate text-neutral-600">{p.label}</span>
                        <span className="font-medium tabular-nums text-[#161616]">{p.count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className={`${card} p-5 sm:p-6`}>
              {cardHead('Antrean prioritas', 'Yang paling lama menunggu di seluruh platform')}
              <div className="mt-4 divide-y divide-[#F0F0F0]">
                {priorityTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center py-10 text-center">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EEF6EA] text-[#187038]">
                      <ModuleIcon id="security" size={26} />
                    </span>
                    <p className="mt-3 text-[14px] font-medium text-[#161616]">Semua antrean bersih</p>
                    <p className="mt-0.5 text-[13px] text-neutral-500">Tidak ada pesanan, klaim, atau penarikan yang menunggu.</p>
                  </div>
                ) : priorityTasks.map(task => {
                  const meta = TASK_META[task.kind];
                  return (
                    <div key={task.id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                      {rowIcon(meta.iconId)}
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-[14px] font-medium text-[#161616]">{task.title}</span>
                          <span className="flex-shrink-0 rounded-md bg-[#F4F4F4] px-1.5 py-0.5 text-[11.5px] font-medium text-neutral-600">{meta.label}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-neutral-500">
                          <span className="truncate">{task.subtitle}</span>
                          {task.amount ? <span className="flex-shrink-0 tabular-nums">· {formatIDRCompact(task.amount)}</span> : null}
                        </span>
                      </span>
                      <span className={`flex flex-shrink-0 items-center gap-1 text-[12.5px] tabular-nums ${task.ageDays >= 3 ? 'text-[#B45309]' : 'text-neutral-400'}`}>
                        <Clock size={13} strokeWidth={1.75} /> {task.ageDays} hari
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className={`${card} p-5 sm:p-6`}>
              {cardHead('Mitra terbaik', 'Berdasarkan premi yang dihasilkan')}
              <div className="mt-4 divide-y divide-[#F0F0F0]">
                {topAgents.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-neutral-400">Belum ada data performa mitra.</p>
                ) : topAgents.map((a, i) => (
                  <div key={a.agent_id} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                    <span className="w-5 flex-shrink-0 text-center text-[13px] font-medium tabular-nums text-neutral-400">{i + 1}</span>
                    <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-[#EEF6EA] text-[13px] font-semibold text-[#11552A]">
                      {(a.name ?? '?').slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-[#161616]">{a.name}</span>
                      <span className="block text-[13px] text-neutral-500">{a.orders} pesanan</span>
                    </span>
                    <span className="flex-shrink-0 text-[14px] font-medium tabular-nums text-[#161616]">{formatIDRCompact(a.premium)}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="space-y-5 xl:col-span-4">
            <section className={`${card} p-5`}>
              {cardHead('Keamanan platform')}
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#F0F0F0] bg-[#FAFAFA] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[12.5px] text-neutral-500"><LogIn size={13} strokeWidth={1.75} /> Sesi aktif</p>
                  <p className="mt-1 text-[22px] font-semibold tabular-nums text-[#161616]">{security?.activeSessionsCount ?? '—'}</p>
                </div>
                <div className="rounded-xl border border-[#F0F0F0] bg-[#FAFAFA] px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[12.5px] text-neutral-500"><AlertTriangle size={13} strokeWidth={1.75} /> Login gagal 24 jam</p>
                  <p className={`mt-1 text-[22px] font-semibold tabular-nums ${(security?.failedLogins24h ?? 0) > 0 ? 'text-[#B45309]' : 'text-[#161616]'}`}>{security?.failedLogins24h ?? 0}</p>
                </div>
              </div>
              <p className="mt-5 text-[13px] font-medium text-neutral-600">Online per peran</p>
              <div className="mt-2 space-y-2">
                {onlineByRole.length === 0 ? (
                  <p className="py-2 text-[13px] text-neutral-400">Tidak ada aktivitas langsung.</p>
                ) : onlineByRole.map(([role, count]) => (
                  <div key={role} className="flex items-center justify-between text-[13px]">
                    <span className="text-neutral-600">{role.replace(/_/g, ' ').toLowerCase().replace(/^\w/, c => c.toUpperCase())}</span>
                    <span className="font-medium tabular-nums text-[#161616]">{count}</span>
                  </div>
                ))}
              </div>
              {security?.lastLoginAt && (
                <p className="mt-4 border-t border-[#F0F0F0] pt-3 text-[12.5px] text-neutral-500">Login terakhir {adminNotifTimeAgo(security.lastLoginAt)}.</p>
              )}
            </section>

            <section className={`${card} p-5`}>
              {cardHead('Aktivitas terbaru')}
              <div className="mt-3 divide-y divide-[#F0F0F0]">
                {recentNotifications.length === 0 ? (
                  <p className="py-8 text-center text-[13px] text-neutral-400">Belum ada aktivitas.</p>
                ) : recentNotifications.map(n => {
                  const meta = adminNotifMeta(n.type);
                  return (
                    <div key={n.id} className="flex items-start gap-3 py-2.5">
                      <span className="mt-0.5 flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-md bg-[#F5F5F5] text-neutral-600">
                        <ModuleIcon id={meta.iconId} size={22} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-medium text-[#161616]">{n.title}</span>
                        <span className="block text-[12.5px] text-neutral-500">{adminNotifTimeAgo(n.created_at)}</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default CommandDashboard;
