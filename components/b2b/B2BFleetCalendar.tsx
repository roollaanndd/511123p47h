// B2BFleetCalendar — the fleet's renewal calendar & 90-day batch renewal radar.
//
// Security & flow refinements:
//   - Neutralizes CSV formula injection (CWE-1236) via sanitizeCsvCell() in
//     both fleetCsv() and batchRenewalsCsv().
//   - Adds animated urgency filter tabs + search on the 90-day batch renewal
//     radar, plus direct CSV export of expiring batch units.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Download, AlertTriangle, ShieldCheck, Truck, RefreshCw } from 'lucide-react';
import { Language } from '../../types';
import {
  getCustomerOrders, getMyB2BFleetRenewals, b2bFriendlyError, type B2BFleetRenewalItem,
} from '../../services/supabaseService';
import {
  buildRenewalQueue, TIER_LABEL_ID, TIER_LABEL_EN,
  formatEndDate, type RenewalCandidate,
} from '../../services/renewalEngine';
import { sanitizeCsvCell } from '../../services/b2bSecurity';
import {
  B2BGlass, B2BKpi, B2BKpiSkeleton, B2BPill, B2BButton, B2BFilterTabs, B2BSearchInput, B2BListSkeleton,
  B2BLoadErrorState,
  type B2BPillTone, type B2BFilterOption,
} from './dashboard/ui';
import { EmptyState } from '../ui/EmptyState';

/** Deterministic, formula-safe CSV (finance-calendar paste). */
export function fleetCsv(queue: RenewalCandidate[]): string {
  const head = 'policy_number,product,end_date,tier,days_left';
  const rows = queue.map(q => [
    sanitizeCsvCell(q.policyNumber),
    sanitizeCsvCell(q.productName, true),
    sanitizeCsvCell(q.endDate.slice(0, 10)),
    sanitizeCsvCell(q.tier),
    sanitizeCsvCell(String(q.daysLeft)),
  ].join(','));
  return [head, ...rows].join('\n');
}

/** Formula-safe CSV export for the 90-day batch renewal radar. */
export function batchRenewalsCsv(items: B2BFleetRenewalItem[]): string {
  const head = 'batch_number,nasabah_name,plate_no,vehicle,coverage_end_date,urgency,days_remaining';
  const rows = items.map(r => [
    sanitizeCsvCell(r.batch_number ?? ''),
    sanitizeCsvCell(r.nasabah_name, true),
    sanitizeCsvCell(r.plate_no ?? ''),
    sanitizeCsvCell([r.make, r.model].filter(Boolean).join(' '), true),
    sanitizeCsvCell(r.coverage_end_date.slice(0, 10)),
    sanitizeCsvCell(r.urgency),
    sanitizeCsvCell(String(r.days_remaining)),
  ].join(','));
  return [head, ...rows].join('\n');
}

const TIER_TONE: Record<string, B2BPillTone> = {
  HEALTHY:  'success',
  SOON:     'warn',
  CRITICAL: 'warn',
  EXPIRED:  'danger',
};

const RENEWAL_TONE: Record<B2BFleetRenewalItem['urgency'], B2BPillTone> = {
  CRITICAL: 'danger',
  SOON:     'warn',
  PLANNED:  'info',
};
const RENEWAL_LABEL: Record<B2BFleetRenewalItem['urgency'], { en: string; id: string }> = {
  CRITICAL: { en: 'Critical', id: 'Kritis' },
  SOON:     { en: 'Soon',     id: 'Segera' },
  PLANNED:  { en: 'Planned',  id: 'Terjadwal' },
};

interface Props {
  lang: Language;
  /** id akun klien B2B (sp_users.id). Hanya polis yang dipegang akun ini yang dihitung. */
  clientId?: string;
}

