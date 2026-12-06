// Kerangka apps mitra "Kaca Pagi" (v2.9.0): header kaca + top menu + dock.
//
// Tiga-tiganya khusus apps mitra. PortalHeader / PortalTabBar / SuperAppHeader
// di components/shared tetap dipakai portal lain dan tidak disentuh.
//
//   AgTopBar  — bar kaca yang menempel di atas SEMUA layar (Beranda juga):
//               avatar, sapaan atau judul layar, bel, tema. Di bawahnya top
//               menu: rel pil yang menggeser, berisi tujuan yang dulu hanya
//               bisa dicapai lewat ubin Beranda (Klien, Klaim, Perpanjangan,
//               Jaringan, Peringkat, Endorsemen, Tarik dana, Pathy).
//   AgDock    — navigasi utama lima tujuan. Empat tab sederajat dengan pil
//               hijau yang meluncur ke tab aktif, dan satu tombol oranye
//               "Buat" di tengah — satu-satunya oranye di navigasi.
//
// Kontrak yang dijaga tests/agentApp.spec.ts: <nav aria-label="Navigasi
// utama"> memuat teks Beranda/Polis/Buat/Dompet/Profil, teks "Beranda" hanya
// muncul sekali di layar, dan tombol bernama "Pathy" pertama membuka asisten.

