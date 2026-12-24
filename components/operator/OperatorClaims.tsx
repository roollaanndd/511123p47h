// OperatorClaims.tsx — Klaim tab. Approve/reject claims.
import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, XCircle, Eye, Search, X } from 'lucide-react';
import { Language } from '../../types';
import { AgentArtKeyframes, SpotClaims, AgentEmpty } from '../agent/AgentArt';
import { CLAIM_STATUS_META, getStatusMeta } from '../../lib/statusMeta';
import { SkeletonCard, useToast, useConfirmDialog, OverlayPortal } from '../ui';
import { useT } from '../../src/i18n';
import { listClaims, updateClaimStatus, type OperatorClaim } from '../../services/operatorService';
import { claimAgeHours } from '../../services/adminMetrics';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import SlaTimer from '../shared/SlaTimer';
import LoadFailed, { ListOutdated } from '../shared/LoadFailed';

interface Props {
  operator: any;
  lang: Language;
  refreshTick: number;
}

const STATUS_TABS = [
  { id: 'SUBMITTED',     label: 'Baru' },
  { id: 'UNDER_REVIEW',  label: 'Ditinjau' },
  { id: 'APPROVED',      label: 'Disetujui' },
  { id: 'REJECTED',      label: 'Ditolak' },
  { id: 'PAID',          label: 'Dibayar' },
  { id: 'ALL',           label: 'Semua' },
] as const;

const fmtIdr = (n: number | null) => n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

