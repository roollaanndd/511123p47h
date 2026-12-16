import { describe, expect, it } from 'vitest';
import {
  B2B_MENU, B2B_SECTIONS, b2bMenuForSection, b2bPathForSection, b2bSectionFromPath, b2bSiblingSections, isB2BPath,
} from '../../components/b2b/b2bRoutes';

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

// v2.32.0 — menu diringkas jadi 7; tiap section tetap punya satu rumah.
describe('menu Portal B2B yang diringkas', () => {
  it('ada tepat 7 menu dan setiap section masuk ke tepat satu menu', () => {
    expect(B2B_MENU).toHaveLength(7);
    const placed = B2B_MENU.flatMap(m => [...m.sections]);
    expect(new Set(placed).size).toBe(placed.length);
    expect([...placed].sort()).toEqual([...B2B_SECTIONS].sort());
  });

  it('id menu unik dan menu berisi satu section memakai id section itu', () => {
    const ids = B2B_MENU.map(m => m.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const m of B2B_MENU) {
      if (m.sections.length === 1) expect(m.id).toBe(m.sections[0]);
      else expect(m.id.startsWith('menu-')).toBe(true);
    }
  });

  it('section lama tetap terbuka di menu barunya', () => {
    expect(b2bMenuForSection('analytics')?.id).toBe('menu-home');
    expect(b2bMenuForSection('workshops')?.id).toBe('menu-fleet');
    expect(b2bMenuForSection('audit')?.id).toBe('menu-account');
    expect(b2bMenuForSection('quotes')?.id).toBe('menu-orders');
    expect(b2bMenuForSection('wacrm')).toBeNull();
    expect(b2bSiblingSections('submissions')).toEqual(['batches', 'submissions', 'quotes']);
    expect(b2bSiblingSections('payments')).toEqual(['payments']);
    expect(b2bSiblingSections('zzz')).toEqual([]);
  });

  it('klik menu Buat pesanan membuka Order Unit lebih dulu', () => {
    expect(b2bMenuForSection('new-unit')?.sections[0]).toBe('new-unit');
  });
});
