// v2.75.0 "Bukit bertingkat": kepala Beranda, Dompet, dan Profil dari kertas
// berlapis, plus satu set bayangan, respons tekan, dan kerangka muat.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { Language } from '../../types';

vi.mock('../../components/agent/AgentPromoBanner', () => ({ default: () => null }));
vi.mock('../../components/agent/AgentToday', () => ({ default: () => null }));
vi.mock('../../components/agent/AgentInstallNudge', () => ({ AgentInstallCard: () => null }));

import AgentHome from '../../components/agent/AgentHome';
import BukitHero, { AgHeroScene, AgHeroStrata, dayPartOf, tierLayers } from '../../components/agent/ui/BukitHero';
import { AgHomeSkeleton, AgProfileSkeleton, AgSegmentedTabs, AgWalletSkeleton, heroAmountSize } from '../../components/agent/ui/kit';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');
const css = read('src/styles/agent-bukit.css');

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const over = (top: Rgb, alpha: number, base: Rgb): Rgb => top.map((v, i) => v * alpha + base[i] * (1 - alpha)) as Rgb;
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const WHITE: Rgb = [255, 255, 255];
const GOLD = rgb('#FFE1A0');

const renderHome = (props: Partial<React.ComponentProps<typeof AgentHome>> = {}) => {
  const onNavigate = vi.fn();
  const view = render(
    <AgentHome
      agent={{}} agentId="agent-1" stats={{ policiesCount: 2, clientsCount: 4, totalCommissionMonth: 1_800_000, pendingCommission: 3_050_190 }}
      recentCommissions={[]} onNavigate={onNavigate} lang={Language.ID} walletBalance={2_752_300} {...props}
    />,
  );
  return { ...view, onNavigate };
};

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); document.head.querySelectorAll('meta[name="theme-color"]').forEach(m => m.remove()); });

