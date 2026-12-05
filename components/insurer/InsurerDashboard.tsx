// InsurerDashboard.tsx — Beranda tab, aligned with Admin Dashboard visual system.
import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  TrendingUp, ShieldCheck, Clock, ChevronRight,
  Eye, EyeOff, Download, RefreshCw, Search, X,
} from 'lucide-react';
import { Language } from '../../types';
import { SkeletonCard, useToast } from '../ui';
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
import InsurerHero, { InsurerHeroChip } from './InsurerHero';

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

  const handleExportSnapshot = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAdminRipple(e);
    if (!data) return;
    const headers = ['No. Order', 'Nasabah', 'Produk', 'Status', 'Keputusan Insurer', 'Total Premi', 'Tanggal'];
    const rows = data.orders.map(o => [
      o.order_number ?? o.id.slice(0, 8),
      o.client_name ?? '-',
      o.product_name ?? '-',
      o.status,
      o.insurer_decision ?? '-',
      o.total_premium ?? 0,
      new Date(o.created_at).toLocaleDateString('id-ID'),
    ]);
    const csv = [headers, ...rows].map(r => r.map(sanitizeCsvCell).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `insurer-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Diekspor ${rows.length} order ke CSV`);
  };

  const recentOrders = useMemo(() => {
    if (!data) return [];
    const q = recentQuery.trim().toLowerCase();
    const list = q
      ? data.orders.filter(o =>
          (o.client_name ?? '').toLowerCase().includes(q)
          || (o.order_number ?? '').toLowerCase().includes(q)
          || (o.product_name ?? '').toLowerCase().includes(q),
        )
      : data.orders;
    return list.slice(0, 8);
  }, [data, recentQuery]);

  if (loading && !data) {
    return (
      <div className="px-5 pt-5 space-y-4">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }
  if (!data) return null;

  const totalPremium = data.orders.reduce((sum, o) => sum + (o.total_premium ?? 0), 0);
  const greeting = shiftGreeting(currentShift(updatedAt ?? new Date()));

  // KPI rows — deep-link directly to filtered orders view
  const kpis: Array<{ label: string; value: number; dot: string; sub: string; tab: string }> = [
    { label: 'PENDING',    value: data.kpi.pending,      dot: 'bg-amber-500',   sub: 'butuh keputusan',  tab: 'orders:SUBMITTED' },
    { label: 'APPROVED',   value: data.kpi.approved,     dot: 'bg-emerald-500', sub: 'siap terbit polis', tab: 'orders:APPROVED' },
    { label: 'PERLU INFO', value: data.kpi.request_info, dot: 'bg-blue-500',    sub: 'menunggu revisi',  tab: 'orders:UNDER_REVIEW' },
    { label: 'DECLINED',   value: data.kpi.declined,     dot: 'bg-rose-500',    sub: 'tidak disetujui',  tab: 'orders:REJECTED' },
  ];

  const quickActions = [
    { id: 'orders',    label: 'Review Polis', iconId: 'policy_orders', count: data.kpi.pending, onClick: () => onNavigate('orders:SUBMITTED') },
    { id: 'bulk',      label: 'Batch B2B',    iconId: 'documents',     count: 0,                onClick: () => onNavigate('orders:bulk') },
    { id: 'corporate', label: 'Korporat B2B', iconId: 'insurers',      count: 0,                onClick: () => onNavigate('orders:corporate') },
    { id: 'claims',    label: 'Klaim Aktif',  iconId: 'claims_admin',  count: 0,                onClick: () => onNavigate('claims') },
    { id: 'payments',  label: 'Pembayaran',   iconId: 'withdrawals',   count: 0,                onClick: () => onNavigate('payments') },
  ];

  return (
    <div className="px-5 pt-5 space-y-5 pb-4">
      {/* Urgent focus bar matching Admin Dashboard */}
      {data.kpi.pending > 0 && (
        <AdminFocusBar
          storageKey="sp_insurer_focus_dismissed"
          message={`Ada ${data.kpi.pending} pengajuan polis menunggu keputusan underwriting Anda.`}
          actionLabel="Tinjau sekarang"
          onAction={() => onNavigate('orders:SUBMITTED')}
        />
      )}

      {/* Hero — aligned with Admin Dashboard forest-emerald command hero */}
      <InsurerHero
        eyebrow={`${greeting} · Insurer Command Center`}
        title={data.insurer.name}
        description={
          data.kpi.pending > 0
            ? `Ada ${data.kpi.pending} pengajuan menunggu review Anda.`
            : 'Semua pengajuan tertangani. Riwayat tetap siap ditinjau.'
        }
        actions={
          <>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-pressed={hideAmounts}
              title={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              {hideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button
              type="button"
              onClick={handleExportSnapshot}
              aria-label="Ekspor ringkasan CSV"
              title="Ekspor ringkasan CSV"
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              <Download size={14} />
            </button>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); void load(); }}
              aria-label="Muat ulang dashboard"
              title="Muat ulang dashboard"
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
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
            <span className="ml-auto">
              <AdminLiveDot updatedAt={updatedAt} />
            </span>
          </>
        }
      >
        {/* Total Premi editorial metric inside the Admin-aligned hero */}
        <div className="mt-4 pt-3.5 border-t border-white/15 flex items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xs font-bold uppercase tracking-widest text-white/65">
              Total Premi Portfolio
            </p>
            <p className="mt-0.5 text-2xl sm:text-3xl font-black tracking-tight tabular-nums truncate">
              {hideAmounts ? (
                maskAmount(fmtIdr(totalPremium), true)
              ) : (
                <AdminCountUp value={totalPremium} format={fmtIdr} />
              )}
            </p>
          </div>
          <span className="text-2xs font-bold uppercase tracking-wider text-white/70 shrink-0">
            semua order
          </span>
        </div>
      </InsurerHero>

      {/* Executive Quick-Action Launch Strip — mirrors Admin Dashboard */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5" role="navigation" aria-label="Aksi cepat insurer">
        {quickActions.map(act => (
          <button
            key={act.id}
            type="button"
            onClick={(e) => { triggerAdminRipple(e); act.onClick(); }}
            className="adm-ripple adm-press flex-shrink-0 inline-flex items-center gap-2 rounded-2xl border border-ds-border bg-ds-card px-3.5 py-2 text-xs font-bold text-ds-ink shadow-ds-sm hover:border-ds-admin-forest/40 hover:bg-ds-card2"
          >
            <ModuleIcon id={act.iconId} size={20} />
            <span>{act.label}</span>
            {act.count > 0 && (
              <span className="rounded-full bg-amber-400/90 px-1.5 py-0.5 text-2xs font-black text-emerald-950 leading-none">
                {act.count > 99 ? '99+' : act.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* KPI grid — aligned with Admin Dashboard elevated cards + deep-link */}
      <section>
        <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-ink3 mb-3">
          Ringkasan Pengajuan
        </p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {kpis.map(k => (
            <button
              key={k.label}
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate(k.tab); }}
              className="adm-ripple adm-press group text-left p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:-translate-y-0.5 hover:border-ds-green/40 hover:shadow-ds-md transition-all duration-200"
            >
              <div className="flex items-center justify-between">
                <span className="text-2xs font-black uppercase tracking-[0.16em] text-ds-ink3">
                  {k.label}
                </span>
                <span className={`inline-block w-2.5 h-2.5 rounded-full ${k.dot}`} />
              </div>
              <p className="mt-2.5 text-3xl leading-none font-black tracking-tight text-ds-ink tabular-nums">
                <AdminCountUp value={k.value} />
              </p>
              <p className="mt-1.5 text-2xs font-semibold text-ds-ink3 flex items-center justify-between">
                <span>{k.sub}</span>
                <ChevronRight size={12} className="opacity-0 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all" />
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Recent orders — searchable, Admin surface, privacy-aware */}
      {data.orders.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-ink3">
              Pengajuan Terbaru
            </p>
            <button
              type="button"
              onClick={(e) => { triggerAdminRipple(e); onNavigate('orders'); }}
              className="adm-press text-xs font-bold text-ds-admin-forest dark:text-emerald-400 inline-flex items-center gap-0.5 hover:underline"
            >
              Lihat semua <ChevronRight size={13} />
            </button>
          </div>

          <div className="relative">
            <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
            <input
              value={recentQuery}
              onChange={e => setRecentQuery(e.target.value)}
              placeholder="Cari nasabah / no. order / produk…"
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

          <div className="rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm overflow-hidden">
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
                      <p className="text-2xs font-mono text-ds-ink3 truncate">
                        {o.order_number} · {o.product_name}
                      </p>
                      <p className="text-2xs font-semibold text-ds-ink2 mt-0.5 tabular-nums">
                        {maskAmount(fmtIdr(o.total_premium), hideAmounts)}
                        {o.insurer_decision && (
                          <span className="ml-2 text-ds-ink3 font-normal">
                            · {o.insurer_decision === 'APPROVED' ? '✓ Disetujui'
                              : o.insurer_decision === 'REQUEST_INFO' ? '? Minta info'
                              : '✗ Ditolak'}
                          </span>
                        )}
                      </p>
                    </div>
                    <span className={`shrink-0 text-2xs font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${pill.cls}`}>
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
