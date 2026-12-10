import React, { useEffect, useState } from 'react';
import { AlarmClock, Banknote, CheckCircle2, Clock, PhoneCall, Receipt } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import {
  PanelCount, PanelEmpty, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WorkspaceRefreshButton, WS_BTN,
} from '../shared/WorkspaceUI';
import { callGateway } from '../../../../services/db';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

const UNPAID = ['PENDING_PAYMENT', 'AWAITING_PAYMENT', 'PENDING', 'UNPAID', 'SUBMITTED'];

const daysSince = (iso?: string | null) => {
  if (!iso) return 0;
  return Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000));
};

const agingBucket = (days: number) => {
  if (days <= 7) return '0-7 hari';
  if (days <= 14) return '8-14 hari';
  if (days <= 30) return '15-30 hari';
  return '>30 hari';
};

const formatIDR = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const formatIDRCompact = (n: number) => {
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}jt`;
  return formatIDR(n);
};

export const CollectionsDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await callGateway('admin_list_orders', { limit: 300 });
      const rows = ((res as any)?.data ?? []) as any[];
      setOrders(rows.filter(o => UNPAID.includes(String(o.status ?? '').toUpperCase())));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const overdue = orders.map(o => ({ ...o, days: daysSince(o.created_at) })).sort((a, b) => b.days - a.days);
  const total = overdue.reduce((s, o) => s + Number(o.total_premium ?? 0), 0);
  const over30 = overdue.filter(o => o.days > 30);
  const buckets = overdue.reduce<Record<string, number>>((acc, o) => {
    const k = agingBucket(o.days);
    acc[k] = (acc[k] ?? 0) + 1;
    return acc;
  }, {});

  const followUp = overdue.filter(o => o.days > 0).length;
  const AGING: { key: string; tone: string }[] = [
    { key: '0-7 hari', tone: 'dt-tone-leaf' },
    { key: '8-14 hari', tone: 'dt-tone-sun' },
    { key: '15-30 hari', tone: 'dt-tone-clay' },
    { key: '>30 hari', tone: 'dt-tone-clay' },
  ];
  const maxBucket = Math.max(1, ...AGING.map(a => buckets[a.key] ?? 0));

  return (
    <WorkspaceShell
      workspace="collections"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={<WorkspaceRefreshButton onClick={load} loading={loading} />}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Penagihan"
          title="Kejar piutang tertua lebih dulu"
          sub="Fokus ke tagihan yang belum dibayar: prioritas umur piutang, follow-up hari ini, dan eskalasi di atas 30 hari."
          stats={[
            { label: 'Nilai piutang', value: formatIDRCompact(total) },
            { label: 'Lewat 30 hari', value: over30.length },
          ]}
        />

        <WorkspaceMetricStrip
          loading={loading && orders.length === 0}
          metrics={[
            { label: 'Tagihan terbuka', value: overdue.length, sub: 'Belum dibayar', tone: 'sun', Icon: Receipt, urgent: overdue.length > 0 },
            { label: 'Lewat 30 hari', value: over30.length, sub: 'Perlu eskalasi', tone: 'clay', Icon: AlarmClock, urgent: over30.length > 0 },
            { label: 'Nilai piutang', value: formatIDRCompact(total), sub: 'Total outstanding', tone: 'forest', Icon: Banknote },
            { label: 'Follow-up hari ini', value: followUp, sub: 'Siap dihubungi', tone: 'jade', Icon: PhoneCall },
          ]}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <WorkspacePanel
            className="xl:col-span-2"
            title="Antrean penagihan"
            sub="Tagihan tertua di atas"
            action={<PanelCount>{overdue.length} tagihan</PanelCount>}
          >
            <div className="divide-y divide-[#F0F0F0]">
              {!loading && overdue.length === 0 && (
                <PanelEmpty Icon={CheckCircle2} title="Tidak ada tagihan terbuka" hint="Semua pembayaran sudah tertagih." />
              )}
              {overdue.slice(0, 10).map(o => (
                <div key={o.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#161616]">
                      <span className="font-mono text-[13px] text-neutral-600">{o.order_number}</span> · {o.client_name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-neutral-500">
                      <span className="truncate">{o.product_name ?? 'Asuransi'}</span>
                      <span className={`flex flex-shrink-0 items-center gap-1 tabular-nums ${o.days > 30 ? 'font-medium text-[#A13D1B]' : o.days > 14 ? 'text-[#8A5A00]' : ''}`}>
                        · <Clock size={12} strokeWidth={1.75} aria-hidden /> {o.days} hari
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end">
                    <p className="dt-num text-[14px] font-semibold text-[#161616]">{formatIDR(Number(o.total_premium ?? 0))}</p>
                    <button type="button" className={WS_BTN}>Hubungi</button>
                  </div>
                </div>
              ))}
            </div>
          </WorkspacePanel>

          <WorkspacePanel title="Umur piutang" sub="Jumlah tagihan per rentang">
            <div className="space-y-3.5 p-5">
              {AGING.map(({ key, tone }) => {
                const n = buckets[key] ?? 0;
                return (
                  <div key={key} className={tone}>
                    <div className="flex items-center justify-between text-[13px]">
                      <span className="font-medium text-neutral-700">{key}</span>
                      <span className="dt-num font-semibold text-[#161616]">{n}</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#F2F2F0]">
                      <div className="h-full rounded-full" style={{ width: `${(n / maxBucket) * 100}%`, background: 'var(--dt-tile)' }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </WorkspacePanel>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default CollectionsDashboard;
