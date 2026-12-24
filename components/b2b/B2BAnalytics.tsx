// B2BAnalytics — analitik belanja klien B2B dengan grafik interaktif (hover
// tooltip pada tren 12 bulan) dan ekspor ringkasan portofolio CSV aman formula.

import React, { useMemo, useState } from 'react';
import { TrendingUp, Banknote, PieChart as PieIcon, Clock, Layers, Shield, Download } from 'lucide-react';
import { Language } from '../../types';
import { monthToDateGrowth } from '../../services/periodGrowth';
import type { SpB2BSubmission, SpB2BQuote } from '../../services/supabaseService';
import type { SpB2BBatch } from '../../services/b2bBulk';
import { formatIDR } from '../car-wizard/WizardUI';
import { sanitizeCsvCell } from '../../services/b2bSecurity';
import { B2BGlass, B2BKpi, B2BKpiSkeleton, B2BSectionHeader, B2BButton, humanizeStatus } from './dashboard/ui';

interface Props {
  submissions: SpB2BSubmission[];
  quotes: SpB2BQuote[];
  bulkBatches: SpB2BBatch[];
  lang: Language;
  loading?: boolean;
}

const PRODUCT_LABEL: Record<string, { id: string; en: string; tone: string }> = {
  FLEET_MV:     { id: 'Fleet MV',     en: 'Fleet MV',     tone: '#187038' },
  BONDING:      { id: 'Bonding',      en: 'Bonding',      tone: '#1f8f80' },
  GROUP_HEALTH: { id: 'Group Health', en: 'Group Health', tone: '#4e9a3a' },
};

const STATUS_TONE: Record<string, string> = {
  DRAFT:     '#737373',
  SUBMITTED: '#1f8f80',
  INVOICED:  '#f59e0b',
  PAID:      '#4e9a3a',
  ISSUED:    '#2B8040',
  CANCELLED: '#ef4444',
};

const HBar: React.FC<{ label: string; value: number; max: number; color: string; valueLabel?: string }> = ({ label, value, max, color, valueLabel }) => {
  const w = max > 0 ? Math.max(3, (value / max) * 100) : 3;
  return (
    <div className="flex items-center gap-3">
      <span className="text-xs font-bold text-neutral-600 w-28 flex-shrink-0 truncate">{label}</span>
      <div className="flex-1 bg-neutral-100 rounded-full h-2.5 overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500 ease-out"
          style={{ width: `${w}%`, background: color }}
        />
      </div>
      <span className="text-xs font-black text-neutral-900 tabular-nums w-24 text-right flex-shrink-0">
        {valueLabel ?? value.toLocaleString('id-ID')}
      </span>
    </div>
  );
};

