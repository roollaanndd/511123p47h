// Primitive "Kaca Pagi" untuk apps mitra (v2.9.0).
//
// Satu tempat untuk bentuk yang berulang di setiap layar mitra: kartu kaca,
// judul bagian, header halaman, tombol, chip, baris daftar, keadaan kosong,
// dan kerangka muat. Gayanya ada di src/styles/agent-glass.css (kelas .ag-*);
// berkas ini hanya menyusun markup dan aksesibilitasnya, tanpa logika data.

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import AgIcon, { type AgIconName } from './AgIcon';
import { hasPaperIcon } from './PaperIcon';
import { OverlayPortal } from '../../ui/OverlayPortal';
import PaperScene, { type PaperSceneName } from './PaperScene';
import BukitHero, { AgHeroRidge, AgHeroScene, AgHeroStrata, AgTierBadge, useDayPart } from './BukitHero';

const cx = (...parts: Array<string | false | null | undefined>) => parts.filter(Boolean).join(' ');

const TAB_SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.75 };

export function triggerAgRipple(e: React.MouseEvent<HTMLElement>) {
  const el = e.currentTarget;
  const rect = el.getBoundingClientRect();
  el.style.setProperty('--ag-ripple-x', `${e.clientX - rect.left}px`);
  el.style.setProperty('--ag-ripple-y', `${e.clientY - rect.top}px`);
  el.classList.remove('is-rippling');
  void el.offsetWidth;
  el.classList.add('is-rippling');
}
const triggerRipple = triggerAgRipple;

/* ── Kartu kaca ─────────────────────────────────────────────────────────── */
export const AgGlass: React.FC<{
  children: React.ReactNode;
  className?: string;
  strong?: boolean;
  /** Kartu yang seluruhnya bisa ditekan. */
  onClick?: () => void;
  ariaLabel?: string;
  style?: React.CSSProperties;
}> = ({ children, className, strong, onClick, ariaLabel, style }) => {
  const cls = cx('ag-glass', strong && 'ag-glass--strong', onClick && 'ag-glass--press ag-ripple flex flex-col items-start justify-start text-left w-full', className);
  return onClick ? (
    <button
      type="button"
      onClick={(e) => { triggerRipple(e); onClick(); }}
      aria-label={ariaLabel}
      className={cls}
      style={{ ...style, ['--ag-ripple-color' as string]: 'rgba(4, 120, 87, 0.14)' }}
    >
      {children}
    </button>
  ) : (
    <div className={cls} style={style}>{children}</div>
  );
};

/* ── Judul bagian ───────────────────────────────────────────────────────── */
export const AgSection: React.FC<{
  title: string;
  action?: { label: string; onClick: () => void };
  children: React.ReactNode;
  className?: string;
  /** Urutan muncul (stagger) saat layar terbuka. */
  index?: number;
}> = ({ title, action, children, className, index = 0 }) => (
  <section className={cx('ag-rise', className)} style={{ ['--i' as string]: index }} aria-label={title}>
    <div className="mb-3 flex items-center justify-between gap-3 px-4">
      <h2 className="ag-title">{title}</h2>
      {action && (
        <button type="button" onClick={action.onClick} className="ag-btn ag-btn--quiet ag-press -mr-2">
          {action.label}
          <AgIcon name="chevron" size={14} strokeWidth={2} />
        </button>
      )}
    </div>
    {children}
  </section>
);

/* ── Header halaman (layar selain Beranda) ──────────────────────────────── */
export const AgPageHeader: React.FC<{
  title: string;
  subtitle?: string;
  icon?: AgIconName;
  managedId?: string | false;
  action?: React.ReactNode;
  onBack?: () => void;
  backLabel?: string;
}> = ({ title, subtitle, icon, managedId, action, onBack, backLabel = 'Kembali' }) => (
  <header className="ag-rise flex items-center gap-3 px-4 pb-4 pt-5">
    {onBack ? (
      <button type="button" onClick={onBack} aria-label={backLabel} className="ag-iconbtn ag-press shrink-0">
        <AgIcon name="back" size={20} strokeWidth={2} />
      </button>
    ) : icon ? (
      <AgTile icon={icon} size={48} managedId={managedId} />
    ) : null}
    <div className="min-w-0 flex-1 text-left">
      <h1 className="truncate text-[20px] font-bold leading-[1.2] tracking-[-0.02em]" style={{ color: 'var(--ag-ink)' }}>{title}</h1>
      {subtitle && <p className="ag-caption mt-0.5 truncate">{subtitle}</p>}
    </div>
    {action && <div className="shrink-0">{action}</div>}
  </header>
);

