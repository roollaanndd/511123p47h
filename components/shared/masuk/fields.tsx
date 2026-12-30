// Kolom, tombol, dan pesan di layar masuk portal (v2.105.0). Rupanya mengikuti
// portalnya lewat portal-masuk.css; perilakunya sama di ketiganya.
import React, { forwardRef, useState } from 'react';
import { AlertCircle, Eye, EyeOff } from 'lucide-react';

type FieldProps = {
  id: string;
  label: string;
  /** Tautan kecil di baris label, mis. "Lupa?". */
  aside?: React.ReactNode;
  /** Tombol di dalam kolom. */
  inside?: React.ReactNode;
  note?: React.ReactNode;
} & React.InputHTMLAttributes<HTMLInputElement>;

export const PortalField = forwardRef<HTMLInputElement, FieldProps>(({ id, label, aside, inside, note, ...input }, ref) => (
  <div className="pm-f">
    <div className="pm-f__row"><label htmlFor={id}>{label}</label>{aside}</div>
    <div className="pm-f__box"><input ref={ref} id={id} {...input} />{inside}</div>
    {note}
  </div>
));
PortalField.displayName = 'PortalField';

/** Kolom email: papan ketik email, tanpa huruf besar dan koreksi otomatis. */
export const EMAIL_INPUT = { type: 'email', inputMode: 'email', autoCapitalize: 'none', spellCheck: false } as const;

export const PortalPassword: React.FC<Omit<FieldProps, 'inside' | 'note' | 'type'>> = (props) => {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(Boolean(e.getModifierState?.('CapsLock')));
  return (
    <PortalField
      {...props}
      type={shown ? 'text' : 'password'}
      autoComplete="current-password"
      autoCapitalize="none"
      spellCheck={false}
      onKeyUp={checkCaps}
      onKeyDown={checkCaps}
      inside={(
        <button type="button" className="pm-f__eye" onClick={() => setShown(v => !v)} aria-pressed={shown} aria-label={shown ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
          {shown ? <EyeOff size={19} aria-hidden /> : <Eye size={19} aria-hidden />}
        </button>
      )}
      note={caps && <p className="pm-f__note" role="status">Caps Lock sedang aktif.</p>}
    />
  );
};

type ButtonProps = { busy?: boolean; busyLabel?: string } & React.ButtonHTMLAttributes<HTMLButtonElement>;

export const PortalButton: React.FC<ButtonProps> = ({ busy, busyLabel, children, ...button }) => (
  <button type="submit" className="pm-btn" aria-busy={busy || undefined} {...button}>
    {busy ? <><i className="pm-btn__spin" aria-hidden />{busyLabel}</> : children}
  </button>
);

export const PortalError: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div role="alert" className="pm-alert"><AlertCircle size={18} aria-hidden /><p>{children}</p></div>
);
