// Rangka layar masuk dan daftar mitra (v2.81.0): langit kertas di atas, lembar
// putih bergelombang di bawah. Bahan yang sama dengan Beranda: matahari pagi
// sampai sore, bulan di malam hari, dan bukit yang sama.
//
// Hanya tampilan. Aturan masuk, daftar, dan kode tetap di AuthGate,
// AgentOnboarding, dan EmailCodeEntry.
import React, { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-auth.css';
import { useDayPart } from '../ui/BukitHero';
import AgIcon from '../ui/AgIcon';
import { OverlayPortal } from '../../ui/OverlayPortal';

const SKY_TOP = '#0F4724';

/** Bilah status HP ikut hijau selama layar ini tampil. */
function useSkyStatusBar() {
  useLayoutEffect(() => {
    const metas = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = metas.map(m => m.content);
    metas.forEach(m => { m.content = SKY_TOP; });
    return () => { metas.forEach((m, i) => { m.content = before[i]; }); };
  }, []);
}

/**
 * Layar baru mulai dari atas, juga bila yang sebelumnya tergulir, dan pembaca
 * layar pindah ke judulnya bila tombol yang tadi ditekan sudah tidak ada.
 */
function useFreshStart(screen: string) {
  const title = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { window.scrollTo?.(0, 0); }, [screen]);
  useEffect(() => {
    if (!document.activeElement || document.activeElement === document.body) title.current?.focus({ preventScroll: true });
  }, [screen]);
  return title;
}

export const PartnerShell: React.FC<{
  /** Ganti nilainya untuk memainkan gerak masuk lembar lagi. */
  screen: string;
  title: string;
  lead?: React.ReactNode;
  /** 1 sampai 3 menampilkan garis kemajuan pendaftaran. */
  step?: 1 | 2 | 3;
  stepLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Langit lebih pendek untuk layar yang isinya panjang. */
  compact?: boolean;
  children: React.ReactNode;
}> = ({ screen, title, lead, step, stepLabel, onBack, backLabel = 'Kembali', compact, children }) => {
  const night = useDayPart() === 'malam';
  useSkyStatusBar();
  const titleRef = useFreshStart(screen);
  return (
    <main className="pa" data-screen={screen} data-compact={compact || undefined}>
      <div className="pa__sky" aria-hidden="true">
        <img className="pa__orb" src={`/art/bukit/${night ? 'bulan' : 'matahari'}.webp`} alt="" width={320} height={320} decoding="async" draggable={false} />
        <img
          className="pa__hills" src="/art/bukit/bukit-780.webp"
          srcSet="/art/bukit/bukit-780.webp 780w, /art/bukit/bukit-1170.webp 1170w" sizes="100vw"
          alt="" width={1170} height={504} decoding="async" draggable={false}
        />
      </div>
      <div className="pa__top">
        {onBack && (
          <button type="button" className="pa__back" onClick={onBack} aria-label={backLabel}><AgIcon name="back" size={20} strokeWidth={2.2} /></button>
        )}
        <p className="pa__brand"><img src="/logo-sm.png" alt="" width={26} height={26} />SurePath Mitra</p>
      </div>
      <div className="pa__sheet">
        <svg className="pa__edge" viewBox="0 0 390 32" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          <path d="M0 16C70 -2 140 0 200 12S330 30 390 10V33H0z" />
        </svg>
        <div className="pa__body" key={screen}>
          {step && (
            <div className="pa__steps" role="img" aria-label={stepLabel}>
              {[1, 2, 3].map(n => <i key={n} data-state={n < step ? 'done' : n === step ? 'now' : 'todo'} />)}
            </div>
          )}
          <h1 ref={titleRef} tabIndex={-1} className="pa__title">{title}</h1>
          {lead && <p className="pa__lead">{lead}</p>}
          {children}
        </div>
      </div>
    </main>
  );
};

/**
 * Lembar putih di atas layar yang sedang dipakai, latarnya kabur (v2.93.0).
 * Untuk data yang diminta tepat saat dipakai: mitra tidak kehilangan tempatnya,
 * dan selalu ada jalan keluar.
 */
