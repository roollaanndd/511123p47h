// v2.44.0 — Apps Mitra selalu terang: tidak ada permukaan gelap, hanya teks
// yang boleh gelap. Kartu saldo terpisah dari pita kepala, menu cepat pindah
// ke bawah kartu saldo, dan dock melebar jadi bar kaca saat digulir.
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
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

describe('Apps Mitra selalu terang', () => {
  const portal = read('components/agent/AgentPortal.tsx');
  const css = read('src/styles/agent-light.css');

  it('loads agent-light.css after every other agent stylesheet and forces light mode', () => {
    const imports = [...portal.matchAll(/import '\.\.\/\.\.\/src\/styles\/([\w-]+)\.css';/g)].map(m => m[1]);
    expect(imports[imports.length - 1]).toBe('agent-light');
    expect(portal).toContain('applyDarkMode(false)');
    expect(portal).not.toMatch(/onToggleDark=/);
    expect(read('components/agent/AgentPinGate.tsx')).toContain('applyDarkMode(false)');
  });

  it('paints no dark background in the light layer (only text may be dark)', () => {
    // Every background-ish declaration in agent-light.css uses light colours.
    const decls = [...css.matchAll(/(?:^|[;{\s])(background(?:-color)?|--hc-bg|--sp-head-bg|--agt-band-forest|--spc-primary)\s*:\s*([^;]+);/gm)];
    expect(decls.length).toBeGreaterThan(20);
    for (const [, , value] of decls) {
      for (const hex of value.match(/#[0-9A-Fa-f]{6}\b/g) ?? []) {
        expect(luminance(hex), `${hex} in "${value.trim()}"`).toBeGreaterThan(0.35);
      }
    }
  });

  it('guards the dark Tailwind fills still used by older screens', () => {
    for (const cls of ['.bg-emerald-700', '.bg-brand-700', '.bg-slate-900', '.bg-ds-navy', '.bg-black\\/50', '.bg-slate-950\\/60']) {
      expect(css).toContain(cls);
    }
  });
});

describe('Beranda: menu cepat dan kartu saldo', () => {
  it('places the product/quick-menu grid right under the balance card, before the to-do list', () => {
    const home = read('components/agent/AgentHome.tsx');
    const wallet = home.indexOf('ag-dna-wallet');
    const grid = home.indexOf('ag-dna-grid');
    const todo = home.indexOf("'Perlu ditindak hari ini'");
    expect(wallet).toBeGreaterThan(0);
    expect(grid).toBeGreaterThan(wallet);
    expect(todo).toBeGreaterThan(grid);
    expect(home).toContain("t('Quick menu', 'Menu cepat')");
  });

  it('drops the top pill rail on Beranda only', () => {
    expect(read('components/agent/AgentPortal.tsx')).toContain("menu={activeTab === 'home' ? [] : menu}");
    const props = {
      eyebrow: 'Halo', title: 'Rina', initial: 'R', unreadCount: 0,
      onBellClick: vi.fn(), onAvatarClick: vi.fn(),
      labels: { notifications: 'Notifikasi', profile: 'Akun', menu: 'Menu fitur' },
      activeId: 'home', onSelect: vi.fn(),
    };
    const { container, rerender } = render(<AgTopBar {...props} menu={[]} />);
    expect(container.querySelector('.ag-menu')).toBeNull();
    rerender(<AgTopBar {...props} menu={[{ id: 'clients', label: 'Klien', icon: 'clients' }]} />);
    expect(container.querySelector('.ag-menu')).not.toBeNull();
  });
});
