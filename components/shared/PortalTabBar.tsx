import React, { useId } from 'react';
import { Lock } from 'lucide-react';
import { LayoutGroup, MotionConfig, motion } from 'motion/react';
import { AnimatedNavIcon, useAutoHideNav, useStepFooterVisible } from './nav';
import { PathyNavIcon } from './PathyNavIcon';
import ManagedPortalIcon, { type SurePathGlyph } from './ManagedPortalIcon';
import { KristalIcon, kristalNameFor } from './glass/KristalIcon';

/* Shared bottom navigation for the Customer, Operator, Insurer and Marketing
 * portals (the Agent and B2B apps have their own docks in components/agent/ui
 * and components/b2b/dashboard, built on the same components/shared/nav).
 *
 * v2.30.0 — kaca beku + indikator meluncur:
 *   - Bar kaca beku (`sp-glass-strong`) menyingkir ke bawah saat layar
 *     digulir turun dan kembali saat digulir naik, di puncak atau di dasar
 *     halaman (`useAutoHideNav`). Fokus keyboard yang masuk ke bar langsung
 *     memunculkannya.
 *   - Penanda tab aktif (kapsul tint + garis hijau) meluncur dari tab lama ke
 *     tab baru (`layoutId`), ikon memantul sekali (`AnimatedNavIcon`).
 *   - Gerak dikurangi: indikator pindah tanpa luncuran, bar hanya memudar. */
export interface PortalTab {
  id: string;
  label: string;
  /** Overrides the glyph when no admin icon is uploaded; see ManagedPortalIcon. */
  glyph?: SurePathGlyph;
  Icon: React.ElementType<{ size?: number; strokeWidth?: number; className?: string }>;
  center?: boolean;
  overlay?: boolean;
}

export interface PortalTabBarProps {
  tabs: PortalTab[];
  activeId: string;
  onSelect: (id: string) => void;
  /** Use crisp Lucide line icons in the customer portal; keep the branded mascot in the agent portal. */
  modernIcons?: boolean;
  /**
   * Tab yang fiturnya sedang terkunci — mis. mitra yang belum diverifikasi
   * operator. Tab tetap bisa ditekan (layarnya menjelaskan sebabnya, yang jauh
   * lebih berguna daripada tombol mati), tapi diberi satu penanda bentuk, bukan
   * hanya warna, dan sebabnya ikut ke nama aksesibilitasnya.
   */
  lockedIds?: string[];
  /** Keterangan singkat untuk tab terkunci, mis. "menunggu verifikasi". */
  lockedHint?: string;
  /**
   * Bentuk bar. `raised` (bawaan) = empat tab dengan satu tombol tengah yang
   * menonjol, bentuk yang dipakai lima portal sejak v2.3.0. `flat` = lima tab
   * sederajat dengan tab aktif berupa lingkaran hijau pekat — bahasa navigasi
   * super app yang dipakai portal Nasabah sejak v2.7.35. Tab bertanda `center`
   * kehilangan tonjolannya di mode `flat`; letakkan aksinya di tombol
   * mengambang (FAB) bila ia memang sebuah aksi, bukan halaman.
   */
  variant?: 'raised' | 'flat';
}

const GREEN_GRADIENT = 'linear-gradient(135deg, #00C16A, #187038)';
const FOCUS_RING = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2 focus-visible:ring-offset-ds-card';

const SLIDE = { type: 'spring' as const, stiffness: 460, damping: 36, mass: 0.75 };

