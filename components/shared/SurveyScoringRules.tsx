// SurveyScoringRules — panel "Aturan penilaian" foto survei.
//
// Isinya dibaca dari tabel yang SAMA dengan yang dipakai server untuk
// menghitung skor (supabase/functions/_shared/surveyPhotoRules.ts), jadi agen,
// admin dan asuransi melihat persis apa yang diperiksa dan berapa poinnya.
import React, { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, ListChecks } from 'lucide-react';
import {
  PASS_THRESHOLD,
  SCORING_FORMULA_LINES,
  RATING_BANDS,
  SCORING_VERSION,
  ruleGroupsForDisplay,
} from '../../supabase/functions/_shared/surveyPhotoRules';

const GROUPS = ruleGroupsForDisplay();
const EASE = [0.22, 1, 0.36, 1] as const;

export interface SurveyScoringRulesProps {
  /** Terbuka saat pertama tampil (default tertutup). */
  defaultOpen?: boolean;
  /** Kode aturan yang muncul di hasil, ditandai di tabel. */
  highlightCodes?: string[];
  className?: string;
}

const SurveyScoringRules: React.FC<SurveyScoringRulesProps> = ({ defaultOpen = false, highlightCodes = [], className = '' }) => {
  const [open, setOpen] = useState(defaultOpen);
  const reduceMotion = useReducedMotion();
  const panelId = useId();
  const hit = new Set(highlightCodes);

  return (
    <section className={`rounded-xl border border-neutral-200 dark:border-white/10 ${className}`} aria-label="Aturan penilaian foto survei">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left active:scale-[0.99] transition-transform"
      >
        <span className="flex items-center gap-2 min-w-0">
          <ListChecks className="h-4 w-4 shrink-0 text-brand-700 dark:text-emerald-400" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-xs font-bold text-neutral-900 dark:text-neutral-100">Aturan penilaian</span>
            <span className="block text-2xs text-neutral-500 dark:text-neutral-400">
              Apa saja yang diperiksa dan berapa poinnya · {SCORING_VERSION} · batas lulus {PASS_THRESHOLD}
            </span>
          </span>
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-neutral-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="rules"
            initial={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            animate={reduceMotion ? { opacity: 1 } : { height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.24, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="space-y-3 border-t border-neutral-100 px-3 pb-3 pt-2.5 dark:border-white/10">
              <ul className="space-y-1">
                {SCORING_FORMULA_LINES.map((line) => (
                  <li key={line} className="text-2xs leading-relaxed text-neutral-600 dark:text-neutral-300">{line}</li>
                ))}
              </ul>
              <div className="space-y-1">
                <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">Peringkat</p>
                <ul className="divide-y divide-neutral-100 dark:divide-white/10">
                  {RATING_BANDS.map((b) => (
                    <li key={b.rating} className="flex items-start justify-between gap-3 py-1.5">
                      <span className="min-w-0">
                        <span className="block text-2xs font-semibold leading-snug text-neutral-800 dark:text-neutral-200">{b.rating} · {b.label}</span>
                        <span className="block text-2xs leading-snug text-neutral-500 dark:text-neutral-400">{b.meaning}</span>
                      </span>
                      <span className="shrink-0 text-2xs font-bold tabular-nums text-neutral-900 dark:text-neutral-100">{b.range}</span>
                    </li>
                  ))}
                </ul>
              </div>
              {GROUPS.map((g) => (
                <div key={g.group} className="space-y-1">
                  <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">
                    {g.title}
                    {g.cap !== null && <span className="ml-1.5 font-normal text-neutral-500 dark:text-neutral-400">· maks. {g.cap} poin</span>}
                  </p>
                  <p className="text-2xs leading-relaxed text-neutral-500 dark:text-neutral-400">{g.how}</p>
                  <ul className="divide-y divide-neutral-100 dark:divide-white/10">
                    {g.rules.map((r) => (
                      <li
                        key={r.code}
                        className={`flex items-start justify-between gap-3 py-1.5 ${hit.has(r.code) ? 'rounded-lg bg-amber-50/80 px-1.5 dark:bg-amber-500/10' : ''}`}
                      >
                        <span className="min-w-0">
                          <span className="block text-2xs leading-snug text-neutral-800 dark:text-neutral-200">{r.label}</span>
                          <span className="block font-mono text-2xs text-neutral-500 dark:text-neutral-400">{r.code} · {r.per}</span>
                        </span>
                        <span
                          className={`shrink-0 text-2xs font-bold tabular-nums ${r.points === 'Tolak' ? 'text-rose-700 dark:text-rose-300' : 'text-neutral-900 dark:text-neutral-100'}`}
                        >
                          {r.points}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};

export default SurveyScoringRules;
