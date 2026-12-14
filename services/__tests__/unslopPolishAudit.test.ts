import { readFileSync } from 'fs';
import { resolve } from 'path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(__dirname, '../..');
const read = (rel: string) => readFileSync(resolve(ROOT, rel), 'utf8');

const POLISHED_FILES = [
  'src/pages/HomePage.tsx',
  'src/pages/site/siteKit.tsx',
  'src/pages/site/SiteLayout.tsx',
  'src/pages/StaticInfoPage.tsx',
  'components/customer/CustomerPortal.tsx',
  'components/b2b/B2BDashboard.tsx',
  'components/admin/AdminDashboard.tsx',
  'components/operator/OperatorDashboard.tsx',
  'components/insurer/InsurerDashboard.tsx',
] as const;

describe('Unslop polish regression guard across all polished SurePath surfaces', () => {
  it('uses targeted transitions instead of transition-all across all 9 polished surfaces', () => {
    for (const rel of POLISHED_FILES) {
      const src = read(rel);
      expect(src, `${rel} must not use transition-all`).not.toMatch(/\btransition-all\b/);
      expect(src, `${rel} must not use inline transition: all`).not.toMatch(/transition:\s*[`'"]all\b/);
    }
  });

  it('removes AI-slop purple/indigo gradients and accents from marketing & dashboard surfaces', () => {
    const siteKit = read('src/pages/site/siteKit.tsx');
    expect(siteKit).not.toMatch(/#1e1b4b|#36224c|#0c0a1e|#1a0533|#c084fc|#e879f9/i);

    const home = read('src/pages/HomePage.tsx');
    expect(home).not.toMatch(/#7c3aed/i);
    expect(home).not.toMatch(/animate-trust-pulse/);

    const staticInfo = read('src/pages/StaticInfoPage.tsx');
    expect(staticInfo).not.toMatch(/#7c3aed/i);
    expect(staticInfo).not.toMatch(/<Sparkles\b/);
    expect(staticInfo).not.toMatch(/blur-3xl|spx-drift|animate-float|animate-spin-slow/);

    const admin = read('components/admin/AdminDashboard.tsx');
    expect(admin).not.toMatch(/bg-violet-500\/10|#8B5CF6/i);
    expect(admin).not.toMatch(/hover:scale-105/);
  });

  it('keeps marketing chrome free of glowing PWA pulse, sheen blobs, and raw star symbols', () => {
    const siteKit = read('src/pages/site/siteKit.tsx');
    expect(siteKit).not.toMatch(/className="[^"]*animate-glow/);
    expect(siteKit).not.toMatch(/\.spx-card::before\s*\{/);
    expect(siteKit).not.toMatch(/\.spx-sheen::after\s*\{/);

    const layout = read('src/pages/site/SiteLayout.tsx');
    expect(layout).not.toContain('☆');
    expect(layout).not.toMatch(/hover:scale-110/);
  });

  it('keeps CustomerPortal free of hover blur blobs, sub-11px pills, and unverified 24h AI claims hype', () => {
    const customer = read('components/customer/CustomerPortal.tsx');
    expect(customer).not.toMatch(/blur-3xl/);
    expect(customer).not.toMatch(/text-\[8\.5px\]/);
    expect(customer).not.toMatch(/group-hover:scale-110/);
    expect(customer).not.toMatch(/bg-violet-50|bg-sky-50/);
    expect(customer).not.toContain('Photo + AI = instant processing');
  });

  it('keeps B2BDashboard and InsurerDashboard free of generic greeting, Sparkles icon, and raw Unicode decision marks', () => {
    const b2b = read('components/b2b/B2BDashboard.tsx');
    expect(b2b).not.toMatch(/<Sparkles\b/);
    expect(b2b).not.toContain('Welcome back,');
    expect(b2b).not.toMatch(/scale:\s*1\.01/);

    const insurer = read('components/insurer/InsurerDashboard.tsx');
    expect(insurer).not.toContain('✓ Disetujui');
    expect(insurer).not.toContain('✗ Ditolak');
    expect(insurer).not.toContain('? Minta info');
  });
});
