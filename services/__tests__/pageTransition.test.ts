import { describe, it, expect, vi, afterEach } from 'vitest';
import { isWebsitePath } from '../../src/app/sitePaths';
import { runPageTransition, shouldAnimatePageChange, usesViewTransition } from '../pageTransition';

type VtStub = (cb: () => void) => { finished: Promise<void> };
const vtDoc = () => document as unknown as { startViewTransition?: VtStub };

function stubMatchMedia(reduce = false) {
  window.matchMedia = ((q: string) => ({
    matches: q.includes('prefers-reduced-motion') ? reduce : false,
    media: q, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => { delete vtDoc().startViewTransition; });

describe('isWebsitePath', () => {
  it('mengenali halaman situs publik', () => {
    for (const p of ['/', '/products', '/ai', '/how-it-works', '/about', '/contact', '/kalkulator',
      '/blog', '/blog/cara-klaim', '/product/car', '/privacy', '/terms']) {
      expect(isWebsitePath(p)).toBe(true);
    }
  });
  it('menolak portal dan alur aplikasi', () => {
    for (const p of ['/agapps', '/custapp', '/admin', '/admin/antrean', '/login', '/b2bapps', '/sppa/abc', '/product/boat', '/financing']) {
      expect(isWebsitePath(p)).toBe(false);
    }
  });
});

describe('runPageTransition', () => {
  it('hanya menganimasikan perpindahan antar halaman situs', () => {
    expect(shouldAnimatePageChange('/', '/about')).toBe(true);
    expect(shouldAnimatePageChange('/', '/agapps')).toBe(false);
    expect(shouldAnimatePageChange('/agapps', '/agapps')).toBe(false);
  });

  it('langsung mengganti halaman bila browser tidak mendukung View Transitions', () => {
    stubMatchMedia(false);
    const update = vi.fn();
    runPageTransition('/', '/about', update);
    expect(update).toHaveBeenCalledTimes(1);
    expect(usesViewTransition('/', '/about')).toBe(false);
  });

  it('memakai startViewTransition antar halaman situs, update tepat sekali', async () => {
    stubMatchMedia(false);
    const start = vi.fn((cb: () => void) => { cb(); return { finished: Promise.resolve() }; });
    vtDoc().startViewTransition = start;
    const update = vi.fn();
    runPageTransition('/', '/about', update);
    await Promise.resolve(); await Promise.resolve();
    expect(start).toHaveBeenCalledTimes(1);
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('tidak memakai animasi saat masuk portal atau dengan prefers-reduced-motion', () => {
    const start = vi.fn((cb: () => void) => { cb(); return { finished: Promise.resolve() }; });
    vtDoc().startViewTransition = start;
    stubMatchMedia(false);
    runPageTransition('/', '/agapps', vi.fn());
    stubMatchMedia(true);
    const update = vi.fn();
    runPageTransition('/', '/about', update);
    expect(start).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('tetap mengganti halaman bila browser membatalkan transisi sebelum callback', async () => {
    stubMatchMedia(false);
    vtDoc().startViewTransition = () => ({ finished: Promise.reject(new Error('skipped')) });
    const update = vi.fn();
    runPageTransition('/', '/about', update);
    await new Promise(r => setTimeout(r, 0));
    expect(update).toHaveBeenCalledTimes(1);
  });
});
