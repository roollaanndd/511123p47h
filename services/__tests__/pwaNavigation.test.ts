import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { PORTAL_SHELLS, PORTAL_SHELL_PATTERNS, portalShellFor } from '../pwaNavigation';

// v2.68.0: service worker dulu menjawab navigasi /agapps dengan index.html situs,
// sehingga Chrome membaca manifest situs dan tidak pernah menawarkan pasang
// Apps Mitra. Uji ini menjaga daftar cangkang portal tetap sama dengan
// vercel.json dan setiap cangkang tetap menautkan manifestnya sendiri.

const root = path.resolve(__dirname, '..', '..');

describe('portalShellFor', () => {
  it('memetakan alamat portal ke cangkang HTML-nya', () => {
    expect(portalShellFor('/agapps')).toBe('agent.html');
    expect(portalShellFor('/agapps/')).toBe('agent.html');
    expect(portalShellFor('/agentapp')).toBe('agent.html');
    expect(portalShellFor('/custapp')).toBe('customer.html');
    expect(portalShellFor('/operatorapp')).toBe('operator.html');
    expect(portalShellFor('/admin')).toBe('admin.html');
    expect(portalShellFor('/admin/keuangan/komisi')).toBe('admin.html');
  });

  it('tidak menangkap halaman situs atau alamat yang hanya berawalan sama', () => {
    for (const p of ['/', '/about', '/products', '/blog/x', '/administrasi', '/agappsx', '/b2bapps', '/insurerapp']) {
      expect(portalShellFor(p)).toBeNull();
    }
  });

  it('denylist berlaku juga untuk alamat dengan query', () => {
    expect(PORTAL_SHELL_PATTERNS.some(re => re.test('/agapps?utm_source=wa'))).toBe(true);
  });
});

describe('selaras dengan vercel.json dan manifest', () => {
  const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')) as {
    rewrites: { source: string; destination: string }[];
  };

  it.each(PORTAL_SHELLS.map(s => [s.prefix, s.html]))('%s ditulis ulang ke %s oleh Vercel', (prefix, html) => {
    expect(vercel.rewrites.some(r => r.source === prefix && r.destination === `/${html}`)).toBe(true);
  });

  it('agent.html menautkan manifest Apps Mitra yang scope-nya /agapps', () => {
    const htmlSrc = readFileSync(path.join(root, 'agent.html'), 'utf8');
    expect(htmlSrc).toContain('href="/manifest-agent.webmanifest"');
    const manifest = JSON.parse(readFileSync(path.join(root, 'public', 'manifest-agent.webmanifest'), 'utf8'));
    expect(manifest.start_url).toBe('/agapps');
    expect(manifest.scope).toBe('/agapps');
    expect(manifest.id).not.toBe('/');
    const sizes = (manifest.icons as { sizes: string }[]).map(i => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
  });

  it('vite.config.ts memakai denylist dan rute NetworkFirst untuk cangkang portal', () => {
    const cfg = readFileSync(path.join(root, 'vite.config.ts'), 'utf8');
    expect(cfg).toContain('navigateFallbackDenylist: PORTAL_SHELL_PATTERNS');
    expect(cfg).toContain("cacheName: 'sp-portal-shells'");
  });
});
