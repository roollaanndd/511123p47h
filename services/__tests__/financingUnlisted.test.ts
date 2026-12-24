// Financing Core sengaja TIDAK TERDAFTAR di situs publik.
//
// Permintaannya: hanya yang punya tautannya yang bisa masuk; orang umum tidak
// menemukannya dari website. Itu dijalankan dengan menghapus seluruh pintu
// masuk di SiteLayout, bukan dengan mematikan rutenya.
//
// Kenapa ini butuh uji sendiri: "tautan yang dihapus" adalah jenis perubahan
// yang paling mudah batal tanpa disadari. Satu pekerjaan UI berikutnya yang
// menambahkan kembali tombol "Masuk Pembiayaan" — atau satu entri navbar yang
// dikembalikan sambil menata ulang menu — langsung membuka kembali pintunya,
// dan tidak ada yang akan menyadarinya sampai ada yang menemukannya. Uji ini
// membaca berkas sumbernya langsung, jadi ia berteriak saat itu terjadi.
//
// Sejak DSK-16 (24 Des 2026) tautannya saja tidak cukup: demo hanya terbuka
// untuk peran admin. Rutenya tetap harus hidup supaya admin bisa membukanya.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Language } from '../../types';
import { PublicRoutes } from '../../src/app/routes/public';

const read = (p: string) => readFileSync(resolve(process.cwd(), p), 'utf8');

const siteLayout = read('src/pages/site/SiteLayout.tsx');
const robots = read('public/robots.txt');
const sitemap = read('public/sitemap.xml');
const seo = read('src/seo/seo.ts');

describe('Financing Core tidak terdaftar di situs publik', () => {
  it('tidak ada satu pun rujukan /financing di SiteLayout', () => {
    expect(siteLayout).not.toMatch(/\/financing/);
  });

  it('tidak ada entri navbar untuk financing', () => {
    // NAV_LINKS adalah yang mengisi menu desktop DAN menu mobile sekaligus;
    // satu entri di sini memunculkan dua pintu masuk.
    const navBlock = siteLayout.slice(
      siteLayout.indexOf('const NAV_LINKS'),
      siteLayout.indexOf('const SiteNav'),
    );
    expect(navBlock.length).toBeGreaterThan(0);
    expect(navBlock.toLowerCase()).not.toMatch(/financing|pembiayaan/);
  });

  it('tidak ada tombol "Masuk Pembiayaan" di mana pun di situs', () => {
    expect(siteLayout).not.toMatch(/Masuk Pembiayaan/i);
    expect(siteLayout).not.toMatch(/Financing Login/i);
  });

  it('tidak dipanggil dari halaman situs lain', () => {
    for (const f of [
      'src/pages/site/SiteLayout.tsx',
      'src/pages/HomePage.tsx',
      'src/pages/ProductsPage.tsx',
    ]) {
      let body = '';
      try { body = read(f); } catch { continue; } // halaman opsional
      expect(body, `${f} menautkan ke /financing`).not.toMatch(/go\(['"]\/financing/);
    }
  });
});

describe('gerbang admin dan nama klien', () => {
  const open = (currentUser: { role: string } | null) => PublicRoutes({
    pathname: '/financing', lang: Language.ID, setLang: () => {}, darkMode: false, setDarkMode: () => {},
    navigate: () => {}, onSignIn: () => {}, currentUser,
  });
  // Elemen lazy tidak dirender di sini; cukup dilihat komponen mana yang dipilih.
  const child = (currentUser: { role: string } | null) =>
    (open(currentUser) as { props: { children: { props: Record<string, unknown> } } } | null)?.props.children.props ?? null;

  it('pengunjung mendapat login admin, bukan demo', () => {
    expect(child(null)).toHaveProperty('onLoginSuccess');
  });
  it.each(['CUSTOMER', 'AGENT', 'B2B_CLIENT', 'OPERATOR', 'MARKETING'])('peran %s tidak bisa membuka', (role) => {
    expect(open({ role })).toBeNull();
  });
  it.each(['MASTER_ADMIN', 'ADMIN', 'FINANCE'])('peran %s membuka demo', (role) => {
    expect(child({ role })).toHaveProperty('setLang');
  });
  it('nama calon klien tidak ada di halaman demo', () => {
    for (const f of ['src/pages/FinancingPage.tsx', 'components/wacrm/views/ReportsView.tsx', 'components/wacrm/views/RemindersView.tsx']) {
      expect(read(f), f).not.toMatch(/mutiara/i);
    }
  });
});

describe('tautan langsung harus tetap berfungsi', () => {
  // The route mapping moved to src/app/routes/public.tsx (route split); the
  // dispatcher in src/app/routes/index.tsx must still WIRE that module into
  // the app, or the route would exist in neither bundle.
  const routesPublic = read('src/app/routes/public.tsx');
  const routesIndex = read('src/app/routes/index.tsx');

  it('rutenya masih terdaftar di module rute publik', () => {
    expect(routesPublic).toMatch(/pathname === '\/financing'/);
    expect(routesPublic).toMatch(/FinancingPage/);
  });

  it('kedua bentuk alamat tetap dilayani', () => {
    expect(routesPublic).toMatch(/\/financing\/dashboard/);
  });

  it('module rute publik masih di-wire ke dispatcher rute aplikasi', () => {
    expect(routesIndex).toMatch(/PublicRoutes/);
    expect(routesIndex).toMatch(/from '\.\/public'/);
  });
});

describe('tidak diumumkan ke mesin pencari — maupun ke pembaca robots.txt', () => {
  it('tidak ada di sitemap', () => {
    expect(sitemap).not.toMatch(/financing/i);
  });

  it('TIDAK dicantumkan di robots.txt', () => {
    // Sengaja: robots.txt bisa dibaca siapa pun. Menulis "Disallow: /financing"
    // di sana justru mengumumkan alamat yang ingin disembunyikan. Rutenya sudah
    // noindex lewat jalur lain (uji berikutnya), jadi menyebutnya di sini hanya
    // merugikan.
    expect(robots).not.toMatch(/financing/i);
  });

  it('tetap noindex karena bukan halaman terdaftar di seo.ts', () => {
    // resolveSeo() memulangkan noindexDescriptor untuk path yang tidak dikenal.
    // Jadi begitu /financing masuk PAGES, ia berhenti noindex — itu yang dijaga.
    expect(seo).not.toMatch(/'\/financing'/);
    expect(seo).toMatch(/return noindexDescriptor\(pathname\)/);
  });
});
