// B2B Dashboard primitives — shell, sidebar, topbar, cards, tables, pills.
// One file, so every B2B screen can import from the same vocabulary and the
// portal reads as one surface. Visual language: SurePath emerald accent
// (--b2b-accent), glass panels, drifting radial blobs, Sora.
//
// Desktop-first: corporate finance operators mostly work on laptops, so lg+
// keeps the sidebar. Below lg the shell adds the shared mobile navigation
// patterns (components/shared/nav): bottom tab bar (mobileNav.tsx), push-over
// drawer, swipe between tabs and back, shrinking topbar, collapsing title.

import React, { useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  Search, Bell, BellRing, Sun, Moon, LogOut, ChevronRight, X, Menu, ArrowUpRight, Loader2, Shield,
  Check, AlertCircle, Info, RefreshCw,
} from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import {
  PushDrawer,
  SwipeEdgeIndicator,
  neighbourTab,
  useMediaQuery,
  useNavHistory,
  useScrollChrome,
  useSwipeNavigation,
} from '../../shared/nav';
import { B2BMobileTabBar, type B2BMobileTab, type B2BMobileNavLabels } from './mobileNav';
import { EmptyState } from '../../ui/EmptyState';

/** Matched Lucide stroke weight calibrated to Sora's geometric letter stems. */
export const B2B_ICON_STROKE = 1.75;

