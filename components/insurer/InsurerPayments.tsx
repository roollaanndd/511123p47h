// InsurerPayments.tsx — Bayar tab. Payment list + reconciliation summary.

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Clock, Eye, EyeOff, Search, X } from 'lucide-react';
import { Language } from '../../types';
import { AgentEmpty } from '../agent/AgentArt';
import { useToast } from '../ui';
import { GlassSkeletonList } from '../shared/glass';
import { useT } from '../../src/i18n';
import { listInsurerPayments, type InsurerPayment } from '../../services/insurerService';
import {
  INSURER_HIDE_AMOUNTS_KEY,
  maskAmount,
  sanitizeCsvCell,
} from '../../services/opsInsurerSecurity';
import { AdminCountUp, AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import InsurerHero from './InsurerHero';
import LoadFailed from '../shared/LoadFailed';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';

interface Props {
  authToken: string;
  lang: Language;
  refreshTick: number;
}

const STATUS_TABS = [
  { id: 'PAID',    label: 'Lunas' },
  { id: 'PENDING', label: 'Pending' },
  { id: 'ALL',     label: 'Semua' },
] as const;

const fmtIdr = (n: number | null) => n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

// The gateway returns payment_method as a raw enum (VIRTUAL_ACCOUNT, EWALLET).
// Printed verbatim it is both shouty and long enough to wrap the meta line.
const humanMethod = (m: string | null) =>
  m ? m.toLowerCase().split('_').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') : '-';

// dd/mm/yyyy HH.mm — the seconds in toLocaleString() cost a line and settle
// nothing an insurer reconciles against.
const shortStamp = (iso: string) => {
  const d = new Date(iso);
  const p2 = (n: number) => String(n).padStart(2, '0');
  return `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()} ${p2(d.getHours())}.${p2(d.getMinutes())}`;
};

const InsurerPayments: React.FC<Props> = ({ authToken, lang, refreshTick }) => {
  const t = useT(lang);
  void t; // i18n helper — strings will be translated incrementally
  const toast = useToast();
  const [allPayments, setAllPayments] = useState<InsurerPayment[]>([]);
  const [activeStatus, setActiveStatus] = useState<string>('PAID');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try { return sessionStorage.getItem(INSURER_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });

  const togglePrivacy = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAdminRipple(e);
    setHideAmounts(prev => {
      const next = !prev;
      try { sessionStorage.setItem(INSURER_HIDE_AMOUNTS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setLoadError(null);
    try {
      const data = await listInsurerPayments(authToken);
      setAllPayments(data);
    } catch (e: any) {
      console.error('InsurerPayments load:', e);
      const message = e?.message ?? 'Gagal memuat pembayaran.';
      setLoadError(message);
      if (!silent) toast.error(`Gagal memuat pembayaran: ${message}`);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [authToken, toast]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [load, refreshTick]);

  const filtered = allPayments.filter(p => {
    if (activeStatus !== 'ALL' && p.status !== activeStatus) return false;
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return (p.order_number ?? '').toLowerCase().includes(q)
      || (p.client_name ?? '').toLowerCase().includes(q)
      || (p.product_name ?? '').toLowerCase().includes(q);
  });

  const paidCount = allPayments.filter(p => p.status === 'PAID').length;
  const pendingCount = allPayments.filter(p => p.status === 'PENDING').length;
  const totalPaid = allPayments.filter(p => p.status === 'PAID').reduce((s, p) => s + (p.paid_amount ?? p.amount ?? 0), 0);
  const totalPending = allPayments.filter(p => p.status === 'PENDING').reduce((s, p) => s + (p.amount ?? 0), 0);

  const buildPaymentReportSpec = () => ({
    filenameBase: 'SurePath-Laporan-Pembayaran-Insurer',
    title: 'Laporan Pembayaran Premi Insurer',
    subtitle: `Status filter: ${activeStatus}`,
    sheetName: 'Pembayaran Premi',
    summary: [
      { label: 'Total Lunas', value: fmtIdr(totalPaid) },
      { label: 'Total Pending', value: fmtIdr(totalPending) },
      { label: 'Jumlah Lunas', value: String(paidCount) },
      { label: 'Jumlah Pending', value: String(pendingCount) },
    ],
    columns: [
      { header: 'No. Order', width: 18, value: (p: typeof allPayments[number]) => p.order_number ?? p.order_id.slice(0, 8) },
      { header: 'Nasabah', width: 22, value: (p: typeof allPayments[number]) => p.client_name ?? '-' },
      { header: 'Produk', width: 22, value: (p: typeof allPayments[number]) => p.product_name ?? '-' },
      { header: 'Nominal (IDR)', width: 18, align: 'right' as const, value: (p: typeof allPayments[number]) => p.paid_amount ?? p.amount ?? 0 },
      { header: 'Status', width: 14, value: (p: typeof allPayments[number]) => p.status },
      { header: 'Metode', width: 18, value: (p: typeof allPayments[number]) => `${p.payment_method ?? '-'} ${p.payment_channel ?? ''}`.trim() },
      { header: 'Tanggal Bayar', width: 20, value: (p: typeof allPayments[number]) => (p.paid_at ? new Date(p.paid_at).toLocaleString('id-ID') : '-') },
    ],
    rows: allPayments,
  });
  void sanitizeCsvCell;

  // Belum pernah berhasil dimuat: jangan tampilkan total Rp 0 atau "Tidak ada pembayaran".
  if (!loading && loadError && allPayments.length === 0) {
    return <div className="px-5 pt-5"><LoadFailed what="Pembayaran" onRetry={() => void load()} /></div>;
  }

  if (loading) {
    return (
      <div className="px-5 pt-5">
        <GlassSkeletonList rows={4} label="Memuat pembayaran…" />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-4 pb-4">
      <InsurerHero
        eyebrow="Rekonsiliasi & Premi"
        title="Notifikasi Pembayaran"
        description="Pantau pembayaran premi setiap polis yang Anda terbitkan."
        actions={
          <>
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-pressed={hideAmounts}
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 dark:border-white/20 bg-neutral-100/90 dark:bg-white/10 text-neutral-700 dark:text-white backdrop-blur-sm hover:border-emerald-400/60"
            >
              {hideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <PolicyReportExportMenu
              getSpec={buildPaymentReportSpec}
              label="Laporan"
              variant="compact"
              disabled={allPayments.length === 0}
              onExported={(fmt) => toast.success(`Laporan pembayaran ${fmt.toUpperCase()} berhasil diunduh`)}
              onError={() => toast.error('Gagal mengekspor laporan pembayaran')}
            />
          </>
        }
      />

      {loadError && (
        <div role="alert" className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-500/10 p-4">
          <p className="text-xs font-semibold text-rose-900 dark:text-rose-200">Data mungkin belum terbaru: {loadError}</p>
          <button type="button" onClick={() => void load()} className="shrink-0 text-xs font-bold text-rose-800 underline dark:text-rose-200">Coba lagi</button>
        </div>
      )}

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-ds-admin-lime-tint flex items-center justify-center">
              <CheckCircle2 size={18} className="text-ds-admin-forest" />
            </div>
            <span className="text-2xs font-black uppercase tracking-wider text-ds-ink3 bg-ds-card2 px-2 py-0.5 rounded-full tabular-nums">
              {paidCount}
            </span>
          </div>
          <p className="text-2xs font-black text-ds-ink3 uppercase tracking-wider mt-2.5">Total Lunas</p>
          <p className="text-base font-black text-ds-green mt-1 tabular-nums leading-none whitespace-nowrap">
            {hideAmounts ? maskAmount(fmtIdr(totalPaid), true) : <AdminCountUp value={totalPaid} format={fmtIdr} />}
          </p>
        </div>
        <div className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm">
          <div className="flex items-center justify-between">
            <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/30 flex items-center justify-center">
              <Clock size={18} className="text-ds-amber" />
            </div>
            <span className="text-2xs font-black uppercase tracking-wider text-ds-ink3 bg-ds-card2 px-2 py-0.5 rounded-full tabular-nums">
              {pendingCount}
            </span>
          </div>
          <p className="text-2xs font-black text-ds-ink3 uppercase tracking-wider mt-2.5">Total Pending</p>
          <p className="text-base font-black text-ds-amber mt-1 tabular-nums leading-none whitespace-nowrap">
            {hideAmounts ? maskAmount(fmtIdr(totalPending), true) : <AdminCountUp value={totalPending} format={fmtIdr} />}
          </p>
        </div>
      </div>

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari order / nasabah / produk…"
          aria-label="Cari pembayaran"
          className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-ds-card border border-ds-border text-sm text-ds-ink placeholder-ds-ink3 outline-none focus:border-ds-admin-forest transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <AdminSegmentedTabs
        options={STATUS_TABS.map(s => ({
          id: s.id,
          label: s.label,
          count: s.id === 'ALL' ? allPayments.length : s.id === 'PAID' ? paidCount : pendingCount,
        }))}
        value={activeStatus}
        onChange={setActiveStatus}
        layoutId="ins-payments-status"
        ariaLabel="Filter status pembayaran"
        className="w-full"
      />

      {filtered.length === 0 ? (
        <AgentEmpty
          title="Tidak ada pembayaran"
          desc="Notifikasi pembayaran akan muncul di sini saat nasabah membayar premi."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map(p => (
            <div key={p.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md transition-all">
              <div className="flex items-start justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-mono text-ds-ink3">{p.order_number ?? p.order_id.slice(0, 8)}</p>
                  <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{p.client_name ?? '-'}</p>
                  <p className="text-xs text-ds-ink2 mt-0.5">{p.product_name ?? '-'}</p>
                  <p className="text-sm font-black text-ds-green mt-1 tabular-nums">
                    {maskAmount(fmtIdr(p.paid_amount ?? p.amount), hideAmounts)}
                  </p>
                  <div className="flex items-center gap-1.5 mt-2 text-2xs text-ds-ink3 min-w-0">
                    <span className="truncate">{humanMethod(p.payment_method)}{p.payment_channel ? ` · ${p.payment_channel}` : ''}</span>
                    {p.paid_at && <span className="shrink-0 tabular-nums">· {shortStamp(p.paid_at)}</span>}
                  </div>
                </div>
                <span className={`text-2xs font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${
                  p.status === 'PAID' ? 'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400'
                  : p.status === 'PENDING' ? 'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400'
                  : 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400'
                }`}>
                  {p.status}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default InsurerPayments;
