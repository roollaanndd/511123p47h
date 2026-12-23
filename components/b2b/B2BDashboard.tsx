// B2B Dashboard home — corporate fleet & submissions command center.
//
// Refinements:
//   - Hero exposes all 3 primary corporate workflows (Order Unit, Impor Massal,
//     Pengajuan Lain) with tactile press feedback and dark-mode-safe tokens.
//   - "Perlu Tindakan" (Action Needed) strip highlights unpaid invoices,
//     batches awaiting invoice creation, and open quotes with 1-click jumps.
//   - All 4 KPI cards are interactive shortcuts with hover/click animations.
//   - Fixed Fleet Batches table & "Lihat semua" routing to 'batches' (was
//     misrouted to 'submissions').

import React, { useMemo } from 'react';
import {
  FileCheck, Layers, Upload, MessageSquare, ArrowRight, Clock, TrendingUp, AlertTriangle, CreditCard, BellRing, Calculator, ChevronDown, RefreshCw,
} from 'lucide-react';
import { GiOrderUnit, GiBulkImport, GiQuote, GiSubmission } from '../shared/glass';
import { motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import type { SpB2BSubmission, SpB2BQuote, SpB2BBatch } from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import {
  B2BGlass, B2BKpi, B2BPill, B2BSectionHeader, B2BTable, B2BButton,
  B2BKpiSkeleton, B2BSkeleton,
  type B2BColumn, type B2BPillTone,
  humanizeStatus,
} from './dashboard/ui';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';

interface Props {
  client: { company_name?: string; name?: string; role?: string };
  submissions: SpB2BSubmission[];
  quotes: SpB2BQuote[];
  bulkBatches: SpB2BBatch[];
  onNavigate: (section: string) => void;
  onNavigateBulk?: (section: string) => void;
  onPathyOpen?: () => void;
  companyByClient?: Record<string, string>;
  lang: Language;
  loading?: boolean;
  loadError?: boolean;
  loadErrorDetail?: string;
  onRetry?: () => void;
  refreshing?: boolean;
  lastUpdatedAt?: number | null;
  onRefresh?: () => void;
}

const STATUS_PILL: Record<string, { tone: B2BPillTone; id: string; en: string }> = {
  SUBMITTED: { tone: 'warn',    id: 'Menunggu',       en: 'Awaiting' },
  REVIEWING: { tone: 'info',    id: 'Sedang ditinjau', en: 'Reviewing' },
  QUOTED:    { tone: 'accent',  id: 'Ada penawaran',  en: 'Quoted' },
  ACCEPTED:  { tone: 'success', id: 'Diterima',       en: 'Accepted' },
  REJECTED:  { tone: 'danger',  id: 'Ditolak',        en: 'Rejected' },
};
const BATCH_STATUS_PILL: Record<string, { tone: B2BPillTone; id: string; en: string }> = {
  DRAFT:     { tone: 'neutral', id: 'Draf',      en: 'Draft' },
  SUBMITTED: { tone: 'info',    id: 'Diajukan',  en: 'Submitted' },
  INVOICED:  { tone: 'warn',    id: 'Ditagih',   en: 'Invoiced' },
  PAID:      { tone: 'success', id: 'Lunas',     en: 'Paid' },
  ISSUED:    { tone: 'success', id: 'Terbit',    en: 'Issued' },
  CANCELLED: { tone: 'danger',  id: 'Batal',     en: 'Cancelled' },
};
const PRODUCT_LABEL: Record<string, string> = {
  FLEET_MV:     'Fleet MV',
  BONDING:      'Bonding',
  GROUP_HEALTH: 'Group Health',
};

const fmtDate = (iso: string, lang: Language) =>
  new Date(iso).toLocaleDateString(lang === Language.EN ? 'en-GB' : 'id-ID', {
    day: '2-digit', month: 'short', year: '2-digit',
  });

const B2BDashboard: React.FC<Props> = ({
  client, submissions, quotes, bulkBatches, onNavigate, onNavigateBulk,
  onPathyOpen, companyByClient, lang, loading = false, loadError, onRetry,
  refreshing = false, lastUpdatedAt = null, onRefresh,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const reduce = useReducedMotion();
  const companyName = client?.company_name ?? client?.name ?? 'Perusahaan';
  const workflowCounts = useMemo(() => ({
    submitted: submissions.filter(s => s.status === 'SUBMITTED').length,
    assigned: submissions.filter(s => s.status === 'REVIEWING').length,
    waitingDecision: quotes.filter(q => q.status === 'PENDING').length,
    selected: quotes.filter(q => q.status === 'ACCEPTED').length,
  }), [submissions, quotes]);

  // Pluralise with the active locale's own rules — "1 batch" vs "2 batches"
  // in English, but Indonesian stays invariant. Previously hardcoded.
  const pl = (n: number, singularEN: string, pluralEN: string, invariantID: string) =>
    lang === Language.EN
      ? `${n} ${n === 1 ? singularEN : pluralEN}`
      : `${n} ${invariantID}`;

  const {
    pending, quoted, accepted, invoicedBatches, submittedBatches,
    batchOpen, batchTotalUnits, batchPaidAmount, issuedBatchCount,
  } = useMemo(() => {
    const pending          = submissions.filter(s => s.status === 'SUBMITTED' || s.status === 'REVIEWING').length;
    const quoted           = quotes.filter(q => q.status === 'PENDING').length;
    const accepted         = quotes.filter(q => q.status === 'ACCEPTED').length;
    const invoicedBatches  = bulkBatches.filter(b => b.status === 'INVOICED');
    const submittedBatches = bulkBatches.filter(b => b.status === 'SUBMITTED');
    const issuedBatchCount = bulkBatches.filter(b => b.status === 'ISSUED').length;
    const batchOpen        = invoicedBatches.length + submittedBatches.length;
    const batchTotalUnits  = bulkBatches.reduce((s, b) => s + (b.item_count ?? 0), 0);
    const batchPaidAmount  = bulkBatches
      .filter(b => b.status === 'PAID' || b.status === 'ISSUED')
      .reduce((s, b) => s + (b.total_amount ?? 0), 0);
    return {
      pending, quoted, accepted, invoicedBatches, submittedBatches,
      batchOpen, batchTotalUnits, batchPaidAmount, issuedBatchCount,
    };
  }, [submissions, quotes, bulkBatches]);

  const actionItems = useMemo(() => {
    const items: Array<{ id: string; label: string; detail: string; tone: 'warn' | 'info' | 'accent'; target: string }> = [];
    if (invoicedBatches.length > 0) {
      const unpaidSum = invoicedBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0);
      items.push({
        id: 'act-invoiced',
        label: pl(invoicedBatches.length, 'invoice awaiting payment', 'invoices awaiting payment', 'tagihan menunggu pembayaran'),
        detail: formatIDR(unpaidSum),
        tone: 'warn',
        target: 'batches:INVOICED',
      });
    }
    if (quoted > 0) {
      items.push({
        id: 'act-quotes',
        label: pl(quoted, 'quote ready for review', 'quotes ready for review', 'penawaran menunggu keputusan'),
        detail: t('Compare & decide', 'Bandingkan & putuskan'),
        tone: 'accent',
        target: 'quotes',
      });
    }
    if (submittedBatches.length > 0) {
      items.push({
        id: 'act-submitted',
        label: pl(submittedBatches.length, 'batch ready for invoice', 'batches ready for invoice', 'batch siap dibuatkan tagihan'),
        detail: t('Create invoice to proceed', 'Buat tagihan untuk lanjut'),
        tone: 'info',
        target: 'batches:SUBMITTED',
      });
    }
    return items;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `t`/`pl` stable per-render
  }, [invoicedBatches, submittedBatches, quoted, lang]);

  const recentSubs = useMemo(() => submissions.slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5), [submissions]);
  const recentBatches = useMemo(() => bulkBatches.slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5), [bulkBatches]);
  const openQuotes = useMemo(() => quotes
    .filter(q => q.status === 'PENDING')
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 3), [quotes]);

  const subColumns: B2BColumn<SpB2BSubmission>[] = [
    {
      key: 'company', header: t('Company', 'Perusahaan'),
      render: (s) => (
        <div>
          <div className="font-bold text-neutral-900 truncate max-w-[180px]">{s.company_name}</div>
          <div className="text-2xs text-neutral-500 mt-0.5">{PRODUCT_LABEL[s.product_type] ?? s.product_type}</div>
        </div>
      ),
    },
    {
      key: 'date', header: t('Submitted', 'Tgl Ajuan'), hideBelow: 'md',
      render: (s) => <span className="text-neutral-500 tabular-nums">{fmtDate(s.created_at, lang)}</span>,
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (s) => {
        const m = STATUS_PILL[s.status] ?? { tone: 'neutral', id: humanizeStatus(s.status), en: humanizeStatus(s.status) };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  const batchColumns: B2BColumn<SpB2BBatch>[] = [
    {
      key: 'batch', header: 'Batch',
      render: (b) => (
        <div>
          <div className="font-bold text-neutral-900" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
            {b.batch_number}
          </div>
          {companyByClient?.[b.client_id] && (
            <div className="text-2xs text-neutral-500 mt-0.5 truncate max-w-[160px]">
              {companyByClient[b.client_id]}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'units', header: 'Unit', align: 'right', hideBelow: 'md',
      render: (b) => <span className="font-bold text-neutral-700 tabular-nums">{b.item_count ?? 0}</span>,
    },
    {
      key: 'amount', header: 'Nilai', align: 'right', hideBelow: 'md',
      render: (b) => (
        <span className="dt-num text-xs font-bold text-emerald-800 dark:text-emerald-300">
          {formatIDR(b.total_amount)}
        </span>
      ),
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (b) => {
        const m = BATCH_STATUS_PILL[b.status] ?? { tone: 'neutral', id: humanizeStatus(b.status), en: humanizeStatus(b.status) };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <section aria-labelledby="b2b-dash-title" className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-7 dark:border-neutral-700 dark:bg-neutral-900">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.12em] text-emerald-800 dark:text-emerald-400">{t('Corporate workspace', 'Ruang kerja korporat')}</p>
            <h1 id="b2b-dash-title" className="mt-2 text-2xl font-bold tracking-tight text-neutral-950 dark:text-white sm:text-3xl">{t('Company overview', 'Ringkasan perusahaan')}</h1>
            <p className="mt-1.5 text-sm text-neutral-600 dark:text-neutral-300">{companyName} · {t('Manage fleet cover, insurer quotes, and policy documents.', 'Kelola perlindungan armada, penawaran insurer, dan dokumen polis.')}</p>
            <div className="mt-3 flex items-center gap-2 text-xs text-neutral-500" aria-live="polite">
              {refreshing ? <RefreshCw size={13} className="animate-spin" aria-hidden /> : <span className="h-2 w-2 rounded-full bg-emerald-600" aria-hidden />}
              <span>{refreshing ? t('Syncing with SurePath', 'Menyinkronkan dengan SurePath') : t('Connected to SurePath operations and insurers', 'Terhubung ke operasional SurePath dan insurer')}</span>
              {lastUpdatedAt && <span>· {t('Updated', 'Diperbarui')} {new Date(lastUpdatedAt).toLocaleTimeString(lang === Language.EN ? 'en-GB' : 'id-ID', { hour: '2-digit', minute: '2-digit' })}</span>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onRefresh && <button type="button" onClick={onRefresh} disabled={refreshing} className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-3.5 text-sm font-semibold text-neutral-800 hover:bg-neutral-50 disabled:opacity-60 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800"><RefreshCw size={15} className={refreshing ? 'animate-spin' : ''} aria-hidden />{t('Refresh', 'Perbarui')}</button>}
            <button type="button" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-800 px-4 text-sm font-bold text-white hover:bg-emerald-900" onClick={() => onNavigate('new-unit')}><GiOrderUnit size={17} />{t('Order unit', 'Order unit')}</button>
            <button type="button" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 text-sm font-bold text-neutral-800 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800" onClick={() => onNavigateBulk?.('new-bulk')}><GiBulkImport size={17} />{t('Bulk upload', 'Upload massal')}</button>
            <PolicyReportExportMenu getSpec={() => ({
              filenameBase: 'SurePath-Portofolio-Polis-B2B', title: `Laporan Polis Armada — ${companyName}`,
              subtitle: `Total ${bulkBatches.length} batch / order korporat`, sheetName: 'Portofolio Polis',
              summary: [
                { label: 'Total Batch / Order', value: String(bulkBatches.length) },
                { label: 'Polis Terbit (Issued)', value: String(bulkBatches.filter(b => b.status === 'ISSUED').length) },
                { label: 'Total Unit', value: String(bulkBatches.reduce((s, b) => s + (b.item_count ?? 0), 0)) },
                { label: 'Total Premi', value: formatIDR(bulkBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0)) },
              ],
              columns: [
                { header: 'No. Batch', width: 20, value: (b: SpB2BBatch) => b.batch_number },
                { header: 'No. Polis Induk', width: 20, value: (b: SpB2BBatch) => b.master_policy_number ?? '-' },
                { header: 'Asuransi', width: 20, value: (b: SpB2BBatch) => b.insurer_name ?? '-' },
                { header: 'Unit', width: 10, align: 'right', value: (b: SpB2BBatch) => b.item_count ?? 0 },
                { header: 'Total (IDR)', width: 18, align: 'right', value: (b: SpB2BBatch) => b.total_amount ?? 0 },
                { header: 'Status', width: 14, value: (b: SpB2BBatch) => humanizeStatus(b.status) },
                { header: 'Tanggal', width: 14, value: (b: SpB2BBatch) => new Date(b.created_at).toLocaleDateString('id-ID') },
              ], rows: bulkBatches,
            })} label={t('Download report', 'Unduh laporan')} variant="compact" disabled={bulkBatches.length === 0} />
            <details className="relative">
              <summary className="inline-flex min-h-[44px] cursor-pointer list-none items-center gap-1.5 rounded-xl border border-neutral-300 bg-white px-3.5 text-sm font-semibold text-neutral-900 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:hover:bg-neutral-800 [&::-webkit-details-marker]:hidden">{t('More', 'Lainnya')} <ChevronDown size={14} aria-hidden /></summary>
              <div className="absolute right-0 z-20 mt-2 w-60 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
                <button type="button" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-neutral-800 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800" onClick={() => onNavigate('new-quote')}><GiQuote size={17} className="text-emerald-700 dark:text-emerald-400" />{t('Calculator & quote', 'Kalkulator & penawaran')}</button>
                <button type="button" className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium text-neutral-800 hover:bg-neutral-50 dark:text-neutral-100 dark:hover:bg-neutral-800" onClick={() => onNavigate('new-single')}><GiSubmission size={17} className="text-emerald-700 dark:text-emerald-400" />{t('Other request', 'Pengajuan lain')}</button>
              </div>
            </details>
          </div>
        </div>
      </section>

      {/* ── Banner gagal muat ──────────────────────────────────────────── */}
      {loadError && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border px-4 py-3"
          style={{ background: 'rgba(245,158,11,0.08)', borderColor: 'rgba(245,158,11,0.35)' }}>
          <AlertTriangle size={16} className="text-amber-500 flex-shrink-0 mt-0.5" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-bold text-amber-800">
              {t('Some dashboard data could not be loaded.', 'Sebagian data dashboard belum dapat dimuat.')}
            </p>
            <p className="text-xs text-amber-700 mt-0.5">
              {t('Numbers below may be incomplete.', 'Angka di bawah bisa jadi tidak lengkap.')}
            </p>
            {/* Detail string from the gateway is intentionally NOT surfaced —
                it can leak table/constraint names. Operator can trace via
                the request_id in the gateway log using the user's timestamp. */}
          </div>
          {onRetry && (
            <B2BButton variant="primary" onClick={onRetry} className="flex-shrink-0">
              {t('Retry', 'Coba lagi')}
            </B2BButton>
          )}
        </div>
      )}

      {/* Workflow reflects the submission and quote rows returned by the
          secured gateway, so insurer/admin changes appear without seeded data. */}
      <section aria-label={t('Request progress', 'Progres pengajuan')} className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 dark:border-neutral-700 dark:bg-neutral-900">
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-neutral-950 dark:text-white">{t('Request progress', 'Progres pengajuan')}</h2>
            <p className="mt-1 text-xs text-neutral-500">{t('Updates follow SurePath operations and insurer responses.', 'Pembaruan mengikuti proses operasional SurePath dan respons insurer.')}</p>
          </div>
          <ArrowRight size={16} className="mt-1 text-neutral-400" aria-hidden />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          {([
            { key: 'submitted', label: t('Submitted', 'Diajukan'), detail: t('Awaiting operations review', 'Menunggu tinjauan operasional'), value: workflowCounts.submitted, route: 'submissions', tone: 'text-neutral-900 dark:text-white' },
            { key: 'assigned', label: t('With insurer', 'Di insurer'), detail: t('Assigned by SurePath admin', 'Ditugaskan oleh admin SurePath'), value: workflowCounts.assigned, route: 'submissions', tone: 'text-emerald-800 dark:text-emerald-300' },
            { key: 'waitingDecision', label: t('Quotes to review', 'Penawaran ditinjau'), detail: t('Price and terms from insurer', 'Premi dan syarat dari insurer'), value: workflowCounts.waitingDecision, route: 'quotes', tone: 'text-emerald-800 dark:text-emerald-300' },
            { key: 'selected', label: t('Selected', 'Dipilih'), detail: t('Accepted by your company', 'Disetujui perusahaan Anda'), value: workflowCounts.selected, route: 'quotes', tone: 'text-neutral-900 dark:text-white' },
          ]).map((stage) => (
            <button key={stage.key} type="button" onClick={() => onNavigate(stage.route)} className="min-h-[108px] rounded-xl border border-neutral-200 bg-white p-3 text-left transition-[border-color,background-color,transform] duration-200 hover:-translate-y-0.5 hover:border-emerald-700/40 hover:bg-emerald-50/40 active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 dark:border-neutral-700 dark:bg-neutral-900 dark:hover:bg-neutral-800">
              <span className={`text-2xl font-bold tabular-nums ${stage.tone}`}>{loading ? '—' : stage.value}</span>
              <span className="mt-1 block text-xs font-bold text-neutral-800 dark:text-neutral-100">{stage.label}</span>
              <span className="mt-0.5 block text-[11px] leading-4 text-neutral-500">{stage.detail}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ── Action Needed Strip — surfaces next high-priority steps.
             Grid cols match actual item count so 1-2 items don't leave
             a lopsided empty slot on wide screens. ──────────────────── */}
      {!loading && actionItems.length > 0 && (
        <div
          className="grid grid-cols-1 gap-3 b2b-stagger md:[grid-template-columns:repeat(var(--act-cols),minmax(0,1fr))]"
          style={{ '--act-cols': Math.min(actionItems.length, 3) } as React.CSSProperties}
        >
          {actionItems.map((act) => {
            // Nada Terrace: tagihan = matahari, penawaran = hutan, batch = jade.
            // Dulu `grid-template-columns` inline memaksa 2–3 kolom juga di ponsel.
            const tone = act.tone === 'warn' ? 'dt-tone-sun' : act.tone === 'accent' ? 'dt-tone-forest' : 'dt-tone-jade';
            const ActIcon = act.tone === 'warn' ? CreditCard : act.tone === 'accent' ? BellRing : Layers;
            return (
              <motion.button
                key={act.id}
                type="button"
                onClick={() => onNavigate(act.target)}
                whileHover={reduce ? undefined : { y: -2 }}
                whileTap={reduce ? undefined : { scale: 0.98 }}
                className={`${tone} dt-glow group flex items-center gap-3 p-3.5 rounded-2xl text-left overflow-hidden transition-shadow border bg-white dark:bg-neutral-900/70 hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60`}
                style={{ borderColor: 'color-mix(in srgb, var(--dt-ink) 22%, transparent)' }}
              >
                <span className={`${tone} dt-tile`}><ActIcon size={17} strokeWidth={2.2} aria-hidden /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-neutral-900 dark:text-neutral-50 line-clamp-2">{act.label}</p>
                  <p className="text-xs font-semibold mt-0.5 dt-num truncate" style={{ color: 'var(--dt-ink)' }}>{act.detail}</p>
                </div>
                <ArrowRight size={15} className="text-neutral-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-[color,transform] flex-shrink-0" />
              </motion.button>
            );
          })}
        </div>
      )}

      {/* ── KPI strip (interactive shortcuts) ──────────────────────────── */}
      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 b2b-stagger">
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
          <B2BKpiSkeleton />
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4 b2b-stagger">
          <B2BKpi
            label={t('Pending Review', 'Menunggu peninjauan')}
            value={pending}
            hint={t('awaiting insurer response', 'menunggu respon penanggung')}
            tone={pending > 0 ? 'warn' : 'default'}
            icon={Clock}
            onClick={() => onNavigate('submissions')}
          />
          <B2BKpi
            label={t('Open Quotes', 'Penawaran Aktif')}
            value={quoted}
            hint={t('awaiting your decision', 'menunggu keputusan Anda')}
            tone={quoted > 0 ? 'accent' : 'default'}
            icon={FileCheck}
            onClick={() => onNavigate('quotes')}
          />
          <B2BKpi
            label={t('Policies Issued', 'Polis Terbit')}
            value={accepted + issuedBatchCount}
            hint={t('this period', 'periode berjalan')}
            tone="success"
            icon={TrendingUp}
            onClick={() => onNavigate('documents')}
          />
          <B2BKpi
            label={t('Fleet Units', 'Unit Armada')}
            value={batchTotalUnits}
            hint={t(
              `across ${bulkBatches.length} ${bulkBatches.length === 1 ? 'batch' : 'batches'}`,
              `di ${bulkBatches.length} batch`,
            )}
            tone="jade"
            icon={Layers}
            onClick={() => onNavigateBulk?.('batches')}
          />
        </div>
      )}

      {/* ── Tables + side panel row (8:4 Fleet Command grid) ───────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6 items-start">
        <div className="lg:col-span-2 space-y-5">
          {(loading || bulkBatches.length > 0) && (
            <B2BGlass className="p-5 sm:p-6">
              <B2BSectionHeader
                title={t('Fleet Batches', 'Batch Armada')}
                subtitle={t(
                  `${batchOpen} open · ${formatIDR(batchPaidAmount)} paid`,
                  `${batchOpen} aktif · ${formatIDR(batchPaidAmount)} lunas`,
                )}
                action={
                  <button
                    type="button"
                    onClick={() => onNavigateBulk?.('batches')}
                    className="text-2xs font-bold text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 flex items-center gap-1 transition-colors"
                  >
                    {t('View all', 'Lihat semua')} <ArrowRight size={11} />
                  </button>
                }
              />
              <B2BTable
                columns={batchColumns}
                rows={recentBatches}
                onRowClick={() => onNavigateBulk?.('batches')}
                loading={loading}
              />
            </B2BGlass>
          )}

          <B2BGlass className="p-5 sm:p-6">
            <B2BSectionHeader
              title={t('Recent Submissions', 'Pengajuan Terbaru')}
              subtitle={t(`${submissions.length} total`, `${submissions.length} total`)}
              action={
                submissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('submissions')}
                    className="text-2xs font-bold text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 flex items-center gap-1 transition-colors"
                  >
                    {t('View all', 'Lihat semua')} <ArrowRight size={11} />
                  </button>
                )
              }
            />
            <B2BTable
              columns={subColumns}
              rows={recentSubs}
              onRowClick={() => onNavigate('submissions')}
              loading={loading}
              empty={t('No submissions yet. Create your first one above.',
                       'Belum ada pengajuan. Buat yang pertama di atas.')}
            />
          </B2BGlass>
        </div>

        <div className="space-y-4">
          {/* Open quotes callout — brand-green when active, plain glass when idle. */}
          <B2BGlass strong className={`p-5 ${openQuotes.length > 0 ? 'dt-quotes-active' : ''}`}>
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <span className="dt-tone-forest dt-tile !w-8 !h-8 !rounded-[10px]">
                  <FileCheck size={15} strokeWidth={2.3} aria-hidden />
                </span>
                <h3 className="text-sm font-black text-neutral-900 dark:text-neutral-50">
                  {t('Open Quotes', 'Penawaran Aktif')}
                </h3>
              </div>
              {openQuotes.length > 0 && <B2BPill tone="accent">{openQuotes.length}</B2BPill>}
            </div>
            {loading ? (
              <div className="space-y-2.5 b2b-stagger">
                <div className="flex items-center gap-3 py-2 px-3">
                  <div className="flex-1">
                    <B2BSkeleton width="60%" height={12} />
                    <B2BSkeleton width="40%" height={10} className="mt-1.5" />
                  </div>
                  <B2BSkeleton width={70} height={14} />
                </div>
                <div className="flex items-center gap-3 py-2 px-3">
                  <div className="flex-1">
                    <B2BSkeleton width="70%" height={12} />
                    <B2BSkeleton width="35%" height={10} className="mt-1.5" />
                  </div>
                  <B2BSkeleton width={70} height={14} />
                </div>
              </div>
            ) : openQuotes.length === 0 ? (
              <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-relaxed">
                {t('No open quotes. Submit a request and insurers will respond here.',
                   'Belum ada penawaran aktif. Ajukan permintaan dan penanggung akan membalas di sini.')}
              </p>
            ) : (
              <>
                <div className="space-y-2 mb-3">
                  {openQuotes.map(q => (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => onNavigate('quotes')}
                      className="w-full text-left flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl hover:bg-white/60 dark:hover:bg-neutral-800/60 transition-[background-color,transform] active:scale-[0.985]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-neutral-900 dark:text-neutral-50 truncate">{q.insurer_name ?? t('Insurer', 'Penanggung')}</div>
                        <div className="text-2xs text-neutral-500 dark:text-neutral-400 truncate">{fmtDate(q.created_at, lang)}</div>
                      </div>
                      <span className="dt-num text-sm font-bold text-emerald-800 dark:text-emerald-300 flex-shrink-0">
                        {formatIDR(q.premium_amount ?? 0)}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('quotes')}
                  className="w-full text-2xs font-bold text-emerald-700 hover:text-emerald-900 dark:text-emerald-400 flex items-center justify-center gap-1 py-1 transition-colors"
                >
                  {t('Review all quotes', 'Tinjau semua penawaran')} <ArrowRight size={11} />
                </button>
              </>
            )}
          </B2BGlass>

          {/* Pathy launcher */}
          {onPathyOpen && (
            <motion.button
              type="button"
              onClick={onPathyOpen}
              whileHover={reduce ? undefined : { y: -2 }}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className="w-full text-left p-5 rounded-2xl transition-shadow"
              style={{
                background: 'var(--dt-band)',
                boxShadow: '0 16px 32px -18px rgba(11,58,29,0.6)',
              }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.15)' }}>
                  <MessageSquare size={15} className="text-white" strokeWidth={2.2} />
                </div>
                <div>
                  <div className="text-xs font-semibold text-white">Pathy AI</div>
                  <div className="text-2xs font-medium text-emerald-200/85">Asisten Armada</div>
                </div>
              </div>
              <p className="text-xs text-white/75 leading-relaxed">
                {t('Ask Pathy to analyze a fleet Excel, compute premiums per row, or help structure a submission.',
                   'Minta Pathy menganalisis Excel armada, hitung premi per baris, atau susun pengajuan.')}
              </p>
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
};

export default B2BDashboard;