/* ──────────────────────────────────────────────────────────────────────────
   Blurred Icon Swap — smooth state morph (Sun↔Moon, Menu↔X, Check↔Shield,
   Loader↔Icon) using subtle blur + scale + opacity transition.
   Reduced-motion users receive an instant crisp swap without blur/scale.
────────────────────────────────────────────────────────────────────────── */
export const B2BIconSwap: React.FC<{
  swapKey: string;
  children: React.ReactNode;
  className?: string;
}> = ({ swapKey, children, className = '' }) => {
  const reduce = useReducedMotion();
  return (
    <span className={`inline-flex items-center justify-center relative ${className}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={swapKey}
          initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72, filter: 'blur(4px)' }}
          animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, filter: 'blur(0px)' }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72, filter: 'blur(4px)' }}
          transition={reduce ? { duration: 0.01 } : { duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Ambient background + global animations.
   Mounted once per portal by <B2BShell>. The dot grid + two drifting blobs
   echo B2BLogin so the signed-in surface feels like the same product as the
   signed-out one. Uses multiply blending in light mode / screen in dark mode.
────────────────────────────────────────────────────────────────────────── */
export const B2BAmbient: React.FC = () => (
  <>
    <style>{`
      @keyframes b2b-drift-a { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(3%,-4%) scale(1.08) } }
      @keyframes b2b-drift-b { 0%,100% { transform: translate(0,0) scale(1) } 50% { transform: translate(-4%,3%) scale(1.1) } }
      @keyframes b2b-pop-in { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: translateY(0) } }
      @keyframes b2b-slide-in-right { from { opacity: 0; transform: translateX(16px) } to { opacity: 1; transform: translateX(0) } }
      @keyframes b2b-slide-up { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: translateY(0) } }
      @keyframes b2b-shimmer { 0% { background-position: -400px 0 } 100% { background-position: 400px 0 } }
      @keyframes b2b-ripple { 0% { transform: scale(0); opacity: .4 } 100% { transform: scale(3.2); opacity: 0 } }
      @keyframes b2b-pulse-ring { 0% { transform: scale(1); opacity: .5 } 100% { transform: scale(2.2); opacity: 0 } }
      @keyframes b2b-toast-in { from { opacity: 0; transform: translateY(-20px) scale(.96) } to { opacity: 1; transform: translateY(0) scale(1) } }

      .b2b-fade-in { animation: b2b-pop-in .32s cubic-bezier(.2,.8,.2,1) both }
      .b2b-stagger > * { animation: b2b-slide-up .42s cubic-bezier(.2,.8,.2,1) both }
      .b2b-stagger > *:nth-child(1) { animation-delay: 30ms }
      .b2b-stagger > *:nth-child(2) { animation-delay: 70ms }
      .b2b-stagger > *:nth-child(3) { animation-delay: 110ms }
      .b2b-stagger > *:nth-child(4) { animation-delay: 150ms }
      .b2b-stagger > *:nth-child(5) { animation-delay: 190ms }
      .b2b-stagger > *:nth-child(6) { animation-delay: 230ms }

      .b2b-blob { will-change: transform }

      /* Shimmer skeleton — forest-tinted neutrals so it reads as part of
         the SurePath green system instead of corporate indigo. */
      .b2b-skel {
        background: linear-gradient(90deg,
          var(--b2b-skel-base, rgba(6,78,59,0.06)) 0%,
          var(--b2b-skel-peak, rgba(6,78,59,0.14)) 40%,
          var(--b2b-skel-base, rgba(6,78,59,0.06)) 80%);
        background-size: 800px 100%;
        animation: b2b-shimmer 1.6s linear infinite;
        border-radius: 8px;
      }

      /* Ripple on button press — set --b2b-ripple-x/y/color from the handler. */
      .b2b-ripple-container { position: relative; overflow: hidden }
      .b2b-ripple-container::after {
        content: ''; position: absolute; left: var(--b2b-ripple-x, 50%); top: var(--b2b-ripple-y, 50%);
        width: 14px; height: 14px; margin-left: -7px; margin-top: -7px;
        border-radius: 50%; background: var(--b2b-ripple-color, rgba(255,255,255,.55)); opacity: 0;
        pointer-events: none;
      }
      .b2b-ripple-container.is-rippling::after { animation: b2b-ripple .55s cubic-bezier(.2,.8,.2,1) both }

      /* Row hover accent — a left stripe that glides in from -4px.
         Drawn on the FIRST CELL, not on the <tr>: Chromium turns a ::before on
         a table row into an anonymous cell even when it is absolutely
         positioned, which pushed every body cell one column right of its
         header (measured v2.16.0: th x=289/439/663, td x=439/663/774). */
      .b2b-table tbody tr { transition: background-color .18s ease, transform .14s cubic-bezier(.2,.8,.2,1) }
      .b2b-table tbody tr > td:first-child { position: relative }
      .b2b-table tbody tr > td:first-child::before {
        content: ''; position: absolute; left: 0; top: 10%; bottom: 10%;
        width: 3px; border-radius: 0 3px 3px 0;
        background: linear-gradient(180deg, var(--sp-brand-emerald, #2B8040), var(--sp-brand-forest, #0F4724));
        transform: translateX(-4px); opacity: 0;
        transition: transform .22s cubic-bezier(.2,.8,.2,1), opacity .18s ease;
      }
      .b2b-table tbody tr:hover > td:first-child::before,
      .b2b-table tbody tr:focus-visible > td:first-child::before { transform: translateX(0); opacity: 1 }
      .b2b-table tbody tr[role="button"]:active { transform: scale(0.996) }

      /* Sleek fonts: Inter-like feature settings on body + mono.
         Applied to .sp-b2b-root so it never leaks into the retail portals. */
      .sp-b2b-root {
        font-feature-settings: "ss01", "cv11", "cv09", "liga", "kern";
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: optimizeLegibility;
      }
      .sp-b2b-root .b2b-numerals { font-variant-numeric: tabular-nums; font-feature-settings: "tnum", "lnum" }

      /* Scrollbar neutralizer inside glass panels (dark-mode-safe) */
      .b2b-scroll::-webkit-scrollbar { width: 8px; height: 8px }
      .b2b-scroll::-webkit-scrollbar-thumb { background: rgba(6,78,59,.18); border-radius: 4px }
      .b2b-scroll::-webkit-scrollbar-track { background: transparent }
      .b2b-scroll { scrollbar-width: thin; scrollbar-color: rgba(6,78,59,.18) transparent }

      @media (prefers-reduced-motion: reduce) {
        .b2b-fade-in, .b2b-blob, .b2b-stagger > *, .b2b-skel { animation: none !important }
        .b2b-table tbody tr > td:first-child::before, .b2b-table tbody tr { transition: none !important; transform: none !important }
        .b2b-ripple-container.is-rippling::after { animation: none !important }
      }
    `}</style>
    <div aria-hidden className="b2b-blend-ambient fixed inset-0 pointer-events-none z-0" style={{
      backgroundImage: 'radial-gradient(var(--b2b-border-alpha, rgba(6,78,59,0.07)) 1px, transparent 1px)',
      backgroundSize: '28px 28px',
    }} />
    <div aria-hidden className="b2b-blob b2b-blend-ambient fixed pointer-events-none z-0" style={{
      top: '-20%', left: '-10%', width: '55%', height: '55%',
      background: 'radial-gradient(ellipse, var(--b2b-accent-soft, rgba(5,150,105,0.09)) 0%, transparent 70%)',
      animation: 'b2b-drift-a 20s ease-in-out infinite',
    }} />
    <div aria-hidden className="b2b-blob b2b-blend-ambient fixed pointer-events-none z-0" style={{
      bottom: '-25%', right: '-15%', width: '60%', height: '60%',
      background: 'radial-gradient(ellipse, var(--b2b-emerald-soft, rgba(78,154,58,0.07)) 0%, transparent 72%)',
      animation: 'b2b-drift-b 22s ease-in-out infinite',
    }} />
  </>
);

/* ──────────────────────────────────────────────────────────────────────────
   Glass surface — the base of every raised element. Uses concentric radius,
   OKLCH glass variables, and translucent alpha borders.
────────────────────────────────────────────────────────────────────────── */
export const B2BGlass: React.FC<{
  strong?: boolean;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ strong, className = '', style, children }) => (
  <div
    className={`b2b-concentric-card transition-colors duration-200 ${className}`}
    style={{
      background: strong ? 'var(--b2b-glass-strong, rgba(255,255,255,0.90))' : 'var(--b2b-glass, rgba(255,255,255,0.78))',
      backdropFilter: 'blur(20px) saturate(145%)',
      WebkitBackdropFilter: 'blur(20px) saturate(145%)',
      border: '1px solid var(--b2b-border-alpha, rgba(28,28,28,0.09))',
      boxShadow: strong
        ? 'var(--b2b-shadow-strong, 0 20px 48px -28px rgba(28, 28, 28,0.22))'
        : 'var(--b2b-shadow, 0 8px 28px -20px rgba(28, 28, 28,0.16))',
      ...style,
    }}
  >
    {children}
  </div>
);

/* ──────────────────────────────────────────────────────────────────────────
   Avatar — a frosted glass chip bearing initials.
   One shape for every "who is this" surface (sidebar chip, profile hero,
   company card). Replaces the old flat indigo gradient boxes with a soft
   SurePath-green glass that reads as part of the same system as B2BGlass.
   Decorative only — the initials repeat the adjacent name, so the element
   is aria-hidden; host buttons own their own focus ring.
────────────────────────────────────────────────────────────────────────── */
export const B2BAvatar: React.FC<{
  initials: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'brand' | 'forest';
  className?: string;
}> = ({ initials, size = 'md', tone = 'brand', className = '' }) => {
  // Keep concentric radii — smaller chips use tighter corners so the inner
  // highlight reads at 32px without turning into a pill.
  const dims =
    size === 'sm' ? { box: 32, radius: 10, text: 11 } :
    size === 'lg' ? { box: 80, radius: 20, text: 22 } :
    { box: 64, radius: 16, text: 18 };

  // Tinted glass palettes. `brand` = bright emerald→mint (user/admin chips),
  // `forest` = deeper forest→emerald (company/org chips). Both use color-mix
  // against SurePath green tokens so brand drift stays in one place.
  const palette = tone === 'forest'
    ? {
        gradient:
          'linear-gradient(135deg, color-mix(in srgb, var(--sp-brand-forest) 92%, transparent) 0%, color-mix(in srgb, var(--sp-brand-emerald) 74%, transparent) 100%)',
        shadow:
          '0 12px 32px -14px color-mix(in srgb, var(--sp-brand-forest) 48%, transparent), inset 0 1px 0 0 color-mix(in srgb, white 32%, transparent)',
      }
    : {
        gradient:
          'linear-gradient(135deg, color-mix(in srgb, var(--sp-brand-emerald) 86%, transparent) 0%, color-mix(in srgb, var(--sp-brand-bright) 70%, transparent) 100%)',
        shadow:
          '0 12px 32px -14px color-mix(in srgb, var(--sp-brand-emerald) 42%, transparent), inset 0 1px 0 0 color-mix(in srgb, white 38%, transparent)',
      };

  return (
    <div
      aria-hidden="true"
      className={`relative flex items-center justify-center flex-shrink-0 font-black ${className}`}
      style={{
        width: dims.box,
        height: dims.box,
        borderRadius: dims.radius,
        fontSize: dims.text,
        color: 'var(--sp-brand-mint)',
        background: palette.gradient,
        border: '1px solid color-mix(in srgb, white 34%, transparent)',
        boxShadow: palette.shadow,
        backdropFilter: 'blur(14px) saturate(140%)',
        WebkitBackdropFilter: 'blur(14px) saturate(140%)',
        letterSpacing: '-0.02em',
        // Subtle lift against the white mint on dark emerald — pushes AA
        // contrast on the lighter stop of the gradient.
        textShadow:
          '0 1px 2px color-mix(in srgb, var(--sp-brand-forest) 35%, transparent)',
      }}
    >
      {/* Soft top-left gloss — gives the chip its frosted-glass read without
          leaning on any animation. Sits behind the initials via stacking. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          borderRadius: 'inherit',
          background:
            'radial-gradient(130% 70% at 28% 8%, color-mix(in srgb, white 42%, transparent) 0%, transparent 58%)',
        }}
      />
      <span className="relative">{initials}</span>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Section header — one shape for every panel's heading.
────────────────────────────────────────────────────────────────────────── */
export const B2BSectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}> = ({ title, subtitle, action }) => (
  <div className="flex items-start justify-between gap-3 mb-4 flex-wrap">
    <div className="min-w-0">
      <h3 className="text-sm font-black text-neutral-900" style={{ letterSpacing: '-0.015em' }}>{title}</h3>
      {subtitle && <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>}
    </div>
    {action}
  </div>
);

/* ──────────────────────────────────────────────────────────────────────────
   Status pill — one vocabulary across every list (11px text-2xs floor).
   Sentence case, normal tracking (DASHBOARD_VISUAL_REFRESH.md): labels are
   written as they should read ("Menunggu keputusan"), never upper-cased by
   CSS. Colour carries the status; the tone map below is the semantics.
────────────────────────────────────────────────────────────────────────── */
export type B2BPillTone = 'neutral' | 'info' | 'warn' | 'success' | 'danger' | 'accent' | 'spark';
const PILL_STYLE: Record<B2BPillTone, string> = {
  neutral: 'bg-neutral-100 text-neutral-700',
  info:    'bg-jade-50 text-jade-700',
  warn:    'bg-amber-50 text-amber-700',
  success: 'bg-emerald-50 text-emerald-700',
  danger:  'bg-rose-50 text-rose-700',
  accent:  'bg-emerald-50 text-emerald-700',
  spark:   'bg-orange-50 text-orange-700',
};
/**
 * Fallback label for a status code that has no translation in a view's map.
 * Portal B2B berbahasa Indonesia: kode status yang dikenal diterjemahkan
 * (`AWAITING_PAYMENT` → "Menunggu pembayaran"); kode yang tidak dikenal
 * tetap dirapikan menjadi kalimat agar tidak tampil sebagai enum berteriak.
 */
const STATUS_ID: Record<string, string> = {
  DRAFT: 'Draf',
  PENDING: 'Menunggu',
  SUBMITTED: 'Diajukan',
  REVIEWING: 'Sedang ditinjau',
  IN_REVIEW: 'Sedang ditinjau',
  UNDER_REVIEW: 'Sedang ditinjau',
  PENDING_REVIEW: 'Menunggu peninjauan',
  QUOTED: 'Penawaran dikirim',
  APPROVED: 'Disetujui',
  ACCEPTED: 'Diterima',
  REJECTED: 'Ditolak',
  DECLINED: 'Ditolak',
  INVOICED: 'Ditagih',
  AWAITING_PAYMENT: 'Menunggu pembayaran',
  PENDING_PAYMENT: 'Menunggu pembayaran',
  UNPAID: 'Belum dibayar',
  PAID: 'Lunas',
  PARTIALLY_PAID: 'Dibayar sebagian',
  PROCESSING: 'Sedang diproses',
  ISSUED: 'Terbit',
  ACTIVE: 'Aktif',
  COMPLETED: 'Selesai',
  DONE: 'Selesai',
  CANCELLED: 'Batal',
  CANCELED: 'Batal',
  EXPIRED: 'Kedaluwarsa',
  FAILED: 'Gagal',
  REFUNDED: 'Dikembalikan',
  CONVERTED: 'Jadi order',
  READY: 'Siap',
  ON_HOLD: 'Ditahan',
};
export const humanizeStatus = (code: string | null | undefined): string => {
  if (!code) return '';
  const known = STATUS_ID[code.trim().toUpperCase().replace(/[\s-]+/g, '_')];
  if (known) return known;
  const words = code.replace(/[_-]+/g, ' ').trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};

export const B2BPill: React.FC<{ tone?: B2BPillTone; children: React.ReactNode; className?: string }> = ({ tone = 'neutral', children, className = '' }) => (
  <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-2xs font-bold whitespace-nowrap ${PILL_STYLE[tone]} ${className}`}>
    {children}
  </span>
);

