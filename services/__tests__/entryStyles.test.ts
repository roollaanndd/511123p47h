import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';

// Situs memakai index.tsx, portal memakai src/entries/boot.tsx. Berkas gaya yang
// hanya diimpor index.tsx tidak ikut termuat saat Apps Mitra dibuka langsung di
// /agapps atau dari ikonnya, dan server pengembangan menyembunyikannya karena
// melayani index.html untuk semua alamat.

const root = path.resolve(__dirname, '..', '..');
const read = (p: string) => readFileSync(path.join(root, p), 'utf8');

/** Berkas .css yang diimpor sebuah modul, sebagai alamat dari akar repo. */
const gaya = (berkas: string) =>
  [...read(berkas).matchAll(/^import\s+['"]([^'"]+\.css)['"]/gm)]
    .map(m => path.posix.join(path.posix.dirname(berkas), m[1]));

describe('gaya dasar di setiap pintu masuk', () => {
  it('boot.tsx memuat gaya dasar yang sama dengan index.tsx, dengan urutan yang sama', () => {
    expect(gaya('index.tsx')).toContain('src/styles/sp-clear.css');
    expect(gaya('src/entries/boot.tsx')).toEqual(gaya('index.tsx'));
  });

  it('semua pintu masuk portal lewat boot.tsx', () => {
    const pintu = readdirSync(path.join(root, 'src/entries')).filter(f => f !== 'boot.tsx');
    expect(pintu.length).toBeGreaterThan(0);
    for (const f of pintu) expect(read(`src/entries/${f}`)).toContain("from './boot'");
  });
});
