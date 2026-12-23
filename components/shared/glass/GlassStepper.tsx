// GlassStepper.tsx — stepper kaca untuk wizard B2B dan alur status di Portal
// Asuransi (v2.57.0, DESIGN_SYSTEM.md §17).
//
// - Daftar berurutan (<ol>) dengan aria-current="step" pada langkah aktif.
// - Langkah selesai bisa dipilih untuk kembali (bila onStepSelect diberikan);
//   langkah berikutnya tidak bisa dilompati.
// - Rel penghubung terisi hijau dengan transisi scaleX (hanya transform,
//   aman untuk reduced-motion: tetap terisi, tanpa animasi).
// - Di ponsel label disembunyikan dan diganti satu baris
//   "Langkah N dari M · Nama langkah" agar tidak berdesakan.
import React from 'react';
import { Check, X } from 'lucide-react';

export interface GlassStep {
  label: string;
  /** Keterangan kecil di bawah label (desktop saja). */
  hint?: string;
}

export interface GlassStepperProps {
  steps: Array<GlassStep | string>;
  /** Indeks langkah aktif (0-based). Nilai ≥ steps.length = semua selesai. */
  current: number;
  /** Bila diisi, langkah yang sudah selesai bisa dipilih untuk kembali. */
  onStepSelect?: (index: number) => void;
  /** Langkah yang berhenti (mis. order ditolak): ditandai silang, bukan centang. */
  blockedIndex?: number;
  /** Selalu tampilkan label, juga di ponsel (untuk 3–4 langkah pendek). */
  labelsAlways?: boolean;
  /** Tanpa label sama sekali. */
  compact?: boolean;
  /** Sembunyikan baris ringkas "Langkah N dari M" di ponsel. */
  hideMobileSummary?: boolean;
  ariaLabel?: string;
  className?: string;
}

const norm = (s: GlassStep | string): GlassStep => (typeof s === 'string' ? { label: s } : s);

export const GlassStepper: React.FC<GlassStepperProps> = ({
  steps,
  current,
  onStepSelect,
  blockedIndex,
  labelsAlways = false,
  compact = false,
  hideMobileSummary = false,
  ariaLabel = 'Langkah',
  className = '',
}) => {
  const list = steps.map(norm);
  const total = list.length;
  const activeIdx = Math.max(0, Math.min(current, total));
  const activeLabel = list[Math.min(activeIdx, total - 1)]?.label ?? '';

  return (
    <div className={className}>
      <ol
        className={`icy-stepper ${compact ? 'icy-stepper--compact' : ''} ${labelsAlways ? 'icy-stepper--labels-always' : ''}`}
        aria-label={ariaLabel}
      >
        {list.map((step, i) => {
          const blocked = blockedIndex === i;
          const state = blocked ? 'blocked' : i < activeIdx ? 'done' : i === activeIdx ? 'current' : 'upcoming';
          const clickable = !!onStepSelect && state === 'done';
          const fill = i < activeIdx ? 1 : 0;
          const stateText = state === 'done' ? 'selesai' : state === 'current' ? 'sedang berjalan' : state === 'blocked' ? 'berhenti' : 'belum';
          return (
            <li
              key={`${step.label}-${i}`}
              className="icy-stepper__item"
              data-state={state}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              {i < total - 1 && (
                <span className="icy-stepper__rail" aria-hidden>
                  <span className="icy-stepper__rail-fill" style={{ ['--icy-fill-x' as string]: fill } as React.CSSProperties} />
                </span>
              )}
              <button
                type="button"
                className="icy-stepper__btn"
                data-clickable={clickable ? 'true' : undefined}
                onClick={clickable ? () => onStepSelect?.(i) : undefined}
                disabled={!clickable}
                aria-label={`Langkah ${i + 1} dari ${total}: ${step.label}, ${stateText}`}
              >
                <span className="icy-stepper__dot" aria-hidden>
                  {state === 'done' ? <Check size={15} strokeWidth={2.6} /> : state === 'blocked' ? <X size={15} strokeWidth={2.6} /> : i + 1}
                </span>
                {!compact && <span className="icy-stepper__label">{step.label}</span>}
                {!compact && step.hint && <span className="icy-stepper__hint">{step.hint}</span>}
              </button>
            </li>
          );
        })}
      </ol>
      {!hideMobileSummary && !labelsAlways && !compact && total > 0 && (
        <p className="sm:hidden mt-2 text-xs leading-4 text-center text-neutral-600 dark:text-neutral-300" aria-hidden>
          <span className="tabular-nums">Langkah {Math.min(activeIdx + 1, total)} dari {total}</span>
          <span className="mx-1.5 text-neutral-400">·</span>
          <span className="font-semibold text-neutral-900 dark:text-white">{activeLabel}</span>
        </p>
      )}
    </div>
  );
};

export default GlassStepper;
