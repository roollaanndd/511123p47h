// v2.32.0 — menu Portal B2B diringkas dari 11 menjadi 7. Halaman yang
// berbagi menu tampil sebagai tab di atas halaman; alamat lama tetap berlaku.
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { LayoutDashboard, Layers, Plus, Receipt, LayoutGrid } from 'lucide-react';
import { B2BSectionTabs, type B2BNavItem } from '../../components/b2b/dashboard/ui';
import { B2BMobileTabBar, type B2BMobileTab, type B2BMobileNavLabels } from '../../components/b2b/dashboard/mobileNav';
import { B2B_MENU } from '../../components/b2b/b2bRoutes';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('B2BSectionTabs', () => {
  const tabs = [
    { id: 'batches', label: 'Order unit & batch', badge: 2 },
    { id: 'submissions', label: 'Pengajuan' },
    { id: 'quotes', label: 'Penawaran', badge: 0 },
  ];

  it('menandai halaman aktif dan menampilkan jumlah yang perlu ditindaklanjuti', () => {
    render(<B2BSectionTabs tabs={tabs} activeId="submissions" onSelect={vi.fn()} ariaLabel="Halaman Pesanan" />);
    const nav = screen.getByRole('navigation', { name: 'Halaman Pesanan' });
    expect(within(nav).getByRole('button', { name: 'Pengajuan' }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('button', { name: /Order unit & batch/ }).getAttribute('aria-current')).toBeNull();
    expect(within(nav).getByText('2')).toBeTruthy();
    // Badge 0 tidak ditampilkan.
    expect(within(nav).getByRole('button', { name: 'Penawaran' }).textContent).toBe('Penawaran');
  });

  it('pindah halaman hanya saat tab lain dipilih', () => {
    const onSelect = vi.fn();
    render(<B2BSectionTabs tabs={tabs} activeId="submissions" onSelect={onSelect} ariaLabel="Halaman Pesanan" />);
    fireEvent.click(screen.getByRole('button', { name: 'Pengajuan' }));
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Penawaran' }));
    expect(onSelect).toHaveBeenCalledWith('quotes');
  });

  it('tidak tampil untuk menu satu halaman', () => {
    const { container } = render(
      <B2BSectionTabs tabs={[{ id: 'payments', label: 'Tagihan' }]} activeId="payments" onSelect={vi.fn()} ariaLabel="Halaman Tagihan" />,
    );
    expect(container.firstChild).toBeNull();
  });
});

describe('lembar "Lainnya" mengikuti 7 menu', () => {
  const nav: B2BNavItem[] = [
    { id: 'menu-home', label: 'Beranda', icon: LayoutDashboard, children: [{ id: 'dashboard', label: 'Ringkasan' }, { id: 'analytics', label: 'Laporan' }] },
    { id: 'menu-orders', label: 'Pesanan', icon: Layers, groupLabel: 'Kerja', children: [{ id: 'batches', label: 'Order unit & batch' }, { id: 'quotes', label: 'Penawaran' }] },
    { id: 'payments', label: 'Tagihan', icon: Receipt },
  ];
  const tabs: B2BMobileTab[] = [
    { id: 'dashboard', label: 'Beranda', icon: LayoutDashboard, matches: ['dashboard', 'analytics'] },
    { id: 'new-unit', label: 'Buat', icon: Plus, featured: true, matches: ['new-unit'] },
    { id: 'more', label: 'Lainnya', icon: LayoutGrid, matches: [], opensMenu: true },
  ];
  const labels: B2BMobileNavLabels = {
    nav: 'Navigasi utama B2B', menuTitle: 'Semua menu', close: 'Tutup', search: 'Cari menu',
    searchPlaceholder: 'Cari menu…', empty: 'Tidak ada menu yang cocok.', hint: 'Tips', openPalette: 'Buka palet perintah',
    shortcutsTitle: (l) => `Pintasan ${l}`,
  };

  it('mengelompokkan halaman di bawah nama menunya', async () => {
    render(<B2BMobileTabBar tabs={tabs} nav={nav} activeId="analytics" onSelect={vi.fn()} onOpenPalette={vi.fn()} labels={labels} />);
    expect(screen.getByRole('button', { name: 'Beranda' }).getAttribute('aria-current')).toBe('page');
    fireEvent.click(screen.getByRole('button', { name: 'Lainnya' }));
    const sheet = await screen.findByRole('dialog', { name: 'Semua menu' });
    expect(within(within(sheet).getByRole('region', { name: 'Pesanan' })).getByText('Penawaran')).toBeTruthy();
    expect(within(within(sheet).getByRole('region', { name: 'Beranda' })).getByText('Laporan')).toBeTruthy();
    expect(within(within(sheet).getByRole('region', { name: 'Kerja' })).getByText('Tagihan')).toBeTruthy();
  });
});

describe('Portal B2B memasang 7 menu', () => {
  const portal = read('components/b2b/B2BPortal.tsx');
  const ui = read('components/b2b/dashboard/ui.tsx');

  it('setiap menu dari B2B_MENU ada di sidebar, tanpa menu lama', () => {
    for (const m of B2B_MENU) expect(portal).toContain(`id: '${m.id}'`);
    expect(portal).not.toContain("id: 'history'");
    expect(portal).not.toContain("id: 'new-order'");
    expect(portal).toContain('<B2BSectionTabs');
  });

  it('klik menu bergrup membuka halaman pertama hanya di desktop; laci ponsel tetap membuka daftar', () => {
    expect(ui).toContain('openFirstChild={isDesktop}');
    expect(ui).not.toContain('if (!open && item.children[0]) onSelect(item.children[0].id);');
  });
});
