// StepFlowShell.tsx — Shared single-screen stepper layout for Agent & B2B
// quoting, calculating, and buying flows.
//
// Design goals:
// - Keep every step comfortably within ~1 viewport height (compact top bar,
//   collapsible reference drawers, sticky bottom CTA bar with live premium).
// - Smooth horizontal transitions respecting prefers-reduced-motion.
// - Clickable completed step pills so users can jump back without losing state.
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Info, Check } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { GlassStepper } from './glass/GlassStepper';
import { GlassSkeletonCard } from './glass/GlassSkeleton';

/**
 * Shimmer loading skeleton for card grids (insurer picker, AI scoring, order submit).
 */
export const FlowCardSkeleton: React.FC<{ count?: number; columns?: 1 | 2 }> = ({
  count = 4,
  columns = 2,
}) => (
  <div
    role="status"
    aria-label="Memuat…"
    className={`grid gap-2.5 ${columns === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
  >
    {Array.from({ length: count }).map((_, i) => (
      <div
        key={i}
        className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.04] p-3.5 space-y-2.5 animate-pulse"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-white/10 shrink-0" />
          <div className="flex-1 space-y-1.5">
            <div className="h-3.5 w-2/3 rounded-md bg-slate-200/80 dark:bg-white/10" />
            <div className="h-2.5 w-1/2 rounded-md bg-slate-100 dark:bg-white/5" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-white/5" />
          <div className="h-9 rounded-lg bg-slate-100 dark:bg-white/5" />
        </div>
      </div>
    ))}
  </div>
);

export interface StepFlowShellProps {
  /** Short intent badge shown in the top bar (e.g. "Kalkulator", "Penawaran", "Beli Polis", "Order Unit"). */
  intentLabel: string;
  /** Optional tone for the intent pill. */
  intentTone?: 'emerald' | 'indigo' | 'amber';
  /** Current step heading. */
  title: string;
  /** Optional 1-line subtitle under the step heading. */
  subtitle?: string;
  /** Ordered list of short step names. */
  steps: string[];
  /** Zero-indexed active step. */
  currentStep: number;
  /** Back handler (on step 0 exits flow; otherwise goes to previous step). */
  onBack: () => void;
  /** Optional direct jump handler when clicking a completed step pill. */
  onStepSelect?: (index: number) => void;
  /** Optional right-side header slot (e.g. quick link to orders or mode toggle). */
  headerRight?: React.ReactNode;
  /** Optional primary Next / Submit handler rendered in the sticky bottom bar. */
  onNext?: () => void;
  /** Label for the primary bottom CTA. */
  nextLabel?: string;
  /** Penanda panduan Apps Mitra (`data-coach`) untuk tombol utama. */
  nextCoach?: string;
  /** Disables the primary bottom CTA. */
  nextDisabled?: boolean;
  /** Loading state for the primary bottom CTA. */
  nextLoading?: boolean;
  /** Optional extra secondary actions rendered inside the sticky bottom bar (e.g. PDF / Proforma). */
  secondaryActions?: React.ReactNode;
  /** Live premium label shown in the sticky bottom bar once calculable. */
  livePremiumLabel?: string;
  /** Formatted live premium string (e.g. "Rp 5.400.000"). */
  livePremiumValue?: string;
  /** Buka rincian premi saat angkanya dipilih. Kosong = hanya teks. */
  onLivePremium?: () => void;
  /** Optional small sub-caption below live premium (e.g. selected plan / coverage). */
  livePremiumSub?: string;
  /** Optional compact inline widget beside live premium (e.g. privacy-toggleable commission pill). */
  livePremiumExtra?: React.ReactNode;
  /** Hide sticky bottom footer (e.g. on terminal success screens or self-contained steps). */
  hideFooter?: boolean;
  /** Language tag for step counter ("Langkah" vs "Step"). */
  lang?: 'ID' | 'EN';
  /** Optional max width class (default max-w-2xl). */
  maxWidthClass?: string;
  /**
   * 'glass' = kaca es (v2.57.0, Portal B2B): kartu atas, stepper bertitik dan
   * bar bawah memakai kelas `.icy-*` dari sp-icy-glass.css. Agent app tetap
   * memakai 'default'.
   */
  appearance?: 'default' | 'glass';
  /**
   * v2.76.0 (Apps Mitra): kepala pengganti untuk kartu judul dan rel langkah.
   * Alur yang memakainya sudah punya tombol mundur di bar atas aplikasi, jadi
   * tombol "Kembali" di bar bawah tidak ditampilkan lagi.
   */
  header?: React.ReactNode;
  /** Isi sisi kiri bar bawah selama premi belum bisa dihitung (dengan `header`). */
  footerHint?: React.ReactNode;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<NonNullable<StepFlowShellProps['intentTone']>, string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/60',
  indigo: 'bg-neutral-100 text-neutral-800 border-neutral-200 dark:bg-white/10 dark:text-neutral-200 dark:border-white/15',
  amber: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-800/60',
};

const StepFlowShell: React.FC<StepFlowShellProps> = ({
  intentLabel,
  intentTone = 'emerald',
  title,
  subtitle,
  steps,
  currentStep,
  onBack,
  onStepSelect,
  headerRight,
  onNext,
  nextLabel,
  nextCoach,
  nextDisabled = false,
  nextLoading = false,
  secondaryActions,
  livePremiumLabel,
  livePremiumValue,
  onLivePremium,
  livePremiumSub,
  livePremiumExtra,
  hideFooter = false,
  lang = 'ID',
  maxWidthClass = 'max-w-2xl',
  appearance = 'default',
  header,
  footerHint,
  children,
}) => {
  const glass = appearance === 'glass';
  const reduceMotion = useReducedMotion();
  const totalSteps = Math.max(1, steps.length);
  const clampedStep = Math.min(Math.max(0, currentStep), totalSteps - 1);
  const prevStepRef = useRef(clampedStep);
  const direction = clampedStep >= prevStepRef.current ? 1 : -1;
  const [stepTransitioning, setStepTransitioning] = useState(false);

  useEffect(() => {
    if (prevStepRef.current !== clampedStep) {
      prevStepRef.current = clampedStep;
      if (!reduceMotion) {
        setStepTransitioning(true);
        const timer = window.setTimeout(() => setStepTransitioning(false), 220);
        if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return () => window.clearTimeout(timer);
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    }
  }, [clampedStep, reduceMotion]);

  const stepCounter = lang === 'EN'
    ? `Step ${clampedStep + 1}/${totalSteps}`
    : `Langkah ${clampedStep + 1}/${totalSteps}`;
  const activeStepName = steps[clampedStep] ?? '';
  const nextStepName = clampedStep + 1 < totalSteps ? steps[clampedStep + 1] : null;

  return (
    <div className="w-full font-sora">
      <div className={`mx-auto w-full ${maxWidthClass} space-y-3.5 ${hideFooter ? 'pb-6' : 'pb-28'}`}>
        {/* Compact top bar: Back + Intent + Step counter + clickable progress */}
        {header ?? (
        <div className={glass
          ? 'icy-glass-strong rounded-[20px] px-4 py-3.5 sm:px-5 sm:py-4 space-y-3'
          : 'rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 px-3.5 py-3 shadow-xs space-y-2.5'}>
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <motion.button
                type="button"
                whileTap={reduceMotion ? undefined : { scale: 0.92 }}
                onClick={onBack}
                aria-label={lang === 'EN' ? 'Back' : 'Kembali'}
                className="w-9 h-9 rounded-xl border border-neutral-200 dark:border-white/10 bg-neutral-50 dark:bg-white/5 flex items-center justify-center text-neutral-700 dark:text-neutral-200 hover:border-emerald-500 hover:text-emerald-700 transition-colors shrink-0"
              >
                <ChevronLeft size={17} />
              </motion.button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-2xs font-semibold ${TONE_CLASSES[intentTone]}`}>
                    {intentLabel}
                  </span>
                  <span className="text-2xs font-medium text-neutral-500 dark:text-neutral-400 tabular-nums">
                    {stepCounter}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-bold text-neutral-900 dark:text-white leading-tight truncate mt-0.5">
                  {title}
                </h2>
              </div>
            </div>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>

          {subtitle && (
            <p className="text-xs text-neutral-500 dark:text-neutral-400 leading-snug">
              {subtitle}
            </p>
          )}

          {/* Stepper kaca: titik bernomor + rel yang terisi (Portal B2B) */}
          {glass && totalSteps > 1 && (
            <GlassStepper
              className="pt-1"
              steps={steps}
              current={clampedStep}
              onStepSelect={onStepSelect}
              ariaLabel={lang === 'EN' ? 'Order steps' : 'Langkah order'}
            />
          )}

          {/* Segmented progress track + clickable completed step pills */}
          {!glass && totalSteps > 1 && (
            <div className="space-y-1.5">
              <div className="flex gap-1.5">
                {steps.map((label, idx) => {
                  const done = idx < clampedStep;
                  const active = idx === clampedStep;
                  const clickable = done && Boolean(onStepSelect);
                  return (
                    <button
                      key={`${label}-${idx}`}
                      type="button"
                      disabled={!clickable}
                      onClick={() => clickable && onStepSelect?.(idx)}
                      title={label}
                      className={`group flex-1 text-left focus-visible:outline-none active:scale-[0.98] transition-transform ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-colors duration-200 ${
                          done
                            ? 'bg-emerald-700 group-hover:bg-emerald-600'
                            : active
                              ? 'bg-emerald-500'
                              : 'bg-neutral-200 dark:bg-white/10'
                        }`}
                      />
                      <span
                        className={`mt-1 hidden sm:flex items-center gap-1 text-[11px] font-semibold truncate transition-colors ${
                          active
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : done
                              ? 'text-neutral-700 dark:text-neutral-300 group-hover:text-emerald-700'
                              : 'text-neutral-400 dark:text-neutral-500'
                        }`}
                      >
                        {done && <Check size={10} className="text-emerald-700 dark:text-emerald-400 shrink-0" />}
                        <span className="truncate">{label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {/* Mobile step orientation cue — always visible below the 5-segment track */}
              <div className="flex sm:hidden items-center justify-between gap-2 text-[11px] leading-tight">
                <span className="font-semibold text-emerald-700 dark:text-emerald-300 truncate">
                  {activeStepName}
                </span>
                {nextStepName && (
                  <span className="text-neutral-500 dark:text-neutral-400 truncate">
                    {lang === 'EN' ? `Next: ${nextStepName}` : `Berikutnya: ${nextStepName}`}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
        )}

        {/* Single-screen focused step canvas with directional slide + brief shimmer skeleton */}
        <div className="relative">
          <AnimatePresence>
            {stepTransitioning && !header && (
              <motion.div
                key="step-skeleton-overlay"
                aria-hidden="true"
                initial={{ opacity: 0.92 }}
                animate={{ opacity: 0.92 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
                className={glass
                  ? 'pointer-events-none absolute inset-x-0 top-0 z-10 space-y-3 p-1'
                  : 'pointer-events-none absolute inset-x-0 top-0 z-10 space-y-3 rounded-2xl bg-ds-card2/90 dark:bg-ds-card/90 backdrop-blur-[2px] p-1'}
              >
                {glass ? (
                  <>
                    <GlassSkeletonCard />
                    <GlassSkeletonCard />
                  </>
                ) : (
                  <>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-emerald-950/60">
                      <div className="h-full w-1/2 rounded-full bg-emerald-600 animate-pulse" />
                    </div>
                    <FlowCardSkeleton count={2} columns={1} />
                  </>
                )}
              </motion.div>
            )}
          </AnimatePresence>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={clampedStep}
              // Tanpa `filter` di sini: filter pada leluhur memutus backdrop-filter
              // kartu kaca di dalamnya.
              initial={reduceMotion ? { opacity: 1 } : glass ? { opacity: 0, x: direction * 18, scale: 0.995 } : { opacity: 0, x: direction * 18 }}
              animate={glass && !reduceMotion ? { opacity: 1, x: 0, scale: 1 } : { opacity: 1, x: 0 }}
              exit={reduceMotion ? { opacity: 0 } : glass ? { opacity: 0, x: direction * -14, scale: 0.995 } : { opacity: 0, x: direction * -14 }}
              transition={reduceMotion ? { duration: 0.01 } : { duration: glass ? 0.26 : 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-3"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Sticky bottom action bar — always keeps total & CTA visible without scrolling */}
      {!hideFooter && (onNext || secondaryActions || livePremiumValue) && (
        <div data-bar-langkah="" className={`fixed bottom-0 inset-x-0 z-30 pb-[max(0px,env(safe-area-inset-bottom))] ${glass
          ? 'icy-glass-strong !border-x-0 !border-b-0'
          : 'border-t border-neutral-200/80 dark:border-white/10 bg-white/95 dark:bg-ds-card2 backdrop-blur-md'}`}>
          <div className={`mx-auto ${maxWidthClass} px-4 py-2.5 flex items-center gap-2.5`}>
            {livePremiumValue ? (
              <div className="flex-1 min-w-0">
                <p className="text-[11px] font-medium leading-tight text-neutral-500 dark:text-neutral-400 truncate">
                  {livePremiumLabel ?? (lang === 'EN' ? 'Est. premium' : 'Est. premi')}
                </p>
                <div className="flex items-baseline gap-1.5">
                  {onLivePremium ? (
                    <button
                      type="button"
                      onClick={onLivePremium}
                      aria-haspopup="dialog"
                      aria-label={lang === 'EN' ? `${livePremiumValue}, see the breakdown` : `${livePremiumValue}, lihat rincian premi`}
                      className="relative z-10 inline-flex min-w-0 !min-h-0 items-center gap-0.5 text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums after:absolute after:-inset-x-2 after:-top-5 after:-bottom-0.5 after:content-['']"
                    >
                      <span className="truncate">{livePremiumValue}</span>
                      <ChevronUp size={16} strokeWidth={2.25} aria-hidden="true" className="shrink-0" />
                    </button>
                  ) : (
                    <p className="text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300 tabular-nums truncate">
                      {livePremiumValue}
                    </p>
                  )}
                  {livePremiumSub && (
                    <span className="hidden sm:inline text-2xs font-medium text-neutral-500 dark:text-neutral-400 truncate">
                      · {livePremiumSub}
                    </span>
                  )}
                </div>
                {/* Baris sendiri: berdampingan dengan label, angka komisi dan label sama-sama terpotong di HP. */}
                {livePremiumExtra && <div className="mt-1 flex min-w-0">{livePremiumExtra}</div>}
              </div>
            ) : header ? (
              <p className="min-w-0 flex-1 text-[13px] leading-snug text-neutral-600 dark:text-neutral-300">{footerHint}</p>
            ) : (
              <div className="flex-1 min-w-0">
                <motion.button
                  type="button"
                  whileTap={reduceMotion ? undefined : { scale: 0.95 }}
                  onClick={onBack}
                  className="inline-flex items-center gap-1 rounded-xl border border-neutral-200 dark:border-white/10 px-3 py-2 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:border-neutral-300 transition-colors"
                >
                  <ChevronLeft size={14} strokeWidth={1.75} /> {lang === 'EN' ? 'Back' : 'Kembali'}
                </motion.button>
              </div>
            )}

            {secondaryActions}

            {onNext && (
              <motion.button
                type="button"
                whileTap={reduceMotion || nextDisabled || nextLoading ? undefined : { scale: 0.97 }}
                onClick={onNext}
                data-coach={nextCoach}
                disabled={nextDisabled || nextLoading}
                className={`shrink-0 inline-flex items-center justify-center gap-2 rounded-full ${livePremiumValue ? 'px-4' : 'px-5'} sm:px-6 h-12 text-sm font-bold text-white hover:brightness-105 disabled:opacity-40 disabled:cursor-not-allowed transition-[filter,opacity,transform] duration-200 ${glass
                  ? 'bg-gradient-to-b from-[#2B8040] to-[#187038] shadow-[0_10px_22px_-10px_rgba(24,112,56,0.6),inset_0_1px_0_rgba(255,255,255,0.35)]'
                  : 'bg-gradient-to-b from-[#2B8040] to-[#187038] shadow-[0_6px_16px_-8px_rgba(28,28,28,0.22)]'}`}
              >
                {nextLoading ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <>
                    <span>{nextLabel ?? (lang === 'EN' ? 'Continue' : 'Lanjut')}</span>
                    <ChevronRight size={15} strokeWidth={1.75} />
                  </>
                )}
              </motion.button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * Compact 1-line collapsible helper pill (collapsed by default) so secondary
 * reference material (photo guidelines, active fleet rate scheme, depreciation
 * schedule) never bloats a step past 1 viewport height.
 */
export const StepInfoDrawer: React.FC<{
  title: string;
  summary?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}> = ({ title, summary, defaultOpen = false, children }) => {
  const [open, setOpen] = useState(defaultOpen);
  const reduceMotion = useReducedMotion();
  return (
    <div className="b2b-concentric-card rounded-2xl border border-neutral-200/80 dark:border-white/10 bg-white dark:bg-ds-card2 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        data-pressable
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-neutral-50/70 dark:hover:bg-white/5 transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Info size={14} strokeWidth={1.75} className="text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold text-neutral-800 dark:text-neutral-100 truncate">{title}</span>
          {summary && !open && (
            <span className="hidden sm:inline text-2xs text-neutral-500 dark:text-neutral-400 truncate">· {summary}</span>
          )}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={1.75}
          className={`text-neutral-400 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={reduceMotion ? { duration: 0.01 } : { duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 pb-3 pt-1 border-t border-neutral-100 dark:border-white/10 text-xs text-neutral-600 dark:text-neutral-300">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StepFlowShell;
