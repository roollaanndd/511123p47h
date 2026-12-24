// Kerangka apps mitra "Kaca Pagi" (v2.9.0): header kaca + dock.
//
// Tiga-tiganya khusus apps mitra. PortalHeader / PortalTabBar / SuperAppHeader
// di components/shared tetap dipakai portal lain dan tidak disentuh.
//
//   AgTopBar  — bar kaca yang menempel di atas SEMUA layar (Beranda juga):
//               avatar (atau tombol kembali/tutup di layar dalam), sapaan atau
//               judul layar, Pathy (v2.76.0), bel. v2.47.0 "Rapi penuh": rel pil sepuluh tujuan
//               di bawahnya dihapus. Gantinya, layar yang satu kelompok dengan
//               tab dock memakai AgSegments: pilihan kecil di bawah judul
//               (Polis | Klaim | Perpanjangan | Endorsemen, dan
//               Komisi | Tarik dana | Peringkat).
//   AgDock    — navigasi utama lima tujuan. Empat tab sederajat dengan pil
//               hijau yang meluncur ke tab aktif, dan satu tombol oranye
//               "Buat" di tengah — satu-satunya oranye di navigasi.
//
// v2.9.32 — pola navigasi seluler (components/shared/nav):
//   #1 Saat scroll: v2.44.0: dock tidak lagi menyingkir
//      atau mengecil; ia melebar jadi bar kaca beku selebar layar.
//   #2 Pil mengambang: dock berdiri lepas dari tepi layar.
//   #3 Tumbuh jadi menu: geser dock ke atas, atau ketuk tombol "Semua fitur"
//      saat dock melebar — dock memanjang jadi lembar menu.
//   #5 Ikon beranimasi: ikon tab memantul saat menjadi aktif.
//   #6 Cari di bawah: kolom cari ada di dasar lembar menu, dekat ibu jari.
//   #8 Tahan untuk pintasan: tahan (atau klik kanan) ikon dock.
//   #9 Judul melipat: judul besar mengecil ke ukuran bar saat scroll.
//
// Kontrak yang dijaga tests/agentApp.spec.ts: <nav aria-label="Navigasi
// utama"> memuat teks Beranda/Polis/Buat/Dompet/Profil, teks "Beranda" hanya
// muncul sekali di layar, dan tombol bernama "Pathy" pertama membuka asisten.
// Karena itu lembar menu dan menu pintasan hanya dirender saat terbuka, dan
// tidak pernah memuat teks "Beranda".

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import AgIcon, { type AgIconName } from './AgIcon';
import { hasPaperIcon } from './PaperIcon';
import { SpJualMark } from './SpGlyph';
import { AgBottomSheet, triggerAgRipple } from './kit';
import type { AgFlowSteps } from './focusBar';
import PathyOrb from '../../shared/PathyOrb';
import {
  AnimatedNavIcon,
  ShortcutMenu,
  matchesQuery,
  useAutoHideNav,
  useLongPress,
  useScrollChrome,
  useSheetFocus,
  type ShortcutItem,
} from '../../shared/nav';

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
export interface AgTopBarLeading {
  /** 'back' untuk layar turunan, 'close' untuk alur fokus (buat penawaran). */
  kind: 'back' | 'close';
  label: string;
  onPress: () => void;
}

export interface AgSegmentItem { id: string; label: string }

export interface AgSegmentsProps {
  /** Nama kelompok untuk pembaca layar, mis. "Bagian Polis". */
  label: string;
  items: AgSegmentItem[];
  activeId: string;
  onSelect: (id: string) => void;
}

/**
 * Pilihan bagian di bawah judul (v2.47.0). Satu baris tetap, tidak menggeser
 * dan tidak melipat saat scroll: isinya paling banyak empat layar yang satu
 * kelompok dengan tab dock, jadi semuanya selalu terlihat.
 */
export const AgSegments: React.FC<AgSegmentsProps> = ({ label, items, activeId, onSelect }) => {
  const reduce = useReducedMotion();
  return (
    <nav aria-label={label} className="ag-seg">
      <div className="ag-seg__track">
        {items.map(item => {
          const active = item.id === activeId;
          return (
            <button
              key={item.id}
              type="button"
              onClick={(e) => { triggerAgRipple(e); if (!active) onSelect(item.id); }}
              aria-current={active ? 'page' : undefined}
              className="ag-seg__item ag-press ag-ripple"
            >
              {active && (
                <motion.span layoutId="ag-seg-pill" className="ag-seg__pill" transition={reduce ? { duration: 0 } : SPRING} aria-hidden="true" />
              )}
              {item.label}
            </button>
          );
        })}
      </div>
    </nav>
  );
};

