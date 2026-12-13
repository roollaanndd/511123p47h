// Antrean hapus akun (v2.26.0) — Admin inti (MASTER_ADMIN, ADMIN).
//
// Nasabah dan mitra meminta hapus akun dari profil app atau /hapus-akun.
// Saat diminta, akun langsung nonaktif (login diblokir di gateway). Di sini
// admin memprosesnya dalam batas waktu yang dijanjikan (30 hari):
//   • Setujui  → data pribadi dianonimkan, akun login dihapus. Catatan polis,
//                klaim, pembayaran dan komisi tetap ada tanpa data pengenal.
//   • Tolak    → akun aktif lagi; alasan wajib diisi (mis. permintaan salah).
// Mitra dengan saldo komisi atau penarikan terbuka ditolak gateway sampai
// uangnya selesai dicairkan, dan tombol Setujui di sini ikut dimatikan.
import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Clock, Wallet } from 'lucide-react';
import {
  type DeletionRequestRow, type DeletionStatus,
  listDeletionRequests, processDeletionRequest,
} from '../../services/accountDeletion';
import { DELETION_PROCESSING_DAYS } from '../shared/DeleteAccountSheet';
import { AdminPageHeader, AdminErrorBanner, AdminEmptyState } from './adminUI';
import { AdminModal } from './shared/AdminModal';
import { Button } from '../ui/Button';
import { useToast } from '../ui';

const fmtIDR = (n: number) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const fmtDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const ROLE_LABEL: Record<string, string> = { CUSTOMER: 'Nasabah', AGENT: 'Mitra' };
const TABS: { id: DeletionStatus; label: string }[] = [
  { id: 'PENDING', label: 'Menunggu' },
  { id: 'COMPLETED', label: 'Selesai' },
  { id: 'REJECTED', label: 'Ditolak' },
];

/** Tenggat proses: tanggal permintaan + 30 hari. */
export const deletionDueDate = (requestedAt: string): Date => {
  const d = new Date(requestedAt);
  d.setDate(d.getDate() + DELETION_PROCESSING_DAYS);
  return d;
};

/** Alasan tombol Setujui dimatikan, atau null bila boleh disetujui. */
export const approveBlockReason = (r: Pick<DeletionRequestRow, 'role' | 'wallet_balance' | 'open_withdrawals'>): string | null => {
  if (r.role !== 'AGENT') return null;
  if (r.open_withdrawals > 0) return 'Masih ada penarikan komisi yang belum selesai.';
  if (r.wallet_balance > 0) return `Saldo komisi ${fmtIDR(r.wallet_balance)} belum dicairkan.`;
  return null;
};

