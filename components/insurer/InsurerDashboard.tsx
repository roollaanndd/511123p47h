// InsurerDashboard.tsx — Beranda tab, aligned with Admin Dashboard visual system.
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  TrendingUp, ShieldCheck, Clock, ChevronRight,
  Eye, EyeOff, RefreshCw, Search, X,
} from 'lucide-react';
import { Language } from '../../types';
import { useToast } from '../ui';
import { GlassSkeletonDashboard } from '../shared/glass';
import { useT } from '../../src/i18n';
import { getInsurerDashboard, type InsurerDashboard as InsurerDashboardData } from '../../services/insurerService';
import { ORDER_STATUS_META } from '../../lib/statusMeta';
import {
  INSURER_HIDE_AMOUNTS_KEY,
  maskAmount,
  sanitizeCsvCell,
} from '../../services/opsInsurerSecurity';
import {
  AdminCountUp, AdminFocusBar, AdminLiveDot,
  currentShift, shiftGreeting, triggerAdminRipple,
} from '../admin/dashboard/ui';
import ModuleIcon from '../shared/ModuleIcon';
import DnaActionTiles, { type DnaActionTile } from '../shared/dna/DnaActionTiles';
import InsurerHero, { InsurerHeroChip } from './InsurerHero';
import InsurerWorkflowBoard from './InsurerWorkflowBoard';
import InsurerDecisionQueue from './InsurerDecisionQueue';
import AgentCodeChip from './AgentCodeChip';
import { agentCodeLabel, agentCodeSearchText } from '../../services/insurerAgentCode';
import HeroArt from '../shared/HeroArt';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import type { PolicyReportSpec } from '../../services/policyReportExport';
import type { InsurerOrder } from '../../services/insurerService';

interface Props {
  authToken: string;
  lang: Language;
  onNavigate: (tab: string) => void;
  refreshTick: number;
}

const fmtIdr = (n: number | null) =>
  n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

// Status pill meta — warna dari sumber tunggal lib/statusMeta (v2.8.7);
// label pendek khas dashboard dipertahankan.
const STATUS_PILL: Record<string, { cls: string; label: string }> = Object.fromEntries(
  Object.entries(ORDER_STATUS_META).map(([k, m]) => [k, { cls: m.badgeClass, label: k === 'UNDER_REVIEW' ? 'REVIEW' : k }]),
);