describe('Warna di atas langit dan lapisan bukit', () => {
  const skies = [...css.matchAll(/--agb-sky-[12]: (#[0-9A-F]{6})/g)].map(m => m[1]);
  const layer = (n: number) => [...css.matchAll(new RegExp(`data-layer="${n}"\\] \\{ --agb-fill: (#[0-9A-F]{6})`, 'g'))].map(m => m[1]);

  it('keeps white, muted, and gold text readable on every sky (WCAG AA)', () => {
    expect(skies.length).toBe(8);
    for (const sky of skies) {
      const bg = rgb(sky);
      expect(contrast(WHITE, bg), sky).toBeGreaterThanOrEqual(7);
      expect(contrast(over(WHITE, 0.82, bg), bg), `${sky} teks pendamping`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(GOLD, over([0, 0, 0], 0.18, bg)), `${sky} emas`).toBeGreaterThanOrEqual(4.5);
      const pill = over(WHITE, 0.14, bg);
      for (const ink of [WHITE, GOLD, rgb('#D9F2B4')]) expect(contrast(ink, pill), `${sky} pil`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('keeps each hill layer readable, including the small line under the label', () => {
    for (const n of [1, 2]) {
      const fills = layer(n);
      expect(fills.length).toBe(3); // siang, malam, mode gelap
      for (const fill of fills) {
        expect(contrast(over(WHITE, 0.95, rgb(fill)), rgb(fill)), fill).toBeGreaterThanOrEqual(4.5);
        if (n <= 2) expect(contrast(GOLD, rgb(fill)), `${fill} emas`).toBeGreaterThanOrEqual(4.5);
      }
    }
    for (const fill of layer(3)) expect(contrast(over(rgb('#0B3A20'), 0.95, rgb(fill)), rgb(fill)), fill).toBeGreaterThanOrEqual(4.5);
  });

  it('gives the withdraw button strong contrast', () => {
    expect(contrast(rgb('#0B3A20'), rgb('#C5E88F'))).toBeGreaterThanOrEqual(7);
    expect(css).toMatch(/\.agb-cta \{[^}]*color: #0B3A20;\s*background: #C5E88F;/);
  });
});

describe('Kepala bukit', () => {
  it('uses one day-part rule for the greeting and the sky', () => {
    expect([0, 3, 4, 10, 11, 14, 15, 17, 18, 23].map(dayPartOf)).toEqual([
      'malam', 'malam', 'pagi', 'pagi', 'siang', 'siang', 'sore', 'sore', 'malam', 'malam',
    ]);
    expect(read('components/agent/AgentPortal.tsx')).toContain('}[dayPart];');
  });

  it('marks the app and the phone status bar while the header is on screen, and cleans up after', () => {
    const app = document.createElement('div');
    app.className = 'ag-app';
    app.dataset.screen = 'home';
    document.body.append(app);
    const meta = Object.assign(document.createElement('meta'), { name: 'theme-color', content: '#FFFFFF' });
    document.head.append(meta);
    const view = render(<BukitHero part="siang"><p>isi</p></BukitHero>);
    expect(app.dataset.hero).toBe('siang');
    expect(meta.content.toUpperCase()).toBe('#0F4A2B');
    view.unmount();
    expect(app.dataset.hero).toBeUndefined();
    expect(meta.content).toBe('#FFFFFF');
    app.remove();
  });

  it('lets the sun rise once: not again when the content replaces its skeleton', () => {
    const { container, rerender } = render(<div key="a"><AgHeroScene part="siang" /></div>);
    expect(container.querySelector('.agb-scene')?.hasAttribute('data-still')).toBe(false);
    rerender(<div key="b"><AgHeroScene part="siang" /></div>);
    expect(container.querySelector('.agb-scene')?.getAttribute('data-still')).toBe('true');
    cleanup();
    const later = render(<AgHeroScene part="siang" />);
    expect(later.container.querySelector('.agb-scene')?.hasAttribute('data-still')).toBe(false);
  });

  it('drives: the world passes the car, and stops when nobody can see it', () => {
    let seen: ((e: { isIntersecting: boolean }[]) => void) | undefined;
    vi.stubGlobal('IntersectionObserver', class { constructor(cb: typeof seen) { seen = cb; } observe() {} disconnect() {} });
    const { container } = render(<AgHeroScene part="malam" />);
    const scene = container.querySelector<HTMLElement>('.agb-scene')!;
    expect([...scene.querySelectorAll('.agb-lane')].map(l => l.getAttribute('data-lane'))).toEqual(['jauh', 'tengah', 'dekat', 'jalan']);
    expect(scene.querySelectorAll('.agb-car__wheel')).toHaveLength(2);
    expect(scene.getAttribute('aria-hidden')).toBe('true');
    expect(scene.style.getPropertyValue('--agb-t')).toMatch(/^-\d+(\.\d{1,2})?s$/);
    seen!([{ isIntersecting: false }]);
    expect(scene.hasAttribute('data-paused')).toBe(true);
    seen!([{ isIntersecting: true }]);
    expect(scene.hasAttribute('data-paused')).toBe(false);
    vi.unstubAllGlobals();
    expect(css).toMatch(/data-paused\][^{]*\.agb-lane[^{]*\{ animation-play-state: paused; \}/);
    const calm = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(calm).toMatch(/\.agb-lane,\s*\.ag-app \.agb-car,\s*\.ag-app \.agb-car > \*,/);
  });

  it('rolls the wheels at road speed, and gives nearer layers more speed', () => {
    const seconds = (lane: string) => Number(css.match(new RegExp(`data-lane="${lane}"\\][^}]*animation-duration: (\\d+)s`))![1]);
    const [jauh, tengah, dekat, jalan] = ['jauh', 'tengah', 'dekat', 'jalan'].map(seconds);
    expect(jauh).toBeGreaterThan(tengah);
    expect(tengah).toBeGreaterThan(dekat);
    expect(dekat).toBeGreaterThan(jalan);
    const spin = Number(css.match(/agb-putar (\d+)ms/)![1]) / 1000;
    const around = 2 * Math.PI * 0.155 * 46; // jari-jari ban di melaju.py
    expect(around / spin).toBeCloseTo(756 / jalan, 0);
  });

  it('adds one shield layer per tier, never more than three', () => {
    expect(tierLayers(null)).toBe(1);
    expect(tierLayers({ rank: 1, is_default: true })).toBe(1);
    // v2.78.0: admin mengurutkan dari 0, jadi Mitra Bintang (1) sudah dua lapis.
    expect(tierLayers({ rank: 0, is_default: true })).toBe(1);
    expect(tierLayers({ rank: 1, is_default: false })).toBe(2);
    expect(tierLayers({ rank: 2, is_default: false })).toBe(3);
    expect(tierLayers({ rank: 3, is_default: false })).toBe(3);
    expect(tierLayers({ rank: 7, is_default: false })).toBe(3);
    expect(tierLayers({ rank: 5, is_default: true })).toBe(1);
  });

  it('names every amount for screen readers and hides the scenery', () => {
    const { container } = render(<AgHeroStrata label="Rincian" items={[{ id: 'a', label: 'Menunggu', hint: '2 komisi', value: 'Rp 1', waiting: true }]} />);
    expect(container.querySelector('dt')?.textContent).toBe('Menunggu2 komisi');
    expect(container.querySelector('dd')?.getAttribute('data-waiting')).toBe('true');
    for (const el of container.querySelectorAll('img, svg')) expect(el.getAttribute('aria-hidden')).toBe('true');
  });

  it('ships light art: every file is present and small', () => {
    const dir = join(ROOT, 'public/art/bukit');
    expect(readdirSync(dir).sort()).toEqual([
      'bukit-1170.webp', 'bukit-780.webp', 'bulan.webp', 'koin.webp', 'lencana-1.webp', 'lencana-2.webp', 'lencana-3.webp', 'matahari.webp',
    ]);
    for (const f of readdirSync(dir)) expect(statSync(join(dir, f)).size, f).toBeLessThan(20_000);
    expect(read('public/art/LICENSE.md')).toContain('bukit/');
    const road = join(ROOT, 'public/art/melaju');
    expect(readdirSync(road).sort()).toEqual(['dekat.webp', 'jalan.webp', 'jauh.webp', 'mobil.webp', 'roda.webp', 'tengah.webp']);
    for (const f of readdirSync(road)) expect(statSync(join(road, f)).size, f).toBeLessThan(45_000);
    expect(read('public/art/LICENSE.md')).toContain('melaju/');
  });
});

describe('Beranda', () => {
  it('ends with the owner and the issuer of the policies, right above the nav bar', () => {
    const { container } = renderHome();
    const end = container.querySelector('.agb-end')!;
    expect(end.textContent).toContain(`© ${new Date().getFullYear()} PT Ruang Proteksi Indonesia`);
    expect(end.textContent).toContain('Polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK.');
    expect(container.querySelector('.ag-home')?.lastElementChild).toBe(end);
    expect(css).toMatch(/\.ag-app\[data-screen="home"\] > main \{ padding-bottom: 0; \}/);
  });

  it('leads with the balance and has one solid primary action', () => {
    const { container, onNavigate } = renderHome();
    expect(screen.getByRole('region', { name: 'Saldo komisi' }).textContent).toContain('2.752.300');
    expect(container.querySelectorAll('[data-primary="true"]').length).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Jual polis' }));
    expect(onNavigate).toHaveBeenCalledWith('quotes:buy:CAR');
    fireEvent.click(screen.getByRole('button', { name: /3\.050\.190 menunggu cair/ }));
    expect(onNavigate).toHaveBeenCalledWith('commission');
  });

  it('welcomes a new partner at zero with a sentence instead of an empty pending line', () => {
    renderHome({ walletBalance: 0, stats: { policiesCount: 0, clientsCount: 0, totalCommissionMonth: 0, pendingCommission: 0 }, notices: <p>langkah pertama</p> });
    expect(screen.getByText('Komisi masuk setelah klien membayar')).toBeTruthy();
    expect(screen.getByText('langkah pertama')).toBeTruthy();
    expect(screen.queryByText(/menunggu cair/)).toBeNull();
  });

  it('hides every amount with one tap, and remembers it', () => {
    const first = renderHome();
    fireEvent.click(screen.getByRole('button', { name: 'Sembunyikan saldo' }));
    expect(first.container.textContent).not.toMatch(/2\.752\.300|3\.050\.190|1,8/);
    cleanup();
    const again = renderHome();
    expect(again.container.textContent).not.toContain('2.752.300');
  });

  it('shrinks very large balances so they stay on one line', () => {
    expect([0, 2_752_300, 999_999_999].map(heroAmountSize)).toEqual(['l', 'l', 'l']);
    expect(heroAmountSize(12_345_678_901)).toBe('m');
    expect(heroAmountSize(123_456_789_012)).toBe('s');
    expect(heroAmountSize(Number.NaN)).toBe('l');
  });
});

describe('Satu rasa sentuh', () => {
  it('has three elevations and no blur on cards or on the header', () => {
    expect([...new Set(css.match(/--agk-e\d(?=:)/g))]).toEqual(['--agk-e1', '--agk-e2', '--agk-e3']);
    const blurs = [...css.matchAll(/backdrop-filter:\s*([^;]+);/g)].map(m => m[1]);
    expect(new Set(blurs)).toEqual(new Set(['none']));
  });

  it('presses fast and springs back, and stands still under reduced motion', () => {
    expect(css).toMatch(/\.ag-press:active:not\(:disabled\) \{\s*transform: scale\(0\.96\);\s*transition-duration: 90ms;/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    for (const part of ['.agb-scene__orb', '.ag-skel::after', '.agb-action:active .agb-action__icon']) expect(reduced).toContain(part);
    expect(read('src/styles/agent-glass.css')).toContain('.ag-press:active, .ag-glass--press:active { transform: none !important; }');
  });

  it('shimmers with transform only', () => {
    expect(css).toMatch(/@keyframes agk-sweep \{ to \{ transform: translateX\(100%\); \} \}/);
    expect(css).toMatch(/\.ag-skel \{[^}]*animation: none;/);
  });

  it('keeps tab semantics on the segmented control', () => {
    const onChange = vi.fn();
    render(<AgSegmentedTabs variant="bar" options={[{ id: 'a', label: 'Satu', count: 2 }, { id: 'b', label: 'Dua' }]} value="a" onChange={onChange} />);
    expect(screen.getByRole('tab', { name: /Satu/ }).getAttribute('aria-selected')).toBe('true');
    fireEvent.click(screen.getByRole('tab', { name: 'Dua' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('Kerangka muat', () => {
  it.each([
    ['Beranda', <AgHomeSkeleton key="h" label="Memuat" />],
    ['Dompet', <AgWalletSkeleton key="w" label="Memuat" layers={['Menunggu klien membayar', 'Sedang dicairkan', 'Total komisi masuk']} />],
    ['Profil', <AgProfileSkeleton key="p" label="Memuat" />],
  ])('%s shows its real header at once, so nothing jumps when data arrives', (_name, el) => {
    const { container } = render(el);
    expect(screen.getByRole('status', { name: 'Memuat' })).toBeTruthy();
    expect(container.querySelector('.agb-hero')).toBeTruthy();
    expect(container.querySelectorAll('.ag-skel').length).toBeGreaterThan(4);
  });
});

describe('Kartu Foto STNK', () => {
  const card = read('components/agent/ui/StnkScanHero.tsx');

  it('opens the camera from the whole frame, not only from the small button', () => {
    expect(card).toMatch(/<button type="button" onClick=\{openCamera\} aria-label="Buka kamera untuk memotret STNK"(?: data-coach="stnk-camera")? className="aqq-scan aqq-scan--tap ag-press">/);
    expect(card).toContain('Ketuk untuk memotret STNK');
    // Kartu yang sama membuka Hitung cepat dan Jual polis.
    for (const f of ['quick/AgentQuickQuote.tsx', 'VehicleUnderwritingWizard.tsx']) expect(read(`components/agent/${f}`)).toContain('<StnkScanHero');
  });

  it('is the shiny green card again, with readable text on every part of it', () => {
    expect(read('src/styles/agent-clean.css')).not.toContain('.aqq-');
    const greens = [...css.slice(css.indexOf('.ag-app .aqq-hero {'), css.indexOf('.ag-app .aqq-hero__eyebrow')).matchAll(/#[0-9A-F]{6}(?= \d)/g)].map(m => m[0]);
    expect(greens).toEqual(['#0A2E1B', '#0E3B22', '#17582F', '#1E6B39']);
    for (const g of greens) {
      expect(contrast(over(WHITE, 0.86, rgb(g)), rgb(g)), g).toBeGreaterThanOrEqual(4.5);
      expect(contrast(WHITE, over(WHITE, 0.14, rgb(g))), `${g} galeri`).toBeGreaterThanOrEqual(4.5);
    }
    // Kilau daun di pojok kanan atas ikut dihitung.
    expect(contrast(rgb('#D9F2B4'), over(rgb('#A6D94F'), 0.34, rgb('#0A2E1B')))).toBeGreaterThanOrEqual(4.5);
    for (const lime of ['#EAF8CF', '#C5E88F', '#9FD15A']) expect(contrast(rgb('#0B3A20'), rgb(lime)), lime).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Warna peringatan', () => {
  it('keeps warning and danger text readable on their own chips', () => {
    expect(css).toContain('--spc-warning: #8F5600;');
    expect(contrast(rgb('#8F5600'), rgb('#FFF4E0'))).toBeGreaterThanOrEqual(4.5);
    expect(css).toContain('--ds-red: #BE2F2F;');
    expect(contrast(rgb('#BE2F2F'), rgb('#F5F5F5'))).toBeGreaterThanOrEqual(4.5);
    expect(contrast(WHITE, rgb('#BE2F2F'))).toBeGreaterThanOrEqual(4.5);
    expect(css).toMatch(/\.text-slate-400[^{]*\{ color: #666A68; \}/);
    for (const bg of ['#FFFFFF', '#F5F5F5', '#F2F2F2']) expect(contrast(rgb('#666A68'), rgb(bg)), bg).toBeGreaterThanOrEqual(4.5);
  });
});

describe('Hanya tampilan', () => {
  it('keeps the header free of data access, storage, and raw HTML', () => {
    const hero = read('components/agent/ui/BukitHero.tsx');
    expect(hero).not.toMatch(/supabase|fetch\(|localStorage|sessionStorage|dangerouslySetInnerHTML|innerHTML|eval\(/);
  });
});
