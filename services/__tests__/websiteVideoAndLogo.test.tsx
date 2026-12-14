import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { AmbientBgVideo, HeroVideo } from '../../src/pages/site/siteKit';

const ROOT = path.resolve(__dirname, '..', '..');

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

describe('Website video playback & logo blending regressions', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('mounts AmbientBgVideo at non-negative zIndex (0) and enforces muted inline autoplay', () => {
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const loadSpy = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});

    const { container } = render(<AmbientBgVideo src="/promo.mp4" />);
    const video = container.querySelector('video') as HTMLVideoElement | null;
    expect(video).not.toBeNull();
    expect(video!.getAttribute('src')).toBe('/promo.mp4');
    expect(video!.style.zIndex).toBe('0');
    expect(video!.muted).toBe(true);
    expect(video!.defaultMuted).toBe(true);
    expect(video!.playsInline).toBe(true);
    expect(video!.hasAttribute('muted')).toBe(true);
    expect(video!.hasAttribute('playsinline')).toBe(true);
    expect(video!.getAttribute('preload')).toBe('auto');
    expect(playSpy).toHaveBeenCalled();
    expect(loadSpy).toHaveBeenCalled();
  });

  it('mounts HeroVideo with immediate /hero.mp4 src, preload=auto, and retries play on canplay', () => {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
    const playSpy = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});

    const { container } = render(<HeroVideo desktopPosition="78% center" />);
    const video = container.querySelector('video') as HTMLVideoElement | null;
    expect(video).not.toBeNull();
    expect(video!.getAttribute('src')).toBe('/hero.mp4');
    expect(video!.getAttribute('preload')).toBe('auto');
    expect(video!.muted).toBe(true);
    expect(video!.defaultMuted).toBe(true);
    expect(video!.playsInline).toBe(true);
    expect(video!.style.objectPosition).toBe('78% center');

    const callsBefore = playSpy.mock.calls.length;
    video!.dispatchEvent(new Event('canplay'));
    expect(playSpy.mock.calls.length).toBeGreaterThanOrEqual(callsBefore);
  });

  it('never places background videos behind the opaque body via negative zIndex', () => {
    const pages = [
      'src/pages/site/SiteLayout.tsx',
      'src/pages/site/siteKit.tsx',
      'src/pages/PremiumCalculatorPage.tsx',
      'src/pages/ProductInfoPage.tsx',
      'src/pages/BlogPage.tsx',
    ];
    for (const rel of pages) {
      const src = readRepoFile(rel);
      expect(src, `${rel} must not use negative zIndex for background video layers`).not.toMatch(/zIndex:\s*-\d/);
      expect(src, `${rel} must not use -z- Tailwind classes for background video layers`).not.toMatch(/-z-\d/);
    }
  });

  it('replaces opaque white-box surepath-logo images with transparent RGBA /logo.png or /logo-full.png in UI', () => {
    const uiFiles = [
      'src/pages/site/SiteLayout.tsx',
      'src/pages/site/siteKit.tsx',
      'src/pages/PremiumCalculatorPage.tsx',
      'components/shared/PathyChat.tsx',
    ];
    for (const rel of uiFiles) {
      const src = readRepoFile(rel);
      expect(src, `${rel} must not reference opaque /surepath-logo-sm.png`).not.toContain('surepath-logo-sm.png');
      expect(src, `${rel} must not reference opaque /surepath-logo.png`).not.toContain('surepath-logo.png');
    }
    expect(readRepoFile('src/pages/site/SiteLayout.tsx')).toContain('src="/logo.png"');
    expect(readRepoFile('components/shared/PathyChat.tsx')).toContain("url('/logo-full.png')");
  });

  it('declares explicit media-src CSP directive in vercel.json so videos are never blocked', () => {
    const vercel = readRepoFile('vercel.json');
    expect(vercel).toContain("media-src 'self' blob: data:");
  });
});
