// hooks.ts — React hooks behind the mobile navigation patterns shared by the
// Agent app (/agapps) and the B2B app (/b2bapps).
//
//   useScrollChrome      — #1 shrink-on-scroll + #9 collapsing-title progress
//   useLongPress         — #8 hold for shortcuts
//   useSwipeNavigation   — #4 swipe between tabs + #10 swipe back anywhere
//   useNavHistory        — in-memory back stack feeding #10
//   useMediaQuery        — gate touch patterns to the mobile breakpoint
//   useAutoHideNav       — bottom bar hides on scroll down, returns on scroll up
//   useStepFooter        — a step footer owns the bottom edge; docks step aside
//
// Every hook is reduced-motion neutral: they report state; the components
// decide whether to animate it.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type RefObject } from 'react';
import type React from 'react';
import {
  AXIS_LOCK_DISTANCE,
  SWIPE_MIN_DISTANCE,
  canStartHorizontalSwipe,
  classifySwipe,
  rubberBand,
  type SwipeDirection,
} from './gestures';

/* ── useMediaQuery ──────────────────────────────────────────────────────── */
export function useMediaQuery(query: string): boolean {
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia(query).matches
    : false);
  const [matches, setMatches] = useState(get);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia(query);
    const onChange = () => setMatches(mql.matches);
    onChange();
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [query]);
  return matches;
}

/* ── useScrollChrome ────────────────────────────────────────────────────── */
export interface ScrollChromeState {
  /** Scrolling down past the top: chrome should shrink. Scrolling up restores it. */
  compact: boolean;
  /** Within `topThreshold` of the top of the page. */
  atTop: boolean;
  /** 0 at the top → 1 once scrolled `collapseDistance` px. Drives the collapsing title. */
  progress: number;
}

export function useScrollChrome({
  collapseDistance = 72,
  topThreshold = 24,
  directionThreshold = 12,
  trackProgress = false,
}: {
  collapseDistance?: number;
  topThreshold?: number;
  directionThreshold?: number;
  /** Only the collapsing title needs `progress`; leave off elsewhere so scrolling doesn't re-render every frame. */
  trackProgress?: boolean;
} = {}): ScrollChromeState {
  const [state, setState] = useState<ScrollChromeState>({ compact: false, atTop: true, progress: 0 });

  useEffect(() => {
    let lastY = Math.max(0, window.scrollY);
    let travel = 0; // accumulated travel in the current direction — filters jitter
    let raf = 0;

    const update = () => {
      raf = 0;
      const y = Math.max(0, window.scrollY);
      const dy = y - lastY;
      lastY = y;
      if (dy !== 0 && Math.sign(dy) !== Math.sign(travel)) travel = 0;
      travel += dy;

      setState(prev => {
        const atTop = y <= topThreshold;
        let compact = prev.compact;
        if (atTop) compact = false;
        else if (travel > directionThreshold) compact = true;
        else if (travel < -directionThreshold) compact = false;
        const progress = trackProgress ? Math.round(Math.min(1, y / collapseDistance) * 100) / 100 : 0;
        if (compact === prev.compact && atTop === prev.atTop && progress === prev.progress) return prev;
        return { compact, atTop, progress };
      });
    };

    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [collapseDistance, topThreshold, directionThreshold, trackProgress]);

  return state;
}

/* ── useLongPress ───────────────────────────────────────────────────────── */
export interface LongPressHandlers {
  onPointerDown: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLElement>) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onPointerLeave: () => void;
  onContextMenu: (e: React.MouseEvent<HTMLElement>) => void;
  onClickCapture: (e: React.MouseEvent<HTMLElement>) => void;
}

/**
 * Long-press (touch/pen/mouse hold) and right-click both open shortcuts.
 * The click that follows a completed long-press is swallowed so the press
 * does not also trigger the element's normal action.
 */
