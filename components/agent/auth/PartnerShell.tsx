// Rangka layar masuk dan daftar mitra: satu foto jalan senja di atas
// (PartnerStage, v2.101.0), lembar putih berisi formulirnya di bawah.
//
// Hanya tampilan. Aturan masuk, daftar, dan kode tetap di AuthGate,
// AgentOnboarding, dan EmailCodeEntry.
import React, { forwardRef, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import '../../../src/styles/agent-auth.css';
import AgIcon from '../ui/AgIcon';
import { OverlayPortal } from '../../ui/OverlayPortal';
import { PartnerStageHost, useStage, type StageLamp } from './PartnerStage';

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

interface ShellProps {
  /** Ganti nilainya untuk memainkan gerak masuk isi lembar lagi. */
  screen: string;
  title: string;
  lead?: React.ReactNode;
  /** 1 sampai 3 menampilkan garis kemajuan pendaftaran. */
  step?: 1 | 2 | 3;
  stepLabel?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Foto lebih pendek untuk layar yang isinya panjang. */
  compact?: boolean;
  /** Lampu mobil di foto: menunggu server atau ditolak. */
  lamp?: Extract<StageLamp, 'idle' | 'busy' | 'bad'>;
  children: React.ReactNode;
}

const ShellScreen: React.FC<ShellProps> = ({
  screen, title, lead, step, stepLabel, onBack, backLabel = 'Kembali', compact, lamp = 'idle', children,
}) => {
  const stage = useStage();
  const titleRef = useFreshStart(screen);
  const view = useRef<HTMLDivElement>(null);
  const [first] = useState(() => stage?.isFirstSheet() ?? false);
  useLayoutEffect(() => {
    stage?.pose('sheet');
    const el = view.current;
    if (!stage || !el) return undefined;
    const measure = () => stage.band(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, [stage]);
  useEffect(() => { stage?.sheetShown(); }, [stage]);
  useEffect(() => { stage?.lamp(lamp); }, [stage, lamp]);
  return (
    <main className="pa pa--foto" data-screen={screen} data-compact={compact || undefined} data-first={first || undefined}>
      <div ref={view} className="pa__view" aria-hidden="true" onClick={e => stage?.touch(e.clientX, e.clientY)} />
      <div className="pa__top">
        {onBack && (
          <button type="button" className="pa__back" onClick={onBack} aria-label={backLabel}><AgIcon name="back" size={20} strokeWidth={2.2} /></button>
        )}
        <PartnerBrand />
      </div>
      <div className="pa__sheet">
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

/** Dibuka dari /agapps, panggungnya sudah ada; dari tautan email, dipasang di sini. */
export const PartnerShell: React.FC<ShellProps> = (props) => (
  useStage() ? <ShellScreen {...props} /> : <PartnerStageHost><ShellScreen {...props} /></PartnerStageHost>
);

export const PartnerBrand: React.FC = () => (
  <p className="pa__brand"><img src="/logo-sm.png" alt="" width={34} height={34} />SurePath Mitra</p>
);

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