/* ──────────────────────────────────────────────────────────────────────────
   KPI card — flat glass, mono tabular numerals, optional click interaction
   with spring press & directional arrow reveal.
────────────────────────────────────────────────────────────────────────── */
export const B2BKpi: React.FC<{
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'warn' | 'success' | 'spark' | 'jade';
  icon?: LucideIcon;
  /** Format the counted-up number — used only when value is a plain number. */
  format?: (n: number) => string;
  /** Suppress the count-up animation (e.g. for pre-formatted strings). */
  animate?: boolean;
  /** Makes the KPI card an interactive shortcut button with tactile feedback. */
  onClick?: () => void;
}> = ({ label, value, hint, tone = 'default', icon: Icon, format, animate = true, onClick }) => {
  const reduce = useReducedMotion();
  // Nada Terrace (src/styles/dash-terrace.css): ubin ikon solid + cahaya sudut,
  // menggantikan garis aksen 2px dan ikon pucat yang membuat keempat kartu tampak sama.
  const toneCls = {
    default: 'dt-tone-slate',
    accent:  'dt-tone-forest',
    warn:    'dt-tone-sun',
    success: 'dt-tone-leaf',
    spark:   'dt-tone-clay',
    jade:    'dt-tone-jade',
  }[tone];
  const numeric = typeof value === 'number';
  const inner = (
    <>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3 mb-3">
          <span className="text-xs font-semibold text-neutral-600 leading-snug pt-0.5">{label}</span>
          {Icon && (
            <span className={`${toneCls} dt-tile transition-transform duration-200 group-hover:scale-105`}>
              <Icon size={18} strokeWidth={2.2} aria-hidden />
            </span>
          )}
        </div>
        {/* Sans + digit tabular; tanpa truncate — nilai Rupiah panjang dulu terpotong
            jadi "Rp 298.420.0…" di kartu Analitik. */}
        <div
          className={`dt-num text-2xl sm:text-[28px] leading-tight font-extrabold break-words ${tone === 'default' ? 'text-neutral-900' : ''}`}
          style={{ color: tone === 'default' ? undefined : 'var(--dt-ink)' }}
        >
          {numeric && animate
            ? <B2BCountUp value={value as number} format={format} />
            : value}
        </div>
        {(hint || onClick) && (
          <div className="flex items-center justify-between gap-2 mt-1.5">
            <span className="text-xs text-neutral-500 truncate">{hint ?? ''}</span>
            {onClick && (
              <ArrowUpRight
                size={13}
                strokeWidth={B2B_ICON_STROKE}
                className="text-neutral-400 group-hover:text-emerald-600 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] flex-shrink-0"
              />
            )}
          </div>
        )}
      </div>
    </>
  );

  if (onClick) {
    return (
      <motion.button
        type="button"
        onClick={onClick}
        data-pressable
        whileHover={reduce ? undefined : { y: -2 }}
        whileTap={reduce ? undefined : { scale: 0.975 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 32 }}
        className={`${toneCls} dt-glow group w-full text-left b2b-concentric-card overflow-hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 focus-visible:ring-offset-2`}
        style={{
          background: 'var(--b2b-glass, rgba(255,255,255,0.78))',
          backdropFilter: 'blur(20px) saturate(145%)',
          WebkitBackdropFilter: 'blur(20px) saturate(145%)',
          border: '1px solid var(--b2b-border-alpha, rgba(28,28,28,0.09))',
          boxShadow: 'var(--b2b-shadow, 0 8px 28px -20px rgba(28, 28, 28,0.16))',
        }}
      >
        {inner}
      </motion.button>
    );
  }

  return (
    <B2BGlass className={`${toneCls} dt-glow group overflow-hidden`}>
      {inner}
    </B2BGlass>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Animated Filter Tabs — sliding indigo pill via motion layoutId + optional
   badge counts + masked horizontal edges so overflow fades cleanly.
────────────────────────────────────────────────────────────────────────── */
export interface B2BFilterOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}
export function B2BFilterTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId = 'b2b-filter-pill',
  className = '',
}: {
  options: ReadonlyArray<B2BFilterOption<T>>;
  value: T;
  onChange: (next: NoInfer<T>) => void;
  layoutId?: string;
  className?: string;
}) {
  const reduce = useReducedMotion();
  return (
    <div
      role="tablist"
      className={`b2b-mask-x flex gap-1.5 overflow-x-auto b2b-scroll pb-1 -mx-2 px-3 ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <motion.button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            whileTap={reduce ? undefined : { scale: 0.95 }}
            onClick={() => onChange(opt.id)}
            className={`relative flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-2xs font-bold uppercase tracking-wider transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60 ${
              active
                ? 'text-white'
                : 'text-neutral-600 hover:text-emerald-700 bg-white/60 hover:bg-emerald-50/70 b2b-alpha-border'
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-emerald-600 shadow-sm"
                transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 36 }}
                aria-hidden
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={`relative z-10 px-1.5 py-0.2 rounded-full text-2xs font-black tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-neutral-200/70 text-neutral-600'
                }`}
              >
                {opt.count}
              </span>
            )}
          </motion.button>
        );
      })}
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Data table — row-based, alpha-hairline divided, masked right overflow edge,
   keyboard-accessible click rows with tactile press feedback.
