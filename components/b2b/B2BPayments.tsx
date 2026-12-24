// B2BPayments — riwayat pembayaran klien B2B (batch massal + polis individual).
//
// Refinements:
//   - Animated B2BFilterTabs with live counts + contextual search input.
//   - Protocol-validated external invoice links via safeExternalUrl().
//   - Updated payment provider copy matching DOKU migration (cc48849).
//   - All typography obeys 11px text-2xs floor.

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { Banknote, RefreshCw, CheckCircle2, Clock, AlertCircle, ExternalLink, FileDown } from 'lucide-react';
import { Language } from '../../types';
import { getMyB2BPayments, b2bFriendlyError, type B2BPaymentEntry } from '../../services/b2bBulk';
import { formatIDR } from '../car-wizard/WizardUI';
import { safeExternalUrl } from '../../services/b2bSecurity';
import { EmptyState } from '../ui/EmptyState';
import {
  B2BGlass, B2BKpi, B2BKpiSkeleton, B2BPill, B2BSectionHeader, B2BFilterTabs, B2BSearchInput, B2BListSkeleton,
  B2BLoadErrorState,
  type B2BPillTone, type B2BFilterOption,
  humanizeStatus,
} from './dashboard/ui';

interface Props { lang: Language }

const STATUS_META: Record<string, { tone: B2BPillTone; id: string; en: string; icon: typeof CheckCircle2 }> = {
  PAID:     { tone: 'success', id: 'Lunas',       en: 'Paid',     icon: CheckCircle2 },
  PENDING:  { tone: 'warn',    id: 'Menunggu',    en: 'Pending',  icon: Clock },
  EXPIRED:  { tone: 'danger',  id: 'Kedaluwarsa', en: 'Expired',  icon: AlertCircle },
  FAILED:   { tone: 'danger',  id: 'Gagal',       en: 'Failed',   icon: AlertCircle },
  REFUNDED: { tone: 'neutral', id: 'Dikembalikan',en: 'Refunded', icon: AlertCircle },
};

type FilterKey = 'ALL' | 'PAID' | 'PENDING' | 'OTHER';

const fmtDate = (iso: string | null, lang: Language) => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
};

