// ─── Haptics core (v2.40.0) ──────────────────────────────────────────────────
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
// iOS Safari tidak punya navigator.vibrate: semua panggilan diam tanpa error.

export type HapticPattern = 'tap' | 'success' | 'error' | 'selection' | 'warning';

export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  selection: 5,
  success: 20,
  warning: [10, 30, 10],
  error: [10, 40, 10],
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
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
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

/** Getar sekali. Mengembalikan true bila perangkat benar-benar diminta bergetar. */
export function vibrate(pattern: HapticPattern): boolean {
  try {
    if (!hapticsSupported() || isHapticsOff()) return false;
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