export function useLongPress(
  onLongPress: ((el: HTMLElement) => void) | undefined,
  { delay = 450, moveTolerance = 10 }: { delay?: number; moveTolerance?: number } = {},
): LongPressHandlers | Record<string, never> {
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  // When the hold fired: only the click that ends *that* press is swallowed.
  const firedAt = useRef(0);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  const clear = useCallback(() => {
    if (timer.current !== undefined) window.clearTimeout(timer.current);
    timer.current = undefined;
    origin.current = null;
  }, []);

  useEffect(() => clear, [clear]);

  if (!onLongPress) return {};

  return {
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      fired.current = false;
      origin.current = { x: e.clientX, y: e.clientY };
      const el = e.currentTarget;
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        fired.current = true;
        firedAt.current = performance.now();
        try { navigator.vibrate?.(8); } catch { /* unsupported */ }
        callback.current?.(el);
      }, delay);
    },
    onPointerMove: (e) => {
      if (!origin.current) return;
      if (Math.hypot(e.clientX - origin.current.x, e.clientY - origin.current.y) > moveTolerance) clear();
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e) => {
      // Right-click on desktop, and the browser's own long-press on Android.
      e.preventDefault();
      if (fired.current) return;
      clear();
      fired.current = true;
      firedAt.current = performance.now();
      callback.current?.(e.currentTarget);
    },
    onClickCapture: (e) => {
      if (!fired.current) return;
      fired.current = false;
      // A keyboard Enter/Space long after the menu closed is a fresh activation.
      if (performance.now() - firedAt.current > 600) return;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

/* ── useSwipeNavigation ─────────────────────────────────────────────────── */
export interface SwipeNavigationOptions {
  enabled?: boolean;
  onSwipeLeft?: (() => void) | null;
  onSwipeRight?: (() => void) | null;
  /** Translate the surface with the finger while dragging. */
  follow?: boolean;
  /**
   * Indicators that track drag progress without re-rendering React: the hook
   * writes `--swipe-progress` (0..1) and `data-active` straight onto them.
   */
  indicators?: { left?: RefObject<HTMLElement | null>; right?: RefObject<HTMLElement | null> };
}

/**
 * Horizontal swipe on a surface. Touch and pen only (a mouse drag selects
 * text). Vertical scrolling is left to the browser via `touch-action:
 * pan-y pinch-zoom`, which the hook sets on the surface — pinch-zoom stays
 * enabled for accessibility.
 */
export function useSwipeNavigation(
  ref: RefObject<HTMLElement | null>,
  { enabled = true, onSwipeLeft, onSwipeRight, follow = true, indicators }: SwipeNavigationOptions,
): void {
  const handlers = useRef({ onSwipeLeft, onSwipeRight });
  handlers.current = { onSwipeLeft, onSwipeRight };
  const indicatorRef = useRef(indicators);
  indicatorRef.current = indicators;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;

    const prevTouchAction = el.style.touchAction;
    el.style.touchAction = 'pan-y pinch-zoom';

    let startX = 0;
    let startY = 0;
    let startT = 0;
    let pointerId: number | null = null;
    let axis: 'x' | 'y' | null = null;
    let suppressUntil = 0;

    const setIndicator = (dir: SwipeDirection | null, progress: number) => {
      const ind = indicatorRef.current;
      const left = ind?.left?.current;   // shown while swiping right (back / previous)
      const right = ind?.right?.current; // shown while swiping left (next)
      const apply = (node: HTMLElement | null | undefined, on: boolean) => {
        if (!node) return;
        node.style.setProperty('--swipe-progress', on ? progress.toFixed(3) : '0');
        node.dataset.active = on ? 'true' : 'false';
        // Armed = releasing now will navigate. The bubble fills in emerald.
        node.dataset.armed = on && progress >= 1 ? 'true' : 'false';
      };
      apply(left, dir === 'right' && !!handlers.current.onSwipeRight);
      apply(right, dir === 'left' && !!handlers.current.onSwipeLeft);
    };

    let resetTimer: number | undefined;
    const clearResetTimer = () => {
      if (resetTimer !== undefined) window.clearTimeout(resetTimer);
      resetTimer = undefined;
    };
    const resetSurface = (animate: boolean) => {
      if (!follow) return;
      clearResetTimer();
      if (animate) {
        el.style.transition = 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)';
        el.style.transform = 'translate3d(0, 0, 0)';
        resetTimer = window.setTimeout(() => { resetTimer = undefined; el.style.transition = ''; el.style.transform = ''; }, 230);
      } else {
        el.style.transition = '';
        el.style.transform = '';
      }
    };

    const end = (e: PointerEvent, cancelled: boolean) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      const wasX = axis === 'x';
      pointerId = null;
      axis = null;
      setIndicator(null, 0);
      resetSurface(wasX);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      if (cancelled || !wasX) return;
      const dir = classifySwipe(dx, dy, performance.now() - startT);
      const fn = dir === 'left' ? handlers.current.onSwipeLeft : dir === 'right' ? handlers.current.onSwipeRight : null;
      if (fn) {
        suppressUntil = performance.now() + 350;
        fn();
      }
    };

    const onMove = (e: PointerEvent) => {
      if (pointerId === null || e.pointerId !== pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (!axis) {
        if (Math.abs(dx) < AXIS_LOCK_DISTANCE && Math.abs(dy) < AXIS_LOCK_DISTANCE) return;
        axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
        if (axis === 'y') { end(e, true); return; }
      }
      const dir: SwipeDirection = dx < 0 ? 'left' : 'right';
      const allowed = dir === 'left' ? !!handlers.current.onSwipeLeft : !!handlers.current.onSwipeRight;
      setIndicator(dir, Math.min(1, Math.abs(dx) / SWIPE_MIN_DISTANCE));
      if (follow) {
        el.style.transition = 'none';
        // Resist harder when there is nowhere to go in that direction.
        const offset = allowed ? rubberBand(dx) : rubberBand(dx, 24) * 0.4;
        el.style.transform = `translate3d(${offset.toFixed(1)}px, 0, 0)`;
      }
    };
    const onUp = (e: PointerEvent) => end(e, false);
    const onCancel = (e: PointerEvent) => end(e, true);

    const onDown = (e: PointerEvent) => {
      if (e.pointerType === 'mouse' || !e.isPrimary) return;
      if (!canStartHorizontalSwipe(e.target, el)) return;
      // Never navigate away from under an open modal (bottom sheet, side
      // panel, confirm dialog): its backdrop is outside the dialog element,
      // so the target check alone would let a drag there drop typed input.
      if (document.querySelector('[aria-modal="true"]')) return;
      clearResetTimer();
      pointerId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
      startT = performance.now();
      axis = null;
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onCancel);
    };

    // A tap that lands right after a completed swipe must not also activate
    // whatever button the finger happened to lift over.
    const onClickCapture = (e: MouseEvent) => {
      if (performance.now() < suppressUntil) { e.preventDefault(); e.stopPropagation(); }
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('click', onClickCapture, true);
    return () => {
      clearResetTimer();
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      el.style.touchAction = prevTouchAction;
      el.style.transition = '';
      el.style.transform = '';
    };
  }, [ref, enabled, follow]);
}