/** Judul bar atas. Di alur bertahap seluruh judulnya satu tombol: membuka daftar langkah. */
const AgTopBarHeading: React.FC<{ onPress?: () => void; label: string; children: React.ReactNode }> = ({ onPress, label, children }) => (
  onPress
    ? <button type="button" onClick={onPress} aria-label={label} aria-haspopup="dialog" className="ag-topbar__heading ag-press">{children}</button>
    : <div className="min-w-0 flex-1">{children}</div>
);

export const AgTopBar: React.FC<{
  /** Baris kecil di atas (sapaan, atau nama app di layar selain Beranda). */
  eyebrow: string;
  /** Baris besar (nama mitra di Beranda, judul layar di tempat lain). */
  title: string;
  initial: string;
  badge?: React.ReactNode;
  unreadCount: number;
  /** True saat berada di atas kanopi lengkung OVO sehingga header menyatu bening sebelum scroll. */
  heroStage?: boolean;
  /** Kosong di alur fokus: di sana hanya bantuan Pathy yang tampil. */
  onBellClick?: () => void;
  /** v2.76.0: Pathy tinggal di bar atas, bukan melayang di atas isi layar. */
  onPathy?: () => void;
  onAvatarClick: () => void;
  /** Avatar membuka laci akun (dialog) — diumumkan ke pembaca layar. */
  avatarExpanded?: boolean;
  labels: { notifications: string; pathy?: string; profile: string };
  /** Bila diisi, tombol kembali/tutup menggantikan avatar (layar dalam dan alur fokus). */
  leading?: AgTopBarLeading;
  /** Pilihan bagian di bawah judul, untuk layar yang satu kelompok dengan tab dock. */
  segments?: AgSegmentsProps;
  /** v2.80.0: langkah alur fokus: garis tipis di tepi bawah bar, namanya di lembar. */
  steps?: AgFlowSteps;
  en?: boolean;
}> = ({
  eyebrow, title, initial, badge, unreadCount, heroStage = false, onBellClick, onPathy, onAvatarClick,
  avatarExpanded, labels, leading, segments, steps, en = false,
}) => {
  const reduce = useReducedMotion();
  const [stepsOpen, setStepsOpen] = useState(false);
  const stepWord = steps ? (en ? `Step ${steps.current + 1} of ${steps.labels.length}` : `Langkah ${steps.current + 1} dari ${steps.labels.length}`) : '';
  // #1 + #9: satu sumber kebenaran untuk keadaan scroll.
  const { atTop, compact, progress } = useScrollChrome({ topThreshold: 10, collapseDistance: 72, trackProgress: true });
  const scrolled = !atTop;

  const overHero = heroStage && !scrolled;
  // #9 Judul melipat: 1.22× di puncak, ukuran bar setelah ±72px. Hanya
  // transform — tinggi bar tidak berubah, jadi konten tidak meloncat. Lebarnya
  // dibagi skala supaya judul yang membesar tidak menabrak tombol di kanan.
  const titleScale = reduce ? 1 : 1.22 - 0.22 * progress;

  return (
    <div className="ag-topbar nav-push-layer" data-scrolled={scrolled} data-hero-stage={overHero} data-condensed={compact}>
      <div className="ag-topbar__inner">
        <div className="flex items-center gap-3 px-4 pb-2 pt-2.5">
          {leading ? (
            <button
              type="button"
              onClick={(e) => { triggerAgRipple(e); leading.onPress(); }}
              aria-label={leading.label}
              data-leading={leading.kind}
              className="ag-iconbtn ag-iconbtn--lead ag-press ag-ripple shrink-0"
            >
              <AgIcon name={leading.kind} size={20} strokeWidth={2.1} />
            </button>
          ) : (
            <button
              type="button"
              onClick={(e) => { triggerAgRipple(e); onAvatarClick(); }}
              aria-label={labels.profile}
              aria-haspopup={avatarExpanded !== undefined ? 'dialog' : undefined}
              aria-expanded={avatarExpanded}
              className="ag-avatar ag-press ag-ripple shrink-0"
            >
              {initial}
            </button>
          )}
          <AgTopBarHeading
            onPress={steps ? () => setStepsOpen(true) : undefined}
            label={en ? `${stepWord}, see all steps` : `${stepWord}, lihat semua langkah`}
          >
            <p
              className="ag-topbar__eyebrow ag-caption truncate leading-tight transition-colors"
              style={reduce ? undefined : { opacity: 1 - progress * 0.35 }}
            >
              {steps && <span className="ag-topbar__step">{stepWord}</span>}
              {steps && eyebrow ? ' · ' : ''}
              {eyebrow}
            </p>
            <div className="flex items-center gap-2">
              <p
                className="ag-topbar__title truncate text-[1.0625rem] font-bold leading-tight tracking-[-0.025em] transition-colors"
                style={{
                  color: 'var(--ag-ink)',
                  transform: titleScale === 1 ? undefined : `scale(${titleScale.toFixed(3)})`,
                  transformOrigin: 'left center',
                  maxWidth: titleScale === 1 ? undefined : `${(100 / titleScale).toFixed(2)}%`,
                }}
              >
                {title}
              </p>
              {/* Judul membesar lewat transform, jadi lencana digeser sejauh pertumbuhannya. */}
              {(badge || steps) && (
                <span className="flex shrink-0" style={{ marginLeft: `${((titleScale - 1) * title.length * 0.6).toFixed(2)}em` }}>
                  {badge ?? <AgIcon name="chevron" size={15} strokeWidth={2.4} className="rotate-90 opacity-50" />}
                </span>
              )}
            </div>
          </AgTopBarHeading>
          {onPathy && (
            <button
              type="button"
              onClick={(e) => { triggerAgRipple(e); onPathy(); }}
              aria-label={labels.pathy ?? 'Pathy'}
              aria-haspopup="dialog"
              className="ag-iconbtn ag-iconbtn--pathy ag-press ag-ripple shrink-0"
            >
              <PathyOrb size={22} />
            </button>
          )}
          {/* Angka di luar tombol: tombolnya memotong isi untuk efek riak. */}
          {onBellClick && (
          <span className="relative inline-flex shrink-0">
          <button
            type="button"
            onClick={(e) => { triggerAgRipple(e); onBellClick(); }}
            aria-label={unreadCount > 0 ? `${labels.notifications} (${unreadCount})` : labels.notifications}
            className="ag-iconbtn ag-press ag-ripple shrink-0"
          >
            <AgIcon name="bell" size={19} managedId="notifications" />
          </button>
          {unreadCount > 0 && <span className="ag-badge pointer-events-none" aria-hidden="true">{unreadCount > 99 ? '99+' : unreadCount}</span>}
          </span>
          )}
        </div>

        {segments && segments.items.length > 1 && <AgSegments {...segments} />}
      </div>
      {steps && (
        <>
          <div className="ag-flowline" aria-hidden="true">
            {steps.labels.map((label, i) => (
              <i key={label} data-state={i < steps.current ? 'done' : i === steps.current ? 'active' : 'todo'} />
            ))}
          </div>
          <AgBottomSheet open={stepsOpen} onClose={() => setStepsOpen(false)} title={en ? 'Steps' : 'Langkah'} subtitle={title}>
            <ol className="ag-flowsteps">
              {steps.labels.map((label, i) => {
                const state = i < steps.current ? 'done' : i === steps.current ? 'active' : 'todo';
                const body = (
                  <>
                    <span className="ag-flowsteps__dot" aria-hidden="true">{state === 'done' ? <AgIcon name="check" size={15} strokeWidth={3} /> : i + 1}</span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {state === 'done' && steps.onSelect && <span className="ag-flowsteps__go">{en ? 'Edit' : 'Ubah'}</span>}
                    {state === 'active' && <span className="ag-flowsteps__now">{en ? 'Now' : 'Sekarang'}</span>}
                  </>
                );
                return (
                  <li key={label} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
                    {state === 'done' && steps.onSelect
                      ? <button type="button" className="ag-press" onClick={() => { setStepsOpen(false); steps.onSelect?.(i); }}>{body}</button>
                      : <div>{body}</div>}
                  </li>
                );
              })}
            </ol>
          </AgBottomSheet>
        </>
      )}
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

export interface AgDockLabels {
  /** Judul menu pintasan, mis. "Pintasan Polis". */
  shortcutsTitle: (tabLabel: string) => string;
  allFeatures: string;
  close: string;
  search: string;
  searchPlaceholder: string;
  empty: string;
  /** Petunjuk singkat di dasar lembar menu tentang tahan-untuk-pintasan. */
  hint: string;
}

const DockButton: React.FC<{
  tab: AgDockTab;
  active: boolean;
  /** Tab induk dari layar dalam (Klaim, Tarik dana, Klien, …): indikator menyala, tapi bukan "halaman ini". */
  parentActive?: boolean;
  locked: boolean;
  lockedHint?: string;
  shortcuts?: ShortcutItem[];
  onSelect: (id: string) => void;
  onOpenShortcuts: (tab: AgDockTab, el: HTMLElement) => void;
}> = ({ tab, active: isPage, parentActive = false, locked, lockedHint, shortcuts, onSelect, onOpenShortcuts }) => {
  const active = isPage || parentActive;
  const reduce = useReducedMotion();
  const [pressBurst, setPressBurst] = useState(false);
  const burstTimerRef = useRef<number | null>(null);
  useEffect(() => () => { if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current); }, []);
  const hasShortcuts = !!shortcuts?.length;
  const hold = useLongPress(hasShortcuts ? (el) => onOpenShortcuts(tab, el) : undefined);
  const ariaLabel = locked && lockedHint ? `${tab.label} — ${lockedHint}` : tab.label;
  const lock = locked && (
    <span className="ag-dock__lock" aria-hidden="true"><AgIcon name="lock" size={9} strokeWidth={2.6} style={{ ['--ag-icon-accent' as string]: '#fff' }} /></span>
  );
  const onKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (!hasShortcuts) return;
    if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10') || e.key === 'ArrowUp') {
      e.preventDefault();
      onOpenShortcuts(tab, e.currentTarget);
    }
  };
  const common = {
    type: 'button' as const,
    onClick: (e: React.MouseEvent<HTMLButtonElement>) => {
      triggerAgRipple(e);
      if (tab.create && !reduce) {
        setPressBurst(true);
        if (burstTimerRef.current) window.clearTimeout(burstTimerRef.current);
        burstTimerRef.current = window.setTimeout(() => setPressBurst(false), 750);
      }
      onSelect(tab.id);
    },
    onKeyDown,
    'aria-label': ariaLabel,
    'aria-current': isPage ? ('page' as const) : parentActive ? ('true' as const) : undefined,
    'aria-haspopup': hasShortcuts ? ('menu' as const) : undefined,
    ...hold,
  };

  if (tab.create) {
    return (
      <button {...common} className="ag-dock__item ag-dock__item--create ag-press nav-holdable">
        <motion.span
          className="ag-dock__create ag-dock__create--shield ag-ripple"
          aria-hidden="true"
          style={{ ['--ag-ripple-color' as string]: 'rgba(255, 255, 255, 0.5)' }}
          animate={reduce ? undefined : pressBurst ? { scale: [1, 1.15, 0.96, 1.04, 1], y: [0, -5, 0, -2, 0] } : { scale: active ? 1.05 : 1, y: active ? -2 : 0 }}
          transition={reduce ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <SpJualMark size={44} />
        </motion.span>
        <span className="ag-dock__label">{tab.label}</span>
        {lock}
      </button>
    );
  }
  return (
    <button
      {...common}
      className="ag-dock__item ag-press ag-ripple nav-holdable"
    >
      {active && (
        <motion.span layoutId="ag-dock-pill" className="ag-dock__pill" transition={reduce ? { duration: 0 } : SPRING} aria-hidden="true" />
      )}
      <motion.span
        aria-hidden="true"
        animate={reduce ? undefined : { scale: active ? 1.12 : 1, y: active ? -1 : 0 }}
        transition={ICON_HOP}
        className="inline-flex items-center justify-center"
      >
        <AnimatedNavIcon active={active}>
          <AgIcon name={tab.icon} size={21} strokeWidth={active ? 2 : 1.75} managedId={tab.id} />
        </AnimatedNavIcon>
      </motion.span>
      <span className="ag-dock__label">{tab.label}</span>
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
};

export const AgDock: React.FC<{
  tabs: AgDockTab[];
  activeId: string;
  onSelect: (id: string) => void;
  lockedIds?: string[];
  lockedHint?: string;
  /** #8 Pintasan per tab (id tab → aksi). */
  shortcuts?: Partial<Record<string, ShortcutItem[]>>;
  /** #3 + #6 Isi lembar menu yang tumbuh dari dock. Tanpa ini, dock tidak bisa memanjang. */
  menu?: AgMenuItem[];
  labels?: AgDockLabels;
  /**
   * Tab dock yang menyala saat `activeId` adalah layar tanpa tab sendiri
   * (mis. Klien → Beranda). Hanya indikator; menu dan auto-tutup tetap
   * mengikuti `activeId`.
   */
  indicatorId?: string;
}> = ({ tabs, activeId, onSelect, lockedIds, lockedHint, shortcuts, menu, labels, indicatorId }) => {
  const reduce = useReducedMotion();
  const { atTop } = useScrollChrome({ topThreshold: 10 });
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [shortcutFor, setShortcutFor] = useState<{ tab: AgDockTab; el: HTMLElement } | null>(null);
  // v2.46.0 gaya iPhone: pil kaca beku mengambang. Gulir turun → dock turun
  // menghilang dengan halus; gulir naik (atau tiba di dasar) → muncul lagi,
  // dan saat layar sudah digulir, konten di belakangnya tampak sedikit kabur.
  // Gaya: src/styles/agent-light.css (bagian 4).
  const sheetId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ y: number; x: number; id: number } | null>(null);
  const canExpand = !!menu?.length && !!labels;
  useSheetFocus(expanded && canExpand, sheetRef);
  const scrolled = !atTop && !expanded;
  const { hidden, reveal } = useAutoHideNav({ resetKey: activeId, enabled: !expanded });

  // Tutup lembar saat layar berganti dari luar (mis. notifikasi).
  useEffect(() => { setExpanded(false); }, [activeId]);
  useEffect(() => { if (!expanded) setQuery(''); }, [expanded]);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const results = useMemo(() => {
    const items = menu ?? [];
    const q = query.trim();
    return q ? items.filter(i => matchesQuery(i.label, q)) : items;
  }, [menu, query]);

  const choose = (item: AgMenuItem) => {
    setExpanded(false);
    if (item.onPress) item.onPress();
    else onSelect(item.id);
  };

  // #3 Geser ke atas pada dock untuk menumbuhkan menu; geser ke bawah pada lembar untuk menutupnya.
  const onSwipeStart = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' || !canExpand) return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onSwipeEnd = (dir: 'up' | 'down') => (e: React.PointerEvent) => {
    const s = swipe.current;
    swipe.current = null;
    if (!s || s.id !== e.pointerId) return;
    const dy = e.clientY - s.y;
    const dx = e.clientX - s.x;
    if (Math.abs(dx) > Math.abs(dy) * 0.7) return;
    if (dir === 'up' && dy < -36) setExpanded(true);
    if (dir === 'down' && dy > 48) setExpanded(false);
  };

  return (
    <div
      className="ag-dock-wrap nav-push-layer nav-autohide"
      data-scrolled={scrolled}
      data-nav-hidden={hidden && !expanded}
      data-expanded={expanded}
      onFocusCapture={reveal}
    >
      <AnimatePresence initial={false}>
        {expanded && canExpand && labels && (
          <>
            <motion.div
              key="ag-dock-scrim"
              className="ag-dock-scrim"
              aria-hidden="true"
              onClick={() => setExpanded(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reduce ? { duration: 0.01 } : { duration: 0.25 }}
            />
            <motion.div
              key="ag-dock-sheet"
              ref={sheetRef}
              id={sheetId}
              role="dialog"
              aria-modal="true"
              aria-label={labels.allFeatures}
              className="ag-dock-sheet"
              style={{ transformOrigin: 'bottom center' }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 18 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
              transition={reduce ? { duration: 0.01 } : { duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              onPointerDown={onSwipeStart}
              onPointerUp={onSwipeEnd('down')}
            >
              <div className="ag-dock-sheet__head">
                <span className="ag-dock-sheet__grabber" aria-hidden="true" />
                <p className="ag-dock-sheet__title">{labels.allFeatures}</p>
                <button type="button" className="ag-iconbtn ag-press" aria-label={labels.close} onClick={() => setExpanded(false)}>
                  <AgIcon name="close" size={17} />
                </button>
              </div>
              {results.length > 0 ? (
                <ul className="ag-dock-sheet__grid">
                  {results.map((item, idx) => {
                    const active = !item.onPress && item.id === activeId;
                    return (
                      <motion.li
                        key={item.id}
                        initial={reduce ? false : { opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={reduce ? { duration: 0 } : { duration: 0.22, delay: Math.min(idx * 0.025, 0.2), ease: [0.22, 1, 0.36, 1] }}
                      >
                        <button
                          type="button"
                          onClick={() => choose(item)}
                          aria-current={active ? 'page' : undefined}
                          className="ag-dock-sheet__item ag-press"
                        >
                          <span className="ag-dock-sheet__tile" data-paper={hasPaperIcon(item.icon) || undefined} aria-hidden="true">
                            <AgIcon name={item.icon} paper size={hasPaperIcon(item.icon) ? 40 : 30} strokeWidth={1.7} managedId={item.managedId} />
                          </span>
                          <span className="ag-dock-sheet__label">{item.label}</span>
                        </button>
                      </motion.li>
                    );
                  })}
                </ul>
              ) : (
                <p className="ag-dock-sheet__empty" role="status">{labels.empty}</p>
              )}
              <p className="ag-dock-sheet__hint">{labels.hint}</p>
              {/* #6 Cari di bawah — tepat di atas dock, dalam jangkauan ibu jari. */}
              <label className="ag-dock-search">
                <span className="sr-only">{labels.search}</span>
                <AgIcon name="search" size={18} />
                <input
                  ref={searchRef}
                  type="search"
                  inputMode="search"
                  enterKeyHint="go"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && results[0]) { e.preventDefault(); choose(results[0]); }
                  }}
                  placeholder={labels.searchPlaceholder}
                  className="ag-dock-search__input"
                />
                {query && (
                  <button
                    type="button"
                    className="ag-dock-search__clear"
                    aria-label={labels.close}
                    onClick={() => { setQuery(''); searchRef.current?.focus(); }}
                  >
                    <AgIcon name="close" size={14} />
                  </button>
                )}
              </label>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="ag-dock-row">
        <nav
          aria-label="Navigasi utama"
          className="ag-dock"
          onPointerDown={onSwipeStart}
          onPointerUp={onSwipeEnd('up')}
          onPointerCancel={() => { swipe.current = null; }}
        >
          {tabs.map(tab => (
            <DockButton
              key={tab.id}
              tab={tab}
              active={tab.id === activeId}
              parentActive={!!indicatorId && tab.id === indicatorId}
              locked={!!lockedIds?.includes(tab.id)}
              lockedHint={lockedHint}
              shortcuts={shortcuts?.[tab.id]}
              onSelect={onSelect}
              onOpenShortcuts={(t, el) => setShortcutFor({ tab: t, el })}
            />
          ))}
        </nav>
        {/* #2 + #3 Saat dock melebar, gelembung ini menumbuhkan menu lengkap. */}
        <AnimatePresence initial={false}>
          {canExpand && labels && (scrolled || expanded) && (
            <motion.button
              key="ag-dock-more"
              type="button"
              className="ag-dock-more ag-press"
              aria-label={expanded ? labels.close : labels.allFeatures}
              aria-expanded={expanded}
              aria-controls={expanded ? sheetId : undefined}
              onClick={() => setExpanded(v => !v)}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -12 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, x: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6, x: -12 }}
              transition={reduce ? { duration: 0.01 } : SPRING}
            >
              <AnimatedNavIcon active={expanded}>
                <AgIcon name={expanded ? 'close' : 'grid'} size={20} strokeWidth={2} />
              </AnimatedNavIcon>
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {labels && (
        <ShortcutMenu
          open={!!shortcutFor}
          anchor={shortcutFor?.el ?? null}
          title={shortcutFor ? labels.shortcutsTitle(shortcutFor.tab.label) : ''}
          items={shortcutFor ? (shortcuts?.[shortcutFor.tab.id] ?? []) : []}
          onClose={() => setShortcutFor(null)}
        />
      )}
    </div>
  );
};