────────────────────────────────────────────────────────────────────────── */
export interface B2BColumn<T> {
  key: string;
  header: string;
  render: (row: T) => React.ReactNode;
  align?: 'left' | 'right' | 'center';
  width?: string;
  hideBelow?: 'md' | 'lg';
}
export function B2BTable<T extends { id: string }>({
  columns, rows, onRowClick, empty, loading,
}: {
  columns: B2BColumn<T>[];
  rows: T[];
  onRowClick?: (row: T) => void;
  empty?: React.ReactNode;
  loading?: boolean;
}) {
  // Skeleton hanya saat belum ada baris: muat ulang latar tidak boleh
  // mengedipkan tabel yang sudah tampil (audit B2B).
  if (loading && rows.length === 0) return <B2BTableSkeleton rows={5} cols={columns.length} />;
  if (rows.length === 0) {
    // Pesan kosong berupa teks → EmptyState bersama; node kustom tetap dirender apa adanya.
    if (empty == null || typeof empty === 'string') {
      return <EmptyState size="sm" title={(empty as string | undefined) ?? 'Belum ada data.'} />;
    }
    return <div className="py-14 text-center text-sm text-neutral-500">{empty}</div>;
  }

  const alignCls = { left: 'text-left', right: 'text-right', center: 'text-center' };
  const hideCls = (h?: 'md' | 'lg') => h === 'md' ? 'hidden md:table-cell' : h === 'lg' ? 'hidden lg:table-cell' : '';

  return (
    <div className="b2b-scroll b2b-mask-r overflow-x-auto -mx-6 px-6 md:mx-0 md:pl-0 md:pr-6">
      <table className="b2b-table w-full text-xs">
        <thead>
          <tr className="border-b b2b-alpha-divider">
            {columns.map(c => (
              <th
                key={c.key}
                className={`py-2.5 px-3 font-bold text-2xs text-neutral-500 uppercase tracking-widest ${alignCls[c.align ?? 'left']} ${hideCls(c.hideBelow)}`}
                style={{ width: c.width }}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="b2b-stagger">
          {rows.map(row => (
            <tr
              key={row.id}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              onKeyDown={onRowClick ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onRowClick(row);
                }
              } : undefined}
              role={onRowClick ? 'button' : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              className={`border-b b2b-alpha-divider last:border-0 focus-visible:outline-none focus-visible:bg-emerald-50/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-600/70 ${onRowClick ? 'cursor-pointer hover:bg-emerald-50/40' : ''}`}
            >
              {columns.map(c => (
                <td
                  key={c.key}
                  className={`py-3 px-3 ${alignCls[c.align ?? 'left']} ${hideCls(c.hideBelow)} text-neutral-700`}
                >
                  {c.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   Gagal muat — pengganti daftar kosong saat data tidak bisa dimuat. Daftar
   kosong berarti "belum ada data"; galat harus terlihat sebagai galat dengan
   satu aksi "Coba lagi" (audit B2B).
────────────────────────────────────────────────────────────────────────── */
export const B2BLoadErrorState: React.FC<{
  message?: string;
  onRetry: () => void;
  retrying?: boolean;
  title?: string;
  retryLabel?: string;
  size?: 'sm' | 'md';
  className?: string;
}> = ({
  message, onRetry, retrying = false, title = 'Data belum bisa dimuat',
  retryLabel = 'Coba lagi', size = 'md', className = '',
}) => (
  <EmptyState
    pose="oops"
    size={size}
    title={title}
    description={message || 'Terjadi kendala saat memuat data. Silakan coba lagi.'}
    className={className}
    action={(
      <B2BButton variant="ghost" icon={RefreshCw} loading={retrying} onClick={onRetry}>
        {retryLabel}
      </B2BButton>
    )}
  />
);

/* ──────────────────────────────────────────────────────────────────────────
   Side panel — smooth spring right-slide drawer with dynamic viewport (100dvh)
   height, masked scroll body, and safe-area footer inset.
────────────────────────────────────────────────────────────────────────── */
export const B2BSidePanel: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
}> = ({ open, onClose, title, subtitle, footer, children }) => {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 b2b-dvh-full">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2 }}
            onClick={onClose}
            aria-hidden
            className="absolute inset-0 bg-neutral-900/30 backdrop-blur-[3px]"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { x: '100%' }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: '100%' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 360, damping: 34, mass: 0.85 }}
            className="absolute right-0 top-0 b2b-dvh-full w-full sm:w-[480px] shadow-2xl flex flex-col"
            style={{
              background: 'var(--b2b-panel, rgba(255,255,255,0.97))',
              backdropFilter: 'blur(24px) saturate(145%)',
              WebkitBackdropFilter: 'blur(24px) saturate(145%)',
              borderLeft: '1px solid var(--b2b-border-alpha-strong, rgba(28,28,28,0.10))',
            }}
          >
            <header className="flex items-start justify-between gap-3 p-5 border-b b2b-alpha-divider">
              <div className="min-w-0">
                <h2 className="font-black text-base text-neutral-900" style={{ letterSpacing: '-0.02em' }}>{title}</h2>
                {subtitle && <p className="text-xs text-neutral-500 mt-0.5">{subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="p-2 rounded-xl hover:bg-neutral-100 text-neutral-500 hover:text-neutral-900 transition-colors active:scale-95"
              >
                <X size={16} strokeWidth={B2B_ICON_STROKE} />
              </button>
            </header>
            <div className="b2b-scroll b2b-mask-y flex-1 overflow-y-auto p-5">{children}</div>
            {footer && <footer className="border-t b2b-alpha-divider p-5 b2b-safe-pb bg-neutral-50/50">{footer}</footer>}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Confirmation modal — animated dialog with concentric radius, alpha border,
   and dynamic viewport centering.
────────────────────────────────────────────────────────────────────────── */
export const B2BConfirmModal: React.FC<{
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  variant?: 'primary' | 'success' | 'danger';
  loading?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}> = ({
  open, title, description, confirmLabel, cancelLabel = 'Batal',
  variant = 'primary', loading = false, onConfirm, onCancel,
}) => {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !loading) onCancel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, loading, onCancel]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[75] b2b-dvh-full flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.18 }}
            onClick={() => { if (!loading) onCancel(); }}
            aria-hidden
            className="absolute inset-0 bg-neutral-900/45 backdrop-blur-[3px]"
          />
          <motion.div
            role="alertdialog"
            aria-modal="true"
            aria-label={title}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 6 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 32 }}
            className="relative w-full max-w-md b2b-concentric-card p-6 shadow-2xl space-y-4"
            style={{
              background: 'var(--b2b-panel, rgba(255,255,255,0.98))',
              border: '1px solid var(--b2b-border-alpha-strong, rgba(24,112,56,0.18))',
            }}
          >
            <div className="flex items-start gap-3">
              <div
                className="w-10 h-10 b2b-concentric-inner flex items-center justify-center flex-shrink-0"
                style={{
                  background: variant === 'danger'
                    ? 'rgba(225,29,72,0.12)'
                    : variant === 'success'
                      ? 'rgba(5,150,105,0.12)'
                      : 'rgba(28,28,28,0.09)',
                }}
              >
                <Shield
                  size={18}
                  strokeWidth={B2B_ICON_STROKE}
                  className={
                    variant === 'danger' ? 'text-rose-600' : variant === 'success' ? 'text-emerald-600' : 'text-emerald-600'
                  }
                />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-base font-black text-neutral-900" style={{ letterSpacing: '-0.02em' }}>{title}</h3>
                <div className="text-xs text-neutral-600 leading-relaxed mt-1.5">{description}</div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <B2BButton variant="ghost" onClick={onCancel} disabled={loading}>
                {cancelLabel}
              </B2BButton>
              <B2BButton variant={variant} onClick={onConfirm} loading={loading} disabled={loading}>
                {confirmLabel}
              </B2BButton>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Sidebar nav item — grouping + leaf, with active-state highlight.
────────────────────────────────────────────────────────────────────────── */
export interface B2BNavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  /** Primary CTA — aksen oranye + indikator kecil berdenyut. */
  featured?: boolean;
  /** Pengelompokan visual: label section di atas item. */
  groupLabel?: string;
  /** `icon` is optional: the sidebar ignores it, the mobile menu uses it (falls back to the parent's). */
  children?: { id: string; label: string; icon?: LucideIcon }[];
}

/* v2.9.5 — Nav button dengan animasi keren:
 *  • Pil indikator aktif yang meluncur mulus antar item (motion.layoutId).
 *  • Ikon berputar lembut saat aktif + micro-scale saat hover.
 *  • Badge berdenyut lembut saat ada angka > 0.
 *  • Child panel expand dengan tinggi auto → animasi slide.
 *  • Item "featured" (primary CTA) punya aksen oranye + glow halus.
 */
const B2BNavButton: React.FC<{
  item: B2BNavItem;
  activeId: string;
  onSelect: (id: string) => void;
  /** Desktop sidebar only: a closed group opens its first page on click. */
  openFirstChild?: boolean;
}> = ({ item, activeId, onSelect, openFirstChild = false }) => {
  const Icon = item.icon;
  const parentActive = item.id === activeId || item.children?.some(c => c.id === activeId);
  const [open, setOpen] = useState(parentActive);
  const reduce = useReducedMotion();

  useEffect(() => { if (parentActive) setOpen(true); }, [parentActive]);

  // v2.32.0 — di sidebar desktop, menu bergrup langsung membuka halaman
  // pertamanya (Beranda → Ringkasan, Pesanan → Order unit & batch); halaman
  // lain di menu itu tampil sebagai tab. Di laci menu ponsel klik tetap hanya
  // membuka daftar anak, karena memilih halaman menutup laci.
  const handleClick = () => {
    if (item.children?.length) {
      if (openFirstChild && !parentActive) {
        setOpen(true);
        onSelect(item.children[0].id);
        return;
      }
      setOpen(o => !o);
    } else {
      onSelect(item.id);
    }
  };

  const base = 'relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left transition-all duration-200';
  const featured = item.featured;

  return (
    <div>
      <motion.button
        type="button"
        onClick={handleClick}
        aria-expanded={item.children?.length ? open : undefined}
        whileHover={reduce ? undefined : { x: parentActive ? 0 : 2 }}
        whileTap={reduce ? undefined : { scale: 0.97 }}
        className={`${base} ${parentActive ? 'font-bold text-emerald-900 dark:text-emerald-200' : featured ? 'font-bold text-orange-700 hover:text-orange-800' : 'text-neutral-600 hover:text-neutral-900 font-medium'}`}
      >
        {/* Pil indikator aktif, meluncur antar menu via layoutId */}
        {parentActive && (
          <motion.span
            layoutId="b2b-nav-pill"
            className="absolute inset-0 rounded-xl"
            style={{ background: featured
              ? 'linear-gradient(115deg, rgba(234,88,12,0.14), rgba(249,115,22,0.08))'
              : 'linear-gradient(115deg, rgba(4,120,87,0.13), rgba(78,154,58,0.07))' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 36 }}
            aria-hidden
          />
        )}
        {/* Garis aksen kiri saat aktif */}
        {parentActive && (
          <motion.span
            layoutId="b2b-nav-bar"
            className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
            style={{ background: featured ? '#ea580c' : 'var(--b2b-accent, #187038)' }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 36 }}
            aria-hidden
          />
        )}
        <motion.span
          className="relative z-10 flex items-center justify-center"
          animate={parentActive && !reduce ? { rotate: [0, -6, 0] } : {}}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        >
          <Icon size={16} strokeWidth={B2B_ICON_STROKE} />
        </motion.span>
        <span className="relative z-10 text-xs tracking-wide flex-1 flex items-center gap-1.5">
          {item.label}
          {featured && (
            // Titik penanda statis: animasi berulang tanpa henti mengganggu
            // pengguna yang sensitif terhadap gerak (audit B2B).
            <span aria-hidden className="inline-block w-1 h-1 rounded-full bg-orange-500" />
          )}
        </span>
        {typeof item.badge === 'number' && item.badge > 0 && (
          <span
            className="relative z-10 text-2xs leading-none font-black px-1.5 py-0.5 rounded-full bg-emerald-700 text-white min-w-[18px] text-center"
          >
            {item.badge}
          </span>
        )}
        {item.children?.length ? (
          <motion.span
            className="relative z-10"
            animate={{ rotate: open ? 90 : 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30 }}
            aria-hidden
          >
            <ChevronRight size={12} strokeWidth={B2B_ICON_STROKE} />
          </motion.span>
        ) : null}
      </motion.button>
      <AnimatePresence initial={false}>
        {item.children?.length && open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 32, mass: 0.6 }}
            className="overflow-hidden"
          >
            <div className="ml-7 mt-0.5 space-y-0.5 border-l b2b-alpha-divider pl-3 pb-1">
              {item.children.map((c, i) => (
                <motion.button
                  key={c.id}
                  type="button"
                  initial={reduce ? false : { opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.03 + i * 0.03, duration: 0.25, ease: 'easeOut' }}
                  whileHover={reduce ? undefined : { x: 3 }}
                  whileTap={reduce ? undefined : { scale: 0.98 }}
                  onClick={() => onSelect(c.id)}
                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-2xs transition-colors ${
                    c.id === activeId
                      ? 'bg-emerald-50 text-emerald-800 font-bold'
                      : 'text-neutral-500 hover:text-neutral-900 hover:bg-emerald-50/50 font-medium'
                  }`}
                >
                  {c.label}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   v2.32.0 — Tab halaman untuk menu yang memuat beberapa halaman (Beranda,
   Pesanan, Armada, Akun perusahaan, Buat pesanan). Setiap tab adalah halaman
   dengan alamat sendiri, jadi ini navigasi (aria-current), bukan tablist.
────────────────────────────────────────────────────────────────────────── */
export interface B2BSectionTab { id: string; label: string; badge?: number }

export const B2BSectionTabs: React.FC<{
  tabs: B2BSectionTab[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel: string;
  className?: string;
}> = ({ tabs, activeId, onSelect, ariaLabel, className = '' }) => {
  const reduce = useReducedMotion();
  if (tabs.length < 2) return null;
  return (
    <nav aria-label={ariaLabel} className={`max-w-7xl mx-auto ${className}`}>
      <div className="flex gap-1 overflow-x-auto no-scrollbar rounded-2xl p-1 border b2b-alpha-divider bg-white/60 dark:bg-white/5 w-fit max-w-full">
        {tabs.map(tab => {
          const active = tab.id === activeId;
          const badge = typeof tab.badge === 'number' && tab.badge > 0 ? tab.badge : 0;
          return (
            <button
              key={tab.id}
              type="button"
              data-section-tab={tab.id}
              onClick={() => { if (!active) onSelect(tab.id); }}
              aria-current={active ? 'page' : undefined}
              className={`relative shrink-0 flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                active
                  ? 'font-bold text-emerald-900 dark:text-emerald-100'
                  : 'font-medium text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="b2b-section-tab-pill"
                  className="absolute inset-0 rounded-xl bg-emerald-50 dark:bg-emerald-900/40 border border-emerald-700/15"
                  transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 460, damping: 36 }}
                  aria-hidden
                />
              )}
              <span className="relative z-10">{tab.label}</span>
              {badge > 0 && (
                <span className="relative z-10 text-2xs leading-none font-black px-1.5 py-0.5 rounded-full bg-emerald-700 text-white min-w-[18px] text-center">
                  {badge > 99 ? '99+' : badge}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   The shell itself — sidebar + topbar + scroll container. All B2B screens
   mount inside <B2BShell> and get dynamic viewport sizing (100dvh), masked
   nav edges, blurred icon swaps, and alpha borders automatically.
────────────────────────────────────────────────────────────────────────── */
export interface B2BShellProps {
  nav: B2BNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  user: { name: string; code: string; initials: string };
  breadcrumb: string[];
  onLogout: () => void;
  darkMode: boolean;
  onToggleDark: () => void;
  onBellClick?: () => void;
  bellCount?: number;
  rightSlot?: React.ReactNode;    // extra topbar buttons (Pathy trigger lives here)
  /** Bottom tab bar below lg. Without it the shell behaves as before (hamburger only). */
  mobileTabs?: B2BMobileTab[];
  mobileLabels?: B2BMobileNavLabels;
  /**
   * Sections where a horizontal swipe must not navigate — creation forms and
   * other long inputs, where a stray swipe would throw away typed work.
   */
  swipeExcludeIds?: string[];
  children: React.ReactNode;
}

/** Opens the ⌘K command palette mounted by B2BPortal. */
const openCommandPalette = () => {
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
};

/**
 * #9 Collapsing title: true while the page's own first <h1> is still on
 * screen below the topbar. The topbar then hides its compact title on phones
 * and fades it in once that heading scrolls under the bar. Re-attaches when
 * the page swaps (pageKey) or the heading mounts later (async data).
 */
function usePageHeadingVisible(containerRef: React.RefObject<HTMLElement | null>, pageKey: string): boolean {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const root = containerRef.current;
    if (!root || typeof IntersectionObserver === 'undefined') { setVisible(false); return; }
    let io: IntersectionObserver | null = null;
    let observed: Element | null = null;
    let raf = 0;
    const attach = () => {
      raf = 0;
      const heading = root.querySelector('main h1');
      if (heading === observed) return;
      io?.disconnect();
      observed = heading;
      if (!heading) { setVisible(false); return; }
      io = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
        rootMargin: '-64px 0px 0px 0px',
        threshold: 0,
      });
      io.observe(heading);
    };
    attach();
    const mo = new MutationObserver(() => { if (!raf) raf = window.requestAnimationFrame(attach); });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      io?.disconnect();
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [containerRef, pageKey]);
  return visible;
}

/**
 * Topbar. Kept as its own component because it re-renders on scroll (#1
 * shrink, #9 title) — B2BShell must not, or its inline SidebarInner would
 * remount on every scroll frame.
 */
const ShellTopbar: React.FC<{
  drawerOpen: boolean;
  onToggleDrawer: () => void;
  breadcrumb: string[];
  rightSlot?: React.ReactNode;
  onBellClick?: () => void;
  bellCount?: number;
  darkMode: boolean;
  onToggleDark: () => void;
  surfaceRef: React.RefObject<HTMLElement | null>;
}> = ({ drawerOpen, onToggleDrawer, breadcrumb, rightSlot, onBellClick, bellCount, darkMode, onToggleDark, surfaceRef }) => {
  const reduce = useReducedMotion();
  const { compact: scrolledCompact } = useScrollChrome({ topThreshold: 16 });
  // Desktop keeps its fixed 64px bar; only phones/tablets shrink on scroll.
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const compact = scrolledCompact && !isDesktop;
  const pageKey = breadcrumb.join(' / ');
  const headingVisible = usePageHeadingVisible(surfaceRef, pageKey);

  return (
    <header
      className="b2b-topbar sticky top-0 z-30 flex items-center gap-3 px-4 lg:px-6"
      data-compact={compact}
      data-title-hidden={headingVisible}
      style={{
        height: compact ? 52 : 64,
        background: 'var(--b2b-topbar, rgba(245,247,250,0.78))',
        backdropFilter: 'blur(16px) saturate(145%)',
        WebkitBackdropFilter: 'blur(16px) saturate(145%)',
        borderBottom: '1px solid var(--b2b-border-alpha, rgba(4,120,87,0.1))',
      }}
    >
      <button
        type="button"
        onClick={onToggleDrawer}
        className="lg:hidden p-2 -ml-2 rounded-xl text-neutral-600 hover:text-neutral-900 hover:bg-emerald-50 transition-colors"
        aria-label={drawerOpen ? 'Tutup menu' : 'Buka menu'}
        aria-expanded={drawerOpen}
        aria-haspopup="dialog"
      >
        <B2BIconSwap swapKey={drawerOpen ? 'close' : 'menu'}>
          {drawerOpen
            ? <X size={18} strokeWidth={B2B_ICON_STROKE} />
            : <Menu size={18} strokeWidth={B2B_ICON_STROKE} />}
        </B2BIconSwap>
      </button>

      <nav aria-label="Lokasi" className="flex items-center gap-1.5 text-xs min-w-0 overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={pageKey}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={reduce ? { duration: 0.01 } : { duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="flex items-center gap-1.5 min-w-0 overflow-hidden"
          >
            {breadcrumb.map((b, i) => {
              const isLast = i === breadcrumb.length - 1;
              return (
                <React.Fragment key={i}>
                  {i > 0 && <ChevronRight size={12} strokeWidth={B2B_ICON_STROKE} className="hidden sm:inline text-neutral-400 flex-shrink-0" />}
                  <span className={`truncate ${isLast ? 'b2b-topbar__title font-bold text-neutral-900' : 'hidden sm:inline text-neutral-500'}`}>
                    {b}
                  </span>
                </React.Fragment>
              );
            })}
          </motion.div>
        </AnimatePresence>
      </nav>

      <div className="ml-auto flex items-center gap-1.5">
        {/* ⌘K / Ctrl+K opens the command palette — mounted by B2BPortal. */}
        <button
          type="button"
          onClick={openCommandPalette}
          className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-2xs font-bold text-neutral-500 hover:text-emerald-800 hover:bg-emerald-50 transition-colors b2b-alpha-border"
          aria-label="Buka palet perintah (⌘K)"
          title="⌘K"
        >
          <Search size={12} strokeWidth={B2B_ICON_STROKE} />
          <kbd className="font-bold text-neutral-400 bg-white/60 b2b-alpha-border rounded px-1.5 py-0.5 text-2xs">⌘K</kbd>
        </button>
        {rightSlot}
        {onBellClick && (
          <button
            type="button"
            onClick={onBellClick}
            className="relative p-2 rounded-xl hover:bg-emerald-50 text-neutral-600 hover:text-emerald-800 transition-colors"
            aria-label="Notifikasi"
            title="Notifikasi"
          >
            <B2BIconSwap swapKey={typeof bellCount === 'number' && bellCount > 0 ? 'bell-active' : 'bell-idle'}>
              {typeof bellCount === 'number' && bellCount > 0
                ? <BellRing size={16} strokeWidth={B2B_ICON_STROKE} className="text-emerald-700" />
                : <Bell size={16} strokeWidth={B2B_ICON_STROKE} />}
            </B2BIconSwap>
            {typeof bellCount === 'number' && bellCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-2xs leading-none font-black flex items-center justify-center shadow-sm">
                {bellCount > 9 ? '9+' : bellCount}
              </span>
            )}
          </button>
        )}
        <button
          type="button"
          onClick={onToggleDark}
          className="p-2 rounded-xl hover:bg-emerald-50 text-neutral-600 hover:text-emerald-800 transition-colors"
          aria-label="Ganti tema"
          title={darkMode ? 'Mode terang' : 'Mode gelap'}
        >
          <B2BIconSwap swapKey={darkMode ? 'sun' : 'moon'}>
            {darkMode
              ? <Sun size={16} strokeWidth={B2B_ICON_STROKE} />
              : <Moon size={16} strokeWidth={B2B_ICON_STROKE} />}
          </B2BIconSwap>
        </button>
      </div>
    </header>
  );
};

export const B2BShell: React.FC<B2BShellProps> = ({
  nav, activeId, onSelect, user, breadcrumb, onLogout,
  darkMode, onToggleDark, onBellClick, bellCount, rightSlot,
  mobileTabs, mobileLabels, swipeExcludeIds, children,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const surfaceRef = useRef<HTMLDivElement>(null);
  const swipeBackRef = useRef<HTMLDivElement>(null);
  const swipeNextRef = useRef<HTMLDivElement>(null);
  const { popBack } = useNavHistory(activeId);

  // The push-over drawer is a phone/tablet pattern; growing past lg closes it.
  useEffect(() => { if (isDesktop) setDrawerOpen(false); }, [isDesktop]);

  // #4 Swipe between the bottom-bar root tabs · #10 swipe right anywhere on a
  // drill-in section = back. At the first root tab a right swipe opens the
  // drawer (#7) — there is nothing further back.
  const swipeTabs = (mobileTabs ?? []).filter(t => !t.featured && !t.opensMenu);
  const order = swipeTabs.map(t => t.id);
  const currentRoot = swipeTabs.find(t => t.matches.includes(activeId))?.id ?? null;
  const nextRoot = currentRoot ? neighbourTab(order, currentRoot, 'left') : null;
  const prevRoot = currentRoot ? neighbourTab(order, currentRoot, 'right') : null;
  const swipeBlocked = !!swipeExcludeIds?.includes(activeId);
  useSwipeNavigation(surfaceRef, {
    enabled: !!mobileTabs && !isDesktop && !drawerOpen && !swipeBlocked,
    onSwipeLeft: nextRoot ? () => onSelect(nextRoot) : null,
    onSwipeRight: currentRoot
      ? (prevRoot ? () => onSelect(prevRoot) : () => setDrawerOpen(true))
      : () => onSelect(popBack() ?? order[0] ?? 'dashboard'),
    indicators: { left: swipeBackRef, right: swipeNextRef },
  });

  // Sidebar is a drawer below lg (≤1023px) and a sticky column at lg+. The
  // drawer's open state only matters below lg; above, it's always visible.
  const SidebarInner = () => (
    <div className="h-full flex flex-col">
      {/* Brand */}
      <div className="px-5 py-5 flex items-center gap-3 border-b b2b-alpha-divider">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
          style={{
            background: 'linear-gradient(115deg, #187038 0%, #2B8040 100%)',
            boxShadow: '0 8px 20px -8px rgba(4,120,87,0.5)',
          }}
        >
          <span className="text-white font-black text-xs tracking-wider">SP</span>
        </div>
        <div className="min-w-0">
          <div className="text-sm font-black text-neutral-900" style={{ letterSpacing: '-0.015em' }}>
            Sure<span style={{ color: 'var(--b2b-emerald, #2B8040)' }}>Path</span>
          </div>
          <div className="text-2xs font-bold text-neutral-400 uppercase tracking-widest">Korporat</div>
        </div>
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden ml-auto p-1.5 rounded-lg text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 transition-colors"
          aria-label="Tutup menu"
        >
          <X size={16} strokeWidth={B2B_ICON_STROKE} />
        </button>
      </div>

      {/* Nav — masked top/bottom scroll edges so long menus dissolve softly */}
      <nav className="flex-1 overflow-y-auto b2b-scroll b2b-mask-y p-3 space-y-0.5">
        {nav.map((item, idx) => {
          const prevGroup = idx > 0 ? nav[idx - 1].groupLabel : undefined;
          const showGroup = item.groupLabel && item.groupLabel !== prevGroup;
          return (
            <React.Fragment key={item.id}>
              {showGroup && (
                <div className={`px-2 ${idx === 0 ? 'pt-0' : 'pt-3'} pb-1 text-2xs font-black text-neutral-400 uppercase tracking-widest`}>
                  {item.groupLabel}
                </div>
              )}
              <B2BNavButton
                item={item}
                activeId={activeId}
                onSelect={(id) => { onSelect(id); setDrawerOpen(false); }}
                openFirstChild={isDesktop}
              />
            </React.Fragment>
          );
        })}
      </nav>

      {/* User footer — keyboard-accessible profile trigger + separate logout */}
      <div className="p-3 b2b-safe-pb border-t b2b-alpha-divider">
        <div className="flex items-center gap-2 px-1 py-1 rounded-xl">
          <button
            type="button"
            onClick={() => { onSelect('profile'); setDrawerOpen(false); }}
            className="flex-1 min-w-0 flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-emerald-50/60 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
          >
            <B2BAvatar initials={user.initials} size="sm" tone="brand" />
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold text-neutral-900 truncate">{user.name}</div>
              <div className="text-2xs text-neutral-500 truncate">{user.code}</div>
            </div>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="p-2 rounded-lg hover:bg-rose-50 text-neutral-400 hover:text-rose-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/60"
            aria-label="Keluar"
            title="Keluar"
          >
            <LogOut size={14} strokeWidth={B2B_ICON_STROKE} />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="b2b-dvh-min flex relative z-10"
      style={{ fontFamily: "'Sora', system-ui, sans-serif" }}
    >
      {/* Sidebar — desktop */}
      <aside
        className="hidden lg:flex flex-col w-60 fixed top-0 left-0 b2b-dvh-full z-20 transition-colors duration-200"
        style={{
          background: 'var(--b2b-sidebar, rgba(255,255,255,0.84))',
          backdropFilter: 'blur(24px) saturate(145%)',
          WebkitBackdropFilter: 'blur(24px) saturate(145%)',
          borderRight: '1px solid var(--b2b-border-alpha, rgba(4,120,87,0.12))',
        }}
      >
        <SidebarInner />
      </aside>

      {/* Sidebar — #7 push-over drawer below lg: the page slides aside with it. */}
      <PushDrawer
        open={drawerOpen && !isDesktop}
        onClose={() => setDrawerOpen(false)}
        label="Menu navigasi B2B"
        closeLabel="Tutup menu"
        width={288}
        className="lg:hidden shadow-2xl"
        style={{
          background: 'var(--b2b-panel, rgba(255,255,255,0.97))',
          backdropFilter: 'blur(24px) saturate(145%)',
          WebkitBackdropFilter: 'blur(24px) saturate(145%)',
          borderRight: '1px solid var(--b2b-border-alpha-strong, rgba(4,120,87,0.2))',
        }}
      >
        <SidebarInner />
      </PushDrawer>

      {/* Main column — the swipe surface below lg, and a push layer for the drawer. */}
      <div ref={surfaceRef} className="flex-1 flex flex-col min-w-0 lg:ml-60 nav-push-layer">
        <ShellTopbar
          drawerOpen={drawerOpen}
          onToggleDrawer={() => setDrawerOpen(o => !o)}
          breadcrumb={breadcrumb}
          rightSlot={rightSlot}
          onBellClick={onBellClick}
          bellCount={bellCount}
          darkMode={darkMode}
          onToggleDark={onToggleDark}
          surfaceRef={surfaceRef}
        />

        {/* Content */}
        <main className={`flex-1 p-4 lg:p-6 b2b-safe-pb ${mobileTabs ? 'b2b-main-mobile-pad' : ''}`}>
          {children}
        </main>
      </div>

      {mobileTabs && mobileLabels && (
        <>
          <B2BMobileTabBar
            tabs={mobileTabs}
            nav={nav}
            activeId={activeId}
            onSelect={onSelect}
            onOpenPalette={openCommandPalette}
            labels={mobileLabels}
          />
          <SwipeEdgeIndicator ref={swipeBackRef} side="left" />
          <SwipeEdgeIndicator ref={swipeNextRef} side="right" />
        </>
      )}
    </div>
  );
};

/* Small utility: search input scoped to a table/panel header. Includes
   an inline clear button when non-empty and theme-aware alpha border styling. */
export const B2BSearchInput: React.FC<{
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = 'Cari…', className = '' }) => (
  <div className={`relative ${className}`}>
    <Search size={13} strokeWidth={B2B_ICON_STROKE} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full pl-9 pr-8 py-2 rounded-xl text-xs outline-none transition-all duration-150"
      style={{
        background: 'var(--b2b-input-bg, rgba(255,255,255,0.82))',
        border: '1px solid var(--b2b-border-alpha, rgba(28,28,28,0.10))',
      }}
      onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--b2b-border-alpha-strong, rgba(24,112,56,0.45))'; }}
      onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--b2b-border-alpha, rgba(28,28,28,0.10))'; }}
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Hapus pencarian"
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-neutral-400 hover:text-neutral-700 hover:bg-neutral-100 transition-colors"
      >
        <X size={12} strokeWidth={B2B_ICON_STROKE} />
      </button>
    )}
  </div>
);