const B2BFleetCalendar: React.FC<Props> = ({ lang, clientId }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [orders, setOrders] = useState<Awaited<ReturnType<typeof getCustomerOrders>>>([]);
  const [loading, setLoading] = useState(true);
  const [ordersError, setOrdersError] = useState('');
  const [renewals, setRenewals] = useState<B2BFleetRenewalItem[]>([]);
  const [renewalError, setRenewalError] = useState('');
  const [renewalLoading, setRenewalLoading] = useState(true);
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | 'CRITICAL' | 'SOON' | 'PLANNED'>('ALL');
  const [renewalSearch, setRenewalSearch] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const reload = useCallback(() => setReloadKey(k => k + 1), []);

  useEffect(() => {
    let alive = true;
    const en = lang === Language.EN;
    setLoading(true); setOrdersError('');
    setRenewalLoading(true); setRenewalError('');
    // get_my_orders mengembalikan order di mana akun ini agen ATAU pemegang
    // polis (maks. 100, semua kanal). Kalender armada hanya menghitung polis
    // yang dipegang akun klien B2B ini (client_id = akun ini) — definisi yang
    // sama dengan b2b_my_payments — bukan order ritel yang dijual akun ini
    // sebagai agen.
    getCustomerOrders(clientId ?? '', true)
      .then(o => {
        if (!alive) return;
        setOrders(clientId ? o.filter(x => x.client_id === clientId) : []);
      })
      .catch(err => { if (alive) setOrdersError(b2bFriendlyError(err, en)); })
      .finally(() => { if (alive) setLoading(false); });
    getMyB2BFleetRenewals(90)
      .then(items => { if (alive) setRenewals(items); })
      .catch(err => { if (alive) setRenewalError(b2bFriendlyError(err, en)); })
      .finally(() => { if (alive) setRenewalLoading(false); });
    return () => { alive = false; };
  }, [clientId, reloadKey, lang]);

  const queue = useMemo(() => buildRenewalQueue(orders), [orders]);
  const dueSoon = queue.filter(q => q.tier === 'CRITICAL' || q.tier === 'SOON').length;
  const expired = queue.filter(q => q.tier === 'EXPIRED').length;

  const urgencyOptions: Array<B2BFilterOption<'ALL' | 'CRITICAL' | 'SOON' | 'PLANNED'>> = useMemo(() => [
    { id: 'ALL',      label: t('All', 'Semua'),          count: renewals.length },
    { id: 'CRITICAL', label: t('Critical', 'Kritis'),    count: renewals.filter(r => r.urgency === 'CRITICAL').length },
    { id: 'SOON',     label: t('Soon', 'Segera'),        count: renewals.filter(r => r.urgency === 'SOON').length },
    { id: 'PLANNED',  label: t('Planned', 'Terjadwal'),  count: renewals.filter(r => r.urgency === 'PLANNED').length },
  ], [renewals, lang]);

  const filteredRenewals = useMemo(() => {
    const q = renewalSearch.trim().toLowerCase();
    return renewals.filter(r => {
      if (urgencyFilter !== 'ALL' && r.urgency !== urgencyFilter) return false;
      if (!q) return true;
      return (
        r.nasabah_name.toLowerCase().includes(q) ||
        (r.plate_no ?? '').toLowerCase().includes(q) ||
        (r.batch_number ?? '').toLowerCase().includes(q) ||
        (r.make ?? '').toLowerCase().includes(q) ||
        (r.model ?? '').toLowerCase().includes(q)
      );
    });
  }, [renewals, urgencyFilter, renewalSearch]);

  const months = useMemo(() => {
    const map = new Map<string, RenewalCandidate[]>();
    for (const q of queue) {
      const key = (q.endDate ?? '').slice(0, 7);
      if (!key) continue;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(q);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [queue]);

  const monthLabel = (key: string) => {
    const d = new Date(`${key}-01T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return key;
    return d.toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', { month: 'long', year: 'numeric' });
  };

  const triggerDownload = (content: string, filename: string) => {
    const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadCsv = () => {
    triggerDownload(fleetCsv(queue), `SurePath-Fleet-Renewal-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  const downloadRenewalsCsv = () => {
    triggerDownload(batchRenewalsCsv(filteredRenewals), `SurePath-Batch-Renewals-${new Date().toISOString().slice(0, 10)}.csv`);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-24">
      {/* KPI row */}
      {loading ? (
        <B2BKpiSkeleton />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 lg:gap-4 b2b-stagger">
          <B2BKpi
            label={t('Covered units', 'Unit terlindungi')}
            value={queue.length}
            tone="success"
            icon={ShieldCheck}
          />
          <B2BKpi
            label={t('Due ≤30 days', 'Tempo ≤30 hari')}
            value={dueSoon + renewals.filter(r => r.days_remaining <= 30).length}
            tone={(dueSoon + renewals.filter(r => r.days_remaining <= 30).length) > 0 ? 'warn' : 'default'}
            icon={CalendarDays}
          />
          <B2BKpi
            label={t('Expired', 'Kedaluwarsa')}
            value={expired}
            tone={expired > 0 ? 'spark' : 'default'}
            icon={AlertTriangle}
          />
        </div>
      )}

      {/* CSV export bar */}
      <B2BGlass className="p-5 flex items-center justify-between gap-3 flex-wrap">
        <p className="text-xs text-neutral-500 m-0 pr-3">
          {t('Renewal schedule for the finance calendar (formula-safe CSV).',
             'Jadwal perpanjangan untuk kalender keuangan (CSV aman dari formula).')}
        </p>
        <div className="flex items-center gap-2">
          {renewals.length > 0 && (
            <B2BButton variant="ghost" icon={Download} onClick={downloadRenewalsCsv}>
              {t('Batch Radar CSV', 'CSV Radar Batch')}
            </B2BButton>
          )}
          <B2BButton
            variant="primary"
            icon={Download}
            onClick={downloadCsv}
            disabled={queue.length === 0}
          >
            {t('Policy CSV', 'CSV Polis')}
          </B2BButton>
        </div>
      </B2BGlass>

      {/* Renewal radar — units inside bulk batches */}
      <B2BGlass className="p-5 space-y-3">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(4,120,87,0.08)' }}>
              <Truck size={16} className="text-emerald-700" />
            </div>
            <div>
              <p className="text-sm font-black text-neutral-900">{t('Renewal radar — batch units', 'Radar perpanjangan — unit batch')}</p>
              <p className="text-xs text-neutral-500 mt-0.5">
                {t('Batch vehicles whose cover ends within 90 days.', 'Kendaraan batch yang pertanggungannya berakhir dalam 90 hari.')}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {renewals.length > 0 && (
              <B2BSearchInput
                value={renewalSearch}
                onChange={setRenewalSearch}
                placeholder={t('Search plate or name…', 'Cari plat atau nama…')}
                className="w-44 sm:w-52"
              />
            )}
            <B2BPill tone={renewals.length > 0 ? 'warn' : 'neutral'}>
              {renewals.length} {t('units', 'unit')}
            </B2BPill>
          </div>
        </div>

        {renewals.length > 0 && (
          <B2BFilterTabs
            options={urgencyOptions}
            value={urgencyFilter}
            onChange={setUrgencyFilter}
            layoutId="b2b-fleet-urgency"
          />
        )}

        {renewalLoading && renewals.length === 0 ? (
          <B2BListSkeleton rows={3} />
        ) : renewalError ? (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
            <AlertTriangle size={14} className="text-amber-700 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-amber-900">
                {t('Renewal radar could not load.', 'Radar perpanjangan belum bisa dimuat.')}
              </p>
              <p className="text-xs text-amber-800 mt-0.5">{renewalError}</p>
            </div>
            <B2BButton variant="ghost" icon={RefreshCw} onClick={reload} loading={renewalLoading} className="flex-shrink-0">
              {t('Try again', 'Coba lagi')}
            </B2BButton>
          </div>
        ) : filteredRenewals.length === 0 ? (
          <p className="text-xs text-neutral-500 py-2">
            {renewals.length === 0
              ? t('No batch unit cover ends in the next 90 days.',
                  'Tidak ada pertanggungan unit batch yang berakhir dalam 90 hari ke depan.')
              : t('No units match this filter.', 'Tidak ada unit yang cocok dengan filter ini.')}
          </p>
        ) : (
          <ul className="divide-y divide-neutral-100">
            {filteredRenewals.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-neutral-900 truncate">
                    {r.nasabah_name}
                    {r.plate_no && (
                      <span className="ml-2 font-mono text-2xs text-neutral-500">{r.plate_no}</span>
                    )}
                  </p>
                  <p className="text-2xs text-neutral-500 truncate mt-0.5">
                    {[r.make, r.model].filter(Boolean).join(' ') || t('Vehicle', 'Kendaraan')}
                    {' · '}{r.batch_number ?? '—'}
                    {' · '}{t('ends', 'berakhir')} {formatEndDate(r.coverage_end_date, lang === Language.EN ? 'EN' : 'ID')}
                  </p>
                </div>
                <B2BPill tone={RENEWAL_TONE[r.urgency] ?? 'neutral'} className="flex-shrink-0">
                  {lang === Language.EN ? RENEWAL_LABEL[r.urgency].en : RENEWAL_LABEL[r.urgency].id}
                  {' · '}{Math.abs(r.days_remaining)}{t('d', 'h')}
                </B2BPill>
              </li>
            ))}
          </ul>
        )}
      </B2BGlass>

      {/* Month sections */}
      {loading ? (
        <B2BGlass className="p-5">
          <B2BListSkeleton rows={4} />
        </B2BGlass>
      ) : ordersError ? (
        <B2BGlass className="p-5">
          <B2BLoadErrorState
            title={t('Unit policies could not be loaded', 'Polis unit belum bisa dimuat')}
            message={ordersError}
            retryLabel={t('Try again', 'Coba lagi')}
            onRetry={reload}
          />
        </B2BGlass>
      ) : months.length === 0 ? (
        <B2BGlass className="p-5">
          <EmptyState size="sm" title={t('No issued unit policies yet.', 'Belum ada polis unit yang diterbitkan.')} />
        </B2BGlass>
      ) : months.map(([key, units]) => (
        <section key={key} className="space-y-2">
          <p className="text-2xs font-black uppercase tracking-widest text-neutral-500">{monthLabel(key)}</p>
          <div className="space-y-2">
            {units.map(u => {
              const label = lang === Language.EN ? TIER_LABEL_EN[u.tier] : TIER_LABEL_ID[u.tier];
              const tone = TIER_TONE[u.tier] ?? 'neutral';
              const daySuffix = u.tier !== 'HEALTHY' ? ` · ${u.daysLeft < 0 ? Math.abs(u.daysLeft) : u.daysLeft}h` : '';
              return (
                <B2BGlass key={u.orderId} className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-neutral-900 truncate" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12 }}>
                      {u.policyNumber}
                    </p>
                    <p className="text-xs text-neutral-500 truncate mt-0.5">
                      {u.productName} · {formatEndDate(u.endDate, lang === Language.EN ? 'EN' : 'ID')}
                    </p>
                  </div>
                  <B2BPill tone={tone} className="flex-shrink-0">
                    {label}{daySuffix}
                  </B2BPill>
                </B2BGlass>
              );
            })}
          </div>
        </section>
      ))}

      <p className="text-2xs text-neutral-500 leading-relaxed">
        {t('Units inside bulk batches appear here once issued as individual policies.',
           'Unit dalam batch massal muncul di sini setelah diterbitkan sebagai polis individual.')}
      </p>
    </div>
  );
};

export default B2BFleetCalendar;