// Interactive SVG vertical bar chart for 12-month trends with hover/tap readout.
const MonthlyBars: React.FC<{ data: { label: string; fullLabel: string; value: number }[]; lang: Language }> = ({ data, lang }) => {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const max = Math.max(1, ...data.map(d => d.value));
  const H = 148, W = 520, slot = W / data.length, barW = slot * 0.56;
  const active = activeIdx !== null ? data[activeIdx] : null;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between min-h-[24px] text-xs">
        {active ? (
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold">
            <span>{active.fullLabel}:</span>
            <span className="font-mono font-black tabular-nums">{formatIDR(active.value)}</span>
          </div>
        ) : (
          <span className="text-2xs text-neutral-400">
            {lang === Language.EN ? 'Hover or tap a month to inspect exact spend.' : 'Arahkan kursor atau pilih bulan untuk melihat nominal detail.'}
          </span>
        )}
        <span className="text-2xs font-bold text-neutral-400 tabular-nums">
          {lang === Language.EN ? 'Peak:' : 'Puncak:'} {formatIDR(max === 1 && data.every(d => d.value === 0) ? 0 : max)}
        </span>
      </div>

      <svg viewBox={`0 0 ${W} ${H + 26}`} className="w-full h-auto select-none" role="img" aria-label="Monthly premium">
        {/* Subtle horizontal reference gridlines */}
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <line
            key={f}
            x1={0}
            x2={W}
            y1={H - H * f}
            y2={H - H * f}
            stroke="rgba(148,163,184,0.18)"
            strokeDasharray="3 3"
          />
        ))}
        {data.map((d, i) => {
          const cx = (i + 0.5) * slot;
          const h = Math.max(d.value > 0 ? 4 : 2, (d.value / max) * H);
          const y = H - h;
          const isHot = activeIdx === i;
          return (
            <g
              key={d.fullLabel}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(i)}
              onMouseLeave={() => setActiveIdx(null)}
              onClick={() => setActiveIdx(prev => (prev === i ? null : i))}
            >
              {/* Invisible wide hit-target for easy hovering */}
              <rect x={i * slot} y={0} width={slot} height={H + 24} fill="transparent" />
              <rect
                x={cx - barW / 2}
                y={y}
                width={barW}
                height={h}
                rx="4"
                fill={isHot ? 'url(#b2b-bar-grad-hot)' : 'url(#b2b-bar-grad)'}
                style={{ transition: 'opacity 180ms ease, filter 180ms ease' }}
                opacity={activeIdx !== null && !isHot ? 0.45 : 1}
              />
              <text
                x={cx}
                y={H + 16}
                textAnchor="middle"
                className={isHot ? 'fill-emerald-600' : 'fill-neutral-500'}
                style={{ fontSize: 10, fontWeight: isHot ? 800 : 700 }}
              >
                {d.label}
              </text>
            </g>
          );
        })}
        <defs>
          <linearGradient id="b2b-bar-grad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#8DC63F" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#8DC63F" stopOpacity="0.4" />
          </linearGradient>
          <linearGradient id="b2b-bar-grad-hot" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#187038" stopOpacity="1" />
            <stop offset="100%" stopColor="#135A2D" stopOpacity="0.9" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  );
};

