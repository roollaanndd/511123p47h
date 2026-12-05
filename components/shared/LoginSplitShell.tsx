// LoginSplitShell.tsx — shared executive split-screen login shell for
// Agent (/agapps), Customer (/custapp), Admin (/admin), Operator (/operatorapp),
// and Insurer (/insurerapp) portals. Aligned with the Admin Dashboard emerald
// forest design system (--ds-admin-hero, --ds-admin-forest, --ds-admin-lime).
// B2BLogin.tsx remains intentionally separate and untouched.
import React from 'react';
import { ChevronLeft } from 'lucide-react';
import { AdminStyles } from '../admin/dashboard/ui';

export interface LoginFeatureItem {
  icon: React.ReactNode;
  title: string;
  desc: string;
}

export interface LoginSplitShellProps {
  /** Small uppercase eyebrow above desktop hero & card header. */
  eyebrow: string;
  /** Accessible main <h1> heading (e.g. "Admin Portal", "Operator App"). */
  portalTitle: string;
  /** Short subtitle displayed under the portal heading. */
  portalSubtitle: string;
  /** Editorial display headline shown in the left desktop brand panel. */
  heroHeadline: React.ReactNode;
  /** Supporting description in the left desktop brand panel. */
  heroDescription: string;
  /** Feature highlights rendered in the left desktop brand panel. */
  features: LoginFeatureItem[];
  /** Live session badge text in the top-right corner (e.g. "Admin Session"). */
  sessionLabel: string;
  /** Brand emblem rendered inside the frosted icon tile. */
  brandMark: React.ReactNode;
  /** Footer trust caption at the bottom of the left desktop panel. */
  brandFooter?: string;
  /** Optional back handler for top-left "Kembali" button. */
  onBack?: () => void;
  /** Optional custom label for the back button. */
  backLabel?: string;
  /** Optional footer block below the form card (e.g. OJK / security badges). */
  cardFooter?: React.ReactNode;
  /** Max width of the form container (default max-w-[420px]). */
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const LOGIN_INPUT_CLS =
  'sp-login-field block w-full h-12 rounded-2xl text-sm text-slate-900 placeholder:text-slate-400 outline-none';

export const LOGIN_CTA_STYLE: React.CSSProperties = {
  background: 'var(--ds-admin-hero, linear-gradient(125deg, #0b3329 0%, #0f3d31 52%, #076653 100%))',
  color: '#f0fdf4',
  boxShadow: '0 14px 30px -14px rgba(7, 102, 83, 0.58)',
};

const LoginSplitShell: React.FC<LoginSplitShellProps> = ({
  eyebrow,
  portalTitle,
  portalSubtitle,
  heroHeadline,
  heroDescription,
  features,
  sessionLabel,
  brandMark,
  brandFooter = `PT Ruang Proteksi Indonesia · OJK Registered · ${new Date().getFullYear()}`,
  onBack,
  backLabel = 'Kembali',
  cardFooter,
  maxWidthClass = 'max-w-[420px]',
  children,
}) => {
  return (
    <div
      className="min-h-screen w-full flex flex-col lg:flex-row relative overflow-x-hidden"
      style={{ background: '#f5f9f7', fontFamily: "'Sora', sans-serif" }}
    >
      <AdminStyles />
      <style>{`
        @keyframes sp-login-rise {
          from { opacity: 0; transform: translateY(14px) scale(0.988); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes sp-login-pop {
          from { opacity: 0; transform: translateY(8px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes sp-login-pulse {
          0%, 100% { opacity: 1; transform: scale(1); }
          50% { opacity: 0.45; transform: scale(1.32); }
        }
        @keyframes sp-login-drift {
          0%, 100% { transform: translate(0, 0) scale(1); }
          50% { transform: translate(2.5%, -3%) scale(1.06); }
        }
        .sp-login-rise { animation: sp-login-rise 0.52s cubic-bezier(.2,.8,.2,1) both; }
        .sp-login-stagger-1 { animation: sp-login-pop 0.48s cubic-bezier(.2,.8,.2,1) 0.06s both; }
        .sp-login-stagger-2 { animation: sp-login-pop 0.48s cubic-bezier(.2,.8,.2,1) 0.14s both; }
        .sp-login-stagger-3 { animation: sp-login-pop 0.48s cubic-bezier(.2,.8,.2,1) 0.22s both; }
        .sp-login-stagger-4 { animation: sp-login-pop 0.48s cubic-bezier(.2,.8,.2,1) 0.30s both; }
        .sp-login-pulse { animation: sp-login-pulse 2.4s ease-in-out infinite; }
        .sp-login-drift { animation: sp-login-drift 18s ease-in-out infinite; }

        .sp-login-field {
          background: #f8fbf9;
          border: 1px solid rgba(7, 102, 83, 0.16);
          transition: border-color 180ms ease, box-shadow 220ms cubic-bezier(.16,1,.3,1), background-color 180ms ease;
        }
        .sp-login-field:hover:not(:focus) {
          border-color: rgba(7, 102, 83, 0.30);
          background: #ffffff;
        }
        .sp-login-field:focus {
          border-color: #076653;
          background: #ffffff;
          box-shadow: 0 0 0 4px rgba(7, 102, 83, 0.12);
        }

        @media (prefers-reduced-motion: reduce) {
          .sp-login-rise,
          .sp-login-stagger-1,
          .sp-login-stagger-2,
          .sp-login-stagger-3,
          .sp-login-stagger-4,
          .sp-login-pulse,
          .sp-login-drift {
            animation: none !important;
          }
        }
      `}</style>

      {/* ── Left desktop editorial brand panel ─────────────────────────── */}
      <aside
        className="hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between relative overflow-hidden p-11 xl:p-14 text-white shrink-0"
        style={{
          background: 'var(--ds-admin-hero, linear-gradient(130deg, #0b3329 0%, #0f3d31 52%, #076653 100%))',
        }}
      >
        {/* Subtle architectural grid & concentric rings */}
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none opacity-[0.09]"
          style={{
            backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.55) 0px, rgba(255,255,255,0.55) 1px, transparent 1px, transparent 48px)',
          }}
        />
        <div
          aria-hidden
          className="sp-login-drift absolute -top-28 -right-28 w-[26rem] h-[26rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(227,239,38,0.16) 0%, transparent 66%)' }}
        />
        <div
          aria-hidden
          className="absolute -bottom-36 -left-24 w-[24rem] h-[24rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(16,185,129,0.20) 0%, transparent 68%)' }}
        />
        <svg
          aria-hidden
          className="absolute -top-12 -right-12 w-[24rem] h-[24rem] pointer-events-none"
          viewBox="0 0 420 420"
          fill="none"
        >
          <circle cx="340" cy="80" r="175" stroke="rgba(255,255,255,0.08)" strokeWidth="1.5" />
          <circle cx="340" cy="80" r="125" stroke="rgba(255,255,255,0.10)" strokeWidth="1.5" />
          <circle cx="340" cy="80" r="74" stroke="rgba(255,255,255,0.13)" strokeWidth="1.5" />
        </svg>

