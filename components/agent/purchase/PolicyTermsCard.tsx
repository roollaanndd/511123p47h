import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { CalendarDays, Check, ScrollText } from 'lucide-react';
import {
  SPPA_DECLARATIONS,
  type SppaDeclarationKey,
} from '../../../supabase/functions/_shared/insuredKyc';
import {
  MULTI_YEAR_SI_DEPRECIATION,
  policyEndISO,
  termSchedule,
} from '../../../supabase/functions/_shared/policyTerm';
import { formatIDR } from '../../car-wizard/WizardUI';

/**
 * v2.35.0 — periode polis dan pernyataan SPPA di langkah Nasabah.
 *
 * Tanggal mulai: hari ini sampai 60 hari ke depan (batas yang sama dipakai
 * server). Lima pernyataan SPPA dikonfirmasi agen bersama nasabah; semuanya
 * wajib sebelum order bisa diajukan dan disimpan di vehicle_details.declarations.
 * Persetujuan sah tetap dari nasabah sendiri di /sppa/:token (lihat docs/SPPA.md).
 */
export type DeclarationState = Record<SppaDeclarationKey, boolean>;

export const EMPTY_DECLARATIONS: DeclarationState = SPPA_DECLARATIONS.reduce(
  (acc, d) => ({ ...acc, [d.key]: false }),
  {} as DeclarationState,
);

