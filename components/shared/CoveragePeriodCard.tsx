import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarDays } from 'lucide-react';
import {
  MULTI_YEAR_SI_DEPRECIATION,
  policyEndISO,
} from '../../supabase/functions/_shared/policyTerm';

/**
 * v2.53.0 — kartu "Periode pertanggungan" untuk wizard beli nasabah/mitra
 * (mobil, PA, MPAR, produk lain). Nasabah memilih tanggal mulai berlaku
 * (hari ini s/d 60 hari ke depan) dan melihat tanggal berakhirnya sebelum
 * membayar. Masa pertanggungan normal 1 tahun; pilihan multi-tahun hanya
 * muncul bila termChoices > 1 (mobil baru + OONA, lihat _shared/policyTerm.ts).
 * Server menghitung ulang tanggal berakhir, jadi kartu ini hanya tampilan.
 */

export const COVERAGE_START_MAX_DAYS_AHEAD = 60;

const pad = (n: number) => String(n).padStart(2, '0');
const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export function coverageStartBounds(now: Date = new Date()): { min: string; max: string } {
  const max = new Date(now);
  max.setDate(max.getDate() + COVERAGE_START_MAX_DAYS_AHEAD);
  return { min: isoOf(now), max: isoOf(max) };
}

export function formatPeriodDate(iso: string, lang: 'ID' | 'EN' = 'ID'): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(lang === 'EN' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

interface Props {
  startDate: string;
  onStartDateChange: (iso: string) => void;
  /** Tanggal berakhir khusus (mis. MPAR 6 bulan). Bawaan: mulai + termYears tahun. */
  endDate?: string;
  /** Teks masa pertanggungan bila tidak berbentuk tahun, mis. "6 bulan". */
  periodLabel?: string;
  termYears?: number;
  termChoices?: number[];
  onTermYearsChange?: (years: number) => void;
  lang?: 'ID' | 'EN';
  className?: string;
}

const CoveragePeriodCard: React.FC<Props> = ({
  startDate, onStartDateChange, endDate, periodLabel, termYears = 1, termChoices = [1], onTermYearsChange,
  lang = 'ID', className = '',
}) => {
  const reduceMotion = useReducedMotion();
  const t = (en: string, id: string) => (lang === 'EN' ? en : id);
  const { min, max } = coverageStartBounds();
  const end = endDate ?? (startDate ? policyEndISO(startDate, termYears) : '');
  const canChoose = termChoices.length > 1 && Boolean(onTermYearsChange);
  const label = periodLabel ?? t(`${termYears} year${termYears > 1 ? 's' : ''}`, `${termYears} tahun`);

  return (
    <section
      className={`rounded-2xl border border-neutral-200 bg-white p-4 space-y-3 dark:border-white/10 dark:bg-white/5 ${className}`}
      aria-labelledby="coverage-period-title"
    >
      <div className="flex items-center gap-2">
        <CalendarDays size={16} strokeWidth={1.75} className="text-neutral-500 dark:text-neutral-400" />
        <h3 id="coverage-period-title" className="text-sm font-semibold text-neutral-900 dark:text-white">
          {t('Coverage period', 'Periode pertanggungan')}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:items-end">
        <div>
          <label htmlFor="coverage-start" className="mb-1 block text-xs font-medium text-neutral-600 dark:text-neutral-300">
            {t('Starts on', 'Mulai berlaku')}
          </label>
          <input
            id="coverage-start"
            type="date"
            value={startDate}
            min={min}
            max={max}
            onChange={(e) => {
              const v = e.target.value;
              if (!v) return;
              onStartDateChange(v < min ? min : v > max ? max : v);
            }}
            className="w-full min-h-[48px] rounded-xl border border-neutral-200 bg-white px-3 text-sm text-neutral-900 outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 dark:border-white/10 dark:bg-white/5 dark:text-white"
          />
        </div>
        <div className="rounded-xl bg-neutral-50 px-3 py-2.5 dark:bg-white/5">
          <p className="text-xs text-neutral-500 dark:text-neutral-400">{t('Ends on', 'Berakhir')}</p>
          <p className="text-sm font-semibold tabular-nums text-neutral-900 dark:text-white">
            {end ? formatPeriodDate(end, lang) : '-'}
          </p>
        </div>
      </div>

      {canChoose ? (
        <div>
          <p id="coverage-term-label" className="mb-1.5 text-xs font-medium text-neutral-600 dark:text-neutral-300">
            {t('Coverage length', 'Masa pertanggungan')}
          </p>
          <div
            className="grid gap-2"
            style={{ gridTemplateColumns: `repeat(${termChoices.length}, minmax(0, 1fr))` }}
            role="radiogroup"
            aria-labelledby="coverage-term-label"
          >
            {termChoices.map((y) => {
              const on = y === termYears;
              return (
                <motion.button
                  key={y}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  whileTap={reduceMotion ? undefined : { scale: 0.97 }}
                  onClick={() => onTermYearsChange?.(y)}
                  className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                    on
                      ? 'border-brand-500 bg-brand-50 text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/15 dark:text-brand-200'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:border-brand-300 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200'
                  }`}
                >
                  {t(`${y} yr`, `${y} tahun`)}
                </motion.button>
              );
            })}
          </div>
          <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400 leading-snug">
            {t(
              `New cars insured with OONA can be covered for up to ${termChoices.length} years in one policy. The sum insured goes down ${Math.round(MULTI_YEAR_SI_DEPRECIATION * 100)}% each year, and the premium for every year is paid up front.`,
              `Mobil baru dengan OONA bisa dilindungi sampai ${termChoices.length} tahun dalam satu polis. Nilai pertanggungan turun ${Math.round(MULTI_YEAR_SI_DEPRECIATION * 100)}% per tahun, dan premi seluruh tahun dibayar di depan.`,
            )}
          </p>
        </div>
      ) : (
        <p className="text-xs text-neutral-600 dark:text-neutral-300">
          {t('Coverage length', 'Masa pertanggungan')}{' '}
          <strong className="font-semibold text-neutral-900 dark:text-white">{label}</strong>
          <span className="block text-neutral-500 dark:text-neutral-400">
            {t('You can start today or up to 60 days from now.', 'Bisa mulai hari ini sampai 60 hari ke depan.')}
          </span>
        </p>
      )}
    </section>
  );
};

export default CoveragePeriodCard;
