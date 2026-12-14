// SlideToConfirm — geser kenop ke ujung kanan untuk menyetujui (gaya OVO/DANA).
// Keyboard: fokus lalu tekan Enter/Spasi/→ agar tetap dapat diakses.
import React, { useRef, useState } from 'react';
import { motion, useMotionValue, useTransform, animate } from 'motion/react';
import { ChevronsRight, Check } from 'lucide-react';
import { useHaptic } from '../useHaptic';
import { useCalm } from './useReducedMotionSafe';

export interface SlideToConfirmProps {
  label: string;
  doneLabel?: string;
  onConfirm: () => void | Promise<void>;
  disabled?: boolean;
  className?: string;
}

const KNOB = 52;

export const SlideToConfirm: React.FC<SlideToConfirmProps> = ({
  label, doneLabel = 'Terkonfirmasi', onConfirm, disabled, className = '',
}) => {
  const track = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const [done, setDone] = useState(false);
  const haptic = useHaptic();
  const calm = useCalm();
  const max = () => Math.max(0, (track.current?.clientWidth ?? 280) - KNOB - 8);
  const fill = useTransform(x, (v) => v + KNOB + 4);
  const textOpacity = useTransform(x, (v) => Math.max(0, 1 - v / Math.max(1, max() * 0.6)));

  const finish = async () => {
    if (disabled || done) return;
    setDone(true);
    haptic.success();
    animate(x, max(), { duration: calm ? 0 : 0.15 });
    await onConfirm();
  };

  const release = () => {
    if (done) return;
    if (x.get() >= max() * 0.9) void finish();
    else { haptic.tap(); animate(x, 0, { type: 'spring', stiffness: 500, damping: 32 }); }
  };

  return (
    <div
      ref={track}
      className={`relative h-[60px] w-full overflow-hidden rounded-full bg-[var(--sp-forest-tint)] ${disabled ? 'opacity-50' : ''} ${className}`}
    >
      <motion.div aria-hidden className="absolute inset-y-0 left-0 rounded-full bg-[var(--sp-forest)]" style={{ width: fill }} />
      <motion.span
        className="pointer-events-none absolute inset-0 flex items-center justify-center pl-8 text-sm font-extrabold text-[var(--sp-forest)]"
        style={{ opacity: done ? 0 : textOpacity }}
      >
        {label}
      </motion.span>
      {done && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center gap-2 text-sm font-extrabold text-white">
          <Check size={16} /> {doneLabel}
        </span>
      )}
      <motion.button
        type="button"
        role="slider"
        aria-label={`${label} — geser ke kanan`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={done ? 100 : 0}
        disabled={disabled || done}
        drag={disabled || done ? false : 'x'}
        dragConstraints={{ left: 0, right: max() }}
        dragElastic={0}
        dragMomentum={false}
        style={{ x, width: KNOB, height: KNOB }}
        onDragEnd={release}
        onKeyDown={(e) => { if (['Enter', ' ', 'ArrowRight'].includes(e.key)) { e.preventDefault(); void finish(); } }}
        className="absolute left-1 top-1 flex items-center justify-center rounded-full bg-white text-[var(--sp-forest)] shadow-md touch-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sp-forest)]"
      >
        <ChevronsRight size={22} />
      </motion.button>
    </div>
  );
};

export default SlideToConfirm;
