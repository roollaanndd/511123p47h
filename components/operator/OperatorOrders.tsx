import { getStatusMeta } from '../../lib/statusMeta';
// OperatorOrders.tsx — Polis tab. List of policy orders, filter by status,
// approve/reject/issue inline. Detail sheet includes document viewer.
import React, { useEffect, useState, useCallback } from 'react';
import { FileText, Search, X, CheckCircle2, XCircle, Eye, Clock, ImageIcon, ExternalLink, Phone, CreditCard, AlertTriangle, Download } from 'lucide-react';
import { Language } from '../../types';
import { AgentArtKeyframes, SpotOrders, AgentEmpty } from '../agent/AgentArt';
import { SkeletonCard, useToast, useConfirmDialog } from '../ui';
import { useT } from '../../src/i18n';
import {
  listOrders,
  updateOrderStatus,
  sendInsurerReviewLink,
  listOperatorB2BBatches,
  assignB2BBatchInsurer,
  listActiveInsurersForOperator,
  type OperatorOrder,
  type OperatorB2BBatch,
  type OperatorActiveInsurer,
} from '../../services/operatorService';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromOperatorOrder } from '../../services/quotationSlipAdapter';
import { pendingAgeHours } from '../../services/adminMetrics';
import { safeExternalUrl } from '../../services/opsInsurerSecurity';
import { menungguSejak, orderMitra, perluPerbaikan } from '../../services/berkasAdmin';
import { isResubmitted, lastRevision } from '../../supabase/functions/_shared/orderRevision';
import { kapan } from '../shared/meja/format';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import SlaTimer from '../shared/SlaTimer';
import ModuleIcon from '../shared/ModuleIcon';
import { OrderRevisionPanel, RejectOrderModal, type SheetStyles } from './OperatorOrderRevision';

interface Props {
  operator: any;
  lang: Language;
  refreshTick: number;
  initialFilter?: string;
}

const VIEW_MODES = [
  { id: 'orders', label: 'Polis Individual' },
  { id: 'b2b',    label: 'Batch B2B' },
] as const;

const STATUS_TABS = [
  { id: 'SUBMITTED',     label: 'Baru' },
  { id: 'UNDER_REVIEW',  label: 'Ditinjau' },
  { id: 'APPROVED',      label: 'Disetujui' },
  { id: 'ISSUED',        label: 'Terbit' },
  { id: 'REJECTED',      label: 'Ditolak' },
  { id: 'ALL',           label: 'Semua' },
] as const;

const fmtIdr = (n: number | null) => n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

// Use explicit colors (not CSS vars) for the modal to ensure visibility in both light + dark
const SHEET_BG = 'bg-white dark:bg-[#0F1829]';
const SHEET_TEXT = 'text-gray-900 dark:text-white';
const SHEET_TEXT_MUTED = 'text-gray-500 dark:text-gray-400';
const SHEET_BORDER = 'border-gray-200 dark:border-[#1E2D3D]';
const SHEET_INSET = 'bg-gray-50 dark:bg-[#162035]';
const SHEET_STYLES: SheetStyles = { bg: SHEET_BG, text: SHEET_TEXT, muted: SHEET_TEXT_MUTED, border: SHEET_BORDER, inset: SHEET_INSET };

/** Order yang sudah diperbaiki dan dikirim ulang menunggu keputusan baru: "Pending". */
const PENDING_BADGE = getStatusMeta('SUBMITTED').badgeClass;