/* ── useNavHistory ──────────────────────────────────────────────────────── */
/**
 * Remembers where the user came from so "swipe back anywhere" returns there.
 * Call `popBack()` immediately before navigating back: the next change of
 * `activeId` is then treated as a back step, not pushed again.
 */
export function useNavHistory(activeId: string, max = 24) {
  const stack = useRef<string[]>([]);
  const current = useRef(activeId);
  const goingBack = useRef(false);

  useEffect(() => {
    if (current.current === activeId) { goingBack.current = false; return; }
    if (goingBack.current) {
      goingBack.current = false;
    } else {
      stack.current.push(current.current);
      if (stack.current.length > max) stack.current.shift();
    }
    current.current = activeId;
  }, [activeId, max]);

  const popBack = useCallback((): string | null => {
    while (stack.current.length) {
      const id = stack.current.pop()!;
      if (id !== current.current) {
        goingBack.current = true;
        // If the caller's navigation is blocked, activeId never changes and
        // the effect above never runs: drop the flag so the next real move
        // is still recorded.
        window.setTimeout(() => { if (current.current !== id) goingBack.current = false; }, 0);
        return id;
      }
    }
    return null;
  }, []);

  return { popBack };
}

/* ── useSheetFocus ──────────────────────────────────────────────────────── */
/**
 * Modal-sheet focus: on open, move focus into the sheet (an element marked
 * `data-autofocus`, else the first focusable), keep Tab inside it, and give
 * focus back to whatever opened it on close.
 */
export function useSheetFocus(open: boolean, sheetRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    const focusables = () => Array.from(
      sheetRef.current?.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [href], [tabindex]:not([tabindex="-1"])',
      ) ?? [],
    );
    const raf = window.requestAnimationFrame(() => {
      const target = sheetRef.current?.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0];
      target?.focus({ preventScroll: true });
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      const inside = sheetRef.current?.contains(document.activeElement);
      if (e.shiftKey && (document.activeElement === first || !inside)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !inside)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      window.cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true });
    };
  }, [open, sheetRef]);
}

/* ── useAutoHideNav ─────────────────────────────────────────────────────── */
export interface AutoHideNavState {
  /** The bottom navigation should slide out of view (user is reading downward). */
  hidden: boolean;
  /** Bring the navigation back at once — e.g. when keyboard focus enters it. */
  reveal: () => void;
}

const EDITABLE = 'input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]), textarea, select, [contenteditable="true"]';

/**
 * Hide-on-scroll-down, show-on-scroll-up for bottom navigation (v2.30.0).
 *
 * Listens in the capture phase, so it follows whichever surface actually
 * scrolls — the window, or a full-height `overflow-y-auto` <main> — without
 * every portal having to pass a ref. Small scrollers (horizontal rails,
 * lists inside a card or a modal) are ignored.
 *
 * The bar always comes back: at the top of the page, near the end of the
 * page (nothing left to read under it), on any upward scroll, when `resetKey`
 * changes (new screen), and when keyboard focus enters it (`reveal`). Scrolls
 * that the browser makes on its own right after a form field gains focus are
 * ignored, so the bar does not flicker while someone is typing. Off on wide
 * screens (≥ 1024px), where mouse users have no thumb-reach problem and no
 * way to "pull" a hidden bar back except scrolling.
 */
