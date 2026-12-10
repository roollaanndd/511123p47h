// LoginSplitShell.tsx — login bersama Agent (/agapps), Customer (/custapp),
// Admin (/admin), Operator (/operatorapp), dan Insurer (/insurerapp).
//
// v2.10.2 — SurePath Clear (docs/DESIGN_SYSTEM.md):
//  - Mobile = satu layar (100dvh): logo, judul, form. Tanpa eyebrow, badge
//    "… Session", subjudul generik, atau footer — kata yang tidak membantu
//    pengguna masuk dihapus.
//  - Latar putih; hijau hutan logo (#187038) hanya untuk aksi.
//  - Desktop: panel kiri charcoal (warna "Sure" di logo) + aksen hijau daun.
//  - Animated click: setiap tombol/tautan di dalam shell mendapat efek tekan
//    dan riak dari titik sentuh (dihentikan oleh prefers-reduced-motion).
// B2BLogin.tsx tetap terpisah.
import React, { useCallback } from 'react';
import { ChevronLeft } from 'lucide-react';
import { AdminStyles } from '../admin/dashboard/ui';

export interface LoginFeatureItem {
  icon: React.ReactNode;
  title: string;
  desc: string;
}

export interface LoginSplitShellProps {
  /** Label kecil di panel desktop (tidak tampil di mobile). */
  eyebrow: string;
  /** Satu-satunya <h1> halaman (mis. "Admin", "Masuk ke Agent App"). */
  portalTitle: string;
  /** Kalimat pendek di bawah judul — hanya desktop. */
  portalSubtitle: string;
  heroHeadline: React.ReactNode;
  heroDescription: string;
  features: LoginFeatureItem[];
  /** @deprecated v2.10.2 — tidak dirender lagi (generik). */
  sessionLabel?: string;
  brandMark: React.ReactNode;
  brandFooter?: string;
  onBack?: () => void;
  backLabel?: string;
  /** Blok di bawah form — hanya desktop agar mobile tetap satu layar. */
  cardFooter?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export const LOGIN_INPUT_CLS =
  'sp-login-field block w-full h-12 rounded-xl text-[15px] text-neutral-900 placeholder:text-neutral-400 outline-none';

export const LOGIN_CTA_STYLE: React.CSSProperties = {
  background: '#187038',
  color: '#ffffff',
  boxShadow: '0 10px 24px -12px rgba(24, 112, 56, 0.65)',
};

const RIPPLE_SELECTOR = 'button:not(:disabled), a[href], [role="button"]';

const LoginSplitShell: React.FC<LoginSplitShellProps> = ({
  eyebrow,
  portalTitle,
  portalSubtitle,
  heroHeadline,
  heroDescription,
  features,
  brandMark,
  brandFooter = `PT Ruang Proteksi Indonesia · ${new Date().getFullYear()}`,
  onBack,
  backLabel = 'Kembali',
  cardFooter,
  maxWidthClass = 'max-w-[420px]',
  children,
}) => {
  // Animated click: riak dari titik sentuh, didelegasikan dari root supaya
  // semua tombol anak (termasuk dari form tiap portal) ikut tanpa perubahan.
  const onPointerDown = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>(RIPPLE_SELECTOR);
    if (!el || !e.currentTarget.contains(el)) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--sp-rx', `${e.clientX - r.left}px`);
    el.style.setProperty('--sp-ry', `${e.clientY - r.top}px`);
    el.classList.remove('sp-tap');
    // reflow agar animasi bisa diulang pada ketukan beruntun
    void el.offsetWidth;
    el.classList.add('sp-tap');
    window.setTimeout(() => el.classList.remove('sp-tap'), 520);
  }, []);

  return (
    <div
      className="sp-login-shell min-h-[100dvh] w-full flex flex-col lg:flex-row bg-white relative overflow-x-hidden"
      style={{ fontFamily: "Inter, ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif" }}
      onPointerDown={onPointerDown}
    >
      <AdminStyles />
      <style>{`
        @keyframes sp-login-rise { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
        @keyframes sp-login-ripple { from { transform: translate(-50%, -50%) scale(0); opacity: .32; } to { transform: translate(-50%, -50%) scale(1); opacity: 0; } }
        .sp-login-rise { animation: sp-login-rise .42s cubic-bezier(.2,.8,.2,1) both; }
        /* :where() = spesifisitas 0, jadi .absolute dsb. dari Tailwind tetap menang
           (ikon mata/kunci di dalam input tidak boleh ikut berpindah). */
        :where(.sp-login-shell) :where(button, a[href], [role="button"]) {
          position: relative; overflow: hidden; isolation: isolate;
          -webkit-tap-highlight-color: transparent;
          transition: transform 120ms cubic-bezier(.2,.8,.2,1), box-shadow 200ms ease, background-color 160ms ease, opacity 160ms ease;
        }
        .sp-login-shell :is(button, a[href], [role="button"]):active:not(:disabled) { transform: scale(.97); }
        .sp-login-shell .sp-tap::after {
          content: ""; position: absolute; left: var(--sp-rx, 50%); top: var(--sp-ry, 50%);
          width: 260%; aspect-ratio: 1; border-radius: 50%; pointer-events: none; z-index: -1;
          background: currentColor; animation: sp-login-ripple .5s cubic-bezier(.2,.8,.2,1) forwards;
        }
        .sp-login-field {
          background: #ffffff;
          border: 1px solid #e3e3e3;
          transition: border-color 160ms ease, box-shadow 200ms ease;
        }
        .sp-login-field:hover:not(:focus) { border-color: #cfcfcf; }
        .sp-login-field:focus { border-color: #187038; box-shadow: 0 0 0 3px rgba(24,112,56,.16); }
        .sp-login-divider { display: flex; align-items: center; gap: 12px; color: #737373; font-size: 13px; }
        .sp-login-divider::before, .sp-login-divider::after { content: ""; flex: 1; height: 1px; background: #ececec; }
        /* Label kecil di dalam form: kalimat biasa, bukan KAPITAL berjarak. */
        .sp-login-card :where(label, .text-2xs).uppercase { text-transform: none; letter-spacing: 0; font-size: 13px; font-weight: 600; }
        .sp-login-card :where([class*="tracking-widest"], [class*="tracking-[0."]) { letter-spacing: 0; }
        .sp-login-card :where(button, a).uppercase,
        .sp-login-card :where(button, a) .uppercase { text-transform: none; letter-spacing: 0; font-size: 15px; font-weight: 600; }
        /* Token warna lama di form tiap portal → hijau hutan logo */
        .sp-login-shell { --ds-admin-forest: #187038; --ds-admin-hero: #187038; --ds-admin-emerald: #2B8040; --ds-admin-lime-tint: #F2F8EE; }
        @media (prefers-reduced-motion: reduce) {
          .sp-login-rise, .sp-login-shell .sp-tap::after { animation: none !important; }
          .sp-login-shell :is(button, a[href], [role="button"]):active:not(:disabled) { transform: none; }
        }
      `}</style>

      {/* ── Panel desktop: charcoal (warna "Sure" di logo) ──────────────── */}
      <aside
        className="hidden lg:flex lg:w-[44%] xl:w-[42%] flex-col justify-between relative overflow-hidden p-12 xl:p-14 text-white shrink-0"
        style={{ background: '#161616' }}
      >
        <div
          aria-hidden
          className="absolute -top-40 -right-40 w-[34rem] h-[34rem] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(141,198,63,0.16) 0%, transparent 62%)' }}
        />
        <div className="relative z-10">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-white/10 border border-white/10">{brandMark}</div>
            <div className="min-w-0">
              <p className="text-lg font-bold tracking-tight leading-tight">Sure<span style={{ color: '#8DC63F' }}>Path</span></p>
              <p className="text-[13px] text-white/60 truncate">{eyebrow}</p>
            </div>
          </div>
          <h2 className="mt-14 text-[2.25rem] xl:text-[2.6rem] font-bold tracking-[-0.025em] leading-[1.1]">{heroHeadline}</h2>
          <p className="mt-4 text-[15px] text-white/70 leading-relaxed max-w-md">{heroDescription}</p>
        </div>
        <div className="relative z-10 space-y-4 my-10">
          {features.map(item => (
            <div key={item.title} className="flex items-start gap-3.5">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-white/[0.08]" style={{ color: '#8DC63F' }}>
                {item.icon}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white leading-snug">{item.title}</p>
                <p className="text-[13px] text-white/60 mt-0.5 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="relative z-10 text-[13px] text-white/50">{brandFooter}</p>
      </aside>

      {/* ── Area masuk ──────────────────────────────────────────────────── */}
      <main
        className="flex-1 min-w-0 flex flex-col items-center px-6 sm:px-8 lg:justify-center lg:py-12"
        style={{
          paddingTop: 'max(0.75rem, env(safe-area-inset-top))',
          paddingBottom: 'max(1rem, env(safe-area-inset-bottom))',
        }}
      >
        <div className="w-full h-12 flex items-center lg:absolute lg:top-6 lg:left-auto lg:right-auto lg:max-w-none">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              className="-ml-2 inline-flex h-10 items-center gap-1 rounded-full px-2 text-[15px] font-medium text-neutral-600 hover:text-neutral-900"
            >
              <ChevronLeft size={20} />
              <span className="lg:inline hidden">{backLabel}</span>
            </button>
          )}
        </div>

        <div className={`w-full ${maxWidthClass} flex-1 lg:flex-none flex flex-col justify-center sp-login-rise`}>
          <div className="mb-7 lg:mb-8">
            <div className="lg:hidden mb-5 w-12 h-12 rounded-2xl flex items-center justify-center bg-white border border-neutral-200 shadow-[0_6px_18px_-10px_rgba(0,0,0,0.25)]">
              {brandMark}
            </div>
            <h1 className="text-[28px] leading-[34px] font-bold tracking-[-0.025em] text-neutral-900">{portalTitle}</h1>
            <p className="hidden lg:block mt-2 text-[15px] text-neutral-500 leading-relaxed max-w-sm">{portalSubtitle}</p>
          </div>

          <div className="sp-login-card lg:rounded-[28px] lg:border lg:border-neutral-200 lg:bg-white lg:p-8 lg:shadow-[0_24px_60px_-30px_rgba(0,0,0,0.22)]">
            {children}
          </div>

          {cardFooter && (
            <div className="hidden lg:flex mt-6 flex-col items-center gap-3">{cardFooter}</div>
          )}
        </div>
      </main>
    </div>
  );
};

export default LoginSplitShell;
