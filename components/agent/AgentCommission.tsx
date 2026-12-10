import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { RefreshCw, ArrowDownToLine, TrendingUp, Clock, Download } from 'lucide-react';
import { Language } from '../../types';
import { getAgentCommissions, getAgentCoinBalance, getAgentCoinLedger, getMyWithdrawals, type SpCommission, type SpCoinLedger } from '../../services/supabaseService';
import { sanitizeCsvCell } from '../../services/agentSecurity';
import { formatIDR } from '../car-wizard/WizardUI';
import { effectiveCommissionRate, simulateCommission } from '../../services/commissionSimulator';
import { IcWallet, IcCoin } from './AgentIcons';
import ModuleIcon from '../shared/ModuleIcon';
import { moduleIcon } from '../shared/ModuleIcon';
import { AgGlass, AgEmpty, AgChip, AgSegmentedTabs, type AgTabOption } from './ui/kit';

interface Props {
  agentId: string;
  lang: Language;
  onNavigate?: (tab: string) => void;
}

type TabId = 'all' | 'pending' | 'paid' | 'byproduct' | 'coins';


const productIcons: Record<string, React.ElementType> = {
  CAR: moduleIcon('car_protection'), TRAVEL: moduleIcon('travel_safe'), PA: moduleIcon('personal_safety'), MPAR: moduleIcon('item_shield'),
};

const productColors: Record<string, string> = {
  // SurePath Clear: no multi-colour tiles — every product uses the neutral capsule.
  CAR: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',
  TRAVEL: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',
  PA: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',
  MPAR: 'bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white',
};