const OperatorClaims: React.FC<Props> = ({ lang, refreshTick }) => {
  const t = useT(lang);
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [activeStatus, setActiveStatus] = useState<string>('SUBMITTED');
  const [claims, setClaims] = useState<OperatorClaim[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  // Saringan yang menghasilkan daftar di layar: daftar status lain bukan pengganti.
  const [rowsFor, setRowsFor] = useState<string | null>(null);
  const [selectedClaim, setSelectedClaim] = useState<OperatorClaim | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const status = activeStatus === 'ALL' ? undefined : activeStatus;
      const data = await listClaims(status, 200);
      setClaims(data);
      setRowsFor(activeStatus);
    } catch (e: any) {
      console.error('OperatorClaims load:', e);
      setLoadFailed(true);
      toast.error(`Gagal memuat klaim: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [activeStatus, toast]);

  const listOutdated = loadFailed && claims.length > 0 && rowsFor === activeStatus;

  useEffect(() => { load(); }, [load, refreshTick]);

  const filtered = claims.filter(c => {
    if (!query.trim()) return true;
    const q = query.toLowerCase();
    return c.id.toLowerCase().includes(q)
      || (c.claim_type ?? '').toLowerCase().includes(q)
      || (c.description ?? '').toLowerCase().includes(q)
      || (c.location ?? '').toLowerCase().includes(q);
  });

  const handleApprove = async (c: OperatorClaim) => {
    const ok = await confirm({
      title: 'Setujui Klaim',
      description: `Setujui klaim ${c.id.slice(0, 8)} atas ${c.claim_type ?? 'Klaim'}? Estimasi: ${fmtIdr(c.amount_estimated)}`,
      confirmLabel: 'Setujui',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      await updateClaimStatus(c.id, 'APPROVED', 'Disetujui oleh operator');
      toast.success('Klaim disetujui');
      load();
    } catch (e: any) {
      toast.error(`Gagal: ${e.message}`);
    }
  };

  const handleReject = async (c: OperatorClaim) => {
    const ok = await confirm({
      title: 'Tolak Klaim',
      description: `Tolak klaim ${c.id.slice(0, 8)}? Aksi ini akan memberi tahu nasabah bahwa klaimnya ditolak.`,
      confirmLabel: 'Tolak',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      await updateClaimStatus(c.id, 'REJECTED', 'Ditolak oleh operator');
      toast.info('Klaim ditolak');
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
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-ds-admin-lime">Operasional Klaim</p>
            <h1 className="text-xl font-black tracking-tight mt-1">Antrian Klaim</h1>
            <p className="text-xs text-white/80 mt-1 leading-relaxed">
              {t('Review claim evidence and decide quickly & fairly.', 'Tinjau bukti klaim dan putuskan dengan cepat & adil.')}
            </p>
          </div>
          <div className="shrink-0 hidden sm:block">
            <SpotClaims size={68} />
          </div>
        </div>
      </section>

      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari ID / tipe klaim / lokasi…"
          aria-label="Cari klaim"
          className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-ds-card border border-ds-border text-sm text-ds-ink placeholder-ds-ink3 outline-none focus:border-ds-admin-forest transition-colors"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Hapus pencarian"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      <AdminSegmentedTabs
        options={STATUS_TABS}
        value={activeStatus}
        onChange={setActiveStatus}
        layoutId="op-claims-tab"
        ariaLabel="Filter status klaim"
        className="w-full"
      />

      {listOutdated && <ListOutdated what="Klaim" onRetry={() => void load()} />}
      {loadFailed && !listOutdated ? (
        <LoadFailed what="Klaim" onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <AgentEmpty
          title="Tidak ada klaim"
          desc="Antrian klaim kosong untuk status ini."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map(c => {
            const statusColor = {
              SUBMITTED:     'bg-blue-50 text-blue-600 dark:bg-blue-950/30 dark:text-blue-400',
              UNDER_REVIEW:  'bg-amber-50 text-ds-amber dark:bg-amber-950/30 dark:text-amber-400',
              APPROVED:      'bg-emerald-50 text-ds-green dark:bg-emerald-950/30 dark:text-emerald-400',
              REJECTED:      'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400',
              PAID:          'bg-ds-green-tint text-ds-green',
            }[c.status] ?? 'bg-ds-card2 text-ds-ink3';
            return (
              <div key={c.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-ds-ink3">{c.id.slice(0, 8)}</p>
                    <p className="text-sm font-bold text-ds-ink mt-0.5">{c.claim_type ?? 'Klaim'}</p>
                    <p className="text-xs text-ds-ink2 mt-0.5 line-clamp-2">{c.description ?? '-'}</p>
                    <p className="text-xs text-ds-ink3 mt-1 tabular-nums">Estimasi: {fmtIdr(c.amount_estimated)}</p>
                    <p className="text-2xs text-ds-ink3 mt-1">{new Date(c.created_at).toLocaleString('id-ID')}</p>
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${statusColor}`}>
                      {getStatusMeta(c.status, CLAIM_STATUS_META).label}
                    </span>
                    {/* SLA review 24 jam — warna adalah informasi (roadmap #10). */}
                    {(c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW') && (
                      <SlaTimer hours={claimAgeHours(c) ?? 0} targetHours={24} />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ds-border">
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); setSelectedClaim(c); }}
                    className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 flex items-center justify-center gap-1"
                  >
                    <Eye size={12} /> Detail
                  </button>
                  {(c.status === 'SUBMITTED' || c.status === 'UNDER_REVIEW') && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => { triggerAdminRipple(e); handleApprove(c); }}
                        className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 size={12} /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { triggerAdminRipple(e); handleReject(c); }}
                        className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white flex items-center justify-center gap-1"
                      >
                        <XCircle size={12} /> Tolak
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selectedClaim && (
        <OverlayPortal>
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelectedClaim(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className="relative mx-auto w-full max-w-4xl bg-white dark:bg-[#0F1829] rounded-t-3xl shadow-2xl max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 pt-3 pb-2 bg-inherit">
              <div className="w-12 h-1 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between px-5">
                <h3 className="text-lg font-black text-gray-900 dark:text-white">Detail Klaim</h3>
                <button
                  type="button"
                  onClick={() => setSelectedClaim(null)}
                  aria-label="Tutup"
                  className="w-8 h-8 rounded-full bg-gray-50 dark:bg-[#162035] text-gray-500 dark:text-gray-400 flex items-center justify-center text-lg"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="px-5 pb-8 space-y-2 text-sm">
              <Row label="ID" value={selectedClaim.id.slice(0, 8)} />
              <Row label="Tipe" value={selectedClaim.claim_type ?? '-'} />
              <Row label="Lokasi" value={selectedClaim.location ?? '-'} />
              <Row label="Deskripsi" value={selectedClaim.description ?? '-'} />
              <Row label="Estimasi" value={fmtIdr(selectedClaim.amount_estimated)} />
              <Row label="Disetujui" value={fmtIdr(selectedClaim.amount_approved)} />
              <Row label="Status" value={getStatusMeta(selectedClaim.status, CLAIM_STATUS_META).label} />
              <Row label="Catatan penilai" value={selectedClaim.adjuster_notes ?? '-'} />
              <Row label="Dibuat" value={new Date(selectedClaim.created_at).toLocaleString('id-ID')} />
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

export default OperatorClaims;
