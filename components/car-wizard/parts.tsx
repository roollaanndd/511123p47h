// Bagian kecil yang dipakai berulang di langkah pembelian mobil nasabah.
import React, { useRef } from 'react';
import { AlertTriangle, Camera, CheckCircle2, ChevronDown, Info, Loader2, X } from 'lucide-react';
import { Button } from '../ui';

export const Section: React.FC<{
  title?: string;
  hint?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, hint, action, children }) => (
  <section className="rounded-2xl border border-ds-border bg-ds-card p-4">
    {title && (
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-base font-bold leading-snug text-ds-ink">{title}</h2>
          {hint && <p className="mt-1 text-sm leading-normal text-ds-ink2">{hint}</p>}
        </div>
        {action}
      </div>
    )}
    {children}
  </section>
);

export const inputCls =
  'w-full min-h-[48px] rounded-xl border border-ds-border bg-white px-3 text-base text-ds-ink placeholder:text-neutral-400 '
  + 'focus:border-ds-green focus:outline-none focus:ring-2 focus:ring-emerald-700/20 '
  + 'aria-[invalid=true]:border-ds-red dark:bg-white/5 dark:placeholder:text-neutral-500';

/** Satu isian: label, kolom, lalu petunjuk atau pesan salah yang terhubung ke kolomnya. */
export const Field: React.FC<{
  id: string;
  label: string;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactElement<React.HTMLAttributes<HTMLElement>>;
}> = ({ id, label, hint, error, children }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-ds-ink">{label}</label>
    {React.cloneElement(children, {
      id,
      'aria-invalid': Boolean(error),
      'aria-describedby': error || hint ? `${id}-note` : undefined,
    })}
    {error
      ? <p id={`${id}-note`} className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">{error}</p>
      : hint && <p id={`${id}-note`} className="mt-1.5 text-xs leading-normal text-ds-ink3">{hint}</p>}
  </div>
);

export const Select: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ className = '', children, ...props }) => (
  <span className="relative block">
    <select {...props} className={`${inputCls} appearance-none truncate pr-10 ${className}`}>{children}</select>
    <ChevronDown size={18} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ds-ink3" />
  </span>
);

const TONES = {
  info: { box: 'border-ds-border bg-ds-card2 text-ds-ink', icon: 'text-ds-green', Icon: Info },
  ok: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200', icon: 'text-emerald-700 dark:text-emerald-400', Icon: CheckCircle2 },
  warn: { box: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200', icon: 'text-amber-600 dark:text-amber-400', Icon: AlertTriangle },
  error: { box: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-200', icon: 'text-rose-600 dark:text-rose-400', Icon: AlertTriangle },
} as const;

export const Notice: React.FC<{
  tone?: keyof typeof TONES;
  title?: string;
  action?: React.ReactNode;
  children?: React.ReactNode;
}> = ({ tone = 'info', title, action, children }) => {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`flex items-start gap-3 rounded-2xl border p-4 text-sm leading-normal ${box}`}>
      <Icon size={18} strokeWidth={1.75} aria-hidden className={`mt-0.5 shrink-0 ${icon}`} />
      <div className="min-w-0 flex-1">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={title ? 'mt-1' : ''}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
};

/** Foto satu dokumen (STNK atau KTP): pratinjau, tombol ambil, dan keadaan membaca. */
export const DocumentPhoto: React.FC<{
  name: string;
  hint: string;
  preview: string | null;
  busy: boolean;
  onPick: (file: File) => void;
  onRemove?: () => void;
}> = ({ name, hint, preview, busy, onPick, onRemove }) => {
  const input = useRef<HTMLInputElement>(null);
  return (
    <div aria-busy={busy || undefined}>
      <div className="flex items-center gap-4">
        {preview ? (
          <span className="relative shrink-0">
            <img src={preview} alt={`Foto ${name}`} className="h-16 w-24 rounded-xl border border-ds-border object-cover" />
            {onRemove && !busy && (
              <button
                type="button"
                onClick={onRemove}
                aria-label={`Hapus foto ${name}`}
                className="absolute -right-3 -top-3 flex h-11 w-11 items-center justify-center"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-900 text-white"><X size={14} aria-hidden /></span>
              </button>
            )}
          </span>
        ) : (
          <span aria-hidden className="flex h-16 w-24 shrink-0 items-center justify-center rounded-xl border border-dashed border-ds-border-strong bg-ds-card2 text-ds-ink3">
            {busy ? <Loader2 size={22} strokeWidth={1.75} className="animate-spin" /> : <Camera size={22} strokeWidth={1.75} />}
          </span>
        )}
        <p className="min-w-0 text-sm leading-normal text-ds-ink2" role="status">
          {busy ? `Membaca ${name}, tunggu sebentar.` : hint}
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        aria-label={`Foto ${name}`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) onPick(file);
        }}
      />
      <Button variant="secondary" fullWidth className="mt-4 min-h-[48px]" loading={busy} onClick={() => input.current?.click()}>
        {preview ? `Ganti foto ${name}` : `Foto atau pilih gambar ${name}`}
      </Button>
    </div>
  );
};

/** Baris label dan nilai pada ringkasan. */
export const Fact: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-2 text-sm">
    <dt className="shrink-0 text-ds-ink2">{label}</dt>
    <dd className="min-w-0 text-right font-medium text-ds-ink [overflow-wrap:anywhere]">{children}</dd>
  </div>
);