/* Primary action button — emerald gradient, matches B2BLogin's submit.
   Sentence case (v2.16.0): label kapital + tracking lebar terasa berteriak di
   setiap layar. Mounts a variant-aware pointer ripple on press (emerald tint on ghost,
   white sheen on solid fills) + blurred icon swap between icon & loader. */
export const B2BButton: React.FC<React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'ghost' | 'danger' | 'success';
  icon?: LucideIcon;
  loading?: boolean;
}> = ({ variant = 'primary', icon: Icon, loading = false, children, className = '', onClick, disabled, style: userStyle, ...rest }) => {
  const base = 'b2b-ripple-container inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-[13px] font-bold tracking-[-0.005em] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-[0.965] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600/60';
  const variantCls = {
    primary: 'text-white',
    ghost:   'text-emerald-800 dark:text-emerald-200 bg-white/80 hover:bg-emerald-50/80 b2b-alpha-border',
    danger:  'text-white',
    success: 'text-white',
  }[variant];
  const style: React.CSSProperties & { '--b2b-ripple-color'?: string } = {
    ...(variant === 'primary'
      ? { background: 'linear-gradient(115deg, #187038 0%, #2B8040 100%)', boxShadow: '0 8px 20px -8px rgba(4,120,87,0.48)' }
      : variant === 'danger'
        ? { background: 'linear-gradient(115deg, #be123c 0%, #e11d48 100%)', boxShadow: '0 8px 20px -8px rgba(225,29,72,0.48)' }
        : variant === 'success'
          ? { background: 'linear-gradient(115deg, #187038 0%, #2B8040 100%)', boxShadow: '0 8px 20px -8px rgba(4,120,87,0.48)' }
          : { background: 'var(--b2b-surface-elevated)' }),
    '--b2b-ripple-color': variant === 'ghost' ? 'rgba(4,120,87,0.20)' : 'rgba(255,255,255,0.55)',
    ...userStyle,
  };

  const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const btn = e.currentTarget;
    const rect = btn.getBoundingClientRect();
    btn.style.setProperty('--b2b-ripple-x', `${e.clientX - rect.left}px`);
    btn.style.setProperty('--b2b-ripple-y', `${e.clientY - rect.top}px`);
    btn.classList.remove('is-rippling');
    void btn.offsetWidth;
    btn.classList.add('is-rippling');
    onClick?.(e);
  };

  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      onClick={handleClick}
      className={`${base} ${variantCls} ${className}`}
      style={style}
    >
      {(loading || Icon) && (
        <B2BIconSwap swapKey={loading ? 'loading' : 'icon'}>
          {loading
            ? <Loader2 size={13} strokeWidth={B2B_ICON_STROKE} className="animate-spin" />
            : Icon
              ? <Icon size={13} strokeWidth={B2B_ICON_STROKE} />
              : null}
        </B2BIconSwap>
      )}
      {children}
    </button>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Skeleton — a shimmering OKLCH rectangle that reads as the shape it replaces.
   Compose via <B2BTableSkeleton>, <B2BListSkeleton>, <B2BCardGridSkeleton>.