const B2BPayments: React.FC<Props> = ({ lang }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [rows, setRows] = useState<B2BPaymentEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState('');
  const PAGE_SIZE = 100;

  const load = useCallback(async (reset: boolean) => {
    setLoading(true);
    setLoadError('');
    const nextOffset = reset ? 0 : offset;
    try {
      const batch = await getMyB2BPayments({ limit: PAGE_SIZE, offset: nextOffset });
      setRows(prev => reset ? batch : [...prev, ...batch]);
      setHasMore(batch.length === PAGE_SIZE);
      setOffset(nextOffset + batch.length);
    } catch (err) {
      // Galat tidak boleh tampil sebagai "Belum ada pembayaran".
      setLoadError(b2bFriendlyError(err, lang === Language.EN));
    } finally {
      setLoading(false);
    }
  }, [offset, lang]);

  useEffect(() => { void load(true); }, []);

  const { totalPaid, totalPending, paidCount, pendingCount, otherCount } = useMemo(() => {
    let paid = 0, pending = 0, pc = 0, pdc = 0, oc = 0;
    for (const r of rows) {
      if (r.status === 'PAID') { paid += r.paid_amount ?? 0; pc += 1; }
      else if (r.status === 'PENDING') { pending += r.paid_amount ?? 0; pdc += 1; }
      else { oc += 1; }
    }
    return { totalPaid: paid, totalPending: pending, paidCount: pc, pendingCount: pdc, otherCount: oc };
  }, [rows]);

  const filterOptions: Array<B2BFilterOption<FilterKey>> = useMemo(() => [
    { id: 'ALL',     label: t('All', 'Semua'),            count: rows.length },
    { id: 'PAID',    label: t('Paid', 'Lunas'),           count: paidCount },
    { id: 'PENDING', label: t('Pending', 'Menunggu'),     count: pendingCount },
    { id: 'OTHER',   label: t('Other', 'Lainnya'),        count: otherCount },
  ], [rows.length, paidCount, pendingCount, otherCount, lang]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows
      .filter(r => {
        if (filter === 'ALL') return true;
        if (filter === 'OTHER') return r.status !== 'PAID' && r.status !== 'PENDING';
        return r.status === filter;
      })
      .filter(r => !q ||
        (r._title ?? '').toLowerCase().includes(q) ||
        (r._subtitle ?? '').toLowerCase().includes(q));
  }, [rows, filter, search]);

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-24">
      {/* KPI strip */}
      {loading && rows.length === 0 ? (
        <B2BKpiSkeleton />
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 b2b-stagger">
          <B2BKpi
            label={t('Total paid', 'Total lunas')}
            value={totalPaid}
            hint={t(`${paidCount} invoice(s)`, `${paidCount} invoice`)}
            tone="success"
            icon={CheckCircle2}
            format={formatIDR}
          />
          <B2BKpi
            label={t('Pending', 'Menunggu bayar')}
            value={totalPending}
            hint={t(`${pendingCount} invoice(s)`, `${pendingCount} invoice`)}
            tone={pendingCount > 0 ? 'warn' : 'default'}
            icon={Clock}
            format={formatIDR}
          />
          <B2BKpi
            label={t('Transactions', 'Transaksi')}
            value={rows.length}
            hint={t('all time', 'sepanjang waktu')}
            tone="default"
            icon={Banknote}
          />
          <B2BKpi
            label={t('This month', 'Bulan ini')}
            value={rows.filter(r => {
              if (r.status !== 'PAID' || !r.paid_at) return false;
              const d = new Date(r.paid_at);
              const now = new Date();
              return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
            }).reduce((s, r) => s + (r.paid_amount ?? 0), 0)}
            hint={t('paid this month', 'lunas bulan ini')}
            tone="accent"
            icon={Banknote}
            format={formatIDR}
          />
        </div>
      )}

      {/* Filter + list */}
      <B2BGlass className="p-5">
        <B2BSectionHeader
          title={t('Payment History', 'Riwayat Pembayaran')}
          subtitle={t('Invoices from bulk batches and individual policies.',
                      'Invoice dari batch massal dan polis individual.')}
          action={
            <div className="flex items-center gap-2 flex-wrap">
              <B2BSearchInput
                value={search}
                onChange={setSearch}
                placeholder={t('Search batch or policy…', 'Cari batch atau polis…')}
                className="w-44 sm:w-56"
              />
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={loading}
                aria-label={t('Reload', 'Muat ulang')}
                className="inline-flex items-center gap-1.5 text-2xs font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-50 px-2 py-1.5 rounded-lg hover:bg-emerald-50 transition-colors"
              >
                <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                {t('Reload', 'Muat ulang')}
              </button>
            </div>
          }
        />

        <B2BFilterTabs
          options={filterOptions}
          value={filter}
          onChange={setFilter}
          layoutId="b2b-payments-filter"
          className="mb-4"
        />

        {loading && rows.length === 0 ? (
          <B2BListSkeleton rows={5} />
        ) : loadError && rows.length === 0 ? (
          <B2BLoadErrorState
            title={t('Payments could not be loaded', 'Riwayat pembayaran belum bisa dimuat')}
            message={loadError}
            retryLabel={t('Try again', 'Coba lagi')}
            retrying={loading}
            onRetry={() => void load(true)}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            size="sm"
            title={filter === 'ALL' && !search
              ? t('No payments yet.', 'Belum ada pembayaran.')
              : t('No payments match this filter.', 'Tidak ada pembayaran sesuai filter.')}
          />
        ) : (
          <ol className="space-y-2.5 b2b-stagger">
            {visible.map((p) => {
              const meta = STATUS_META[p.status] ?? { tone: 'neutral' as B2BPillTone, id: humanizeStatus(p.status), en: humanizeStatus(p.status), icon: AlertCircle };
              const Icon = meta.icon;
              const safeUrl = safeExternalUrl(p.invoice_url);
              return (
                <li key={p.id} className="p-4 rounded-xl border border-neutral-200/70 hover:bg-white/60 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-black text-neutral-900 truncate">
                          {p._title}
                        </p>
                        <B2BPill tone={p._kind === 'batch' ? 'info' : 'accent'}>
                          {p._kind === 'batch' ? t('Batch', 'Batch') : t('Policy', 'Polis')}
                        </B2BPill>
                      </div>
                      {p._subtitle && (
                        <p className="text-xs text-neutral-500 truncate mt-0.5">{p._subtitle}</p>
                      )}
                      <p className="text-2xs text-neutral-500 mt-1 tabular-nums">
                        {t('Created', 'Dibuat')}: {fmtDate(p.created_at, lang)}
                        {p.paid_at && ` · ${t('Paid', 'Lunas')}: ${fmtDate(p.paid_at, lang)}`}
                        {p.expired_at && p.status === 'PENDING' && ` · ${t('Expires', 'Kedaluwarsa')}: ${fmtDate(p.expired_at, lang)}`}
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-sm font-black text-neutral-900 tabular-nums"
                         style={{ fontFamily: '"JetBrains Mono",monospace' }}>
                        {formatIDR(p.paid_amount ?? 0)}
                      </p>
                      <div className="mt-1 inline-flex items-center gap-1">
                        <Icon size={11} className="flex-shrink-0" />
                        <B2BPill tone={meta.tone}>
                          {lang === Language.EN ? meta.en : meta.id}
                        </B2BPill>
                      </div>
                    </div>
                  </div>

                  {safeUrl && (
                    <div className="mt-3 pt-3 border-t border-neutral-200/70 flex gap-2 flex-wrap">
                      {p.status === 'PENDING' && (
                        <a
                          href={safeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-2xs font-black uppercase tracking-widest text-white transition-all hover:-translate-y-0.5 active:scale-[0.97]"
                          style={{ background: 'linear-gradient(115deg, #135A2D 0%, #187038 100%)' }}
                        >
                          <ExternalLink size={11} /> {t('Pay now', 'Bayar sekarang')}
                        </a>
                      )}
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-2xs font-bold text-neutral-700 bg-white border border-neutral-200 hover:border-emerald-300 transition-all active:scale-[0.97]"
                      >
                        <FileDown size={11} /> {t('View invoice', 'Lihat invoice')}
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        )}

        {loadError && rows.length > 0 && (
          <p role="alert" className="pt-4 text-center text-xs font-medium text-rose-700">
            {loadError}{' '}
            <button type="button" onClick={() => void load(false)} className="font-bold underline underline-offset-2">
              {t('Try again', 'Coba lagi')}
            </button>
          </p>
        )}

        {hasMore && rows.length > 0 && !loadError && (
          <div className="pt-4 flex justify-center">
            <button
              type="button"
              onClick={() => void load(false)}
              disabled={loading}
              className="text-xs font-bold text-emerald-600 hover:text-emerald-800 disabled:opacity-50"
            >
              {loading ? t('Loading…', 'Memuat…') : t('Load older', 'Muat lebih lama')}
            </button>
          </div>
        )}
      </B2BGlass>

      <p className="text-2xs text-neutral-500 leading-relaxed text-center">
        {t(
          'Invoices and receipts are issued via our official payment gateway (DOKU). For reconciliation questions contact SurePath finance.',
          'Invoice dan kuitansi diterbitkan melalui gerbang pembayaran resmi (DOKU). Untuk pertanyaan rekonsiliasi, hubungi keuangan SurePath.',
        )}
      </p>
    </div>
  );
};

export default B2BPayments;
