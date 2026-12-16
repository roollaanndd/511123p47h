// mobileNav.tsx — B2B portal bottom navigation for phones and tablets (<lg).
//
// Desktop keeps the sidebar. Below lg the sidebar used to be the only way
// around, behind a hamburger. This adds the mobile patterns shared with the
// Agent app (components/shared/nav):
//   #1 shrinks to an icon-only pill away from the top; since v2.30.0 it
//      slides off-screen while scrolling down and returns on the way up
//   #2 floating pill, free of the screen edges
//   #3 "Lainnya" grows the pill into a full menu sheet
//   #5 icons pop when their tab becomes active
//   #6 the sheet's search field sits at the bottom, under the thumb
//   #8 hold (or right-click) a tab for its shortcuts
// Swipe between tabs (#4), swipe back (#10), push-over drawer (#7) and the
// collapsing title (#9) live in B2BShell, which owns the page surface.

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Search, X, Command, type LucideIcon } from 'lucide-react';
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
import type { B2BNavItem } from './ui';

const ICON_STROKE = 1.75;
const SPRING = { type: 'spring' as const, stiffness: 440, damping: 34, mass: 0.8 };

export interface B2BMobileTab {
  /** Id passed to onSelect when the tab is tapped. */
  id: string;
  label: string;
  icon: LucideIcon;
  /** Section ids that light this tab up. */
  matches: string[];
  /** Raised centre action. */
  featured?: boolean;
  /** Tapping grows the bar into the full menu instead of navigating. Lit when no other tab matches. */
  opensMenu?: boolean;
  badge?: number;
  shortcuts?: { id: string; label: string; icon?: LucideIcon }[];
}

export interface B2BMobileNavLabels {
  nav: string;
  menuTitle: string;
  close: string;
  search: string;
  searchPlaceholder: string;
  empty: string;
  hint: string;
  openPalette: string;
  shortcutsTitle: (label: string) => string;
}

interface MenuEntry { id: string; label: string; group: string; icon: LucideIcon }

/**
 * Flatten the sidebar tree into menu entries; a child without its own icon
 * inherits its parent's. v2.32.0: children are grouped under their parent's
 * name (Beranda, Pesanan, Armada, …) so the sheet mirrors the 7-item sidebar.
 */
function flattenNav(nav: B2BNavItem[]): MenuEntry[] {
  const out: MenuEntry[] = [];
  let group = '';
  for (const item of nav) {
    group = item.groupLabel ?? group;
    if (item.children?.length) {
      for (const c of item.children) out.push({ id: c.id, label: c.label, group: item.label, icon: c.icon ?? item.icon });
    } else {
      out.push({ id: item.id, label: item.label, group, icon: item.icon });
    }
  }
  return out;
}

const TabButton: React.FC<{
  tab: B2BMobileTab;
  active: boolean;
  expanded: boolean;
  menuId: string;
  onPress: (tab: B2BMobileTab) => void;
  onShortcuts: (tab: B2BMobileTab, el: HTMLElement) => void;
}> = ({ tab, active, expanded, menuId, onPress, onShortcuts }) => {
  const reduce = useReducedMotion();
  const Icon = tab.icon;
  const hasShortcuts = !!tab.shortcuts?.length;
  const hold = useLongPress(hasShortcuts ? (el) => onShortcuts(tab, el) : undefined);
  const badge = typeof tab.badge === 'number' && tab.badge > 0 ? tab.badge : 0;
  const label = badge ? `${tab.label} (${badge})` : tab.label;

  return (
    <button
      type="button"
      onClick={() => onPress(tab)}
      onKeyDown={(e) => {
        if (!hasShortcuts) return;
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10') || e.key === 'ArrowUp') {
          e.preventDefault();
          onShortcuts(tab, e.currentTarget);
        }
      }}
      aria-label={label}
      aria-current={active && !tab.opensMenu ? 'page' : undefined}
      aria-haspopup={tab.opensMenu ? 'dialog' : hasShortcuts ? 'menu' : undefined}
      aria-expanded={tab.opensMenu ? expanded : undefined}
      aria-controls={tab.opensMenu && expanded ? menuId : undefined}
      className={`b2b-mtab nav-holdable ${tab.featured ? 'b2b-mtab--featured' : ''}`}
      data-active={active}
      {...hold}
    >
      {active && !tab.featured && (
        <motion.span layoutId="b2b-mtab-pill" className="b2b-mtab__pill" transition={reduce ? { duration: 0 } : SPRING} aria-hidden="true" />
      )}
      <span className={tab.featured ? 'b2b-mtab__fab' : 'b2b-mtab__icon'} aria-hidden="true">
        <AnimatedNavIcon active={active}>
          <Icon size={tab.featured ? 22 : 20} strokeWidth={tab.featured ? 2.2 : active ? 2.1 : ICON_STROKE} />
        </AnimatedNavIcon>
        {badge > 0 && <span className="b2b-mtab__badge">{badge > 9 ? '9+' : badge}</span>}
      </span>
      <span className="b2b-mtab__label">{tab.label}</span>
    </button>
  );
};

