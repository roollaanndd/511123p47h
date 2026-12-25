// v2.74.0: sambutan Apps Mitra sebelum masuk, dengan ilustrasi kertas berlapis.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

const native = vi.hoisted(() => ({ value: false }));
vi.mock('../appViewport', async (load) => ({
  ...(await load<typeof import('../appViewport')>()),
  isNativeShell: () => native.value,
}));

import AgentWelcome from '../../components/agent/AgentWelcome';
import { WELCOME_SEEN_KEY, hasSeenWelcome, shouldShowWelcome } from '../../components/agent/welcomeState';
import { onboardingKey } from '../../components/onboardingState';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

/** Layar palsu; hanya mengerti min/max width dan height. */
const viewport = (w: number, h: number) => vi.stubGlobal('matchMedia', (q: string) => ({
  matches: [...q.matchAll(/\((min|max)-(width|height): (\d+)px\)/g)].length > 0
    && [...q.matchAll(/\((min|max)-(width|height): (\d+)px\)/g)].every(([, side, axis, px]) => {
      const size = axis === 'width' ? w : h;
      return side === 'min' ? size >= Number(px) : size <= Number(px);
    }),
  media: q, addEventListener: () => {}, removeEventListener: () => {},
}));

beforeEach(() => {
  localStorage.clear();
  native.value = false;
  viewport(390, 844);
  window.history.replaceState(null, '', '/agapps');
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe('Kapan sambutan tampil', () => {
  it('shows only on a phone that has never been used by a partner', () => {
    expect(shouldShowWelcome()).toBe(true);
    localStorage.setItem(onboardingKey('AGENT'), '1');
    expect(shouldShowWelcome()).toBe(false);
    localStorage.clear();
    localStorage.setItem('sb-abc-auth-token', '{}');
    expect(shouldShowWelcome()).toBe(false);
    localStorage.clear();
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
    expect(shouldShowWelcome()).toBe(false);
  });

  it('leaves wide screens and a phone on its side at the sign-in form', () => {
    viewport(1280, 800);
    expect(shouldShowWelcome()).toBe(false);
    viewport(844, 390);
    expect(shouldShowWelcome()).toBe(false);
  });

  it.each(['/agapps?reset=1', '/agapps?type=signup&token_hash=x', '/agapps#access_token=x', '/agapps?error=access_denied'])(
    'goes straight to the form for an email link (%s)', (url) => {
      window.history.replaceState(null, '', url);
      expect(shouldShowWelcome()).toBe(false);
    });
});

describe('Isi sambutan', () => {
  it('keeps register, sign in and the free calculator one step away on every slide', () => {
    const onLogin = vi.fn();
    const onRegister = vi.fn();
    render(<AgentWelcome lang="ID" onLogin={onLogin} onRegister={onRegister} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Jual asuransi dari HP Anda' })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Layar \d dari 3$/ })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Coba hitung premi dulu' }).getAttribute('href')).toBe('/kalkulator');
    fireEvent.click(screen.getByRole('button', { name: 'Masuk' }));
    expect(onLogin).toHaveBeenCalledTimes(1);
    expect(hasSeenWelcome()).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar jadi mitra' }));
    expect(onRegister).toHaveBeenCalledTimes(1);
  });

  it('hides the website link inside the store app, which has no website pages', () => {
    native.value = true;
    render(<AgentWelcome lang="ID" onLogin={vi.fn()} onRegister={vi.fn()} />);
    expect(screen.queryByRole('link', { name: 'Coba hitung premi dulu' })).toBeNull();
  });

  it('downloads the first picture at once and the other two after it', () => {
    vi.useFakeTimers();
    const { container } = render(<AgentWelcome lang="ID" onLogin={vi.fn()} onRegister={vi.fn()} />);
    const scenes = () => [...container.querySelectorAll('.agp')].map(el => el.getAttribute('src'));
    expect(scenes()).toEqual(['/art/kertas/jual-840.webp']);
    act(() => { vi.advanceTimersByTime(700); });
    expect(scenes()).toEqual(['/art/kertas/jual-840.webp', '/art/kertas/stnk-840.webp', '/art/kertas/komisi-840.webp']);
  });
});

describe('Gambar kertas berlapis', () => {
  it('ships both sizes of every scene, light enough for a slow phone, with a recorded origin', () => {
    const names = [...read('components/agent/ui/PaperScene.tsx').matchAll(/PaperSceneName =\s*([^;]+);/g)][0][1].match(/[a-z]+/g) ?? [];
    expect(names).toHaveLength(9);
    const dir = join(ROOT, 'public/art/kertas');
    expect(readdirSync(dir).sort()).toEqual(names.flatMap(n => [`${n}-1680.webp`, `${n}-840.webp`]).sort());
    for (const n of names) {
      expect(statSync(join(dir, `${n}-840.webp`)).size, n).toBeLessThan(40_000);
      expect(statSync(join(dir, `${n}-1680.webp`)).size, n).toBeLessThan(120_000);
    }
    expect(read('public/art/LICENSE.md')).toContain('scripts/art/kertas/kertas.py');
  });
});
