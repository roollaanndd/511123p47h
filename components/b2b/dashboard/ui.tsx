// B2B Dashboard primitives — cards, tables, pills, buttons, toasts.
// One file, so every B2B screen can import from the same vocabulary and the
// portal reads as one surface. The frame around them (sidebar, topbar, phone
// tabs, search) is components/shared/meja/PortalFrame.tsx since v2.86.0.

import React, { useEffect, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Search, X, ArrowUpRight, Loader2, Shield, Check, AlertCircle, Info, RefreshCw } from 'lucide-react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { EmptyState } from '../../ui/EmptyState';

/** Matched Lucide stroke weight calibrated to Sora's geometric letter stems. */
export const B2B_ICON_STROKE = 1.75;

/** Ikon menu: Lucide atau keluarga Kristal (components/shared/glass). */
export type B2BIconType = React.ComponentType<{ size?: number | string; strokeWidth?: number | string; className?: string }>;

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
   Shared B2B motion and surface styles, mounted once by the portal.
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
      // Di dalam `.sp-icy-glass` isi kaca jadi gradien berkilau (--b2b-glass-fill);
      // di luar itu jatuh ke warna kaca lama.
      background: strong
        ? 'var(--b2b-glass-strong-fill, var(--b2b-glass-strong, rgba(255,255,255,0.90)))'
        : 'var(--b2b-glass-fill, var(--b2b-glass, rgba(255,255,255,0.78)))',
      backdropFilter: 'var(--icy-blur, blur(20px) saturate(145%))',
      WebkitBackdropFilter: 'var(--icy-blur, blur(20px) saturate(145%))',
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
   Menu portal: dipakai rangka Meja kerja (components/shared/meja/PortalFrame)
   dan tab bawah HP (mobileNav.tsx).
────────────────────────────────────────────────────────────────────────── */
export interface B2BNavItem {
  id: string;
  label: string;
  icon: B2BIconType;
  badge?: number;
  /** Primary CTA — aksen oranye + indikator kecil berdenyut. */
  featured?: boolean;
  /** Pengelompokan visual: label section di atas item. */
  groupLabel?: string;
  /** `icon` is optional: the sidebar ignores it, the mobile menu uses it (falls back to the parent's). */
  children?: { id: string; label: string; icon?: B2BIconType }[];
}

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
        <B2BGlass className="p-4 sm:p-5 space-y-3">
          <div className="space-y-2">
            <B2BSkeleton width="55%" height={22} />
            <B2BSkeleton width="80%" height={12} />
          </div>
          {/* Bentuk stepper kaca: titik + rel */}
          <div className="flex items-center gap-2 pt-1" aria-hidden>
            {Array.from({ length: 5 }).map((_, i) => (
              <React.Fragment key={i}>
                <B2BSkeleton width={30} height={30} rounded="full" className="shrink-0" />
                {i < 4 && <B2BSkeleton height={3} rounded="full" className="flex-1" />}
              </React.Fragment>
            ))}
          </div>
        </B2BGlass>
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
