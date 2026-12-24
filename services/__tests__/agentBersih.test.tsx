// v2.73.0 "Bersih" (Tahap 1 proposal Apps Mitra): latar putih dan abu netral
// di semua layar, sheet dan dialog di atas latar terang yang hanya kabur, dan
// sambutan berfoto sebelum masuk.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const native = vi.hoisted(() => ({ value: false }));
vi.mock('../appViewport', async (load) => ({
  ...(await load<typeof import('../appViewport')>()),
  isNativeShell: () => native.value,
}));

import AgentPhotoWelcome from '../../components/agent/AgentPhotoWelcome';
import { PHOTO_WELCOME_KEY, hasSeenPhotoWelcome, shouldShowPhotoWelcome } from '../../components/agent/photoWelcomeState';
import { onboardingKey } from '../../components/onboardingState';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map(v => v / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Selisih kanal terbesar: 0 = abu murni; hijau pudar lama #ECF4EE = 8. */
const tint = (hex: string) => Math.max(...channels(hex)) - Math.min(...channels(hex));

const css = read('src/styles/agent-clean.css');
const token = (name: string) => {
  const m = css.match(new RegExp(`--agc-${name}:\\s*(#[0-9A-F]{6});`));
  if (!m) throw new Error(`token --agc-${name} hilang`);
  return m[1];
};

describe('Latar bersih', () => {
  it('uses neutral greys for the canvas, fills and lines, with no green tint', () => {
    for (const name of ['canvas', 'fill', 'line', 'line-strong']) {
      expect(tint(token(name)), name).toBeLessThanOrEqual(1);
    }
    expect(css).toContain('--ag-canvas: var(--agc-canvas);');
    expect(css).toContain('--spc-canvas: var(--agc-canvas);');
    // Latar panggung (semua layar) dan langit Beranda hanya putih dan abu.
    for (const start of ['html:not(.dark) .ag-app > .ag-stage-backdrop,', '--agh-sky:']) {
      const block = css.slice(css.indexOf(start), css.indexOf(';', css.indexOf('linear-gradient', css.indexOf(start))));
      const stops = block.match(/#[0-9A-F]{6}/g) ?? [];
      expect(stops.length, start).toBeGreaterThan(1);
      for (const s of stops) expect(tint(s), `${start} ${s}`).toBeLessThanOrEqual(1);
    }
  });

  it('keeps every text colour readable on white, on the canvas and on fills', () => {
    for (const ink of ['ink', 'ink-2', 'ink-3', 'forest', 'gold-ink']) {
      for (const bg of ['#FFFFFF', token('canvas'), token('fill')]) {
        expect(contrast(token(ink), bg), `${ink} di ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrast(token('forest'), token('leaf-tint'))).toBeGreaterThanOrEqual(4.5);
  });

  it('changes light mode only, apart from the sheet edge that both modes need', () => {
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').match(/[^{}]+(?=\{)/g) ?? [];
    const leaks = rules.map(r => r.trim()).filter(r => r && !r.startsWith('@')
      && !r.split(',\n').every(s => s.trim().startsWith('html:not(.dark)'))
      && !/\.ag-sheet$/.test(r));
    expect(leaks).toEqual([]);
  });
});

describe('Sheet dan dialog di atas latar terang yang kabur', () => {
  const styles = read('styles.css');

  it('blurs without darkening in light mode, and only while the Agent App is on screen', () => {
    const at = styles.indexOf(':is(html:has(.ag-app), html[data-sp-agent]) .sp-scrim {');
    expect(at).toBeGreaterThan(0);
    const rule = styles.slice(at, styles.indexOf('}', at));
    const [r, g, b] = (rule.match(/background: rgb\((\d+) (\d+) (\d+)/) ?? []).slice(1).map(Number);
    expect(Math.min(r, g, b)).toBeGreaterThanOrEqual(240);
    expect(rule).toMatch(/backdrop-filter: blur\(\d+px\)/);
    // HP kelas menengah: kabur besar membuat animasi sheet tersendat.
    expect(Number(rule.match(/backdrop-filter: blur\((\d+)px\)/)?.[1])).toBeLessThanOrEqual(12);
    expect(styles).toContain('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))');
    expect(styles.slice(at)).toContain('prefers-reduced-transparency: reduce');
    // Tidak ada aturan .sp-scrim yang lepas dari Apps Mitra.
    for (const m of styles.matchAll(/^([^\n{]*)\.sp-scrim \{/gm)) {
      expect(m[1]).toMatch(/\.ag-app|data-sp-agent/);
    }
  });

  it.each([
    'components/agent/ui/kit.tsx',
    'components/agent/RenewalModal.tsx',
    'components/agent/AgentActivated.tsx',
    'components/ui/ConfirmDialog.tsx',
    'components/shared/NotificationDrawer.tsx',
    'components/shared/ChangePasswordModal.tsx',
    'components/shared/DeleteAccountSheet.tsx',
    'components/shared/InstallAppSheet.tsx',
    'components/shared/nav/components.tsx',
  ])('%s uses the shared scrim class', (file) => {
    expect(read(file)).toContain('sp-scrim');
  });
});

describe('Sambutan berfoto', () => {
  const wide = (matches: boolean) => vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('max-width') ? !matches : false, media: q, addEventListener: () => {}, removeEventListener: () => {},
  }));

  beforeEach(() => { localStorage.clear(); native.value = false; wide(false); window.history.replaceState(null, '', '/agapps'); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('shows only on a phone that has never been used by a partner', () => {
    expect(shouldShowPhotoWelcome()).toBe(true);
    wide(true);
    expect(shouldShowPhotoWelcome()).toBe(false);
    wide(false);
    localStorage.setItem(onboardingKey('AGENT'), '1');
    expect(shouldShowPhotoWelcome()).toBe(false);
    localStorage.clear();
    localStorage.setItem('sb-abc-auth-token', '{}');
    expect(shouldShowPhotoWelcome()).toBe(false);
    localStorage.clear();
    localStorage.setItem(PHOTO_WELCOME_KEY, '1');
    expect(shouldShowPhotoWelcome()).toBe(false);
  });

  it.each(['/agapps?reset=1', '/agapps?type=signup&token_hash=x', '/agapps#access_token=x', '/agapps?error=access_denied'])(
    'goes straight to the form for an email link (%s)', (url) => {
      window.history.replaceState(null, '', url);
      expect(shouldShowPhotoWelcome()).toBe(false);
    });

  it('keeps register, sign in and the free calculator one step away on every slide', () => {
    const onLogin = vi.fn();
    const onRegister = vi.fn();
    render(<AgentPhotoWelcome lang="ID" onLogin={onLogin} onRegister={onRegister} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Jual asuransi dari HP Anda' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Layar \d dari 3$/ })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Coba hitung premi dulu' }).getAttribute('href')).toBe('/kalkulator');
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(hasSeenPhotoWelcome()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar jadi mitra' }));
    expect(onRegister).toHaveBeenCalledTimes(1);
  });

  it('hides the website link inside the store app, which has no website pages', () => {
    native.value = true;
    render(<AgentPhotoWelcome lang="ID" onLogin={vi.fn()} onRegister={vi.fn()} />);
    expect(screen.queryByRole('link', { name: 'Coba hitung premi dulu' })).toBeNull();
  });

  it('labels sample numbers as examples and records a licence for every photo and font', () => {
    const src = read('components/agent/AgentPhotoWelcome.tsx');
    expect(src).toContain('Contoh tampilan komisi');
    expect(src).toContain('Contoh STNK yang terbaca');
    const licence = read('public/art/LICENSE.md');
    for (const file of ['photo/mitra-1.webp', 'photo/mitra-2.webp', 'photo/mitra-3.webp']) {
      expect(licence).toContain(file);
      expect(statSync(join(ROOT, 'public/art', file)).size).toBeLessThan(60_000);
    }
    for (const font of ['inter-latin-var.woff2', 'sora-latin-var.woff2', 'jetbrains-mono-latin-var.woff2']) {
      expect(licence).toContain(font);
      expect(existsSync(join(ROOT, 'public/fonts', font))).toBe(true);
      expect(read('agent.html')).toContain(`/fonts/${font}`);
    }
  });
});