export const B2BMobileTabBar: React.FC<{
  tabs: B2BMobileTab[];
  nav: B2BNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  onOpenPalette: () => void;
  labels: B2BMobileNavLabels;
}> = ({ tabs, nav, activeId, onSelect, onOpenPalette, labels }) => {
  const reduce = useReducedMotion();
  const { atTop } = useScrollChrome({ topThreshold: 16 });
  const [expanded, setExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [shortcutFor, setShortcutFor] = useState<{ tab: B2BMobileTab; el: HTMLElement } | null>(null);
  // v2.30.0: hides while scrolling down, returns (as the icon pill) on the way up.
  const { hidden: autoHidden, reveal } = useAutoHideNav({ enabled: !expanded && !shortcutFor, resetKey: activeId });
  const menuId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const swipe = useRef<{ x: number; y: number; id: number } | null>(null);
  useSheetFocus(expanded, sheetRef);
  const compact = !atTop && !expanded;
  const hidden = autoHidden && !expanded;

  useEffect(() => { setExpanded(false); }, [activeId]);
  useEffect(() => { if (!expanded) setQuery(''); }, [expanded]);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setExpanded(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  const matchedTab = tabs.find(t => !t.opensMenu && t.matches.includes(activeId));
  const isActive = (tab: B2BMobileTab) => (tab.opensMenu ? !matchedTab || expanded : tab === matchedTab && !expanded);

  const entries = useMemo(() => flattenNav(nav), [nav]);
  const results = useMemo(() => {
    const q = query.trim();
    return q ? entries.filter(e => matchesQuery(`${e.label} ${e.group}`, q)) : entries;
  }, [entries, query]);
  const groups = useMemo(() => {
    const map = new Map<string, MenuEntry[]>();
    for (const e of results) map.set(e.group, [...(map.get(e.group) ?? []), e]);
    return Array.from(map.entries());
  }, [results]);

  const go = (id: string) => { setExpanded(false); onSelect(id); };
  const onPress = (tab: B2BMobileTab) => {
    if (tab.opensMenu) { setExpanded(v => !v); return; }
    go(tab.id);
  };

  const shortcutItems: ShortcutItem[] = shortcutFor?.tab.shortcuts?.map(s => {
    const Icon = s.icon ?? shortcutFor.tab.icon;
    return { id: s.id, label: s.label, icon: <Icon size={16} strokeWidth={ICON_STROKE} />, onSelect: () => onSelect(s.id) };
  }) ?? [];

  // #3 Swipe up on the bar grows the menu; swipe down on the sheet header closes it.
  const startSwipe = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    swipe.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const endSwipe = (dir: 'up' | 'down') => (e: React.PointerEvent) => {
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
    <div className="b2b-mnav lg:hidden nav-push-layer nav-autohide" data-compact={compact} data-expanded={expanded} data-nav-hidden={hidden} onFocus={reveal}>
      <AnimatePresence initial={false}>
        {expanded && (
          <>
            <motion.div
              key="b2b-mnav-scrim"
              className="b2b-mnav__scrim"
              aria-hidden="true"
              onClick={() => setExpanded(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={reduce ? { duration: 0.01 } : { duration: 0.25 }}
            />
            <motion.div
              key="b2b-mnav-sheet"
              ref={sheetRef}
              id={menuId}
              role="dialog"
              aria-modal="true"
              aria-label={labels.menuTitle}
              className="b2b-mnav__sheet"
              initial={reduce ? { opacity: 0 } : { opacity: 0, height: 0, y: 24 }}
              animate={reduce ? { opacity: 1 } : { opacity: 1, height: 'auto', y: 0 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, height: 0, y: 24 }}
              transition={reduce ? { duration: 0.01 } : { type: 'spring', stiffness: 380, damping: 34, mass: 0.85 }}
            >
              <div className="b2b-mnav__head" onPointerDown={startSwipe} onPointerUp={endSwipe('down')}>
                <span className="b2b-mnav__grabber" aria-hidden="true" />
                <p className="text-sm font-black text-neutral-900" style={{ letterSpacing: '-0.015em' }}>{labels.menuTitle}</p>
                <button
                  type="button"
                  onClick={() => setExpanded(false)}
                  aria-label={labels.close}
                  className="p-2 rounded-xl text-neutral-500 hover:text-neutral-900 hover:bg-emerald-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/60"
                >
                  <X size={16} strokeWidth={ICON_STROKE} />
                </button>
              </div>
              <div className="b2b-mnav__list b2b-scroll">
                {groups.length === 0 && (
                  <p role="status" className="px-4 py-8 text-center text-xs text-neutral-500">{labels.empty}</p>
                )}
                {groups.map(([group, items]) => (
                  <section key={group || 'root'} aria-label={group || labels.menuTitle} className="mb-2">
                    {group && <p className="px-2 pb-1 pt-2 text-2xs font-bold text-neutral-500">{group}</p>}
                    <ul className="grid grid-cols-4 gap-1">
                      {items.map(entry => {
                        const Icon = entry.icon;
                        const current = entry.id === activeId;
                        return (
                          <li key={entry.id}>
                            <button
                              type="button"
                              onClick={() => go(entry.id)}
                              aria-current={current ? 'page' : undefined}
                              className="b2b-mnav__item"
                            >
                              <span className="b2b-mnav__tile" aria-hidden="true"><Icon size={19} strokeWidth={ICON_STROKE} /></span>
                              <span className="b2b-mnav__item-label">{entry.label}</span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ))}
              </div>
              <p className="px-4 pb-2 text-center text-2xs text-neutral-500">{labels.hint}</p>
              {/* #6 Search at the bottom — right above the bar, under the thumb. */}
              <div className="b2b-mnav__search">
                <label className="flex min-w-0 flex-1 items-center gap-2">
                  <span className="sr-only">{labels.search}</span>
                  <Search size={16} strokeWidth={ICON_STROKE} className="shrink-0 text-neutral-400" aria-hidden="true" />
                  <input
                    ref={searchRef}
                    type="search"
                    inputMode="search"
                    enterKeyHint="go"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && results[0]) { e.preventDefault(); go(results[0].id); }
                    }}
                    placeholder={labels.searchPlaceholder}
                    className="b2b-mnav__input"
                  />
                </label>
                {query ? (
                  <button
                    type="button"
                    onClick={() => { setQuery(''); searchRef.current?.focus(); }}
                    aria-label={labels.close}
                    className="b2b-mnav__search-btn"
                  >
                    <X size={14} strokeWidth={ICON_STROKE} />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => { setExpanded(false); onOpenPalette(); }}
                    aria-label={labels.openPalette}
                    title={labels.openPalette}
                    className="b2b-mnav__search-btn"
                  >
                    <Command size={14} strokeWidth={ICON_STROKE} />
                  </button>
                )}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <nav
        aria-label={labels.nav}
        className="b2b-mnav__bar"
        onPointerDown={startSwipe}
        onPointerUp={endSwipe('up')}
        onPointerCancel={() => { swipe.current = null; }}
      >
        {tabs.map(tab => (
          <TabButton
            key={tab.id}
            tab={tab}
            active={isActive(tab)}
            expanded={expanded}
            menuId={menuId}
            onPress={onPress}
            onShortcuts={(t, el) => setShortcutFor({ tab: t, el })}
          />
        ))}
      </nav>

      <ShortcutMenu
        open={!!shortcutFor}
        anchor={shortcutFor?.el ?? null}
        title={shortcutFor ? labels.shortcutsTitle(shortcutFor.tab.label) : ''}
        items={shortcutItems}
        onClose={() => setShortcutFor(null)}
      />
    </div>
  );
};