────────────────────────────────────────────────────────────────────────── */
export const B2BSkeleton: React.FC<{
  width?: number | string;
  height?: number | string;
  rounded?: 'sm' | 'md' | 'lg' | 'full';
  className?: string;
}> = ({ width = '100%', height = 14, rounded = 'md', className = '' }) => {
  const rc = { sm: 4, md: 8, lg: 14, full: 999 }[rounded];
  return (
    <span
      role="status"
      aria-busy="true"
      aria-label="Memuat…"
      className={`b2b-skel block ${className}`}
      style={{
        width: typeof width === 'number' ? `${width}px` : width,
        height: typeof height === 'number' ? `${height}px` : height,
        borderRadius: rc,
      }}
    />
  );
};

/* Dashboard-flavoured table skeleton: 5 rows, matches typical column count. */
export const B2BTableSkeleton: React.FC<{ rows?: number; cols?: number }> = ({ rows = 5, cols = 4 }) => (
  <div className="b2b-stagger space-y-2 py-2">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-4 py-2.5 px-3">
        {Array.from({ length: cols }).map((__, j) => (
          <B2BSkeleton
            key={j}
            height={14}
            width={j === 0 ? '32%' : j === cols - 1 ? '14%' : '20%'}
            className={j === cols - 1 ? 'ml-auto' : ''}
          />
        ))}
      </div>
    ))}
  </div>
);

