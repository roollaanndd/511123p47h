// Tests for the shared mobile navigation patterns (components/shared/nav) and
// their integration in the Agent dock and the B2B bottom tab bar.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, render, screen, fireEvent, renderHook, waitFor, within } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { LayoutDashboard, History, Plus, Banknote, LayoutGrid, CalendarDays, Layers, Inbox } from 'lucide-react';
import {
  classifySwipe,
  canStartHorizontalSwipe,
  neighbourTab,
  rubberBand,
  matchesQuery,
  useNavHistory,
  useLongPress,
  useSwipeNavigation,
  ShortcutMenu,
  PushDrawer,
} from '../../components/shared/nav';
import { AgDock, type AgMenuItem, type AgDockLabels } from '../../components/agent/ui/shell';
import { B2BMobileTabBar, type B2BMobileTab, type B2BMobileNavLabels } from '../../components/b2b/dashboard/mobileNav';
import type { B2BNavItem } from '../../components/b2b/dashboard/ui';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const setScrollY = (y: number) => {
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  window.dispatchEvent(new Event('scroll'));
};
const nextFrame = () => new Promise<void>(r => window.requestAnimationFrame(() => r()));

afterEach(() => {
  setScrollY(0);
  document.documentElement.classList.remove('nav-push-open');
  document.documentElement.style.removeProperty('--nav-push-x');
  vi.useRealTimers();
});

