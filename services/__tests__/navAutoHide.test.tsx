// v2.30.0 — bottom navigation that hides on scroll down and returns on scroll
// up (useAutoHideNav), and the sliding active-tab indicator in PortalTabBar.
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest';
import { act, render, screen, fireEvent, renderHook } from '@testing-library/react';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Home, FileText, Wallet, User } from 'lucide-react';
import { useAutoHideNav } from '../../components/shared/nav';
import PortalTabBar from '../../components/shared/PortalTabBar';
import { AgDock } from '../../components/agent/ui/shell';

const ROOT = join(__dirname, '..', '..');
const read = (rel: string) => readFileSync(join(ROOT, rel), 'utf8');

const nextFrame = () => new Promise<void>(r => window.requestAnimationFrame(() => r()));
let narrow = true;
let clock = 10_000;
const realMatchMedia = window.matchMedia;

const scrollWindowTo = (y: number) => {
  clock += 16; // one frame per scroll event
  Object.defineProperty(window, 'scrollY', { configurable: true, value: y });
  document.dispatchEvent(new Event('scroll', { bubbles: true })); // as in browsers: document → window
};
/** Scroll in small steps, the way a finger does. */
const scrollWindow = (from: number, to: number, step = 10) => {
  clock += 500; // let the post-mount / post-tab-change quiet window pass
  const dir = Math.sign(to - from);
  for (let y = from + dir * step; dir > 0 ? y <= to : y >= to; y += dir * step) scrollWindowTo(y);
};

