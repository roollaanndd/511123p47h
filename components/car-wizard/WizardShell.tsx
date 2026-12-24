import React, { useEffect, useRef } from 'react';
import { ChevronLeft } from 'lucide-react';
import { Button } from '../ui';
import { scrollPortalToTop } from '../shared/scrollReset';

interface WizardShellProps {
  /** Nama pendek tiap langkah, berurutan. */
  steps: string[];
  step: number;
  title: string;
  subtitle: string;
  onBack: () => void;
  /** Total bayar di bilah bawah. Kosong sampai harga mobil diisi. */
  total?: { label: string; value: string } | null;
  action: { label: string; onClick: () => void; disabled?: boolean; loading?: boolean };
  /** Alasan tombol utama belum bisa dipakai. */
  hint?: string | null;
  /** Ringkasan di samping isi langkah, hanya di layar lebar. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Kerangka langkah pembelian mobil nasabah. Bentuknya sama dengan StepFlowShell
 * milik Apps Mitra, dengan teks minimal 12px. Bilah bawah memakai `sticky`:
 * portal nasabah menggulung di dalam <main> yang beranimasi transform, dan di
 * sana `fixed` ikut tergulung ke ujung halaman.
 */
const WizardShell: React.FC<WizardShellProps> = ({
  steps, step, title, subtitle, onBack, total, action, hint, aside, children,
}) => {
  const root = useRef<HTMLDivElement>(null);
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    scrollPortalToTop(root.current?.closest('main'));
  }, [step]);

  return (
    <div ref={root} className="flex min-h-screen flex-col bg-white text-ds-ink dark:bg-ds-dk-bg">
      <div className="mx-auto w-full max-w-5xl flex-1 px-4 pb-8 pt-[max(1rem,env(safe-area-inset-top))]">
        <header className="rounded-2xl border border-ds-border bg-ds-card p-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              aria-label="Kembali"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-ds-border text-ds-ink2 transition-colors hover:border-ds-green hover:text-ds-green"
            >
              <ChevronLeft size={20} strokeWidth={1.75} aria-hidden />
            </button>
            <div className="min-w-0">
              <p className="text-xs font-medium text-ds-ink3">Beli asuransi mobil · Langkah {step + 1} dari {steps.length}</p>
              <h1 className="text-xl font-bold leading-tight text-ds-ink">{title}</h1>
            </div>
          </div>
          <p className="mt-3 text-sm leading-normal text-ds-ink2">{subtitle}</p>
          <div
            role="progressbar"
            aria-label="Kemajuan pembelian"
            aria-valuemin={1}
            aria-valuemax={steps.length}
            aria-valuenow={step + 1}
            aria-valuetext={`Langkah ${step + 1} dari ${steps.length}, ${steps[step]}`}
            className="mt-4 flex gap-1.5"
          >
            {steps.map((name, i) => (
              <span key={name} className={`h-1.5 flex-1 rounded-full transition-colors ${i <= step ? 'bg-ds-green' : 'bg-neutral-200 dark:bg-white/10'}`} />
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-4 text-xs font-medium">
            <span className="text-ds-green">{steps[step]}</span>
            {steps[step + 1] && <span className="text-ds-ink3">Berikutnya: {steps[step + 1]}</span>}
          </div>
        </header>

        <div className={`mt-4 ${aside ? 'items-start lg:grid lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-6' : ''}`}>
          <div key={step} className="min-w-0 space-y-4">{children}</div>
          {aside && <aside className="sticky top-4 hidden lg:block">{aside}</aside>}
        </div>
      </div>

      <footer className="sticky bottom-0 z-20 border-t border-ds-border bg-white pb-[env(safe-area-inset-bottom)] dark:bg-ds-dk-s1">
        <div className="mx-auto max-w-5xl px-4 py-3">
          {hint && <p id="wizard-hint" className="mb-2 text-xs font-medium text-ds-ink2">{hint}</p>}
          <div className="flex items-center justify-between gap-4">
            {total && (
              <div className="shrink-0" aria-live="polite">
                <p className="text-xs font-medium text-ds-ink3">{total.label}</p>
                <p className="whitespace-nowrap text-base font-bold tabular-nums text-ds-ink">{total.value}</p>
              </div>
            )}
            <Button
              className={`min-h-[48px] whitespace-nowrap ${total ? 'px-5' : 'w-full sm:ml-auto sm:w-auto sm:px-8'}`}
              onClick={action.onClick}
              disabled={action.disabled}
              loading={action.loading}
              aria-describedby={hint ? 'wizard-hint' : undefined}
            >
              {action.label}
            </Button>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default WizardShell;
