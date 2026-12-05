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

import React from 'react';
import {
  FileCheck, FilePlus, Layers, Upload, Sparkles, ArrowRight, Clock,
  TrendingUp, AlertTriangle, Car, CreditCard, BellRing, Calculator,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Language } from '../../types';
import type { SpB2BSubmission, SpB2BQuote, SpB2BBatch } from '../../services/supabaseService';
import { formatIDR } from '../car-wizard/WizardUI';
import {
  B2BGlass, B2BKpi, B2BPill, B2BSectionHeader, B2BTable, B2BButton,
  B2BKpiSkeleton, B2BSkeleton,
  type B2BColumn, type B2BPillTone,
} from './dashboard/ui';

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
}

const STATUS_PILL: Record<string, { tone: B2BPillTone; id: string; en: string }> = {
  SUBMITTED: { tone: 'warn',    id: 'Menunggu',       en: 'Awaiting' },
  REVIEWING: { tone: 'info',    id: 'Dikaji',         en: 'Reviewing' },
  QUOTED:    { tone: 'accent',  id: 'Ada Penawaran',  en: 'Quoted' },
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

// Helper: format count with proper singular/plural in both languages
const formatCount = (
  count: number,
  enSingle: string,
  enPlural: string,
  idSingle: string,
  idPlural: string,
): string => {
  const en = count === 1 ? `${count} ${enSingle}` : `${count} ${enPlural}`;
  const id = count === 1 ? `${count} ${idSingle}` : `${count} ${idPlural}`;
  return { en, id };
};

const B2BDashboard: React.FC<Props> = ({
  client, submissions, quotes, bulkBatches, onNavigate, onNavigateBulk,
  onPathyOpen, companyByClient, lang, loading = false, loadError, loadErrorDetail, onRetry,
}) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const reduce = useReducedMotion();
  const companyName = client?.company_name ?? client?.name ?? 'Perusahaan';

  const pending          = submissions.filter(s => s.status === 'SUBMITTED' || s.status === 'REVIEWING').length;
  const quoted           = quotes.filter(q => q.status === 'PENDING').length;
  const accepted         = quotes.filter(q => q.status === 'ACCEPTED').length;
  const invoicedBatches  = bulkBatches.filter(b => b.status === 'INVOICED');
  const submittedBatches = bulkBatches.filter(b => b.status === 'SUBMITTED');
  const batchOpen        = invoicedBatches.length + submittedBatches.length;
  const batchTotalUnits  = bulkBatches.reduce((s, b) => s + (b.item_count ?? 0), 0);
  const batchPaidAmount  = bulkBatches
    .filter(b => b.status === 'PAID' || b.status === 'ISSUED')
    .reduce((s, b) => s + (b.total_amount ?? 0), 0);

  const actionItems: Array<{ id: string; label: string; detail: string; tone: 'warn' | 'info' | 'accent'; target: string }> = [];
  if (invoicedBatches.length > 0) {
    const unpaidSum = invoicedBatches.reduce((s, b) => s + (b.total_amount ?? 0), 0);
    const count = invoicedBatches.length;
    const enText = count === 1 ? `${count} invoice awaiting payment` : `${count} invoices awaiting payment`;
    const idText = count === 1 ? `${count} tagihan menunggu pembayaran` : `${count} tagihan menunggu pembayaran`;
    actionItems.push({
      id: 'act-invoiced',
      label: t(enText, idText),
      detail: formatIDR(unpaidSum),
      tone: 'warn',
      target: 'batches:INVOICED',
    });
  }
  if (quoted > 0) {
    const count = quoted;
    const enText = count === 1 ? `${count} quote ready for review` : `${count} quotes ready for review`;
    const idText = count === 1 ? `${count} penawaran menunggu keputusan` : `${count} penawaran menunggu keputusan`;
    actionItems.push({
      id: 'act-quotes',
      label: t(enText, idText),
      detail: t('Compare & decide', 'Bandingkan & putuskan'),
      tone: 'accent',
      target: 'quotes',
    });
  }
  if (submittedBatches.length > 0) {
    const count = submittedBatches.length;
    const enText = count === 1 ? `${count} batch ready for invoice` : `${count} batches ready for invoice`;
    const idText = count === 1 ? `${count} batch siap dibuatkan tagihan` : `${count} batch siap dibuatkan tagihan`;
    actionItems.push({
      id: 'act-submitted',
      label: t(enText, idText),
      detail: t('Create invoice to proceed', 'Buat tagihan untuk lanjut'),
      tone: 'info',
      target: 'batches:SUBMITTED',
    });
  }

  const recentSubs = submissions.slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);
  const recentBatches = bulkBatches.slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 5);
  const openQuotes = quotes
    .filter(q => q.status === 'PENDING')
    .slice()
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .slice(0, 3);

  const subColumns: B2BColumn<SpB2BSubmission>[] = [
    {
      key: 'company', header: t('Company', 'Perusahaan'),
      render: (s) => (
        <div>
          <div className="font-bold text-slate-900 truncate max-w-[180px]">{s.company_name}</div>
          <div className="text-2xs text-slate-500 mt-0.5">{PRODUCT_LABEL[s.product_type] ?? s.product_type}</div>
        </div>
      ),
    },
    {
      key: 'date', header: t('Submitted', 'Tgl Ajuan'), hideBelow: 'md',
      render: (s) => <span className="text-slate-500 tabular-nums">{fmtDate(s.created_at, lang)}</span>,
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (s) => {
        const m = STATUS_PILL[s.status] ?? { tone: 'neutral', id: s.status, en: s.status };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  const batchColumns: B2BColumn<SpB2BBatch>[] = [
    {
      key: 'batch', header: 'Batch',
      render: (b) => (
        <div>
          <div className="font-bold text-slate-900" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
            {b.batch_number}
          </div>
          {companyByClient?.[b.client_id] && (
            <div className="text-2xs text-slate-500 mt-0.5 truncate max-w-[160px]">
              {companyByClient[b.client_id]}
            </div>
          )}
        </div>
      ),
    },
    {
      key: 'units', header: 'Unit', align: 'right', hideBelow: 'md',
      render: (b) => <span className="font-bold text-slate-700 tabular-nums">{b.item_count ?? 0}</span>,
    },
    {
      key: 'amount', header: 'Nilai', align: 'right', hideBelow: 'md',
      render: (b) => (
        <span className="font-black text-emerald-700 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace', fontSize: 11 }}>
          {formatIDR(b.total_amount)}
        </span>
      ),
    },
    {
      key: 'status', header: 'Status', align: 'right',
      render: (b) => {
        const m = BATCH_STATUS_PILL[b.status] ?? { tone: 'neutral', id: b.status, en: b.status };
        return <B2BPill tone={m.tone}>{lang === Language.EN ? m.en : m.id}</B2BPill>;
      },
    },
  ];

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      {/* ── Hero glassmorphism — theme-aware OKLCH + multiply ambient glow ── */}
      <div className="relative overflow-hidden b2b-concentric-shell">
        <div aria-hidden className="absolute inset-0 pointer-events-none b2b-concentric-shell overflow-hidden">
          <div className="absolute inset-0" style={{
            background: 'var(--b2b-hero-bg, linear-gradient(135deg, #f8fafc 0%, #ffffff 55%, #eef2ff 100%))',
          }} />
          <div className="b2b-blend-ambient absolute -right-24 -top-24 w-80 h-80 rounded-full" style={{
            background: 'radial-gradient(circle at 60% 30%, var(--b2b-accent-soft, rgba(99,102,241,0.16)), transparent 65%)',
          }} />
        </div>
        <div
          className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 p-6 lg:p-8 b2b-concentric-shell transition-colors duration-200"
          style={{
            background: 'var(--b2b-hero-glass, linear-gradient(135deg, rgba(255,255,255,0.92) 0%, rgba(248,250,252,0.82) 100%))',
            backdropFilter: 'blur(18px) saturate(145%)',
            WebkitBackdropFilter: 'blur(18px) saturate(145%)',
            border: '1px solid var(--b2b-border-alpha, rgba(67,56,202,0.12))',
            boxShadow: 'var(--b2b-shadow-strong, 0 20px 60px -24px rgba(15, 23, 42, 0.14))',
          }}
        >
          <div className="relative min-w-0">
            <div className="flex items-center gap-2 mb-2">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-70 animate-ping" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-600" />
              </span>
              <span className="text-2xs font-black text-emerald-700 uppercase tracking-[0.2em]">
                {t('B2B Dashboard', 'Dashboard B2B')}
              </span>
            </div>
            <p className="text-xs font-bold text-slate-500">
              {t('Welcome back,', 'Selamat datang kembali,')}
            </p>
            <h1 className="mt-0.5 text-2xl lg:text-3xl font-black tracking-tight text-slate-900 break-words">
              {companyName}
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-xl">
              {t('Overview of your fleet policies, quotes, and bulk batches.',
                 'Ringkasan polis armada, penawaran, dan batch massal Anda.')}
            </p>
          </div>

          <div className="relative flex items-center gap-2 flex-wrap flex-shrink-0">
            <B2BButton variant="ghost" icon={Calculator} onClick={() => onNavigate('new-quote')}>
              {t('Calculator & Quote', 'Kalkulator & Penawaran')}
            </B2BButton>
            <B2BButton variant="primary" icon={Car} onClick={() => onNavigate('new-unit')}>
              {t('Unit Order', 'Order Unit')}
            </B2BButton>
            <B2BButton variant="success" icon={Upload} onClick={() => onNavigateBulk?.('new-bulk')}>
              {t('Bulk Import', 'Impor Massal')}
            </B2BButton>
            <B2BButton variant="ghost" icon={FilePlus} onClick={() => onNavigate('new-single')}>
              {t('Other Request', 'Pengajuan Lain')}
            </B2BButton>
          </div>
        </div>
      </div>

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
            {loadErrorDetail && (
              <p className="mt-1 text-2xs font-mono text-amber-700/80 break-words">
                Detail: {loadErrorDetail.slice(0, 180)}
              </p>
            )}
          </div>
          {onRetry && (
            <B2BButton variant="primary" onClick={onRetry} className="flex-shrink-0">
              {t('Retry', 'Coba lagi')}
            </B2BButton>
          )}
        </div>
      )}

      {/* ── Action Needed Strip — surfaces next high-priority steps ────── */}
      {!loading && actionItems.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 b2b-stagger">
          {actionItems.map((act) => (
            <motion.button
              key={act.id}
              type="button"
              onClick={() => onNavigate(act.target)}
              whileHover={reduce ? undefined : { y: -2 }}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className="group flex items-center gap-3 p-4 rounded-2xl text-left transition-all border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/60"
              style={{
                background: act.tone === 'warn'
                  ? 'rgba(245,158,11,0.09)'
                  : act.tone === 'accent'
                    ? 'rgba(79,70,229,0.08)'
                    : 'rgba(14,165,233,0.08)',
                borderColor: act.tone === 'warn'
                  ? 'rgba(245,158,11,0.3)'
                  : act.tone === 'accent'
                    ? 'rgba(79,70,229,0.28)'
                    : 'rgba(14,165,233,0.28)',
              }}
            >
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                act.tone === 'warn' ? 'bg-amber-100 text-amber-700' : act.tone === 'accent' ? 'bg-indigo-100 text-indigo-700' : 'bg-blue-100 text-blue-700'
              }`}>
                {act.tone === 'warn' ? <CreditCard size={15} /> : act.tone === 'accent' ? <BellRing size={15} /> : <Layers size={15} />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-black text-slate-900 truncate">{act.label}</p>
                <p className="text-2xs font-bold text-slate-600 mt-0.5 tabular-nums truncate">{act.detail}</p>
              </div>
              <ArrowRight size={14} className="text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-1 transition-all flex-shrink-0" />
            </motion.button>
          ))}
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
            label={t('Pending Review', 'Menunggu Review')}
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
            value={accepted + bulkBatches.filter(b => b.status === 'ISSUED').length}
            hint={t('this period', 'periode berjalan')}
            tone="success"
            icon={TrendingUp}
            onClick={() => onNavigate('documents')}
          />
          <B2BKpi
            label={t('Fleet Units', 'Unit Armada')}
            value={batchTotalUnits}
            hint={t(`across ${bulkBatches.length} batches`, `di ${bulkBatches.length} batch`)}
            tone="default"
            icon={Layers}
            onClick={() => onNavigateBulk?.('batches')}
          />
        </div>
      )}

      {/* ── Tables + side panel row ────────────────────────────────────── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 lg:gap-6">
        <div className="lg:col-span-2">
          <B2BGlass className="p-6">
            <B2BSectionHeader
              title={t('Recent Submissions', 'Pengajuan Terbaru')}
              subtitle={t(`${submissions.length} total`, `${submissions.length} total`)}
              action={
                submissions.length > 0 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('submissions')}
                    className="text-2xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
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
          {/* Open quotes callout */}
          <B2BGlass strong className="p-5"
            style={{
              background: openQuotes.length > 0
                ? 'linear-gradient(135deg, rgba(67,56,202,0.08), rgba(5,150,105,0.04))'
                : undefined,
              borderColor: openQuotes.length > 0 ? 'rgba(67,56,202,0.25)' : undefined,
            }}
          >
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-indigo-100 flex items-center justify-center">
                  <FileCheck size={13} className="text-indigo-600" strokeWidth={2.5} />
                </div>
                <h3 className="text-sm font-black text-slate-900">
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
              <p className="text-xs text-slate-500 leading-relaxed">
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
                      className="w-full text-left flex items-center justify-between gap-2 py-2.5 px-3 rounded-xl hover:bg-white/60 transition-all active:scale-[0.985]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate">{q.insurer_name ?? t('Insurer', 'Penanggung')}</div>
                        <div className="text-2xs text-slate-500 truncate">{fmtDate(q.created_at, lang)}</div>
                      </div>
                      <span className="text-xs font-black text-emerald-700 tabular-nums" style={{ fontFamily: '"JetBrains Mono",monospace' }}>
                        {formatIDR(q.premium_amount ?? 0)}
                      </span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('quotes')}
                  className="w-full text-2xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center justify-center gap-1 py-1 transition-colors"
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
              whileHover={reduce ? undefined : { y: -2, scale: 1.01 }}
              whileTap={reduce ? undefined : { scale: 0.98 }}
              className="w-full text-left p-5 rounded-2xl transition-shadow"
              style={{
                background: 'linear-gradient(135deg, #062f28 0%, #07563f 60%, #087a58 100%)',
                boxShadow: '0 12px 32px -16px rgba(5,150,105,0.55)',
              }}
            >
              <div className="flex items-center gap-3 mb-2">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: 'rgba(255,255,255,0.15)' }}>
                  <Sparkles size={14} className="text-white" strokeWidth={2.5} />
                </div>
                <div>
                  <div className="text-xs font-black text-white" style={{ letterSpacing: '-0.015em' }}>Pathy AI</div>
                  <div className="text-2xs font-bold text-emerald-200/85 uppercase tracking-widest">Asisten Armada</div>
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

      {/* ── Bulk batches full-width row (routes to 'batches', fixed!) ──── */}
      {bulkBatches.length > 0 && (
        <B2BGlass className="p-6">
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
                className="text-2xs font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 transition-colors"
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
    </div>
  );
};

export default B2BDashboard;