/* Card/row list skeleton — used by notifications, payments, audit log, fleet. */
export const B2BListSkeleton: React.FC<{ rows?: number; showIcon?: boolean }> = ({ rows = 4, showIcon = true }) => (
  <div className="b2b-stagger space-y-2.5 py-1" aria-busy="true">
    {Array.from({ length: rows }).map((_, i) => (
      <div key={i} className="flex items-center gap-3 p-3.5 b2b-concentric-inner b2b-alpha-border bg-white/40">
        {showIcon && <B2BSkeleton width={36} height={36} rounded="lg" className="flex-shrink-0" />}
        <div className="flex-1 min-w-0 space-y-2">
          <B2BSkeleton width={i % 2 === 0 ? '48%' : '58%'} height={13} />
          <B2BSkeleton width={i % 2 === 0 ? '72%' : '62%'} height={10} />
        </div>
        <B2BSkeleton width={68} height={22} rounded="full" className="flex-shrink-0" />
      </div>
    ))}
  </div>
);

/* Card grid skeleton — used by documents, insurers, and multi-card panels. */
export const B2BCardGridSkeleton: React.FC<{ count?: number; columnsClass?: string }> = ({
  count = 4,
  columnsClass = 'grid-cols-1 lg:grid-cols-2',
}) => (
  <div className={`grid ${columnsClass} gap-3.5 b2b-stagger`} aria-busy="true">
    {Array.from({ length: count }).map((_, i) => (
      <B2BGlass key={i} className="p-4 space-y-3">
        <div className="flex items-center gap-3">
          <B2BSkeleton width={44} height={44} rounded="lg" className="flex-shrink-0" />
          <div className="flex-1 min-w-0 space-y-1.5">
            <B2BSkeleton width="58%" height={14} />
            <B2BSkeleton width="36%" height={10} />
          </div>
          <B2BSkeleton width={56} height={22} rounded="full" />
        </div>
        <B2BSkeleton width="90%" height={10} />
        <div className="flex gap-2 pt-1">
          <B2BSkeleton width={84} height={22} rounded="full" />
          <B2BSkeleton width={72} height={22} rounded="full" />
        </div>
      </B2BGlass>
    ))}
  </div>
);

/* KPI card skeleton — matches B2BKpi's internal rhythm. */
export const B2BKpiSkeleton: React.FC = () => (
  <B2BGlass className="p-5">
    <div className="flex items-center justify-between mb-2">
      <B2BSkeleton width={72} height={10} />
      <B2BSkeleton width={32} height={32} rounded="lg" />
    </div>
    <B2BSkeleton width="55%" height={28} />
    <B2BSkeleton width="40%" height={10} className="mt-2" />
  </B2BGlass>
);

/* v2.9.5 — Full page skeleton dengan bentuk konten yang akan muncul.
 *
 * Varian:
 *  • dashboard: hero + KPI strip + two list columns
 *  • list     : judul + filter bar + tabel/baris
 *  • form     : judul + 6 input + action bar
 *  • calendar : judul + grid bulan
 *
 * Pakai .b2b-stagger supaya setiap bagian masuk bergantian (bukan serentak).
 */