const InsurerDashboard: React.FC<Props> = ({ authToken, lang, onNavigate, refreshTick }) => {
  const t = useT(lang);
  void t;
  const toast = useToast();
  const [data, setData] = useState<InsurerDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [recentQuery, setRecentQuery] = useState('');
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try { return sessionStorage.getItem(INSURER_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await getInsurerDashboard(authToken);
      setData(d);
      setUpdatedAt(new Date());
    } catch (e: any) {
      console.error('InsurerDashboard load:', e);
      toast.error(`Gagal memuat dashboard: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => { load(); }, [load, refreshTick]);

  const togglePrivacy = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAdminRipple(e);
    setHideAmounts(prev => {
      const next = !prev;
      try { sessionStorage.setItem(INSURER_HIDE_AMOUNTS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const buildOrderReportSpec = (): PolicyReportSpec<InsurerOrder> => {
    const orders = data?.orders ?? [];
    const totalPrem = orders.reduce((s, o) => s + (o.total_premium ?? 0), 0);
    return {
      filenameBase: 'SurePath-Laporan-Polis-Insurer',
      title: `Laporan Polis — ${data?.insurer.name ?? 'Insurer'}`,
      subtitle: 'Ringkasan pengajuan & polis terdaftar di portal insurer',
      sheetName: 'Laporan Polis',
      summary: [
        { label: 'Total Pengajuan', value: String(data?.kpi.total ?? orders.length) },
        { label: 'Polis Terbit', value: String(data?.kpi.issued ?? 0) },
        { label: 'Menunggu Review', value: String(data?.kpi.pending ?? 0) },
        { label: 'Total Premi', value: fmtIdr(totalPrem) },
      ],
      columns: [
        { header: 'No. Order', width: 18, value: (o) => o.order_number ?? o.id.slice(0, 8) },
        { header: 'No. Polis', width: 18, value: (o) => o.policy_number ?? '-' },
        { header: 'Nasabah', width: 22, value: (o) => o.client_name ?? '-' },
        { header: 'Kode Agen', width: 14, value: (o) => agentCodeLabel(o).text },
        { header: 'Produk', width: 22, value: (o) => o.product_name ?? '-' },
        { header: 'Jaminan', width: 14, value: (o) => o.coverage_type ?? '-' },
        { header: 'Total Premi (IDR)', width: 18, align: 'right', value: (o) => o.total_premium ?? 0 },
        { header: 'Status', width: 14, value: (o) => o.status },
        { header: 'Keputusan', width: 14, value: (o) => o.insurer_decision ?? '-' },
        { header: 'Tanggal', width: 14, value: (o) => new Date(o.created_at).toLocaleDateString('id-ID') },
      ],
      rows: orders,
    };
  };
  void sanitizeCsvCell;

  const recentOrders = useMemo(() => {
    if (!data) return [];
    const q = recentQuery.trim().toLowerCase();
    const list = q
      ? data.orders.filter(o =>
          (o.client_name ?? '').toLowerCase().includes(q)
          || (o.order_number ?? '').toLowerCase().includes(q)
          || (o.product_name ?? '').toLowerCase().includes(q)
          || agentCodeSearchText(o).includes(q),
        )
      : data.orders;
    return list.slice(0, 8);
  }, [data, recentQuery]);

  if (loading && !data) {
    return (
      <div className="px-5 pt-5">
        <GlassSkeletonDashboard label="Memuat beranda asuransi…" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="px-5 pt-5">
        <div role="alert" className="rounded-2xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/90 dark:bg-amber-950/30 p-5 space-y-2.5">
          <p className="text-sm font-bold text-amber-900 dark:text-amber-200">Dashboard insurer belum dapat dimuat</p>
          <p className="text-xs text-amber-800/90 dark:text-amber-300/90">Periksa koneksi internet Anda lalu muat ulang data.</p>
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); void load(); }}
            className="adm-ripple adm-press inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            <RefreshCw size={13} /> Coba lagi
          </button>
        </div>
      </div>
    );
  }

  const totalPremium = data.orders.reduce((sum, o) => sum + (o.total_premium ?? 0), 0);
  const greeting = shiftGreeting(currentShift(updatedAt ?? new Date()));
  const pendingB2BBatches = data.b2b?.pendingBatches ?? 0;
  const pendingB2BSubmissions = data.b2b?.pendingSubmissions ?? 0;
  const totalB2BPending = pendingB2BBatches + pendingB2BSubmissions;
  const handledCount = Math.max(0, data.kpi.total - data.kpi.pending);
  const progressPct = data.kpi.total > 0 ? Math.round((handledCount / data.kpi.total) * 100) : 100;
  const ringRadius = 26;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressPct / 100);

  // KPI rows — deep-link directly to filtered orders view
  const kpis: Array<{ label: string; value: number; dot: string; sub: string; tab: string }> = [
    { label: 'Pending',    value: data.kpi.pending,      dot: 'bg-amber-500',   sub: 'butuh keputusan',  tab: 'orders:SUBMITTED' },
    { label: 'Approved',   value: data.kpi.approved,     dot: 'bg-emerald-500', sub: 'siap terbit polis', tab: 'orders:APPROVED' },
    { label: 'Perlu info', value: data.kpi.request_info, dot: 'bg-lime-500',    sub: 'menunggu revisi',  tab: 'orders:UNDER_REVIEW' },
    { label: 'Declined',   value: data.kpi.declined,     dot: 'bg-rose-500',    sub: 'tidak disetujui',  tab: 'orders:REJECTED' },
  ];

  // Aksi cepat — ubin perisai DNA (v2.34.0). iconId tetap dipakai sebagai
  // managedId agar unggahan Icon Manager admin tetap berlaku.
  const quickActions: DnaActionTile[] = [
    { id: 'orders',    label: 'Review Polis', glyph: 'tinjau',   tint: 'forest', managedId: 'policy_orders', count: data.kpi.pending,      onClick: () => onNavigate('orders:SUBMITTED') },
    { id: 'bulk',      label: 'Batch B2B',    glyph: 'batch',    tint: 'forest', managedId: 'documents',     count: pendingB2BBatches,     onClick: () => onNavigate('orders:bulk') },
    { id: 'corporate', label: 'Korporat B2B', glyph: 'korporat', tint: 'forest', managedId: 'insurers',      count: pendingB2BSubmissions, onClick: () => onNavigate('orders:corporate') },
    { id: 'claims',    label: 'Klaim Aktif',  glyph: 'klaim',    tint: 'leaf',   managedId: 'claims_admin',  count: 0,                     onClick: () => onNavigate('claims') },
    { id: 'payments',  label: 'Pembayaran',   glyph: 'bayar',    tint: 'gold',   managedId: 'withdrawals',   count: 0,                     onClick: () => onNavigate('payments') },
  ];

  return (
    <div className="px-5 pt-5 space-y-5 pb-4">
      {/* Urgent focus bar matching Admin Dashboard */}
      {(data.kpi.pending > 0 || totalB2BPending > 0) && (
        <AdminFocusBar
          storageKey="sp_insurer_focus_dismissed"
          message={
            data.kpi.pending > 0
              ? `Ada ${data.kpi.pending} pengajuan polis${totalB2BPending > 0 ? ` & ${totalB2BPending} antrean B2B` : ''} menunggu tindakan Anda.`
              : `Ada ${totalB2BPending} antrean B2B Korporat menunggu penawaran / penerbitan polis induk.`
          }
          actionLabel={data.kpi.pending > 0 ? 'Tinjau sekarang' : 'Buka B2B'}
          onAction={() => onNavigate(data.kpi.pending > 0 ? 'orders:SUBMITTED' : pendingB2BBatches > 0 ? 'orders:bulk' : 'orders:corporate')}
        />
      )}

      {/* AVG-style Polished White Command Center Hero */}
      <InsurerHero
        eyebrow={`${greeting} · Insurer Command Center`}
        title={data.insurer.name}
        description={
          data.kpi.pending > 0
            ? `Ada ${data.kpi.pending} pengajuan menunggu review underwriting Anda.`
            : 'Semua pengajuan individu tertangani. Riwayat dan pipeline B2B siap dipantau.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-pressed={hideAmounts}
              title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 dark:border-white/20 bg-neutral-100/90 dark:bg-white/10 text-neutral-700 dark:text-white backdrop-blur-sm hover:border-emerald-400/60"
            >
              {hideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <PolicyReportExportMenu
              getSpec={buildOrderReportSpec}
              label="Laporan"
              variant="compact"
              disabled={data.orders.length === 0}
              onExported={(fmt) => toast.success(`Laporan polis ${fmt.toUpperCase()} berhasil diunduh`)}
              onError={() => toast.error('Gagal mengekspor laporan polis')}
            />
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); void load(); }}
              aria-label="Muat ulang dashboard"
              title="Muat ulang dashboard"
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 dark:border-white/20 bg-neutral-100/90 dark:bg-white/10 text-neutral-700 dark:text-white backdrop-blur-sm hover:border-emerald-400/60"
            >
              <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            </button>
          </>
        }
        chips={
          <>
            <InsurerHeroChip>
              <TrendingUp size={11} /> {data.kpi.total} total order
            </InsurerHeroChip>
            <InsurerHeroChip tone="emerald">
              <ShieldCheck size={11} /> {data.kpi.issued} polis terbit
            </InsurerHeroChip>
            {data.kpi.pending > 0 && (
              <InsurerHeroChip tone="amber">
                <Clock size={11} /> {data.kpi.pending} menunggu
              </InsurerHeroChip>
            )}
            {totalB2BPending > 0 && (
              <InsurerHeroChip tone="amber">
                {totalB2BPending} B2B aktif
              </InsurerHeroChip>
            )}
            <span className="ml-auto">
              <AdminLiveDot updatedAt={updatedAt} />
            </span>
          </>
        }
      >
        {/* Total Premi + AVG Circular Completion Ring + Full-Pill Emerald CTA */}
        <div className="mt-4 pt-4 border-t border-neutral-200/80 dark:border-white/15 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="relative h-16 w-16 shrink-0 flex items-center justify-center" aria-label={`Penyelesaian underwriting ${progressPct}%`}>
              <svg className="h-16 w-16 -rotate-90" viewBox="0 0 64 64">
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="5"
                  className="text-neutral-200 dark:text-white/15"
                />
                <circle
                  cx="32"
                  cy="32"
                  r={ringRadius}
                  fill="none"
                  stroke="#8DC63F"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringDashOffset}
                  style={{ transition: 'stroke-dashoffset 600ms cubic-bezier(0.22, 1, 0.36, 1)' }}
                />
              </svg>
              <span className="absolute text-xs font-black tabular-nums text-neutral-900 dark:text-white">
                {progressPct}%
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-neutral-500 dark:text-white/70">
                Total Premi Portfolio
              </p>
              <p className="sp-dna-num mt-0.5 text-2xl sm:text-3xl font-bold tracking-tight tabular-nums truncate text-neutral-900 dark:text-white">
                {hideAmounts ? (
                  maskAmount(fmtIdr(totalPremium), true)
                ) : (
                  <AdminCountUp value={totalPremium} format={fmtIdr} />
                )}
              </p>
              <p className="text-2xs font-medium text-neutral-500 dark:text-white/70 mt-0.5 tabular-nums">
                {handledCount} dari {data.kpi.total} pengajuan telah diputuskan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              triggerAdminRipple(e);
              onNavigate(data.kpi.pending > 0 ? 'orders:SUBMITTED' : 'orders');
            }}
            className="sp-hero-cta adm-ripple adm-press inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold transition-[opacity,transform]"
          >
            <span>{data.kpi.pending > 0 ? `Tinjau ${data.kpi.pending} Polis` : 'Buka Antrean Polis'}</span>
            <ChevronRight size={14} />
          </button>
        </div>
      </InsurerHero>

      {/* Aksi cepat — ubin perisai DNA, angka antrean B2B tetap hidup */}
      <DnaActionTiles items={quickActions} ariaLabel="Aksi cepat insurer" />

      {/* Antrean keputusan dengan chip SLA — yang paling lama menunggu di atas (v2.48.0) */}
      <InsurerDecisionQueue orders={data.orders} hideAmounts={hideAmounts} onNavigate={onNavigate} />

      <HeroArt variant="insurer" eyebrow="Portal Insurer" title="Tinjau, setujui, terbitkan e-polis" subtitle="Setiap keputusan Anda langsung terlihat oleh nasabah dan tim SurePath." />

      <InsurerWorkflowBoard orders={data.orders} hideAmounts={hideAmounts} onNavigate={onNavigate} />

      {/* KPI grid — crisp Polished White 2x2 / 4-col cards + deep-link */}
      <section>
        <p className="text-xs font-semibold text-ds-ink3 mb-3">
          Ringkasan Pengajuan
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpis.map(k => (
            <button
              key={k.label}
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate(k.tab); }}
              className="adm-ripple adm-press group text-left p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:-translate-y-0.5 hover:border-emerald-500/40 hover:shadow-ds-md transition-[transform,box-shadow,border-color] duration-200"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-ds-ink3">
                  {k.label}
                </span>
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${k.dot}`} />
              </div>
              <p className="mt-2.5 text-3xl leading-none font-bold tracking-tight text-ds-ink tabular-nums">
                <AdminCountUp value={k.value} />
              </p>
              <p className="mt-1.5 text-2xs font-medium text-ds-ink3 flex items-center justify-between">
                <span>{k.sub}</span>
                <ChevronRight size={12} className="opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-[opacity,transform]" />
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Cross-Portal B2B & Korporat Bridge — synced with Admin & B2B Portal */}
      <section>
        <p className="text-xs font-semibold text-ds-ink3 mb-3">
          Pipeline Korporat &amp; Batch B2B
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onNavigate('orders:bulk'); }}
            className="adm-ripple adm-press group p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md flex items-center gap-3 text-left transition-[border-color,box-shadow]"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
              <ModuleIcon id="documents" size={26} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">Batch B2B Siap Terbit</p>
              <p className="text-2xs text-ds-ink3">
                {pendingB2BBatches > 0
                  ? `${pendingB2BBatches} batch PAID menunggu unggahan polis induk`
                  : 'Semua batch B2B PAID sudah diterbitkan'}
              </p>
            </div>
            {pendingB2BBatches > 0 ? (
              <span className="shrink-0 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-2xs font-bold text-emerald-950 tabular-nums">
                {pendingB2BBatches}
              </span>
            ) : (
              <ChevronRight size={14} className="text-ds-ink3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            )}
          </button>

          <button
            type="button"
            onClick={(e) => { triggerAdminRipple(e); onNavigate('orders:corporate'); }}
            className="adm-ripple adm-press group p-4 rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md flex items-center gap-3 text-left transition-[border-color,box-shadow]"
          >
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
              <ModuleIcon id="insurers" size={26} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-ds-ink">Penawaran Korporat B2B</p>
              <p className="text-2xs text-ds-ink3">
                {pendingB2BSubmissions > 0
                  ? `${pendingB2BSubmissions} pengajuan risiko B2B menunggu quote`
                  : 'Tidak ada pengajuan korporat yang tertunda'}
              </p>
            </div>
            {pendingB2BSubmissions > 0 ? (
              <span className="shrink-0 rounded-full bg-amber-400/90 px-2.5 py-0.5 text-2xs font-bold text-emerald-950 tabular-nums">
                {pendingB2BSubmissions}
              </span>
            ) : (
              <ChevronRight size={14} className="text-ds-ink3 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            )}
          </button>
        </div>
      </section>

      {/* Recent orders — searchable, Admin surface, privacy-aware */}
      {data.orders.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-ds-ink3">
              Pengajuan Terbaru
            </p>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate('orders'); }}
              className="adm-press text-xs font-semibold text-ds-admin-forest dark:text-emerald-400 inline-flex items-center gap-0.5 hover:underline"
            >
              Lihat semua <ChevronRight size={13} />
            </button>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
            <input
              value={recentQuery}
              onChange={e => setRecentQuery(e.target.value)}
              placeholder="Cari nasabah / no. order / produk / kode agen…"
              aria-label="Cari pengajuan terbaru"
              className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-ds-card border border-ds-border text-sm text-ds-ink placeholder-ds-ink3 outline-none focus:border-ds-admin-forest transition-colors"
            />
            {recentQuery && (
              <button
                type="button"
                onClick={() => setRecentQuery('')}
                aria-label="Hapus pencarian"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>

          <div className="rounded-3xl border border-ds-border bg-ds-card shadow-ds-sm overflow-hidden">
            {recentOrders.length === 0 ? (
              <div className="p-6 text-center text-xs text-ds-ink3">
                Tidak ada pengajuan yang cocok dengan &ldquo;{recentQuery}&rdquo;.
              </div>
            ) : (
              recentOrders.map((o, i) => {
                const pill = STATUS_PILL[o.status] ?? { cls: 'bg-ds-card2 text-ds-ink2', label: o.status };
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); onNavigate('orders'); }}
                    className={`adm-ripple adm-press w-full flex items-center gap-3 px-4 py-3.5 text-left hover:bg-ds-card2/70 transition-colors ${
                      i !== 0 ? 'border-t border-ds-border' : ''
                    }`}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-ds-ink truncate">
                        {o.client_name}
                      </p>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p className="text-2xs font-mono text-ds-ink3 truncate">
                          {o.order_number} · {o.product_name}
                        </p>
                        <AgentCodeChip order={o} className="shrink-0" />
                      </div>
                      <p className="text-2xs font-semibold text-ds-ink2 mt-0.5 tabular-nums">
                        {maskAmount(fmtIdr(o.total_premium), hideAmounts)}
                        {o.insurer_decision && (
                          <span className="ml-2 text-ds-ink3 font-normal">
                            · {o.insurer_decision === 'APPROVED' ? 'Disetujui'
                              : o.insurer_decision === 'REQUEST_INFO' ? 'Minta info'
                              : 'Ditolak'}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className={`shrink-0 text-2xs font-semibold px-2.5 py-1 rounded-full ${pill.cls}`}>
                      {pill.label}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </section>
      )}
    </div>
  );
};

export default InsurerDashboard;
