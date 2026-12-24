// components.tsx — presentational pieces of the shared mobile navigation
// patterns. Styling is neutral glass + SurePath emerald so the same piece sits
// in both the Agent app and the B2B app; both apps put `.dark` on <html>, so
// Tailwind `dark:` variants follow each app's own theme toggle.

import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

const EASE_OUT: [number, number, number, number] = [0.22, 1, 0.36, 1];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/* ── #5 Animated icon ───────────────────────────────────────────────────── */
/**
 * Plays a short squash-and-pop each time `active` turns on. The first render
 * never animates (no bounce on page load), and reduced motion disables it.
 */
export const AnimatedNavIcon: React.FC<{ active: boolean; children: React.ReactNode; className?: string }> = ({
  active, children, className = '',
}) => {
  const reduce = useReducedMotion();
  const [burst, setBurst] = useState(0);
  const was = useRef(active);
  useEffect(() => {
    if (active && !was.current) setBurst(b => b + 1);
    was.current = active;
  }, [active]);
  return (
    <motion.span
      key={burst}
      aria-hidden="true"
      className={`inline-flex items-center justify-center ${className}`}
      initial={false}
      animate={reduce || burst === 0 ? undefined : { scale: [1, 0.78, 1.18, 1], rotate: [0, -10, 6, 0] }}
      transition={{ duration: 0.5, times: [0, 0.22, 0.62, 1], ease: 'easeOut' }}
    >
      {children}
    </motion.span>
  );
};

/* ── #8 Shortcut menu (long-press / right-click) ────────────────────────── */
export interface ShortcutItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  onSelect: () => void;
}

export const ShortcutMenu: React.FC<{
  open: boolean;
  anchor: HTMLElement | null;
  title: string;
  items: ShortcutItem[];
  onClose: () => void;
}> = ({ open, anchor, title, items, onClose }) => {
  const reduce = useReducedMotion();
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);
  const WIDTH = 252;

  useLayoutEffect(() => {
    if (!open || !anchor) { setPos(null); return; }
    const r = anchor.getBoundingClientRect();
    const left = Math.min(Math.max(12, r.left + r.width / 2 - WIDTH / 2), window.innerWidth - WIDTH - 12);
    setPos({ left, bottom: Math.max(12, window.innerHeight - r.top + 10) });
  }, [open, anchor]);

  // Tracked through focus events rather than by reading menuRef in cleanup:
  // the exit animation keeps the node mounted, and the ref may already point
  // elsewhere by the time the effect cleans up.
  const focusInside = useRef(false);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      menuRef.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    });
    return () => {
      window.cancelAnimationFrame(raf);
      // Hand focus back to the tab that opened the menu, if focus was in it.
      if (focusInside.current) anchor?.focus();
      focusInside.current = false;
    };
  }, [open, anchor]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const nodes = Array.from(menuRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
    const i = nodes.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); nodes[(n + nodes.length) % nodes.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(nodes.length - 1);
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); }
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <AnimatePresence>
      {open && pos && (
        <>
          <div className="fixed inset-0 z-[90]" aria-hidden="true" onPointerDown={onClose} />
          <motion.div
            ref={menuRef}
            role="menu"
            aria-label={title}
            onKeyDown={onKeyDown}
            onFocus={() => { focusInside.current = true; }}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) focusInside.current = false; }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.86, y: 10 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 6 }}
            transition={reduce ? { duration: 0.01 } : { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 }}
            style={{ left: pos.left, bottom: pos.bottom, width: WIDTH, transformOrigin: 'center bottom' }}
            className="fixed z-[91] rounded-2xl p-1.5 border border-slate-900/[0.07] bg-white/95 shadow-[0_24px_56px_-20px_rgba(28, 28, 28,0.45)] backdrop-blur-xl dark:bg-slate-900/95 dark:border-white/10"
          >
            <p className="px-3 pt-2 pb-1.5 text-2xs font-semibold text-slate-500 dark:text-slate-400">{title}</p>
            {items.map(item => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => { onClose(); item.onSelect(); }}
                className="w-full min-h-11 flex items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-semibold text-slate-800 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:bg-emerald-50 focus-visible:ring-2 focus-visible:ring-emerald-500/50 dark:text-slate-100 dark:hover:bg-emerald-500/10 dark:focus-visible:bg-emerald-500/10"
              >
                {item.icon && (
                  <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    {item.icon}
                  </span>
                )}
                <span className="min-w-0 flex-1 leading-snug">{item.label}</span>
              </button>
            ))}
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
};

