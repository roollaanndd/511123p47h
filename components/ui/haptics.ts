// ─── Haptics core (v2.41.0) ──────────────────────────────────────────────────
//
// Satu tempat untuk getar ringan di Apps Mitra:
//   - pola getar bersama (dipakai useHaptic),
//   - saklar pengguna `sp_haptics_off` (Profil › Getar saat menekan),
//   - pendengar klik global: setiap tombol, tab, menu atau pilihan yang
//     ditekan bergetar sekali, tanpa harus memasang useHaptic di tiap komponen.
//
// Getar dobel dicegah: komponen yang sudah memanggil useHaptic sendiri
// (Button, PinKeypad, tab, dsb.) menandai `lastHapticAt`; pendengar global
// melewati klik yang sudah bergetar selama tekanan yang sama. Label tidak
// didaftarkan: klik label memicu klik pada kotak centang/radio-nya sendiri.
//
// iOS Safari tidak punya navigator.vibrate: di iOS 18+ kita pakai ketukan
// sakelar sistem (lihat iosSwitchTick); di versi lama diam tanpa error.

import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { isNativeShell } from '../../services/appViewport';

export type HapticPattern = 'tap' | 'success' | 'error' | 'selection' | 'warning';

// v2.50.0: denyut 5–10 ms terlalu pendek untuk motor getar kebanyakan ponsel
// Android (tidak terasa sama sekali). 14–30 ms masih halus tapi terasa.
export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 18,
  selection: 14,
  success: 30,
  warning: [20, 40, 20],
  error: [24, 50, 24],
};

export const HAPTICS_OFF_KEY = 'sp_haptics_off';

/** Jendela (ms) di mana getar komponen dianggap milik klik yang sama. */
export const HAPTIC_DEDUPE_MS = 80;

let lastHapticAt = -Infinity;

const nowMs = (): number =>
  typeof performance !== 'undefined' && typeof performance.now === 'function' ? performance.now() : Date.now();

export const getLastHapticAt = (): number => lastHapticAt;

/** Untuk tes. */
export const resetHapticClock = (): void => { lastHapticAt = -Infinity; };

export function hapticsSupported(): boolean {
  if (isNativeShell()) return true;
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/**
 * Store app (v2.67.0): the system haptic engine (Taptic Engine on iPhone,
 * HapticFeedbackConstants on Android) instead of the raw vibration motor.
 * iOS WebView has no navigator.vibrate at all, so without this the iPhone
 * app would never give feedback.
 */
function nativeHaptic(pattern: HapticPattern): void {
  const run = (): Promise<void> => {
    switch (pattern) {
      case 'success':
        return Haptics.notification({ type: NotificationType.Success });
      case 'warning':
        return Haptics.notification({ type: NotificationType.Warning });
      case 'error':
        return Haptics.notification({ type: NotificationType.Error });
      default:
        return Haptics.impact({ style: ImpactStyle.Light });
    }
  };
  void run().catch(() => undefined);
}

export function isHapticsOff(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(HAPTICS_OFF_KEY) === 'true';
  } catch {
    return false;
  }
}

export function setHapticsOff(off: boolean): void {
  try {
    if (off) localStorage.setItem(HAPTICS_OFF_KEY, 'true');
    else localStorage.removeItem(HAPTICS_OFF_KEY);
  } catch {
    // storage penuh / mode privat: abaikan, getar hanya pelengkap
  }
}

/**
 * iPhone (Safari 18+, termasuk PWA di layar utama) tidak punya
 * navigator.vibrate, tapi mengetuk sakelar `<input type="checkbox" switch>`
 * memberi satu ketukan haptic sistem. Kita klik label sakelar tersembunyi di
 * dalam klik pengguna yang sama. Versi iOS lama: diam tanpa error.
 */
export function isAppleTouch(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua)) return true;
  // iPadOS menyamar sebagai Mac; bedakan lewat layar sentuh.
  return /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
}

let iosSwitchLabel: HTMLLabelElement | null = null;

function iosSwitchTick(): boolean {
  if (typeof document === 'undefined' || !document.body || !isAppleTouch()) return false;
  try {
    if (!iosSwitchLabel || !iosSwitchLabel.isConnected) {
      const label = document.createElement('label');
      label.setAttribute('aria-hidden', 'true');
      label.setAttribute('data-no-haptic', '');
      label.style.cssText = 'position:fixed;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;left:-9px;top:-9px;';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.tabIndex = -1;
      label.appendChild(input);
      document.body.appendChild(label);
      iosSwitchLabel = label;
    }
    iosSwitchLabel.click();
    return true;
  } catch {
    return false;
  }
}

