// HeartPop — tombol suka/favorit: hati membal dan memercikkan partikel kecil.
import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Heart } from 'lucide-react';
import { useCalm } from './useReducedMotionSafe';
import { useHaptic } from '../useHaptic';

export interface HeartPopProps {
  active?: boolean;
  defaultActive?: boolean;
  onChange?: (active: boolean) => void;
  size?: number;
  label?: string;
}

const SPARKS = [0, 60, 120, 180, 240, 300];

export const HeartPop: React.FC<HeartPopProps> = ({ active, defaultActive = false, onChange, size = 22, label = 'Favorit' }) => {
  const [inner, setInner] = useState(defaultActive);
  const on = active ?? inner;
  const [burst, setBurst] = useState(0);
  const calm = useCalm();
  const haptic = useHaptic();

  const toggle = () => {
    const next = !on;
    if (active === undefined) setInner(next);
    if (next) { setBurst((b) => b + 1); haptic.success(); } else haptic.tap();
    onChange?.(next);
  };

  return (
    <button
      type="button"
      aria-pressed={on}
      aria-label={label}
      onClick={toggle}
      className="relative inline-flex items-center justify-center rounded-full p-2 text-rose-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--sp-forest)]"
    >
      <motion.span
        key={on ? 'on' : 'off'}
        initial={calm ? false : { scale: on ? 0.5 : 1 }}
        animate={{ scale: 1 }}
        transition={{ type: 'spring', stiffness: 500, damping: 12 }}
        className="inline-flex"
      >
        <Heart size={size} fill={on ? 'currentColor' : 'none'} strokeWidth={2.2} />
      </motion.span>
      <AnimatePresence>
        {!calm && on && SPARKS.map((deg) => (
          <motion.i
            key={`${burst}-${deg}`}
            aria-hidden
            className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 rounded-full bg-[var(--sp-leaf)]"
            initial={{ x: 0, y: 0, opacity: 1, scale: 1 }}
            animate={{
              x: Math.cos((deg * Math.PI) / 180) * (size * 0.95),
              y: Math.sin((deg * Math.PI) / 180) * (size * 0.95),
              opacity: 0,
              scale: 0.3,
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.5, ease: 'easeOut' }}
          />
        ))}
      </AnimatePresence>
    </button>
  );
};

export default HeartPop;