const B2BAnalytics: React.FC<Props> = ({ submissions, quotes, bulkBatches, lang, loading = false }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);

  const stats = useMemo(() => {
    const paidBatches = bulkBatches.filter(b => b.status === 'PAID' || b.status === 'ISSUED');
    const openBatches = bulkBatches.filter(b => b.status === 'SUBMITTED' || b.status === 'INVOICED');
    // Tahun berjalan sungguhan (sebelumnya label "YTD" menjumlah semua waktu).
    // Tanggal lunas tidak disimpan di batch; acuannya sama dengan grafik
    // bulanan: tanggal terbit, lalu pembaruan terakhir, lalu tanggal dibuat.
    const thisYear = new Date().getFullYear();
    const paidDate = (b: SpB2BBatch) => b.issued_at ?? b.updated_at ?? b.created_at;
    const paidYtdBatches = paidBatches.filter(b => {
      const iso = paidDate(b);
      return !!iso && new Date(iso).getFullYear() === thisYear;
    });
    const premiumYtd = paidYtdBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0);
    const premiumAllTime = paidBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0);
    const openExposure = openBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0);
    const avgPerBatch = paidBatches.length > 0 ? premiumAllTime / paidBatches.length : 0;
    const totalUnits = bulkBatches.reduce((s, b) => s + (b.item_count ?? 0), 0);

    const now = new Date();
    const buckets = new Map<string, number>();
    for (let i = 11; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      buckets.set(key, 0);
    }
    for (const b of paidBatches) {
      const iso = b.issued_at ?? b.updated_at ?? b.created_at;
      if (!iso) continue;
      const d = new Date(iso);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (buckets.has(key)) buckets.set(key, (buckets.get(key) ?? 0) + (b.total_amount ?? 0));
    }
    const monthly = [...buckets.entries()].map(([key, value]) => {
      const [y, m] = key.split('-').map(Number);
      const dt = new Date(y, m - 1, 1);
      return {
        label: dt.toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { month: 'short' }),
        fullLabel: dt.toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric' }),
        value,
      };
    });

    const growth = monthToDateGrowth(paidBatches.map(b => ({ date: paidDate(b), amount: b.total_amount })), now);

    const productCounts: Record<string, number> = {};
    for (const s of submissions) {
      productCounts[s.product_type ?? 'OTHER'] = (productCounts[s.product_type ?? 'OTHER'] ?? 0) + 1;
    }

    const insurerPremium: Record<string, number> = {};
    for (const b of paidBatches) {
      const key = b.insurer_name ?? t('Unassigned', 'Belum ditugaskan');
      insurerPremium[key] = (insurerPremium[key] ?? 0) + (b.total_amount ?? 0);
    }
    const topInsurers = Object.entries(insurerPremium)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    const statusCounts: Record<string, number> = {};
    for (const b of bulkBatches) {
      statusCounts[b.status] = (statusCounts[b.status] ?? 0) + 1;
    }

    return {
      premiumYtd, openExposure, avgPerBatch, totalUnits,
      paidCount: paidBatches.length, paidYtdCount: paidYtdBatches.length, openCount: openBatches.length,
      monthly, growth,
      productCounts, topInsurers, statusCounts,
    };
  }, [submissions, quotes, bulkBatches, lang]);

  const exportCsv = () => {
    const lines = [
      'month,paid_premium_idr',
      ...stats.monthly.map(m => `${sanitizeCsvCell(m.fullLabel, true)},${sanitizeCsvCell(m.value)}`),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SurePath-B2B-Analytics-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const productMax = Math.max(1, ...Object.values(stats.productCounts));
  const insurerMax = Math.max(1, ...stats.topInsurers.map(([, v]) => v));
  const statusMax = Math.max(1, ...Object.values(stats.statusCounts));

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-5 pb-6">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
        </div>
        <B2BGlass className="p-6">
          <div className="h-44 w-full rounded-2xl b2b-skel" />
        </B2BGlass>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 b2b-stagger">
        <B2BKpi
          label={t('Premium paid this year', 'Premi lunas tahun ini')}
          value={stats.premiumYtd}
          hint={t(`${stats.paidYtdCount} batch paid this year`, `${stats.paidYtdCount} batch lunas tahun ini`)}
          tone="success"
          icon={Banknote}
          format={formatIDR}
        />
        <B2BKpi
          label={t('Premium not yet paid', 'Premi belum lunas')}
          value={stats.openExposure}
          hint={t(`${stats.openCount} batch pending`, `${stats.openCount} batch berjalan`)}
          tone={stats.openCount > 0 ? 'warn' : 'default'}
          icon={Clock}
          format={formatIDR}
        />
        <B2BKpi
          label={t('Avg per batch', 'Rata-rata per batch')}
          value={stats.avgPerBatch}
          hint={t('all paid batches', 'seluruh batch lunas')}
          tone="accent"
          icon={PieIcon}
          format={formatIDR}
        />
        <B2BKpi
          label={t('Compared with last month', 'Dibanding bulan lalu')}
          value={stats.growth.pct === null ? t('Nothing to compare yet', 'Belum ada pembanding') : Math.round(stats.growth.pct)}
          hint={t(
            `This month so far ${formatIDR(stats.growth.current)}, last month up to day ${stats.growth.previousUntil.getDate()} ${formatIDR(stats.growth.previous)}`,
            `Bulan ini ${formatIDR(stats.growth.current)}, bulan lalu s.d. tanggal ${stats.growth.previousUntil.getDate()} ${formatIDR(stats.growth.previous)}`,
          )}
          tone={stats.growth.pct === null ? 'default' : stats.growth.pct >= 0 ? 'success' : 'spark'}
          icon={TrendingUp}
          format={(n) => `${n >= 0 ? '+' : ''}${n}%`}
        />
      </div>

      <B2BGlass className="p-6">
        <B2BSectionHeader
          title={t('12-Month Premium Trend', 'Tren Premi 12 Bulan')}
          subtitle={t('Based on paid or issued batches.', 'Berdasarkan batch yang telah lunas atau terbit.')}
          action={
            <B2BButton variant="ghost" icon={Download} onClick={exportCsv}>
              {t('Export CSV', 'Ekspor CSV')}
            </B2BButton>
          }
        />
        <div className="pt-2">
          <MonthlyBars data={stats.monthly} lang={lang} />
        </div>
      </B2BGlass>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-5">
        <B2BGlass className="p-5">
          <B2BSectionHeader
            title={t('Product Mix', 'Bauran Produk')}
            subtitle={t('All submissions', 'Semua pengajuan')}
          />
          {Object.keys(stats.productCounts).length === 0 ? (
            <p className="text-xs text-neutral-500 py-6 text-center">
              {t('No submissions yet.', 'Belum ada pengajuan.')}
            </p>
          ) : (
            <div className="space-y-3 pt-2">
              {Object.entries(stats.productCounts).sort((a, b) => b[1] - a[1]).map(([code, count]) => {
                const meta = PRODUCT_LABEL[code] ?? { id: code, en: code, tone: '#737373' };
                return (
                  <HBar
                    key={code}
                    label={lang === Language.EN ? meta.en : meta.id}
                    value={count}
                    max={productMax}
                    color={meta.tone}
                  />
                );
              })}
            </div>
          )}
        </B2BGlass>

        <B2BGlass className="p-5">
          <B2BSectionHeader
            title={t('Top Insurers', 'Penanggung Teratas')}
            subtitle={t('By premium paid', 'Berdasarkan premi lunas')}
          />
          {stats.topInsurers.length === 0 ? (
            <div className="text-xs text-neutral-500 py-6 text-center">
              <Shield size={24} className="mx-auto text-neutral-300 mb-2" />
              {t('No paid batches yet.', 'Belum ada batch lunas.')}
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {stats.topInsurers.map(([name, premium], i) => (
                <HBar
                  key={name}
                  label={name}
                  value={premium}
                  max={insurerMax}
                  color={['#187038', '#8DC63F', '#149080', '#F5B335', '#737373'][i] ?? '#737373'}
                  valueLabel={formatIDR(premium)}
                />
              ))}
            </div>
          )}
        </B2BGlass>

        <B2BGlass className="p-5">
          <B2BSectionHeader
            title={t('Batch Status', 'Status Batch')}
            subtitle={t('All time', 'Sepanjang waktu')}
          />
          {Object.keys(stats.statusCounts).length === 0 ? (
            <div className="text-xs text-neutral-500 py-6 text-center">
              <Layers size={24} className="mx-auto text-neutral-300 mb-2" />
              {t('No batches yet.', 'Belum ada batch.')}
            </div>
          ) : (
            <div className="space-y-3 pt-2">
              {Object.entries(stats.statusCounts).sort((a, b) => b[1] - a[1]).map(([status, count]) => (
                <HBar
                  key={status}
                  label={humanizeStatus(status)}
                  value={count}
                  max={statusMax}
                  color={STATUS_TONE[status] ?? '#737373'}
                />
              ))}
            </div>
          )}
        </B2BGlass>
      </div>

      <B2BGlass className="p-5">
        <p className="text-2xs font-black uppercase tracking-widest text-neutral-500 mb-3">
          {t('Portfolio Summary', 'Ringkasan Portofolio')}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <p className="text-neutral-500">{t('Total units', 'Total unit')}</p>
            <p className="text-sm font-black text-neutral-900 tabular-nums mt-0.5">{stats.totalUnits.toLocaleString('id-ID')}</p>
          </div>
          <div>
            <p className="text-neutral-500">{t('All submissions', 'Semua pengajuan')}</p>
            <p className="text-sm font-black text-neutral-900 tabular-nums mt-0.5">{submissions.length}</p>
          </div>
          <div>
            <p className="text-neutral-500">{t('All batches', 'Semua batch')}</p>
            <p className="text-sm font-black text-neutral-900 tabular-nums mt-0.5">{bulkBatches.length}</p>
          </div>
          <div>
            <p className="text-neutral-500">{t('Active quotes', 'Penawaran aktif')}</p>
            <p className="text-sm font-black text-neutral-900 tabular-nums mt-0.5">{quotes.filter(q => q.status === 'PENDING').length}</p>
          </div>
        </div>
      </B2BGlass>
    </div>
  );
};

export default B2BAnalytics;