/* ── Tombol (dengan pointer-origin ripple + spring press) ──────────────── */
type AgButtonVariant = 'primary' | 'spark' | 'glass' | 'quiet';
export const AgButton: React.FC<{
  children: React.ReactNode;
  onClick?: () => void;
  variant?: AgButtonVariant;
  size?: 'md' | 'sm';
  icon?: AgIconName;
  iconRight?: AgIconName;
  disabled?: boolean;
  loading?: boolean;
  type?: 'button' | 'submit';
  className?: string;
  ariaLabel?: string;
}> = ({ children, onClick, variant = 'primary', size = 'md', icon, iconRight, disabled, loading, type = 'button', className, ariaLabel }) => {
  const isSolid = variant === 'primary';
  const style: React.CSSProperties & { '--ag-icon-accent'?: string; '--ag-ripple-color'?: string } = {
    ...(isSolid ? { '--ag-ripple-color': 'rgba(255, 255, 255, 0.28)' } : {}),
  };
  return (
    <button
      type={type}
      onClick={(e) => { triggerRipple(e); onClick?.(); }}
      disabled={disabled || loading}
      aria-label={ariaLabel}
      aria-busy={loading || undefined}
      className={cx('ag-btn ag-press ag-ripple', `ag-btn--${variant}`, size === 'sm' && 'ag-btn--sm', className)}
      style={style}
    >
      {loading
        ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
        : icon && <AgIcon name={icon} size={size === 'sm' ? 16 : 18} strokeWidth={2} />}
      {children}
      {iconRight && !loading && <AgIcon name={iconRight} size={size === 'sm' ? 14 : 16} strokeWidth={2.2} />}
    </button>
  );
};

