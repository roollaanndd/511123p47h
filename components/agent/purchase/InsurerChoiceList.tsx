import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { AlertTriangle, CheckCircle, ChevronDown, Coins, FileText, Info, Loader2, XCircle, Star, ShieldCheck } from 'lucide-react';
import type { SpInsurerProduct } from '../../../services/dbTypes';
import type { UwEvaluation } from '../../../supabase/functions/_shared/underwriting';
import type { LoadedBreakdown } from '../../../services/purchaseEligibility';
import { applyInsurerFees } from '../../../services/insurerFees';
import { AGENT_APPLICATION_FEE } from '../../../services/agentFees';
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

type SortMode = 'recommended' | 'cheapest' | 'commission';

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
    cls: 'bg-neutral-100 text-neutral-600 ring-neutral-400/30 dark:bg-white/10 dark:text-neutral-300',
    icon: <XCircle size={12} />,
  },
};

const LogoTile: React.FC<{ p: SpInsurerProduct; muted: boolean }> = ({ p, muted }) => (
  <span
    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-neutral-200/80 bg-white p-1.5 shadow-xs dark:border-white/10 ${muted ? 'grayscale opacity-70' : ''}`}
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
          <p className="mb-1.5 text-2xs font-semibold text-neutral-600 dark:text-neutral-300">Risiko sendiri (OR)</p>
          <dl className="divide-y divide-neutral-100 rounded-xl border border-neutral-200/70 bg-neutral-50/70 dark:divide-white/5 dark:border-white/10 dark:bg-white/[0.02]">
            {deductibles.map(d => (
              <div key={d.label} className="flex items-start justify-between gap-3 px-3 py-1.5">
                <dt className="text-2xs text-neutral-600 dark:text-neutral-300">{d.label}</dt>
                <dd className="text-right text-2xs font-semibold text-neutral-900 dark:text-neutral-100">{d.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {exclusions.length > 0 && (
        <div>
          <p className="mb-1.5 text-2xs font-semibold text-neutral-600 dark:text-neutral-300">Tidak dijamin</p>
          <ul className="space-y-1">
            {exclusions.map(x => (
              <li key={x} className="flex gap-1.5 text-2xs leading-snug text-neutral-600 dark:text-neutral-300">
                <span aria-hidden className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-neutral-400" />
                {x}
              </li>
            ))}
          </ul>
        </div>
      )}
      {rules.source && <p className="text-2xs text-neutral-500 dark:text-neutral-400">Sumber: {rules.source}</p>}
    </div>
  );
};

/**
 * Total bayar satu tahun, sama dengan bilah bawah wizard dan tagihan server:
 * breakdown.total sudah memuat biaya polis dan materai bawaan, jadi biaya
 * asuransi MENGGANTIKAN keduanya (applyInsurerFees), bukan ditambahkan lagi.
 */
const rowTotal = (r: InsurerChoiceRow): number | null =>
  r.breakdown ? applyInsurerFees(r.breakdown, r.product).total + AGENT_APPLICATION_FEE : null;

const estimatedRowTotal = (r: InsurerChoiceRow): number => rowTotal(r) ?? Number.MAX_SAFE_INTEGER;

const estimatedRowComm = (r: InsurerChoiceRow): number =>
  r.breakdown ? Math.round(premiumBase(r.breakdown) * r.product.base_commission_rate) : 0;

const InsurerChoiceList: React.FC<Props> = ({ rows, loading, error, selectedId, onSelect, onRetry, contextLabel, tierCoinRate = 0 }) => {
  const reduceMotion = useReducedMotion();
  const [openTerms, setOpenTerms] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('recommended');
  const [showDeclined, setShowDeclined] = useState(false);

  const eligibleRows = useMemo(() => {
    const base = rows.filter(r => r.evaluation.decision !== 'DECLINE');
    if (sortMode === 'cheapest') {
      return [...base].sort((a, b) => estimatedRowTotal(a) - estimatedRowTotal(b));
    }
    if (sortMode === 'commission') {
      return [...base].sort((a, b) => estimatedRowComm(b) - estimatedRowComm(a));
    }
    return base;
  }, [rows, sortMode]);

  const declinedRows = useMemo(
    () => rows.filter(r => r.evaluation.decision === 'DECLINE'),
    [rows],
  );

  if (loading) {
    return (
      <div className="space-y-2.5">
        <p className="flex items-center gap-1.5 text-xs font-semibold text-brand-700 dark:text-brand-300">
          <Loader2 size={14} className="animate-spin" />
          Mencocokkan kendaraan dengan syarat underwriting tiap asuransi…
        </p>
        <FlowCardSkeleton count={4} columns={2} />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Daftar asuransi gagal dimuat</p>
        <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-200">Periksa koneksi lalu coba lagi.</p>
        <button type="button" onClick={onRetry} className="rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white">
          Coba lagi
        </button>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="space-y-1 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 dark:border-amber-900/40 dark:bg-amber-950/20">
        <p className="text-sm font-bold text-amber-800 dark:text-amber-300">Belum ada asuransi untuk jaminan ini</p>
        <p className="text-xs leading-relaxed text-amber-700 dark:text-amber-200">
          Belum ada produk aktif untuk {contextLabel}. Ganti jenis jaminan di langkah Kendaraan, atau aktifkan produk di Admin → Asuransi.
        </p>
      </div>
    );
  }

  const renderCard = (row: InsurerChoiceRow) => {
    const { product: p, evaluation: ev, breakdown } = row;
    const selected = selectedId === p.id;
    const declined = ev.decision === 'DECLINE';
    const ui = DECISION_UI[ev.decision];
    const estimatedTotal = rowTotal(row);
    // v2.29.0 — perkiraan komisi & koin dari premi saja (premi pokok + perluasan).
    const premBase = breakdown ? premiumBase(breakdown) : 0;
    const estCoins = breakdown ? Math.floor(premBase * tierCoinRate / 1000) : null;
    const estComm = breakdown ? Math.round(premBase * p.base_commission_rate) : null;
    const blocking = ev.findings.filter(f => f.severity !== 'INFO');
    const notes = ev.findings.filter(f => f.severity === 'INFO');
    const termsOpen = openTerms === p.id;
    return (
      <motion.li
        key={p.id}
        variants={reduceMotion ? undefined : { hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] } } }}
        layout={!reduceMotion}
        className={`relative overflow-hidden rounded-2xl border transition-[border-color,box-shadow] duration-200 ${
          selected
            ? 'border-brand-600 bg-emerald-50/40 shadow-sm ring-2 ring-brand-600/20 dark:bg-brand-500/10'
            : declined
              ? 'border-neutral-200/70 bg-neutral-50/70 dark:border-white/5 dark:bg-white/[0.02]'
              : 'border-neutral-200/80 bg-white shadow-xs hover:border-brand-400 hover:shadow-sm dark:border-white/10 dark:bg-white/[0.04]'
        }`}
      >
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
              <p className={`font-sora truncate text-sm font-bold ${declined ? 'text-neutral-500' : 'text-neutral-900 dark:text-white'}`}>
                {p.insurer_name ?? p.insurer_code}
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-2xs font-semibold ring-1 ring-inset ${ui.cls}`}>
                  {ui.icon} {ui.label}
                </span>
                {!declined && ev.survey === 'NON_SURVEY' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-500/15 px-2 py-0.5 text-2xs font-semibold text-brand-700 dark:text-brand-300 ring-1 ring-inset ring-brand-600/20">
                    <ShieldCheck size={11} /> Bebas survei foto
                  </span>
                )}
                {(p.rating || (p as { is_recommended?: boolean }).is_recommended === true) && (
                  <span className="inline-flex items-center gap-1 text-2xs text-neutral-500 dark:text-neutral-400">
                    {p.rating ? (
                      <>
                        <Star size={11} className="fill-amber-400 text-amber-400" />
                        <span className="font-semibold tabular-nums">{`${p.rating}/5`}</span>
                      </>
                    ) : null}
                    {(p as { is_recommended?: boolean }).is_recommended === true && (
                      <span className="text-brand-700 dark:text-brand-300 font-medium">{p.rating ? '· ' : ''}Rekomendasi</span>
                    )}
                  </span>
                )}
              </div>
            </div>
            <AnimatePresence>
              {selected && (
                <motion.span
                  initial={reduceMotion ? undefined : { scale: 0.5, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={reduceMotion ? undefined : { scale: 0.5, opacity: 0 }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-700 text-white shadow-xs"
                >
                  <CheckCircle size={15} />
                </motion.span>
              )}
            </AnimatePresence>
          </div>

          {!declined && (p.insurer_description || (p.insurer_highlight_bullets && p.insurer_highlight_bullets.length > 0)) && (
            <div className="mt-2.5 pt-2.5 border-t border-neutral-100 dark:border-white/10 space-y-1.5">
              {p.insurer_description && (
                <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-relaxed line-clamp-2">
                  {p.insurer_description}
                </p>
              )}
              {Array.isArray(p.insurer_highlight_bullets) && p.insurer_highlight_bullets.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {p.insurer_highlight_bullets.slice(0, 2).map((b, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 rounded-lg bg-neutral-100/90 dark:bg-white/[0.06] px-2 py-0.5 text-2xs font-medium text-neutral-700 dark:text-neutral-200"
                    >
                      <CheckCircle size={10} className="text-brand-700 dark:text-emerald-400 shrink-0" />
                      <span className="truncate max-w-[180px]">{b}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {declined ? (
            <ul className="mt-3 space-y-1">
              {blocking.map(f => (
                <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-neutral-600 dark:text-neutral-300">
                  <XCircle size={12} className="mt-0.5 shrink-0 text-neutral-400" />
                  {f.message}
                </li>
              ))}
            </ul>
          ) : (
            <>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-2xs text-neutral-500 dark:text-neutral-400">Total bayar per tahun</p>
                  <p className="ag-num font-sora text-lg font-bold tabular-nums text-neutral-900 dark:text-white">
                    {estimatedTotal ? formatIDR(estimatedTotal) : '—'}
                  </p>
                  <p className="text-2xs text-neutral-500 dark:text-neutral-400">Sudah termasuk biaya polis, materai dan biaya aplikasi</p>
                </div>
                {estCoins !== null && (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-amber-50 px-2 py-1 text-2xs font-semibold text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">
                    <Coins size={11} /> <span className="ag-num tabular-nums">{estCoins.toLocaleString('id-ID')}</span> koin
                  </span>
                )}
              </div>
              {breakdown && breakdown.loadingPct > 0 && (
                <p className="mt-1 text-2xs text-amber-700 dark:text-amber-300">
                  Termasuk loading usia {breakdown.loadingPct}% (<span className="ag-num tabular-nums">{formatIDR(breakdown.loadingAmount)}</span>)
                </p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-2xs text-neutral-500 dark:text-neutral-400">
                {estComm !== null && (
                  <span>
                    Komisi <strong className="font-semibold text-neutral-700 dark:text-neutral-200">{fmtPct(p.base_commission_rate)}</strong> · <span className="ag-num tabular-nums">{formatIDR(estComm)}</span>
                  </span>
                )}
                <span>Maks. diskon {fmtPct(Math.max(0, Math.min(p.max_discount_rate ?? 0, Math.min(0.25, p.base_commission_rate ?? 0))))}</span>
              </div>
              {(blocking.length > 0 || notes.length > 0) && (
                <ul className="mt-2.5 space-y-1">
                  {[...blocking, ...notes].map(f => (
                    <li key={f.code + f.message} className="flex gap-1.5 text-2xs leading-snug text-neutral-600 dark:text-neutral-300">
                      {f.severity === 'REFER'
                        ? <AlertTriangle size={12} className="mt-0.5 shrink-0 text-amber-500" />
                        : <Info size={12} className="mt-0.5 shrink-0 text-brand-600" />}
                      {f.message}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </button>

        {p.uw_rules && (p.uw_rules.deductibles?.length || p.uw_rules.exclusions?.length) ? (
          <div className="relative border-t border-neutral-100 px-4 pb-3 dark:border-white/5">
            <button
              type="button"
              aria-expanded={termsOpen}
              onClick={() => setOpenTerms(termsOpen ? null : p.id)}
              className="flex w-full items-center justify-between gap-2 pt-2.5 text-2xs font-semibold text-brand-700 focus:outline-none focus-visible:underline dark:text-brand-300"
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
                  transition={{ duration: 0.2 }}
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
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-neutral-600 dark:text-neutral-300">
          <span className="ag-num font-bold tabular-nums text-neutral-900 dark:text-white">{eligibleRows.length}</span> dari{' '}
          <span className="ag-num font-bold tabular-nums text-neutral-900 dark:text-white">{rows.length}</span> asuransi bisa dibeli untuk {contextLabel}.
        </p>

        {eligibleRows.length >= 2 && (
          <div className="flex items-center gap-1" role="group" aria-label="Urutkan daftar asuransi">
            {([
              { id: 'recommended', label: 'Rekomendasi' },
              { id: 'cheapest', label: 'Premi termurah' },
              { id: 'commission', label: 'Komisi tertinggi' },
            ] as const).map(opt => {
              const active = sortMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSortMode(opt.id)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-emerald-700 text-white dark:bg-emerald-400 dark:text-neutral-950'
                      : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200/70 dark:bg-white/10 dark:text-neutral-300'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {eligibleRows.length > 0 ? (
        <motion.ul
          className="grid grid-cols-1 gap-3 sm:grid-cols-2"
          initial={reduceMotion ? undefined : 'hidden'}
          animate={reduceMotion ? undefined : 'show'}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.04 } } }}
        >
          {eligibleRows.map(renderCard)}
        </motion.ul>
      ) : (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-500/30 dark:bg-amber-950/20">
          <p className="text-sm font-bold text-amber-900 dark:text-amber-200">
            Belum ada asuransi yang memenuhi syarat untuk profil kendaraan ini
          </p>
          <p className="mt-1 text-xs text-amber-800 dark:text-amber-300">
            Periksa alasan penolakan di bawah, atau ubah jaminan (mis. TLO) / profil risiko di langkah Kendaraan.
          </p>
        </div>
      )}

      {/* Declined insurers — tetap transparan (OJK), tapi dilipat bila masih ada pilihan layak */}
      {declinedRows.length > 0 && (
        <div className="rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.02] overflow-hidden">
          <button
            type="button"
            aria-expanded={showDeclined || eligibleRows.length === 0}
            onClick={() => setShowDeclined(v => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left text-xs font-semibold text-neutral-600 dark:text-neutral-300 hover:bg-neutral-100/70 dark:hover:bg-white/5 transition-colors"
          >
            <span className="inline-flex items-center gap-1.5">
              <XCircle size={13} className="text-neutral-400 shrink-0" />
              <span>{declinedRows.length} asuransi tidak memenuhi syarat (lihat alasan)</span>
            </span>
            <ChevronDown
              size={14}
              className={`text-neutral-400 shrink-0 transition-transform duration-200 ${(showDeclined || eligibleRows.length === 0) ? 'rotate-180' : ''}`}
            />
          </button>
          <AnimatePresence initial={false}>
            {(showDeclined || eligibleRows.length === 0) && (
              <motion.div
                initial={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="overflow-hidden"
              >
                <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 p-3 pt-1 border-t border-neutral-200/60 dark:border-white/5">
                  {declinedRows.map(renderCard)}
                </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};

export default InsurerChoiceList;
