// InsurerOrders.tsx — Polis tab. List + filter + detail sheet with
// 3 decision buttons (Setujui/Minta Info/Tolak) + policy PDF upload.

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { FileText, Search, X, CheckCircle2, XCircle, Eye, AlertTriangle, ImageIcon, ExternalLink, Phone, Upload, CheckCircle, Download, ArrowLeft, Bell, Printer, Clock } from 'lucide-react';
import { Language } from '../../types';
import { AgentEmpty } from '../agent/AgentArt';
import { Button, useToast, useConfirmDialog, SlideToConfirm, HoldToFill, Spinner, useShake, OverlayPortal } from '../ui';
import { useMediaQuery } from '../shared/nav/hooks';
import { GlassSkeletonList, GlassStepper } from '../shared/glass';
import { insurerStage } from '../../services/insurerWorkflow';
import { useT } from '../../src/i18n';
import { getInsurerDashboard, submitInsurerDecisionAuthed, uploadInsurerPolicy, listInsurerOrderDocuments, type InsurerOrder, type InsurerOrderDocument } from '../../services/insurerService';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromCustomerOrder } from '../../services/quotationSlipAdapter';
import { getStatusMeta } from '../../lib/statusMeta';
import { safeExternalUrl, validatePolicyPdfFile } from '../../services/opsInsurerSecurity';
import { AdminSegmentedTabs, triggerAdminRipple } from '../admin/dashboard/ui';
import InsurerHero from './InsurerHero';
import AgentCodeChip from './AgentCodeChip';
import {
  ORDER_DECISION_TEMPLATES, appendTemplate, filterInsurerOrders, pageOf, waitingLabel,
  type OrderSort, type OrderSourceFilter,
} from '../../services/insurerOrderQueue';
import InsurerAIPanel from '../shared/InsurerAIPanel';
import InsurerBulkBatches from './InsurerBulkBatches';
import InsurerB2BRequests from './InsurerB2BRequests';
import ModuleIcon from '../shared/ModuleIcon';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import SurveyPhotoFindings from '../shared/SurveyPhotoFindings';
import SurveyReportPdfButton from '../shared/SurveyReportPdfButton';
import { readSurveyPhotoVerification, type SurveyScore } from '../../services/surveyPhotoVerification';
import { normalizeSlot } from '../../supabase/functions/verify-survey-photos/logic';
import PolicyPeriodSummary from '../shared/PolicyPeriodSummary';
import { downloadSppaPdf, readInsured, readVehicle, readDeclarations, coverageLabel, formatIdDate } from '../../services/sppaPdf';
import { buildFullOrderReportSpec, type ExportableOrder } from '../../services/orderExport';
import LoadFailed, { ListOutdated } from '../shared/LoadFailed';

interface Props {
  authToken: string;
  lang: Language;
  refreshTick: number;
  initialFilter?: string;
}


/** Tahap order di mata penanggung: Diajukan → Keputusan → Unggah e-polis → Terbit. */
const OrderStageStepper: React.FC<{ order: InsurerOrder }> = ({ order }) => {
  const stage = insurerStage(order);
  const steps = [
    { label: 'Diajukan' },
    { label: 'Keputusan', hint: stage === 'INFO' ? 'Menunggu info nasabah' : undefined },
    { label: 'Unggah e-polis' },
    { label: 'Terbit' },
  ];
  const current = stage === 'DECISION' || stage === 'INFO' ? 1 : stage === 'EPOLICY' ? 2 : stage === 'ISSUED' ? steps.length : 1;
  return (
    <div className="py-1">
      <GlassStepper
        steps={steps}
        current={current}
        blockedIndex={stage === 'CLOSED' ? 1 : undefined}
        labelsAlways
        ariaLabel="Tahap order"
      />
      {stage === 'CLOSED' && (
        <p className="mt-2 text-center text-xs font-semibold text-rose-700 dark:text-rose-300">
          {order.status === 'CANCELLED' ? 'Order dibatalkan.' : 'Order ditolak.'}
        </p>
      )}
    </div>
  );
};

const STATUS_TABS = [
  { id: 'SUBMITTED',     label: 'Baru' },
  { id: 'UNDER_REVIEW',  label: 'Ditinjau' },
  { id: 'APPROVED',      label: 'Disetujui' },
  { id: 'ISSUED',        label: 'Terbit' },
  { id: 'REJECTED',      label: 'Ditolak' },
  { id: 'ALL',           label: 'Semua' },
] as const;

const VIEW_MODES = [
  { id: 'individual', label: 'Polis Individual' },
  { id: 'bulk',       label: 'Batch B2B' },
  { id: 'corporate',  label: 'Corporate B2B' },
] as const;

const fmtIdr = (n: number | null) => n != null ? 'Rp ' + n.toLocaleString('id-ID') : '-';

/**
 * Whether this order can still be accepted / declined / queried.
 *
 * A paid order moves SUBMITTED -> UNDER_REVIEW in the payment webhook, so
 * UNDER_REVIEW must be decidable too — otherwise every paid order silently
 * loses its action buttons. REQUEST_INFO is deliberately treated as "still
 * decidable": the insurer asked a question, and once the customer/agent has
 * answered, the same insurer must be able to approve. Previously the stored
 * insurer_decision was never cleared, which left those orders permanently
 * stuck on "waiting for customer info".
 */
const canDecideOrder = (o: { status: string; insurer_decision?: string | null }) =>
  (o.status === 'SUBMITTED' || o.status === 'UNDER_REVIEW') &&
  (!o.insurer_decision || o.insurer_decision === 'REQUEST_INFO');



// Explicit dark mode (matches operator app pattern)
const SHEET_BG = 'bg-white dark:bg-ds-card';
const SHEET_TEXT = 'text-neutral-900 dark:text-white';
const SHEET_TEXT_MUTED = 'text-neutral-500 dark:text-neutral-400';
const SHEET_BORDER = 'border-neutral-200 dark:border-neutral-800';
const SHEET_INSET = 'bg-neutral-50 dark:bg-ds-card2';

