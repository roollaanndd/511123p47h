// AnimatedIcon — membungkus ikon lucide dengan gerak halus (bounce/wiggle/pulse/float).
// Gerak berhenti otomatis bila pengguna meminta animasi dikurangi.
import React from 'react';
import { motion, type TargetAndTransition } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { useCalm } from './useReducedMotionSafe';

export type IconMotion = 'bounce' | 'wiggle' | 'pulse' | 'float';

const MOTIONS: Record<IconMotion, { hover: TargetAndTransition; idle?: TargetAndTransition }> = {
  bounce: { hover: { y: [0, -5, 0], transition: { duration: 0.45 } } },
  wiggle: { hover: { rotate: [0, -14, 12, -8, 0], transition: { duration: 0.5 } } },
  pulse: { hover: { scale: [1, 1.18, 1], transition: { duration: 0.4 } }, idle: { scale: [1, 1.06, 1], transition: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' } } },
  float: { hover: { y: -3 }, idle: { y: [0, -3, 0], transition: { duration: 3.2, repeat: Infinity, ease: 'easeInOut' } } },
};

export interface AnimatedIconProps {
  icon: LucideIcon;
  motionType?: IconMotion;
  size?: number;
  /** Jalankan gerak diam (idle) terus-menerus, bukan hanya saat disentuh. */
  idle?: boolean;
  className?: string;
  strokeWidth?: number;
}

export const AnimatedIcon: React.FC<AnimatedIconProps> = ({ icon: Icon, motionType = 'bounce', size = 22, idle = false, className, strokeWidth = 2.2 }) => {
  const calm = useCalm();
  const m = MOTIONS[motionType];
  return (
    <motion.span
      aria-hidden
      className="inline-flex"
      whileHover={calm ? undefined : m.hover}
      whileTap={calm ? undefined : { scale: 0.9 }}
      animate={!calm && idle ? m.idle : undefined}
    >
      <Icon size={size} strokeWidth={strokeWidth} className={className} />
    </motion.span>
  );
};

export default AnimatedIcon;