export function formatDateId(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

interface Props {
  startDate: string;
  onStartDateChange: (iso: string) => void;
  minStart: string;
  maxStart: string;
  declarations: DeclarationState;
  onToggleDeclaration: (key: SppaDeclarationKey) => void;
  inputCls: string;
  /** v2.53.0 — masa pertanggungan. Pilihan >1 tahun hanya mobil baru + OONA. */
  termYears?: number;
  termChoices?: number[];
  onTermYearsChange?: (years: number) => void;
  sumInsured?: number;
}

const PolicyTermsCard: React.FC<Props> = ({
  startDate, onStartDateChange, minStart, maxStart, declarations, onToggleDeclaration, inputCls,
  termYears = 1, termChoices = [1], onTermYearsChange, sumInsured = 0,
}) => {
  const reduceMotion = useReducedMotion();
  const doneCount = SPPA_DECLARATIONS.filter((d) => declarations[d.key]).length;
  const endDate = startDate ? policyEndISO(startDate, termYears) : '';
  const canChooseTerm = termChoices.length > 1 && Boolean(onTermYearsChange);
  const schedule = startDate && termYears > 1 && sumInsured > 0 ? termSchedule(startDate, termYears, sumInsured) : [];

  return (
    <div className="space-y-4">
      <div>
        <div className="mb-1.5 flex items-center gap-2">
          <CalendarDays size={16} strokeWidth={1.75} className="text-neutral-500 dark:text-neutral-400" />
          <label htmlFor="policy-start" className="text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300">
            Mulai berlaku
          </label>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:items-center">
          <input
            id="policy-start"
            type="date"
            value={startDate}
            min={minStart}
            max={maxStart}
            onChange={(e) => {
              const v = e.target.value;
              // Ketikan di luar batas dikembalikan ke batas terdekat.
              if (!v) return;
              onStartDateChange(v < minStart ? minStart : v > maxStart ? maxStart : v);
            }}
            className={inputCls}
          />
          <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
            Periode <strong className="font-semibold text-neutral-900 dark:text-white tabular-nums">{formatDateId(startDate)}</strong>
            {' s/d '}
            <strong className="font-semibold text-neutral-900 dark:text-white tabular-nums">{endDate ? formatDateId(endDate) : '-'}</strong>
            <span className="block text-2xs text-neutral-500 dark:text-neutral-400">Bisa dimulai hari ini sampai 60 hari ke depan.</span>
          </p>
        </div>
      </div>

      <div>
        <p id="policy-term-label" className="mb-1.5 text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300">
          Masa pertanggungan
        </p>
        {canChooseTerm ? (
          <>
            <div
              className="grid gap-2"
              style={{ gridTemplateColumns: `repeat(${termChoices.length}, minmax(0, 1fr))` }}
              role="radiogroup"
              aria-labelledby="policy-term-label"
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
                    {y} tahun
                  </motion.button>
                );
              })}
            </div>
            <p className="mt-1.5 text-2xs text-neutral-500 dark:text-neutral-400 leading-snug">
              Mobil baru dengan OONA bisa dilindungi sampai {termChoices.length} tahun dalam satu polis.
              {' '}Nilai pertanggungan turun {Math.round(MULTI_YEAR_SI_DEPRECIATION * 100)}% per tahun, dan premi seluruh tahun dibayar di depan.
            </p>
            {schedule.length > 0 && (
              <ul className="mt-2 divide-y divide-neutral-100 rounded-xl border border-neutral-200 text-xs dark:divide-white/10 dark:border-white/10">
                {schedule.map((row) => (
                  <li key={row.year} className="flex items-center justify-between gap-3 px-3 py-2">
                    <span className="text-neutral-600 dark:text-neutral-300">
                      <strong className="font-semibold text-neutral-900 dark:text-white">Tahun {row.year}</strong>
                      {' · '}
                      <span className="tabular-nums">{formatDateId(row.start)} s/d {formatDateId(row.end)}</span>
                    </span>
                    <span className="tabular-nums font-semibold text-neutral-900 dark:text-white">{formatIDR(row.sumInsured)}</span>
                  </li>
                ))}
              </ul>
            )}
          </>
        ) : (
          <p className="text-xs text-neutral-600 dark:text-neutral-300 leading-snug">
            <strong className="font-semibold text-neutral-900 dark:text-white">1 tahun</strong>
            <span className="block text-2xs text-neutral-500 dark:text-neutral-400">
              Lebih dari 1 tahun hanya untuk mobil baru dengan asuransi OONA (maks. 3 tahun).
            </span>
          </p>
        )}
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScrollText size={16} strokeWidth={1.75} className="text-neutral-500 dark:text-neutral-400" />
            <p className="text-[13px] leading-[18px] font-medium text-neutral-600 dark:text-neutral-300">
              SPPA (Surat Permintaan Penutupan Asuransi)
            </p>
          </div>
          <span className={`text-2xs font-semibold tabular-nums px-2.5 py-0.5 rounded-full ${doneCount === SPPA_DECLARATIONS.length ? 'bg-emerald-50 text-brand-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300'}`}>
            {doneCount}/{SPPA_DECLARATIONS.length}
          </span>
        </div>
        <p className="mb-2 text-2xs text-neutral-500 dark:text-neutral-400 leading-snug">
          SPPA adalah permintaan nasabah kepada perusahaan asuransi. Tanyakan pernyataan ini satu per satu ke nasabah,
          lalu centang yang sudah dikonfirmasi. Semuanya wajib. Setelah diajukan, nasabah membaca dan menyetujui SPPA
          sendiri lewat tautan sebelum membayar.
        </p>
        <div className="flex flex-col gap-1.5" role="group" aria-label="Pernyataan SPPA nasabah">
          {SPPA_DECLARATIONS.map((d) => {
            const on = declarations[d.key];
            return (
              <motion.button
                key={d.key}
                type="button"
                role="checkbox"
                aria-checked={on}
                whileTap={reduceMotion ? undefined : { scale: 0.98 }}
                onClick={() => onToggleDeclaration(d.key)}
                className={`flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                  on
                    ? 'border-brand-500 bg-brand-50 text-brand-800 dark:border-brand-500/50 dark:bg-brand-500/15 dark:text-brand-200'
                    : 'border-neutral-200 bg-white text-neutral-700 hover:border-brand-300 dark:border-white/10 dark:bg-white/5 dark:text-neutral-200'
                }`}
              >
                <span
                  aria-hidden
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-colors ${
                    on ? 'border-brand-600 bg-brand-600 text-white' : 'border-neutral-300 dark:border-white/20'
                  }`}
                >
                  {on && (
                    <motion.span
                      initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ duration: 0.16 }}
                    >
                      <Check size={13} strokeWidth={3} />
                    </motion.span>
                  )}
                </span>
                {d.label}
              </motion.button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default PolicyTermsCard;
