import React, { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { AlertTriangle, CheckCircle, ChevronDown, Coins, FileText, Info, Sparkles, XCircle, Star } from 'lucide-react';
import type { SpInsurerProduct } from '../../../services/dbTypes';
import type { UwEvaluation } from '../../../supabase/functions/_shared/underwriting';
import type { LoadedBreakdown } from '../../../services/purchaseEligibility';
import { premiumBase } from '../../../supabase/functions/_shared/agentEarnings';
import { InsurerLogo, INSURER_BRANDS } from '../../shared/InsurerLogos';
import { FlowCardSkeleton } from '../../shared/StepFlowShell';
import { formatIDR } from '../../car-wizard/WizardUI';

/** 0.25 → "25%", 0.125 → "12,5%" (desimal koma, tanpa nol berlebih). */
const fmtPct = (rate: number) =>
  `${(Math.round(rate * 1000) / 10).toLocaleString('id-ID', { maximumFractionDigits: 1 })}%`;

export interface InsurerChoiceRow {
  product: SpInsurerProduct;
  evaluation: UwEvaluation;
  breakdown: LoadedBreakdown | null;
}

interface Props {
  rows: InsurerChoiceRow[];
  loading: boolean;
  error: boolean;
  selectedId: string | null;
  onSelect: (product: SpInsurerProduct) => void;
  onRetry: () => void;
  contextLabel: string;
  /** v2.22.1 — tarif koin tier agen (0..1). Koin tidak lagi per produk asuransi. */
  tierCoinRate?: number;
}

const DECISION_UI: Record<UwEvaluation['decision'], { label: string; cls: string; icon: React.ReactNode }> = {
  ACCEPT: {
    label: 'Memenuhi syarat',
    cls: 'bg-brand-50 text-brand-700 ring-brand-600/20 dark:bg-brand-500/15 dark:text-brand-300',
    icon: <CheckCircle size={12} />,
  },
  REFER: {
    label: 'Perlu review underwriter',
    cls: 'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-500/15 dark:text-amber-300',
    icon: <AlertTriangle size={12} />,
  },
  DECLINE: {
    label: 'Tidak memenuhi syarat',
    cls: 'bg-slate-100 text-slate-600 ring-slate-400/30 dark:bg-white/10 dark:text-slate-300',
    icon: <XCircle size={12} />,
  },
};

const LogoTile: React.FC<{ p: SpInsurerProduct; muted: boolean }> = ({ p, muted }) => (
  <span
    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-slate-100 bg-white p-1.5 shadow-xs dark:border-white/10 ${muted ? 'grayscale opacity-70' : ''}`}
    style={{ background: INSURER_BRANDS[p.insurer_code ?? '']?.bg ?? undefined }}
  >
    {p.insurer_logo_url ? (
      <img loading="lazy" src={p.insurer_logo_url} alt={p.insurer_name ?? p.insurer_code ?? 'Logo asuransi'} className="h-full w-full object-contain" />
    ) : (
      <InsurerLogo id={p.insurer_code ?? p.id} size={28} />
    )}
  </span>
);

const TermsPanel: React.FC<{ p: SpInsurerProduct }> = ({ p }) => {
  const rules = p.uw_rules;
  if (!rules) return null;
  const deductibles = rules.deductibles ?? [];
  const exclusions = rules.exclusions ?? [];
  return (
    <div className="space-y-3 pt-3 text-left">
      {deductibles.length > 0 && (
        <div>
          <p className="mb-1.5 text-2xs font-bold uppercase tracking-wide text-slate-500">Risiko sendiri</p>
          <dl className="divide-y divide-slate-100 rounded-xl border border-slate-100 bg-white/70 dark:divide-white/5 dark:border-white/10 dark:bg-white/[0.02]">
            {deductibles.map(d => (
              <div key={d.label} className="flex items-start justify-between gap-3 px-3 py-1.5">
                <dt className="text-2xs text-slate-600 dark:text-slate-300">{d.label}</dt>
                <dd className="text-right text-2xs font-semibold text-slate-800 dark:text-slate-100">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {exclusions.length > 0 && (
        <div>
          <p className="mb-1.5 text-2xs font-bold uppercase tracking-wide text-slate-500">Tidak dijamin</p>
          <ul className="space-y-1">
            {exclusions.map(x => (
              <li key={x} className="flex gap-1.5 text-2xs leading-snug text-slate-600 dark:text-slate-300">
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-slate-400" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
      {rules.source && <p className="text-2xs text-slate-400">Sumber: {rules.source}</p>}
    </div>
  );
};

const InsurerChoiceList: React.FC<Props> = ({ rows, loading, error, selectedId, onSelect, onRetry, contextLabel, tierCoinRate = 0 }) => {
  const reduceMotion = useReducedMotion();
  const [openTerms, setOpenTerms] = useState<string | null>(null);
  const eligible = rows.filter(r => r.evaluation.decision !== 'DECLINE').length;

  if (loading) {
    return (
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-2xs font-semibold text-brand-700 dark:text-brand-300">
          <Sparkles size={13} className="animate-pulse" />
          Mencocokkan kendaraan dengan syarat tiap asuransi…
        </p>
        <FlowCardSkeleton count={4} columns={2} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Daftar asuransi gagal dimuat</p>
        <p className="text-2xs leading-relaxed text-amber-700 dark:text-amber-200">Periksa koneksi lalu coba lagi.</p>
        <button type="button" onClick={onRetry} className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-bold text-white">
          Coba lagi
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="space-y-1 rounded-[20px] border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Belum ada asuransi untuk jaminan ini</p>
        <p className="text-2xs leading-relaxed text-amber-700 dark:text-amber-200">
          Belum ada produk aktif untuk {contextLabel}. Ganti jenis jaminan di langkah Kendaraan, atau aktifkan produk di Admin → Asuransi.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-slate-600 dark:text-slate-300">
          <span className="ag-num font-bold text-slate-900 dark:text-white">{eligible}</span> dari{' '}
          <span className="ag-num font-bold text-slate-900 dark:text-white">{rows.length}</span> asuransi bisa dibeli untuk {contextLabel}.
        </p>
      </div>

      <motion.ul
        className="grid grid-cols-1 gap-3 sm:grid-cols-2"
        initial={reduceMotion ? undefined : 'hidden'}
        animate={reduceMotion ? undefined : 'show'}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
      >
        {rows.map(({ product: p, evaluation: ev, breakdown }) => {
          const selected = selectedId === p.id;
          const declined = ev.decision === 'DECLINE';
          const ui = DECISION_UI[ev.decision];
          const estimatedTotal = breakdown ? breakdown.total + (p.policy_cost ?? 0) + (p.stamp_duty ?? 10_000) : null;
          // v2.28.0 — perkiraan komisi & koin dari premi saja (premi pokok + perluasan).
          const premBase = breakdown ? premiumBase(breakdown) : 0;
          const estCoins = breakdown ? Math.floor(premBase * tierCoinRate / 1000) : null;
          const estComm = breakdown ? Math.round(premBase * p.base_commission_rate) : null;
          const blocking = ev.findings.filter(f => f.severity !== 'INFO');
          const notes = ev.findings.filter(f => f.severity === 'INFO');
          const termsOpen = openTerms === p.id;
          return (
            <motion.li
              key={p.id}
              variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } } }}
              layout={!reduceMotion}
              className={`relative overflow-hidden rounded-[20px] border backdrop-blur-xl transition-shadow duration-300 ${
                selected
                  ? 'border-brand-500 bg-white/90 shadow-[0_12px_32px_-14px_rgb(var(--spc-brand-700)/0.45)] ring-2 ring-brand-500/25 dark:bg-brand-500/10'
                  : declined
                    ? 'border-slate-200/70 bg-white/60 dark:border-white/5 dark:bg-white/[0.02]'
                    : 'border-white/70 bg-white/80 shadow-[0_10px_30px_-18px_rgb(var(--spc-brand-900)/0.35)] hover:shadow-[0_16px_36px_-16px_rgb(var(--spc-brand-700)/0.4)] dark:border-white/10 dark:bg-white/[0.04]'
              }`}
            >
              {!declined && (
                <span aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-gradient-to-br from-brand-300/30 to-transparent blur-2xl" />
              )}
              <button
                type="button"
                aria-pressed={selected}
                disabled={declined}
                onClick={() => onSelect(p)}
                className="relative w-full p-4 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500 disabled:cursor-not-allowed"
              >
                <div className="flex items-start gap-3">
                  <LogoTile p={p} muted={declined} />
                  <div className="min-w-0 flex-1">
                    <p className={`font-sora truncate text-sm font-bold ${declined ? 'text-slate-500' : 'text-slate-900 dark:text-white'}`}>
                      {p.insurer_name ?? p.insurer_code}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-bold ring-1 ring-inset ${ui.cls}`}>
                        {ui.icon} {ui.label}
                      </span>
                      {/* Tanpa rating, bintang dan tanda pisah hanya menambah gangguan. */}
                      {(p.rating || (p as { is_recommended?: boolean }).is_recommended === true) && (
                        <span className="inline-flex items-center gap-1 text-2xs text-slate-500 dark:text-slate-400">
                          {p.rating ? (
                            <>
                              <Star size={11} className="fill-amber-400 text-amber-400" />
                              <span className="font-bold">{`${p.rating}/5`}</span>
                            </>
                          ) : null}
                          {(p as { is_recommended?: boolean }).is_recommended === true && (
                            <span className="text-brand-700 dark:text-brand-300">{p.rating ? '· ' : ''}Rekomendasi</span>
                          )}
                        </span>
                      )}
                    </div>
                  </div>
                  <AnimatePresence>
                    {selected && (
                      <motion.span
                        initial={reduceMotion ? undefined : { scale: 0.4, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        exit={reduceMotion ? undefined : { scale: 0.4, opacity: 0 }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-600 text-white shadow"
                      >
                        <CheckCircle size={16} />
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {declined ? (
                  <ul className="mt-3 space-y-1">
                    {blocking.map(f => (
                      <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-slate-600 dark:text-slate-300">
                        <XCircle size={12} className="mt-0.5 shrink-0 text-slate-400" />
                        {f.message}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <>
                    <div className="mt-3 flex items-end justify-between gap-2">
                      <div>
                        <p className="text-2xs text-slate-500">Estimasi premi</p>
                        <p className="ag-num font-sora text-lg font-bold text-slate-900 dark:text-white">
                          {estimatedTotal ? formatIDR(estimatedTotal) : '—'}
                        </p>
                      </div>
                      {estCoins !== null && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-2xs font-bold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                          <Coins size={11} /> <span className="ag-num">{estCoins.toLocaleString('id-ID')}</span> koin
                        </span>
                      )}
                    </div>
                    {breakdown && breakdown.loadingPct > 0 && (
                      <p className="mt-1 text-2xs text-amber-700 dark:text-amber-300">
                        Termasuk loading usia {breakdown.loadingPct}% (<span className="ag-num">{formatIDR(breakdown.loadingAmount)}</span>)
                      </p>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-slate-500 dark:text-slate-400">
                      {estComm !== null && <span>Komisi {fmtPct(p.base_commission_rate)} · <span className="ag-num">{formatIDR(estComm)}</span></span>}
                      <span>Maks. diskon {fmtPct(Math.max(0, Math.min(p.max_discount_rate ?? 0, Math.min(0.25, p.base_commission_rate ?? 0))))}</span>
                    </div>
                    {(blocking.length > 0 || notes.length > 0) && (
                      <ul className="mt-2.5 space-y-1">
                        {[...blocking, ...notes].map(f => (
                          <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-slate-600 dark:text-slate-300">
                            {f.severity === 'REFER'
                              ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-500" />
                              : <Info size={12} className="mt-0.5 shrink-0 text-brand-500" />}
                            {f.message}
                          </li>
                        ))}
                      </ul>
                    )}
                  </>
                )}
              </button>

              {p.uw_rules && (p.uw_rules.deductibles?.length || p.uw_rules.exclusions?.length) ? (
                <div className="relative border-t border-slate-100 px-4 pb-3 dark:border-white/5">
                  <button
                    type="button"
                    aria-expanded={termsOpen}
                    onClick={() => setOpenTerms(termsOpen ? null : p.id)}
                    className="flex w-full items-center justify-between gap-2 pt-2.5 text-2xs font-bold text-brand-700 focus:outline-none focus-visible:underline dark:text-brand-300"
                  >
                    <span className="inline-flex items-center gap-1"><FileText size={12} /> Risiko sendiri & pengecualian</span>
                    <ChevronDown size={14} className={`transition-transform duration-200 ${termsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <AnimatePresence initial={false}>
                    {termsOpen && (
                      <motion.div
                        initial={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                        transition={{ duration: 0.22 }}
                        className="overflow-hidden"
                      >
                        <TermsPanel p={p} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : null}
            </motion.li>
          );
        })}
      </motion.ul>
    </div>
  );
};

export default InsurerChoiceList;