        {/* Top brand lockup */}
        <div className="relative z-10 sp-login-stagger-1">
          <div className="flex items-center gap-3.5">
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                background: 'rgba(255,255,255,0.12)',
                backdropFilter: 'blur(14px)',
                WebkitBackdropFilter: 'blur(14px)',
                border: '1px solid rgba(255,255,255,0.20)',
              }}
            >
              {brandMark}
            </div>
            <div className="min-w-0">
              <p className="text-lg font-black tracking-tight leading-tight">
                Sure<span className="text-ds-admin-lime">Path</span>
              </p>
              <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-admin-lime/90 mt-0.5 truncate">
                {eyebrow}
              </p>
            </div>
          </div>

          <h2 className="mt-11 text-3xl xl:text-[2.5rem] font-black tracking-tight leading-[1.12]">
            {heroHeadline}
          </h2>
          <p className="mt-4 text-sm text-white/80 leading-relaxed max-w-md">
            {heroDescription}
          </p>
        </div>

        {/* Middle feature highlights */}
        <div className="relative z-10 space-y-4 my-10">
          {features.map((item, idx) => (
            <div
              key={item.title}
              className={`flex items-start gap-3.5 sp-login-stagger-${Math.min(idx + 2, 4)}`}
            >
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 text-ds-admin-lime"
                style={{
                  background: 'rgba(255,255,255,0.10)',
                  border: '1px solid rgba(255,255,255,0.16)',
                }}
              >
                {item.icon}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-white leading-snug">{item.title}</p>
                <p className="text-xs text-white/70 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Bottom trust line */}
        <div className="relative z-10 sp-login-stagger-4">
          <div className="h-px w-full mb-4" style={{ background: 'linear-gradient(90deg, rgba(227,239,38,0.35), transparent)' }} />
          <p className="text-2xs font-bold uppercase tracking-[0.14em] text-white/60">
            {brandFooter}
          </p>
        </div>
      </aside>

      {/* ── Right authentication workspace ─────────────────────────────── */}
      <main
        className="flex-1 relative overflow-hidden flex flex-col items-center justify-center px-4 sm:px-8 py-16 lg:py-12 min-w-0"
        style={{
          paddingTop: 'max(4.5rem, env(safe-area-inset-top))',
          paddingBottom: 'max(2.5rem, env(safe-area-inset-bottom))',
        }}
      >
        {/* Subtle dot-matrix & emerald ambient wash */}
        <div
          aria-hidden
          className="absolute inset-0 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(rgba(7,102,83,0.06) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
        <div
          aria-hidden
          className="absolute -top-24 left-1/2 -translate-x-1/2 w-full max-w-[36rem] h-[22rem] pointer-events-none"
          style={{ background: 'radial-gradient(ellipse, rgba(7,102,83,0.10) 0%, transparent 68%)' }}
        />

        {/* Top navigation bar (Back + Session badge) */}
        <div className="absolute top-5 inset-x-5 sm:top-6 sm:inset-x-7 flex items-center justify-between gap-3 z-20">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="adm-press inline-flex items-center gap-1 text-2xs font-bold uppercase tracking-[0.16em] text-slate-500 hover:text-ds-admin-forest transition-colors"
            >
              <ChevronLeft size={14} />
              {backLabel}
            </button>
          ) : (
            <span />
          )}
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-900/10 bg-white/80 backdrop-blur-md px-3 py-1.5 shadow-sm">
            <span className="sp-login-pulse w-1.5 h-1.5 rounded-full bg-emerald-600" />
            <span className="text-2xs font-bold uppercase tracking-[0.14em] text-slate-600 whitespace-nowrap">
              {sessionLabel}
            </span>
          </div>
        </div>

        {/* Centered card column */}
        <div className={`relative z-10 w-full ${maxWidthClass} sp-login-rise`}>
          {/* Brand emblem & portal heading (single semantic <h1>) */}
          <div className="flex flex-col items-center lg:items-start text-center lg:text-left mb-6">
            <div className="lg:hidden mb-4">
              <div
                className="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto shadow-ds-md"
                style={{
                  background: 'var(--ds-admin-hero, linear-gradient(125deg, #0b3329, #076653))',
                }}
              >
                {brandMark}
              </div>
            </div>
            <p className="text-2xs font-black uppercase tracking-[0.2em] text-ds-admin-forest">
              {eyebrow}
            </p>
            <h1 className="mt-1 text-2xl sm:text-[1.75rem] font-black tracking-tight text-slate-900 leading-tight">
              {portalTitle}
            </h1>
            <p className="mt-1.5 text-xs sm:text-sm text-slate-500 leading-relaxed max-w-sm">
              {portalSubtitle}
            </p>
          </div>

          {/* Frosted elevated form card */}
          <div
            className="rounded-[1.75rem] border border-emerald-950/10 bg-white/95 backdrop-blur-xl p-6 sm:p-7"
            style={{ boxShadow: '0 24px 60px -28px rgba(6, 78, 59, 0.22)' }}
          >
            {children}
          </div>

          {/* Optional footer below card */}
          {cardFooter && (
            <div className="mt-6 flex flex-col items-center gap-3">
              {cardFooter}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default LoginSplitShell;
