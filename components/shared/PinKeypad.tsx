// PinKeypad — papan angka 3×4 untuk layar PIN (v2.25.0, animasi v2.25.1,
// frosted glass ala iPhone v2.31.0, ukuran ringkas di layar pendek v2.41.0).
//
// Tombol besar ala aplikasi bank / Lock Screen iOS, jadi PIN bisa diisi dengan
// satu jempol tanpa keyboard HP menutupi separuh layar. Keyboard fisik tetap
// jalan lewat input tersembunyi di CodeDigits.
import React, { useCallback, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Delete } from 'lucide-react';
import { useHaptic } from '../ui/useHaptic';

interface Props {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  disabled?: boolean;
  /** Tombol kiri bawah (mis. "Lupa PIN?"). Kosong = sel dibiarkan kosong. */
  extra?: React.ReactNode;
  /** 'frosted' = lingkaran kaca buram ala iPhone; 'default' = ubin kotak standar. */
  surface?: 'default' | 'frosted';
}

const KEYS: Array<{ k: string; letters: string }> = [
  { k: '1', letters: '' },
  { k: '2', letters: 'ABC' },
  { k: '3', letters: 'DEF' },
  { k: '4', letters: 'GHI' },
  { k: '5', letters: 'JKL' },
  { k: '6', letters: 'MNO' },
  { k: '7', letters: 'PQRS' },
  { k: '8', letters: 'TUV' },
  { k: '9', letters: 'WXYZ' },
];

const PRESS = { type: 'spring', stiffness: 720, damping: 28, mass: 0.45 } as const;

interface Ripple { id: number; x: number; y: number }

const KeyButton: React.FC<{
  label?: string;
  disabled: boolean;
  onPress: () => void;
  variant: 'digit' | 'ghost';
  surface: 'default' | 'frosted';
  children: React.ReactNode;
}> = ({ label, disabled, onPress, variant, surface, children }) => {
  const calm = Boolean(useReducedMotion());
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);

  const spawnRipple = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (calm || disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const id = nextId.current++;
    setRipples(r => [...r.slice(-2), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
  };

  const frostedDigit =
    'mx-auto w-[72px] h-[72px] [@media(max-height:680px)]:w-[62px] [@media(max-height:680px)]:h-[62px] rounded-full text-ds-ink bg-white/65 dark:bg-white/10 backdrop-blur-xl ' +
    'border border-white/75 dark:border-white/15 ' +
    'shadow-[0_10px_28px_-14px_rgba(18,22,28,0.22),inset_0_1px_0_rgba(255,255,255,0.85)] ' +
    'hover:bg-white/85 dark:hover:bg-white/20 active:bg-white dark:active:bg-white/30';

  const frostedGhost =
    'mx-auto w-[72px] h-[72px] [@media(max-height:680px)]:w-[62px] [@media(max-height:680px)]:h-[62px] rounded-full text-ds-ink3 hover:text-ds-ink ' +
    'hover:bg-white/50 dark:hover:bg-white/10';

  const base = surface === 'frosted'
    ? (variant === 'digit' ? frostedDigit : frostedGhost)
    : (variant === 'digit'
      ? 'h-14 rounded-2xl text-2xl font-bold text-ds-ink bg-ds-card2 border border-ds-border hover:bg-brand-50 hover:border-brand-200 dark:hover:bg-white/10'
      : 'h-14 rounded-2xl text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2');

  return (
    <motion.button
      type="button"
      disabled={disabled}
      aria-label={label}
      onPointerDown={spawnRipple}
      onClick={onPress}
      whileTap={calm || disabled ? undefined : { scale: 0.9 }}
      transition={PRESS}
      className={`relative overflow-hidden flex flex-col items-center justify-center transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 [-webkit-tap-highlight-color:transparent] ${base}`}
    >
      <AnimatePresence>
        {ripples.map(r => (
          <motion.span
            key={r.id}
            aria-hidden
            initial={{ scale: 0, opacity: 0.4 }}
            animate={{ scale: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
            onAnimationComplete={() => setRipples(list => list.filter(x => x.id !== r.id))}
            className="pointer-events-none absolute rounded-full bg-brand-500/30 dark:bg-white/30"
            style={{ left: r.x - 60, top: r.y - 60, width: 120, height: 120 }}
          />
        ))}
      </AnimatePresence>
      <span className="relative flex flex-col items-center leading-none">{children}</span>
    </motion.button>
  );
};

const PinKeypad: React.FC<Props> = ({
  onDigit,
  onBackspace,
  disabled = false,
  extra,
  surface = 'default',
}) => {
  const haptic = useHaptic();
  const digit = useCallback((k: string) => { haptic.tap(); onDigit(k); }, [haptic, onDigit]);
  const back = useCallback(() => { haptic.selection(); onBackspace(); }, [haptic, onBackspace]);
  const frosted = surface === 'frosted';

  return (
    <div
      className={`grid grid-cols-3 select-none ${frosted ? 'gap-y-3 [@media(max-height:680px)]:gap-y-2 gap-x-5 max-w-[272px] mx-auto' : 'gap-2.5'}`}
      role="group"
      aria-label="Papan angka"
    >
      {KEYS.map(({ k, letters }) => (
        <KeyButton key={k} label={k} variant="digit" surface={surface} disabled={disabled} onPress={() => digit(k)}>
          <span className={frosted ? 'text-[1.75rem] font-semibold tracking-tight tabular-nums' : ''}>{k}</span>
          {frosted && letters && (
            <span aria-hidden="true" className="mt-1 text-2xs font-bold tracking-[0.18em] text-ds-ink3/70">{letters}</span>
          )}
        </KeyButton>
      ))}
      <div className="flex items-center justify-center">{extra}</div>
      <KeyButton label="0" variant="digit" surface={surface} disabled={disabled} onPress={() => digit('0')}>
        <span className={frosted ? 'text-[1.75rem] font-semibold tracking-tight tabular-nums' : ''}>0</span>
      </KeyButton>
      <KeyButton variant="ghost" surface={surface} label="Hapus satu angka" disabled={disabled} onPress={back}>
        <Delete size={24} />
      </KeyButton>
    </div>
  );
};

export default PinKeypad;
