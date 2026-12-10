import React from 'react';
import { AlarmClock, ChevronRight, ClipboardCheck, FileCheck, Send, Stamp } from 'lucide-react';
import WorkspaceShell from '../shared/WorkspaceShell';
import { PanelEmpty, WorkspaceBand, WorkspaceMetricStrip, WorkspacePanel, WS_ACTION_ROW } from '../shared/WorkspaceUI';

interface Props {
  userRole: string;
  currentUser: any;
  onLogout: () => void;
}

// Workspace ini belum terhubung ke data (metrik "—"). Tombol "Refresh" lama
// dihapus di v2.17.0: tidak punya handler, jadi hanya kontrol palsu.
export const InsurerLiaisonDashboard: React.FC<Props> = ({ userRole, currentUser, onLogout }) => {
  return (
    <WorkspaceShell
      workspace="insurer"
      userRole={userRole}
      userName={currentUser?.name}
      onLogout={onLogout}
    >
      <div className="animate-fade-in space-y-5">
        <WorkspaceBand
          eyebrow="Insurer liaison"
          title="Percepat review dan penerbitan polis"
          sub="Percepat turnaround review, kelola review token, pantau SLA, dan pastikan polis terbit tepat waktu."
        />

        <WorkspaceMetricStrip
          metrics={[
            { label: 'Menunggu review', value: '—', sub: 'Butuh tindak lanjut', tone: 'sun', Icon: ClipboardCheck },
            { label: 'Lewat SLA', value: '—', sub: 'Perlu eskalasi', tone: 'clay', Icon: AlarmClock },
            { label: 'Review terkirim', value: '—', sub: 'Token aktif', tone: 'jade', Icon: Send },
            { label: 'Siap terbit', value: '—', sub: 'Disetujui, menunggu polis', tone: 'forest', Icon: Stamp },
          ]}
        />

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <WorkspacePanel title="Review insurer" sub="Antrean prioritas">
            <PanelEmpty
              Icon={FileCheck}
              title="Antrean review akan muncul di sini"
              hint="Terhubung ke order yang menunggu review insurer."
            />
          </WorkspacePanel>
          <WorkspacePanel title="Aksi cepat" sub="Alat insurer">
            <div className="grid gap-2 p-4">
              {[
                { label: 'Kirim review link', desc: 'Buat & kirim token' },
                { label: 'Review token', desc: 'Kelola token aktif/kedaluwarsa' },
                { label: 'Produk per insurer', desc: 'Konfigurasi produk & tarif' },
                { label: 'Aktivitas insurer', desc: 'Linimasa & SLA' },
                { label: 'Set tarif OJK', desc: 'Kelola set tarif' },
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

export default InsurerLiaisonDashboard;
