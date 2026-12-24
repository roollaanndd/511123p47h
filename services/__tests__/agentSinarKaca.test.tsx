// v2.46.0 "Sinar Kaca" — Apps Mitra: warna merek dan mode gelap kembali,
// Beranda seperti aplikasi dompet (latar gradasi bermotif, kartu saldo kaca
// hijau dengan aksi di dalamnya, lembar bersudut bulat dengan tab pil), dan
// dock bawah gaya iPhone yang turun saat digulir ke bawah.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AgTopBar } from '../../components/agent/ui/shell';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

/** Relative luminance (WCAG) of a #RRGGBB colour. */
const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** Saturation of a #RRGGBB colour, 0..1 (max-min of the channels). */
const chroma = (hex: string) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
  return Math.max(...c) - Math.min(...c);
};

describe('Apps Mitra: mode terang dan gelap', () => {
  const portal = read('components/agent/AgentPortal.tsx');
  const css = read('src/styles/agent-light.css');

  it('loads agent-clean.css last, right after agent-light.css, and brings the theme toggle back', () => {
    const imports = [...portal.matchAll(/import '\.\.\/\.\.\/src\/styles\/([\w-]+)\.css';/g)].map(m => m[1]);
    // v2.73.0: latar bersih menutup semuanya; agent-light tepat sebelumnya.
    expect(imports.slice(-2)).toEqual(['agent-light', 'agent-clean']);
    expect(portal).toContain('useDarkMode()');
    expect(portal).toMatch(/onToggleDark=\{\(\) => setDarkMode\(!darkMode\)\}/);
    expect(portal).not.toContain('applyDarkMode(false)');
    expect(read('components/agent/AgentPinGate.tsx')).not.toContain('applyDarkMode(false)');
  });

  it('scopes the light-only rules to light mode and has its own dark layer', () => {
    // Hero tones, top bar and the light dock never leak into dark mode.
    for (const m of css.matchAll(/^([^\n{]*)data-tone="\w+"\][^{]*\{/gm)) {
      expect(m[1].trim().startsWith('html:not(.dark) .ag-app'), m[0]).toBe(true);
    }
    expect(css).toMatch(/html:not\(\.dark\) \.ag-app \.ag-topbar\[data-hero-stage="true"\]/);
    expect(css).toContain('html.dark .ag-app .ag-home {');
    expect(css).toMatch(/html\.dark \.ag-app \.ag-dock-wrap \.ag-dock,/);
  });

  it('keeps the brand colour and card character on screen heroes (light mode)', () => {
    const heroes = [...css.matchAll(/data-tone="(\w+)"\][^{]*\{\s*--hc-bg:\s*([^;]+);\s*--hc-text:\s*([^;]+);/g)];
    expect(heroes.map(m => m[1])).toEqual(expect.arrayContaining(['forest', 'night', 'jade', 'plum', 'sun', 'clay']));
    for (const [, tone, bg, text] of heroes) {
      const stops = bg.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
      const last = stops[stops.length - 1];
      expect(chroma(last), `${tone} hero is too pale`).toBeGreaterThan(0.25);
      const ink = text.trim().startsWith('#') ? text.trim() : '#0E3B22';
      expect(contrast(last, ink), `${tone} hero text contrast`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Beranda "Sinar Kaca"', () => {
  const css = read('src/styles/agent-light.css');
  const home = read('components/agent/AgentHome.tsx');

  it('lays out wallet card, then a rounded sheet holding the pill tabs, grid and the rest', () => {
    const wallet = home.indexOf('ag-dna-wallet');
    const sheet = home.indexOf('className="ag-home-sheet"');
    const tabs = home.indexOf('className="ag-home-tabs"');
    const grid = home.indexOf('ag-dna-grid');
    const todo = home.indexOf("'Perlu ditindak hari ini'");
    expect(home).toContain('<div className="ag-home pb-6 pt-1">');
    expect(wallet).toBeGreaterThan(0);
    expect(sheet).toBeGreaterThan(wallet);
    expect(grid).toBeGreaterThan(sheet);
    expect(tabs).toBeGreaterThan(grid);
    expect(todo).toBeGreaterThan(grid);
    expect(home).toContain("t('Quick menu', 'Menu cepat')");
    expect(css).toMatch(/\.ag-home-sheet \{[^}]*border-radius: 30px 30px 0 0;/);
    // Looser rhythm than the old 24px stack.
    expect(css).toMatch(/\.ag-home-sheet > \* \+ \* \{ margin-top: 2\.25rem; \}/);
  });

  it('gives the balance card glossy glass with white text that stays readable', () => {
    const cards = [...css.matchAll(/ag-hero\.ag-dna-wallet \{\s*(?:color: #fff;\s*)?(?:border-radius: \d+px;\s*)?background:([^;]+);/g)];
    expect(cards.length).toBe(2); // light + dark
    for (const [, bg] of cards) {
      const base = bg.slice(bg.lastIndexOf('linear-gradient'));
      const stops = base.match(/#[0-9A-Fa-f]{6}\b/g) ?? [];
      expect(stops.length).toBeGreaterThanOrEqual(3);
      for (const hex of stops) expect(contrast(hex, '#FFFFFF'), hex).toBeGreaterThanOrEqual(4.5);
    }
    expect(css).toMatch(/ag-dna-wallet \{[^}]*backdrop-filter: blur\(18px\)/);
    expect(css).toMatch(/ag-dna-wallet::before \{[^}]*linear-gradient\(180deg, rgba\(255, 255, 255, 0\.20\)/);
    // Baki aksi di dalam kartu: kaca buram gaya iPhone, sama dengan dock.
    expect(css).toMatch(/\.ag-home \.ag-dna-actions \{[^}]*backdrop-filter: blur\(20px\) saturate\(180%\)/);
  });

  it('has no top pill rail anywhere (v2.47.0 Rapi penuh)', () => {
    const portal = read('components/agent/AgentPortal.tsx');
    expect(portal).not.toContain('menu={activeTab');
    expect(read('components/agent/ui/shell.tsx')).not.toContain('ag-menu');
    const props = {
      eyebrow: 'Halo', title: 'Rina', initial: 'R', unreadCount: 0,
      onBellClick: vi.fn(), onAvatarClick: vi.fn(),
      labels: { notifications: 'Notifikasi', profile: 'Akun' },
    };
    render(<AgTopBar {...props} />);
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(screen.getByRole('button', { name: 'Akun' })).toBeTruthy();
  });
});

describe('Dock gaya iPhone', () => {
  it('hides with translate, blurs the content around it once scrolled, and only fades under reduced motion', () => {
    const css = read('src/styles/agent-light.css');
    const shell = read('components/agent/ui/shell.tsx');
    expect(shell).toMatch(/useAutoHideNav\(\{ resetKey: activeId, enabled: !expanded \}\)/);
    expect(css).toMatch(/\.ag-dock-wrap\[data-nav-hidden="true"\] \{[^}]*translate:/);
    expect(css).toMatch(/\.ag-dock-wrap\[data-scrolled="true"\]::before \{[^}]*backdrop-filter: blur\(10px\)/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/transition: opacity 0\.12s linear;/);
    expect(reduced).toMatch(/data-nav-hidden="true"\] \{ translate: none; \}/);
    expect(css).not.toContain('data-wide');
  });
});