const PortalTabBar: React.FC<PortalTabBarProps> = ({ tabs, activeId, onSelect, modernIcons = false, lockedIds, lockedHint, variant = 'raised' }) => {
  const groupId = useId();
  const { hidden, reveal } = useAutoHideNav({ resetKey: activeId });
  if (useStepFooterVisible()) return null;
  return (
  <MotionConfig reducedMotion="user">
  <LayoutGroup id={groupId}>
  <nav
    aria-label="Navigasi utama"
    className="fixed inset-x-3 sm:inset-x-4 max-w-xl mx-auto z-50 sp-glass-strong sp-bottom-nav nav-autohide rounded-[2rem]"
    data-nav-variant={variant}
    data-nav-hidden={hidden}
    onFocus={reveal}
    style={{
      bottom: 'calc(env(safe-area-inset-bottom, 0px) + 1.25rem)',
      boxShadow: '0 18px 40px -16px rgba(11,17,32,0.4)',
    }}
  >
    <div className="flex items-end justify-around gap-0.5 px-1.5 sm:px-2 pt-2 pb-2">
      {tabs.map(({ id, label, Icon, center, overlay, glyph }) => {
        const active = !overlay && activeId === id;
        const raisedCentre = center && variant === 'raised';
        const locked = !!lockedIds?.includes(id);
        const ariaLabel = locked && lockedHint ? `${label} — ${lockedHint}` : label;
        const LockBadge = locked ? (
          <span aria-hidden="true"
            className="absolute right-0 top-0 flex h-4 w-4 items-center justify-center rounded-full bg-ds-amber text-ds-card">
            <Lock size={9} strokeWidth={3} />
          </span>
        ) : null;

        if (raisedCentre) {
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-label={ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={`relative -mt-8 flex flex-col items-center gap-1 active:scale-95 transition-transform motion-reduce:transition-none motion-reduce:active:scale-100 ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className={`w-14 h-14 rounded-2xl flex items-center justify-center text-white transition-all ${active ? 'scale-105 ring-4 ring-ds-green/35' : ''}`}
                style={{
                  background: GREEN_GRADIENT,
                  boxShadow: '0 12px 26px -8px rgba(0,193,106,0.65), inset 0 1px 0 rgba(255,255,255,0.25)',
                  ['--ic-tint' as string]: 'rgba(255,255,255,0.18)',
                }}
              >
                <ManagedPortalIcon id={id} glyph={glyph} size={34} imageClassName="w-[34px] h-[34px] object-contain" fallback={<KristalIcon id={id} glyph={glyph} size={30} strokeWidth={1.9} />} />
              </span>
              <span className={`text-2xs font-black uppercase tracking-wide leading-none ${active ? 'text-ds-green' : 'text-ds-ink3'}`}>
                {label}
              </span>
              {LockBadge}
            </button>
          );
        }

        if (variant === 'flat') {
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelect(id)}
              aria-label={ariaLabel}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-1 min-w-0 max-w-[88px] flex-col items-center gap-1 px-0.5 py-1 rounded-2xl transition-all duration-300 ease-out active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 min-h-[52px] justify-center ${FOCUS_RING}`}
            >
              <span
                aria-hidden="true"
                className={`relative isolate flex h-10 w-10 items-center justify-center rounded-full transition-colors duration-300 ease-out motion-reduce:transition-none ${active ? 'text-ds-green' : 'text-ds-ink3'}`}
                style={active ? undefined : { ['--ic-tint' as string]: 'rgba(120,130,125,0.12)' }}
              >
                {active && (
                  <motion.span
                    layoutId="portal-tab-indicator"
                    transition={SLIDE}
                    className="sp-nav-indicator absolute inset-0 -z-10 rounded-full bg-ds-green-tint ring-2 ring-ds-green-text"
                  />
                )}
                <AnimatedNavIcon active={active}>
                  <ManagedPortalIcon
                    id={id}
                    glyph={glyph}
                    size={22}
                    imageClassName="w-[22px] h-[22px] object-contain"
                    fallback={modernIcons ? (kristalNameFor(id) ? <KristalIcon id={id} size={22} strokeWidth={active ? 2.1 : 1.75} /> : <Icon size={22} strokeWidth={active ? 2.6 : 1.9} />) : <PathyNavIcon id={id} size={26} active={active} />}
                  />
                </AnimatedNavIcon>
              </span>
              <span className={`text-2xs font-black tracking-tight leading-none truncate max-w-full transition-colors ${active ? 'text-ds-green' : 'text-ds-ink3'}`}>
                {label}
              </span>
              {LockBadge}
            </button>
          );
        }

        return (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-label={ariaLabel}
            aria-current={active ? 'page' : undefined}
            className={`relative isolate flex-1 min-w-0 max-w-[84px] flex flex-col items-center gap-1 px-1 py-1.5 rounded-2xl transition-transform duration-300 ease-out active:scale-95 motion-reduce:transition-none motion-reduce:active:scale-100 min-h-[48px] justify-center sp-interactive-surface ${FOCUS_RING}`}
          >
            {active && (
              <motion.span
                aria-hidden="true"
                layoutId="portal-tab-indicator"
                transition={SLIDE}
                className="sp-nav-indicator absolute inset-0 -z-10 rounded-2xl bg-ds-green-tint"
              >
                <span className="absolute -top-0.5 left-1/2 -translate-x-1/2 h-1 w-6 rounded-full bg-ds-green" />
              </motion.span>
            )}
            <span
              aria-hidden="true"
              className={`w-9 h-8 rounded-xl flex items-center justify-center transition-colors ${active ? 'text-ds-green' : 'text-ds-ink3'}`}
              style={active ? undefined : { ['--ic-tint' as string]: 'rgba(120,130,125,0.12)' }}
            >
              <AnimatedNavIcon active={active}>
                <ManagedPortalIcon id={id} glyph={glyph} size={22} imageClassName="w-[22px] h-[22px] object-contain" fallback={modernIcons ? (kristalNameFor(id) ? <KristalIcon id={id} size={22} strokeWidth={active ? 2.1 : 1.75} /> : <Icon size={22} strokeWidth={active ? 2.6 : 1.8} />) : <PathyNavIcon id={id} size={28} active={active} />} />
              </AnimatedNavIcon>
            </span>
            <span className={`text-2xs font-bold tracking-tight leading-none truncate max-w-full transition-colors ${active ? 'text-ds-green' : 'text-ds-ink3 opacity-80'}`}>
              {label}
            </span>
            {LockBadge}
          </button>
        );
      })}
    </div>
  </nav>
  </LayoutGroup>
  </MotionConfig>
  );
};

export default PortalTabBar;