/* ── gesture rules ──────────────────────────────────────────────────────── */
describe('gesture rules', () => {
  it('classifies deliberate swipes, flicks, and rejects short, slow or vertical moves', () => {
    expect(classifySwipe(-80, 5, 300)).toBe('left');
    expect(classifySwipe(90, -8, 320)).toBe('right');
    expect(classifySwipe(20, 0, 60)).toBeNull();          // too short
    expect(classifySwipe(-40, 0, 50)).toBe('left');        // fast flick
    expect(classifySwipe(-40, 0, 400)).toBeNull();         // short and slow
    expect(classifySwipe(80, 70, 300)).toBeNull();         // mostly vertical
  });

  it('steps between root tabs and stops at both ends', () => {
    const order = ['home', 'policy', 'commission', 'profile'];
    expect(neighbourTab(order, 'policy', 'left')).toBe('commission');
    expect(neighbourTab(order, 'policy', 'right')).toBe('home');
    expect(neighbourTab(order, 'home', 'right')).toBeNull();
    expect(neighbourTab(order, 'profile', 'left')).toBeNull();
    expect(neighbourTab(order, 'clients', 'left')).toBeNull();
  });

  it('rubber-bands the drag offset beyond its limit', () => {
    expect(rubberBand(10)).toBeCloseTo(4.5);
    expect(rubberBand(-10)).toBeCloseTo(-4.5);
    const far = rubberBand(400);
    expect(far).toBeGreaterThan(72 * 0.45);
    expect(far).toBeLessThan(400 * 0.45);
  });

  it('refuses to start a swipe on form controls, opted-out regions, scrollers and foreign nodes', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <div id="plain"><button id="btn">Go</button></div>
      <input id="field" />
      <div data-no-swipe><span id="opted"></span></div>
      <div id="rail" style="overflow-x:auto"><span id="cell"></span></div>`;
    document.body.appendChild(root);
    const rail = root.querySelector('#rail') as HTMLElement;
    Object.defineProperty(rail, 'scrollWidth', { configurable: true, value: 900 });
    Object.defineProperty(rail, 'clientWidth', { configurable: true, value: 300 });

    expect(canStartHorizontalSwipe(root.querySelector('#btn'), root)).toBe(true);
    expect(canStartHorizontalSwipe(root.querySelector('#field'), root)).toBe(false);
    expect(canStartHorizontalSwipe(root.querySelector('#opted'), root)).toBe(false);
    expect(canStartHorizontalSwipe(root.querySelector('#cell'), root)).toBe(false);
    expect(canStartHorizontalSwipe(document.body, root)).toBe(false);
    root.remove();
  });

  it('matches every word of a query, ignoring case and accents', () => {
    expect(matchesQuery('Kalender Armada', 'armada')).toBe(true);
    expect(matchesQuery('Kalender Armada', 'kal arm')).toBe(true);
    expect(matchesQuery('Café Polis', 'cafe')).toBe(true);
    expect(matchesQuery('Pengajuan', 'klaim')).toBe(false);
  });
});

/* ── hooks ──────────────────────────────────────────────────────────────── */
describe('useNavHistory', () => {
  it('returns to previous screens in order and does not re-push a back step', () => {
    const { result, rerender } = renderHook(({ id }) => useNavHistory(id), { initialProps: { id: 'home' } });
    rerender({ id: 'clients' });
    rerender({ id: 'claims' });
    let back = result.current.popBack();
    expect(back).toBe('clients');
    rerender({ id: back! });
    back = result.current.popBack();
    expect(back).toBe('home');
    rerender({ id: back! });
    expect(result.current.popBack()).toBeNull();
  });

  it('still records the next move when a back step was blocked', async () => {
    const { result, rerender } = renderHook(({ id }) => useNavHistory(id), { initialProps: { id: 'home' } });
    rerender({ id: 'clients' });
    expect(result.current.popBack()).toBe('home'); // caller's navigation is then refused
    await act(async () => { await new Promise(r => setTimeout(r, 0)); });
    rerender({ id: 'claims' });
    expect(result.current.popBack()).toBe('clients');
  });
});

describe('useSwipeNavigation', () => {
  const pointer = (type: string, target: EventTarget, x: number, y = 100) => {
    const ev = new Event(type, { bubbles: true });
    Object.assign(ev, { pointerType: 'touch', isPrimary: true, pointerId: 1, clientX: x, clientY: y });
    target.dispatchEvent(ev);
  };
  const swipeLeft = (target: HTMLElement) => {
    pointer('pointerdown', target, 300);
    pointer('pointermove', window, 270);
    pointer('pointermove', window, 180);
    pointer('pointerup', window, 180);
  };

  it('changes screen on a swipe, but never while a modal is open over the surface', () => {
    const surface = document.createElement('main');
    const content = document.createElement('p');
    surface.appendChild(content);
    document.body.appendChild(surface);
    const onSwipeLeft = vi.fn();
    renderHook(() => useSwipeNavigation({ current: surface }, { enabled: true, onSwipeLeft }));

    swipeLeft(content);
    expect(onSwipeLeft).toHaveBeenCalledTimes(1);

    // A bottom sheet rendered inside the surface: its backdrop is a sibling of
    // the dialog, so the drag target alone is not inside [aria-modal].
    const backdrop = document.createElement('div');
    const sheet = document.createElement('div');
    sheet.setAttribute('role', 'dialog');
    sheet.setAttribute('aria-modal', 'true');
    surface.append(backdrop, sheet);
    swipeLeft(backdrop);
    expect(onSwipeLeft).toHaveBeenCalledTimes(1);
    surface.remove();
  });
});

describe('useLongPress', () => {
  const el = document.createElement('button');
  const down = { button: 0, clientX: 10, clientY: 10, currentTarget: el } as unknown as React.PointerEvent<HTMLElement>;

  it('fires after the delay and swallows the click that follows', () => {
    vi.useFakeTimers();
    const cb = vi.fn();
    const { result } = renderHook(() => useLongPress(cb, { delay: 400 }));
    const h = result.current as Required<ReturnType<typeof useLongPress>> & Record<string, any>;
    h.onPointerDown(down);
    vi.advanceTimersByTime(399);
    expect(cb).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(cb).toHaveBeenCalledWith(el);
    const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() } as unknown as React.MouseEvent<HTMLElement>;
    h.onClickCapture(click);
    expect(click.preventDefault).toHaveBeenCalled();
    expect(click.stopPropagation).toHaveBeenCalled();
  });

  it('cancels when the finger moves, and opens on right-click', () => {
    vi.useFakeTimers();
    const cb = vi.fn();
    const { result } = renderHook(() => useLongPress(cb, { delay: 400 }));
    const h = result.current as Record<string, any>;
    h.onPointerDown(down);
    h.onPointerMove({ clientX: 40, clientY: 10 });
    vi.advanceTimersByTime(600);
    expect(cb).not.toHaveBeenCalled();
    const ctx = { preventDefault: vi.fn(), currentTarget: el };
    h.onContextMenu(ctx);
    expect(ctx.preventDefault).toHaveBeenCalled();
    expect(cb).toHaveBeenCalledTimes(1);
  });

  it('does not swallow a later keyboard activation after shortcuts opened via the menu key', () => {
    vi.useFakeTimers();
    const cb = vi.fn();
    const { result } = renderHook(() => useLongPress(cb));
    const h = result.current as Record<string, any>;
    h.onContextMenu({ preventDefault: vi.fn(), currentTarget: el });
    expect(cb).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000); // menu used, Escape, focus back on the tab
    const click = { preventDefault: vi.fn(), stopPropagation: vi.fn() };
    h.onClickCapture(click);
    expect(click.preventDefault).not.toHaveBeenCalled();
  });

  it('returns no handlers when there is nothing to hold for', () => {
    const { result } = renderHook(() => useLongPress(undefined));
    expect(result.current).toEqual({});
  });
});

/* ── components ─────────────────────────────────────────────────────────── */
describe('ShortcutMenu', () => {
  it('focuses the first item, moves with arrows, runs an item, and closes on Escape', async () => {
    const anchor = document.createElement('button');
    document.body.appendChild(anchor);
    const onClose = vi.fn();
    const run = vi.fn();
    render(
      <ShortcutMenu
        open
        anchor={anchor}
        title="Pintasan Polis"
        onClose={onClose}
        items={[
          { id: 'a', label: 'Klaim', onSelect: run },
          { id: 'b', label: 'Perpanjangan', onSelect: vi.fn() },
        ]}
      />,
    );
    const menu = screen.getByRole('menu', { name: 'Pintasan Polis' });
    const items = within(menu).getAllByRole('menuitem');
    await waitFor(() => expect(document.activeElement).toBe(items[0]));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[1]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items[0]);
    fireEvent.click(items[0]);
    expect(run).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(menu, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    anchor.remove();
  });
});

describe('PushDrawer', () => {
  it('pushes the page with a root class + offset while open and closes on Escape', () => {
    const onClose = vi.fn();
    const { rerender } = render(
      <PushDrawer open onClose={onClose} label="Menu akun" closeLabel="Tutup">
        <button type="button">Profil saya</button>
      </PushDrawer>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Menu akun' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.documentElement.classList.contains('nav-push-open')).toBe(true);
    expect(document.documentElement.style.getPropertyValue('--nav-push-x')).toBe('296px');
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    rerender(
      <PushDrawer open={false} onClose={onClose} label="Menu akun" closeLabel="Tutup">
        <button type="button">Profil saya</button>
      </PushDrawer>,
    );
    expect(document.documentElement.classList.contains('nav-push-open')).toBe(false);
  });
});

/* ── Agent dock ─────────────────────────────────────────────────────────── */
const AG_TABS = [
  { id: 'home', label: 'Beranda', icon: 'home' as const },
  { id: 'policy', label: 'Polis', icon: 'policy' as const },
  { id: 'quotes', label: 'Jual', icon: 'plus' as const, create: true },
  { id: 'commission', label: 'Dompet', icon: 'wallet' as const },
  { id: 'profile', label: 'Profil', icon: 'profile' as const },
];
const AG_MENU: AgMenuItem[] = [
  { id: 'home', label: 'Ringkasan', icon: 'spark' },
  { id: 'claims', label: 'Klaim', icon: 'claims' },
  { id: 'renewals', label: 'Perpanjangan', icon: 'renewals' },
];
const AG_LABELS: AgDockLabels = {
  shortcutsTitle: (l) => `Pintasan ${l}`,
  allFeatures: 'Semua fitur',
  close: 'Tutup',
  search: 'Cari fitur',
  searchPlaceholder: 'Cari fitur…',
  empty: 'Tidak ada fitur yang cocok.',
  hint: 'Tips: tahan ikon dock untuk pintasan.',
};

describe('AgDock navigation patterns', () => {
  it('keeps the e2e contract: one "Beranda", five tabs in "Navigasi utama", no sheet until asked', () => {
    render(<AgDock tabs={AG_TABS} activeId="home" onSelect={vi.fn()} menu={AG_MENU} labels={AG_LABELS} />);
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    for (const label of ['Beranda', 'Polis', 'Jual', 'Dompet', 'Profil']) {
      expect(within(nav).getByText(label, { exact: true })).toBeTruthy();
    }
    expect(screen.getAllByText('Beranda', { exact: true })).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Semua fitur' })).toBeNull();
  });

  it('#8 opens per-tab shortcuts from the keyboard and right-click, swallowing the click after a hold', async () => {
    const onSelect = vi.fn();
    const claims = vi.fn();
    render(
      <AgDock
        tabs={AG_TABS}
        activeId="home"
        onSelect={onSelect}
        menu={AG_MENU}
        labels={AG_LABELS}
        shortcuts={{
          policy: [{ id: 'sc-claims', label: 'Klaim', onSelect: claims }],
          quotes: [{ id: 'sc-car', label: 'Penawaran mobil', onSelect: vi.fn() }],
        }}
      />,
    );
    const polis = screen.getByRole('button', { name: 'Polis' });
    expect(polis.getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.keyDown(polis, { key: 'ArrowUp' });
    const menu = await screen.findByRole('menu', { name: 'Pintasan Polis' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Klaim' }));
    expect(claims).toHaveBeenCalledTimes(1);

    const jual = screen.getByRole('button', { name: 'Jual' });
    fireEvent.contextMenu(jual);
    expect(await screen.findByRole('menu', { name: 'Pintasan Jual' })).toBeTruthy();
    fireEvent.click(jual);               // the click right after a hold is swallowed
    expect(onSelect).not.toHaveBeenCalled();
    fireEvent.click(jual);               // a normal tap still navigates
    expect(onSelect).toHaveBeenCalledWith('quotes');
  });

  it('#1 #2 #3 #6 marks the scrolled state, grows into a menu, and searches from the bottom field', async () => {
    const onSelect = vi.fn();
    const { container } = render(<AgDock tabs={AG_TABS} activeId="home" onSelect={onSelect} menu={AG_MENU} labels={AG_LABELS} />);
    const wrap = container.querySelector('.ag-dock-wrap')!;
    expect(wrap.getAttribute('data-scrolled')).toBe('false');

    await act(async () => { setScrollY(60); await nextFrame(); setScrollY(160); await nextFrame(); });
    expect(wrap.getAttribute('data-scrolled')).toBe('true');

    fireEvent.click(await screen.findByRole('button', { name: 'Semua fitur' }));
    const sheet = await screen.findByRole('dialog', { name: 'Semua fitur' });
    expect(within(sheet).queryByText('Beranda', { exact: true })).toBeNull();
    const search = within(sheet).getByPlaceholderText('Cari fitur…');
    // The search field is the last control in the sheet — closest to the thumb.
    const controls = within(sheet).getAllByRole('searchbox');
    expect(controls[controls.length - 1]).toBe(search);

    fireEvent.change(search, { target: { value: 'klaim' } });
    expect(within(sheet).getByText('Klaim')).toBeTruthy();
    expect(within(sheet).queryByText('Perpanjangan')).toBeNull();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('claims');
  });

  it('moves focus into the "Semua fitur" sheet and hands it back on Escape', async () => {
    render(<AgDock tabs={AG_TABS} activeId="home" onSelect={vi.fn()} menu={AG_MENU} labels={AG_LABELS} />);
    await act(async () => { setScrollY(60); await nextFrame(); setScrollY(160); await nextFrame(); });
    const trigger = await screen.findByRole('button', { name: 'Semua fitur' });
    trigger.focus();
    fireEvent.click(trigger);
    const sheet = await screen.findByRole('dialog', { name: 'Semua fitur' });
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true));
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Semua fitur' })).toBeNull());
  });
});

/* ── B2B bottom tab bar ─────────────────────────────────────────────────── */
const B2B_NAV: B2BNavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, groupLabel: 'Ikhtisar' },
  {
    id: 'history', label: 'Riwayat', icon: History, groupLabel: 'Pantau',
    children: [{ id: 'batches', label: 'Order Unit & Batch' }, { id: 'quotes', label: 'Penawaran' }],
  },
  { id: 'fleet', label: 'Kalender Armada', icon: CalendarDays, groupLabel: 'Pantau' },
];
const B2B_TABS: B2BMobileTab[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, matches: ['dashboard'] },
  {
    id: 'batches', label: 'Riwayat', icon: History, matches: ['batches', 'quotes'], badge: 3,
    shortcuts: [{ id: 'batches', label: 'Order Unit & Batch', icon: Layers }, { id: 'submissions', label: 'Pengajuan', icon: Inbox }],
  },
  { id: 'new-unit', label: 'Buat', icon: Plus, featured: true, matches: ['new-unit'] },
  { id: 'payments', label: 'Bayar', icon: Banknote, matches: ['payments'] },
  { id: 'more', label: 'Lainnya', icon: LayoutGrid, matches: [], opensMenu: true },
];
const B2B_LABELS: B2BMobileNavLabels = {
  nav: 'Navigasi utama B2B',
  menuTitle: 'Semua menu',
  close: 'Tutup',
  search: 'Cari menu',
  searchPlaceholder: 'Cari menu…',
  empty: 'Tidak ada menu yang cocok.',
  hint: 'Tips: tahan tab untuk pintasan.',
  openPalette: 'Buka palet perintah',
  shortcutsTitle: (l) => `Pintasan ${l}`,
};

describe('B2BMobileTabBar', () => {
  it('lights the right tab, announces badges, and lights "Lainnya" for sections outside the bar', () => {
    const { rerender } = render(
      <B2BMobileTabBar tabs={B2B_TABS} nav={B2B_NAV} activeId="quotes" onSelect={vi.fn()} onOpenPalette={vi.fn()} labels={B2B_LABELS} />,
    );
    expect(screen.getByRole('button', { name: 'Riwayat (3)' }).getAttribute('aria-current')).toBe('page');
    rerender(<B2BMobileTabBar tabs={B2B_TABS} nav={B2B_NAV} activeId="fleet" onSelect={vi.fn()} onOpenPalette={vi.fn()} labels={B2B_LABELS} />);
    expect(screen.getByRole('button', { name: 'Lainnya' }).getAttribute('data-active')).toBe('true');
  });

  it('#3 #6 grows "Lainnya" into a grouped menu with a bottom search, and hands off to the ⌘K palette', async () => {
    const onSelect = vi.fn();
    const onOpenPalette = vi.fn();
    render(<B2BMobileTabBar tabs={B2B_TABS} nav={B2B_NAV} activeId="dashboard" onSelect={onSelect} onOpenPalette={onOpenPalette} labels={B2B_LABELS} />);
    const more = screen.getByRole('button', { name: 'Lainnya' });
    expect(more.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(more);
    const sheet = await screen.findByRole('dialog', { name: 'Semua menu' });
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(within(sheet).getByRole('region', { name: 'Pantau' })).toBeTruthy();

    const search = within(sheet).getByPlaceholderText('Cari menu…');
    fireEvent.change(search, { target: { value: 'armada' } });
    expect(within(sheet).getByText('Kalender Armada')).toBeTruthy();
    expect(within(sheet).queryByText('Penawaran')).toBeNull();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onSelect).toHaveBeenCalledWith('fleet');

    fireEvent.click(screen.getByRole('button', { name: 'Lainnya' }));
    const sheet2 = await screen.findByRole('dialog', { name: 'Semua menu' });
    fireEvent.click(within(sheet2).getByRole('button', { name: 'Buka palet perintah' }));
    expect(onOpenPalette).toHaveBeenCalledTimes(1);
  });

  it('#8 opens tab shortcuts on right-click and routes the chosen section', async () => {
    const onSelect = vi.fn();
    render(<B2BMobileTabBar tabs={B2B_TABS} nav={B2B_NAV} activeId="dashboard" onSelect={onSelect} onOpenPalette={vi.fn()} labels={B2B_LABELS} />);
    fireEvent.contextMenu(screen.getByRole('button', { name: 'Riwayat (3)' }));
    const menu = await screen.findByRole('menu', { name: 'Pintasan Riwayat' });
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Pengajuan' }));
    expect(onSelect).toHaveBeenCalledWith('submissions');
  });
});

/* ── wiring contracts ───────────────────────────────────────────────────── */
describe('portal wiring', () => {
  it('both portals load the shared nav stylesheet and keep forms out of swipe navigation', () => {
    const agent = read('components/agent/AgentPortal.tsx');
    const b2b = read('components/b2b/B2BPortal.tsx');
    expect(agent).toContain("import '../../src/styles/nav-patterns.css'");
    expect(b2b).toContain("import '../../src/styles/nav-patterns.css'");
    expect(agent).toMatch(/SWIPE_TABS = \['home', 'policy', 'commission', 'profile'\]/);
    expect(agent).toContain("SWIPE_EXCLUDE = new Set(['quotes', 'quick', 'wallet', 'profile', ...GAME_SCREENS])");
    expect(agent).toContain('enabled: !SWIPE_EXCLUDE.has(activeTab)');
    expect(b2b).toContain("'new-unit', 'new-quote', 'new-bulk', 'new-single'");
  });

  it('push layers carry transform only while the drawer is open', () => {
    const css = read('src/styles/nav-patterns.css');
    expect(css).toContain('.nav-push-open .nav-push-layer');
    expect(css).not.toMatch(/^\.nav-push-layer\s*\{[^}]*transform:\s*translate/m);
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