const OperatorOrders: React.FC<Props> = ({ lang, refreshTick, initialFilter }) => {
  const t = useT(lang);
  void t; // i18n helper — strings will be translated incrementally
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [viewMode, setViewMode] = useState<'orders' | 'b2b'>(initialFilter === 'b2b' ? 'b2b' : 'orders');
  const [activeStatus, setActiveStatus] = useState<string>(
    initialFilter && initialFilter !== 'b2b' ? initialFilter : 'SUBMITTED',
  );
  const [orders, setOrders] = useState<OperatorOrder[]>([]);
  const [b2bBatches, setB2bBatches] = useState<OperatorB2BBatch[]>([]);
  const [activeInsurers, setActiveInsurers] = useState<OperatorActiveInsurer[]>([]);
  const [batchInsurerChoice, setBatchInsurerChoice] = useState<Record<string, string>>({});
  const [assigningBatchId, setAssigningBatchId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<OperatorOrder | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  // FIX v1.42.0: replace native prompt() with in-app modal for policy number input
  const [issueModal, setIssueModal] = useState<{ order: OperatorOrder; value: string } | null>(null);
  // Penolakan selalu beralasan: mitra memperbaiki order dari kalimat itu.
  const [rejectOrder, setRejectOrder] = useState<OperatorOrder | null>(null);
  const [rejecting, setRejecting] = useState(false);

  useEffect(() => {
    if (initialFilter === 'b2b') {
      setViewMode('b2b');
    } else if (initialFilter) {
      setViewMode('orders');
      setActiveStatus(initialFilter);
    }
  }, [initialFilter]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (viewMode === 'b2b') {
        const [batches, insurers] = await Promise.all([
          listOperatorB2BBatches(),
          listActiveInsurersForOperator(),
        ]);
        setB2bBatches(batches);
        setActiveInsurers(insurers);
      } else {
        const status = activeStatus === 'ALL' ? undefined : activeStatus;
        const data = await listOrders(status, 200);
        setOrders(data);
      }
    } catch (e: any) {
      console.error('OperatorOrders load:', e);
      toast.error(`Gagal memuat data: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [activeStatus, viewMode, toast]);

  useEffect(() => { load(); }, [load, refreshTick]);

  useEffect(() => {
    if (!selectedOrder && !lightboxUrl && !rejectOrder) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (rejectOrder) { if (!rejecting) setRejectOrder(null); }
      else if (lightboxUrl) setLightboxUrl(null);
      else if (selectedOrder) setSelectedOrder(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedOrder, lightboxUrl, rejectOrder, rejecting]);

  const filtered = orders.filter(o => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (o.order_number ?? '').toLowerCase().includes(q)
      || (o.client_name ?? '').toLowerCase().includes(q)
      || (o.product_name ?? '').toLowerCase().includes(q);
  });

  const filteredBatches = b2bBatches.filter(b => {
    if (!query) return true;
    const q = query.toLowerCase();
    return (b.batch_number ?? '').toLowerCase().includes(q)
      || (b.company_name ?? '').toLowerCase().includes(q)
      || (b.insurer_name ?? '').toLowerCase().includes(q);
  });

  const handleAssignBatchInsurer = async (batch: OperatorB2BBatch) => {
    const insurerId = batchInsurerChoice[batch.id] || batch.insurer_id || activeInsurers[0]?.id;
    if (!insurerId) {
      toast.error('Pilih penanggung (Insurer) terlebih dahulu');
      return;
    }
    setAssigningBatchId(batch.id);
    try {
      const updated = await assignB2BBatchInsurer(batch.id, insurerId);
      toast.success(`Batch ${batch.batch_number} ditugaskan ke ${updated.insurer_name ?? 'Insurer'} & notifikasi WA terkirim`);
      if (updated.uw_declined_count) {
        toast.warning(`${updated.uw_declined_count} unit tidak memenuhi syarat underwriting ${updated.insurer_name ?? 'asuransi ini'}. ${updated.uw_declined_message ?? ''}`);
      }
      await load();
    } catch (e: any) {
      toast.error(`Gagal menugaskan insurer: ${e.message}`);
    } finally {
      setAssigningBatchId(null);
    }
  };

  const handleGenerateQuotation = async (o: OperatorOrder) => {
    try {
      toast.info('Membuat Slip Penawaran PDF (4 halaman)...');
      const slipData = fromOperatorOrder(o as any);
      await publishAndDownloadQuotation(slipData, { sourceApp: 'OPERATOR', orderId: o.id, totalPremiumNumeric: (o as any).total_premium ?? undefined });
      toast.success('Slip Penawaran berhasil dibuat!');
    } catch (e: any) {
      toast.error(`Gagal membuat PDF: ${e.message}`);
    }
  };

  const handleApprove = async (o: OperatorOrder) => {
    const ok = await confirm({
      title: 'Setujui Pengajuan Polis',
      description: `Setujui order ${o.order_number ?? o.id} untuk ${o.client_name}? Link review akan otomatis dikirim ke insurer (${o.insurer_name ?? 'penanggung'}) untuk ditinjau.`,
      confirmLabel: 'Setujui',
      variant: 'primary',
    });
    if (!ok) return;
    try {
      await updateOrderStatus(o.id, 'APPROVED', 'Disetujui oleh operator');
      // Trigger insurer review flow — generates secure token + sends email & WA
      try {
        // Server mengirim ke semua alamat asuransi; kosong berarti hanya lewat WhatsApp.
        const { insurerEmail } = await sendInsurerReviewLink(o.id);
        toast.success(`Order disetujui. Link review terkirim ke ${insurerEmail || 'WhatsApp asuransi'}`);
      } catch (emailErr: any) {
        // Order approved but email failed — still success, just warn
        toast.warning(`Order disetujui, tetapi asuransi belum dikabari: ${emailErr.message}`);
      }
      load();
    } catch (e: any) {
      toast.error(`Gagal menyetujui: ${e.message}`);
    }
  };

  const handleReject = async (o: OperatorOrder, reason: string) => {
    setRejecting(true);
    try {
      await updateOrderStatus(o.id, 'REJECTED', reason);
      toast.info(orderMitra(o) ? 'Order ditolak. Mitra sudah menerima alasannya.' : 'Order ditolak. Nasabah sudah menerima alasannya.');
      setRejectOrder(null);
      setSelectedOrder(null);
      load();
    } catch (e: any) {
      // Lembarnya tetap terbuka supaya alasan yang sudah ditulis tidak hilang.
      toast.error(`Gagal menolak: ${e.message}`);
    } finally {
      setRejecting(false);
    }
  };

  const handleIssue = (o: OperatorOrder) => {
    // Open in-app modal instead of native prompt()
    setIssueModal({ order: o, value: '' });
  };

  const confirmIssue = async () => {
    if (!issueModal) return;
    const policyNumber = issueModal.value.trim();
    if (!policyNumber) {
      toast.error('Nomor polis wajib diisi');
      return;
    }
    try {
      await updateOrderStatus(issueModal.order.id, 'ISSUED', 'Polis diterbitkan', policyNumber);
      toast.success('Polis diterbitkan');
      setIssueModal(null);
      load();
    } catch (e: any) {
      toast.error(`Gagal menerbitkan: ${e.message}`);
    }
  };

  const safeVehicleUrl = selectedOrder ? safeExternalUrl(selectedOrder.vehicle_image_url) : null;
  const safePolicyUrl = selectedOrder ? safeExternalUrl(selectedOrder.policy_document_url) : null;

  const isInitialEmptyLoading = loading && (viewMode === 'b2b' ? b2bBatches.length === 0 : orders.length === 0);
  if (isInitialEmptyLoading) {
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
        className="relative overflow-hidden rounded-[1.75rem] border border-slate-200/80 dark:border-emerald-900/60 p-5 text-slate-900 dark:text-white shadow-ds-sm"
        style={{ background: 'var(--ds-admin-hero, linear-gradient(180deg, #ffffff 0%, #f8fcfa 100%))' }}
      >
        <div aria-hidden className="absolute -right-12 -top-14 h-44 w-44 rounded-full border border-emerald-500/15 dark:border-white/10 pointer-events-none" />
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-2xs font-black uppercase tracking-[0.22em] text-emerald-700 dark:text-ds-admin-lime">
              Operasional Polis &amp; B2B
            </p>
            <h1 className="text-xl font-black tracking-tight mt-1 text-slate-900 dark:text-white">
              {viewMode === 'b2b' ? 'Batch Massal B2B' : 'Antrian Polis'}
            </h1>
            <p className="text-xs text-slate-600 dark:text-white/80 mt-1 leading-relaxed">
              {viewMode === 'b2b'
                ? 'Pantau batch B2B dan tugaskan penanggung (Insurer) untuk penerbitan polis induk.'
                : 'Review pengajuan, teruskan ke insurer, terbitkan polis, dan unduh quotation slip.'}
            </p>
          </div>
          <div className="shrink-0 hidden sm:block">
            <SpotOrders size={68} />
          </div>
        </div>
      </section>

      {/* Primary mode switcher: Polis Individual | Batch B2B */}
      <AdminSegmentedTabs
        options={VIEW_MODES}
        value={viewMode}
        onChange={(v) => setViewMode(v as 'orders' | 'b2b')}
        layoutId="op-orders-mode"
        ariaLabel="Mode antrean polis"
        className="w-full"
      />

      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder={viewMode === 'b2b' ? 'Cari no. batch / perusahaan / insurer…' : 'Cari order / nasabah / produk…'}
          aria-label={viewMode === 'b2b' ? 'Cari batch B2B' : 'Cari pengajuan polis'}
          className="w-full pl-9 pr-9 py-2.5 rounded-2xl bg-ds-card border border-ds-border text-sm text-ds-ink placeholder-ds-ink3 outline-none focus:border-emerald-600 transition-colors"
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

      {/* Status tabs (Individual orders only) */}
      {viewMode === 'orders' && (
        <AdminSegmentedTabs
          options={STATUS_TABS}
          value={activeStatus}
          onChange={setActiveStatus}
          layoutId="op-orders-tab"
          ariaLabel="Filter status polis"
          className="w-full"
        />
      )}

      {/* B2B Bulk Batches List */}
      {viewMode === 'b2b' ? (
        filteredBatches.length === 0 ? (
          <AgentEmpty
            title="Belum ada batch B2B"
            desc="Batch massal dari Portal B2B akan otomatis tersinkron di sini secara realtime."
          />
        ) : (
          <div className="space-y-3">
            {filteredBatches.map(b => {
              const statusColor = getStatusMeta(b.status).badgeClass;
              const selectedInsurer = batchInsurerChoice[b.id] ?? b.insurer_id ?? activeInsurers[0]?.id ?? '';
              return (
                <div key={b.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 transition-all space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-mono text-ds-ink3">{b.batch_number}</p>
                      <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{b.company_name ?? 'Perusahaan B2B'}</p>
                      <p className="text-xs text-ds-ink2 mt-0.5">
                        {b.item_count ?? 0} unit · {fmtIdr(b.total_premium)}
                      </p>
                      <p className="text-2xs text-ds-ink3 mt-1">
                        Penanggung: <span className="font-bold text-ds-ink2">{b.insurer_name ?? 'Belum ditugaskan'}</span>
                        {b.master_policy_number ? ` · Polis Induk ${b.master_policy_number}` : ''}
                      </p>
                    </div>
                    <span className={`shrink-0 text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${statusColor}`}>
                      {b.status.replace('_', ' ')}
                    </span>
                  </div>

                  {b.status !== 'ISSUED' && activeInsurers.length > 0 && (
                    <div className="pt-2.5 border-t border-ds-border flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <select
                        aria-label={`Pilih insurer untuk ${b.batch_number}`}
                        value={selectedInsurer}
                        onChange={(e) => setBatchInsurerChoice(prev => ({ ...prev, [b.id]: e.target.value }))}
                        className="flex-1 rounded-xl border border-ds-border bg-ds-card2 px-3 py-2 text-xs font-semibold text-ds-ink outline-none focus:border-emerald-600"
                      >
                        {activeInsurers.map(ins => (
                          <option key={ins.id} value={ins.id}>{ins.name}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={assigningBatchId === b.id}
                        onClick={(e) => { triggerAdminRipple(e); void handleAssignBatchInsurer(b); }}
                        className="adm-ripple adm-press shrink-0 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 text-xs font-extrabold disabled:opacity-60 transition-colors"
                      >
                        {assigningBatchId === b.id ? 'Menyimpan…' : b.insurer_id ? 'Ubah Insurer' : 'Tugaskan Insurer'}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : filtered.length === 0 ? (
        <AgentEmpty
          title="Tidak ada order"
          desc="Antrian kosong untuk status ini. Notifikasi pop-up akan muncul saat ada order baru."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map(o => {
            // FIX v1.42.0: use shared STATUS_META for consistent colors across all apps
            const resubmitted = isResubmitted(o);
            const revision = perluPerbaikan(o);
            const statusColor = resubmitted ? PENDING_BADGE : getStatusMeta(o.status).badgeClass;
            return (
              <div key={o.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-emerald-500/40 hover:shadow-ds-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-ds-ink3">{o.order_number ?? o.id.slice(0, 8)}</p>
                    <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{o.client_name}</p>
                    <p className="text-xs text-ds-ink2 mt-0.5">{o.product_name}</p>
                    <p className="text-xs text-ds-ink3 mt-1">{o.coverage_type} · {fmtIdr(o.total_premium)}</p>
                    {resubmitted && (
                      <p className="text-xs font-bold text-amber-700 dark:text-amber-400 mt-1">
                        Sudah diperbaiki {orderMitra(o) ? 'mitra' : 'nasabah'} · {kapan(lastRevision(o.vehicle_details)?.at)}
                      </p>
                    )}
                    {revision && (
                      <p className="text-xs text-ds-ink2 mt-1 line-clamp-2">
                        <span className="font-bold">
                          {!revision.ditolak || (revision.pihak === 'mitra' && !revision.habis) ? `Menunggu ${revision.pihak}` : 'Alasan'}:
                        </span>{' '}
                        {[revision.diminta, revision.alasan].filter(Boolean).join('. ') || 'alasannya tidak tercatat'}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5">
                    <span className={`text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${statusColor}`}>
                      {resubmitted ? 'Pending' : o.status.replace('_', ' ')}
                    </span>
                    {/* SLA keputusan 48 jam untuk order yang menunggu keputusan, dihitung
                        sejak dikirim ulang. Selama gilirannya di mitra, waktunya tidak berjalan. */}
                    {(o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW') && !revision && (
                      <SlaTimer hours={pendingAgeHours({ status: o.status, created_at: menungguSejak(o) }) ?? 0} targetHours={48} />
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ds-border">
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); setSelectedOrder(o); }}
                    className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 flex items-center justify-center gap-1"
                  >
                    <Eye size={12} /> Detail
                  </button>
                  {o.status === 'SUBMITTED' && (
                    <>
                      <button
                        type="button"
                        onClick={(e) => { triggerAdminRipple(e); handleApprove(o); }}
                        className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 size={12} /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={(e) => { triggerAdminRipple(e); setRejectOrder(o); }}
                        className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-rose-500 text-white flex items-center justify-center gap-1"
                      >
                        <XCircle size={12} /> Tolak
                      </button>
                    </>
                  )}
                  {o.status === 'UNDER_REVIEW' && !revision && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); handleApprove(o); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 size={12} /> Setujui
                    </button>
                  )}
                  {o.status === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); handleIssue(o); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                    >
                      <Clock size={12} /> Terbitkan
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Detail sheet — rebuilt with explicit dark mode + document viewer */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => setSelectedOrder(null)}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            className={`relative w-full ${SHEET_BG} rounded-t-3xl shadow-2xl max-h-[92vh] flex flex-col`}
            onClick={e => e.stopPropagation()}
          >
            {/* Drag handle */}
            <div className="shrink-0 pt-3 pb-2 bg-inherit">
              <div className="w-12 h-1 bg-gray-300 dark:bg-gray-600 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between px-5">
                <h3 className={`text-lg font-black ${SHEET_TEXT}`}>Detail Pengajuan</h3>
                <button
                  onClick={() => setSelectedOrder(null)}
                  className={`w-8 h-8 rounded-full ${SHEET_INSET} ${SHEET_TEXT_MUTED} flex items-center justify-center text-lg`}
                  aria-label="Tutup"
                >
                  ✕
                </button>
              </div>
            </div>

            {/* Scrollable content area — flex-1 + overflow-y-auto */}
            <div className="flex-1 overflow-y-auto px-5 pb-10 space-y-5">
              {/* Order header */}
              <div className={`rounded-2xl p-4 ${SHEET_INSET}`}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className={`text-2xs font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED}`}>No. Order</p>
                    <p className={`text-sm font-mono font-bold ${SHEET_TEXT} mt-0.5`}>{selectedOrder.order_number ?? selectedOrder.id.slice(0, 8)}</p>
                  </div>
                  {(() => {
                    const meta = getStatusMeta(selectedOrder.status);
                    return (
                      <span className={`text-2xs font-black uppercase tracking-wider px-2.5 py-1 rounded-full border ${isResubmitted(selectedOrder) ? PENDING_BADGE : meta.badgeClass}`}>
                        {isResubmitted(selectedOrder) ? 'Pending' : meta.label}
                      </span>
                    );
                  })()}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <p className={`text-2xs font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED}`}>Dibuat</p>
                    <p className={`font-medium ${SHEET_TEXT}`}>{new Date(selectedOrder.created_at).toLocaleString('id-ID')}</p>
                  </div>
                  <div>
                    <p className={`text-2xs font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED}`}>Produk</p>
                    <p className={`font-medium ${SHEET_TEXT}`}>{selectedOrder.product_name}</p>
                  </div>
                </div>
              </div>

              <OrderRevisionPanel order={selectedOrder} styles={SHEET_STYLES} />

              {/* Customer info */}
              <Section icon={<ModuleIcon id="clients" size={24} />} title="Data Nasabah" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                <DetailRow label="Nama" value={selectedOrder.client_name} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="Telepon" value={selectedOrder.client_phone ?? '-'} icon={<Phone size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="No. KTP" value={selectedOrder.client_ktp ?? '-'} icon={<CreditCard size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
              </Section>

              {/* Vehicle info */}
              {selectedOrder.vehicle_details && (
                <Section icon={<ModuleIcon id="car_protection" size={24} />} title="Data Kendaraan" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                  {(() => {
                    const vd = selectedOrder.vehicle_details ?? {};
                    return (
                      <>
                        <DetailRow label="Merk / Model" value={`${vd.make ?? '-'} ${vd.model ?? ''}`.trim()} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="Tahun" value={vd.year ? String(vd.year) : '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="Warna" value={vd.color ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="No. Plat" value={(vd.plate ?? `${vd.plateCode ?? ''} ${vd.plateNum ?? ''} ${vd.plateSuffix ?? ''}`.trim()) || '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="No. Rangka" value={vd.chassis ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="No. Mesin" value={vd.engine ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                        <DetailRow label="Penggunaan" value={vd.usage ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                      </>
                    );
                  })()}
                </Section>
              )}

              {/* Document viewer — vehicle photo + policy doc */}
              <Section icon={<ModuleIcon id="documents" size={24} />} title="Dokumen Upload" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                {safeVehicleUrl ? (
                  <button
                    type="button"
                    onClick={() => setLightboxUrl(safeVehicleUrl)}
                    className={`adm-press w-full rounded-xl overflow-hidden border ${SHEET_BORDER}`}
                  >
                    <img
                      src={safeVehicleUrl}
                      alt="Foto kendaraan"
                      className="w-full h-44 object-cover"
                    />
                    <div className={`px-3 py-2 flex items-center gap-2 ${SHEET_INSET}`}>
                      <ImageIcon size={12} className={SHEET_TEXT_MUTED} />
                      <span className={`text-xs font-bold ${SHEET_TEXT}`}>Foto Kendaraan</span>
                      <ExternalLink size={12} className={`ml-auto ${SHEET_TEXT_MUTED}`} />
                    </div>
                  </button>
                ) : (
                  <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED}`}>
                    <ImageIcon size={24} className="mx-auto mb-2 opacity-40" />
                    Tidak ada foto kendaraan diupload
                  </div>
                )}

                {safePolicyUrl && (
                  <a
                    href={safePolicyUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`adm-press mt-2 flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET}`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-rose-100 dark:bg-rose-950/40 flex items-center justify-center">
                      <FileText size={16} className="text-rose-600 dark:text-rose-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className={`text-sm font-bold ${SHEET_TEXT}`}>Polis PDF</p>
                      <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Buka di tab baru</p>
                    </div>
                    <ExternalLink size={14} className={SHEET_TEXT_MUTED} />
                  </a>
                )}
              </Section>

              {/* Coverage & premium */}
              <Section icon={<ModuleIcon id="security" size={24} />} title="Coverage & Premi" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                <DetailRow label="Coverage Type" value={selectedOrder.coverage_type} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="Sum Insured" value={fmtIdr(selectedOrder.sum_insured)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="Base Premi" value={fmtIdr(selectedOrder.base_premium)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                {selectedOrder.addon_premium ? <DetailRow label="Addon Premi" value={fmtIdr(selectedOrder.addon_premium)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} /> : null}
                {selectedOrder.admin_fee ? <DetailRow label="Biaya Admin" value={fmtIdr(selectedOrder.admin_fee)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} /> : null}
                {selectedOrder.stamp_duty ? <DetailRow label="Biaya Meterai" value={fmtIdr(selectedOrder.stamp_duty)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} /> : null}
                {selectedOrder.application_fee ? <DetailRow label="Biaya Layanan" value={fmtIdr(selectedOrder.application_fee)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} /> : null}
                {selectedOrder.discount_amount ? <DetailRow label="Diskon" value={`- ${fmtIdr(selectedOrder.discount_amount)}`} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} /> : null}
                <div className={`flex justify-between gap-3 py-2 mt-1 pt-3 border-t-2 ${SHEET_BORDER}`}>
                  <span className={`text-xs font-black uppercase tracking-widest ${SHEET_TEXT}`}>Total Premi</span>
                  <span className="text-sm font-black text-ds-green dark:text-emerald-400">{fmtIdr(selectedOrder.total_premium)}</span>
                </div>
                {selectedOrder.promo_code && <DetailRow label="Promo Code" value={selectedOrder.promo_code} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />}
              </Section>

              {/* Insurer & policy */}
              <Section icon={<ModuleIcon id="policy" size={24} />} title="Insurer & Polis" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                <DetailRow label="Insurer" value={selectedOrder.insurer_name ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="No. Polis" value={selectedOrder.policy_number ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="Start Date" value={selectedOrder.start_date ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                <DetailRow label="End Date" value={selectedOrder.end_date ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />
                {selectedOrder.issued_at && <DetailRow label="Issued At" value={new Date(selectedOrder.issued_at).toLocaleString('id-ID')} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />}
                {selectedOrder.reviewed_at && <DetailRow label="Reviewed At" value={new Date(selectedOrder.reviewed_at).toLocaleString('id-ID')} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />}
                {selectedOrder.reviewer_notes && !perluPerbaikan(selectedOrder) && <DetailRow label="Reviewer Notes" value={selectedOrder.reviewer_notes} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER} />}
              </Section>

              {/* AI review (if present) */}
              {(selectedOrder.ai_admin_recommendation || selectedOrder.ai_admin_risk_level) && (
                <Section icon={<ModuleIcon id="ai_admin" size={24} />} title="AI Review" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                  {selectedOrder.ai_admin_risk_level && (
                    <div className={`flex items-center gap-2 p-3 rounded-xl mb-2 ${
                      selectedOrder.ai_admin_risk_level === 'HIGH' ? 'bg-rose-50 dark:bg-rose-950/30' :
                      selectedOrder.ai_admin_risk_level === 'MEDIUM' ? 'bg-amber-50 dark:bg-amber-950/30' :
                      'bg-emerald-50 dark:bg-emerald-950/30'
                    }`}>
                      <AlertTriangle size={14} className={
                        selectedOrder.ai_admin_risk_level === 'HIGH' ? 'text-rose-600 dark:text-rose-400' :
                        selectedOrder.ai_admin_risk_level === 'MEDIUM' ? 'text-ds-amber dark:text-amber-400' :
                        'text-ds-green dark:text-emerald-400'
                      } />
                      <span className={`text-xs font-bold ${SHEET_TEXT}`}>
                        Risk Level: {selectedOrder.ai_admin_risk_level}
                        {selectedOrder.ai_admin_confidence ? ` (${selectedOrder.ai_admin_confidence}% confidence)` : ''}
                      </span>
                    </div>
                  )}
                  {selectedOrder.ai_admin_recommendation && (
                    <div className={`p-3 rounded-xl ${SHEET_INSET} text-xs ${SHEET_TEXT} leading-relaxed`}>
                      <p className={`text-[10px] font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED} mb-1`}>Recommendation</p>
                      {selectedOrder.ai_admin_recommendation}
                    </div>
                  )}
                  {selectedOrder.ai_admin_reasoning && (
                    <div className={`p-3 rounded-xl mt-2 ${SHEET_INSET} text-xs ${SHEET_TEXT} leading-relaxed`}>
                      <p className={`text-[10px] font-bold uppercase tracking-widest ${SHEET_TEXT_MUTED} mb-1`}>Reasoning</p>
                      {selectedOrder.ai_admin_reasoning}
                    </div>
                  )}
                </Section>
              )}

              {/* Action buttons — moved to sticky footer below scroll area */}
            </div>

            {/* Sticky footer with action buttons */}
            <div className={`shrink-0 border-t ${SHEET_BORDER} ${SHEET_BG} px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`}>
              {/* Generate Quotation button — always visible */}
              <button
                onClick={() => handleGenerateQuotation(selectedOrder)}
                className="adm-ripple adm-press w-full mb-2 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-700 to-emerald-600 text-white shadow-lg shadow-emerald-700/25 active:scale-95 transition-transform flex items-center justify-center gap-1.5"
              >
                <Download size={13} /> Generate Slip Penawaran (4 halaman)
              </button>
              <div className="flex items-center gap-2">
                {(selectedOrder.status === 'SUBMITTED' || selectedOrder.status === 'UNDER_REVIEW') && !perluPerbaikan(selectedOrder) && (
                  <>
                    <button
                      onClick={() => handleApprove(selectedOrder)}
                      className="adm-ripple adm-press flex-1 py-3 rounded-xl text-sm font-bold bg-emerald-700 hover:bg-emerald-800 text-white active:scale-95 transition-transform flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-700/25"
                    >
                      <CheckCircle2 size={14} /> Setujui
                    </button>
                    <button
                      onClick={() => setRejectOrder(selectedOrder)}
                      className="adm-ripple adm-press flex-1 py-3 rounded-xl text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white active:scale-95 transition-transform flex items-center justify-center gap-1.5 shadow-lg shadow-rose-600/25"
                    >
                      <XCircle size={14} /> Tolak
                    </button>
                  </>
                )}
                {selectedOrder.status === 'APPROVED' && (
                  <div className="flex-1 space-y-2">
                    <div className="py-2.5 rounded-xl text-sm font-bold bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-1.5">
                      <CheckCircle2 size={14} /> Disetujui — Link review terkirim ke insurer
                    </div>
                    <button
                      onClick={() => handleIssue(selectedOrder)}
                      className="adm-ripple adm-press w-full py-3 rounded-xl text-sm font-bold bg-emerald-700 hover:bg-emerald-800 text-white active:scale-95 transition-transform flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-700/25"
                    >
                      <Clock size={14} /> Terbitkan Polis (manual)
                    </button>
                  </div>
                )}
                {selectedOrder.status === 'ISSUED' && (
                  <div className="flex-1 py-3 rounded-xl text-sm font-bold bg-emerald-50 dark:bg-emerald-950/30 text-ds-green dark:text-emerald-400 flex items-center justify-center gap-1.5">
                    <CheckCircle2 size={14} /> Polis Diterbitkan
                  </div>
                )}
                {selectedOrder.status === 'REJECTED' && (
                  <div className="flex-1 py-3 rounded-xl text-sm font-bold bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 flex items-center justify-center gap-1.5">
                    <XCircle size={14} /> Pengajuan Ditolak
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Lightbox for vehicle photo */}
      {lightboxUrl && (
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4" onClick={() => setLightboxUrl(null)}>
          <button className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/10 text-white text-xl flex items-center justify-center" aria-label="Tutup">✕</button>
          <img loading="lazy" src={lightboxUrl} alt="Foto kendaraan" className="max-w-full max-h-full object-contain rounded-xl" />
        </div>
      )}

      {rejectOrder && (
        <RejectOrderModal
          key={rejectOrder.id} order={rejectOrder} busy={rejecting} styles={SHEET_STYLES}
          onClose={() => setRejectOrder(null)} onReject={(reason) => void handleReject(rejectOrder, reason)}
        />
      )}

      {/* FIX v1.42.0: in-app modal for policy number input (replaces native prompt) */}
      {issueModal && (
        <div className="fixed inset-0 z-[70] bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-4">
          <div className={`w-full sm:max-w-md ${SHEET_BG} ${SHEET_TEXT} rounded-2xl border ${SHEET_BORDER} shadow-2xl`}>
            <div className="p-5">
              <h3 className="text-base font-bold mb-1">Terbitkan Polis</h3>
              <p className={`text-xs ${SHEET_TEXT_MUTED} mb-4`}>
                Masukkan nomor polis dari insurer untuk order{' '}
                <span className="font-mono font-bold">{issueModal.order.order_number ?? issueModal.order.id.slice(0, 8)}</span>
              </p>
              <input
                type="text"
                autoFocus
                value={issueModal.value}
                onChange={(e) => setIssueModal(prev => prev ? { ...prev, value: e.target.value } : null)}
                onKeyDown={(e) => { if (e.key === 'Enter') confirmIssue(); if (e.key === 'Escape') setIssueModal(null); }}
                placeholder="cth: POL-2026-001234"
                className={`w-full px-4 py-3 rounded-xl border ${SHEET_BORDER} ${SHEET_BG} ${SHEET_TEXT} text-sm font-mono focus:outline-none focus:ring-2 focus:ring-emerald-500`}
              />
              <div className="flex gap-2 mt-4">
                <button
                  onClick={() => setIssueModal(null)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-bold border ${SHEET_BORDER} ${SHEET_TEXT_MUTED} active:scale-95 transition-transform`}
                >
                  Batal
                </button>
                <button
                  onClick={confirmIssue}
                  disabled={!issueModal.value.trim()}
                  className="flex-1 py-2.5 rounded-xl text-sm font-bold bg-emerald-500 text-white active:scale-95 transition-transform disabled:opacity-50"
                >
                  Terbitkan
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ── Sub-components for the detail sheet ──────────────────────────────────────

const Section: React.FC<{
  icon: React.ReactNode;
  title: string;
  sheetText: string;
  sheetMuted: string;
  sheetBorder: string;
  children: React.ReactNode;
}> = ({ icon, title, sheetText, sheetMuted, sheetBorder, children }) => {
  void sheetMuted; // accepted for API symmetry with DetailRow
  return (
  <div>
    <div className="flex items-center gap-2 mb-2">
      <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center text-ds-green dark:text-emerald-400">
        {icon}
      </div>
      <h4 className={`text-xs font-black uppercase tracking-widest ${sheetText}`}>{title}</h4>
    </div>
    <div className={`rounded-xl border ${sheetBorder} overflow-hidden divide-y ${sheetBorder}`}>
      {children}
    </div>
  </div>
  );
};

const DetailRow: React.FC<{
  label: string;
  value: string;
  icon?: React.ReactNode;
  sheetText: string;
  sheetMuted: string;
  sheetBorder: string;
}> = ({ label, value, icon, sheetText, sheetMuted, sheetBorder }) => {
  void sheetBorder;
  return (
  <div className="flex justify-between items-center gap-3 px-3 py-2.5 bg-white dark:bg-[#0F1829]">
    <span className={`text-[10px] font-bold uppercase tracking-widest ${sheetMuted} flex items-center gap-1.5`}>
      {icon}{label}
    </span>
    <span className={`text-xs font-medium text-right break-all ${sheetText} max-w-[60%]`}>{value}</span>
  </div>
  );
};

export default OperatorOrders;
