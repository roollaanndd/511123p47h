// ─── App-mode viewport lock ──────────────────────────────────────────────────
//
// Requirement: inside the app, the screen must not pinch-zoom or double-tap
// zoom, and must not rubber-band — it should behave like a native app.
//
// Every app screen is ALWAYS locked, in every launch context: the owner's
// requirement is that they behave like a native app even when opened in a plain
// browser tab, and a pinch there breaks that exactly as much as it does in the
// installed app. Two things say "this is an app screen": the portal documents
// (admin, agent, customer, operator — `<html data-sp-app>`, since v2.8.10) and,
// since v2.93.0, the address (APP_PATHS) — sign-in, B2B, insurer and marketing
// apps are served by index.html and were zoomable. The public website keeps the
// older behaviour — locked only once it actually runs as an installed PWA or the
// Capacitor build — because a
// marketing page is where WCAG 1.4.4 (Resize Text) matters most: someone who
// needs to magnify text there has no app chrome to fall back on. Anyone who
// needs bigger text inside the portals has the OS-level display-size and
// accessibility-zoom settings instead, and there the browser's own pinch-zoom
// is what makes a "native-feeling" app feel broken: mistaken pinches leave the
// layout stranded off-centre with no way back.

const LOCKED_VIEWPORT =
  'width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no, viewport-fit=cover';
const FREE_VIEWPORT =
  'width=device-width, initial-scale=1.0, viewport-fit=cover';

const HTML_CLASS = 'sp-app-locked';

/** Capacitor sets this global in the Android/iOS WebView build. */
export function isNativeShell(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (!cap) return false;
  try {
    return typeof cap.isNativePlatform === 'function' ? cap.isNativePlatform() : true;
  } catch {
    return true;
  }
}

function isAppDisplay(): boolean {
  if (typeof window === 'undefined') return false;
  const mm = (q: string) => {
    try { return window.matchMedia(q).matches; } catch { return false; }
  };
  return (
    mm('(display-mode: standalone)') ||
    mm('(display-mode: fullscreen)') ||
    mm('(display-mode: minimal-ui)') ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/** True when this page is running as the app rather than as a web page. */
export const isAppMode = (): boolean => isNativeShell() || isAppDisplay();

/**
 * App portals declare themselves in HTML (`<html data-sp-app>`) so the lock
 * never depends on how the page was launched. See the module header.
 */
function isPortalApp(): boolean {
  if (typeof document === 'undefined') return false;
  return document.documentElement.hasAttribute('data-sp-app');
}

/**
 * v2.17.1 — portals mounted INSIDE the website document. After signing in on
 * `/` or `/login` the SPA moves to `/agapps` with history.pushState, so the
 * document is still index.html (no `data-sp-app`) and the lock above never
 * engaged: the Agent app stayed pinch-zoomable in a plain browser tab. A
 * portal now claims the lock itself while it is mounted (refcounted so two
 * claimants cannot release each other's lock).
 */
let portalClaims = 0;

/** Alamat yang berisi layar aplikasi, bukan halaman situs. */
const APP_PATHS = [
  '/login', '/choose-app', '/select-app',
  '/agapps', '/agentapp', '/custapp', '/admin', '/operatorapp', '/marketingapp',
  '/b2bapps', '/insurerapp', '/insurer-portal', '/wacrm',
];

export const isAppPath = (pathname: string): boolean =>
  APP_PATHS.some(base => pathname === base || pathname.startsWith(`${base}/`));

/** App screens always lock; the website locks once it runs as an installed app. */
function shouldLock(): boolean {
  return isPortalApp() || isAppPath(window.location.pathname) || isAppMode() || portalClaims > 0;
}

/** Panggil setelah alamat berubah tanpa muat ulang (situs → aplikasi, atau sebaliknya). */
export function syncAppViewport(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  apply(shouldLock());
}

/**
 * Lock the viewport for as long as the calling portal is mounted. Returns the
 * release function — call it from the effect cleanup.
 */
export function claimPortalViewportLock(): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return () => {};
  portalClaims += 1;
  apply(shouldLock());
  let released = false;
  return () => {
    if (released) return;
    released = true;
    portalClaims = Math.max(0, portalClaims - 1);
    apply(shouldLock());
  };
}

function viewportTag(): HTMLMetaElement | null {
  if (typeof document === 'undefined') return null;
  let tag = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!tag) {
    tag = document.createElement('meta');
    tag.name = 'viewport';
    document.head.appendChild(tag);
  }
  return tag;
}

// iOS Safari ignores `user-scalable=no` on the open web, and these gesture
// events are the only way to refuse a pinch there. They are non-standard and
// WebKit-only, which is exactly the engine that needs them.
const blockGesture = (e: Event) => e.preventDefault();

// Desktop PWAs zoom on ctrl/⌘ + wheel. Same reasoning as pinch.
const blockWheelZoom = (e: WheelEvent) => {
  if (e.ctrlKey || e.metaKey) e.preventDefault();
};

// Double-tap zoom is handled by `touch-action: manipulation` in styles.css.
// A `touchend` preventDefault would also do it — and would swallow the second
// tap on ordinary buttons, so it is deliberately not used here.

let applied = false;

function apply(locked: boolean) {
  if (locked === applied) return;
  applied = locked;

  const tag = viewportTag();
  if (tag) tag.setAttribute('content', locked ? LOCKED_VIEWPORT : FREE_VIEWPORT);

  const root = document.documentElement;
  root.classList.toggle(HTML_CLASS, locked);

  if (locked) {
    // `passive: false` is required — a passive listener cannot preventDefault,
    // which would make every one of these a no-op.
    document.addEventListener('gesturestart', blockGesture, { passive: false });
    document.addEventListener('gesturechange', blockGesture, { passive: false });
    document.addEventListener('gestureend', blockGesture, { passive: false });
    window.addEventListener('wheel', blockWheelZoom, { passive: false });
  } else {
    document.removeEventListener('gesturestart', blockGesture);
    document.removeEventListener('gesturechange', blockGesture);
    document.removeEventListener('gestureend', blockGesture);
    window.removeEventListener('wheel', blockWheelZoom);
  }
}

/**
 * Lock the viewport when running as an app, and keep it in step if the display
 * mode changes (the user installs the app and launches it from the home screen
 * without a reload).
 */
export function initAppViewport(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  apply(shouldLock());

  try {
    for (const q of ['(display-mode: standalone)', '(display-mode: fullscreen)', '(display-mode: minimal-ui)']) {
      window.matchMedia(q).addEventListener('change', () => apply(shouldLock()));
    }
  } catch { /* older Safari has no addEventListener on MediaQueryList */ }

  // v2.8.21 — Some WebView versions land the Capacitor bridge global after ES
  // module evaluation; a native shell that was invisible during the first
  // isNativeShell() check would stay zoomable forever. Re-check once the page
  // has settled. apply() no-ops when the desired state is already active.
  // syncAppViewport() also checks that the page still exists: a test file that
  // finishes within 300 ms has already lost its window when this timer fires.
  window.addEventListener('load', syncAppViewport);
  window.setTimeout(syncAppViewport, 300);
}

// Self-initialising on import, and imported first in index.tsx.
//
// ES module imports are hoisted: every import of index.tsx is evaluated before
// the first statement in its body. So a `initAppViewport()` call placed in that
// body cannot run before ./App is evaluated — and if any module in that graph
// throws while loading (a missing env var is enough), the call is never reached
// and the app renders zoomable. Running here, from a module imported ahead of
// the app, makes the lock independent of whether the app itself boots.
initAppViewport();