/** Getar sekali. Mengembalikan true bila perangkat benar-benar diminta bergetar. */
export function vibrate(pattern: HapticPattern): boolean {
  try {
    if (isHapticsOff()) return false;
    if (isNativeShell()) {
      nativeHaptic(pattern);
      lastHapticAt = nowMs();
      return true;
    }
    if (!hapticsSupported()) {
      if (!iosSwitchTick()) return false;
      lastHapticAt = nowMs();
      return true;
    }
    lastHapticAt = nowMs();
    return navigator.vibrate(HAPTIC_PATTERNS[pattern]) !== false;
  } catch {
    return false;
  }
}

// ── Klik global ──────────────────────────────────────────────────────────────

/** Elemen yang dianggap "menu / pilihan" dan layak bergetar saat ditekan. */
export const TAP_TARGET_SELECTOR = [
  'button',
  'a[href]',
  'summary',
  'select',
  'input[type="checkbox"]',
  'input[type="radio"]',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="menuitemradio"]',
  '[role="menuitemcheckbox"]',
  '[role="radio"]',
  '[role="option"]',
  '[role="switch"]',
  '[role="checkbox"]',
  '[data-haptic]',
].join(',');

const SELECTION_ROLES = new Set(['tab', 'radio', 'option', 'switch', 'checkbox', 'menuitemradio', 'menuitemcheckbox']);

interface ElementLike {
  closest?: (selector: string) => ElementLike | null;
  getAttribute?: (name: string) => string | null;
  tagName?: string;
  disabled?: boolean;
  type?: string;
}

/**
 * Pola getar untuk elemen yang diklik, atau null bila klik ini tidak perlu
 * bergetar (bukan elemen interaktif, dinonaktifkan, atau ditandai data-no-haptic).
 */
export function tapPatternFor(target: unknown): HapticPattern | null {
  const start = target as ElementLike | null;
  if (!start || typeof start.closest !== 'function') return null;
  if (start.closest('[data-no-haptic]')) return null;
  const el = start.closest(TAP_TARGET_SELECTOR);
  if (!el) return null;
  if (el.disabled === true) return null;
  if (el.getAttribute?.('aria-disabled') === 'true') return null;
  const tag = (el.tagName || '').toLowerCase();
  const forced = el.getAttribute?.('data-haptic');
  if (forced && forced in HAPTIC_PATTERNS) return forced as HapticPattern;
  const role = el.getAttribute?.('role') || '';
  if (SELECTION_ROLES.has(role)) return 'selection';
  if (tag === 'select') return 'selection';
  if (tag === 'input' && (el.type === 'checkbox' || el.type === 'radio')) return 'selection';
  return 'tap';
}

/**
 * Apakah klik ini sudah bergetar dari komponennya sendiri. `pressStartAt` =
 * waktu pointerdown terakhir (klik keyboard tidak punya, jadi pakai jendela).
 */
export function alreadyBuzzed(clickAt: number, pressStartAt: number, last = lastHapticAt): boolean {
  if (last === -Infinity) return false;
  if (clickAt - last <= HAPTIC_DEDUPE_MS) return true;
  return pressStartAt <= clickAt && last >= pressStartAt - 1;
}

interface DocLike {
  addEventListener: (type: string, fn: (e: Event) => void, opts?: boolean | AddEventListenerOptions) => void;
  removeEventListener: (type: string, fn: (e: Event) => void, opts?: boolean | EventListenerOptions) => void;
}

let installs = 0;
let uninstall: (() => void) | null = null;

/**
 * Pasang pendengar klik global (sekali per dokumen, dihitung). Mengembalikan
 * fungsi lepas. Aman dipanggil dari beberapa layar sekaligus.
 */
export function installTapHaptics(doc: DocLike | undefined = typeof document !== 'undefined' ? document : undefined): () => void {
  if (!doc) return () => {};
  installs += 1;
  if (installs === 1) {
    let pressStartAt = -Infinity;
    const onDown = () => { pressStartAt = nowMs(); };
    const onClick = (e: Event) => {
      const pattern = tapPatternFor(e.target);
      if (!pattern) return;
      if (alreadyBuzzed(nowMs(), pressStartAt)) return;
      vibrate(pattern);
    };
    doc.addEventListener('pointerdown', onDown, { capture: true, passive: true });
    doc.addEventListener('click', onClick);
    uninstall = () => {
      doc.removeEventListener('pointerdown', onDown, { capture: true });
      doc.removeEventListener('click', onClick);
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    installs = Math.max(0, installs - 1);
    if (installs === 0 && uninstall) { uninstall(); uninstall = null; }
  };
}
