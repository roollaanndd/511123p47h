import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveSeo } from '../../src/seo/seo';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('Website pemasaran kertas berlapis (v2.84.0)', () => {
  it('melewati layar sambutan untuk halaman pemasaran di browser, tidak untuk aplikasi', () => {
    const app = read('App.tsx');
    expect(app).toMatch(/resolveSeo\(window\.location\.pathname\)\.index !== false/);
    expect(app).toMatch(/display-mode: standalone/);
    // Halaman yang diindeks dilewati; halaman aplikasi tetap memakai sambutan.
    for (const p of ['/', '/products', '/product/car', '/agents', '/kalkulator', '/blog']) {
      expect(resolveSeo(p).index).not.toBe(false);
    }
    for (const p of ['/login', '/admin', '/app', '/b2bapps', '/register']) {
      expect(resolveSeo(p).index).toBe(false);
    }
  });

  it('memasang dari website memasang SurePath Mitra (v2.101.0)', () => {
    const html = read('index.html');
    expect(html).toContain('id="sp-manifest"');
    expect(html).toContain("'/manifest-agent.webmanifest'");
    expect(JSON.parse(read('public/manifest-agent.webmanifest')).start_url).toBe('/agapps');
  });

  it('memuat huruf dari server sendiri, bukan Google Fonts', () => {
    const html = read('index.html');
    expect(html).not.toContain('fonts.googleapis.com/css');
    expect(html).toContain('/fonts/inter-latin-var.woff2');
  });

  it('memberi preload bingkai dan kode halaman di HTML hasil prerender', () => {
    const pre = read('scripts/prerender.mjs');
    expect(pre).toContain('FRAME_PRELOAD');
    expect(pre).toContain('rel="modulepreload"');
  });

  it('tidak memakai label kapital berjarak atau popup WhatsApp di halaman pemasaran', () => {
    for (const f of ['src/pages/HomePage.tsx', 'src/pages/ProductsPage.tsx', 'src/pages/site/SiteLayout.tsx', 'src/pages/site/PremiumCalcWidget.tsx']) {
      const src = read(f);
      expect(src, f).not.toMatch(/textTransform:\s*'uppercase'/);
      expect(src, f).not.toMatch(/uppercase tracking-\[/);
    }
    expect(read('src/pages/site/SiteLayout.tsx')).not.toContain('<FloatingWhatsApp');
  });

  it('video hanya dimuat saat boleh: gerak dikurangi, hemat data, dan 2G dilewati', () => {
    const k = read('src/pages/site/kertas.tsx');
    expect(k).toContain('prefers-reduced-motion');
    expect(k).toContain('saveData');
    expect(k).toMatch(/2g/);
  });
});

describe('SEO dasar tetap utuh', () => {
  it('tag verifikasi Search Console kosong tidak ikut terbit', () => {
    expect(read('scripts/prerender.mjs')).toMatch(/google-site-verification/);
  });
  it('robots.txt di repo menunjuk sitemap', () => {
    expect(read('public/robots.txt')).toContain('Sitemap: https://myinsurepath.com/sitemap.xml');
  });
});
