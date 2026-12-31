// v2.46.0 "Sinar Kaca" — Apps Mitra: warna merek dan mode gelap kembali. Nav bar
// bawah sejak v2.81.0 adalah "Punggung bukit" (agent-nav.css). Kepala Beranda
// sejak v2.75.0 diuji di agentBukit.test.tsx.
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { AgTopBar } from '../../components/agent/ui/shell';
import { glidePath, liftAt, ridgePath, springStep } from '../../components/agent/ui/DockHills';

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

  it('keeps the style order (light, clean, bukit, nav, icons) and brings the theme toggle back', () => {
    const imports = [...portal.matchAll(/import '\.\.\/\.\.\/src\/styles\/([\w-]+)\.css';/g)].map(m => m[1]);
    // v2.73.0: latar bersih; v2.75.0: kepala bukit dan rasa sentuh menutup semuanya.
    // v2.81.0: nav bar bawah punya satu berkas sendiri.
    // v2.80.0: ikon kertas paling akhir, supaya kapsul ubin lama tidak menang.
    expect(imports.slice(-5)).toEqual(['agent-light', 'agent-clean', 'agent-bukit', 'agent-nav', 'agent-icons']);
    expect(portal).toContain('useDarkMode()');
    // v2.76.0: tombol tema pindah ke menu akun; tempatnya di bar atas untuk Pathy.
    // v2.78.0: saklar tema pindah dari laci akun ke Profil.
    expect(portal).toContain('onDarkMode={setDarkMode}');
    expect(read('components/agent/AgentProfile.tsx')).toContain('on={darkMode}');
    expect(portal).not.toContain('applyDarkMode(false)');
    expect(read('components/agent/AgentPinGate.tsx')).not.toContain('applyDarkMode(false)');
  });

  it('scopes the light-only rules to light mode and has its own dark layer', () => {
    // Hero tones, top bar and the light dock never leak into dark mode.
    for (const m of css.matchAll(/^([^\n{]*)data-tone="\w+"\][^{]*\{/gm)) {
      expect(m[1].trim().startsWith('html:not(.dark) .ag-app'), m[0]).toBe(true);
    }
    expect(css).toMatch(/html:not\(\.dark\) \.ag-app \.ag-topbar\[data-hero-stage="true"\]/);
    expect(read('src/styles/agent-nav.css')).toMatch(/html\.dark \.ag-app \.ag-dock-wrap \{[^}]*--dock-front: #1B211E;/);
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

describe('Beranda', () => {
  const home = read('components/agent/AgentHome.tsx');

  it('reads top to bottom: balance, actions, news, today, this month, then the quick menu', () => {
    const order = [
      '<BukitHero', 'className="agb-actions', '{notices}', '<AgentToday', 'className="agb-stats', "aria-label={t('Quick menu', 'Menu cepat')}",
    ].map(x => home.indexOf(x));
    expect(order.every(i => i > 0)).toBe(true);
    expect([...order].sort((x, y) => x - y)).toEqual(order);
    // v2.113.0: produk dan alat hitung pindah ke pintu Jual, jadi tinggal satu menu tanpa tab.
    expect(home).not.toContain('ag-home-tabs');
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

describe('Nav bar bawah "Punggung bukit" (v2.81.0)', () => {
  const css = read('src/styles/agent-nav.css');

  it('hides with translate, only fades under reduced motion, and never leaves invisible buttons tappable', () => {
    expect(read('components/agent/ui/shell.tsx')).toMatch(/useAutoHideNav\(\{ resetKey: activeId, enabled: !expanded \}\)/);
    expect(css).toMatch(/\.ag-dock-wrap\[data-nav-hidden="true"\] \{[^}]*translate:/);
    expect(css).toMatch(/data-nav-hidden="true"\] :is\(button, \.ag-dock\) \{ pointer-events: none; \}/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toMatch(/transition: opacity 0\.12s linear;/);
    expect(reduced).toMatch(/data-nav-hidden="true"\] \{ translate: none; \}/);
  });

  it('is a solid paper bar at the bottom edge, with its own dark sheet and one stylesheet', () => {
    expect(css).toMatch(/\.ag-dock-wrap \{[^}]*bottom: 0;/);
    expect(css).not.toContain('backdrop-filter');
    // Teks menu di atas kertasnya: kontras AA di dua mode.
    for (const [ink, paper] of [['#55605A', '#FFFFFF'], ['#0F4A2A', '#FFFFFF'], ['#A9B5AE', '#1B211E'], ['#C9EC9C', '#1B211E']]) {
      expect(css).toContain(ink);
      expect(contrast(paper, ink)).toBeGreaterThanOrEqual(4.5);
    }
    for (const f of ['glass', 'light', 'clean', 'bukit', 'dna', 'terrace']) {
      expect(read(`src/styles/agent-${f}.css`), f).not.toMatch(/\.ag-dock(__|-wrap|-more|\s|\{)/);
    }
  });

  it('puts the peak under the active menu and lets a spring carry it there', () => {
    const d = ridgePath({ peak: 100, height: 21, spread: 70, shoulder: 33 }, 390, 118);
    expect(d).toContain('100 12'); // puncak: 33 - 21
    expect(d.endsWith('V118H0Z')).toBe(true);
    let at = 40, speed = 0, top = 40;
    for (let i = 0; i < 120; i++) { [at, speed] = springStep(at, speed, 300); top = Math.max(top, at); }
    expect(at).toBeCloseTo(300, 0);
    expect(top).toBeLessThan(332); // sedikit melewati, tidak melambung
  });

  it('glides in one unbroken move and lifts the icons it passes', () => {
    const path = glidePath(40, 0, 350);
    expect(path[0]).toBe(40);
    expect(path.at(-1)).toBe(350);
    expect(path.length).toBeLessThan(48); // paling lama 0,8 detik
    // Tidak ada lompatan: selisih antar gambar berubah pelan.
    const steps = path.slice(1).map((p, i) => p - path[i]);
    expect(Math.max(...steps.slice(1).map((s, i) => Math.abs(s - steps[i])))).toBeLessThan(16);
    // Menu lain ditekan di tengah jalan: lanjut dari titik dan kecepatan yang sama.
    const turn = glidePath(path[8], path[9] - path[8], 40);
    expect(turn[0]).toBe(path[8]);
    expect(turn[1]).toBeGreaterThan(turn[0] - 16);
    expect(turn.at(-1)).toBe(40);
    // Ikon di puncak terangkat penuh, tetangganya diam, yang dilewati naik sebagian.
    expect(liftAt(0, 70)).toBe(1);
    expect(liftAt(78, 70)).toBe(0);
    expect(liftAt(35, 70)).toBeCloseTo(0.5, 5);
    // Angkatan terakhir dari geraknya sama dengan keadaan diam di CSS, jadi tidak ada sentakan.
    expect(css).toMatch(/\[aria-current\] \.ag-dock__icon \{ transform: translateY\(-16px\) scale\(1\.22\);/);
    expect(read('components/agent/ui/DockHills.tsx')).toMatch(/ICON_RISE = 16;\s*const ICON_GROW = 0\.22;\s*const ICON_REST = 0\.74;/);
    expect(css).toMatch(/opacity: 0\.74;/);
  });
});
