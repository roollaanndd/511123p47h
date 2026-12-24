// Kristal v2.62.0: satu set ikon untuk Agent App, Admin, Portal B2B dan Portal
// Asuransi (docs/DESIGN_SYSTEM.md §17.3, docs/ICON_SYSTEM_AUDIT.md).
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';

vi.mock('../portalIcons', () => ({
  getPortalIconMap: vi.fn(async () => ({})),
  subscribePortalIcons: (listener: (icons: Record<string, string>) => void) => { listener({}); return () => {}; },
}));

import { GLASS_ICONS, KRISTAL_DRAW } from '../../components/shared/glass/GlassIcons';
import { KRISTAL_BY_ID, KristalIcon, KristalTile, kristalNameFor } from '../../components/shared/glass/KristalIcon';
import { LINE_ICON, LineIcon } from '../../components/shared/iconStyle';
import AgIcon, { AG_ICON_MANAGED_ID, AG_KRISTAL } from '../../components/agent/ui/AgIcon';
import ManagedPortalIcon from '../../components/shared/ManagedPortalIcon';

const root = path.resolve(__dirname, '../..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

afterEach(() => cleanup());

/** ID Icon Manager dibaca dari sumbernya, supaya ID baru tidak lolos tanpa ikon. */
const iconManagerIds = [...read('components/admin/PortalIconManager.tsx')
  .slice(0, read('components/admin/PortalIconManager.tsx').indexOf('] as const'))
  .matchAll(/\{ id: '([a-z_]+)', label:/g)].map((m) => m[1]);

describe('cakupan ikon Kristal', () => {
  it('setiap ID Icon Manager punya gambar Kristal', () => {
    expect(iconManagerIds.length).toBeGreaterThanOrEqual(48);
    const missing = iconManagerIds.filter((id) => !kristalNameFor(id));
    expect(missing).toEqual([]);
  });

  it('setiap id menu Admin (LINE_ICON) dan setiap ikon modul Agent App memakai Kristal', () => {
    expect(Object.keys(LINE_ICON).filter((id) => !kristalNameFor(id))).toEqual([]);
    expect(Object.keys(AG_ICON_MANAGED_ID).filter((name) => !AG_KRISTAL[name as keyof typeof AG_KRISTAL])).toEqual([]);
  });

  it('setiap pemetaan menunjuk ke gambar yang benar-benar ada', () => {
    const names = new Set(Object.keys(KRISTAL_DRAW));
    expect(Object.values(KRISTAL_BY_ID).filter((n) => !names.has(n))).toEqual([]);
    expect(Object.values(AG_KRISTAL).filter((n) => !names.has(n as string))).toEqual([]);
  });

  it('gambar baru mengikuti aturan keluarga: grid 24, satu warna, ada faset', () => {
    for (const [name, Icon] of Object.entries(GLASS_ICONS)) {
      const { container, unmount } = render(<Icon size={20} />);
      const svg = container.querySelector('svg')!;
      expect(svg.getAttribute('viewBox'), name).toBe('0 0 24 24');
      expect(svg.getAttribute('stroke'), name).toBe('currentColor');
      expect(container.querySelector('[fill-opacity]'), `${name} tanpa faset`).not.toBeNull();
      // Satu warna: tidak ada warna tertulis selain currentColor.
      expect(container.innerHTML, name).not.toMatch(/(?:fill|stroke)="#/);
      unmount();
    }
  });
});

describe('pemakaian di portal', () => {
  it('ManagedPortalIcon tanpa unggahan memakai ubin Kristal sesuai arti id', () => {
    const { container } = render(<ManagedPortalIcon id="withdrawals" size={32} />);
    expect(container.querySelector('.sp-kristal-tile')).not.toBeNull();
    expect(container.querySelector('svg')!.getAttribute('data-kristal')).toBe('withdraw');
  });

  it('ManagedPortalIcon memakai fallback pemanggil bila tidak ada unggahan', () => {
    const { getByTestId } = render(<ManagedPortalIcon id="home" fallback={<span data-testid="fb" />} />);
    expect(getByTestId('fb')).toBeTruthy();
  });

  it('ikon garis Admin dan ikon modul Agent App menggambar Kristal, kontrol tetap Jalur', () => {
    const admin = render(<LineIcon id="commission_ledger" />);
    expect(admin.container.querySelector('svg')!.getAttribute('data-kristal')).toBe('commission');
    cleanup();
    const agent = render(<AgIcon name="wallet" managedId={false} />);
    expect(agent.container.querySelector('svg')!.getAttribute('data-kristal')).toBe('payments');
    cleanup();
    const control = render(<AgIcon name="chevron" />);
    expect(control.container.querySelector('svg')!.getAttribute('data-kristal')).toBeNull();
  });

  it('KristalIcon dan KristalTile dekoratif secara bawaan, berlabel bila diberi title', () => {
    const a = render(<KristalIcon id="pathy" />);
    expect(a.container.querySelector('svg')!.getAttribute('aria-hidden')).toBe('true');
    cleanup();
    const b = render(<KristalTile id="pathy" title="Pathy AI" />);
    expect(b.getByRole('img', { name: 'Pathy AI' })).toBeTruthy();
  });
});

describe('gaya dan lisensi', () => {
  const css = read('src/styles/sp-kristal.css');

  it('ubin memakai hijau logo, tanpa biru, dan menghormati reduced-motion', () => {
    expect(css).toContain('#187038');
    expect(css).not.toMatch(/#(?:3b82f6|2563eb|0ea5e9|06b6d4|6366f1)\b/i);
    expect(css).toContain('prefers-reduced-motion');
  });

  it('sumber dan lisensi rujukan dicatat', () => {
    const doc = read('docs/ICON_SYSTEM_AUDIT.md');
    expect(doc).toContain('sergiobanhos/generate-icons');
    expect(doc).toContain('pqoqubbw/icons');
    expect(doc).toMatch(/MIT/);
  });
});
