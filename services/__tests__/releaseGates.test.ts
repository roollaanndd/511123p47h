// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (p: string) => readFileSync(resolve(__dirname, '../..', p), 'utf8');

describe('cache berkas statis di vercel.json (PLT-18)', () => {
  const rules = (JSON.parse(read('vercel.json')).headers as { source: string; headers: { key: string; value: string }[] }[]);
  // Tepat satu aturan cache per alamat, supaya hasilnya tidak bergantung urutan.
  const cacheFor = (path: string) => {
    const values = rules.filter(r => new RegExp(`^${r.source}$`).test(path))
      .flatMap(r => r.headers).filter(h => h.key === 'Cache-Control');
    expect(values, path).toHaveLength(1);
    return values[0].value;
  };

  it('berkas ber-hash di /assets tetap setahun immutable, termasuk gambar', () => {
    for (const p of ['/assets/index-abc.js', '/assets/a-abc.css', '/assets/foto-abc.png']) expect(cacheFor(p)).toContain('immutable');
  });
  it('gambar tanpa hash bisa berganti dalam sehari', () => {
    for (const p of ['/logo.png', '/insurer-logos/sompo.png', '/art/agent-hero.svg']) {
      expect(cacheFor(p)).toBe('public, max-age=86400, stale-while-revalidate=604800');
    }
  });
});

describe('gerbang CI', () => {
  it('penjaga teks kecil juga mengenali ukuran rem', () => {
    const source = read('scripts/check-design-polish.mjs').match(/'tiny-text': \{ kind: 'ratchet', re: \/(.+?)\/g,/)![1];
    const tiny = (size: string) => new RegExp(source).test(`text-[${size}]`);
    for (const size of ['10px', '9.5px', '0.45rem', '.5rem', '0.6rem', '0.65rem', '0.68rem', '0.687rem']) expect(tiny(size), size).toBe(true);
    for (const size of ['11px', '13px', '0.6875rem', '0.7rem', '0.75rem', '1rem', '1.05rem']) expect(tiny(size), size).toBe(false);
  });

  it('ci.yml menjalankan semua penjaga', () => {
    const ci = read('.github/workflows/ci.yml');
    for (const s of ['check-design-polish.mjs', 'check-email-templates.mjs', 'sync-android-version.mjs --check', 'check-migrations.mjs', 'check-edge-functions.mjs', 'npm run build']) expect(ci).toContain(s);
    expect(JSON.parse(read('package.json')).scripts.build).toContain('npm run check:pwa');
  });

  it('build rilis Android gagal tanpa secret Supabase, dan artefak tidak diunggah dari backend tiruan (PLT-19)', () => {
    const wf = read('.github/workflows/android-native-build.yml');
    expect(wf.indexOf('Require the production backend')).toBeGreaterThan(-1);
    expect(wf.indexOf('Require the production backend')).toBeLessThan(wf.indexOf('npm run build:android'));
    expect(wf).toMatch(/name: Upload Android release artifacts\n\s+if: steps\.backend\.outputs\.real == 'true'/);
  });
});