const InsurerOrders: React.FC<Props> = ({ authToken, lang, refreshTick, initialFilter }) => {
  const t = useT(lang);
  void t; // i18n helper — strings will be translated incrementally
  const toast = useToast();
  const confirm = useConfirmDialog();
  // Geser adalah pola jempol. Di layar lebar (mouse) keputusan memakai tombol
  // biasa ditambah dialog konfirmasi.
  const wideScreen = useMediaQuery('(min-width: 1024px)');
  const [allOrders, setAllOrders] = useState<InsurerOrder[]>([]);
  const [activeStatus, setActiveStatus] = useState<string>(() => {
    if (initialFilter && STATUS_TABS.some(s => s.id === initialFilter)) return initialFilter;
    return 'SUBMITTED';
  });
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [query, setQuery] = useState('');
  // v2.43.0: saringan sumber, urutan dan halaman antrean.
  const [source, setSource] = useState<OrderSourceFilter>('ALL');
  const [sort, setSort] = useState<OrderSort>('newest');
  const [pages, setPages] = useState(1);
  // Batch B2B lives inside this tab rather than a 6th bottom-nav entry —
  // PortalTabBar is already full at 5 (same reasoning as B2BPortal.tsx's
  // bulkMode toggle this session).
  const [viewMode, setViewMode] = useState<'individual' | 'bulk' | 'corporate'>(() => {
    if (initialFilter === 'bulk' || initialFilter === 'corporate') return initialFilter;
    return 'individual';
  });
  const [selectedOrder, setSelectedOrder] = useState<InsurerOrder | null>(null);
  const [decisionMode, setDecisionMode] = useState<'APPROVED' | 'REQUEST_INFO' | 'DECLINED' | null>(null);
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [confirmKey, setConfirmKey] = useState(0);
  const notesShake = useShake<HTMLTextAreaElement>();
  const [uploadMode, setUploadMode] = useState(false);
  const [policyNumber, setPolicyNumber] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [insurerName, setInsurerName] = useState('');
  const [downloadingSlip, setDownloadingSlip] = useState(false);
  const [printingSppa, setPrintingSppa] = useState(false);
  // Dokumen pelengkap pengajuan (audit 28 Okt 2026): STNK, foto survey,
  // laporan audit foto — signed URL server-side, TTL 5 menit.
  const [orderDocs, setOrderDocs] = useState<InsurerOrderDocument[]>([]);
  const [orderDocsLoading, setOrderDocsLoading] = useState(false);
  const [orderDocsError, setOrderDocsError] = useState(false);
  const [policySignedUrl, setPolicySignedUrl] = useState<string | null>(null);
  const [docsReloadTick, setDocsReloadTick] = useState(0);

  useEffect(() => {
    if (!initialFilter) return;
    if (initialFilter === 'bulk' || initialFilter === 'corporate') {
      setViewMode(initialFilter);
    } else if (STATUS_TABS.some(s => s.id === initialFilter)) {
      setViewMode('individual');
      setActiveStatus(initialFilter);
    }
  }, [initialFilter]);

  useEffect(() => {
    if (!selectedOrder && !lightboxUrl) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxUrl) setLightboxUrl(null);
      else if (selectedOrder) {
        setSelectedOrder(null);
        setDecisionMode(null);
        setUploadMode(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedOrder, lightboxUrl]);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const d = await getInsurerDashboard(authToken);
      setAllOrders(d.orders);
      setInsurerName(d.insurer?.name ?? '');
    } catch (e: any) {
      console.error('InsurerOrders load:', e);
      setLoadFailed(true);
      toast.error(`Gagal memuat order: ${e.message}`);
    } finally {
      setLoading(false);
    }
  }, [authToken, toast]);

  const listOutdated = loadFailed && allOrders.length > 0;

  useEffect(() => { load(); }, [load, refreshTick]);

  // Ambil dokumen pelengkap saat detail order dibuka
  useEffect(() => {
    setPolicySignedUrl(null);
    setOrderDocsError(false);
    if (!selectedOrder?.order_number) { setOrderDocs([]); return; }
    let cancelled = false;
    setOrderDocsLoading(true);
    listInsurerOrderDocuments(authToken, selectedOrder.order_number)
      .then(res => { if (!cancelled) { setOrderDocs(res.documents); setPolicySignedUrl(res.policySignedUrl); } })
      // Gagal memuat ≠ tidak ada dokumen: tampilkan pesan + tombol coba lagi.
      .catch(() => { if (!cancelled) { setOrderDocs([]); setOrderDocsError(true); } })
      .finally(() => { if (!cancelled) setOrderDocsLoading(false); });
    return () => { cancelled = true; };
  }, [authToken, selectedOrder?.order_number, selectedOrder?.policy_document_url, docsReloadTick]);

  const filtered: InsurerOrder[] = useMemo(
    () => filterInsurerOrders(allOrders, { status: activeStatus, query, source, sort }),
    [allOrders, activeStatus, query, source, sort],
  );
  useEffect(() => { setPages(1); }, [activeStatus, query, source, sort, viewMode]);
  const paged = pageOf(filtered, pages);

  const handleDownloadHighRes = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(objUrl), 4000);
    } catch {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  };

  const handleDecisionSubmit = async () => {
    if (!selectedOrder || !decisionMode) return;
    if ((decisionMode === 'REQUEST_INFO' || decisionMode === 'DECLINED') && notes.trim().length < 5) {
      toast.error('Catatan wajib diisi (min 5 karakter) untuk Minta Info dan Tolak');
      notesShake.shake();
      setConfirmKey(k => k + 1);
      return;
    }
    setSubmitting(true);
    try {
      await submitInsurerDecisionAuthed(authToken, selectedOrder.id, decisionMode, notes);
      if (decisionMode === 'APPROVED') {
        toast.success('Pengajuan disetujui! Pengingat: silakan unggah e-Polis PDF agar segera diterima agen & admin polis.', { duration: 6500 });
        setDecisionMode(null);
        setNotes('');
        setSelectedOrder(prev => (prev ? { ...prev, status: 'APPROVED', insurer_decision: 'APPROVED' } : null));
        setUploadMode(true);
        load();
      } else {
        const label = decisionMode === 'REQUEST_INFO' ? 'permintaan info dikirim' : 'ditolak';
        toast.success(`Pengajuan ${label}. Notifikasi terkirim ke nasabah & tim SurePath.`);
        setDecisionMode(null);
        setNotes('');
        setSelectedOrder(null);
        load();
      }
    } catch (e: any) {
      toast.error(`Gagal: ${e.message}`);
      notesShake.shake();
      setConfirmKey(k => k + 1);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveWithButton = async () => {
    if (!selectedOrder) return;
    const ok = await confirm({
      title: 'Setujui pengajuan ini?',
      description: `${selectedOrder.order_number ?? 'Pengajuan'} atas nama ${selectedOrder.client_name ?? 'nasabah'}. Setelah disetujui, lanjutkan dengan mengunggah e-Polis.`,
      confirmLabel: 'Ya, setujui',
      cancelLabel: 'Periksa lagi',
      variant: 'primary',
    });
    if (ok) await handleDecisionSubmit();
  };

  const handleDownloadSlip = async (o: InsurerOrder) => {
    if (downloadingSlip) return;
    setDownloadingSlip(true);
    try {
      await publishAndDownloadQuotation(fromCustomerOrder({ ...o, insurer_name: insurerName || undefined } as any), { sourceApp: 'INSURER', orderId: o.id, totalPremiumNumeric: o.total_premium ?? undefined });
    } catch (e: any) {
      console.error('Quotation slip download failed:', e);
      toast.error('Gagal membuat quotation slip. Coba lagi.');
    } finally {
      setDownloadingSlip(false);
    }
  };

  // v2.35.0 — SPPA lengkap (KYC, kendaraan, pertanggungan, premi, pernyataan).
  const handlePrintSppa = async (o: InsurerOrder) => {
    if (printingSppa) return;
    setPrintingSppa(true);
    try {
      await downloadSppaPdf({ ...o, insurer_name: insurerName || undefined } as unknown as ExportableOrder);
    } catch (e) {
      console.error('SPPA download failed:', e);
      toast.error('Gagal menyiapkan SPPA. Coba lagi.');
    } finally {
      setPrintingSppa(false);
    }
  };

  const handlePolicyUpload = async () => {
    if (!selectedOrder || !file) {
      toast.error('Pilih file PDF terlebih dahulu');
      return;
    }
    const check = validatePolicyPdfFile(file);
    if ('error' in check) {
      toast.error(check.error);
      return;
    }
    if (!policyNumber.trim()) {
      toast.error('Nomor polis wajib diisi');
      return;
    }
    setSubmitting(true);
    try {
      await uploadInsurerPolicy(authToken, selectedOrder.id, file, policyNumber.trim());
      toast.success('Polis berhasil diupload. Status → ISSUED. Notifikasi terkirim ke nasabah.');
      setUploadMode(false);
      setFile(null);
      setPolicyNumber('');
      setSelectedOrder(null);
      load();
    } catch (e: any) {
      toast.error(`Gagal upload: ${e.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const safeVehicleUrl = selectedOrder ? safeExternalUrl(selectedOrder.vehicle_image_url) : null;
  // Bucket polis privat: hanya signed URL dari gateway yang bisa dibuka insurer.
  const safePolicyUrl = selectedOrder?.policy_document_url ? safeExternalUrl(policySignedUrl) : null;

  if (loading) {
    return (
      <div className="px-5 pt-5">
        <GlassSkeletonList rows={5} label="Memuat daftar polis…" />
      </div>
    );
  }

  return (
    <div className="px-5 pt-5 space-y-4 pb-4">
      <InsurerHero
        eyebrow="Underwriting & Penerbitan"
        title="Pengajuan Polis"
        description="Review, putuskan, dan terbitkan polis dari penempatan SurePath."
        actions={
          viewMode === 'individual' ? (
            <PolicyReportExportMenu<any>
              // v2.35.0 — Excel/CSV memuat data SPPA lengkap per order; PDF tetap ringkas.
              getSpec={() => buildFullOrderReportSpec(
                filtered.map(o => ({ ...o, insurer_name: insurerName || undefined })) as unknown as ExportableOrder[],
                {
                  audience: 'insurer',
                  filenameBase: 'SurePath-Data-SPPA-Insurer',
                  title: `Data SPPA — ${insurerName || 'Insurer'}`,
                  subtitle: `Filter: ${activeStatus} · ${filtered.length} data`,
                  summary: [
                    { label: 'Filter Aktif', value: activeStatus },
                    { label: 'Jumlah Polis', value: String(filtered.length) },
                    { label: 'Total Premi', value: fmtIdr(filtered.reduce((s, o) => s + (o.total_premium ?? 0), 0)) },
                  ],
                },
              )}
              getPdfSpec={() => ({
                filenameBase: 'SurePath-Daftar-Polis-Insurer',
                title: `Daftar Polis — ${insurerName || 'Insurer'}`,
                subtitle: `Filter: ${activeStatus} · ${filtered.length} data`,
                sheetName: 'Daftar Polis',
                summary: [
                  { label: 'Filter Aktif', value: activeStatus },
                  { label: 'Jumlah Polis', value: String(filtered.length) },
                  {
                    label: 'Total Premi',
                    value: fmtIdr(filtered.reduce((s, o) => s + (o.total_premium ?? 0), 0)),
                  },
                ],
                columns: [
                  { header: 'No. Order', width: 18, value: (o: InsurerOrder) => o.order_number ?? o.id.slice(0, 8) },
                  { header: 'No. Polis', width: 18, value: (o: InsurerOrder) => o.policy_number ?? '-' },
                  { header: 'Kode Agen', width: 14, value: (o: InsurerOrder) => o.agent_code ?? '-' },
                  { header: 'Nasabah', width: 22, value: (o: InsurerOrder) => o.client_name ?? '-' },
                  { header: 'Produk', width: 22, value: (o: InsurerOrder) => o.product_name ?? '-' },
                  { header: 'Jaminan', width: 14, value: (o: InsurerOrder) => o.coverage_type ?? '-' },
                  { header: 'Premi (IDR)', width: 18, align: 'right', value: (o: InsurerOrder) => o.total_premium ?? 0 },
                  { header: 'Status', width: 14, value: (o: InsurerOrder) => o.status },
                  { header: 'Keputusan', width: 14, value: (o: InsurerOrder) => o.insurer_decision ?? '-' },
                  { header: 'Tanggal', width: 14, value: (o: InsurerOrder) => new Date(o.created_at).toLocaleDateString('id-ID') },
                ],
                rows: filtered,
              })}
              label="Laporan"
              variant="compact"
              disabled={filtered.length === 0}
              onExported={(fmt) => toast.success(`Laporan polis ${fmt.toUpperCase()} berhasil diunduh`)}
              onError={() => toast.error('Gagal mengekspor laporan polis')}
            />
          ) : undefined
        }
      />

      {/* Individual / Batch B2B / Corporate B2B toggle */}
      <AdminSegmentedTabs
        options={VIEW_MODES}
        value={viewMode}
        onChange={setViewMode}
        layoutId="ins-orders-mode"
        ariaLabel="Mode pengajuan polis"
        className="w-full"
      />

      {viewMode === 'bulk' ? (
        <InsurerBulkBatches authToken={authToken} refreshTick={refreshTick} />
      ) : viewMode === 'corporate' ? (
        <InsurerB2BRequests authToken={authToken} refreshTick={refreshTick} />
      ) : (
      <>
      {/* Search */}
      <div className="relative">
        <Search size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ds-ink3 pointer-events-none" />
        <input
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Cari order, polis, nasabah, produk, kode agen…"
          aria-label="Cari pengajuan polis"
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
        options={STATUS_TABS.map(s => ({
          id: s.id,
          label: s.label,
          count: s.id === 'ALL' ? allOrders.length : allOrders.filter(o => o.status === s.id).length,
        }))}
        value={activeStatus}
        onChange={setActiveStatus}
        layoutId="ins-orders-status"
        ariaLabel="Filter status polis"
        className="w-full"
      />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Saring sumber pengajuan" className="flex gap-1 rounded-xl bg-ds-card2 p-1">
          {([['ALL', 'Semua'], ['MITRA', 'Mitra'], ['LANGSUNG', 'Langsung']] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={source === id}
              onClick={() => setSource(id)}
              className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-2xs font-bold transition-colors ${source === id ? 'bg-ds-card text-ds-ink shadow-ds-sm' : 'text-ds-ink3 hover:text-ds-ink2'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 whitespace-nowrap text-2xs font-bold text-ds-ink3">
          Urutkan
          <select
            value={sort}
            onChange={e => setSort(e.target.value as OrderSort)}
            aria-label="Urutkan pengajuan"
            className="rounded-lg border border-ds-border bg-ds-card px-2 py-1 text-2xs font-bold text-ds-ink outline-none focus:border-ds-admin-forest"
          >
            <option value="newest">Terbaru</option>
            <option value="oldest">Terlama dulu</option>
            <option value="premium">Premi terbesar</option>
          </select>
        </label>
      </div>

      {listOutdated && <ListOutdated what="Order" onRetry={() => void load()} />}
      {loadFailed && !listOutdated ? (
        <LoadFailed what="Order" onRetry={() => void load()} />
      ) : filtered.length === 0 ? (
        <AgentEmpty
          title="Tidak ada order"
          desc={query || source !== 'ALL' ? 'Tidak ada pengajuan yang cocok dengan saringan ini.' : 'Tidak ada pengajuan untuk status ini.'}
        />
      ) : (
        <div className="space-y-3">
          {paged.items.map(o => {
            const meta = getStatusMeta(o.status);
            const waiting = waitingLabel(o);
            return (
              <div key={o.id} className="p-4 rounded-[1.5rem] border border-ds-border bg-ds-card shadow-ds-sm hover:border-ds-green/40 hover:shadow-ds-md transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-ds-ink3">{o.order_number ?? o.id.slice(0, 8)}</p>
                    <p className="text-sm font-bold text-ds-ink mt-0.5 truncate">{o.client_name}</p>
                    <p className="text-xs text-ds-ink2 mt-0.5">{o.product_name}</p>
                    <p className="text-xs text-ds-ink3 mt-1 tabular-nums">{o.coverage_type} · {fmtIdr(o.total_premium)}</p>
                    {o.start_date && o.end_date && (
                      <PolicyPeriodSummary variant="compact" className="mt-2" start={o.start_date} end={o.end_date} />
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <span className={`text-2xs font-black uppercase tracking-wider px-2.5 py-1 rounded-full ${meta.badgeClass}`}>
                      {meta.label}
                    </span>
                    <AgentCodeChip order={o} />
                  </div>
                </div>
                {waiting && (
                  <p className={`mt-2 inline-flex items-center gap-1 text-2xs font-bold ${waiting.late ? 'text-amber-700 dark:text-amber-300' : 'text-ds-ink3'}`}>
                    <Clock size={11} /> {waiting.text}{waiting.late ? ' · lewat 24 jam' : ''}
                  </p>
                )}

                <div className="flex items-center gap-2 mt-3 pt-3 border-t border-ds-border">
                  <button
                    type="button"
                    onClick={(e) => { triggerAdminRipple(e); setSelectedOrder(o); setDecisionMode(null); setUploadMode(false); }}
                    className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-card2 text-ds-ink2 flex items-center justify-center gap-1"
                  >
                    <Eye size={12} /> Detail
                  </button>
                  {canDecideOrder(o) && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); setSelectedOrder(o); setDecisionMode('APPROVED'); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                    >
                      <CheckCircle2 size={12} /> Review
                    </button>
                  )}
                  {o.status === 'APPROVED' && !o.policy_document_url && (
                    <button
                      type="button"
                      onClick={(e) => { triggerAdminRipple(e); setSelectedOrder(o); setUploadMode(true); }}
                      className="adm-ripple adm-press flex-1 py-2 rounded-xl text-xs font-bold bg-ds-admin-forest text-white flex items-center justify-center gap-1"
                    >
                      <Upload size={12} /> Upload Polis
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {paged.hasMore && (
            <button
              type="button"
              onClick={() => setPages(n => n + 1)}
              className="w-full rounded-2xl border border-ds-border bg-ds-card py-2.5 text-xs font-bold text-ds-ink2 hover:border-ds-admin-forest transition-colors"
            >
              Tampilkan {Math.min(paged.remaining, 20)} lagi · sisa {paged.remaining}
            </button>
          )}
        </div>
      )}

      {/* Detail / Decision / Upload sheet */}
      {selectedOrder && (
        <OverlayPortal>
        <div className="fixed inset-0 z-50 flex items-end" onClick={() => { setSelectedOrder(null); setDecisionMode(null); setUploadMode(false); }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Detail pengajuan"
            className={`relative w-full max-w-4xl mx-auto ${SHEET_BG} rounded-t-3xl shadow-2xl max-h-[92dvh] overflow-y-auto`}
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="sticky top-0 z-10 pt-3 pb-2 bg-inherit">
              <div className="w-12 h-1 bg-neutral-300 dark:bg-neutral-600 rounded-full mx-auto mb-3" />
              <div className="flex items-center justify-between gap-2 px-5">
                <div className="flex items-center gap-2 min-w-0">
                  {(uploadMode || decisionMode) && (
                    <button
                      type="button"
                      onClick={() => { setUploadMode(false); setDecisionMode(null); }}
                      aria-label="Kembali ke detail"
                      className={`w-8 h-8 rounded-full ${SHEET_INSET} ${SHEET_TEXT_MUTED} flex items-center justify-center shrink-0 hover:opacity-80`}
                    >
                      <ArrowLeft size={16} />
                    </button>
                  )}
                  <h3 className={`text-lg font-bold truncate ${SHEET_TEXT}`}>
                    {uploadMode ? 'Upload e-Polis PDF' : decisionMode ? `Konfirmasi ${decisionMode === 'APPROVED' ? 'Persetujuan' : decisionMode === 'REQUEST_INFO' ? 'Permintaan Info' : 'Penolakan'}` : 'Detail Pengajuan'}
                  </h3>
                </div>
                <button
                  type="button"
                  aria-label="Tutup"
                  onClick={() => { setSelectedOrder(null); setDecisionMode(null); setUploadMode(false); setNotes(''); setFile(null); setPolicyNumber(''); }}
                  className={`w-8 h-8 rounded-full ${SHEET_INSET} ${SHEET_TEXT_MUTED} flex items-center justify-center shrink-0`}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            <div className="px-5 pb-6 space-y-5">
              {/* Upload mode */}
              {uploadMode ? (
                <div className="space-y-4">
                  {/* Post-approval reminder banner */}
                  <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 p-4 flex items-start gap-3">
                    <Bell size={18} className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        Pengingat Pasca-Persetujuan: Unggah e-Polis Resmi
                      </p>
                      <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1 leading-relaxed">
                        Cocokkan ringkasan SPPA di bawah sebelum mengunggah PDF e-Polis. Setelah terbit, dokumen e-Polis otomatis tersimpan dan terkirim ke Agen, Nasabah, dan Admin Polis SurePath.
                      </p>
                    </div>
                  </div>

                  {/* Full SPPA & Policy Summary Card */}
                  {(() => {
                    const vd = selectedOrder.vehicle_details ?? {};
                    const ins = readInsured(selectedOrder as unknown as ExportableOrder);
                    const veh = readVehicle(selectedOrder as unknown as ExportableOrder);
                    const dec = readDeclarations(selectedOrder as unknown as ExportableOrder);
                    const activeAddons = selectedOrder.addons && typeof selectedOrder.addons === 'object'
                      ? Object.entries(selectedOrder.addons)
                          .filter(([, v]) => Boolean(v) && v !== 0 && v !== 'NONE')
                          .map(([k, v]) => (typeof v === 'boolean' ? k : `${k}: ${v}`))
                      : [];
                    return (
                      <div className={`rounded-2xl border ${SHEET_BORDER} p-4 space-y-3 ${SHEET_INSET}`}>
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-black/5 dark:border-white/10">
                          <div>
                            <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Ringkasan SPPA & Detail Polis</p>
                            <p className={`text-sm font-mono font-bold ${SHEET_TEXT} mt-0.5`}>{selectedOrder.order_number}</p>
                            <p className={`text-2xs ${SHEET_TEXT_MUTED} mt-0.5`}>Kode agen: <span className="font-mono font-semibold">{selectedOrder.agent_code || '-'}</span></p>
                          </div>
                          <span className="rounded-full bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 px-2.5 py-0.5 text-2xs font-bold text-brand-700 dark:text-emerald-300">
                            {selectedOrder.coverage_type}
                          </span>
                        </div>

                        {/* Alur kerja penanggung sebagai stepper kaca (v2.57.0): tahap yang sama dengan papan beranda */}
                        <OrderStageStepper order={selectedOrder} />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                          <div className="space-y-1">
                            <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Data Tertanggung</p>
                            <p className={`font-bold ${SHEET_TEXT}`}>{ins.name}</p>
                            <p className={SHEET_TEXT_MUTED}>NIK: <span className="font-mono font-semibold">{ins.nik}</span></p>
                            {(ins.birthDate !== '-' || ins.occupation !== '-') && (
                              <p className={SHEET_TEXT_MUTED}>Lahir: {ins.birthDate} · Pekerjaan: {ins.occupation}</p>
                            )}
                            {ins.phone !== '-' && <p className={SHEET_TEXT_MUTED}>Telp/WA: {ins.phone}</p>}
                            {ins.email !== '-' && <p className={SHEET_TEXT_MUTED}>Email: {ins.email}</p>}
                            {ins.address !== '-' && (
                              <p className={SHEET_TEXT_MUTED}>
                                Alamat: {ins.address}{ins.city !== '-' ? `, ${ins.city}` : ''}{ins.postalCode !== '-' ? ` ${ins.postalCode}` : ''}
                              </p>
                            )}
                          </div>
                          <div className="space-y-1">
                            <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Data Kendaraan</p>
                            <p className={`font-bold ${SHEET_TEXT}`}>
                              {[vd.make ?? vd.brand, vd.model, vd.year].filter(Boolean).join(' ') || selectedOrder.product_name}
                            </p>
                            <p className={SHEET_TEXT_MUTED}>
                              Plat: <span className="font-mono font-semibold">{vd.plate_number ?? vd.plate ?? '-'}</span> · Warna: {vd.color ?? '-'}
                            </p>
                            <p className={`text-2xs font-mono ${SHEET_TEXT_MUTED}`}>
                              Rangka: {veh.chassis} · Mesin: {veh.engine}
                            </p>
                            <p className={SHEET_TEXT_MUTED}>
                              Penggunaan: {veh.use}{veh.leasing !== '-' ? ` · Leasing: ${veh.leasing}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="pt-2 border-t border-black/5 dark:border-white/10 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                          <div>
                            <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Harga Pertanggungan</p>
                            <p className={`font-bold tabular-nums ${SHEET_TEXT}`}>{fmtIdr(selectedOrder.sum_insured)}</p>
                          </div>
                          <div>
                            <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Total Premi</p>
                            <p className="font-bold tabular-nums text-brand-700 dark:text-emerald-400">{fmtIdr(selectedOrder.total_premium)}</p>
                          </div>
                          <div>
                            <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Periode Polis</p>
                            <PolicyPeriodSummary variant="compact" start={selectedOrder.start_date} end={selectedOrder.end_date} />
                          </div>
                        </div>

                        {activeAddons.length > 0 && (
                          <div className="pt-2 border-t border-black/5 dark:border-white/10">
                            <p className={`text-2xs font-bold ${SHEET_TEXT_MUTED} mb-1`}>Perluasan Jaminan (Details of Cover)</p>
                            <div className="flex flex-wrap gap-1.5">
                              {activeAddons.map((a, idx) => (
                                <span key={idx} className="rounded-lg bg-white dark:bg-white/10 border border-black/5 dark:border-white/10 px-2 py-0.5 text-2xs font-semibold text-neutral-700 dark:text-neutral-200">
                                  {a}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="pt-2 border-t border-black/5 dark:border-white/10">
                          <p className={`text-2xs font-bold ${SHEET_TEXT_MUTED} mb-1`}>Pernyataan Pemohon</p>
                          <ul className="space-y-1">
                            {dec.items.map(d => (
                              <li key={d.key} className="flex items-start gap-1.5 text-2xs">
                                {d.accepted
                                  ? <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-brand-700 dark:text-emerald-400" />
                                  : <XCircle size={12} className={`mt-0.5 shrink-0 ${SHEET_TEXT_MUTED}`} />}
                                <span className={d.accepted ? SHEET_TEXT : SHEET_TEXT_MUTED}>{d.text}</span>
                              </li>
                            ))}
                          </ul>
                          <p className={`text-2xs mt-1 ${SHEET_TEXT_MUTED}`}>
                            {dec.acceptedAt
                              ? `Disetujui pemohon ${formatIdDate(dec.acceptedAt, true)}`
                              : 'Pernyataan belum tercatat (order dibuat sebelum formulir SPPA digital).'}
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  <div>
                    <label className={`text-xs font-bold ${SHEET_TEXT_MUTED} block mb-2`}>Nomor Polis Resmi (dari Insurer)</label>
                    <input
                      type="text"
                      value={policyNumber}
                      onChange={e => setPolicyNumber(e.target.value)}
                      placeholder="cth: POL-2026-001234"
                      className={`w-full px-3.5 py-2.5 min-h-[44px] rounded-xl border ${SHEET_BORDER} ${SHEET_BG} ${SHEET_TEXT} text-sm outline-none focus-visible:ring-2 focus-visible:ring-brand-600/30 focus:border-brand-600`}
                    />
                  </div>
                  <div>
                    <label className={`text-xs font-bold ${SHEET_TEXT_MUTED} block mb-2`}>File PDF e-Polis (maks 15MB)</label>
                    <input
                      type="file"
                      accept="application/pdf"
                      onChange={e => setFile(e.target.files?.[0] ?? null)}
                      className={`w-full px-3.5 py-2.5 rounded-xl border ${SHEET_BORDER} ${SHEET_BG} ${SHEET_TEXT} text-xs outline-none`}
                    />
                    {file && (
                      <p className={`text-xs ${SHEET_TEXT_MUTED} mt-1`}>{file.name} ({(file.size / 1024 / 1024).toFixed(2)} MB)</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handlePolicyUpload}
                    disabled={submitting || !file || !policyNumber.trim()}
                    className="adm-ripple adm-press w-full h-12 rounded-xl text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white disabled:opacity-50 flex items-center justify-center gap-2 active:scale-[0.97] transition-[background-color,transform]"
                  >
                    {submitting ? <><div className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" /> Mengupload…</> : <><Upload size={15} /> Upload & Terbitkan e-Polis</>}
                  </button>
                </div>
              ) : decisionMode ? (
                /* Decision mode */
                <div className="space-y-4">
                  <div className={`rounded-2xl p-4 ${SHEET_INSET}`}>
                    <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Order</p>
                    <p className={`text-sm font-mono font-bold ${SHEET_TEXT} mt-0.5`}>{selectedOrder.order_number}</p>
                    <p className={`text-xs ${SHEET_TEXT_MUTED} mt-0.5`}>{selectedOrder.client_name} · {selectedOrder.product_name}</p>
                  </div>
                  <div>
                    <label className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED} block mb-2`}>
                      Catatan {(decisionMode === 'REQUEST_INFO' || decisionMode === 'DECLINED') ? '(wajib — min 5 karakter)' : '(opsional)'}
                    </label>
                    {(decisionMode === 'REQUEST_INFO' || decisionMode === 'DECLINED') && (
                      <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Templat catatan">
                        {ORDER_DECISION_TEMPLATES[decisionMode].map(t => (
                          <button
                            key={t}
                            type="button"
                            onClick={() => setNotes(n => appendTemplate(n, t))}
                            className={`rounded-full border ${SHEET_BORDER} px-2.5 py-1 text-2xs font-semibold text-left ${SHEET_TEXT_MUTED} hover:border-emerald-500`}
                          >
                            {t}
                          </button>
                        ))}
                      </div>
                    )}
                    <textarea
                      ref={notesShake.ref}
                      value={notes}
                      onChange={e => setNotes(e.target.value)}
                      rows={4}
                      placeholder={
                        decisionMode === 'APPROVED' ? 'Catatan persetujuan (opsional)…'
                        : decisionMode === 'REQUEST_INFO' ? 'Contoh: Foto STNK kurang jelas, mohon kirim ulang dengan resolusi lebih tinggi…'
                        : 'Alasan penolakan (wajib)…'
                      }
                      className={`w-full px-3 py-2.5 rounded-xl border ${SHEET_BORDER} ${SHEET_BG} ${SHEET_TEXT} text-sm outline-none focus:border-emerald-500 resize-none`}
                    />
                  </div>
                  {submitting ? (
                    <div className="flex w-full items-center justify-center gap-2 rounded-2xl bg-neutral-100 dark:bg-neutral-900/60 py-3.5 text-sm font-bold text-neutral-600 dark:text-neutral-300" role="status">
                      <Spinner size={18} label="Mengirim" /> Mengirim…
                    </div>
                  ) : decisionMode === 'APPROVED' && wideScreen ? (
                    <Button variant="primary" size="lg" fullWidth onClick={() => void handleApproveWithButton()}>
                      Setujui pengajuan
                    </Button>
                  ) : decisionMode === 'APPROVED' ? (
                    <SlideToConfirm key={confirmKey} label="Geser untuk menyetujui" doneLabel="Disetujui" onConfirm={handleDecisionSubmit} />
                  ) : decisionMode === 'DECLINED' ? (
                    <HoldToFill key={confirmKey} tone="danger" label="Tahan untuk menolak" doneLabel="Ditolak" disabled={notes.trim().length < 5} onComplete={handleDecisionSubmit} />
                  ) : (
                    <button
                      onClick={handleDecisionSubmit}
                      className="w-full py-3 rounded-xl text-sm font-bold text-white bg-amber-500 active:scale-95 transition-transform flex items-center justify-center gap-2"
                    >
                      Konfirmasi Permintaan Info
                    </button>
                  )}
                </div>
              ) : (
                /* Detail view */
                <>
                  {/* Order header */}
                  <div className={`rounded-2xl p-4 ${SHEET_INSET}`}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>No. Order</p>
                        <p className={`text-sm font-mono font-bold ${SHEET_TEXT} mt-0.5`}>{selectedOrder.order_number ?? selectedOrder.id.slice(0, 8)}</p>
                      </div>
                      <span className={`text-2xs font-black uppercase tracking-wider px-2 py-1 rounded-full ${getStatusMeta(selectedOrder.status).badgeClass}`}>
                        {getStatusMeta(selectedOrder.status).label}
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Dibuat</p>
                        <p className={`font-medium ${SHEET_TEXT}`}>{new Date(selectedOrder.created_at).toLocaleString('id-ID')}</p>
                      </div>
                      <div>
                        <p className={`text-2xs font-bold uppercase tracking-wider ${SHEET_TEXT_MUTED}`}>Produk</p>
                        <p className={`font-medium ${SHEET_TEXT}`}>{selectedOrder.product_name}</p>
                      </div>
                    </div>
                  </div>

                  {/* Customer info */}
                  <Section icon={<ModuleIcon id="clients" size={24} />} title="Data Nasabah" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                    {(() => {
                      const ins = readInsured(selectedOrder as unknown as ExportableOrder);
                      return (
                        <>
                          <DetailRow label="Nama" value={ins.name} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                          <DetailRow label="NIK" value={ins.nik} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                          <DetailRow label="Telepon" value={ins.phone} icon={<Phone size={11} />} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                          <DetailRow label="Email" value={ins.email} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                          {ins.address !== '-' && (
                            <DetailRow label="Alamat" value={`${ins.address}${ins.city !== '-' ? `, ${ins.city}` : ''}`} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                          )}
                        </>
                      );
                    })()}
                  </Section>

                  {/* Vehicle info */}
                  {selectedOrder.vehicle_details && (
                    <Section icon={<ModuleIcon id="car_protection" size={24} />} title="Data Kendaraan" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                      {(() => {
                        const vd = selectedOrder.vehicle_details ?? {};
                        const veh = readVehicle(selectedOrder as unknown as ExportableOrder);
                        return (
                          <>
                            <DetailRow label="Merk / Model" value={`${vd.make ?? '-'} ${vd.model ?? ''}`.trim()} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="Tahun" value={vd.year ? String(vd.year) : '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="Warna" value={vd.color ?? '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="No. Plat" value={(vd.plate ?? `${vd.plateCode ?? ''} ${vd.plateNum ?? ''} ${vd.plateSuffix ?? ''}`.trim()) || '-'} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="No. Rangka" value={veh.chassis} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="No. Mesin" value={veh.engine} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            <DetailRow label="Penggunaan" value={veh.use} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                            {veh.leasing !== '-' && <DetailRow label="Leasing" value={veh.leasing} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />}
                          </>
                        );
                      })()}
                    </Section>
                  )}

                  {/* Post-approval inline reminder banner */}
                  {selectedOrder.status === 'APPROVED' && !selectedOrder.policy_document_url && (
                    <div className="rounded-2xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/90 dark:bg-amber-500/10 p-4 flex items-start gap-3">
                      <Bell size={18} className="text-amber-700 dark:text-amber-300 shrink-0 mt-0.5" />
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                          Pengajuan Disetujui — Menunggu Upload e-Polis
                        </p>
                        <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1 leading-relaxed">
                          Segera unggah e-Polis PDF resmi agar polis tersimpan dan langsung diterima oleh Agen, Nasabah, dan Admin Polis SurePath.
                        </p>
                        <button
                          type="button"
                          onClick={() => setUploadMode(true)}
                          className="mt-2.5 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 hover:bg-brand-800 text-white px-3.5 py-2 text-xs font-bold active:scale-[0.97] transition-transform"
                        >
                          <Upload size={13} /> Upload e-Polis PDF Sekarang
                        </button>
                      </div>
                    </div>
                  )}

                  {/* AI Photo Audit Breakdown (Pathy) */}
                  {(() => {
                    const pv = selectedOrder.vehicle_details?.photo_verification as SurveyScore | undefined;
                    if (pv && typeof pv.score === 'number' && Array.isArray(pv.deductions)) {
                      // Data foto sudah disaring server (tanpa nama berkas, perangkat,
                      // GPS, maupun data agen). Gambar diambil dari dokumen order
                      // yang sudah punya URL bertanda tangan.
                      const full = readSurveyPhotoVerification(selectedOrder.vehicle_details);
                      const photoUrlBySlot: Record<string, string> = {};
                      for (const d of orderDocs) {
                        if (d.doc_type !== 'SURVEY_PHOTO') continue;
                        const slot = normalizeSlot(d.meta?.slot);
                        const url = safeExternalUrl(d.signed_url);
                        if (slot && url && !photoUrlBySlot[slot]) photoUrlBySlot[slot] = url;
                      }
                      const vdx = (selectedOrder.vehicle_details ?? {}) as Record<string, unknown>;
                      const txt = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);
                      return (
                        <Section icon={<ModuleIcon id="security" size={24} />} title="Hasil Audit Foto AI (Pathy)" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                          <SurveyScoreBreakdown score={pv} />
                          <SurveyReportPdfButton
                            className="mt-3"
                            score={full ?? pv}
                            loadImages={async () => {
                              const { imageUrlToJpegDataUrl } = await import('../../services/surveyReportPdf');
                              const out: Record<string, string> = {};
                              await Promise.all(Object.entries(photoUrlBySlot).map(async ([slot, url]) => {
                                const data = await imageUrlToJpegDataUrl(url);
                                if (data) out[slot] = data;
                              }));
                              return out;
                            }}
                            context={{
                              orderNumber: selectedOrder.order_number || '-',
                              audience: 'INSURER',
                              productName: selectedOrder.product_name,
                              clientName: selectedOrder.client_name,
                              agentCode: selectedOrder.agent_code ?? null,
                              vehicle: {
                                make: txt(vdx.make) ?? txt(vdx.brand), model: txt(vdx.model), year: txt(vdx.year),
                                plate: txt(vdx.plate), color: txt(vdx.color), chassis: txt(vdx.chassis_number) ?? txt(vdx.chassis),
                              },
                            }}
                          />
                          {full && full.photos.length > 0 && (
                            <SurveyPhotoFindings
                              className="mt-3"
                              photos={full.photos}
                              deductions={full.deductions}
                              renderThumb={(p) => (photoUrlBySlot[p.slot] ? (
                                <img src={photoUrlBySlot[p.slot]} alt={`Foto survei ${p.label}`} className="w-full h-full object-cover" loading="lazy" />
                              ) : null)}
                            />
                          )}
                        </Section>
                      );
                    }
                    if (typeof selectedOrder.ai_score === 'number') {
                      return (
                        <Section icon={<ModuleIcon id="security" size={24} />} title="Skor Audit AI" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                          <div className={`rounded-xl p-3 flex items-center justify-between ${SHEET_INSET}`}>
                            <span className={`text-xs font-semibold ${SHEET_TEXT_MUTED}`}>Skor Kelayakan Foto</span>
                            <span className="text-sm font-bold tabular-nums text-brand-700 dark:text-emerald-400">
                              {selectedOrder.ai_score} / 100 {selectedOrder.ai_verdict ? `· ${selectedOrder.ai_verdict}` : ''}
                            </span>
                          </div>
                        </Section>
                      );
                    }
                    return null;
                  })()}

                  {/* Document viewer */}
                  <Section icon={<ModuleIcon id="documents" size={24} />} title="Dokumen Upload" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                    {safeVehicleUrl ? (
                      <div className={`rounded-xl overflow-hidden border ${SHEET_BORDER}`}>
                        <button
                          type="button"
                          onClick={() => setLightboxUrl(safeVehicleUrl)}
                          className="adm-press w-full block"
                        >
                          <img
                            src={safeVehicleUrl}
                            alt="Foto kendaraan"
                            className="w-full h-44 object-cover"
                          />
                        </button>
                        <div className={`px-3 py-2 flex items-center gap-2 ${SHEET_INSET}`}>
                          <ImageIcon size={13} className={SHEET_TEXT_MUTED} />
                          <span className={`text-xs font-bold ${SHEET_TEXT}`}>Foto Kendaraan</span>
                          <button
                            type="button"
                            onClick={() => void handleDownloadHighRes(safeVehicleUrl, `${selectedOrder.order_number || 'order'}-vehicle-photo.jpg`)}
                            className="ml-auto inline-flex items-center gap-1 rounded-lg border border-neutral-200 dark:border-white/15 bg-white dark:bg-ds-card px-2.5 py-1 text-2xs font-bold text-neutral-800 dark:text-white hover:bg-neutral-50 dark:hover:bg-white/10"
                          >
                            <Download size={12} /> Unduh HD
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED}`}>
                        <ImageIcon size={24} className="mx-auto mb-2 opacity-40" />
                        Tidak ada foto kendaraan
                      </div>
                    )}
                    {safePolicyUrl && (
                      <a
                        href={safePolicyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={`adm-press mt-2 flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET}`}
                      >
                        <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950/40 flex items-center justify-center">
                          <FileText size={16} className="text-ds-green dark:text-emerald-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className={`text-sm font-bold ${SHEET_TEXT}`}>Polis PDF</p>
                          <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>{selectedOrder.policy_number ?? 'No. polis belum diisi'}</p>
                        </div>
                        <ExternalLink size={14} className={SHEET_TEXT_MUTED} />
                      </a>
                    )}
                  </Section>

                  {/* Dokumen pelengkap: STNK, KTP, foto survey, laporan audit (High-Res Original) */}
                  <Section icon={<ModuleIcon id="documents" size={24} />} title="Dokumen Pelengkap Pengajuan (Resolusi Penuh)" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                    {orderDocsLoading ? (
                      <div className="space-y-2" role="status" aria-label="Memuat dokumen pengajuan…">
                        <div className="h-14 rounded-xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
                        <div className="h-14 rounded-xl bg-neutral-100 dark:bg-white/5 animate-pulse" />
                      </div>
                    ) : orderDocsError ? (
                      <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED}`}>
                        <p>Dokumen pengajuan belum bisa dimuat.</p>
                        <button
                          type="button"
                          onClick={() => setDocsReloadTick(n => n + 1)}
                          className="adm-press mt-2 font-bold text-ds-green dark:text-emerald-400 underline-offset-2 hover:underline"
                        >
                          Coba lagi
                        </button>
                      </div>
                    ) : orderDocs.length === 0 ? (
                      <div className={`p-4 rounded-xl text-center text-xs ${SHEET_INSET} ${SHEET_TEXT_MUTED}`}>
                        Belum ada dokumen pelengkap terdaftar untuk order ini.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {orderDocs.map((d) => {
                          const label = d.doc_type === 'STNK'
                            ? 'Foto STNK'
                            : d.doc_type === 'KTP'
                            ? 'Foto KTP Tertanggung'
                            : d.doc_type === 'SURVEY_AUDIT_REPORT'
                            ? 'Laporan Hasil Audit Foto Survey (PDF)'
                            : d.doc_type === 'SURVEY_PHOTO'
                            ? `Foto Survey — ${d.meta?.slot ?? ''}`
                            : d.doc_type === 'VEHICLE_PHOTO'
                            ? 'Foto Kendaraan'
                            : d.doc_type === 'OTHER' && d.meta?.kind === 'PRIOR_POLICY'
                            ? 'Copy Polis Sebelumnya'
                            : d.doc_type === 'OTHER' && d.meta?.kind === 'BSTK'
                            ? 'BSTK (Serah Terima Kendaraan Baru)'
                            : d.doc_type;
                          const isReport = d.doc_type === 'SURVEY_AUDIT_REPORT' || /\.pdf(\?|$)/i.test(d.signed_url ?? '');
                          const safeSignedUrl = safeExternalUrl(d.signed_url);
                          const dlExt = isReport ? 'pdf' : 'jpg';
                          const dlName = `${selectedOrder.order_number || 'order'}-${String(d.doc_type || 'doc').toLowerCase()}-${String(d.meta?.slot || d.id).slice(0, 12)}.${dlExt}`;
                          return (
                            <div
                              key={d.id}
                              className={`flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET}`}
                            >
                              <button
                                type="button"
                                disabled={!safeSignedUrl}
                                onClick={() => {
                                  if (!safeSignedUrl) return;
                                  if (isReport) {
                                    window.open(safeSignedUrl, '_blank', 'noopener,noreferrer');
                                  } else {
                                    setLightboxUrl(safeSignedUrl);
                                  }
                                }}
                                className="flex-1 min-w-0 flex items-center gap-3 text-left disabled:opacity-50"
                              >
                                {isReport || !safeSignedUrl ? (
                                  <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${isReport ? 'bg-ds-admin-lime-tint dark:bg-lime-950/40' : 'bg-neutral-100 dark:bg-neutral-900/60'}`}>
                                    <FileText size={16} className={isReport ? 'text-ds-admin-forest dark:text-lime-300' : 'text-neutral-500 dark:text-neutral-400'} />
                                  </div>
                                ) : (
                                  <img
                                    src={safeSignedUrl}
                                    alt={label}
                                    loading="lazy"
                                    className="w-10 h-10 rounded-lg object-cover border border-black/10 flex-shrink-0"
                                  />
                                )}
                                <div className="flex-1 min-w-0">
                                  <p className={`text-sm font-bold truncate ${SHEET_TEXT}`}>{label}</p>
                                  <p className={`text-2xs truncate ${SHEET_TEXT_MUTED}`}>
                                    {safeSignedUrl ? 'Ketuk untuk pratinjau penuh' : 'Tautan tidak tersedia'}
                                  </p>
                                </div>
                              </button>
                              {safeSignedUrl && (
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadHighRes(safeSignedUrl, dlName)}
                                  title="Unduh file asli resolusi penuh"
                                  className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/15 bg-white dark:bg-ds-card px-2.5 py-2 text-xs font-bold text-neutral-800 dark:text-white hover:bg-neutral-50 dark:hover:bg-white/10 active:scale-[0.97] transition-transform"
                                >
                                  <Download size={13} />
                                  <span className="hidden sm:inline">Unduh HD</span>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </Section>

                  {/* Coverage & premium */}
                  <Section icon={<ModuleIcon id="security" size={24} />} title="Coverage & Premi" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                    <DetailRow label="Coverage Type" value={coverageLabel(selectedOrder.coverage_type)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                    <DetailRow label="Sum Insured" value={fmtIdr(selectedOrder.sum_insured)} sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} />
                    {/* v2.55.0 — periode polis lengkap: status berjalan, lama, dan jadwal TSI multi-tahun. */}
                    <PolicyPeriodSummary
                      className="my-2"
                      start={selectedOrder.start_date}
                      end={selectedOrder.end_date}
                      sumInsured={selectedOrder.sum_insured}
                      formatMoney={fmtIdr}
                    />
                    <div className={`flex justify-between gap-3 py-2 mt-1 pt-3 border-t-2 ${SHEET_BORDER}`}>
                      <span className={`text-xs font-black uppercase tracking-widest ${SHEET_TEXT}`}>Total Premi</span>
                      <span className="text-sm font-black text-ds-green dark:text-emerald-400">{fmtIdr(selectedOrder.total_premium)}</span>
                    </div>
                  </Section>

                  {/* v2.35.0 — Cetak SPPA lengkap */}
                  <button
                    type="button"
                    onClick={() => handlePrintSppa(selectedOrder)}
                    disabled={printingSppa}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET} active:scale-[0.98] transition-transform disabled:opacity-50`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-ds-admin-lime-tint dark:bg-lime-950/40 flex items-center justify-center">
                      <Printer size={16} className="text-ds-admin-forest dark:text-lime-300" />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className={`text-sm font-bold ${SHEET_TEXT}`}>{printingSppa ? 'Menyiapkan SPPA…' : 'Cetak SPPA (PDF)'}</p>
                      <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Data tertanggung, kendaraan, premi, dan pernyataan</p>
                    </div>
                    <Download size={14} className={SHEET_TEXT_MUTED} />
                  </button>

                  {/* Quotation slip download */}
                  <button
                    onClick={() => handleDownloadSlip(selectedOrder)}
                    disabled={downloadingSlip}
                    className={`w-full flex items-center gap-3 p-3 rounded-xl border ${SHEET_BORDER} ${SHEET_INSET} active:scale-[0.98] transition-transform disabled:opacity-50`}
                  >
                    <div className="w-9 h-9 rounded-lg bg-ds-admin-lime-tint dark:bg-lime-950/40 flex items-center justify-center">
                      <Download size={16} className="text-ds-admin-forest dark:text-lime-300" />
                    </div>
                    <div className="flex-1 min-w-0 text-left">
                      <p className={`text-sm font-bold ${SHEET_TEXT}`}>{downloadingSlip ? 'Menyiapkan PDF…' : 'Unduh Quotation Slip (PDF)'}</p>
                      <p className={`text-2xs ${SHEET_TEXT_MUTED}`}>Ringkasan penawaran 4 halaman</p>
                    </div>
                    <ExternalLink size={14} className={SHEET_TEXT_MUTED} />
                  </button>

                  {/* Insurer decision (if already decided) */}
                  {selectedOrder.insurer_decision && (
                    <Section icon={<ModuleIcon id="ai_admin" size={24} />} title="Keputusan Anda" sheetText={SHEET_TEXT} sheetMuted={SHEET_TEXT_MUTED} sheetBorder={SHEET_BORDER}>
                      <div className={`p-3 rounded-xl mb-2 ${
                        selectedOrder.insurer_decision === 'APPROVED' ? 'bg-emerald-50 dark:bg-emerald-950/30'
                        : selectedOrder.insurer_decision === 'REQUEST_INFO' ? 'bg-amber-50 dark:bg-amber-950/30'
                        : 'bg-rose-50 dark:bg-rose-950/30'
                      }`}>
                        <p className={`text-xs font-bold ${SHEET_TEXT}`}>
                          {selectedOrder.insurer_decision === 'APPROVED' ? '✓ Disetujui'
                          : selectedOrder.insurer_decision === 'REQUEST_INFO' ? '? Perlu Info Tambahan'
                          : '✗ Ditolak'}
                        </p>
                        {selectedOrder.insurer_decision_notes && (
                          <p className={`text-xs ${SHEET_TEXT_MUTED} mt-1`}>{selectedOrder.insurer_decision_notes}</p>
                        )}
                        {selectedOrder.insurer_decision_at && (
                          <p className={`text-2xs ${SHEET_TEXT_MUTED} mt-1`}>{new Date(selectedOrder.insurer_decision_at).toLocaleString('id-ID')}</p>
                        )}
                      </div>
                    </Section>
                  )}
                </>
              )}
            </div>

            {/* InsurerAI — AI recommendation before insurer makes decision */}
            {!uploadMode && !decisionMode && !selectedOrder.insurer_decision && (
              <div className="px-5 pb-4">
                <InsurerAIPanel
                  orderData={{
                    orderNumber: selectedOrder.order_number ?? selectedOrder.id,
                    clientName: selectedOrder.client_name ?? '-',
                    vehicleBrand: (selectedOrder as any).vehicle_details?.make ?? '-',
                    vehicleModel: (selectedOrder as any).vehicle_details?.model ?? '',
                    vehicleYear: (selectedOrder as any).vehicle_details?.year ?? new Date().getFullYear(),
                    sumInsured: selectedOrder.sum_insured ?? 0,
                    totalPremium: selectedOrder.total_premium ?? 0,
                    coverageType: selectedOrder.coverage_type ?? 'COMPREHENSIVE',
                    insurerName: (selectedOrder as any).insurer_name ?? 'Insurer',
                    promoCode: (selectedOrder as any).promo_code,
                    discountRate: (selectedOrder as any).discount_rate,
                    previousClaims: 0,
                  }}
                />
              </div>
            )}

            {/* Sticky action footer — only in detail view (not upload/decision mode) */}
            {!uploadMode && !decisionMode && (
              <div className={`shrink-0 border-t ${SHEET_BORDER} ${SHEET_BG} px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))]`}>
                <div className="flex items-center gap-2">
                  {canDecideOrder(selectedOrder) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setDecisionMode('APPROVED')}
                        className="flex-1 h-12 rounded-xl text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white active:scale-[0.97] transition-[background-color,transform] flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-10px_rgba(28,28,28,0.22)]"
                      >
                        <CheckCircle2 size={15} /> Setujui
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionMode('REQUEST_INFO')}
                        className="flex-1 h-12 rounded-xl text-sm font-bold bg-amber-600 hover:bg-amber-700 text-white active:scale-[0.97] transition-[background-color,transform] flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-10px_rgba(28,28,28,0.20)]"
                      >
                        <AlertTriangle size={15} /> Minta Info
                      </button>
                      <button
                        type="button"
                        onClick={() => setDecisionMode('DECLINED')}
                        className="flex-1 h-12 rounded-xl text-sm font-bold bg-rose-600 hover:bg-rose-700 text-white active:scale-[0.97] transition-[background-color,transform] flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-10px_rgba(28,28,28,0.20)]"
                      >
                        <XCircle size={15} /> Tolak
                      </button>
                    </>
                  )}
                  {selectedOrder.status === 'APPROVED' && !selectedOrder.policy_document_url && (
                    <button
                      type="button"
                      onClick={() => setUploadMode(true)}
                      className="flex-1 h-12 rounded-xl text-sm font-bold bg-brand-700 hover:bg-brand-800 text-white active:scale-[0.97] transition-[background-color,transform] flex items-center justify-center gap-1.5 shadow-[0_6px_16px_-10px_rgba(28,28,28,0.22)]"
                    >
                      <Upload size={15} /> Upload e-Polis PDF
                    </button>
                  )}
                  {selectedOrder.status === 'ISSUED' && (
                    <div className="flex-1 h-12 rounded-xl text-sm font-bold bg-emerald-50 dark:bg-emerald-950/30 text-ds-green dark:text-emerald-400 flex items-center justify-center gap-1.5">
                      <CheckCircle size={15} /> Polis Diterbitkan
                    </div>
                  )}
                  {selectedOrder.insurer_decision && selectedOrder.insurer_decision !== 'APPROVED' && !canDecideOrder(selectedOrder) && (
                    <div className={`flex-1 h-12 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 ${
                      selectedOrder.insurer_decision === 'REQUEST_INFO' ? 'bg-amber-50 dark:bg-amber-950/30 text-ds-amber dark:text-amber-400'
                      : 'bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400'
                    }`}>
                      {selectedOrder.insurer_decision === 'REQUEST_INFO' ? <AlertTriangle size={15} /> : <XCircle size={15} />}
                      {selectedOrder.insurer_decision === 'REQUEST_INFO' ? 'Menunggu info dari nasabah' : 'Pengajuan Ditolak'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        </OverlayPortal>
      )}

      {/* Lightbox with High-Res Download */}
      {lightboxUrl && (
        <OverlayPortal>
        <div className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-4" onClick={() => setLightboxUrl(null)}>
          <div className="absolute top-4 right-4 flex items-center gap-2" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => void handleDownloadHighRes(lightboxUrl, `${selectedOrder?.order_number || 'dokumen'}-hd.jpg`)}
              className="inline-flex items-center gap-1.5 px-3.5 h-10 rounded-full bg-white text-neutral-900 text-xs font-bold shadow-sm hover:bg-neutral-100 active:scale-[0.97] transition-transform"
            >
              <Download size={14} /> Unduh Resolusi Penuh
            </button>
            <button
              type="button"
              aria-label="Tutup pratinjau"
              onClick={() => setLightboxUrl(null)}
              className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center"
            >
              <X size={18} />
            </button>
          </div>
          <img loading="lazy" src={lightboxUrl} alt="Dokumen" className="max-w-full max-h-full object-contain rounded-xl" />
        </div>
        </OverlayPortal>
      )}
      </>
      )}
    </div>
  );
};

// Sub-components
const Section: React.FC<{
  icon: React.ReactNode;
  title: string;
  sheetText: string;
  sheetMuted: string;
  sheetBorder: string;
  children: React.ReactNode;
}> = ({ icon, title, sheetText, sheetMuted, sheetBorder, children }) => {
  void sheetMuted;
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
}> = ({ label, value, icon, sheetText, sheetMuted }) => (
  <div className="flex justify-between items-center gap-3 px-3 py-2.5 bg-white dark:bg-ds-card">
    <span className={`text-2xs font-bold uppercase tracking-wider ${sheetMuted} flex items-center gap-1.5`}>
      {icon}{label}
    </span>
    <span className={`text-xs font-medium text-right break-all ${sheetText} max-w-[60%]`}>{value}</span>
  </div>
);

export default InsurerOrders;
