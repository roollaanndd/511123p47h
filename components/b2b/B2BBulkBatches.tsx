// B2BBulkBatches — bulk fleet batches as an interactive dashboard table + detail view.
//
// Refinements:
//   - Animated status filter tabs with live counts + deep-link initial filter.
//   - Visual 4-stage batch lifecycle stepper inside detail view.
//   - Fixed Master Policy download to use signed URL (safeExternalUrl) rather
//     than raw private storage path; safeExternalUrl applied to all links.
//   - In-batch vehicle search, flagged-only filter, copy batch/policy number,
//     and formula-safe CSV export of batch vehicles.
//   - Smooth AnimatePresence transition between list and detail views.

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';
import {
  ChevronLeft, ExternalLink, FileDown, CheckCircle2, Clock,
  AlertTriangle, RefreshCw, XCircle, Copy, Check, Plus, Filter,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import { formatIDR } from '../../src/i18n';
import {
  getB2BBulkBatches, getB2BBulkBatch, createB2BBulkInvoice, cancelMyB2BBatch,
  type SpB2BBatch, type SpB2BBatchItem,
} from '../../services/supabaseService';
import { usePromptDialog } from '../ui';
import { generateB2BBulkSchedulePDF } from '../../services/pdfService';
import { downloadBulkQuoteExcel, quoteRowFromBatchItem } from '../../services/b2bBulkQuoteExcel';
import { safeExternalUrl, sanitizeCsvCell } from '../../services/b2bSecurity';
import {
  B2BGlass, B2BTable, B2BPill, B2BSectionHeader, B2BSearchInput, B2BButton,
  B2BFilterTabs, B2BListSkeleton, useB2BToast,
  type B2BColumn, type B2BPillTone, type B2BFilterOption,
  humanizeStatus,
} from './dashboard/ui';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import PolicyPeriodSummary from '../shared/PolicyPeriodSummary';

interface Props {
  clientId: string;
  lang: Language;
  allClients?: boolean;
  initialStatusFilter?: string;
  onNavigate?: (section: string) => void;
}

const STATUS_MAP: Record<string, { tone: B2BPillTone; en: string; id: string }> = {
  DRAFT:     { tone: 'neutral', en: 'Draft',             id: 'Draf' },
  SUBMITTED: { tone: 'info',    en: 'Awaiting invoice',  id: 'Menunggu invoice' },
  INVOICED:  { tone: 'warn',    en: 'Awaiting payment',  id: 'Menunggu bayar' },
  PAID:      { tone: 'success', en: 'Paid',              id: 'Lunas' },
  ISSUED:    { tone: 'success', en: 'Policy issued',     id: 'Polis terbit' },
  CANCELLED: { tone: 'danger',  en: 'Cancelled',         id: 'Dibatalkan' },
};

const LIFECYCLE_STEPS = [
  { key: 'SUBMITTED', en: 'Submitted', id: 'Diajukan' },
  { key: 'INVOICED',  en: 'Invoiced',  id: 'Invoice Dibuat' },
  { key: 'PAID',      en: 'Paid',      id: 'Lunas' },
  { key: 'ISSUED',    en: 'Issued',    id: 'Polis Terbit' },
];
const STEP_ORDER: Record<string, number> = {
  DRAFT: -1, SUBMITTED: 0, INVOICED: 1, PAID: 2, ISSUED: 3, CANCELLED: -1,
};

const fmtDate = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

const B2BBulkBatches: React.FC<Props> = ({
  lang, allClients, initialStatusFilter = 'ALL', onNavigate,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const toast = useB2BToast();
  const prompt = usePromptDialog();
  const reduce = useReducedMotion();

  const [batches, setBatches] = useState<SpB2BBatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>(initialStatusFilter || 'ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<{
    batch: SpB2BBatch;
    items: SpB2BBatchItem[];
    payment: { invoice_url: string | null; status: string } | null;
  } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const onlinePayment = useOnlinePayment();
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  // In-batch vehicle search / flagged filter / copy feedback
  const [itemSearch, setItemSearch] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    setStatusFilter(initialStatusFilter || 'ALL');
  }, [initialStatusFilter]);

  const load = useCallback(async () => {
    setLoading(true); setLoadError(false);
    try {
      const data = await getB2BBulkBatches(allClients ? { all: true } : {});
      setBatches(data);
    } catch (err) {
      console.error('Unable to load B2B bulk batches:', err);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, [allClients]);

  useEffect(() => { void load(); }, [load]);

  const openBatch = async (batchId: string) => {
    setDetailLoading(true); setError('');
    setItemSearch(''); setOnlyFlagged(false);
    const data = await getB2BBulkBatch(batchId);
    setDetailLoading(false);
    if (data) setSelected(data as any);
    else toast.error(t('Could not load batch details.', 'Detail batch gagal dimuat.'));
  };

  const copyValue = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.info(t(`Copied: ${text}`, `Disalin: ${text}`));
      setTimeout(() => setCopiedKey(k => (k === key ? null : k)), 1800);
    } catch {
      toast.error(t('Clipboard unavailable.', 'Clipboard tidak tersedia.'));
    }
  };

  const handleInvoice = async () => {
    if (!selected) return;
    setInvoiceLoading(true);
    const res = await createB2BBulkInvoice(selected.batch.id);
    setInvoiceLoading(false);
    if (res?.invoice_url) {
      setSelected(prev => prev ? {
        ...prev,
        batch: { ...prev.batch, status: 'INVOICED' },
        payment: { invoice_url: res.invoice_url, status: 'PENDING' },
      } : prev);
      void load();
      toast.success(t('Invoice created. Ready to pay.', 'Invoice dibuat. Siap untuk dibayar.'));
    } else {
      setError(t('Failed to create invoice. Try again.', 'Gagal membuat invoice. Coba lagi.'));
      toast.error(t('Failed to create invoice. Try again.', 'Gagal membuat invoice. Coba lagi.'));
    }
  };

  const handleCancel = async () => {
    if (!selected || cancelling) return;
    const reserve = selected.batch.batch_number;
    const reason = await prompt({
      title: t('Cancel this batch?', 'Batalkan batch ini?'),
      description: t(
        `Batch ${reserve} will be cancelled and can no longer be invoiced or issued. This cannot be undone.`,
        `Batch ${reserve} akan dibatalkan dan tidak bisa ditagih atau diterbitkan lagi. Tindakan ini tidak bisa dibatalkan.`,
      ),
      confirmLabel: t('Cancel batch', 'Batalkan batch'),
      cancelLabel: t('Keep batch', 'Jangan batalkan'),
      variant: 'danger',
      input: {
        label: t('Reason (optional)', 'Alasan (opsional)'),
        placeholder: t('e.g. duplicate import', 'mis. impor ganda'),
        multiline: false,
      },
    });
    if (reason === null) return;
    setCancelling(true);
    const ok = await cancelMyB2BBatch(selected.batch.id, reason.trim() || undefined);
    setCancelling(false);
    if (!ok) {
      const msg = t('Could not cancel the batch. Refresh and try again.',
                    'Batch gagal dibatalkan. Muat ulang lalu coba lagi.');
      setError(msg);
      toast.error(msg);
      return;
    }
    toast.success(t('Batch cancelled.', 'Batch dibatalkan.'));
    setSelected(null);
    void load();
  };

  const handleDownloadSchedule = () => {
    if (!selected || !selected.batch.master_policy_number) return;
    generateB2BBulkSchedulePDF({
      batchNumber: selected.batch.batch_number,
      companyName: selected.batch.company_name,
      masterPolicyNumber: selected.batch.master_policy_number,
      insurerName: selected.batch.insurer_name,
      issuedAt: selected.batch.issued_at ?? new Date().toISOString(),
      totalAmount: selected.batch.total_amount,
      rows: selected.items.map(it => ({
        rowNo: it.row_no, nasabahName: it.nasabah_name, make: it.make, model: it.model,
        plateNo: it.plate_no, totalPremium: it.total_premium,
      })),
    });
  };

  const handleDownloadQuote = () => {
    if (!selected) return;
    const { fileName } = downloadBulkQuoteExcel(selected.items.map(quoteRowFromBatchItem), {
      companyName: selected.batch.company_name,
      batchNumber: selected.batch.batch_number,
    });
    toast.success(t(`Quotation downloaded: ${fileName}`, `Quotation diunduh: ${fileName}`));
  };

  const handleExportItemsCsv = () => {
    if (!selected) return;
    const header = 'row_no,nasabah_name,make,model,plate_no,coverage,zone,total_premium,policy_number';
    const rows = selected.items.map(it => [
      sanitizeCsvCell(it.row_no),
      sanitizeCsvCell(it.nasabah_name, true),
      sanitizeCsvCell(it.make ?? '', true),
      sanitizeCsvCell(it.model ?? '', true),
      sanitizeCsvCell(it.plate_no ?? ''),
      sanitizeCsvCell(it.coverage_type),
      sanitizeCsvCell(it.zone),
      sanitizeCsvCell(it.total_premium),
      sanitizeCsvCell(it.policy_number ?? ''),
    ].join(','));
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${selected.batch.batch_number}-units.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(t('Vehicle list exported as CSV.', 'Daftar kendaraan diekspor ke CSV.'));
  };

  const statusCounts = useMemo(() => {
    const counts: Record<string, number> = { ALL: batches.length };
    for (const b of batches) counts[b.status] = (counts[b.status] ?? 0) + 1;
    return counts;
  }, [batches]);

  const filterOptions: B2BFilterOption[] = useMemo(() => [
    { id: 'ALL',       label: t('All', 'Semua'),                    count: statusCounts.ALL ?? 0 },
    { id: 'SUBMITTED', label: t('Awaiting Invoice', 'Tunggu Invoice'), count: statusCounts.SUBMITTED ?? 0 },
    { id: 'INVOICED',  label: t('Awaiting Payment', 'Tunggu Bayar'),   count: statusCounts.INVOICED ?? 0 },
    { id: 'PAID',      label: t('Paid', 'Lunas'),                   count: statusCounts.PAID ?? 0 },
    { id: 'ISSUED',    label: t('Issued', 'Terbit'),                count: statusCounts.ISSUED ?? 0 },
    { id: 'CANCELLED', label: t('Cancelled', 'Batal'),              count: statusCounts.CANCELLED ?? 0 },
  ], [statusCounts, lang]);

  const filteredBatches = useMemo(() =>
    batches
      .filter(b => statusFilter === 'ALL' || b.status === statusFilter)
      .filter(b => !search ||
        b.batch_number.toLowerCase().includes(search.toLowerCase()) ||
        (b.company_name ?? '').toLowerCase().includes(search.toLowerCase()) ||
        (b.master_policy_number ?? '').toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
  [batches, statusFilter, search]);

  const columns: B2BColumn<SpB2BBatch>[] = [
    {
      key: 'batch', header: 'Batch',
      render: (b) => (
        <div>
          <div className="font-black text-neutral-900 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
            {b.batch_number}
          </div>
          {allClients && b.company_name && (
            <div className="text-2xs text-neutral-500 mt-0.5 truncate max-w-[180px]">{b.company_name}</div>
          )}
        </div>
      ),
    },
    {
      key: 'date', header: t('Created', 'Dibuat'), hideBelow: 'md',
      render: (b) => <span className="text-neutral-500 tabular-nums">{fmtDate(b.created_at)}</span>,
    },
    {
      key: 'units', header: 'Unit', align: 'right', hideBelow: 'md',
      render: (b) => <span className="font-bold text-neutral-700 tabular-nums">{b.item_count ?? 0}</span>,
    },
    {
      key: 'amount', header: 'Nilai', align: 'right',
      render: (b) => (
        <span className="font-black text-emerald-700 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 12 }}>
          {formatIDR(b.total_amount)}
        </span>
      ),
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (b) => {
        const m = STATUS_MAP[b.status] ?? { tone: 'neutral' as B2BPillTone, en: humanizeStatus(b.status), id: humanizeStatus(b.status) };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  const renderDetail = () => {
    if (!selected) return null;
    const { batch, items, payment } = selected;
    const status = STATUS_MAP[batch.status] ?? { tone: 'neutral' as B2BPillTone, en: humanizeStatus(batch.status), id: humanizeStatus(batch.status) };
    const safeInvoiceUrl = safeExternalUrl(payment?.invoice_url);
    const safeMasterPolicyUrl = safeExternalUrl(batch.master_policy_signed_url);
    const currentStepIdx = STEP_ORDER[batch.status] ?? -1;

    const flaggedItemsCount = items.filter(it => Array.isArray(it.flags) && it.flags.length > 0).length;
    const visibleItems = items.filter(it => {
      if (onlyFlagged && !(Array.isArray(it.flags) && it.flags.length > 0)) return false;
      if (!itemSearch.trim()) return true;
      const needle = itemSearch.trim().toLowerCase();
      return (
        it.nasabah_name.toLowerCase().includes(needle) ||
        (it.plate_no ?? '').toLowerCase().includes(needle) ||
        (it.make ?? '').toLowerCase().includes(needle) ||
        (it.model ?? '').toLowerCase().includes(needle) ||
        (it.policy_number ?? '').toLowerCase().includes(needle)
      );
    });

    return (
      <div className="max-w-6xl mx-auto space-y-4">
        <button
          type="button"
          onClick={() => setSelected(null)}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-500 hover:text-emerald-700 transition-colors"
        >
          <ChevronLeft size={14} /> {t('Back to batches', 'Kembali ke daftar batch')}
        </button>

        <B2BGlass className="p-6">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4 mb-5">
            <div>
              <div className="flex items-center gap-2 flex-wrap mb-1">
                <span className="font-black text-xl text-neutral-900 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace', letterSpacing: '-0.02em' }}>
                  {batch.batch_number}
                </span>
                <button
                  type="button"
                  onClick={() => void copyValue('batch', batch.batch_number)}
                  className="p-1.5 rounded-lg text-neutral-400 hover:text-emerald-600 hover:bg-emerald-50 transition-colors"
                  aria-label={t('Copy batch number', 'Salin nomor batch')}
                  title={t('Copy batch number', 'Salin nomor batch')}
                >
                  {copiedKey === 'batch' ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
                </button>
                <B2BPill tone={status.tone}>{lang === Language.EN ? status.en : status.id}</B2BPill>
              </div>
              {allClients && batch.company_name && (
                <div className="text-sm font-bold text-neutral-700">{batch.company_name}</div>
              )}
              <div className="text-xs text-neutral-500 mt-0.5">
                {fmtDate(batch.created_at)} · {batch.item_count} {t('units', 'unit')}
                {batch.insurer_name ? ` · ${batch.insurer_name}` : ''}
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {batch.status === 'SUBMITTED' && !allClients && !onlinePayment && (
                <OfficialPaymentNote audience="customer" english={lang === Language.EN} className="max-w-md" />
              )}
              {batch.status === 'SUBMITTED' && !allClients && onlinePayment && (
                <B2BButton variant="primary" onClick={handleInvoice} loading={invoiceLoading}>
                  {t('Create Invoice', 'Buat Invoice')}
                </B2BButton>
              )}
              {batch.status === 'SUBMITTED' && !allClients && (
                <B2BButton variant="ghost" icon={XCircle} onClick={handleCancel} loading={cancelling}>
                  {t('Cancel batch', 'Batalkan batch')}
                </B2BButton>
              )}
              {batch.status === 'INVOICED' && !safeInvoiceUrl && !allClients && (
                // Ditagih tetapi tautan bayar belum ada: jangan biarkan tanpa aksi.
                <div className="flex items-center gap-2 flex-wrap">
                  <p role="status" className="text-xs font-medium text-amber-800">
                    {t('Your bill is being prepared. Contact the SurePath team if it does not appear soon.',
                       'Tagihan sedang disiapkan, hubungi tim SurePath bila belum muncul.')}
                  </p>
                  <B2BButton variant="ghost" icon={RefreshCw} loading={detailLoading} onClick={() => void openBatch(batch.id)}>
                    {t('Refresh', 'Muat ulang')}
                  </B2BButton>
                </div>
              )}
              {batch.status === 'INVOICED' && safeInvoiceUrl && !allClients && (
                <a
                  href={safeInvoiceUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest text-white transition-all duration-150 hover:-translate-y-0.5 hover:shadow-lg active:scale-[0.97]"
                  style={{ background: 'linear-gradient(115deg, #2B8040 0%, #4e9a3a 100%)' }}
                >
                  {t('Pay Now', 'Bayar Sekarang')} <ExternalLink size={13} />
                </a>
              )}
              {batch.status === 'ISSUED' && safeMasterPolicyUrl && (
                <a
                  href={safeMasterPolicyUrl} target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black uppercase tracking-widest text-emerald-700 border border-emerald-200 bg-white/75 hover:bg-emerald-50 transition-all active:scale-[0.97]"
                >
                  <ExternalLink size={13} /> {t('Master Policy', 'Polis Induk')}
                </a>
              )}
              <B2BButton variant="ghost" icon={FileDown} onClick={handleDownloadQuote}>
                {t('Quotation (Excel)', 'Quotation (Excel)')}
              </B2BButton>
              {batch.status === 'ISSUED' && (
                <B2BButton variant="ghost" icon={FileDown} onClick={handleDownloadSchedule}>
                  {t('Vehicle Schedule', 'Lampiran Kendaraan')}
                </B2BButton>
              )}
            </div>
          </div>

          {/* Visual batch lifecycle stepper */}
          {batch.status !== 'CANCELLED' && (
            <div className="mb-5 rounded-2xl bg-neutral-50/70 border border-neutral-200/70 p-4">
              <div className="flex items-center justify-between gap-2">
                {LIFECYCLE_STEPS.map((st, idx) => {
                  const done = currentStepIdx > idx;
                  const active = currentStepIdx === idx;
                  return (
                    <React.Fragment key={st.key}>
                      <div className="flex items-center gap-2 min-w-0">
                        <span className={`w-6 h-6 rounded-full flex items-center justify-center text-2xs font-black flex-shrink-0 transition-colors ${
                          done
                            ? 'bg-emerald-600 text-white'
                            : active
                              ? 'bg-emerald-600 text-white ring-4 ring-emerald-500/20'
                              : 'bg-neutral-200 text-neutral-500'
                        }`}>
                          {done ? <Check size={12} strokeWidth={3} /> : idx + 1}
                        </span>
                        <span className={`text-2xs font-bold truncate hidden sm:inline ${
                          done ? 'text-emerald-700' : active ? 'text-emerald-700' : 'text-neutral-400'
                        }`}>
                          {lang === Language.EN ? st.en : st.id}
                        </span>
                      </div>
                      {idx < LIFECYCLE_STEPS.length - 1 && (
                        <div className={`flex-1 h-0.5 rounded-full transition-colors ${
                          currentStepIdx > idx ? 'bg-emerald-500' : 'bg-neutral-200'
                        }`} />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            </div>
          )}

          {batch.status === 'CANCELLED' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
              <XCircle size={14} className="flex-shrink-0" />
              {t('This batch was cancelled and cannot be invoiced or issued.',
                 'Batch ini dibatalkan dan tidak bisa ditagih atau diterbitkan.')}
            </div>
          )}

          {batch.status === 'PAID' && (
            <div className="mb-4 flex items-center gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <Clock size={14} className="flex-shrink-0" />
              {t('Payment received. Waiting for the insurer to issue the master policy.',
                 'Pembayaran diterima. Menunggu polis induk diterbitkan oleh penanggung.')}
            </div>
          )}

          {batch.status === 'ISSUED' && batch.master_policy_number && (
            <div className="mb-4 flex items-center justify-between gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800">
              <span className="flex items-center gap-2 min-w-0">
                <CheckCircle2 size={14} className="flex-shrink-0" />
                {t('Policy No.', 'No. Polis')}: <span className="font-mono font-bold truncate">{batch.master_policy_number}</span>
              </span>
              <button
                type="button"
                onClick={() => void copyValue('policy', batch.master_policy_number!)}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/70 text-2xs font-bold text-emerald-800 hover:bg-white transition-colors flex-shrink-0"
              >
                {copiedKey === 'policy' ? <Check size={11} /> : <Copy size={11} />}
                {copiedKey === 'policy' ? t('Copied', 'Disalin') : t('Copy', 'Salin')}
              </button>
            </div>
          )}

          {error && (
            <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
              <AlertTriangle size={14} className="flex-shrink-0 mt-0.5" /> {error}
            </div>
          )}

          {/* Totals grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <TotalCard label={t('Gross Premium', 'Premi Gross')} value={formatIDR(batch.total_premium_gross)} />
            <TotalCard label={t('Discount', 'Diskon')} value={`- ${formatIDR(batch.total_discount)}`} />
            <TotalCard label={t('Admin Fee', 'Biaya Admin')} value={formatIDR(batch.total_admin_fee)} />
            <TotalCard label={t('Total', 'Total')} value={formatIDR(batch.total_amount)} accent />
          </div>
        </B2BGlass>

        {/* Items table with search, flagged toggle & CSV export */}
        <B2BGlass className="p-6">
          <B2BSectionHeader
            title={t('Vehicles in Batch', 'Kendaraan di Batch')}
            subtitle={`${visibleItems.length} ${t('of', 'dari')} ${items.length} ${t('units', 'unit')}`}
            action={
              <div className="flex items-center gap-2 flex-wrap">
                <B2BSearchInput
                  value={itemSearch}
                  onChange={setItemSearch}
                  placeholder={t('Search name, plate, vehicle…', 'Cari nama, plat, kendaraan…')}
                  className="w-full sm:w-56"
                />
                {flaggedItemsCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyFlagged(v => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-2xs font-bold uppercase tracking-wider border transition-colors ${
                      onlyFlagged
                        ? 'bg-amber-700 text-white border-amber-700'
                        : 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                    }`}
                  >
                    <Filter size={11} /> {t(`Flagged (${flaggedItemsCount})`, `Catatan (${flaggedItemsCount})`)}
                  </button>
                )}
                <B2BButton variant="ghost" icon={FileDown} onClick={handleExportItemsCsv}>
                  CSV
                </B2BButton>
              </div>
            }
          />
          <div className="b2b-scroll overflow-x-auto -mx-6 px-6">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-neutral-200/70">
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left w-12">#</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left">{t('Name', 'Nama')}</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left hidden md:table-cell">{t('Vehicle', 'Kendaraan')}</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left hidden lg:table-cell">{t('Plate', 'Plat')}</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left hidden xl:table-cell">{t('Attachments', 'Lampiran')}</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-left hidden md:table-cell">{t('Period', 'Periode')}</th>
                  <th className="py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest text-right">{t('Premium', 'Premi')}</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-xs text-neutral-500">
                      {t('No vehicles match your search.', 'Tidak ada kendaraan sesuai pencarian.')}
                    </td>
                  </tr>
                ) : visibleItems.map(it => (
                  <tr key={it.id} className="border-b border-neutral-100/70 last:border-0 hover:bg-emerald-50/40 transition-colors">
                    <td className="py-2.5 px-3 text-neutral-400 tabular-nums">{it.row_no}</td>
                    <td className="py-2.5 px-3 font-bold text-neutral-900 max-w-[200px] truncate">
                      {it.nasabah_name}
                      {it.policy_number && (
                        <span className="block font-mono text-2xs font-bold text-emerald-700 mt-0.5">{it.policy_number}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-600 hidden md:table-cell">
                      {[it.make, it.model].filter(Boolean).join(' ') || '—'}
                      <span className={`block text-2xs font-bold mt-0.5 ${it.coverage_type === 'COMPREHENSIVE' ? 'text-emerald-700' : 'text-neutral-500'}`}>
                        {it.coverage_type === 'COMPREHENSIVE' ? 'Comprehensive' : 'TLO'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-neutral-500 font-mono hidden lg:table-cell">{it.plate_no || '—'}</td>
                    <td className="py-2.5 px-3 hidden xl:table-cell">
                      <span className={`inline-block rounded-full px-2 py-0.5 text-2xs font-black ${it.vehicle_condition === 'BARU' ? 'bg-emerald-50 text-emerald-700' : 'bg-neutral-100 text-neutral-600'}`}>
                        {it.vehicle_condition === 'BARU' ? t('New', 'Baru') : t('Used', 'Bekas')}
                      </span>
                      {Array.isArray(it.vehicle_photos) && it.vehicle_photos.length > 0 && (
                        <span className="flex flex-wrap gap-1 mt-1 max-w-[180px]">
                          {it.vehicle_photos.slice(0, 4).map((p, idx) => {
                            const safePhoto = safeExternalUrl(p.url);
                            if (!safePhoto) return null;
                            return (
                              <a
                                key={`${p.slot}-${idx}`}
                                href={safePhoto}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-2xs font-bold text-emerald-700 hover:bg-emerald-100 transition-colors"
                              >
                                {p.slot}
                              </a>
                            );
                          })}
                          {it.vehicle_photos.length > 4 && (
                            <span className="text-2xs font-bold text-neutral-500">+{it.vehicle_photos.length - 4}</span>
                          )}
                        </span>
                      )}
                      {it.policy_copy_expiry && (
                        <span className="block text-2xs font-bold text-neutral-500 mt-0.5">
                          {t('Policy until', 'Polis s/d')} {fmtDate(it.policy_copy_expiry)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-neutral-600 hidden md:table-cell">
                      {it.coverage_start_date && it.coverage_end_date ? (
                        <PolicyPeriodSummary
                          variant="compact"
                          start={it.coverage_start_date}
                          end={it.coverage_end_date}
                          lang={lang === Language.EN ? 'EN' : 'ID'}
                        />
                      ) : (
                        <span className="whitespace-nowrap tabular-nums">{it.tenor_months} {t('mo', 'bln')}</span>
                      )}
                      {it.depreciation_rate > 0 && (
                        <span className="block text-2xs text-jade-700 font-bold mt-0.5">
                          {t('Sum insured decreases', 'Nilai pertanggungan turun')} {Number((it.depreciation_rate * 100).toFixed(2))}%{t('/yr', '/thn')}
                        </span>
                      )}
                      {it.discount_shown_on_policy === false && it.discount_amount > 0 && (
                        <span className="block text-2xs text-neutral-500 mt-0.5">
                          {t('Discount not shown on policy', 'Diskon tidak tertera di polis')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold text-neutral-900 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace' }}>
                      {formatIDR(it.total_premium)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </B2BGlass>
      </div>
    );
  };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {selected ? (
        <motion.div
          key="batch-detail"
          initial={reduce ? { opacity: 0 } : { opacity: 0, x: 14 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, x: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, x: -10 }}
          transition={reduce ? { duration: 0 } : { duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
        >
          {renderDetail()}
        </motion.div>
      ) : (
        <motion.div
          key="batch-list"
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: -6 }}
          transition={reduce ? { duration: 0 } : { duration: 0.2, ease: [0.2, 0.8, 0.2, 1] }}
          className="max-w-7xl mx-auto space-y-4"
        >
          <B2BGlass className="p-6">
            <B2BSectionHeader
              title={t('Orders & Bulk Batches', 'Order Unit & Batch Massal')}
              subtitle={t(`${filteredBatches.length} of ${batches.length} total`, `${filteredBatches.length} dari ${batches.length} total`)}
              action={
                <div className="flex items-center gap-2 flex-wrap">
                  <B2BSearchInput value={search} onChange={setSearch} placeholder={t('Search batch or policy…', 'Cari batch atau polis…')} className="w-44 lg:w-56" />
                  <PolicyReportExportMenu
                    getSpec={() => ({
                      filenameBase: 'SurePath-Laporan-Polis-B2B',
                      title: 'Laporan Polis & Batch Armada B2B',
                      subtitle: `Filter: ${statusFilter} · ${filteredBatches.length} batch`,
                      sheetName: 'Laporan Polis B2B',
                      summary: [
                        { label: 'Total Batch / Order', value: String(filteredBatches.length) },
                        { label: 'Total Unit', value: String(filteredBatches.reduce((s, b) => s + (b.item_count ?? 0), 0)) },
                        { label: 'Total Nilai Premi', value: formatIDR(filteredBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0)) },
                        { label: 'Polis Terbit (Issued)', value: String(filteredBatches.filter(b => b.status === 'ISSUED').length) },
                      ],
                      columns: [
                        { header: 'No. Batch', width: 20, value: (b: SpB2BBatch) => b.batch_number },
                        { header: 'No. Polis Induk', width: 20, value: (b: SpB2BBatch) => b.master_policy_number ?? '-' },
                        { header: 'Perusahaan', width: 22, value: (b: SpB2BBatch) => b.company_name ?? '-' },
                        { header: 'Asuransi', width: 20, value: (b: SpB2BBatch) => b.insurer_name ?? '-' },
                        { header: 'Unit', width: 10, align: 'right', value: (b: SpB2BBatch) => b.item_count ?? 0 },
                        { header: 'Total (IDR)', width: 18, align: 'right', value: (b: SpB2BBatch) => b.total_amount ?? 0 },
                        { header: 'Status', width: 14, value: (b: SpB2BBatch) => humanizeStatus(b.status) },
                        { header: 'Tanggal', width: 14, value: (b: SpB2BBatch) => new Date(b.created_at).toLocaleDateString('id-ID') },
                      ],
                      rows: filteredBatches,
                    })}
                    label={t('Report', 'Laporan')}
                    variant="compact"
                    disabled={filteredBatches.length === 0}
                    onExported={(fmt) => toast.success(t(`Policy report (${fmt.toUpperCase()}) downloaded`, `Laporan polis ${fmt.toUpperCase()} berhasil diunduh`))}
                    onError={() => toast.error(t('Failed to export report', 'Gagal mengekspor laporan'))}
                  />
                  <button
                    type="button"
                    onClick={load}
                    className="p-2 rounded-xl text-neutral-500 hover:text-emerald-700 hover:bg-emerald-50 active:scale-95 transition-transform"
                    aria-label={t('Refresh', 'Muat ulang')}
                  >
                    <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                  </button>
                  {!allClients && onNavigate && (
                    <B2BButton variant="primary" icon={Plus} onClick={() => onNavigate('new-unit')}>
                      {t('New Order', 'Order Baru')}
                    </B2BButton>
                  )}
                </div>
              }
            />

            <B2BFilterTabs
              options={filterOptions}
              value={statusFilter}
              onChange={setStatusFilter}
              layoutId="b2b-batches-filter"
              className="mb-3"
            />

            {detailLoading && (
              <div className="py-2"><B2BListSkeleton rows={3} showIcon={false} /></div>
            )}
            {loadError ? (
              <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50/70 p-5 flex items-start gap-3">
                <AlertTriangle size={18} className="text-amber-600 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-sm font-bold text-amber-900">{t('Could not load bulk batches.', 'Batch massal belum dapat dimuat.')}</p>
                  <p className="text-xs text-amber-700 mt-1">{t('Check your connection and try again. Nothing was changed.',
                                                                  'Periksa koneksi lalu coba lagi. Tidak ada data yang berubah.')}</p>
                  <B2BButton variant="ghost" icon={RefreshCw} onClick={load} className="mt-3">
                    {t('Try again', 'Coba lagi')}
                  </B2BButton>
                </div>
              </div>
            ) : (
              <B2BTable
                columns={columns}
                rows={filteredBatches}
                onRowClick={(b) => openBatch(b.id)}
                loading={loading}
                empty={t('No batches match this filter.', 'Belum ada batch untuk filter ini.')}
              />
            )}
          </B2BGlass>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

const TotalCard: React.FC<{ label: string; value: string; accent?: boolean }> = ({ label, value, accent }) => (
  <div
    className={`rounded-xl p-3 ${accent ? '' : 'bg-neutral-50 border border-neutral-200/70'}`}
    style={accent ? {
      background: 'linear-gradient(115deg, rgba(5,150,105,0.08), rgba(5,150,105,0.04))',
      border: '1px solid rgba(5,150,105,0.2)',
    } : undefined}
  >
    <div className={`text-2xs font-bold uppercase tracking-widest ${accent ? 'text-emerald-700' : 'text-neutral-500'}`}>
      {label}
    </div>
    <div
      className={`font-black mt-1 tabular-nums ${accent ? 'text-lg text-emerald-700' : 'text-sm text-neutral-900'}`}
      style={{ fontFamily: '"JetBrains Mono",monospace', letterSpacing: '-0.015em' }}
    >
      {value}
    </div>
  </div>
);

export default B2BBulkBatches;
