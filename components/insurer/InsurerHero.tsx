// InsurerHero — reusable premium hero card (v2.7.59 redesign).
//
// Emerald bank-grade gradient dengan dekorasi concentric rings + pulsing
// status dot. Dipakai di Dashboard; bisa diadopsi tab lain yang butuh
// "command center" feel. Konten di dalam fleksibel via children, tapi
// heading + eyebrow + description sudah distandarkan.
//
// Dekorasi di-position absolute di dalam clip-overflow, jadi tidak
// mendorong konten. Prefers-reduced-motion mematikan animasi pulse.
import React from 'react';

interface Props {
  /** Teks eyebrow kecil di atas judul (uppercase, letter-spaced). */
  eyebrow: string;
  /** Judul utama — biasanya nama insurer. */
  title: string;
  /** Deskripsi 1–2 baris di bawah judul. */
  description?: React.ReactNode;
  /** Chip pills row di bawah deskripsi (optional). */
  chips?: React.ReactNode;
  /** Toolbar aksi kanan-atas (mis. privacy eye, export CSV, refresh). */
  actions?: React.ReactNode;
  /** Extra content di luar slot standar. */
  children?: React.ReactNode;
  /** Pulse dot indicator next to eyebrow. Default true. */
  pulse?: boolean;
}

const InsurerHero: React.FC<Props> = ({
  eyebrow, title, description, chips, actions, children, pulse = true,
}) => {
  return (
    <section
      className="relative isolate overflow-hidden rounded-[24px] border border-neutral-200/80 dark:border-white/10 text-neutral-900 dark:text-white shadow-sm bg-white dark:bg-neutral-900"
      style={{ background: 'var(--ds-admin-hero, #ffffff)' }}
    >
      {/* Editorial architectural fintech photograph + neutral legibility scrim */}
      <img
        src="/art/heroes/insurer-hero.webp"
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-right opacity-85 dark:opacity-30 -z-10"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-white via-white/92 to-white/25 dark:from-neutral-900 dark:via-neutral-900/90 dark:to-neutral-900/35"
      />

      <div className="relative z-10 px-6 py-6 sm:px-7 sm:py-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 text-left">
            <div className="flex items-center gap-2">
              {pulse && (
                <span
                  className="inline-block w-2 h-2 rounded-full bg-emerald-600 dark:bg-emerald-400"
                  style={{ animation: 'spHeroPulse 2s ease-in-out infinite' }}
                />
              )}
              <p className="text-2xs font-bold uppercase tracking-[0.16em] text-neutral-600 dark:text-neutral-300">
                {eyebrow}
              </p>
            </div>
            <h1 className="mt-2 text-[28px] font-bold tracking-tight leading-[1.15] text-neutral-900 dark:text-white">
              {title}
            </h1>
            {description && (
              <p className="mt-2 text-[14px] text-neutral-600 dark:text-neutral-300 leading-[1.5]">
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-2 shrink-0">
              {actions}
            </div>
          )}
        </div>
        {children}
        {chips && (
          <div className="mt-4 pt-3.5 border-t border-neutral-200/80 dark:border-white/15 flex flex-wrap items-center gap-2">
            {chips}
          </div>
        )}
      </div>

      <style>{`
        @keyframes spHeroPulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.55; transform: scale(1.35); }
        }
        @media (prefers-reduced-motion: reduce) {
          [style*="spHeroPulse"] { animation: none !important; }
        }
      `}</style>
    </section>
  );
};

// Chip helper — crisp light tint in Polished White mode + translucent glass in dark mode
export const InsurerHeroChip: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'amber' | 'emerald';
}> = ({ children, tone = 'neutral' }) => {
  const toneCls = tone === 'amber'
    ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/25'
    : tone === 'emerald'
    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-ds-admin-lime/20 dark:text-ds-admin-lime dark:border-ds-admin-lime/25'
    : 'bg-neutral-100/90 text-neutral-700 border border-neutral-200/80 dark:bg-white/10 dark:text-white/95 dark:border-white/15';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold backdrop-blur-sm ${toneCls}`}>
      {children}
    </span>
  );
};

export default InsurerHero;