export const B2BPageSkeleton: React.FC<{ variant?: 'dashboard' | 'list' | 'form' | 'calendar' }> = ({ variant = 'dashboard' }) => {
  if (variant === 'form') {
    return (
      <div className="max-w-3xl mx-auto b2b-stagger space-y-4 py-3">
        <div className="space-y-2">
          <B2BSkeleton width="55%" height={22} />
          <B2BSkeleton width="80%" height={12} />
        </div>
        <B2BGlass className="p-5 space-y-4">
          <B2BSkeleton width="40%" height={11} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <B2BSkeleton key={i} height={46} rounded="lg" />
            ))}
          </div>
        </B2BGlass>
        <B2BGlass className="p-5 space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i}>
              <B2BSkeleton width={90} height={10} />
              <B2BSkeleton height={42} rounded="lg" className="mt-1.5" />
            </div>
          ))}
        </B2BGlass>
        <B2BGlass className="p-5 space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex justify-between">
              <B2BSkeleton width="40%" height={12} />
              <B2BSkeleton width="20%" height={12} />
            </div>
          ))}
          <div className="pt-2 border-t border-neutral-100 flex justify-between items-center">
            <B2BSkeleton width="20%" height={10} />
            <B2BSkeleton width="35%" height={20} />
          </div>
        </B2BGlass>
      </div>
    );
  }
  if (variant === 'list') {
    return (
      <div className="max-w-7xl mx-auto b2b-stagger space-y-4">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-2">
            <B2BSkeleton width={180} height={22} />
            <B2BSkeleton width={260} height={11} />
          </div>
          <B2BSkeleton width={140} height={40} rounded="lg" />
        </div>
        <B2BGlass className="p-3">
          <div className="flex items-center gap-2 mb-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <B2BSkeleton key={i} width={72} height={28} rounded="full" />
            ))}
            <B2BSkeleton width={240} height={30} rounded="lg" className="ml-auto" />
          </div>
          <B2BTableSkeleton rows={6} cols={5} />
        </B2BGlass>
      </div>
    );
  }
  if (variant === 'calendar') {
    return (
      <div className="max-w-7xl mx-auto b2b-stagger space-y-4">
        <div className="space-y-2">
          <B2BSkeleton width={240} height={22} />
          <B2BSkeleton width={320} height={11} />
        </div>
        <B2BGlass className="p-5">
          <div className="grid grid-cols-7 gap-2">
            {Array.from({ length: 35 }).map((_, i) => (
              <B2BSkeleton key={i} height={72} rounded="md" />
            ))}
          </div>
        </B2BGlass>
      </div>
    );
  }
  /* dashboard */
  return (
    <div className="max-w-7xl mx-auto b2b-stagger space-y-5">
      <B2BGlass className="p-6 lg:p-8">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <B2BSkeleton width={140} height={11} />
            <B2BSkeleton width={320} height={28} />
            <B2BSkeleton width={420} height={11} />
          </div>
          <div className="flex gap-2">
            <B2BSkeleton width={130} height={40} rounded="lg" />
            <B2BSkeleton width={130} height={40} rounded="lg" />
          </div>
        </div>
      </B2BGlass>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-4">
        {Array.from({ length: 4 }).map((_, i) => <B2BKpiSkeleton key={i} />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {Array.from({ length: 2 }).map((_, i) => (
          <B2BGlass key={i} className="p-5 space-y-3">
            <div className="flex items-center justify-between">
              <B2BSkeleton width={140} height={14} />
              <B2BSkeleton width={60} height={10} />
            </div>
            <B2BTableSkeleton rows={4} cols={3} />
          </B2BGlass>
        ))}
      </div>
    </div>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   CountUp — smoothly animates a number from 0 → `value` over a short
   duration. Used by KPI cards. Reduced-motion users get the final value
   immediately.
────────────────────────────────────────────────────────────────────────── */
export const B2BCountUp: React.FC<{
  value: number;
  duration?: number;
  format?: (n: number) => string;
}> = ({ value, duration = 700, format }) => {
  const [n, setN] = useState(0);
  const prefersReduced = typeof window !== 'undefined'
    && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    if (prefersReduced) { setN(value); return; }
    const start = performance.now();
    const from = n;          // animate from the currently displayed number
    let raf = 0;
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / duration);
      // ease-out-quart
      const eased = 1 - Math.pow(1 - p, 4);
      setN(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration, prefersReduced]);

  return <>{format ? format(n) : n.toLocaleString('id-ID')}</>;
};

/* ──────────────────────────────────────────────────────────────────────────
   Toast system — tiny, dependency-free. A top-right stack that holds the
   latest 3 messages; each enters with slide-in-right and auto-dismisses.
   Call `toast.success(msg)` / `toast.error(msg)` / `toast.info(msg)` from
   anywhere inside a <B2BToastProvider>.
────────────────────────────────────────────────────────────────────────── */
type ToastVariant = 'success' | 'error' | 'info';
interface Toast { id: number; variant: ToastVariant; msg: string }

const ToastContext = React.createContext<{
  push: (variant: ToastVariant, msg: string) => void;
}>({ push: () => {} });

export const useB2BToast = () => {
  const { push } = React.useContext(ToastContext);
  return {
    success: (msg: string) => push('success', msg),
    error:   (msg: string) => push('error', msg),
    info:    (msg: string) => push('info', msg),
  };
};

export const B2BToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const reduce = useReducedMotion();

  const dismiss = (id: number) => setToasts(prev => prev.filter(t => t.id !== id));

  const push = (variant: ToastVariant, msg: string) => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev.slice(-2), { id, variant, msg }]);
    setTimeout(() => dismiss(id), 3800);
  };

  // Ikon lucide (tanpa emoji/simbol teks); info memakai jade, bukan biru/indigo.
  const tone: Record<ToastVariant, { bg: string; border: string; icon: LucideIcon }> = {
    success: { bg: 'rgba(5,150,105,0.98)',  border: 'rgba(5,150,105,0.35)',  icon: Check },
    error:   { bg: 'rgba(225,29,72,0.98)',  border: 'rgba(225,29,72,0.35)',  icon: AlertCircle },
    info:    { bg: 'rgba(17,95,87,0.98)',   border: 'rgba(17,95,87,0.35)',   icon: Info },
  };

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="true"
        className="fixed top-4 right-4 z-[80] flex flex-col gap-2 pointer-events-none"
        style={{ maxWidth: 'calc(100vw - 2rem)' }}
      >
        <AnimatePresence initial={false}>
          {toasts.map(t => (
            <motion.div
              key={t.id}
              layout={!reduce}
              role="status"
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: -16, scale: 0.94 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, x: 24, scale: 0.95 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30 }}
              className="pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-xl text-white shadow-xl"
              style={{
                background: tone[t.variant].bg,
                border: `1px solid ${tone[t.variant].border}`,
                boxShadow: `0 20px 48px -20px ${tone[t.variant].bg}`,
                minWidth: 260, maxWidth: 420,
              }}
            >
              <span
                className="flex items-center justify-center w-6 h-6 rounded-full text-xs font-black flex-shrink-0"
                style={{ background: 'rgba(255,255,255,0.22)' }}
              >
                {React.createElement(tone[t.variant].icon, { size: 13, strokeWidth: 2.25, 'aria-hidden': true })}
              </span>
              <span className="text-xs font-bold leading-snug flex-1">{t.msg}</span>
              <button
                type="button"
                onClick={() => dismiss(t.id)}
                aria-label="Tutup notifikasi"
                className="p-1 rounded-lg hover:bg-white/15 transition-colors flex-shrink-0"
              >
                <X size={13} />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

/* ──────────────────────────────────────────────────────────────────────────
   Command palette (⌘K / Ctrl+K) — quick jump across nav sections + custom
   quick actions (e.g. Ask Pathy, Refresh data, Change password).
────────────────────────────────────────────────────────────────────────── */
export interface B2BCommandAction {
  id: string;
  label: string;
  group: string;
  icon: LucideIcon;
  onRun: () => void;
}
export const B2BCommandPalette: React.FC<{
  nav: B2BNavItem[];
  onSelect: (id: string) => void;
  extraActions?: B2BCommandAction[];
}> = ({ nav, onSelect, extraActions = [] }) => {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [cursor, setCursor] = useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault(); setOpen(o => !o); return;
      }
      if (!open) return;
      if (e.key === 'Escape') { e.preventDefault(); setOpen(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  useEffect(() => { if (open) { setQ(''); setCursor(0); setTimeout(() => inputRef.current?.focus(), 50); } }, [open]);

  const entries: Array<{ id: string; label: string; group: string; icon: LucideIcon; run: () => void }> = [];
  for (const item of nav) {
    if (item.children?.length) {
      for (const c of item.children) {
        entries.push({ id: c.id, label: c.label, group: item.label, icon: item.icon, run: () => onSelect(c.id) });
      }
    } else {
      entries.push({ id: item.id, label: item.label, group: item.groupLabel ?? 'Nav', icon: item.icon, run: () => onSelect(item.id) });
    }
  }
  for (const act of extraActions) {
    entries.push({ id: act.id, label: act.label, group: act.group, icon: act.icon, run: act.onRun });
  }

  const results = q
    ? entries.filter(e =>
        e.label.toLowerCase().includes(q.toLowerCase()) ||
        e.group.toLowerCase().includes(q.toLowerCase()))
    : entries;

  const pick = (entry: (typeof entries)[number]) => { entry.run(); setOpen(false); };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-[70] b2b-dvh-full flex items-start justify-center pt-[min(6rem,12dvh)]" onClick={() => setOpen(false)}>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.16 }}
            aria-hidden
            className="absolute inset-0 bg-neutral-900/45 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Palet perintah"
            onClick={e => e.stopPropagation()}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -10 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: -8 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 440, damping: 32 }}
            className="relative w-full max-w-lg mx-4 b2b-concentric-card overflow-hidden"
            style={{
              background: 'var(--b2b-panel, rgba(255,255,255,0.98))',
              backdropFilter: 'blur(24px) saturate(145%)',
              WebkitBackdropFilter: 'blur(24px) saturate(145%)',
              border: '1px solid var(--b2b-border-alpha-strong, rgba(24,112,56,0.16))',
              boxShadow: '0 24px 60px -24px rgba(28, 28, 28,0.45)',
            }}
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b b2b-alpha-divider">
              <Search size={14} strokeWidth={B2B_ICON_STROKE} className="text-neutral-400" />
              <input
                ref={inputRef}
                value={q}
                onChange={e => { setQ(e.target.value); setCursor(0); }}
                onKeyDown={e => {
                  if (e.key === 'ArrowDown') { e.preventDefault(); setCursor(c => Math.min(c + 1, results.length - 1)); }
                  if (e.key === 'ArrowUp')   { e.preventDefault(); setCursor(c => Math.max(c - 1, 0)); }
                  if (e.key === 'Enter' && results[cursor]) { e.preventDefault(); pick(results[cursor]); }
                }}
                placeholder="Cari halaman atau aksi…"
                className="flex-1 bg-transparent outline-none text-sm text-neutral-900 placeholder-neutral-400"
              />
              <kbd className="text-2xs font-bold px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-500 b2b-alpha-border">ESC</kbd>
            </div>
            <div className="max-h-[min(20rem,52dvh)] overflow-y-auto b2b-scroll b2b-mask-y p-2">
              {results.length === 0 ? (
                <div className="text-center text-xs text-neutral-400 py-8">Tidak ada hasil.</div>
              ) : (
                results.map((r, i) => {
                  const RI = r.icon;
                  return (
                    <button
                      key={r.id + i}
                      type="button"
                      onMouseEnter={() => setCursor(i)}
                      onClick={() => pick(r)}
                      className={`w-full flex items-center gap-3 px-3 py-2.5 b2b-concentric-inner text-left transition-all ${
                        i === cursor ? 'bg-emerald-50 text-emerald-700' : 'text-neutral-700 hover:bg-emerald-50/60'
                      }`}
                    >
                      <RI size={14} strokeWidth={B2B_ICON_STROKE} className={i === cursor ? 'text-emerald-600' : 'text-neutral-400'} />
                      <span className="text-xs font-bold flex-1 truncate">{r.label}</span>
                      <span className="text-2xs font-bold text-neutral-400 uppercase tracking-widest">{r.group}</span>
                      {i === cursor && <ChevronRight size={12} strokeWidth={B2B_ICON_STROKE} />}
                    </button>
                  );
                })
              )}
            </div>
            <div className="flex items-center gap-2 px-4 py-2 border-t b2b-alpha-divider text-2xs text-neutral-400">
              <kbd className="font-bold px-1.5 py-0.5 rounded bg-neutral-100 b2b-alpha-border">↑↓</kbd>
              <span>navigasi</span>
              <kbd className="font-bold px-1.5 py-0.5 rounded bg-neutral-100 b2b-alpha-border">↵</kbd>
              <span>pilih</span>
              <span className="ml-auto">
                <kbd className="font-bold px-1.5 py-0.5 rounded bg-neutral-100 b2b-alpha-border">⌘ K</kbd>
                <span className="ml-1">buka</span>
              </span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
