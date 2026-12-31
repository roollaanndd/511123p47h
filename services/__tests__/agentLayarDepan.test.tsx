// v2.102.0: layar depan Apps Mitra berfoto, dan formulir yang naik di atasnya.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type React from 'react';
import { Language } from '../../types';

const log = vi.hoisted(() => ({ noteSignup: vi.fn() }));
vi.mock('../signupLog', async (asli) => ({ ...(await asli<typeof import('../signupLog')>()), noteSignup: log.noteSignup }));
vi.mock('../supabaseService', () => ({
  supabase: { auth: {
    getSession: vi.fn().mockResolvedValue({ data: { session: null } }),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
  } },
}));
vi.mock('../db', () => ({ callPublicGateway: vi.fn(), callGateway: vi.fn(), supabase: { auth: {} } }));

import AgentCover, { type AgentCoverProps } from '../../components/agent/AgentCover';
import { cameraFor, PartnerStageHost } from '../../components/agent/auth/PartnerStage';
import { PartnerLogin } from '../../components/agent/auth/PartnerViews';
import { STAGE_PHOTO } from '../../components/agent/auth/stagePhoto';
import { holdSignup, rememberPartner } from '../../components/agent/auth/partnerDevice';
import { shouldShowCover, shouldShowWelcome, WELCOME_SEEN_KEY } from '../../components/agent/welcomeState';
import { AuthEntryRoutes } from '../../src/app/routes/auth';

const ROOT = join(__dirname, '..', '..');

/** Layar palsu; hanya mengerti min/max width dan height. */
const viewport = (w: number, h: number) => vi.stubGlobal('matchMedia', (q: string) => {
  const rules = [...q.matchAll(/\((min|max)-(width|height): (\d+)px\)/g)];
  return {
    matches: rules.length > 0 && rules.every(([, side, axis, px]) => {
      const size = axis === 'width' ? w : h;
      return side === 'min' ? size >= Number(px) : size <= Number(px);
    }),
    media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
  };
});

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  viewport(390, 844);
  window.history.replaceState(null, '', '/agapps');
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const cover = (over: Partial<AgentCoverProps> = {}) => {
  const p: AgentCoverProps = { lang: Language.ID, isNew: false, onLogin: vi.fn(), onRegister: vi.fn(), onIntro: vi.fn(), ...over };
  const view = render(<PartnerStageHost start="cover"><AgentCover {...p} /></PartnerStageHost>);
  return { p, ...view };
};
const names = () => screen.getAllByRole('button').map(b => b.textContent);

describe('Kapan layar depan tampil', () => {
  it('greets every upright phone, and leaves wide screens at the form', () => {
    expect(shouldShowCover()).toBe(true);
    localStorage.setItem(WELCOME_SEEN_KEY, '1');
    rememberPartner({ name: 'Rina', email: 'rina@contoh.id' });
    expect(shouldShowCover()).toBe(true);
    expect(shouldShowWelcome()).toBe(false);
    viewport(1280, 800);
    expect(shouldShowCover()).toBe(false);
    viewport(844, 390);
    expect(shouldShowCover()).toBe(false);
  });

  it('never stands between a partner and a code, an email link or a saved session', () => {
    holdSignup('rina@contoh.id');
    expect(shouldShowCover()).toBe(false);
    localStorage.clear();
    localStorage.setItem('sb-abc-auth-token', '{}');
    expect(shouldShowCover()).toBe(false);
    localStorage.clear();
    for (const url of ['/agapps?reset=1', '/agapps?type=signup&token_hash=x', '/agapps#access_token=x', '/agapps?error=access_denied']) {
      window.history.replaceState(null, '', url);
      expect(shouldShowCover(), url).toBe(false);
    }
  });
});

describe('Isi layar depan', () => {
  it('puts registration first on a new phone and offers the introduction', () => {
    const { p } = cover({ isNew: true });
    expect(screen.getByRole('heading', { level: 1, name: 'Jualan asuransi, cukup dari HP' })).toBeTruthy();
    expect(names()).toEqual(['Cara kerjanya', 'Daftar jadi mitra', 'Masuk']);
    fireEvent.click(screen.getByRole('button', { name: 'Cara kerjanya' }));
    expect(p.onIntro).toHaveBeenCalledTimes(1);
  });

  it('puts signing in first on a phone that was used before', () => {
    cover();
    expect(names()).toEqual(['Masuk', 'Daftar jadi mitra']);
  });

  it('greets the partner it remembers, by first name only', () => {
    vi.useFakeTimers({ now: new Date(2026, 11, 30, 19, 0) });
    rememberPartner({ name: 'Rina Saputri', email: 'rina@contoh.id' });
    const { container } = cover();
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Selamat malam, Rina');
    expect(names()).toEqual(['Masuk']);
    expect(container.textContent).not.toMatch(/@|Saputri/);
    expect(container.querySelector('.pa-host')?.hasAttribute('data-night')).toBe(true);
  });

  it('opens the form once, right after the lights blink', () => {
    vi.useFakeTimers();
    const { p, container } = cover();
    const button = screen.getByRole('button', { name: 'Masuk' });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('button', { name: 'Daftar jadi mitra' }));
    expect(container.querySelector('.pa-stage__light')?.getAttribute('data-lamp')).toBe('unlock');
    act(() => { vi.advanceTimersByTime(400); });
    expect(p.onLogin).toHaveBeenCalledTimes(1);
    expect(p.onRegister).not.toHaveBeenCalled();
  });

  it('keeps the sign-up log counting as before: new phones only after they choose', () => {
    cover({ isNew: true });
    expect(log.noteSignup).not.toHaveBeenCalled();
    cleanup();
    cover();
    expect(log.noteSignup.mock.calls).toEqual([['open']]);
  });
});

