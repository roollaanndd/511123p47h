import React from 'react';
import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react';

/**
 * Pathy, maskot SurePath: perisai hijau lembut dengan tunas daun dan wajah
 * di panel terang (digambar ulang v2.23.2).
 * Aset SVG statis di public/art/mascot (dibuat oleh
 * scripts/art/build-brand-art.mjs, karya orisinal; lisensi di
 * public/art/LICENSE.md). Lihat docs/DESIGN_SYSTEM.md §13 untuk kapan
 * memakai pose mana.
 *
 * Dekoratif secara default (alt kosong): teks di sebelahnya yang membawa
 * makna. Berikan `label` bila maskot berdiri sendiri.
 */
export type MascotPose = 'wave' | 'think' | 'celebrate' | 'search' | 'oops';

export type MascotMotion =
  | 'auto'
  | 'idle'
  | 'wave'
  | 'think'
  | 'celebrate'
  | 'search'
  | 'oops'
  | 'dash'
  | 'none';

export const MASCOT_POSES: readonly MascotPose[] = ['wave', 'think', 'celebrate', 'search', 'oops'];

export interface MascotProps {
  pose?: MascotPose;
  size?: number;
  label?: string;
  className?: string;
  /** Gaya gerak Pathy. 'auto' memilih gerak yang cocok dengan pose; 'dash' berlari ngebut ke kiri. */
  motionStyle?: MascotMotion;
  /** Tampilkan bayangan lantai yang bernapas mengikuti gerak Pathy. */
  shadow?: boolean;
  /** Muat instan tanpa lazy-loading (untuk layar splash, loading, dan sukses login/PIN). */
  eager?: boolean;
}

const MOTION_CONFIG: Record<Exclude<MascotMotion, 'auto' | 'none'>, TargetAndTransition> = {
  idle: {
    y: [0, -4, 0],
    transition: { duration: 3.0, repeat: Infinity, ease: 'easeInOut' },
  },
  wave: {
    y: [0, -5, 0],
    rotate: [0, -3, 2.5, 0],
    transition: { duration: 2.8, repeat: Infinity, ease: 'easeInOut' },
  },
  think: {
    y: [0, -4, 0],
    rotate: [-2.2, 2.2, -2.2],
    transition: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' },
  },
  celebrate: {
    y: [0, -10, 0, -4, 0],
    scale: [1, 1.06, 0.98, 1.03, 1],
    rotate: [0, -4, 4, -2, 0],
    transition: { duration: 0.95, ease: [0.22, 1, 0.36, 1] },
  },
  search: {
    x: [0, -3, 3, 0],
    rotate: [0, -2, 2, 0],
    transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
  },
  oops: {
    x: [0, -4, 4, -2, 2, 0],
    rotate: [0, -3, 3, -1.5, 0],
    transition: { duration: 0.65, ease: 'easeInOut' },
  },
  // Berlari ngebut ke kiri: ancang-ancang singkat ke kanan lalu melesat cepat ke kiri.
  dash: {
    x: [0, 12, -220],
    y: [0, 2, -6],
    rotate: [0, 7, -14],
    scaleX: [1, 0.94, 1.14],
    scaleY: [1, 1.04, 0.92],
    opacity: [1, 1, 0],
    transition: {
      duration: 0.48,
      times: [0, 0.24, 1],
      ease: [0.32, 0, 0.67, 0],
    },
  },
};

export const Mascot: React.FC<MascotProps> = ({
  pose = 'wave',
  size = 96,
  label,
  className = '',
  motionStyle = 'auto',
  shadow = false,
  eager = false,
}) => {
  const reduce = useReducedMotion();
  const resolvedMotion: Exclude<MascotMotion, 'auto'> =
    motionStyle === 'auto' ? pose : motionStyle;
  const shouldAnimate = !reduce && resolvedMotion !== 'none';
  const animateProps = shouldAnimate ? MOTION_CONFIG[resolvedMotion] : undefined;
  const isDash = shouldAnimate && resolvedMotion === 'dash';

  return (
    <span
      className={`relative inline-flex flex-col items-center justify-center select-none shrink-0 ${className}`}
      style={{ width: size, minHeight: size }}
    >
      {isDash && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 flex flex-col justify-center gap-1.5"
        >
          {[0, 1, 2].map((i) => (
            <motion.span
              key={i}
              initial={{ opacity: 0, x: 0, scaleX: 0.3 }}
              animate={{ opacity: [0, 0.85, 0], x: [0, 28 + i * 8, 56 + i * 10], scaleX: [0.4, 1.2, 0.2] }}
              transition={{ duration: 0.38, delay: 0.08 + i * 0.03, ease: 'easeOut' }}
              className={`block h-[2.5px] rounded-full origin-left ${i === 2 ? 'bg-amber-600' : 'bg-emerald-500'}`}
              style={{
                width: i === 1 ? 34 : 22,
              }}
            />
          ))}
        </span>
      )}
      <motion.img
        src={`/art/mascot/pathy-${pose}.svg`}
        width={size}
        height={size}
        alt={label ?? ''}
        aria-hidden={label ? undefined : true}
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
        draggable={false}
        animate={animateProps}
        className="relative z-10 select-none shrink-0"
      />
      {shadow && (
        <motion.span
          aria-hidden="true"
          className="mt-1 block rounded-full"
          style={{
            width: Math.round(size * 0.56),
            height: Math.max(6, Math.round(size * 0.09)),
            background: 'rgba(24, 112, 56, 0.16)',
            filter: 'blur(2px)',
          }}
          animate={
            !shouldAnimate
              ? undefined
              : isDash
                ? { opacity: [0.8, 0.5, 0], x: [0, 8, -140], scaleX: [1, 0.9, 1.4] }
                : { scaleX: [1, 0.82, 1], opacity: [0.85, 0.45, 0.85] }
          }
          transition={
            isDash
              ? { duration: 0.46, times: [0, 0.24, 1], ease: [0.32, 0, 0.67, 0] }
              : { duration: 2.6, repeat: Infinity, ease: 'easeInOut' }
          }
        />
      )}
    </span>
  );
};

export default Mascot;