export const AccountDeletionQueue: React.FC = () => {
  const toast = useToast();
  const [tab, setTab] = useState<DeletionStatus>('PENDING');
  const [rows, setRows] = useState<DeletionRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [target, setTarget] = useState<{ row: DeletionRequestRow; approve: boolean } | null>(null);

  const load = async (status: DeletionStatus = tab) => {
    setLoading(true);
    setLoadError(null);
    try {
      setRows(await listDeletionRequests(status));
    } catch (e: any) {
      setLoadError(e?.message ?? 'Gagal memuat antrean.');
    } finally {
      setLoading(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { load(tab); }, [tab]);

  return (
    <div className="space-y-6">
      <AdminPageHeader
        title="Hapus Akun"
        subtitle={`Permintaan hapus akun nasabah dan mitra. Proses dalam ${DELETION_PROCESSING_DAYS} hari sejak diminta.`}
      />

      {loadError && <AdminErrorBanner message={loadError} onRetry={() => load()} />}

      <div className="flex gap-1 bg-ds-card2 p-1 rounded-xl w-fit" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-bold transition-all ${
              tab === t.id ? 'bg-ds-card text-ds-ink shadow-ds-sm' : 'text-ds-ink3 hover:text-ds-ink'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-10 text-ds-ink3">Memuat...</div>
      ) : rows.length === 0 ? (
        <AdminEmptyState
          icon={tab === 'PENDING' ? CheckCircle2 : Clock}
          title={tab === 'PENDING' ? 'Tidak ada permintaan' : 'Belum ada riwayat'}
          hint={tab === 'PENDING' ? 'Permintaan hapus akun baru akan muncul di sini.' : 'Permintaan yang sudah diproses akan muncul di sini.'}
        />
      ) : (
        <div className="space-y-3">
          {rows.map((r) => {
            const blocked = approveBlockReason(r);
            const due = deletionDueDate(r.requested_at);
            const overdue = r.status === 'PENDING' && due.getTime() < Date.now();
            return (
              <div key={r.id} className="rounded-2xl border border-ds-border bg-ds-card p-5">
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-ds-ink">{r.user?.name ?? '—'}</span>
                      <span className="text-2xs font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-ds-card2 text-ds-ink2">
                        {ROLE_LABEL[r.role] ?? r.role}
                      </span>
                      <span className="text-2xs font-bold uppercase tracking-wider text-ds-ink3">{r.source === 'WEB' ? 'Web' : 'App'}</span>
                    </div>
                    <div className="text-xs text-ds-ink2 break-all">
                      {[r.user?.email, r.user?.phone].filter(Boolean).join(' · ') || '—'}
                    </div>
                    <div className="text-xs text-ds-ink3">
                      Diminta {fmtDate(r.requested_at)}
                      {r.status === 'PENDING'
                        ? <span className={overdue ? ' font-bold text-ds-red' : ''}> · tenggat {fmtDate(due.toISOString())}</span>
                        : <> · diproses {fmtDate(r.processed_at)}</>}
                    </div>
                    {r.reason && <p className="text-sm text-ds-ink2">Alasan pengguna: {r.reason}</p>}
                    {r.admin_note && <p className="text-sm text-ds-ink2">Catatan admin: {r.admin_note}</p>}
                    {r.role === 'AGENT' && (
                      <div className="inline-flex items-center gap-1.5 text-xs text-ds-ink2">
                        <Wallet size={13} />
                        Saldo {fmtIDR(r.wallet_balance)} · penarikan terbuka {r.open_withdrawals}
                      </div>
                    )}
                    {r.status === 'PENDING' && blocked && (
                      <p className="text-xs font-semibold text-ds-red">{blocked} Selesaikan dulu sebelum menyetujui.</p>
                    )}
                  </div>
                  {r.status === 'PENDING' && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" variant="secondary" onClick={() => setTarget({ row: r, approve: false })}>
                        Tolak
                      </Button>
                      <Button size="sm" variant="danger" disabled={!!blocked} onClick={() => setTarget({ row: r, approve: true })}>
                        Setujui hapus
                      </Button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {target && (
        <DecisionModal
          row={target.row}
          approve={target.approve}
          onClose={() => setTarget(null)}
          onDone={(msg) => {
            setTarget(null);
            toast.success(msg);
            load();
          }}
        />
      )}
    </div>
  );
};

const DecisionModal: React.FC<{
  row: DeletionRequestRow;
  approve: boolean;
  onClose: () => void;
  onDone: (message: string) => void;
}> = ({ row, approve, onClose, onDone }) => {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const noteRequired = !approve;

  const submit = async () => {
    if (noteRequired && !note.trim()) { setError('Isi alasan penolakan.'); return; }
    setBusy(true);
    setError(null);
    try {
      await processDeletionRequest(row.id, approve ? 'APPROVE' : 'REJECT', note.trim());
      onDone(approve ? 'Akun dihapus dan data pribadi dianonimkan.' : 'Permintaan ditolak, akun aktif lagi.');
    } catch (e: any) {
      setError(e?.message ?? 'Gagal memproses permintaan.');
      setBusy(false);
    }
  };

  return (
    <AdminModal
      onClose={busy ? () => {} : onClose}
      dismissible={!busy}
      size="md"
      icon={approve ? <CheckCircle2 size={18} className="text-ds-red" /> : <XCircle size={18} className="text-ds-ink2" />}
      title={approve ? 'Hapus akun ini?' : 'Tolak permintaan?'}
      subtitle={approve
        ? 'Nama, kontak, NIK, alamat, foto dan dokumen dihapus, lalu akun login dihapus. Ini tidak bisa dibatalkan.'
        : 'Akun aktif lagi dan pengguna bisa masuk seperti biasa.'}
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" fullWidth onClick={onClose} disabled={busy}>Batal</Button>
          <Button variant={approve ? 'danger' : 'primary'} fullWidth loading={busy} onClick={submit}>
            {approve ? 'Ya, hapus akun' : 'Ya, tolak'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        <p className="text-sm text-ds-ink2">
          {row.user?.name ?? '—'} ({ROLE_LABEL[row.role] ?? row.role}) · {row.user?.email ?? '—'}
        </p>
        <label className="block text-xs font-bold text-ds-ink2" htmlFor="deletion-note">
          {noteRequired ? 'Alasan penolakan (wajib)' : 'Catatan (opsional)'}
        </label>
        <textarea
          id="deletion-note"
          value={note}
          onChange={(e) => setNote(e.target.value.slice(0, 500))}
          rows={3}
          className="w-full rounded-xl border border-ds-border bg-ds-card px-3 py-2 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-ds-green"
        />
        {error && <p className="rounded-xl bg-ds-red-lt px-3 py-2 text-sm text-ds-red">{error}</p>}
      </div>
    </AdminModal>
  );
};

export default AccountDeletionQueue;
