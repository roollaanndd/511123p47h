import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSignature, FileWarning, UserCheck, UserPlus, UserX } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import {
  PanelCount, PanelEmpty, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WorkspaceRefreshButton, WS_BTN, WS_BTN_PRIMARY,
} from '../shared/WorkspaceUI';
import { callGateway } from '../../../../services/db';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

export const AgentOnboardingDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await callGateway('admin_list_pending_agents', { limit: 100 });
      if ((res as any)?.error) setError(String((res as any).error));
      else setPending(((res as any)?.data ?? []) as any[]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const decide = async (agentId: string, approve: boolean) => {
    setBusyId(agentId);
    setError(null);
    try {
      const res = await callGateway('admin_verify_agent', { agent_id: agentId, approve });
      if ((res as any)?.error) setError(String((res as any).error));
      else setPending(prev => prev.filter(a => a.id !== agentId));
    } finally {
      setBusyId(null);
    }
  };

  const withAgreement = pending.filter(a => a.agreement).length;
  const missingDocs = pending.filter(a => !a.ktp_document_url && !a.ktp).length;

  const ready = Math.max(0, pending.length - missingDocs);
  const check = (ok: boolean, yes: string, no: string) => (
    <span className={`inline-flex items-center gap-1 ${ok ? 'text-[#135A2D]' : 'text-[#8A5A00]'}`}>
      {ok ? <CheckCircle2 size={12} strokeWidth={2} aria-hidden /> : <AlertCircle size={12} strokeWidth={2} aria-hidden />}
      {ok ? yes : no}
    </span>
  );

  return (
    <WorkspaceShell
      workspace="onboarding"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
      actions={<WorkspaceRefreshButton onClick={load} loading={loading} />}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Onboarding agen"
          title="Aktifkan mitra baru dengan dokumen lengkap"
          sub="Tinjau pendaftaran mitra, pastikan dokumen lengkap, lalu aktifkan. Setiap keputusan tercatat dan mitra menerima notifikasi."
          stats={[
            { label: 'Menunggu review', value: pending.length },
            { label: 'Siap aktif', value: ready },
          ]}
        />

        <WorkspaceMetricStrip
          loading={loading && pending.length === 0}
          metrics={[
            { label: 'Menunggu review', value: pending.length, sub: 'Pendaftaran baru', tone: 'sun', Icon: UserPlus, urgent: pending.length > 0 },
            { label: 'Dokumen kurang', value: missingDocs, sub: 'Perlu tindak lanjut', tone: 'clay', Icon: FileWarning, urgent: missingDocs > 0 },
            { label: 'Dengan perjanjian', value: withAgreement, sub: 'Sudah setuju', tone: 'forest', Icon: FileSignature },
            { label: 'Siap aktif', value: ready, sub: 'Dokumen lengkap', tone: 'jade', Icon: UserCheck },
          ]}
        />

        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] font-medium text-rose-700">
            {error}
          </div>
        )}

        <WorkspacePanel title="Registrasi mitra" sub="Antrean verifikasi" action={<PanelCount>{pending.length} menunggu</PanelCount>}>
          <div className="divide-y divide-[#F0F0F0]">
            {!loading && pending.length === 0 && (
              <PanelEmpty Icon={UserCheck} title="Tidak ada pendaftaran menunggu" hint="Semua pendaftaran mitra sudah ditinjau." />
            )}
            {pending.map(a => (
              <div key={a.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-[#EEF6EA] text-[13px] font-semibold text-[#11552A]">
                    {(a.name ?? '?').slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-medium text-[#161616]">{a.name}</p>
                    <p className="truncate text-[13px] text-neutral-500">{a.email} · {a.agent_code ?? 'Tanpa kode'}</p>
                    <div className="mt-1 flex flex-wrap gap-3 text-[12.5px] font-medium">
                      {check(!!a.agreement, 'Perjanjian', 'Perjanjian belum ada')}
                      {check(!!(a.ktp_document_url || a.ktp), 'KTP', 'KTP kurang')}
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 pl-12 lg:pl-0">
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => decide(a.id, false)}
                    className={`${WS_BTN} !text-[#A13D1B] hover:!border-[#E2704A]/50`}
                  >
                    <UserX size={13} aria-hidden /> Tolak
                  </button>
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => decide(a.id, true)}
                    className={WS_BTN_PRIMARY}
                  >
                    <UserCheck size={13} aria-hidden /> Verifikasi
                  </button>
                </div>
              </div>
            ))}
          </div>
        </WorkspacePanel>
      </div>
    </WorkspaceShell>
  );
};

export default AgentOnboardingDashboard;