export const PartnerSheet: React.FC<{
  title: string;
  lead?: React.ReactNode;
  onClose: () => void;
  closeLabel: string;
  children: React.ReactNode;
}> = ({ title, lead, onClose, closeLabel, children }) => {
  const titleId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    heading.current?.focus({ preventScroll: true });
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => { root.style.overflow = overflow; before?.focus?.({ preventScroll: true }); };
  }, []);
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
  return (
    <OverlayPortal>
      <div className="pa pa-lay" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={onKey}>
        {/* Sentuhan di luar lembar tidak menutupnya: isian yang sudah diketik tidak hilang. */}
        <div className="sp-scrim pa-lay__scrim" aria-hidden="true" />
        <div className="pa-lay__sheet">
          <button type="button" className="pa-lay__close" onClick={onClose} aria-label={closeLabel}><AgIcon name="close" size={18} strokeWidth={2.2} managedId={false} /></button>
          <h2 id={titleId} ref={heading} tabIndex={-1} className="pa__title">{title}</h2>
          {lead && <p className="pa__lead">{lead}</p>}
          {children}
        </div>
      </div>
    </OverlayPortal>
  );
};

type InputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, 'id' | 'className'>;

export const PartnerField: React.FC<InputProps & {
  label: string;
  /** Pesan di bawah kolom; merah bila `bad`. */
  hint?: React.ReactNode;
  bad?: boolean;
  trailing?: React.ReactNode;
}> = ({ label, hint, bad, trailing, ...input }) => {
  const id = useId();
  return (
    <div className="pa__field" data-bad={bad || undefined}>
      <label htmlFor={id}>{label}</label>
      <div className="pa__box">
        <input id={id} aria-invalid={bad || undefined} aria-describedby={hint ? `${id}-hint` : undefined} {...input} />
        {trailing}
      </div>
      {hint && <div id={`${id}-hint`} className="pa__hint">{hint}</div>}
    </div>
  );
};

/** Kolom kata sandi: satu kali ketik, bisa dilihat, dan memberi tahu Caps Lock. */
export const PartnerPassword: React.FC<InputProps & {
  label: string;
  en: boolean;
  hint?: React.ReactNode;
  bad?: boolean;
}> = ({ en, hint, ...rest }) => {
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const watchCaps = (e: React.KeyboardEvent<HTMLInputElement>) => setCaps(Boolean(e.getModifierState?.('CapsLock')));
  return (
    <PartnerField
      {...rest}
      type={shown ? 'text' : 'password'}
      autoCapitalize="none" autoCorrect="off" spellCheck={false}
      onKeyDown={watchCaps} onKeyUp={watchCaps}
      hint={caps || hint ? <>{caps && <p className="pa__caps">{en ? 'Caps Lock is on' : 'Caps Lock sedang aktif'}</p>}{hint}</> : undefined}
      trailing={(
        <button
          type="button" className="pa__eye" onClick={() => setShown(v => !v)} aria-pressed={shown}
          aria-label={shown ? (en ? 'Hide password' : 'Sembunyikan kata sandi') : (en ? 'Show password' : 'Tampilkan kata sandi')}
        >
          <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" /><circle cx="12" cy="12" r="2.8" />
            {shown && <path d="M4 20 20 4" />}
          </svg>
        </button>
      )}
    />
  );
};

/** Syarat yang tercentang selagi mengetik. */
export const PartnerRules: React.FC<{ en: boolean; items: readonly (readonly [ok: boolean, label: string])[] }> = ({ en, items }) => (
  <ul className="pa__rules">
    {items.map(([ok, label]) => (
      <li key={label} data-ok={ok || undefined}>
        <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true"><path d="m3.5 8.5 3 3 6-7" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" /></svg>
        {label}
        <span className="sr-only">{ok ? (en ? ', done' : ', sudah') : (en ? ', not yet' : ', belum')}</span>
      </li>
    ))}
  </ul>
);

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean; busyLabel?: string; second?: boolean };
export const PartnerButton = forwardRef<HTMLButtonElement, ButtonProps>(({
  busy, busyLabel, second, disabled, children, type = 'button', ...rest
}, ref) => (
  <button ref={ref} type={type} className={second ? 'pa__btn pa__btn--second' : 'pa__btn'} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
    {busy ? <><span className="pa__spin" aria-hidden="true" />{busyLabel}</> : children}
  </button>
));
PartnerButton.displayName = 'PartnerButton';

export const PartnerAlert: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p role="alert" className="pa__alert"><AgIcon name="warning" size={18} managedId={false} /><span>{children}</span></p>
);

export default PartnerShell;