/* ── Tab filter animasi (shared-element gliding pill) ───────────────────── */
export interface AgTabOption<T extends string = string> {
  id: T;
  label: string;
  count?: number;
}
export function AgSegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId = 'ag-seg-pill',
  variant = 'pills',
  className = '',
}: {
  options: ReadonlyArray<AgTabOption<T>>;
  value: T;
  onChange: (next: NoInfer<T>) => void;
  layoutId?: string;
  variant?: 'pills' | 'bar';
  className?: string;
}) {
  const reduce = useReducedMotion();
  const railRef = useRef<HTMLDivElement>(null);
  // Pil yang aktif selalu terlihat utuh. Hanya relnya yang digeser, bukan layarnya.
  useEffect(() => {
    const rail = railRef.current;
    const pill = rail?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!rail || !pill || rail.scrollWidth <= rail.clientWidth) return;
    const left = pill.offsetLeft;
    if (left < rail.scrollLeft) rail.scrollLeft = left - 12;
    else if (left + pill.offsetWidth > rail.scrollLeft + rail.clientWidth) rail.scrollLeft = left + pill.offsetWidth - rail.clientWidth + 2;
  }, [value]);
  // v2.75.0: bilah tab seperti kontrol segmen iPhone. Pilihan yang aktif
  // berupa kertas putih yang meluncur; hijau penuh disimpan untuk tombol utama.
  if (variant === 'bar') {
    return (
      <div role="tablist" className={cx('ag-segbar', className)}>
        {options.map(opt => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.id)}
              className="ag-segbar__item ag-press"
            >
              {active && (
                <motion.span layoutId={layoutId} transition={reduce ? { duration: 0 } : TAB_SPRING} aria-hidden="true" className="ag-segbar__thumb" />
              )}
              <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
                {opt.label}
                {typeof opt.count === 'number' && <span className="ag-segbar__count">{opt.count}</span>}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      ref={railRef}
      role="tablist"
      className={cx('relative flex gap-1.5 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden', className)}
    >
      {options.map(opt => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className="relative flex-shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold transition-colors ag-press"
            style={active
              ? { color: 'var(--agk-choice-ink, var(--spc-accent-ink))', border: '1px solid transparent' }
              : { color: 'var(--ag-ink2)', background: 'var(--ag-glass-strong)', border: '1px solid var(--ag-hairline)' }}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={reduce ? { duration: 0 } : TAB_SPRING}
                aria-hidden="true"
                className="absolute -inset-px rounded-full"
                style={{ background: 'var(--agk-choice, var(--spc-accent-tint))' }}
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {typeof opt.count === 'number' && (
              <span
                className={cx(
                  'relative z-10 text-2xs font-bold px-1.5 py-0.5 rounded-full leading-none',
                  'bg-black/5 dark:bg-white/10',
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

/* ── Bottom Sheet animasi (spring slide-up + Esc dismiss) ──────────────── */
export const AgBottomSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeightClass?: string;
}> = ({ open, onClose, title, subtitle, children, maxHeightClass = 'max-h-[88dvh]' }) => {
  const reduce = useReducedMotion();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  // Di dalam halaman lembar ini terkurung: judulnya di bawah kepala layar dan
  // dock tetap bisa dipilih di atasnya. OverlayPortal menaruhnya di atas semua.
  return (
    <OverlayPortal>
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0 } : { duration: 0.2 }}
            onClick={onClose}
            aria-hidden="true"
            className="sp-scrim absolute inset-0 bg-black/50 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={title ?? 'Detail'}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 36 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 28 }}
            transition={reduce ? { duration: 0 } : { duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            onClick={e => e.stopPropagation()}
            className={cx('ag-sheet relative w-full max-w-lg rounded-t-[28px] overflow-hidden flex flex-col', maxHeightClass)}
            style={{ transformOrigin: 'bottom center' }}
          >
            <div className="flex justify-center pt-3 pb-1 shrink-0">
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-white/20" />
            </div>
            {(title || subtitle) && (
              <div className="flex items-start justify-between gap-3 px-5 pt-2 pb-3 shrink-0">
                <div className="min-w-0 text-left">
                  {title && <h3 className="text-[20px] font-bold leading-[1.2] truncate" style={{ color: 'var(--ag-ink)' }}>{title}</h3>}
                  {subtitle && <p className="ag-body mt-1 truncate">{subtitle}</p>}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Tutup"
                  className="ag-iconbtn ag-press !w-9 !h-9 shrink-0"
                >
                  <AgIcon name="close" size={16} strokeWidth={2} />
                </button>
              </div>
            )}
            <div className="overflow-y-auto px-5 pb-9 pt-1 text-left">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
    </OverlayPortal>
  );
};

/* ── Bilah pencarian kaca dengan tombol hapus cepat ────────────────────── */
export const AgSearchInput: React.FC<{
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onChange, placeholder = 'Cari…', className = '' }) => (
  <div className={cx('relative', className)}>
    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 opacity-55">
      <AgIcon name="search" size={16} strokeWidth={2} />
    </span>
    <input
      type="search"
      value={value}
      onChange={e => onChange(e.target.value)}
      placeholder={placeholder}
      className="w-full min-h-[44px] pl-10 pr-9 rounded-[14px] text-[14px] font-normal leading-[1.5] outline-none transition"
      style={{
        background: 'var(--ag-glass-strong)',
        border: '1px solid var(--ag-hairline)',
        color: 'var(--ag-ink)',
      }}
    />
    {value && (
      <button
        type="button"
        onClick={() => onChange('')}
        aria-label="Hapus pencarian"
        className="absolute right-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center opacity-60 hover:opacity-100 ag-press"
      >
        <AgIcon name="close" size={14} strokeWidth={2} />
      </button>
    )}
  </div>
);

/* ── Chip status ────────────────────────────────────────────────────────── */
export type AgChipTone = 'green' | 'spark' | 'mute' | 'danger';
export const AgChip: React.FC<{ children: React.ReactNode; tone?: AgChipTone; icon?: AgIconName; className?: string }> = ({
  children, tone = 'green', icon, className,
}) => (
  <span className={cx('ag-chip', tone !== 'green' && `ag-chip--${tone}`, className)}>
    {icon && <AgIcon name={icon} size={12} strokeWidth={2} />}
    {children}
  </span>
);

/* ── Wadah ikon (squircle multi-tone bergaya OVO) ──────────────────────── */
export type AgTileTone = 'emerald' | 'sky' | 'amber' | 'teal' | 'rose' | 'blue' | 'gold' | 'mint';
/** Nada kategori lapisan Terrace (agent-terrace.css). Tanpa nada = kapsul netral. */
export type AgTone = 'forest' | 'leaf' | 'sun' | 'clay' | 'jade' | 'plum';
export const AgTile: React.FC<{
  icon: AgIconName; size?: number; iconSize?: number; managedId?: string | false;
  tone?: AgTileTone | AgTone; solid?: boolean; className?: string;
}> = ({
  icon, size = 44, iconSize, managedId, tone = 'emerald', solid = false, className,
}) => {
  const terrace = TERRACE_TONES.has(tone as AgTone);
  // v2.80.0: ikon kertas sudah berwarna, jadi ubinnya tidak ikut diwarnai.
  const paper = !solid && hasPaperIcon(icon);
  return (
    <span
      data-paper={paper || undefined}
      className={cx('ag-tile shrink-0', !terrace && tone !== 'emerald' && `ag-tile--${tone}`, className)}
      data-tone={terrace ? tone : undefined}
      data-solid={terrace && solid ? 'true' : undefined}
      style={{ width: size, height: size, borderRadius: Math.max(12, Math.round(size * 0.4)) }}
    >
      <AgIcon name={icon} paper={paper} size={paper ? Math.round(size * 0.86) : iconSize ?? Math.round(size * 0.5)} managedId={managedId} />
    </span>
  );
};

/** Ikon di kiri baris daftar: kertas berwarna, atau kapsul bernada bila namanya belum punya gambar kertas. */
export const AgMark: React.FC<{ icon: AgIconName; tone?: 'leaf' | 'spark' | 'danger' }> = ({ icon, tone }) => {
  const paper = hasPaperIcon(icon);
  return (
    <span className="agb-today__icon" data-paper={paper || undefined} data-tone={tone} aria-hidden="true">
      <AgIcon name={icon} paper={paper} size={paper ? 34 : 20} strokeWidth={1.9} managedId={false} />
    </span>
  );
};
const TERRACE_TONES = new Set<AgTone>(['forest', 'leaf', 'sun', 'clay', 'jade', 'plum']);

/** Saklar kecil. role=switch supaya pembaca layar
 *  menyebut status Aktif/Nonaktif; getarnya diatur sendiri (data-no-haptic)
 *  agar saat dimatikan tidak ikut bergetar sekali lagi. */
export const AgSwitch: React.FC<{ on: boolean; disabled?: boolean; label: string; onChange: (next: boolean) => void }> = ({ on, disabled, label, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    data-no-haptic
    onClick={() => onChange(!on)}
    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full before:absolute before:-inset-2 before:content-[''] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25 disabled:opacity-40 ${on ? 'bg-brand-600 dark:bg-brand-400' : 'bg-neutral-300 dark:bg-white/20'}`}
  >
    <span
      aria-hidden
      style={{ background: '#FFFFFF' }}
      className={`inline-block h-5 w-5 rounded-full shadow-sm transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${on ? 'translate-x-6' : 'translate-x-1'}`}
    />
  </button>
);

/* ── Baris daftar ───────────────────────────────────────────────────────── */
export const AgRow: React.FC<{
  icon?: AgIconName;
  tone?: AgTone;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  trailing?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}> = ({ icon, tone, title, subtitle, trailing, onClick, className }) => {
  const body = (
    <>
      {icon && <AgTile icon={icon} size={40} tone={tone} />}
      <span className="min-w-0 flex-1 text-left">
        {/* Dua baris, bukan dipotong: judul adalah alasan orang mengetuk barisnya. */}
        <span className="line-clamp-2 text-[16px] font-semibold leading-[1.3]" style={{ color: 'var(--ag-ink)' }}>{title}</span>
        {subtitle && <span className="ag-caption mt-0.5 line-clamp-2">{subtitle}</span>}
      </span>
      {trailing}
      {onClick && !trailing && <AgIcon name="chevron" size={16} strokeWidth={2} className="opacity-50" />}
    </>
  );
  return onClick
    ? <button type="button" onClick={(e) => { triggerRipple(e); onClick(); }} className={cx('ag-row ag-press ag-ripple w-full', className)} style={{ ['--ag-ripple-color' as string]: 'rgba(4, 120, 87, 0.12)' }}>{body}</button>
    : <div className={cx('ag-row', className)}>{body}</div>;
};

/* ── Keadaan kosong dan gagal muat ──────────────────────────────────────── */
/* v2.77.0: satu bentuk untuk seluruh Apps Mitra. Layar utama memakai adegan
 * kertas (`scene`), bagian kecil di dalam layar cukup ikonnya (`icon`). Yang
 * kosong selalu punya satu jalan keluar: satu tombol, bukan jalan buntu. */
export const AgEmpty: React.FC<{
  title: string;
  body?: string;
  action?: { label: string; onClick: () => void; icon?: AgIconName };
  /** Adegan kertas berlapis, untuk layar yang seluruhnya kosong. */
  scene?: PaperSceneName;
  icon?: AgIconName;
  tone?: AgTone;
  className?: string;
}> = ({ icon = 'box', title, body, action, scene, tone, className }) => (
  <div className={cx('agb-empty', className)} data-scene={scene ? 'true' : undefined}>
    {scene ? <PaperScene name={scene} className="agb-empty__art" /> : <AgTile icon={icon} size={48} tone={tone} className="agb-empty__tile" />}
    <div className="agb-empty__text">
      <p className="agb-empty__title">{title}</p>
      {body && <p className="agb-empty__body">{body}</p>}
      {action && (
        <AgButton variant={scene ? 'primary' : 'glass'} size={scene ? 'md' : 'sm'} icon={action.icon} onClick={action.onClick} className="agb-empty__action">
          {action.label}
        </AgButton>
      )}
    </div>
  </div>
);

/** Gagal muat: apa yang belum tampil, lalu tombol untuk mencoba lagi. */
export const AgLoadError: React.FC<{
  title: string;
  body?: string;
  onRetry: () => void;
  retryLabel?: string;
  busy?: boolean;
  className?: string;
}> = ({ title, body = 'Periksa koneksi internet, lalu coba lagi.', onRetry, retryLabel = 'Coba lagi', busy, className }) => (
  <div role="alert" className={cx('ag-glass agb-empty', className)}>
    <span className="agb-today__icon agb-empty__tile" data-tone="spark" aria-hidden="true"><AgIcon name="offline" size={22} managedId={false} /></span>
    <div className="agb-empty__text">
      <p className="agb-empty__title">{title}</p>
      <p className="agb-empty__body">{body}</p>
      <AgButton size="sm" loading={busy} onClick={onRetry} className="agb-empty__action">{retryLabel}</AgButton>
    </div>
  </div>
);

/* ── Format nominal (§16.1 #5: pemisah ribuan, 2 desimal & sen lebih kecil) */
const AMOUNT_SIZE_CLASS: Record<'xl' | 'lg' | 'md' | 'sm', string> = {
  xl: 'text-[28px] font-bold leading-[1.15]',
  lg: 'text-[20px] font-bold leading-[1.2]',
  md: 'text-[16px] font-bold leading-[1.25]',
  sm: 'text-[14px] font-bold leading-[1.35]',
};
export const AgAmount: React.FC<{
  value: number;
  currency?: string;
  showDecimals?: boolean;
  size?: 'xl' | 'lg' | 'md' | 'sm';
  className?: string;
  style?: React.CSSProperties;
}> = ({ value, currency = 'Rp', showDecimals = true, size = 'lg', className, style }) => {
  const safe = Number.isFinite(value) ? value : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const fixed = abs.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  const formattedInt = Number(intPart).toLocaleString('id-ID');
  return (
    <span className={cx('ag-amount', AMOUNT_SIZE_CLASS[size], className)} style={style}>
      {negative && <span className="mr-0.5">-</span>}
      {currency && <span className="ag-amount__cur">{currency}</span>}
      <span>{formattedInt}</span>
      {showDecimals && <span className="ag-amount__dec">,{decPart}</span>}
    </span>
  );
};

/** Ukuran angka utama di kepala layar mengikuti panjang nominalnya, supaya
 *  ratusan miliar pun tetap satu baris di HP 320 px. Lihat .agb-amount. */
export const heroAmountSize = (value: number): 'l' | 'm' | 's' => {
  const digits = String(Math.trunc(Math.abs(Number.isFinite(value) ? value : 0))).length;
  return digits <= 9 ? 'l' : digits <= 11 ? 'm' : 's';
};

/* ── Kerangka muat ──────────────────────────────────────────────────────── */
export const AgSkeleton: React.FC<{ className?: string; style?: React.CSSProperties }> = ({ className, style }) => (
  <span aria-hidden="true" className={cx('ag-skel block', className)} style={style} />
);

/** Baris daftar yang sedang dimuat: ikon, dua baris teks, dan nilai di kanan. */
export const AgListSkeleton: React.FC<{ rows?: number; label?: string }> = ({ rows = 4, label }) => (
  <div className="space-y-3" role={label ? 'status' : undefined} aria-label={label}>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="ag-screen-skel__row flex items-center gap-3 rounded-[22px] p-3.5">
        <AgSkeleton className="h-11 w-11 shrink-0" style={{ borderRadius: '40%' }} />
        <div className="min-w-0 flex-1 space-y-2">
          <AgSkeleton className="h-3.5 rounded-full" style={{ width: `${70 - i * 8}%` }} />
          <AgSkeleton className="h-3 w-2/5 rounded-full" />
        </div>
        <AgSkeleton className="h-6 w-14 shrink-0 rounded-full" />
      </div>
    ))}
  </div>
);

/** Kerangka layar dalam (v2.50.0): kartu kepala, baris pil dan daftar.
 *  Dipakai saat layar baru memuat datanya, sehingga perpindahan layar tidak
 *  menampilkan pemutar atau layar kosong. `hero` = tinggi kartu kepala. */
export const AgScreenSkeleton: React.FC<{ label: string; hero?: number; rows?: number; chips?: boolean }> = ({
  label, hero = 148, rows = 4, chips = true,
}) => (
  <div role="status" aria-live="polite" aria-label={label} className="ag-screen-skel space-y-5 px-4 pt-4 pb-24">
    {hero > 0 && <AgSkeleton className="w-full" style={{ height: hero, borderRadius: 28 }} />}
    {chips && (
      <div className="flex gap-2">
        {[84, 72, 96].map((w, i) => <AgSkeleton key={i} className="h-9" style={{ width: w, borderRadius: 999 }} />)}
      </div>
    )}
    <AgListSkeleton rows={rows} />
    <span className="sr-only">{label}</span>
  </div>
);

/** Kerangka Beranda: kepala layar aslinya (bukit bukan data, jadi tidak perlu
 *  ditunggu), lalu kotak-kotak setinggi isi yang akan muncul. */
export const AgHomeSkeleton: React.FC<{ label: string }> = ({ label }) => {
  const part = useDayPart();
  return (
    <div role="status" aria-label={label} className="ag-home" data-skeleton="true">
      <BukitHero part={part} scene={<AgHeroScene part={part} />} className="agb-hero--home">
        <AgSkeleton className="agb-skel h-4 w-24 rounded-full" />
        <AgSkeleton className="agb-skel mt-4 h-9 w-56 rounded-xl" />
        <AgSkeleton className="agb-skel mt-4 h-7 w-44 rounded-full" />
      </BukitHero>
      <div className="ag-home-sheet">
        <div className="agb-actions">
          {Array.from({ length: 4 }, (_, i) => (
            <span key={i} className="agb-action">
              <AgSkeleton className="h-14 w-14" style={{ borderRadius: 20 }} />
              <AgSkeleton className="h-3 w-12 rounded-full" />
            </span>
          ))}
        </div>
        <div className="px-4"><AgSkeleton className="h-[76px] w-full" style={{ borderRadius: 22 }} /></div>
        <div className="px-4"><AgSkeleton className="h-[300px] w-full" style={{ borderRadius: 24 }} /></div>
      </div>
    </div>
  );
};

/** Kerangka Dompet: langit dan lapisan bukitnya sudah di tempat. */
/** `layers`: nama tiap lapisan bukit. Teksnya tetap, jadi langsung tampil. */
export const AgWalletSkeleton: React.FC<{ label: string; layers: string[] }> = ({ label, layers }) => {
  const part = useDayPart();
  return (
    <div role="status" aria-live="polite" aria-label={label} className="pb-24" data-skeleton="true">
      <BukitHero
        part={part}
        edge={1}
        className="agb-hero--wallet"
        scene={(
          <AgHeroStrata
            label={label}
            items={layers.map((name, i) => ({
              id: name,
              label: name,
              hint: '\u00A0',
              value: <AgSkeleton className={cx('h-4 w-28 rounded-full', i < 2 && 'agb-skel')} />,
            }))}
          />
        )}
      >
        <AgSkeleton className="agb-skel h-4 w-28 rounded-full" />
        <AgSkeleton className="agb-skel mt-4 h-9 w-56 rounded-xl" />
        <AgSkeleton className="agb-skel mt-4 h-12 w-36 rounded-full" />
      </BukitHero>
      <div className="space-y-3 px-4 pt-2">
        <AgSkeleton className="h-[68px] w-full" style={{ borderRadius: 20 }} />
        <AgSkeleton className="h-11 w-full" style={{ borderRadius: 14 }} />
        {Array.from({ length: 3 }, (_, i) => <AgSkeleton key={i} className="h-16 w-full" style={{ borderRadius: 20 }} />)}
      </div>
    </div>
  );
};

/** Kerangka Profil: perisai kosong, baris nama, lalu kartu. */
export const AgProfileSkeleton: React.FC<{ label: string }> = ({ label }) => {
  const part = useDayPart();
  return (
    <div role="status" aria-live="polite" aria-label={label} className="pb-24" data-skeleton="true">
      <BukitHero part={part} edge={2} scene={<AgHeroRidge />} className="agb-hero--profile">
        <AgTierBadge layers={1}><span /></AgTierBadge>
        <AgSkeleton className="agb-skel mt-3 h-7 w-52 rounded-xl" />
        <AgSkeleton className="agb-skel mt-3 h-6 w-32 rounded-full" />
        <AgSkeleton className="agb-skel mt-3 h-4 w-44 rounded-full" />
      </BukitHero>
      <div className="space-y-4 px-4 pt-3">
        <AgSkeleton className="h-6 w-28 rounded-lg" />
        <AgSkeleton className="h-[250px] w-full" style={{ borderRadius: 24 }} />
        <AgSkeleton className="h-6 w-40 rounded-lg" />
        <AgSkeleton className="h-[220px] w-full" style={{ borderRadius: 24 }} />
      </div>
    </div>
  );
};

/* ── Angka yang menghitung naik (§16.2 #4: singkat 200-300ms) ───────────── */
/** Menghitung dari 0 ke `value` sekali saat muncul; langsung ke nilai akhir
 *  bila pengguna meminta gerak dikurangi. `format` menerima angka antara. */
export const AgCountUp: React.FC<{ value: number; format: (n: number) => string; durationMs?: number }> = ({
  value, format, durationMs = 280,
}) => {
  const [shown, setShown] = useState(value);
  const fromRef = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !Number.isFinite(value)) { setShown(value); return undefined; }
    const from = fromRef.current;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, durationMs]);
  return <>{format(shown)}</>;
};

export { AgIcon };
export type { AgIconName };