export function useAutoHideNav({
  enabled = true,
  resetKey,
  topThreshold = 56,
  bottomThreshold = 40,
  hideAfter = 28,
  showAfter = 10,
}: {
  enabled?: boolean;
  resetKey?: unknown;
  topThreshold?: number;
  bottomThreshold?: number;
  /** Pixels of continuous downward travel before the bar hides. */
  hideAfter?: number;
  /** Pixels of continuous upward travel before it returns. */
  showAfter?: number;
} = {}): AutoHideNavState {
  const narrow = useMediaQuery('(max-width: 1023.98px)');
  const active = enabled && narrow;
  const [hidden, setHidden] = useState(false);
  const quietUntil = useRef(0);

  const reveal = useCallback(() => setHidden(false), []);

  // A new screen starts with the bar in view.
  useEffect(() => {
    setHidden(false);
    quietUntil.current = performance.now() + 450;
  }, [resetKey]);

  useEffect(() => {
    if (!active) { setHidden(false); return; }

    const lastTop = new WeakMap<object, number>();
    let current: object | null = null;
    let travel = 0;

    const metrics = (target: EventTarget | null) => {
      if (!target || target === document || target === document.documentElement || target === document.body) {
        const root = document.scrollingElement ?? document.documentElement;
        return { key: document as object, top: window.scrollY, max: root.scrollHeight - window.innerHeight };
      }
      if (!(target instanceof HTMLElement)) return null;
      // Only page-sized vertical scrollers count; never a list inside a dialog.
      if (target.clientHeight < window.innerHeight * 0.5) return null;
      if (target.scrollHeight <= target.clientHeight + 1) return null;
      if (target.closest('[role="dialog"], [aria-modal="true"]')) return null;
      return { key: target as object, top: target.scrollTop, max: target.scrollHeight - target.clientHeight };
    };

    const onScroll = (e: Event) => {
      const m = metrics(e.target);
      if (!m) return;
      const prev = lastTop.get(m.key);
      lastTop.set(m.key, m.top);
      if (prev === undefined) return;
      const dy = m.top - prev;
      if (dy === 0) return; // horizontal scroll on a big surface
      if (m.key !== current) { current = m.key; travel = 0; }
      if (performance.now() < quietUntil.current) { travel = 0; return; }
      if (Math.sign(dy) !== Math.sign(travel)) travel = 0;
      travel += dy;

      const atTop = m.top <= topThreshold;
      const atEnd = m.max - m.top <= bottomThreshold;
      if (atTop || atEnd || travel < -showAfter) setHidden(false);
      else if (travel > hideAfter) setHidden(true);
    };

    const onFocusIn = (e: FocusEvent) => {
      const t = e.target as Element | null;
      if (t?.matches?.(EDITABLE)) quietUntil.current = performance.now() + 600;
    };

    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    document.addEventListener('focusin', onFocusIn);
    return () => {
      document.removeEventListener('scroll', onScroll, { capture: true });
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [active, topThreshold, bottomThreshold, hideAfter, showAfter]);

  return { hidden: active && hidden, reveal };
}

/* ── useStepFooter / useStepFooterVisible ───────────────────────────────── */
// Kaki langkah (StepFlowShell) dan dock sama-sama menempel di dasar layar.
// Dock z-50 berada di luar <main>, jadi "Lanjut" dan "Kirim Order" tertutup
// seluruhnya. Selama kaki langkah tampil, dock tidak dirender: keluar lewat
// tombol kembali di kepala langkah atau menu di bar atas.
let stepFooters = 0;
const stepFooterListeners = new Set<() => void>();
const changeStepFooters = (by: number) => {
  stepFooters += by;
  stepFooterListeners.forEach(notify => notify());
};
const subscribeStepFooters = (notify: () => void) => {
  stepFooterListeners.add(notify);
  return () => { stepFooterListeners.delete(notify); };
};

/** Dipanggil pemilik kaki langkah selama kakinya tampil. */
export function useStepFooter(visible: boolean): void {
  useLayoutEffect(() => {
    if (!visible) return undefined;
    changeStepFooters(1);
    return () => changeStepFooters(-1);
  }, [visible]);
}

/** Dipakai setiap dock: true berarti jangan tampil. */
export function useStepFooterVisible(): boolean {
  return useSyncExternalStore(subscribeStepFooters, () => stepFooters > 0, () => false);
}
