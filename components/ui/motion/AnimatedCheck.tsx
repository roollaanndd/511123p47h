// AnimatedCheck — lingkaran tumbuh lalu centang digambar. Untuk konfirmasi sukses.
import React from 'react';
import { motion } from 'motion/react';
import { useCalm } from './useReducedMotionSafe';

export interface AnimatedCheckProps {
  size?: number;
  tone?: 'forest' | 'leaf' | 'white';
  className?: string;
}

const TONES = {
  forest: { bg: 'var(--sp-forest)', fg: 'white' },
  leaf: { bg: 'var(--sp-leaf)', fg: 'white' },
  white: { bg: 'white', fg: 'var(--sp-forest)' },
} as const;

export const AnimatedCheck: React.FC<AnimatedCheckProps> = ({ size = 64, tone = 'forest', className }) => {
  const calm = useCalm();
  const c = TONES[tone];
  return (
    <motion.svg
      role="img"
      aria-label="Berhasil"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      initial={calm ? false : { scale: 0.6, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
    >
      <circle cx="32" cy="32" r="30" fill={c.bg} />
      <motion.path
        d="M19 33.5l9 9 17-20"
        fill="none"
        stroke={c.fg}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={calm ? false : { pathLength: 0 }}
        animate={{ pathLength: 1 }}
        transition={{ delay: 0.18, duration: 0.38, ease: 'easeOut' }}
      />
    </motion.svg>
  );
};

export default AnimatedCheck;