describe('Dari layar depan ke formulir', () => {
  const route = (loginError: string | null = null) => {
    const props = { pathname: '/agapps', lang: Language.ID, currentUser: null, loginError, onAuthSuccess: vi.fn(), onDismissLoginError: vi.fn(), onNeedsRoleSelection: vi.fn() };
    return render(<AuthEntryRoutes {...props as unknown as React.ComponentProps<typeof AuthEntryRoutes>} />);
  };

  it('raises the form over the same photo', async () => {
    const { container } = route();
    fireEvent.click(await screen.findByRole('button', { name: 'Masuk' }, { timeout: 8000 }));
    expect(await screen.findByLabelText('Alamat email', undefined, { timeout: 8000 })).toBeTruthy();
    expect(screen.queryByTestId('agent-cover')).toBeNull();
    expect(container.querySelectorAll('.pa-stage')).toHaveLength(1);
    expect(container.querySelector('.pa-host')?.getAttribute('data-pose')).toBe('sheet');
  }, 20_000);

  it('goes straight to the form when signing in just failed', async () => {
    route('Akun ini belum aktif.');
    expect((await screen.findByRole('alert', undefined, { timeout: 8000 })).textContent).toContain('Akun ini belum aktif.');
    expect(screen.queryByTestId('agent-cover')).toBeNull();
  }, 20_000);
});

describe('Lampu dan kamera', () => {
  const props = {
    lang: Language.ID, t: (_en: string, id: string) => id, loading: false, error: null as string | null, email: '', password: '', account: null, corporate: false,
    onEmail: vi.fn(), onPassword: vi.fn(), onSwitch: vi.fn(), onSubmit: vi.fn(), onForgot: vi.fn(), onEmailCode: vi.fn(), onRegister: vi.fn(),
  };
  const lamp = (c: HTMLElement) => c.querySelector('.pa-stage__light')?.getAttribute('data-lamp');

  it('waits with the partner and blinks amber when refused, always with the reason in words', () => {
    const { container, rerender } = render(<PartnerLogin {...props} />);
    expect(lamp(container)).toBe('hello');
    rerender(<PartnerLogin {...props} loading />);
    expect(lamp(container)).toBe('busy');
    rerender(<PartnerLogin {...props} error="Email atau kata sandi tidak cocok." />);
    expect(lamp(container)).toBe('bad');
    expect(screen.getByRole('alert').textContent).toContain('tidak cocok');
    expect(container.querySelector('.pa-stage')?.getAttribute('aria-hidden')).toBe('true');
  });

  it.each([[320, 568, 136], [360, 640, 136], [360, 800, 232], [390, 844, 278], [390, 844, 416], [430, 932, 366], [768, 1024, 416]])(
    'fills %ix%i and keeps the car between the logo row and the sheet (%i)', (w, h, band) => {
      const { zoom, x, y } = cameraFor(band, w, h);
      const photoH = Math.max(h, w * (1871 / 1500));
      const photoW = photoH * (1500 / 1871);
      const left = Math.min(0, Math.max(w - photoW, w / 2 - 0.55 * photoW)) - 0.55 * photoW * (zoom - 1) + x;
      expect(left).toBeLessThanOrEqual(0.5);
      expect(left + photoW * zoom).toBeGreaterThanOrEqual(w - 0.5);
      expect(y).toBeLessThanOrEqual(0);
      const roof = y + photoH * 0.41 * zoom;
      const wheels = y + photoH * 0.57 * zoom;
      expect(roof).toBeGreaterThanOrEqual(40);
      expect(wheels).toBeLessThanOrEqual(band + 12);
      // Kedua sisi mobilnya ada di layar.
      expect(left + photoW * 0.535 * zoom).toBeGreaterThan(0);
      expect(left + photoW * 0.775 * zoom).toBeLessThanOrEqual(w);
    });
});

describe('Fotonya', () => {
  it('ships light enough for mobile data, with its origin recorded', () => {
    const files = STAGE_PHOTO.srcSet.split(', ').map(s => s.split(' ')[0]);
    const licence = readFileSync(join(ROOT, 'public/art/LICENSE.md'), 'utf8');
    for (const f of files) {
      const path = join(ROOT, 'public', f);
      expect(existsSync(path), f).toBe(true);
      expect(statSync(path).size, f).toBeLessThan(130_000);
      expect(licence).toContain(f.replace('/art/', ''));
    }
    expect(licence).toContain('owC6qAyw80c');
  });
});
