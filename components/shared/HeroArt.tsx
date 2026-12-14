// HeroArt — banner ilustrasi "Living Terrace" untuk beranda Agent, B2B, dan Insurer.
// Gambar SVG statis (public/art), dengan versi PNG 2x untuk layar rapat.
// Gerak hanya geser pelan; berhenti bila pengguna meminta animasi dikurangi.
import React from 'react';
import { motion } from 'motion/react';
import { useCalm } from '../ui/motion/useReducedMotionSafe';

export type HeroArtVariant = 'agent' | 'b2b' | 'insurer';

const ALT: Record<HeroArtVariant, string> = {
  agent: 'Bukit berundak hijau dengan perisai perlindungan dan koin',
  b2b: 'Gedung dan armada korporat dengan perisai perlindungan',
  insurer: 'Tumpukan dokumen polis dengan cap persetujuan',
};

export interface HeroArtProps {
  variant: HeroArtVariant;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  className?: string;
}

export const HeroArt: React.FC<HeroArtProps> = ({ variant, eyebrow, title, subtitle, className = '' }) => {
  const calm = useCalm();
  return (
    <section
      aria-label={title}
      className={`relative isolate overflow-hidden rounded-3xl bg-[#187038] ${className}`}
    >
      <div className="relative z-10 p-5 pb-3 sm:p-6 sm:pb-3">
        {eyebrow && <p className="text-2xs font-extrabold uppercase tracking-[0.2em] text-[#d8f0b8]">{eyebrow}</p>}
        <h2 className="mt-1 text-xl font-black leading-tight tracking-tight text-white sm:text-2xl">{title}</h2>
        {subtitle && <p className="mt-1 text-xs font-medium text-white/85 sm:text-sm">{subtitle}</p>}
      </div>
      <div className="relative w-full overflow-hidden" style={{ aspectRatio: '8 / 3' }}>
        <motion.img
          src={`/art/${variant}-hero.svg`}
          srcSet={`/art/${variant}-hero@2x.png 2x`}
          alt={ALT[variant]}
          width={960}
          height={360}
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
          animate={calm ? undefined : { scale: [1.02, 1.06, 1.02], x: [0, -6, 0] }}
          transition={calm ? undefined : { duration: 18, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
    </section>
  );
};

export default HeroArt;
