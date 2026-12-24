// OperatorWithdrawals.tsx — Tarik tab. Review/reject agent withdrawal requests.
// Approval of every tier (L1/L2/L3) is finance-only since 2026-10-23 (owner's
// call); the gateway rejects `admin_approve_withdrawal` from an operator, so
// this screen no longer offers it.
import React, { useEffect, useState, useCallback } from 'react';
import { XCircle, Eye, EyeOff } from 'lucide-react';
import { Language } from '../../types';
import { useT } from '../../src/i18n';
import { AgentArtKeyframes, SpotWallet, AgentEmpty } from '../agent/AgentArt';
import { SkeletonCard, useToast, OverlayPortal } from '../ui';
import { plainStatusLabel } from '../../lib/statusMeta';
import { listWithdrawals, rejectWithdrawal, type OperatorWithdrawal } from '../../services/operatorService';
import {
  OPERATOR_HIDE_AMOUNTS_KEY,
  maskAmount,
  maskBankAccount,
} from '../../services/opsInsurerSecurity';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import { matchHolderName, type NameMatch } from '../../services/agentBankAccounts';
import LoadFailed, { ListOutdated } from '../shared/LoadFailed';

/**
 * v2.51.0: tanda kecocokan nama pemilik rekening dengan nama akun Mitra.
 * Hanya petunjuk untuk operator; cocokkan tetap dengan foto buku tabungan.
 */
