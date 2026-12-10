import React, { useEffect, useState } from 'react';
import { Banknote, CheckCircle2, ChevronRight, Coins, FileText, Wallet } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import {
  PanelCount, PanelEmpty, StatusText, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WorkspaceRefreshButton,
  WS_ACTION_ROW, WS_BTN, WS_BTN_PRIMARY,
} from '../shared/WorkspaceUI';
import { getAdminStats } from '../../../../services/orders';
import { callGateway } from '../../../../services/db';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

const formatIDR = (n: number) => `Rp ${n.toLocaleString('id-ID')}`;
const formatIDRCompact = (n: number) => {
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}jt`;
  return `Rp ${n.toLocaleString('id-ID')}`;
};

export const FinanceDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [stats, setStats] = useState<any>(null);
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [s, w] = await Promise.allSettled([
        getAdminStats(),
        callGateway('admin_list_withdrawals', { status: 'PENDING', limit: 10 }),
      ]);
      if (s.status === 'fulfilled') setStats(s.value);
      if (w.status === 'fulfilled') setWithdrawals((w.value as any)?.data ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const pendingCount = withdrawals.length;
  const pendingTotal = withdrawals.reduce((sum, w: any) => sum + Number(w.amount ?? 0), 0);

  return (
    <WorkspaceShell
      workspace="finance"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={<WorkspaceRefreshButton onClick={load} loading={loading} />}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Keuangan"
          title="Kontrol arus kas & komisi"
          sub="Fokus pada penarikan tertunda, komisi agen, pembayaran masuk, dan rekonsiliasi yang butuh persetujuan."
          stats={[
            { label: 'Penarikan menunggu', value: pendingCount },
            { label: 'Nilai penarikan', value: formatIDRCompact(pendingTotal) },
          ]}
        />

        <WorkspaceMetricStrip
          loading={loading && !stats}
          metrics={[
            { label: 'Penarikan pending', value: pendingCount, sub: 'Butuh persetujuan', tone: 'clay', Icon: Wallet, urgent: pendingCount > 0 },
            { label: 'Komisi tertunda', value: stats ? formatIDRCompact(stats.pendingCommissions) : '—', sub: 'Menunggu dicairkan', tone: 'sun', Icon: Coins },
            { label: 'Premi dibayar', value: stats ? formatIDRCompact(stats.totalPremiumPaid) : '—', sub: 'Akumulasi terbayar', tone: 'forest', Icon: Banknote },
            { label: 'Premi diterbitkan', value: stats ? formatIDRCompact(stats.totalPremiumIssued) : '—', sub: 'Nilai polis terbit', tone: 'jade', Icon: FileText },
          ]}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <WorkspacePanel
            className="xl:col-span-2"
            title="Antrean penarikan"
            sub="Prioritas hari ini"
            action={<PanelCount>{pendingCount} menunggu</PanelCount>}
          >
            <div className="divide-y divide-[#F0F0F0]">
              {withdrawals.length === 0 && !loading && (
                <PanelEmpty Icon={CheckCircle2} title="Tidak ada penarikan pending" hint="Semua antrean penarikan sudah tertangani." />
              )}
              {withdrawals.map((w: any) => (
                <div key={w.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#161616]">{w.agent_name || w.agent_id}</p>
                    <p className="truncate text-[13px] text-neutral-500">{w.bank_name} · {w.account_number}</p>
                  </div>
                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p className="dt-num text-[14px] font-semibold text-[#161616]">{formatIDR(w.amount)}</p>
                      <StatusText status={w.status} />
                    </div>
                    <div className="flex gap-2">
                      <button type="button" className={WS_BTN}>Tolak</button>
                      <button type="button" className={WS_BTN_PRIMARY}>Setujui</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </WorkspacePanel>

          <WorkspacePanel title="Aksi cepat" sub="Alat keuangan">
            <div className="grid gap-2 p-4">
              {[
                { label: 'Komisi ledger', desc: 'Lihat & filter komisi' },
                { label: 'Rekonsiliasi Xendit', desc: 'Cocokkan pembayaran' },
                { label: 'Daftar penarikan', desc: 'Kelola seluruh penarikan' },
                { label: 'Laporan keuangan', desc: 'Ekspor harian/bulanan' },
                { label: 'Dompet agen', desc: 'Saldo & mutasi' },
              ].map(item => (
                <button key={item.label} type="button" className={WS_ACTION_ROW}>
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium text-[#161616]">{item.label}</span>
                    <span className="block text-[13px] text-neutral-500">{item.desc}</span>
                  </span>
                  <ChevronRight size={16} className="flex-shrink-0 text-neutral-400" aria-hidden />
                </button>
              ))}
            </div>
          </WorkspacePanel>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default FinanceDashboard;