const AgentCommission: React.FC<Props> = ({ agentId, lang, onNavigate }) => {
  const t = (en: string, id: string) => lang === Language.EN ? en : id;

  const [commissions, setCommissions] = useState<SpCommission[]>([]);
  const [coinBalance, setCoinBalance] = useState(0);
  const [coinLedger, setCoinLedger] = useState<SpCoinLedger[]>([]);
  const [totalWithdrawn, setTotalWithdrawn] = useState(0);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabId>('all');

  const loadData = useCallback(async () => {
    if (!agentId) return;
    setLoading(true);
    try {
      const [data, balance, ledger, withdrawals] = await Promise.all([
        getAgentCommissions(agentId),
        getAgentCoinBalance(agentId),
        getAgentCoinLedger(agentId),
        getMyWithdrawals(100).catch(() => []),
      ]);
      setCommissions(data);
      setCoinBalance(balance);
      setCoinLedger(ledger);
      setTotalWithdrawn(withdrawals.filter(w => w.status === 'DISBURSED').reduce((a, w) => a + (w.amount ?? 0), 0));
    } finally {
      setLoading(false);
    }
  }, [agentId]);

  useEffect(() => { loadData(); }, [loadData]);

  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const paid = commissions.filter(c => c.status === 'PAID');
  const pending = commissions.filter(c => c.status === 'PENDING');

  const totalEarned = paid.reduce((s, c) => s + c.commission_amount, 0);
  const totalPending = pending.reduce((s, c) => s + c.commission_amount, 0);

  const thisMonth = paid
    .filter(c => new Date(c.created_at ?? 0) >= startOfMonth)
    .reduce((s, c) => s + c.commission_amount, 0);

  const lastMonth = paid
    .filter(c => {
      const d = new Date(c.created_at ?? 0);
      // Use the start of this month as an exclusive upper bound. Comparing
      // against endOfLastMonth at midnight excluded almost the entire final day.
      return d >= startOfLastMonth && d < startOfMonth;
    })
    .reduce((s, c) => s + c.commission_amount, 0);

  const monthGrowth = lastMonth > 0 ? Math.round(((thisMonth - lastMonth) / lastMonth) * 100) : 0;

  // Roadmap #7 — the simulator runs at the agent's OWN blended rate from real
  // commission history; standard 10% only when history is too thin to measure.
  const histRate = effectiveCommissionRate(commissions);
  const [simCount, setSimCount] = useState(5);
  const [simPremium, setSimPremium] = useState(5_000_000);
  const sim = simulateCommission({ countPerMonth: simCount, avgPremium: simPremium, ratePct: histRate ?? 10 });

  // By product aggregation
  const byProduct = ['CAR', 'TRAVEL', 'PA', 'MPAR'].map(type => ({
    type,
    count: commissions.filter(c => c.product_type === type).length,
    total: commissions.filter(c => c.product_type === type && c.status === 'PAID').reduce((s, c) => s + c.commission_amount, 0),
    pending: commissions.filter(c => c.product_type === type && c.status === 'PENDING').reduce((s, c) => s + c.commission_amount, 0),
  }));

  const getFilteredCommissions = (): SpCommission[] => {
    if (activeTab === 'paid') return paid;
    if (activeTab === 'pending') return pending;
    return commissions;
  };

  const handleWithdraw = () => {
    onNavigate?.('wallet');
  };

  const exportCsv = () => {
    const header = ['Tanggal', 'Klien', 'Produk', 'Premi (IDR)', 'Komisi (IDR)', 'Status'].map(h => sanitizeCsvCell(h, true)).join(',');
    const rows = commissions.map(c => [
      c.created_at ? new Date(c.created_at).toISOString().slice(0, 10) : '',
      c.client_name ?? '',
      c.product_type ?? '',
      c.premium_amount ?? 0,
      c.commission_amount ?? 0,
      c.status ?? '',
    ].map(v => sanitizeCsvCell(v)).join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SurePath-Komisi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString(lang === Language.EN ? 'en-US' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
  };

  const tabOptions: Array<AgTabOption<TabId>> = useMemo(() => [
    { id: 'all',       label: t('All', 'Semua'),            count: commissions.length },
    { id: 'pending',   label: t('Pending', 'Pending'),      count: pending.length },
    { id: 'paid',      label: t('Paid', 'Dibayar'),         count: paid.length },
    { id: 'byproduct', label: t('By Product', 'Per Produk') },
    { id: 'coins',     label: t('Coins', 'Koin'),           count: coinLedger.length },
  ], [commissions.length, pending.length, paid.length, coinLedger.length, lang]);

  return (
    <div className="sp-agent-commission min-h-screen pb-28">

      {/* Balance Hero Card — OVO-style high-contrast Wealth Vault card */}
      <div className="ag-rise mx-4 mt-3 ag-hero ag-hero--ovo p-5 space-y-4">
        <span className="ag-hero__sheen" aria-hidden="true" />
        <div className="relative z-10 flex items-center justify-between">
          <p className="text-slate-500 dark:text-slate-300 text-xs font-semibold">{t('Total Earned', 'Total Komisi Dibayar')}</p>
          <span className="text-slate-900 dark:text-white"><IcWallet size={22} /></span>
        </div>
        <div className="relative z-10 flex items-center justify-between gap-3">
          <p className="ag-display text-3xl font-extrabold text-slate-900 dark:text-white">{formatIDR(totalEarned)}</p>
          <div className="w-12 h-12 rounded-2xl ag-hero__glass flex items-center justify-center shrink-0 text-slate-900 dark:text-white">
            <IcWallet size={26} />
          </div>
        </div>

        <div className="relative z-10 grid grid-cols-2 gap-2.5">
          <div className="ag-hero__glass rounded-2xl px-4 py-3">
            <div className="flex items-center gap-1.5 mb-1">
              <Clock size={12} className="text-amber-600 dark:text-amber-300" />
              <p className="text-amber-700 dark:text-amber-200 text-2xs font-bold">{t('Pending', 'Menunggu')}</p>
            </div>
            <p className="ag-num font-bold text-sm text-slate-900 dark:text-white">{formatIDR(totalPending)}</p>
          </div>
          <div className="ag-hero__glass rounded-2xl px-4 py-3">
            <p className="text-slate-500 dark:text-slate-400 text-2xs font-bold mb-1">{t('Withdrawn', 'Dicairkan')}</p>
            <p className="ag-num font-bold text-sm text-slate-900 dark:text-white">{formatIDR(totalWithdrawn)}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleWithdraw}
          className="ag-hero__pill-cta ag-press ag-ripple relative z-10"
        >
          <ArrowDownToLine size={15} />
          {t('Request Withdrawal', 'Minta Pencairan')}
        </button>
      </div>

      {/* Commission Simulator — motivation that is measurable */}
      <div className="mx-4 mt-3 ag-glass rounded-[1.5rem] p-5">
        <p className="text-ds-ink2 text-xs font-black uppercase tracking-widest">{t('Commission Simulator', 'Simulator Komisi')}</p>
        <p className="text-ds-ink3 text-2xs mt-1 mb-3">
          {histRate !== null
            ? t(`Rate from your history: ${histRate.toFixed(1)}%`, `Rate dari riwayat Anda: ${histRate.toFixed(1)}%`)
            : t('Using the standard rate of 10%', 'Memakai rate standar 10%')}
        </p>
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="text-2xs font-black text-ds-ink3 uppercase tracking-widest">{t('Policies / month', 'Polis / bulan')}</span>
            <input
              type="number" min={0} max={200} value={simCount}
              onChange={e => setSimCount(Number(e.target.value))}
              className="w-full mt-1 h-11 px-3 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-sm font-black focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              inputMode="numeric"
            />
          </label>
          <label className="block">
            <span className="text-2xs font-black text-ds-ink3 uppercase tracking-widest">{t('Avg premium', 'Rata-rata premi')}</span>
            <input
              type="number" min={0} step={500000} value={simPremium}
              onChange={e => setSimPremium(Number(e.target.value))}
              className="w-full mt-1 h-11 px-3 rounded-xl border border-ds-border bg-ds-card text-ds-ink text-sm font-black focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              inputMode="numeric"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-3">
          <div className="rounded-2xl px-4 py-3" style={{ background: 'var(--spc-surface-2)' }}>
            <p className="text-2xs font-black uppercase tracking-widest text-brand-700 dark:text-brand-300">{t('Per month', 'Per bulan')}</p>
            <p className="text-lg font-black font-mono text-ds-ink mt-0.5">{formatIDR(sim.monthlyCommission)}</p>
          </div>
          <div className="rounded-2xl px-4 py-3" style={{ background: 'var(--spc-surface-2)' }}>
            <p className="text-2xs font-black uppercase tracking-widest text-brand-700 dark:text-brand-300">{t('Per year', 'Per tahun')}</p>
            <p className="text-lg font-black font-mono text-ds-ink mt-0.5">{formatIDR(sim.yearlyCommission)}</p>
          </div>
        </div>
      </div>

      {/* Coins Balance Card */}
      <div className="mx-4 mt-3 ag-glass rounded-[1.5rem] p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 bg-slate-100 text-slate-900 dark:bg-white/10 dark:text-white rounded-xl flex items-center justify-center" style={{ ['--ic-tint' as string]: 'rgba(245,158,11,0.15)' }}>
              <IcCoin size={22} />
            </div>
            <p className="text-ds-ink2 text-xs font-black uppercase tracking-widest">{t('SurePath Coins', 'Koin SurePath')}</p>
          </div>
          <button type="button" onClick={() => setActiveTab('coins')} className="ag-press text-2xs font-black text-brand-700 hover:text-brand-800 dark:text-brand-300 dark:hover:text-brand-200 uppercase tracking-widest transition-colors">
            {t('History', 'Riwayat')} →
          </button>
        </div>
        <div className="flex items-end gap-3">
          <div>
            <p className="font-black text-4xl tracking-tighter text-ds-amber">{coinBalance.toLocaleString('id-ID')}</p>
            <p className="text-ds-ink3 text-2xs font-bold mt-0.5">{t('coins', 'koin')} · {formatIDR(coinBalance * 1000)} {t('value', 'nilai')}</p>
          </div>
        </div>
      </div>

      {/* Month Stats */}
      <div className="grid grid-cols-2 gap-3 mx-4 mt-3">
        <div className="ag-glass rounded-[1.5rem] p-4">
          <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mb-1">{t('This Month', 'Bulan Ini')}</p>
          <p className="font-black text-lg tracking-tight text-ds-ink">{formatIDR(thisMonth)}</p>
          {monthGrowth !== 0 && (
            <div className={`flex items-center gap-1 mt-1 text-2xs font-black ${monthGrowth > 0 ? 'text-brand-700 dark:text-brand-300' : 'text-ds-red'}`}>
              <TrendingUp size={10} />
              {monthGrowth > 0 ? '+' : ''}{monthGrowth}% {t('vs last month', 'vs bulan lalu')}
            </div>
          )}
        </div>
        <div className="ag-glass rounded-[1.5rem] p-4">
          <p className="text-2xs font-bold text-ds-ink3 uppercase tracking-widest mb-1">{t('Last Month', 'Bulan Lalu')}</p>
          <p className="font-black text-lg tracking-tight text-ds-ink">{formatIDR(lastMonth)}</p>
          <p className="text-2xs text-ds-ink3 font-bold mt-1">{paid.filter(c => {
            const d = new Date(c.created_at ?? 0);
            return d >= startOfLastMonth && d < startOfMonth;
          }).length} {t('transactions', 'transaksi')}</p>
        </div>
      </div>

      {/* Animated Filter Tabs */}
      <div className="px-4 mt-4">
        <AgSegmentedTabs
          options={tabOptions}
          value={activeTab}
          onChange={setActiveTab}
          layoutId="ag-commission-tabs"
        />
      </div>

      {/* Refresh + CSV export */}
      <div className="flex items-center justify-end gap-3 px-4 mt-2 mb-1">
        {commissions.length > 0 && (
          <button type="button" onClick={exportCsv} className="ag-press flex items-center gap-1.5 text-xs font-bold text-brand-700 dark:text-brand-300 hover:opacity-80 transition-opacity">
            <Download size={12} />
            {t('Export CSV', 'Unduh CSV')}
          </button>
        )}
        <button type="button" onClick={loadData} className="ag-press flex items-center gap-1.5 text-xs font-bold text-ds-ink3 hover:text-brand-700 dark:hover:text-brand-300 transition-colors">
          <RefreshCw size={12} className={loading ? 'animate-spin motion-reduce:animate-none' : ''} />
          {t('Refresh', 'Perbarui')}
        </button>
      </div>

      {/* By Product View */}
      {activeTab === 'byproduct' && (
        <div className="space-y-2 px-4 mt-2">
          {byProduct.map(({ type, count, total, pending: pend }) => {
            const Icon = productIcons[type] ?? moduleIcon('product');
            const colorClass = productColors[type] ?? 'bg-ds-card2 text-ds-ink3';
            return (
              <AgGlass key={type} className="p-4 flex items-center gap-4">
                <div className={`w-11 h-11 rounded-2xl ${colorClass} flex items-center justify-center flex-shrink-0`}>
                  <Icon size={30} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm" style={{ color: 'var(--ag-ink)' }}>{type}</p>
                  <p className="ag-caption">{count} {t('transactions', 'transaksi')}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-bold text-sm" style={{ color: 'var(--spc-text)', fontVariantNumeric: 'tabular-nums' }}>{formatIDR(total)}</p>
                  {pend > 0 && <p className="ag-caption" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatIDR(pend)} pending</p>}
                </div>
              </AgGlass>
            );
          })}
        </div>
      )}

      {/* Coin Ledger View */}
      {activeTab === 'coins' && (
        <div className="space-y-2 px-4 mt-2">
          {coinLedger.length === 0 ? (
            <AgEmpty icon="spark" title={t('No coin history yet', 'Belum ada riwayat koin')} body={t('Earn coins when policies are issued.', 'Dapatkan koin saat polis diterbitkan.')} />
          ) : (
            coinLedger.map((entry, i) => {
              const isEarned = entry.type === 'EARNED';
              return (
                <AgGlass key={entry.id ?? i} className="p-4 flex items-center gap-3">
                  <span className="ag-tile h-10 w-10 shrink-0"><ModuleIcon id="commission" size={24} /></span>
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm truncate" style={{ color: 'var(--ag-ink)' }}>{entry.description ?? (isEarned ? t('Coins Earned', 'Koin Diperoleh') : t('Coins Redeemed', 'Koin Digunakan'))}</p>
                    <p className="ag-caption mt-0.5">{entry.created_at ? new Date(entry.created_at).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: '2-digit' }) : '—'}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-sm" style={{ color: isEarned ? 'var(--ag-amber,#F59E0B)' : 'var(--ag-red,#EF4444)', fontVariantNumeric: 'tabular-nums' }}>
                      {isEarned ? '+' : '-'}{Math.abs(entry.coins).toLocaleString('id-ID')} koin
                    </p>
                    <p className="ag-caption" style={{ fontVariantNumeric: 'tabular-nums' }}>{formatIDR(Math.abs(entry.rp_value))}</p>
                  </div>
                </AgGlass>
              );
            })
          )}
        </div>
      )}

      {/* List View */}
      {activeTab !== 'byproduct' && activeTab !== 'coins' && (
        <div className="space-y-2 px-4 mt-2">
          {loading ? (
            Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="ag-glass rounded-2xl p-4 h-16 ag-skel" />
            ))
          ) : getFilteredCommissions().length === 0 ? (
            <AgEmpty icon="wallet" title={t('No commissions found', 'Belum ada komisi')} body={t('Create a quote and convert it to a policy to earn commissions.', 'Buat penawaran dan konversikan ke polis untuk mendapatkan komisi.')} />
          ) : (
            getFilteredCommissions().map((c, i) => {
              const Icon = productIcons[c.product_type] ?? moduleIcon('product');
              const colorClass = productColors[c.product_type] ?? 'bg-ds-card2 text-ds-ink3';
              const chipTone = c.status === 'PAID' ? 'green' : c.status === 'PENDING' ? 'spark' : c.status === 'CANCELLED' ? 'danger' : 'mute';
              return (
                <AgGlass key={c.id ?? i} className="p-4 flex items-center gap-3">
                  <div className={`w-9 h-9 rounded-xl ${colorClass} flex items-center justify-center flex-shrink-0`}>
                    <Icon size={28} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold truncate" style={{ color: 'var(--ag-ink)' }}>{c.client_name}</p>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="ag-caption font-bold uppercase">{c.product_type}</span>
                      <span className="ag-caption">·</span>
                      <span className="ag-caption">{formatDate(c.created_at)}</span>
                    </div>
                    <p className="ag-caption mt-0.5" style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {t('Premi:', 'Premi:')} {formatIDR(c.premium_amount)}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0 space-y-1">
                    <p className="text-sm font-semibold" style={{ color: 'var(--spc-success)', fontVariantNumeric: 'tabular-nums', fontFamily: 'ui-monospace, monospace' }}>+{formatIDR(c.commission_amount)}</p>
                    <AgChip tone={chipTone as any}>{c.status}</AgChip>
                  </div>
                </AgGlass>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

export default AgentCommission;
