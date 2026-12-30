import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { PORTAL_SHELLS, PORTAL_SHELL_PATTERNS, SITUS_RE, manifestSitus, portalShellFor, selaraskanManifest } from '../pwaNavigation';

// v2.70.0: service worker dulu menjawab navigasi /agapps dengan index.html situs,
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
    expect(cfg).toContain('navigateFallbackDenylist: [...PORTAL_SHELL_PATTERNS,');
    expect(cfg).toContain("cacheName: 'sp-portal-shells'");
  });
});

// v2.101.0: website memasang SurePath Mitra; portal dan tautan klien yang juga
// dilayani index.html tetap memakai manifest lamanya.
describe('manifest di cangkang situs', () => {
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');

  it.each(['/', '/agents', '/products', '/kalkulator', '/blog/tips', '/privacy', '/pasang', '/agapps'])('%s memasang SurePath Mitra', p => {
    expect(manifestSitus(p)).toBe('/manifest-agent.webmanifest');
  });

  it.each(['/q/ABC', '/sppa/x', '/payment/success', '/polis/x', '/review/1', '/custapp', '/b2bapps', '/insurerapp', '/admin', '/agentsx'])('%s tidak berubah', p => {
    expect(manifestSitus(p)).toBe('/manifest.webmanifest');
  });

  it('skrip di index.html memakai pola yang sama', () => {
    expect(html).toContain(SITUS_RE.source);
  });

  it('menyelaraskan tautan manifest saat berpindah halaman, dan diam bila tidak ada', () => {
    expect(() => selaraskanManifest('/')).not.toThrow();
    document.head.innerHTML = '<link rel="manifest" id="sp-manifest" href="/manifest.webmanifest">';
    const link = document.getElementById('sp-manifest')!;
    selaraskanManifest('/agents');
    expect(link.getAttribute('href')).toBe('/manifest-agent.webmanifest');
    selaraskanManifest('/q/ABC');
    expect(link.getAttribute('href')).toBe('/manifest.webmanifest');
    document.head.innerHTML = '';
  });

  it('/pasang dialihkan ke website dengan lembar pasang terbuka', () => {
    const vercel = JSON.parse(readFileSync(path.join(root, 'vercel.json'), 'utf8')) as { redirects: { source: string; destination: string }[] };
    expect(vercel.redirects.find(r => r.source === '/pasang')?.destination).toBe('/?pasang=1');
  });
});