import React, { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import AgIcon, { type AgIconName } from './AgIcon';
import { triggerAgRipple } from './kit';

export interface AgMenuItem {
  id: string;
  label: string;
  icon: AgIconName;
  /** Canonical PortalIconManager id for live Admin Dashboard icon sync. */
  managedId?: string;
  /** Bila diisi, item ini menjalankan aksi (mis. membuka Pathy) alih-alih pindah layar. */
  onPress?: () => void;
}

const SPRING = { type: 'spring' as const, stiffness: 420, damping: 34, mass: 0.8 };
const ICON_HOP = { type: 'spring' as const, stiffness: 520, damping: 24, mass: 0.7 };

/* ── Bar atas ───────────────────────────────────────────────────────────── */
export const AgTopBar: React.FC<{
  /** Baris kecil di atas (sapaan, atau nama app di layar selain Beranda). */
  eyebrow: string;
  /** Baris besar (nama mitra di Beranda, judul layar di tempat lain). */
  title: string;
  initial: string;
  badge?: React.ReactNode;
  unreadCount: number;
  darkMode: boolean;
  /** True saat berada di atas kanopi lengkung OVO sehingga header menyatu bening sebelum scroll. */
  heroStage?: boolean;
  onBellClick: () => void;
  onToggleDark: () => void;
  onAvatarClick: () => void;
  labels: { notifications: string; theme: string; profile: string; menu: string };
  menu: AgMenuItem[];
  activeId: string;
  onSelect: (id: string) => void;
}> = ({
  eyebrow, title, initial, badge, unreadCount, darkMode, heroStage = false, onBellClick, onToggleDark, onAvatarClick,
  labels, menu, activeId, onSelect,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const railRef = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Item aktif selalu terlihat di rel, tanpa pengguna harus menggesernya sendiri.
  useEffect(() => {
    const rail = railRef.current;
    const el = rail?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!rail || !el) return;
    const target = el.offsetLeft - (rail.clientWidth - el.offsetWidth) / 2;
    rail.scrollTo?.({ left: Math.max(0, target), behavior: reduce ? 'auto' : 'smooth' });
  }, [activeId, reduce]);

  const overHero = heroStage && !scrolled;

  return (
    <div className="ag-topbar" data-scrolled={scrolled} data-hero-stage={overHero}>
      <div className="ag-topbar__inner">
        <div className="flex items-center gap-3 px-4 pb-2 pt-2.5">
          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onAvatarClick(); }}
            aria-label={labels.profile}
            className="ag-avatar ag-press ag-ripple shrink-0"
            style={{ ['--ag-ripple-color' as string]: 'rgba(255, 255, 255, 0.45)' }}
          >
            {initial}
          </button>
          <div className="min-w-0 flex-1">
            <p className="ag-topbar__eyebrow ag-caption truncate leading-tight transition-colors">{eyebrow}</p>
            <div className="flex items-center gap-2">
              <p className="ag-topbar__title truncate text-[1.0625rem] font-bold leading-tight tracking-[-0.025em] transition-colors" style={{ color: 'var(--ag-ink)' }}>{title}</p>
              {badge}
            </div>
          </div>
          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onToggleDark(); }}
            aria-label={labels.theme}
            className="ag-iconbtn ag-press ag-ripple shrink-0"
            style={{ ['--ag-ripple-color' as string]: overHero ? 'rgba(255, 255, 255, 0.38)' : 'rgba(0, 193, 106, 0.22)' }}
          >
            <AgIcon name={darkMode ? 'sun' : 'moon'} size={19} />
          </button>
          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onBellClick(); }}
            aria-label={unreadCount > 0 ? `${labels.notifications} (${unreadCount})` : labels.notifications}
            className="ag-iconbtn ag-press ag-ripple shrink-0"
            style={{ ['--ag-ripple-color' as string]: overHero ? 'rgba(255, 255, 255, 0.38)' : 'rgba(0, 193, 106, 0.22)' }}
          >
            <AgIcon name="bell" size={19} managedId="notifications" />
            {unreadCount > 0 && <span className="ag-badge" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </button>
        </div>

        <nav aria-label={labels.menu} ref={railRef} className="ag-menu">
          {menu.map(item => {
            const active = !item.onPress && item.id === activeId;
            return (
              <button
                key={item.id}
                type="button"
                onClick={(e) => {
                  triggerAgRipple(e);
                  if (item.onPress) item.onPress();
                  else onSelect(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className="ag-menu__item ag-press ag-ripple"
                style={{
                  ...(active && !overHero ? { ['--ag-icon-accent' as string]: '#fff' } : {}),
                  ['--ag-ripple-color' as string]: overHero ? 'rgba(255, 255, 255, 0.35)' : 'rgba(0, 193, 106, 0.22)',
                }}
              >
                {active && (
                  <motion.span layoutId="ag-menu-pill" className="ag-menu__pill" transition={reduce ? { duration: 0 } : SPRING} aria-hidden="true" />
                )}
                <AgIcon name={item.icon} size={16} strokeWidth={1.9} managedId={item.managedId} />
                {item.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
};

/* ── Dock ───────────────────────────────────────────────────────────────── */
export interface AgDockTab {
  id: string;
  label: string;
  icon: AgIconName;
  /** Tombol utama mengambang di tengah. */
  create?: boolean;
}

export const AgDock: React.FC<{
  tabs: AgDockTab[];
  activeId: string;
  onSelect: (id: string) => void;
  lockedIds?: string[];
  lockedHint?: string;
}> = ({ tabs, activeId, onSelect, lockedIds, lockedHint }) => {
  const reduce = useReducedMotion();
  return (
    <nav aria-label="Navigasi utama" className="ag-dock">
      {tabs.map(tab => {
        const active = tab.id === activeId;
        const locked = !!lockedIds?.includes(tab.id);
        const ariaLabel = locked && lockedHint ? `${tab.label} — ${lockedHint}` : tab.label;
        const lock = locked && (
          <span className="ag-dock__lock" aria-hidden="true"><AgIcon name="lock" size={9} strokeWidth={2.6} style={{ ['--ag-icon-accent' as string]: '#fff' }} /></span>
        );
        if (tab.create) {
          return (
            <button
              key={tab.id}
              type="button"
              onClick={(e) => { triggerAgRipple(e); onSelect(tab.id); }}
              aria-label={ariaLabel}
              aria-current={active ? 'page' : undefined}
              className="ag-dock__item ag-dock__item--create ag-press"
            >
              <span className="ag-dock__create ag-ripple" aria-hidden="true" style={{ ['--ag-ripple-color' as string]: 'rgba(255, 255, 255, 0.5)' }}>
                <AgIcon name={tab.icon} size={26} strokeWidth={2.4} managedId={tab.id} />
              </span>
              <span>{tab.label}</span>
              {lock}
            </button>
          );
        }
        return (
          <button
            key={tab.id}
            type="button"
            onClick={(e) => { triggerAgRipple(e); onSelect(tab.id); }}
            aria-label={ariaLabel}
            aria-current={active ? 'page' : undefined}
            className="ag-dock__item ag-press ag-ripple"
            style={{ ['--ag-ripple-color' as string]: 'rgba(0, 193, 106, 0.22)' }}
          >
            {active && (
              <motion.span layoutId="ag-dock-pill" className="ag-dock__pill" transition={reduce ? { duration: 0 } : SPRING} aria-hidden="true" />
            )}
            <motion.span
              aria-hidden="true"
              animate={reduce ? undefined : { y: active ? -2 : 0, scale: active ? 1.08 : 1 }}
              transition={ICON_HOP}
              className="inline-flex items-center justify-center"
            >
              <AgIcon name={tab.icon} size={23} strokeWidth={active ? 2.1 : 1.7} managedId={tab.id} />
            </motion.span>
            <span>{tab.label}</span>
            {active && (
              <motion.span
                layoutId="ag-dock-dot"
                className="ag-dock__dot"
                transition={reduce ? { duration: 0 } : SPRING}
                aria-hidden="true"
              />
            )}
            {lock}
          </button>
        );
      })}
    </nav>
  );
};
