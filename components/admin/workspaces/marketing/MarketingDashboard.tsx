import React, { useEffect, useState } from 'react';
import { Building2, Megaphone, TrendingUp, Users } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import {
  PanelCount, PanelEmpty, StatusText, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WorkspaceRefreshButton,
} from '../shared/WorkspaceUI';
import { callGateway } from '../../../../services/db';
import { getAllB2BSubmissions } from '../../../../services/website';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

const formatIDR = (n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`;
const formatIDRCompact = (n: number) => {
  if (n >= 1_000_000_000) return `Rp ${(n / 1_000_000_000).toFixed(1)}M`;
  if (n >= 1_000_000) return `Rp ${(n / 1_000_000).toFixed(1)}jt`;
  return formatIDR(n);
};

export const MarketingDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [team, setTeam] = useState<any[]>([]);
  const [b2b, setB2b] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const [t, b] = await Promise.allSettled([
        callGateway('admin_marketing_overview', {}),
        getAllB2BSubmissions(),
      ]);
      if (t.status === 'fulfilled') setTeam(((t.value as any)?.data ?? []) as any[]);
      if (b.status === 'fulfilled') setB2b(((b.value as any) ?? []) as any[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const totalAgents = team.reduce((s, m) => s + Number(m.jumlah_agen ?? 0), 0);
  const totalProductive = team.reduce((s, m) => s + Number(m.agen_produktif ?? 0), 0);
  const totalTarget = team.reduce((s, m) => s + Number(m.monthly_target ?? 0), 0);
  const openB2b = b2b.filter(s => !['APPROVED', 'REJECTED', 'CONVERTED', 'CLOSED'].includes(String(s.status ?? '').toUpperCase()));

  const productiveRate = totalAgents > 0 ? Math.round((totalProductive / totalAgents) * 100) : 0;

  return (
    <WorkspaceShell
      workspace="marketing"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={<WorkspaceRefreshButton onClick={load} loading={loading} />}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Marketing"
          title="Dorong produktivitas tim & pipeline B2B"
          sub="Pantau produktivitas handler, pipeline B2B, dan target bulanan dalam satu tampilan."
          stats={[
            { label: 'Agen produktif', value: `${productiveRate}%` },
            { label: 'Target bulanan', value: totalTarget > 0 ? formatIDRCompact(totalTarget) : '—' },
          ]}
        />

        <WorkspaceMetricStrip
          loading={loading && team.length === 0}
          metrics={[
            { label: 'Pipeline B2B', value: openB2b.length, sub: 'Perlu tindak lanjut', tone: 'sun', Icon: Building2, urgent: openB2b.length > 0 },
            { label: 'Handler marketing', value: team.length, sub: 'Tim aktif', tone: 'plum', Icon: Megaphone },
            { label: 'Agen terkelola', value: totalAgents, sub: 'Di bawah tim', tone: 'forest', Icon: Users },
            { label: 'Agen produktif', value: totalProductive, sub: 'Punya order', tone: 'leaf', Icon: TrendingUp },
          ]}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
          <WorkspacePanel
            className="xl:col-span-2"
            title="Handler & agen"
            sub="Kinerja tim"
            action={totalTarget > 0 ? <PanelCount>Target {formatIDR(totalTarget)}</PanelCount> : undefined}
          >
            <div className="divide-y divide-[#F0F0F0]">
              {!loading && team.length === 0 && (
                <PanelEmpty Icon={Users} title="Belum ada handler marketing" />
              )}
              {team.map(m => {
                const conv = Number(m.jumlah_agen ?? 0) > 0
                  ? Math.round((Number(m.agen_produktif ?? 0) / Number(m.jumlah_agen ?? 1)) * 100)
                  : 0;
                return (
                  <div key={m.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#EEF6EA] text-[13px] font-semibold text-[#11552A]">
                        {(m.name ?? '?').slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[14px] font-medium text-[#161616]">{m.name}</p>
                        <p className="truncate text-[13px] text-neutral-500">{m.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 pl-12 sm:pl-0">
                      <div className="text-right">
                        <p className="dt-num text-[14px] font-semibold text-[#161616]">{m.jumlah_agen ?? 0}</p>
                        <p className="text-[12px] text-neutral-500">Agen</p>
                      </div>
                      <div className="w-24">
                        <div className="flex items-baseline justify-between">
                          <span className="text-[12px] text-neutral-500">Produktif</span>
                          <span className="dt-num text-[14px] font-semibold text-[#161616]">{conv}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#F2F2F0]">
                          <div className="h-full rounded-full bg-[#7DB843]" style={{ width: `${conv}%` }} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </WorkspacePanel>

          <WorkspacePanel title="Pengajuan B2B" sub="Pipeline terbuka" action={<PanelCount>{openB2b.length}</PanelCount>}>
            <div className="divide-y divide-[#F0F0F0]">
              {!loading && openB2b.length === 0 && (
                <PanelEmpty Icon={Building2} title="Tidak ada pengajuan B2B terbuka" />
              )}
              {openB2b.slice(0, 6).map(s => (
                <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="dt-tone-sun dt-tile !h-8 !w-8 !rounded-[10px]">
                    <Building2 size={14} strokeWidth={2.2} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-medium text-[#161616]">{s.company_name ?? s.company ?? 'Perusahaan'}</p>
                  </div>
                  <StatusText status={s.status} />
                </div>
              ))}
            </div>
          </WorkspacePanel>
        </div>
      </div>
    </WorkspaceShell>
  );
};

export default MarketingDashboard;