beforeEach(() => {
  narrow = true;
  window.matchMedia = ((query: string) => ({
    matches: narrow && query.includes('max-width'),
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  Object.defineProperty(document.documentElement, 'scrollHeight', { configurable: true, value: 4000 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  scrollWindowTo(0);
});

afterEach(() => {
  window.matchMedia = realMatchMedia;
  vi.restoreAllMocks();
});

describe('useAutoHideNav', () => {
  it('hides after a deliberate scroll down and returns on a short scroll up', () => {
    const { result } = renderHook(() => useAutoHideNav());
    expect(result.current.hidden).toBe(false);
    act(() => scrollWindow(0, 50));
    expect(result.current.hidden).toBe(false);            // still near the top
    act(() => scrollWindow(50, 400));
    expect(result.current.hidden).toBe(true);
    act(() => scrollWindow(400, 380));
    expect(result.current.hidden).toBe(false);
  });

  it('ignores jitter smaller than the threshold', () => {
    const { result } = renderHook(() => useAutoHideNav());
    act(() => scrollWindowTo(300));
    act(() => scrollWindowTo(310));
    act(() => scrollWindowTo(305));
    act(() => scrollWindowTo(315));
    expect(result.current.hidden).toBe(false);
  });

  it('always shows at the end of the page and when a new screen opens', () => {
    const { result, rerender } = renderHook(({ k }) => useAutoHideNav({ resetKey: k }), { initialProps: { k: 'a' } });
    act(() => scrollWindow(0, 600));
    expect(result.current.hidden).toBe(true);
    act(() => scrollWindow(600, 3200, 50)); // max = 4000 - 800 = 3200
    expect(result.current.hidden).toBe(false);
    act(() => scrollWindow(1000, 1600));
    expect(result.current.hidden).toBe(true);
    rerender({ k: 'b' });
    expect(result.current.hidden).toBe(false);
  });

  it('follows a full-height scrolling <main>, but not a small list or a dialog', () => {
    const { result } = renderHook(() => useAutoHideNav());
    const main = document.createElement('main');
    Object.defineProperty(main, 'clientHeight', { configurable: true, value: 800 });
    Object.defineProperty(main, 'scrollHeight', { configurable: true, value: 3000 });
    document.body.appendChild(main);
    const small = document.createElement('div');
    Object.defineProperty(small, 'clientHeight', { configurable: true, value: 200 });
    Object.defineProperty(small, 'scrollHeight', { configurable: true, value: 3000 });
    document.body.appendChild(small);

    const scrollEl = (el: HTMLElement, from: number, to: number) => {
      clock += 500;
      for (let y = from; y <= to; y += 10) { clock += 16; el.scrollTop = y; el.dispatchEvent(new Event('scroll')); }
    };
    act(() => scrollEl(small, 0, 600));
    expect(result.current.hidden).toBe(false);
    act(() => scrollEl(main, 0, 600));
    expect(result.current.hidden).toBe(true);
    main.remove();
    small.remove();
  });

  it('stays put on wide screens and when disabled', () => {
    narrow = false;
    const wide = renderHook(() => useAutoHideNav());
    act(() => scrollWindow(0, 600));
    expect(wide.result.current.hidden).toBe(false);
    narrow = true;
    const off = renderHook(() => useAutoHideNav({ enabled: false }));
    act(() => scrollWindow(600, 1200));
    expect(off.result.current.hidden).toBe(false);
  });

  it('does not hide while a form field takes focus and scrolls itself into view', () => {
    const { result } = renderHook(() => useAutoHideNav());
    const input = document.createElement('input');
    document.body.appendChild(input);
    act(() => scrollWindowTo(200));
    act(() => { input.focus(); });
    act(() => { for (let y = 210; y <= 500; y += 10) scrollWindowTo(y); });
    expect(result.current.hidden).toBe(false);
    input.remove();
  });

  it('reveal() brings it back at once', () => {
    const { result } = renderHook(() => useAutoHideNav());
    act(() => scrollWindow(0, 600));
    expect(result.current.hidden).toBe(true);
    act(() => result.current.reveal());
    expect(result.current.hidden).toBe(false);
  });
});

const TABS = [
  { id: 'home', label: 'Beranda', Icon: Home },
  { id: 'policies', label: 'Polis', Icon: FileText },
  { id: 'wallet', label: 'Dompet', Icon: Wallet },
  { id: 'profile', label: 'Profil', Icon: User },
];

describe('PortalTabBar', () => {
  it('marks the active tab with one sliding indicator and aria-current', () => {
    const { container, rerender } = render(<PortalTabBar tabs={TABS} activeId="home" onSelect={vi.fn()} modernIcons />);
    expect(screen.getByRole('button', { name: 'Beranda' }).getAttribute('aria-current')).toBe('page');
    expect(container.querySelectorAll('.sp-nav-indicator')).toHaveLength(1);
    rerender(<PortalTabBar tabs={TABS} activeId="wallet" onSelect={vi.fn()} modernIcons />);
    expect(screen.getByRole('button', { name: 'Dompet' }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('button', { name: 'Dompet' }).querySelector('.sp-nav-indicator')).toBeTruthy();
    expect(container.querySelectorAll('.sp-nav-indicator')).toHaveLength(1);
  });

  it('slides away on scroll down, comes back on scroll up or keyboard focus', () => {
    render(<PortalTabBar tabs={TABS} activeId="home" onSelect={vi.fn()} modernIcons />);
    const nav = screen.getByRole('navigation', { name: 'Navigasi utama' });
    expect(nav.className).toContain('nav-autohide');
    expect(nav.getAttribute('data-nav-hidden')).toBe('false');
    act(() => scrollWindow(0, 600));
    expect(nav.getAttribute('data-nav-hidden')).toBe('true');
    // Still reachable by keyboard: focus brings it back.
    act(() => { fireEvent.focus(screen.getByRole('button', { name: 'Polis' })); });
    expect(nav.getAttribute('data-nav-hidden')).toBe('false');
    act(() => scrollWindow(600, 1200));
    expect(nav.getAttribute('data-nav-hidden')).toBe('true');
    act(() => scrollWindow(1200, 1170));
    expect(nav.getAttribute('data-nav-hidden')).toBe('false');
  });
});

describe('AgDock on scroll (v2.46.0, gaya iPhone)', () => {
  it('slides away on scroll down, returns on scroll up, and marks the page as scrolled for the blur band', async () => {
    const { container } = render(
      <AgDock
        tabs={[
          { id: 'home', label: 'Beranda', icon: 'home' },
          { id: 'policy', label: 'Polis', icon: 'policy' },
        ]}
        activeId="home"
        onSelect={vi.fn()}
      />,
    );
    const wrap = container.querySelector('.ag-dock-wrap')!;
    expect(wrap.classList.contains('nav-autohide')).toBe(true);
    expect(wrap.getAttribute('data-nav-hidden')).toBe('false');
    expect(wrap.getAttribute('data-scrolled')).toBe('false');
    act(() => scrollWindow(0, 600));
    await act(nextFrame);
    expect(wrap.getAttribute('data-nav-hidden')).toBe('true');
    expect(wrap.getAttribute('data-scrolled')).toBe('true');
    act(() => scrollWindow(600, 570));
    await act(nextFrame);
    expect(wrap.getAttribute('data-nav-hidden')).toBe('false');
    expect(wrap.getAttribute('data-scrolled')).toBe('true');
    act(() => scrollWindow(570, 0));
    await act(nextFrame);
    expect(wrap.getAttribute('data-scrolled')).toBe('false');
  });
});

describe('styles', () => {
  it('hides with `translate` (not `transform`) and only fades under reduced motion', () => {
    const css = read('styles.css');
    const block = css.slice(css.indexOf('.nav-autohide {'), css.indexOf('/* Ambient layer'));
    expect(block).toMatch(/\.nav-autohide\[data-nav-hidden="true"\]\s*\{[^}]*translate:/);
    expect(block).not.toMatch(/data-nav-hidden="true"\]\s*\{[^}]*transform:/);
    expect(block).toContain('@media (prefers-reduced-motion: reduce)');
    for (const f of ['src/styles/agent-glass.css', 'src/styles/b2b-craft.css']) {
      expect(read(f)).toMatch(/nav-push-layer \{[^}]*translate 0\.38s/);
    }
  });
});
