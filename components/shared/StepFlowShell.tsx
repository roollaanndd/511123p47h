// StepFlowShell.tsx — Shared single-screen stepper layout for Agent & B2B
// quoting, calculating, and buying flows.
//
// Design goals:
// - Keep every step comfortably within ~1 viewport height (compact top bar,
//   collapsible reference drawers, sticky bottom CTA bar with live premium).
// - Smooth horizontal transitions respecting prefers-reduced-motion.
// - Clickable completed step pills so users can jump back without losing state.
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronDown, Info, Check } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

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
  /** Optional small sub-caption below live premium (e.g. selected plan / coverage). */
  livePremiumSub?: string;
  /** Hide sticky bottom footer (e.g. on terminal success screens or self-contained steps). */
  hideFooter?: boolean;
  /** Language tag for step counter ("Langkah" vs "Step"). */
  lang?: 'ID' | 'EN';
  /** Optional max width class (default max-w-2xl). */
  maxWidthClass?: string;
  children: React.ReactNode;
}

const TONE_CLASSES: Record<NonNullable<StepFlowShellProps['intentTone']>, string> = {
  emerald: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200 dark:border-emerald-800/60',
  indigo: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-200 dark:border-indigo-800/60',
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
  nextDisabled = false,
  nextLoading = false,
  secondaryActions,
  livePremiumLabel,
  livePremiumValue,
  livePremiumSub,
  hideFooter = false,
  lang = 'ID',
  maxWidthClass = 'max-w-2xl',
  children,
}) => {
  const reduceMotion = useReducedMotion();
  const totalSteps = Math.max(1, steps.length);
  const clampedStep = Math.min(Math.max(0, currentStep), totalSteps - 1);
  const stepCounter = lang === 'EN'
    ? `Step ${clampedStep + 1}/${totalSteps}`
    : `Langkah ${clampedStep + 1}/${totalSteps}`;

  return (
    <div className="w-full font-sora">
      <div className={`mx-auto w-full ${maxWidthClass} space-y-3.5 ${hideFooter ? 'pb-6' : 'pb-28'}`}>
        {/* Compact sticky top bar: Back + Intent + Step counter + clickable progress */}
        <div className="rounded-2xl border border-emerald-950/10 dark:border-white/10 bg-white/95 dark:bg-ds-card2/95 backdrop-blur-md px-3.5 py-3 shadow-xs space-y-2.5">
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={onBack}
                aria-label={lang === 'EN' ? 'Back' : 'Kembali'}
                className="w-9 h-9 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-slate-200 hover:border-emerald-400 hover:text-emerald-700 active:scale-95 transition-all shrink-0"
              >
                <ChevronLeft size={17} />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-black uppercase tracking-wider ${TONE_CLASSES[intentTone]}`}>
                    {intentLabel}
                  </span>
                  <span className="text-2xs font-bold uppercase tracking-widest text-slate-400 dark:text-slate-400 tabular-nums">
                    {stepCounter}
                  </span>
                </div>
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight truncate mt-0.5">
                  {title}
                </h2>
              </div>
            </div>
            {headerRight && <div className="shrink-0">{headerRight}</div>}
          </div>

          {subtitle && (
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-snug">
              {subtitle}
            </p>
          )}

          {/* Segmented progress track + clickable completed step pills */}
          {totalSteps > 1 && (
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
                      className={`group flex-1 text-left focus-visible:outline-none ${clickable ? 'cursor-pointer' : 'cursor-default'}`}
                    >
                      <span
                        className={`block h-1.5 rounded-full transition-all duration-300 ${
                          done
                            ? 'bg-emerald-600 group-hover:bg-emerald-500'
                            : active
                              ? 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.45)]'
                              : 'bg-slate-200 dark:bg-white/10'
                        }`}
                      />
                      <span
                        className={`mt-1 hidden sm:flex items-center gap-1 text-[11px] font-bold truncate transition-colors ${
                          active
                            ? 'text-emerald-700 dark:text-emerald-300'
                            : done
                              ? 'text-slate-600 dark:text-slate-300 group-hover:text-emerald-700'
                              : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {done && <Check size={10} className="text-emerald-600 shrink-0" />}
                        <span className="truncate">{label}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Single-screen focused step canvas */}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={clampedStep}
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 6, filter: 'blur(3px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, filter: 'blur(2px)' }}
            transition={reduceMotion ? { duration: 0.01 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-3"
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Sticky bottom action bar — always keeps total & CTA visible without scrolling */}
      {!hideFooter && (onNext || secondaryActions || livePremiumValue) && (
        <div className="fixed bottom-0 inset-x-0 z-30 border-t border-emerald-950/10 dark:border-white/10 bg-white/95 dark:bg-ds-card2/95 backdrop-blur-md pb-[max(0px,env(safe-area-inset-bottom))]">
          <div className={`mx-auto ${maxWidthClass} px-4 py-2.5 flex items-center gap-2.5`}>
            {livePremiumValue ? (
              <div className="flex-1 min-w-0">
                <p className="text-2xs font-bold uppercase tracking-wider text-slate-400 truncate">
                  {livePremiumLabel ?? (lang === 'EN' ? 'Est. premium' : 'Est. premi')}
                </p>
                <div className="flex items-baseline gap-1.5">
                  <p className="text-sm sm:text-base font-black text-emerald-700 dark:text-emerald-300 tabular-nums truncate">
                    {livePremiumValue}
                  </p>
                  {livePremiumSub && (
                    <span className="hidden sm:inline text-2xs font-semibold text-slate-400 truncate">
                      · {livePremiumSub}
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex-1 min-w-0">
                <button
                  type="button"
                  onClick={onBack}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-white/10 px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300 hover:border-slate-300 active:scale-95 transition-all"
                >
                  <ChevronLeft size={14} strokeWidth={1.75} /> {lang === 'EN' ? 'Back' : 'Kembali'}
                </button>
              </div>
            )}

            {secondaryActions}

            {onNext && (
              <button
                type="button"
                onClick={onNext}
                disabled={nextDisabled || nextLoading}
                className="shrink-0 inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#0b3329] via-[#0f3d31] to-[#076653] px-4 sm:px-5 h-11 text-xs font-black uppercase tracking-wider text-white shadow-md shadow-emerald-900/20 hover:brightness-110 active:scale-[0.98] disabled:opacity-40 disabled:cursor-not-allowed transition-all"
              >
                {nextLoading ? (
                  <span className="w-4 h-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
                ) : (
                  <>
                    <span>{nextLabel ?? (lang === 'EN' ? 'Continue' : 'Lanjut')}</span>
                    <ChevronRight size={15} strokeWidth={1.75} />
                  </>
                )}
              </button>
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
    <div className="b2b-concentric-card rounded-2xl border border-emerald-950/10 dark:border-white/10 bg-white dark:bg-ds-card2 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        data-pressable
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-50/70 dark:hover:bg-white/5 transition-colors"
      >
        <span className="flex items-center gap-2 min-w-0">
          <Info size={14} strokeWidth={1.75} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">{title}</span>
          {summary && !open && (
            <span className="hidden sm:inline text-2xs text-slate-400 truncate">· {summary}</span>
          )}
        </span>
        <ChevronDown
          size={15}
          strokeWidth={1.75}
          className={`text-slate-400 shrink-0 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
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
            <div className="px-3.5 pb-3 pt-1 border-t border-slate-100 dark:border-white/10 text-xs text-slate-600 dark:text-slate-300">
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default StepFlowShell;
