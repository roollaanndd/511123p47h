// gestures.ts — pure helpers for the mobile navigation gesture layer.
//
// Kept free of React so the decision rules (when may a horizontal swipe
// start, what counts as a swipe) are unit-testable on their own and shared
// by the Agent app and the B2B app.

/** Minimum horizontal travel (px) for a deliberate swipe. */
export const SWIPE_MIN_DISTANCE = 64;
/** A fast flick may be shorter than SWIPE_MIN_DISTANCE but not shorter than this. */
export const SWIPE_FLICK_MIN_DISTANCE = 32;
/** px per ms — above this, a short flick still counts. */
export const SWIPE_FLICK_VELOCITY = 0.45;
/** |dy| / |dx| above this ratio means the gesture is a vertical scroll. */
export const SWIPE_MAX_SLOPE = 0.6;
/** Travel (px) before the gesture commits to an axis. */
export const AXIS_LOCK_DISTANCE = 10;

/**
 * Elements a horizontal navigation swipe must never start from: form
 * controls (text selection, sliders), open dialogs (they own their own
 * gestures), maps/canvases, and anything a screen explicitly opts out with
 * `data-no-swipe`.
 */
const BLOCKING_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable=""]',
  '[contenteditable="true"]',
  '[role="slider"]',
  '[role="dialog"]',
  '[aria-modal="true"]',
  '[data-no-swipe]',
  'canvas',
  '.leaflet-container',
].join(',');

/** True when `el` scrolls horizontally on its own (tables, carousels, rails). */
export function isHorizontallyScrollable(el: Element): boolean {
  if (!(el instanceof HTMLElement)) return false;
  if (el.scrollWidth <= el.clientWidth + 1) return false;
  const overflowX = window.getComputedStyle(el).overflowX;
  return overflowX === 'auto' || overflowX === 'scroll';
}

/**
 * May a horizontal navigation swipe begin at `target` inside `root`?
 * A swipe that starts on a horizontally scrollable child would steal that
 * child's own scroll, so it is refused.
 */
export function canStartHorizontalSwipe(target: EventTarget | null, root: Element): boolean {
  if (!(target instanceof Element)) return false;
  if (!root.contains(target)) return false;
  if (target.closest(BLOCKING_SELECTOR)) return false;
  let el: Element | null = target;
  while (el && el !== root) {
    if (isHorizontallyScrollable(el)) return false;
    el = el.parentElement;
  }
  return true;
}

export type SwipeDirection = 'left' | 'right';

/**
 * Classify a finished pointer movement. Returns the swipe direction, or null
 * when the movement was too short, too slow, or mostly vertical.
 */
export function classifySwipe(dx: number, dy: number, durationMs: number): SwipeDirection | null {
  const adx = Math.abs(dx);
  const ady = Math.abs(dy);
  if (adx < SWIPE_FLICK_MIN_DISTANCE) return null;
  if (ady > adx * SWIPE_MAX_SLOPE) return null;
  const velocity = adx / Math.max(durationMs, 1);
  const deliberate = adx >= SWIPE_MIN_DISTANCE;
  const flick = velocity >= SWIPE_FLICK_VELOCITY;
  if (!deliberate && !flick) return null;
  return dx < 0 ? 'left' : 'right';
}

/**
 * Resist the finger past `limit` so feedback never runs away from the
 * gesture (iOS-style rubber band). Returns the visual offset in px.
 */
export function rubberBand(dx: number, limit = 72): number {
  const sign = Math.sign(dx);
  const abs = Math.abs(dx);
  if (abs <= limit) return dx * 0.45;
  return sign * (limit * 0.45 + Math.log1p((abs - limit) / limit) * limit * 0.25);
}

/** Step through an ordered list of root tabs; null at either end. */
export function neighbourTab(order: readonly string[], current: string, dir: SwipeDirection): string | null {
  const i = order.indexOf(current);
  if (i < 0) return null;
  const next = dir === 'left' ? i + 1 : i - 1;
  return next >= 0 && next < order.length ? order[next] : null;
}
