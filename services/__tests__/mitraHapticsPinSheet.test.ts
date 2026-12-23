import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  HAPTIC_DEDUPE_MS, alreadyBuzzed, installTapHaptics, isHapticsOff, resetHapticClock,
  setHapticsOff, tapPatternFor, vibrate, getLastHapticAt,
} from '../../components/ui/haptics';
import { eyebrowFor, firstNameOf, initialsOf, stepOf } from '../../components/agent/pinGateCopy';

/** Elemen tiruan secukupnya untuk tapPatternFor (closest + atribut). */
type Fake = {
  tagName: string; attrs?: Record<string, string>; disabled?: boolean; type?: string; parent?: Fake;
};
const el = (f: Fake) => {
  const node: any = {
    tagName: f.tagName.toUpperCase(),
    disabled: f.disabled,
    type: f.type,
    getAttribute: (n: string) => (f.attrs && n in f.attrs ? f.attrs[n] : null),
    parent: f.parent ? el(f.parent) : null,
  };
  node.closest = (selector: string) => {
    const parts = selector.split(',').map(p => p.trim());
    let cur: any = node;
    while (cur) {
      if (parts.some(p => matches(cur, p))) return cur;
      cur = cur.parent;
    }
    return null;
  };
  return node;
};
function matches(n: any, sel: string): boolean {
  const m = sel.match(/^([a-z]*)(?:\[([a-z-]+)(?:="([^"]*)")?\])?$/);
  if (!m) return false;
  const [, tag, attr, val] = m;
  if (tag && n.tagName.toLowerCase() !== tag) return false;
  if (attr === 'type') return n.type === val;
  if (attr) {
    const v = n.getAttribute(attr);
    if (v === null) return false;
    if (val !== undefined && v !== val) return false;
  }
  return true;
}

describe('tapPatternFor', () => {
  it('buzzes a plain button with a tap', () => {
    expect(tapPatternFor(el({ tagName: 'button' }))).toBe('tap');
  });
  it('finds the button from an icon inside it', () => {
    expect(tapPatternFor(el({ tagName: 'svg', parent: { tagName: 'button' } }))).toBe('tap');
  });
  it('uses the softer selection buzz for tabs, radios and switches', () => {
    expect(tapPatternFor(el({ tagName: 'button', attrs: { role: 'tab' } }))).toBe('selection');
    expect(tapPatternFor(el({ tagName: 'div', attrs: { role: 'radio' } }))).toBe('selection');
    expect(tapPatternFor(el({ tagName: 'input', type: 'checkbox' }))).toBe('selection');
    expect(tapPatternFor(el({ tagName: 'select' }))).toBe('selection');
  });
  it('honours data-haptic', () => {
    expect(tapPatternFor(el({ tagName: 'div', attrs: { 'data-haptic': 'success' } }))).toBe('success');
  });
  it('stays quiet for disabled, opted-out and non-interactive targets', () => {
    expect(tapPatternFor(el({ tagName: 'button', disabled: true }))).toBeNull();
    expect(tapPatternFor(el({ tagName: 'button', attrs: { 'aria-disabled': 'true' } }))).toBeNull();
    expect(tapPatternFor(el({ tagName: 'button', attrs: { 'data-no-haptic': '' } }))).toBeNull();
    expect(tapPatternFor(el({ tagName: 'p' }))).toBeNull();
    expect(tapPatternFor(el({ tagName: 'input', type: 'text' }))).toBeNull();
    expect(tapPatternFor(null)).toBeNull();
  });
});

describe('alreadyBuzzed', () => {
  it('skips a click when the component buzzed during the same press', () => {
    expect(alreadyBuzzed(1000, 700, 750)).toBe(true);
  });
  it('skips a click within the dedupe window even without a pointer press', () => {
    expect(alreadyBuzzed(1000, -Infinity, 1000 - HAPTIC_DEDUPE_MS + 5)).toBe(true);
  });
  it('buzzes when the last vibration belonged to an earlier press', () => {
    expect(alreadyBuzzed(1000, 900, 500)).toBe(false);
    expect(alreadyBuzzed(1000, 900, -Infinity)).toBe(false);
  });
});

describe('vibrate and the off switch', () => {
  let calls: Array<number | number[]>;
  const setVibrate = (fn: unknown) =>
    Object.defineProperty(globalThis.navigator, 'vibrate', { value: fn, configurable: true, writable: true });
  beforeEach(() => {
    calls = [];
    resetHapticClock();
    let hasStorage = false;
    try { hasStorage = typeof globalThis.localStorage?.getItem === 'function'; } catch { hasStorage = false; }
    if (!hasStorage) {
      const store = new Map<string, string>();
      Object.defineProperty(globalThis, 'localStorage', {
        value: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => { store.set(k, v); },
          removeItem: (k: string) => { store.delete(k); },
        },
        configurable: true,
      });
    }
    setHapticsOff(false);
    setVibrate((p: number | number[]) => { calls.push(p); return true; });
  });
  afterEach(() => { setHapticsOff(false); setVibrate(undefined); });

  it('vibrates and stamps the clock', () => {
    expect(vibrate('tap')).toBe(true);
    expect(calls).toEqual([18]);
    expect(getLastHapticAt()).toBeGreaterThan(-Infinity);
  });
  it('respects sp_haptics_off', () => {
    setHapticsOff(true);
    expect(isHapticsOff()).toBe(true);
    expect(vibrate('tap')).toBe(false);
    expect(calls).toEqual([]);
    setHapticsOff(false);
    expect(isHapticsOff()).toBe(false);
  });
  it('is a silent no-op where vibrate does not exist (iPhone)', () => {
    setVibrate(undefined);
    expect(vibrate('tap')).toBe(false);
  });

  it('installs one shared listener, buzzes once per press and cleans up', () => {
    const listeners: Record<string, Array<(e: any) => void>> = {};
    const doc = {
      addEventListener: (t: string, fn: any) => { (listeners[t] ||= []).push(fn); },
      removeEventListener: (t: string, fn: any) => { listeners[t] = (listeners[t] || []).filter(f => f !== fn); },
    };
    const a = installTapHaptics(doc);
    const b = installTapHaptics(doc);
    expect(listeners.click).toHaveLength(1);

    const button = el({ tagName: 'button' });
    listeners.pointerdown[0]({});
    listeners.click[0]({ target: button });
    expect(calls).toEqual([18]);

    // Komponen sudah bergetar sendiri dalam tekanan yang sama: tidak dobel.
    listeners.pointerdown[0]({});
    vibrate('selection');
    listeners.click[0]({ target: button });
    expect(calls).toEqual([18, 14]);

    a();
    expect(listeners.click).toHaveLength(1);
    b();
    expect(listeners.click).toHaveLength(0);
    expect(listeners.pointerdown).toHaveLength(0);
  });
});

describe('PIN sheet copy', () => {
  it('greets by first name, falling back to email then Mitra', () => {
    expect(firstNameOf('budi santoso', 'x@y.id')).toBe('Budi');
    expect(firstNameOf('', 'siti.rahma@mail.com')).toBe('Siti');
    expect(firstNameOf(null, null)).toBe('Mitra');
  });
  it('builds two-letter initials', () => {
    expect(initialsOf('Budi Agus Santoso')).toBe('BS');
    expect(initialsOf('Rina')).toBe('RI');
    expect(initialsOf('', 'dewi@mail.com')).toBe('DE');
    expect(initialsOf('', '')).toBe('SP');
  });
  it('counts steps for setup and reset, none for unlock', () => {
    expect(stepOf('setup', 'confirm')).toMatchObject({ index: 2, total: 2 });
    expect(stepOf('unlock', 'newPin')).toMatchObject({ index: 2, total: 3 });
    expect(stepOf('unlock', 'pin')).toBeNull();
  });
  it('writes the eyebrow line', () => {
    expect(eyebrowFor('unlock', 'pin', 'Budi Santoso')).toBe('Halo, Budi');
    expect(eyebrowFor('setup', 'enter')).toBe('Buat PIN · Langkah 1 dari 2');
    expect(eyebrowFor('unlock', 'code')).toBe('Reset PIN · Langkah 1 dari 3');
    expect(eyebrowFor('unlock', 'forgot')).toBe('Reset PIN');
  });
});
