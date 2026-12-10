import React, { useEffect, useState } from 'react';
import { Bell, ClipboardList, CreditCard, Search, ShieldAlert } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import {
  PanelCount, PanelEmpty, StatusText, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WorkspaceRefreshButton, WS_BTN,
} from '../shared/WorkspaceUI';
import { callGateway } from '../../../../services/db';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

export const BusinessSupportDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [queue, setQueue] = useState<any>(null);
  const [claims, setClaims] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [q, c, o] = await Promise.allSettled([
        callGateway('admin_queue_summary', {}),
        callGateway('admin_list_claims', { limit: 20 }),
        callGateway('admin_list_orders', { limit: 20 }),
      ]);
      if (q.status === 'fulfilled') setQueue((q.value as any)?.data ?? null);
      if (c.status === 'fulfilled') setClaims(((c.value as any)?.data ?? []) as any[]);
      if (o.status === 'fulfilled') setOrders(((o.value as any)?.data ?? []) as any[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const pendingClaims = claims.filter(c => ['SUBMITTED', 'UNDER_REVIEW', 'PENDING'].includes(String(c.status ?? '').toUpperCase()));

  const pendingOrders = queue?.pendingOrders;
  const pendingClaimCount = queue?.pendingClaims ?? pendingClaims.length;

  return (
    <WorkspaceShell
      workspace="support"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={<WorkspaceRefreshButton onClick={load} loading={loading} />}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Dukungan bisnis"
          title="Bantu nasabah & mitra lebih cepat"
          sub="Lini pertama untuk nasabah dan mitra: cari order/klaim, jelaskan status, dan eskalasikan ke tim yang tepat."
          stats={[
            { label: 'Order menunggu', value: pendingOrders ?? '—' },
            { label: 'Klaim berjalan', value: pendingClaimCount },
          ]}
        />

        <WorkspaceMetricStrip
          loading={loading && !queue}
          metrics={[
            { label: 'Order menunggu', value: pendingOrders ?? '—', sub: 'Perlu tindak lanjut', tone: 'sun', Icon: ClipboardList, urgent: Number(pendingOrders ?? 0) > 0 },
            { label: 'Klaim berjalan', value: pendingClaimCount, sub: 'Status aktif', tone: 'plum', Icon: ShieldAlert, urgent: Number(pendingClaimCount) > 0 },
            { label: 'Notifikasi baru', value: queue?.unreadNotifications ?? '—', sub: 'Belum dibaca', tone: 'jade', Icon: Bell },
            { label: 'Pembayaran pending', value: queue?.pendingPayments ?? '—', sub: 'Cek status', tone: 'forest', Icon: CreditCard },
          ]}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <WorkspacePanel title="Klaim terbaru" sub="Klaim yang masih berjalan" action={<PanelCount>{pendingClaims.length}</PanelCount>}>
            <div className="divide-y divide-[#F0F0F0]">
              {!loading && pendingClaims.length === 0 && (
                <PanelEmpty Icon={Search} title="Tidak ada klaim berjalan" />
              )}
              {pendingClaims.slice(0, 8).map(c => (
                <div key={c.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#161616]">{c.claim_number ?? c.id}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-neutral-500">
                      <span className="truncate">{c.product_type ?? 'Klaim'}</span>
                      <StatusText status={c.status} />
                    </p>
                  </div>
                  <button type="button" className={WS_BTN}>Detail</button>
                </div>
              ))}
            </div>
          </WorkspacePanel>

          <WorkspacePanel title="Order terbaru" sub="Untuk lookup cepat" action={<PanelCount>{orders.length}</PanelCount>}>
            <div className="divide-y divide-[#F0F0F0]">
              {!loading && orders.length === 0 && (
                <PanelEmpty Icon={Search} title="Belum ada order" />
              )}
              {orders.slice(0, 8).map(o => (
                <div key={o.id} className="flex items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#161616]"><span className="font-mono text-[13px] text-neutral-600">{o.order_number}</span> · {o.client_name}</p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-neutral-500">
                      <span className="truncate">{o.product_name ?? 'Asuransi'}</span>
                      <StatusText status={o.status} />
                    </p>
                  </div>
                  <button type="button" className={WS_BTN}>Detail</button>
                </div>
              ))}
            </div>
          </WorkspacePanel>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default BusinessSupportDashboard;
