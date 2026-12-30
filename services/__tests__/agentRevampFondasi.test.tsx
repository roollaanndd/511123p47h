import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, act, cleanup } from '@testing-library/react';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import AppUpdateNotification from '../../components/AppUpdateNotification';

// v2.33.0 — fondasi revamp Apps Mitra, Arah A "Hijau Hutan Premium".
const read = (rel: string) => readFileSync(resolve(process.cwd(), rel), 'utf8');

type Listener = () => void;
function stubServiceWorker(controller: object | null) {
  const listeners: Listener[] = [];
  const sw = {
    controller,
    addEventListener: (type: string, fn: Listener) => { if (type === 'controllerchange') listeners.push(fn); },
    removeEventListener: (_type: string, fn: Listener) => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: sw });
  return { fire: () => listeners.slice().forEach(fn => fn()) };
}

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  // jsdom has no service worker; remove the stub so other tests see none.
  delete (navigator as unknown as { serviceWorker?: unknown }).serviceWorker;
  window.localStorage.clear();
});

describe('Arah A tokens and single style guide', () => {
  it('defines the 14 Direction A colour tokens with the contrast-checked values', () => {
    const css = read('src/styles/agent-terrace.css');
    const tokens: Record<string, string> = {
      'brand-900': '#0E3B22', 'brand-700': '#187038', 'brand-500': '#3E9A5C', 'brand-100': '#E4F1E8',
      leaf: '#7DB843', 'gold-700': '#9A6A12', 'gold-500': '#E0A23A', 'gold-100': '#FCF1DC',
      'ink-900': '#15201A', 'ink-600': '#4B5A52', 'ink-400': '#5E6D65', line: '#E5EAE6',
      canvas: '#F7F8F6', danger: '#C93C3C',
    };
    for (const [name, value] of Object.entries(tokens)) {
      expect(css).toContain(`--ag-${name}: ${value};`);
    }
    expect(css).toContain('--spc-text-3: var(--ag-ink-400);');
    expect(css).toContain('--spc-canvas: var(--ag-canvas);');
    expect(css).toContain('--agt-band-forest: linear-gradient(155deg, var(--ag-brand-900)');
  });

  it('names AGENT_APP_STANDARD.md the only agent style guide and archives the Terrace doc', () => {
    expect(read('docs/design/AGENT_APP_STANDARD.md')).toContain('## 0. Arah A "Hijau Hutan Premium" (v2.33.0)');
    expect(read('docs/design/AGENT_VISUAL_REFRESH.md')).toContain('**Diarsipkan (v2.33.0).**');
  });
});

describe('Beranda shows real numbers only', () => {
  it('drops the Estimasi GWP guess (commission × 8) for real pending commission', () => {
    const home = read('components/agent/AgentHome.tsx');
    expect(home).not.toContain('Estimasi GWP');
    expect(home).not.toContain('monthCommission * 8');
    expect(home).toContain('stats.pendingCommission');
  });

  it('puts the balance in the paper-hill header and the four wallet actions right under it', () => {
    const home = read('components/agent/AgentHome.tsx');
    const head = home.indexOf('<BukitHero');
    const amount = home.indexOf('className="agb-amount');
    const actions = home.indexOf('className="agb-actions');
    const stats = home.indexOf('className="agb-stats');
    expect(head).toBeGreaterThan(-1);
    expect(amount).toBeGreaterThan(head);
    expect(actions).toBeGreaterThan(amount);
    expect(stats).toBeGreaterThan(actions);
    expect(home).not.toContain('/art/heroes/agent-hero.webp');
    expect(home).toContain("target: 'quotes:buy:CAR'");
  });
});

describe('First visit: the sign-in screen stands alone', () => {
  it('does not offer the generic install sheet over the /agapps sign-in form', () => {
    const auth = read('src/app/routes/auth.tsx');
    const entry = auth.slice(auth.indexOf('const AgentEntry'), auth.indexOf('export const AuthEntryRoutes'));
    expect(entry).toContain('<InstallPrompt lang={lang} offerInstall={false} />');
    // Kartu pasang kecil hanya di formulir masuk, bukan di atas layar depan atau pengenalan.
    expect(entry).toContain("const onForm = shown === 'LOGIN' || shown === 'REGISTER';");
    expect(entry).toContain('{onForm && <AgentInstallBanner lang={lang} />}');
  });

  it('install sheet and update notice use no ALL CAPS labels', () => {
    expect(read('components/shared/InstallAppSheet.tsx')).not.toMatch(/\buppercase\b/);
    expect(read('components/InstallPrompt.tsx')).not.toMatch(/\buppercase\b/);
  });

  it('does not announce an update when a first-visit service worker takes control', () => {
    vi.useFakeTimers();
    const sw = stubServiceWorker(null);
    render(<AppUpdateNotification />);
    act(() => { sw.fire(); vi.advanceTimersByTime(100); });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('still announces an update for a page that was already controlled', () => {
    vi.useFakeTimers();
    window.localStorage.setItem('surepath:last-seen-app-version', '0.0.0-test');
    const sw = stubServiceWorker({});
    render(<AppUpdateNotification />);
    act(() => { sw.fire(); vi.advanceTimersByTime(100); });
    expect(screen.getByText('Pembaruan aplikasi tersedia')).toBeTruthy();
  });
});