const NAME_MATCH_UI: Record<NameMatch, { label: string; cls: string }> = {
  match:    { label: 'Nama cocok',        cls: 'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400' },
  partial:  { label: 'Nama mirip, cek',   cls: 'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400' },
  mismatch: { label: 'Nama beda, cek',    cls: 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400' },
  unknown:  { label: 'Nama belum bisa dicek', cls: 'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400' },
};
const NameMatchBadge: React.FC<{ holder?: string | null; agent?: string | null }> = ({ holder, agent }) => {
  const ui = NAME_MATCH_UI[matchHolderName(holder ?? '', agent ?? '')];
  return <span className={`inline-block text-2xs font-bold px-2 py-0.5 rounded-full ${ui.cls}`}>{ui.label}</span>;
};

interface Props {
  operator: any;
  lang: Language;
  refreshTick: number;
}

const STATUS_TABS = [
  { id: 'PENDING_L1',    label: 'L1' },
  { id: 'PENDING_L2',    label: 'L2' },
  { id: 'PENDING_L3',    label: 'L3' },
  { id: 'APPROVED',      label: 'Disetujui' },
  { id: 'DISBURSED',     label: 'Dicairkan' },
  { id: 'REJECTED',      label: 'Ditolak' },
  { id: 'ALL',           label: 'Semua' },
] as const;

const fmtIdr = (n: number | null) => n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

const OperatorWithdrawals: React.FC<Props> = ({ lang, refreshTick }) => {
  const t = useT(lang);
  const toast = useToast();
  const [activeStatus, setActiveStatus] = useState<string>('PENDING_L1');
  const [withdrawals, setWithdrawals] = useState<OperatorWithdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  // Saringan yang menghasilkan daftar di layar: daftar status lain bukan pengganti.
  const [rowsFor, setRowsFor] = useState<string | null>(null);
  const [selected, setSelected] = useState<OperatorWithdrawal | null>(null);
  const [rejectModal, setRejectModal] = useState<OperatorWithdrawal | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [hideAmounts, setHideAmounts] = useState<boolean>(() => {
    try { return sessionStorage.getItem(OPERATOR_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });

  const togglePrivacy = (e: React.MouseEvent<HTMLButtonElement>) => {
    triggerAdminRipple(e);
    setHideAmounts(prev => {
      const next = !prev;
      try { sessionStorage.setItem(OPERATOR_HIDE_AMOUNTS_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const status = activeStatus === 'ALL' ? undefined : activeStatus;
      const data = await listWithdrawals(status, 200);
      setWithdrawals(data);
      setRowsFor(activeStatus);
    } catch (e: any) {
      console.error('OperatorWithdrawals load:', e);
      setLoadFailed(true);
      toast.error(`Gagal memuat penarikan: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [activeStatus, toast]);

  const listOutdated = loadFailed && withdrawals.length > 0 && rowsFor === activeStatus;

  useEffect(() => { load(); }, [load, refreshTick]);

  const handleReject = (w: OperatorWithdrawal) => {
    // FIX v1.42.0: replace native prompt() with in-app modal
    setRejectModal(w);
    setRejectReason('');
  };

  const confirmReject = async () => {
    if (!rejectModal) return;
    const reason = rejectReason.trim();
    if (!reason) {
      toast.error(t('Reason required', 'Alasan wajib diisi'));
      return;
    }
    try {
      await rejectWithdrawal(rejectModal.id, reason);
      toast.info(t('Withdrawal rejected', 'Penarikan ditolak'));
      setRejectModal(null);
      load();
    } catch (e: any) {
      toast.error(`Gagal: ${e.message}`);
    }
  };

  if (loading) {
    return (
      <div className="px-5 pt-5 space-y-3">
        <SkeletonCard />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-4 pb-4">
      <AgentArtKeyframes />
      <section
        className="relative overflow-hidden rounded-[1.75rem] p-5 text-white shadow-ds-md"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(120deg, #0f3d31, #076653))' }}
      >
        <div aria-hidden className="absolute -right-12 -top-14 h-44 w-44 rounded-full border border-white/10 pointer-events-none" />
        <div className="relative z-10 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-ds-admin-lime">Keuangan & Payout</p>
            <h1 className="text-xl font-black tracking-tight mt-1">Antrian Penarikan</h1>
            <p className="text-xs text-white/80 mt-1 leading-relaxed">
              Persetujuan L1/L2/L3 ada di tim finance. Di sini kamu meninjau dan menolak.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label={hideAmounts ? 'Tampilkan nominal' : 'Sembunyikan nominal'}
              aria-pressed={hideAmounts}
              className="adm-ripple adm-press flex h-9 w-9 items-center justify-center rounded-full border border-white/20 bg-white/10 text-white backdrop-blur-sm hover:border-ds-admin-lime/50 hover:bg-white/15"
              style={{ ['--adm-ripple-color' as string]: 'rgba(255, 255, 255, 0.35)' }}
            >
              {hideAmounts ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <div className="hidden sm:block">
              <SpotWallet size={64} />
            </div>
          </div>
        </div>
      </section>

      <AdminSegmentedTabs
        options={STATUS_TABS}
        value={activeStatus}
        onChange={setActiveStatus}
        layoutId="op-withdrawals-tab"
        ariaLabel="Filter status penarikan"
        className="w-full"
      />

      {listOutdated && <ListOutdated what="Penarikan" onRetry={() => void load()} />}
      {loadFailed && !listOutdated ? (
        <LoadFailed what="Penarikan" onRetry={() => void load()} />
      ) : withdrawals.length === 0 ? (
        <AgentEmpty
          title="Tidak ada penarikan"
          desc="Antrian penarikan kosong untuk status ini."
        />
      ) : (
        <div className="space-y-3">
          {withdrawals.map(w => {
            const statusColor = {
              PENDING_L1:    'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400',
              PENDING_L2:    'bg-orange-50 text-orange-600 dark:bg-orange-950/30 dark:text-orange-400',
              PENDING_L3:    'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
              APPROVED:      'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
              DISBURSED:     'bg-ds-green-tint text-ds-green',
              REJECTED:      'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
              CANCELLED:     'bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400',
            }[w.status] ?? 'bg-ds-card2 text-ds-ink3';
            return (
              <div key={w.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-ds-ink">{w.agent_name ?? 'Agen'}</p>
                    <p className="text-xs text-ds-ink3 truncate">{w.agent_email ?? '-'}</p>
                    <p className="text-sm font-black text-ds-green mt-1 tabular-nums">{maskAmount(fmtIdr(w.amount), hideAmounts)}</p>
                    <p className="text-2xs text-ds-ink3 mt-0.5 tabular-nums">
                      Net: {maskAmount(fmtIdr(w.net_amount), hideAmounts)} · {w.bank_code ?? '-'} · {maskBankAccount(w.account_number)}
                    </p>
                    <p className="text-2xs text-ds-ink3 mt-0.5 truncate">a.n. {w.account_holder_name ?? '-'}</p>
                    <div className="mt-1"><NameMatchBadge holder={w.account_holder_name} agent={w.agent_name} /></div>
                    <p className="text-2xs text-ds-ink3 mt-1">{new Date(w.created_at).toLocaleString('id-ID')}</p>
                  </div>
                  <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${statusColor}`}>
                    {plainStatusLabel('withdrawal', w.status)}
                  </span>
                </div>

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ds-border">
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); setSelected(w); }}
                    className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 flex items-center justify-center gap-1"
                  >
                    <Eye size={12} /> Detail
                  </button>
                  {/* FIX 2026-10-26 (cross-app audit #7): reject was gated to
                      PENDING_L1 only, but the gateway's admin_reject_withdrawal
                      accepts every PENDING_* state — an L2/L3-stuck request had
                      no operator exit short of finance. Align with the server. */}
                  {w.status.startsWith('PENDING') && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); handleReject(w); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white flex items-center justify-center gap-1"
                    >
                      <XCircle size={12} /> Tolak
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <OverlayPortal>
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelected(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative mx-auto w-full max-w-4xl bg-white dark:bg-[#0F1829] rounded-t-3xl shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 pt-3 pb-2 bg-inherit">
              <div className="w-12 h-1 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between px-5">
                <h3 className="text-lg font-black text-gray-900 dark:text-white">Detail Penarikan</h3>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Tutup"
                  className="w-8 h-8 rounded-full bg-gray-50 dark:bg-[#162035] text-gray-500 dark:text-gray-400 flex items-center justify-center text-lg"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="px-5 pb-8 space-y-2 text-sm">
              <Row label="ID" value={selected.id.slice(0, 8)} />
              <Row label="Agen" value={selected.agent_name ?? '-'} />
              <Row label="Email" value={selected.agent_email ?? '-'} />
              <Row label="Telepon" value={selected.agent_phone ?? '-'} />
              <Row label="Jumlah" value={maskAmount(fmtIdr(selected.amount), hideAmounts)} />
              <Row label="Biaya transfer" value={maskAmount(fmtIdr(selected.xendit_fee), hideAmounts)} />
              <Row label="Net" value={maskAmount(fmtIdr(selected.net_amount), hideAmounts)} />
              <Row label="Bank" value={selected.bank_code ?? '-'} />
              <Row label="No. Rekening" value={hideAmounts ? maskBankAccount(selected.account_number) : (selected.account_number ?? '-')} />
              <Row label="Nama Pemilik" value={selected.account_holder_name ?? '-'} />
              <div className="flex justify-between items-center gap-3 py-2.5 px-3 border-b border-gray-200 dark:border-[#262626] bg-white dark:bg-[#0F1829]">
                <span className="text-gray-500 dark:text-gray-400 text-2xs font-bold uppercase tracking-widest">Cek Nama</span>
                <NameMatchBadge holder={selected.account_holder_name} agent={selected.agent_name} />
              </div>
              <Row label="Status" value={plainStatusLabel('withdrawal', selected.status)} />
              <Row label="Dijadwalkan" value={selected.scheduled_disburse_at ? new Date(selected.scheduled_disburse_at).toLocaleString('id-ID') : '-'} />
              <Row label="Dibuat" value={new Date(selected.created_at).toLocaleString('id-ID')} />
            </div>
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* FIX v1.42.0: in-app modal for rejection reason (replaces native prompt) */}
      {rejectModal && (
        <OverlayPortal>
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className="w-full sm:max-w-md bg-white dark:bg-[#0F1829] text-gray-900 dark:text-white rounded-2xl border border-gray-200 dark:border-[#262626] shadow-2xl">
            <div className="p-5">
              <h3 className="text-base font-bold mb-1">{t('Reject Withdrawal?', 'Tolak Penarikan?')}</h3>
              <p className="text-xs text-gray-500 dark:text-gray-400 mb-4">
                {t('Provide a reason for rejecting this withdrawal request.', 'Berikan alasan penolakan untuk permintaan penarikan ini.')}
              </p>
              <textarea
                autoFocus
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                placeholder={t('Rejection reason...', 'Alasan penolakan...')}
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-[#262626] bg-white dark:bg-[#162035] text-gray-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-rose-500 resize-none"
              />
              <div className="flex gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => setRejectModal(null)}
                  className="adm-press flex-1 py-2.5 rounded-xl text-sm font-bold border border-gray-200 dark:border-[#262626] text-gray-500 dark:text-gray-400"
                >
                  {t('Cancel', 'Batal')}
                </button>
                <button
                  type="button"
                  onClick={confirmReject}
                  disabled={!rejectReason.trim()}
                  className="adm-ripple adm-press flex-1 py-2.5 rounded-xl text-sm font-bold bg-rose-500 text-white disabled:opacity-50"
                >
                  {t('Reject', 'Tolak')}
                </button>
              </div>
            </div>
          </div>
        </div>
        </OverlayPortal>
      )}
    </div>
  );
};

const Row: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex justify-between gap-3 py-2.5 px-3 border-b border-gray-200 dark:border-[#262626] bg-white dark:bg-[#0F1829]">
    <span className="text-gray-500 dark:text-gray-400 text-2xs font-bold uppercase tracking-widest">{label}</span>
    <span className="text-gray-900 dark:text-white text-xs font-medium text-right break-all max-w-[60%]">{value}</span>
  </div>
);

export default OperatorWithdrawals;
