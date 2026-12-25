import { describe, expect, it } from 'vitest';
import { B2B_SECTIONS, b2bBerkasFromPath, b2bBerkasPath, b2bPathForSection, b2bSectionFromPath, isB2BPath } from '../../components/b2b/b2bRoutes';

// v2.23.0 — Portal B2B ikut punya alamat halaman per menu (pola Admin CMS).
describe('alamat halaman Portal B2B', () => {
  it('setiap menu bolak-balik ke alamatnya sendiri', () => {
    const paths = B2B_SECTIONS.map(b2bPathForSection);
    expect(new Set(paths).size).toBe(paths.length);
    for (const s of B2B_SECTIONS) expect(b2bSectionFromPath(b2bPathForSection(s))).toBe(s);
  });

  it('dashboard ada di /b2bapps, menu lain di /b2bapps/<menu>', () => {
    expect(b2bPathForSection('dashboard')).toBe('/b2bapps');
    expect(b2bPathForSection('quotes')).toBe('/b2bapps/quotes');
    expect(b2bSectionFromPath('/b2bapps/quotes/')).toBe('quotes');
  });

  it('alamat tak dikenal atau di luar wilayah tidak menebak menu', () => {
    expect(b2bSectionFromPath('/b2bapps/zzz')).toBeNull();
    expect(b2bSectionFromPath('/b2bappsx')).toBeNull();
    expect(b2bSectionFromPath('/admin/quotes')).toBeNull();
    expect(isB2BPath('/b2bapps/quotes')).toBe(true);
    expect(isB2BPath('/b2bappsx')).toBe(false);
  });

  it('satu berkas punya alamatnya sendiri di Beranda; id yang aneh ditolak', () => {
    const id = 'batch-00000000-0000-4000-8000-0000000000b1';
    expect(b2bBerkasPath(id)).toBe(`/b2bapps/berkas/${id}`);
    expect(b2bBerkasFromPath(`/b2bapps/berkas/${id}/`)).toBe(id);
    expect(b2bSectionFromPath(`/b2bapps/berkas/${id}`)).toBe('dashboard');
    for (const aneh of ['../admin', 'batch-1?x=<b>', 'token-00000000-0000-4000-8000-0000000000b1', '']) {
      expect(b2bBerkasPath(aneh)).toBe('/b2bapps');
      expect(b2bBerkasFromPath(`/b2bapps/berkas/${aneh}`)).toBeNull();
    }
  });

  it('daftar section sama dengan tipe Section di B2BPortal (anti-drift)', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const src = readFileSync(resolve(__dirname, '../../components/b2b/B2BPortal.tsx'), 'utf8');
    const block = src.slice(src.indexOf('type Section ='), src.indexOf(';', src.indexOf('type Section =')));
    const ids = [...block.matchAll(/'([a-z-]+)'/g)].map(m => m[1]).sort();
    expect(ids).toEqual([...B2B_SECTIONS].sort());
  });

  it('login dari alamat menu B2B meminta login lalu tetap di menu itu', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const routes = readFileSync(resolve(__dirname, '../../src/app/routes/b2b.tsx'), 'utf8');
    const app = readFileSync(resolve(__dirname, '../../App.tsx'), 'utf8');
    expect(routes).toContain("pathname.startsWith('/b2bapps/')");
    expect(app).toContain("b2bEntryEligible && entryPath.startsWith('/b2bapps/')");
  });
});
