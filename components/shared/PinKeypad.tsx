// PinKeypad — papan angka 3×4 untuk layar PIN (v2.25.0, animasi v2.25.1).
//
// Tombol besar ala aplikasi bank, jadi PIN bisa diisi dengan satu jempol tanpa
// keyboard HP menutupi separuh layar. Keyboard fisik tetap jalan lewat input
// tersembunyi di CodeDigits.
//
// v2.25.1: tiap tekan terasa — tombol mengecil sedikit dengan pegas, riak
// hijau muncul dari titik jari, dan HP bergetar ringan (useHaptic, bisa
// dimatikan lewat sp_haptics_off). Semua gerak dimatikan bila pengguna memilih
// "kurangi gerakan".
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
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const PRESS = { type: 'spring', stiffness: 700, damping: 30, mass: 0.5 } as const;

interface Ripple { id: number; x: number; y: number }

const KeyButton: React.FC<{
  label?: string;
  disabled: boolean;
  onPress: () => void;
  variant: 'digit' | 'ghost';
  children: React.ReactNode;
}> = ({ label, disabled, onPress, variant, children }) => {
  const calm = Boolean(useReducedMotion());
  const [ripples, setRipples] = useState<Ripple[]>([]);
  const nextId = useRef(0);

  const spawnRipple = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (calm || disabled) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const id = nextId.current++;
    setRipples(r => [...r.slice(-2), { id, x: e.clientX - rect.left, y: e.clientY - rect.top }]);
  };

  const base = variant === 'digit'
    ? 'text-2xl font-bold text-ds-ink bg-ds-card2 border border-ds-border hover:bg-brand-50 hover:border-brand-200 dark:hover:bg-white/10'
    : 'text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2';

  return (
    <motion.button
      type="button"
      disabled={disabled}
      aria-label={label}
      onPointerDown={spawnRipple}
      onClick={onPress}
      whileTap={calm || disabled ? undefined : { scale: 0.9 }}
      transition={PRESS}
      className={`relative overflow-hidden h-14 rounded-2xl flex items-center justify-center transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 [-webkit-tap-highlight-color:transparent] ${base}`}
    >
      <AnimatePresence>
        {ripples.map(r => (
          <motion.span
            key={r.id}
            aria-hidden
            initial={{ scale: 0, opacity: 0.35 }}
            animate={{ scale: 1, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            onAnimationComplete={() => setRipples(list => list.filter(x => x.id !== r.id))}
            className="pointer-events-none absolute rounded-full bg-brand-500/30 dark:bg-white/25"
            style={{ left: r.x - 60, top: r.y - 60, width: 120, height: 120 }}
          />
        ))}
      </AnimatePresence>
      <span className="relative">{children}</span>
    </motion.button>
  );
};

const PinKeypad: React.FC<Props> = ({ onDigit, onBackspace, disabled = false, extra }) => {
  const haptic = useHaptic();
  const digit = useCallback((k: string) => { haptic.tap(); onDigit(k); }, [haptic, onDigit]);
  const back = useCallback(() => { haptic.selection(); onBackspace(); }, [haptic, onBackspace]);

  return (
    <div className="grid grid-cols-3 gap-2.5 select-none" role="group" aria-label="Papan angka">
      {KEYS.map(k => (
        <KeyButton key={k} variant="digit" disabled={disabled} onPress={() => digit(k)}>{k}</KeyButton>
      ))}
      <div className="flex items-center justify-center">{extra}</div>
      <KeyButton variant="digit" disabled={disabled} onPress={() => digit('0')}>0</KeyButton>
      <KeyButton variant="ghost" label="Hapus satu angka" disabled={disabled} onPress={back}>
        <Delete size={24} />
      </KeyButton>
    </div>
  );
};

export default PinKeypad;