/* ── #7 Push-over drawer ────────────────────────────────────────────────── */
/**
 * A drawer that pushes the app aside instead of covering it. Every chrome
 * element that should travel with the page carries the class
 * `nav-push-layer`; while this drawer is open the root gets `nav-push-open`
 * and `--nav-push-x`, and nav-patterns.css translates those layers.
 *
 * Why layers and not one wrapper: both apps keep their top bar and tab bar
 * `position: fixed`, and a transformed ancestor would re-anchor them to the
 * top of the document. Each layer is translated only while the drawer is
 * open, so `transform` is `none` the rest of the time.
 *
 * Layering: scrim z-78 / panel z-79 — above floating chrome (Pathy FAB and
 * toast popups sit at z-60, the Pathy panel at z-70), below shortcut menus
 * (z-90).
 */
export const PushDrawer: React.FC<{
  open: boolean;
  onClose: () => void;
  label: string;
  width?: number;
  closeLabel: string;
  className?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ open, onClose, label, width = 296, closeLabel, className = '', style, children }) => {
  const reduce = useReducedMotion();
  const panelRef = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const drag = useRef<{ x: number; y: number; id: number } | null>(null);
  // Parents pass inline callbacks; reading through a ref keeps the open/close
  // effect from re-running (and bouncing focus) on every parent render.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    opener.current = document.activeElement as HTMLElement | null;
    const prevOverflow = root.style.overflow;
    root.classList.add('nav-push-open');
    root.style.setProperty('--nav-push-x', `${width}px`);
    root.style.overflow = 'hidden';

    const raf = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); closeRef.current(); return; }
      if (e.key !== 'Tab' || !panelRef.current) return;
      const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (!nodes.length) return;
      const first = nodes[0];
      const last = nodes[nodes.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('keydown', onKey);
      root.classList.remove('nav-push-open');
      root.style.removeProperty('--nav-push-x');
      root.style.overflow = prevOverflow;
      opener.current?.focus?.();
    };
  }, [open, width]);

  // Swipe the drawer back to the left to close it (touch / pen).
  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse') return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.id !== e.pointerId) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (dx < -56 && Math.abs(dy) < Math.abs(dx) * 0.6) onClose();
  };

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.button
            key="nav-push-scrim"
            type="button"
            aria-label={closeLabel}
            tabIndex={-1}
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduce ? { duration: 0.01 } : { duration: 0.3, ease: EASE_OUT }}
            className="sp-scrim fixed inset-0 z-[78] cursor-default bg-slate-950/25 backdrop-blur-[1.5px]"
          />
          <motion.div
            key="nav-push-panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            onPointerDown={onPointerDown}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { drag.current = null; }}
            initial={reduce ? { opacity: 0 } : { x: -width }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: -width }}
            transition={reduce ? { duration: 0.01 } : { duration: 0.42, ease: EASE_OUT }}
            style={{ width, ...style }}
            className={`fixed inset-y-0 left-0 z-[79] flex flex-col overflow-y-auto overscroll-contain ${className}`}
          >
            {children}
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
};

/* ── #10 / #4 Swipe edge indicator ──────────────────────────────────────── */
/**
 * Bubble that slides in from the screen edge while a swipe is in progress.
 * useSwipeNavigation drives it directly through `--swipe-progress` and
 * `data-active` / `data-armed`, so dragging never re-renders the app.
 */
export const SwipeEdgeIndicator = React.forwardRef<HTMLDivElement, { side: 'left' | 'right' }>(
  ({ side }, ref) => (
    <div ref={ref} aria-hidden="true" data-active="false" className={`nav-swipe-indicator nav-swipe-indicator--${side}`}>
      <span className="nav-swipe-indicator__bubble">
        {side === 'left' ? <ChevronLeft size={20} strokeWidth={2.4} /> : <ChevronRight size={20} strokeWidth={2.4} />}
      </span>
    </div>
  ),
);
SwipeEdgeIndicator.displayName = 'SwipeEdgeIndicator';

/* ── #6 Search at the bottom ────────────────────────────────────────────── */
/** Case- and accent-insensitive "does every word of the query appear". */
export function matchesQuery(haystack: string, query: string): boolean {
  const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const h = norm(haystack);
  return norm(query).split(/\s+/).filter(Boolean).every(word => h.includes(word));
}
