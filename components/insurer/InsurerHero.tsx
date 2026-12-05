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
      className="relative overflow-hidden rounded-[1.75rem] text-white shadow-ds-md"
      style={{
        background: 'var(--ds-admin-hero, linear-gradient(120deg, #0f3d31, #076653))',
      }}
    >
      {/* Decorative concentric rings — aligned with Admin Dashboard hero */}
      <div
        aria-hidden
        className="absolute pointer-events-none"
        style={{ top: -60, right: -60, width: 220, height: 220, borderRadius: '50%', background: 'radial-gradient(circle, rgba(227,239,38,0.14), transparent 65%)' }}
      />
      <svg
        aria-hidden
        className="absolute pointer-events-none"
        style={{ top: -40, right: -40, width: 220, height: 220 }}
        viewBox="0 0 220 220"
        fill="none"
      >
        <circle cx="180" cy="40" r="90" stroke="rgba(255,255,255,0.09)" strokeWidth="1.5" />
        <circle cx="180" cy="40" r="64" stroke="rgba(255,255,255,0.11)" strokeWidth="1.5" />
        <circle cx="180" cy="40" r="36" stroke="rgba(255,255,255,0.14)" strokeWidth="1.5" />
      </svg>

      <div className="relative z-10 px-6 py-6 sm:px-7 sm:py-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {pulse && (
                <span
                  className="inline-block w-2 h-2 rounded-full bg-ds-admin-lime"
                  style={{ animation: 'spHeroPulse 2s ease-in-out infinite' }}
                />
              )}
              <p className="text-2xs font-black uppercase tracking-[0.22em] text-ds-admin-lime">
                {eyebrow}
              </p>
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-black tracking-tight leading-tight">
              {title}
            </h1>
            {description && (
              <p className="mt-2 text-xs sm:text-sm text-white/85 leading-relaxed">
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="flex items-center gap-1.5 shrink-0">
              {actions}
            </div>
          )}
        </div>
        {children}
        {chips && (
          <div className="mt-4 pt-3.5 border-t border-white/15 flex flex-wrap items-center gap-2">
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

// Chip helper — biar call site bersih di Dashboard/Orders/dll
export const InsurerHeroChip: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'amber' | 'emerald';
}> = ({ children, tone = 'neutral' }) => {
  const toneCls = tone === 'amber'
    ? 'bg-amber-400/20 text-amber-100 border border-amber-300/25'
    : tone === 'emerald'
    ? 'bg-ds-admin-lime/20 text-ds-admin-lime border border-ds-admin-lime/25'
    : 'bg-white/10 text-white/95 border border-white/15';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold backdrop-blur-sm ${toneCls}`}>
      {children}
    </span>
  );
};

export default InsurerHero;
