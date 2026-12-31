import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  bacaPopup, catatPembukaan, catatPopup, halamanWebBoleh, JEDA, KUNCI_BUKA, kunciPopup, layarSibuk, pernahMain, pilihPopup, TAHUN_BARU, ULANG_GAME, type KeadaanPopup,
} from '../popupIklan';
import { GAMBAR_GAME } from '../../components/shared/iklan/AdeganGame';
import { GAMBAR_TAHUN_BARU } from '../../components/shared/iklan/AdeganTahunBaru';
import { AGENT_GAMES } from '../../components/agent/game/registry';

const HP = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const satuJan = Date.parse('2027-01-01T09:00:00+07:00');
const k = (ubah: Partial<KeadaanPopup> = {}): KeadaanPopup => ({
  tempat: 'web', path: '/', search: '', referrer: '', halamanKe: 1, ua: HP, otomatis: false, catatan: {}, sudahMain: false, now: satuJan, ...ubah,
});
const id = (ubah?: Partial<KeadaanPopup>) => pilihPopup(k(ubah))?.id ?? null;

describe('ucapan Tahun Baru', () => {
  it('tampil di website dan di aplikasi selama masanya, lalu berhenti sendiri', () => {
    expect(id()).toBe('tahun-baru');
    expect(id({ tempat: 'app', path: '/agapps' })).toBe('tahun-baru');
    expect(id({ now: TAHUN_BARU.mulai - 1 })).toBeNull();
    expect(id({ now: Date.parse('2027-01-07T23:59:59+07:00') })).toBe('tahun-baru');
    expect(id({ now: Date.parse('2027-01-08T00:00:00+07:00') })).toBeNull();
  });

  it('sekali per tempat: yang sudah melihatnya di website tetap disapa sekali di aplikasi', () => {
    const catatan = { [kunciPopup('tahun-baru', 'web')]: { n: 1, at: satuJan } };
    expect(id({ catatan })).toBeNull();
    expect(id({ catatan, tempat: 'app', path: '/agapps' })).toBe('tahun-baru');
  });

  it('tidak tampil di halaman isian, hukum, dan akun', () => {
    for (const path of ['/contact', '/kalkulator', '/privacy', '/terms', '/refund', '/hapus-akun', '/financing', '/b2bapps', '/q/abc', '/payment/1', '/sppa/x']) {
      expect(halamanWebBoleh(path), path).toBe(false);
    }
    for (const path of ['/', '/products', '/ai', '/how-it-works', '/about', '/blog', '/blog/tips-mobil', '/product/car', '/agents']) {
      expect(halamanWebBoleh(path), path).toBe(true);
    }
  });

  it('menunggu halaman kedua untuk pengunjung dari mesin pencari, dan melewati perayap serta uji otomatis', () => {
    expect(id({ referrer: 'https://www.google.com/' })).toBeNull();
    expect(id({ referrer: 'https://www.google.com/', halamanKe: 2 })).toBe('tahun-baru');
    expect(id({ ua: 'Mozilla/5.0 (compatible; Googlebot/2.1)' })).toBeNull();
    expect(id({ otomatis: true })).toBeNull();
  });

  it('mengalah pada alamat yang meminta hal lain, dan bisa dilihat lagi lewat ?popup=', () => {
    expect(id({ search: '?pasang=1' })).toBeNull();
    expect(id({ search: '?utm=x&code=abc' })).toBeNull();
    expect(pilihPopup(k({ search: '?popup=tahun-baru', otomatis: true, now: 0 }))).toEqual({ id: 'tahun-baru', diminta: true });
    expect(id({ search: '?popup=lain' })).toBe('tahun-baru');
  });
});

describe('ajakan main', () => {
  const tb = kunciPopup('tahun-baru', 'app');
  const game = kunciPopup('game', 'app');
  const app = (ubah: Partial<KeadaanPopup>) => id({ tempat: 'app', path: '/agapps', ...ubah });

  it('menyusul ucapan Tahun Baru setelah jedanya, bukan di pembukaan yang sama', () => {
    expect(app({ catatan: { [tb]: { n: 1, at: satuJan - JEDA + 1 } } })).toBeNull();
    expect(app({ catatan: { [tb]: { n: 1, at: satuJan - JEDA } } })).toBe('game');
  });

  it('tidak menyapa mitra yang baru pertama kali membuka aplikasi', () => {
    const nanti = TAHUN_BARU.selesai + 1;
    expect(app({ now: nanti })).toBeNull();
    expect(app({ now: nanti, catatan: { [KUNCI_BUKA]: { n: 1, at: nanti - 60_000 } } })).toBeNull();
    expect(app({ now: nanti, catatan: { [KUNCI_BUKA]: { n: 1, at: nanti - JEDA } } })).toBe('game');
  });

  it('sekali lagi seminggu kemudian hanya bila belum pernah main, lalu selesai', () => {
    const now = TAHUN_BARU.selesai + 1;
    const c = (n: number, at: number) => ({ [KUNCI_BUKA]: { n: 1, at: 0 }, [game]: { n, at } });
    expect(app({ now, catatan: c(1, now - ULANG_GAME + 1) })).toBeNull();
    expect(app({ now, catatan: c(1, now - ULANG_GAME) })).toBe('game');
    expect(app({ now, catatan: c(1, now - ULANG_GAME), sudahMain: true })).toBeNull();
    expect(app({ now, catatan: c(2, now - 9 * ULANG_GAME) })).toBeNull();
  });

  it('tidak pernah di website, juga lewat alamat', () => {
    const now = TAHUN_BARU.selesai + 1;
    expect(id({ now, catatan: { [KUNCI_BUKA]: { n: 1, at: 0 } } })).toBeNull();
    expect(id({ now, search: '?popup=game' })).toBeNull();
    expect(pilihPopup(k({ now, tempat: 'app', path: '/agapps', search: '?popup=game' }))).toEqual({ id: 'game', diminta: true });
  });
});

describe('catatan di perangkat', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('menghitung tampilnya dan tahan terhadap isi yang rusak', () => {
    catatPopup('tahun-baru', 'app', 100);
    catatPopup('tahun-baru', 'app', 200);
    expect(bacaPopup()).toEqual({ 'tahun-baru-2027:app': { n: 2, at: 200 } });
    localStorage.setItem('sp_popup_iklan', '{rusak');
    expect(bacaPopup()).toEqual({});
    localStorage.setItem('sp_popup_iklan', '{"x":{"n":"1"},"y":null}');
    expect(bacaPopup()).toEqual({});
  });

  it('mengingat pembukaan pertama saja, dan tahu gamenya pernah dimainkan', () => {
    catatPembukaan(100);
    catatPembukaan(200);
    expect(bacaPopup()).toEqual({ [KUNCI_BUKA]: { n: 1, at: 100 } });
    expect(pernahMain()).toBe(false);
    localStorage.setItem('surepath:agent-game:ular:a1', '{"version":1}');
    expect(pernahMain()).toBe(true);
  });
});

describe('menunggu giliran', () => {
  afterEach(() => { document.body.innerHTML = ''; });
  it('menunggu selama ada lembar lain atau isian yang sedang diketik', () => {
    expect(layarSibuk()).toBe(false);
    document.body.innerHTML = '<div role="dialog" aria-modal="true"></div>';
    expect(layarSibuk()).toBe(true);
    document.body.innerHTML = '<input id="a">';
    document.getElementById('a')!.focus();
    expect(layarSibuk()).toBe(true);
  });
});

describe('ringan', () => {
  it('semua gambar adegannya ada dan jumlahnya di bawah 200 KB', () => {
    const akar = join(__dirname, '../../public');
    for (const daftar of [GAMBAR_TAHUN_BARU, GAMBAR_GAME]) {
      for (const g of daftar) expect(existsSync(join(akar, g)), g).toBe(true);
      expect(daftar.reduce((n, g) => n + statSync(join(akar, g)).size, 0)).toBeLessThan(200 * 1024);
    }
  });
  it('jumlah game di kalimat dan di lantai ubinnya mengikuti daftar game', () => {
    expect(readFileSync(join(__dirname, '../../components/shared/iklan/PopupGame.tsx'), 'utf8')).toContain(`ada ${AGENT_GAMES.length} game singkat`);
    expect(GAMBAR_GAME.filter(g => g.includes('/ubin-'))).toHaveLength(AGENT_GAMES.length);
  });
  it('gerak berhenti bila perangkat memintanya', () => {
    const css = readFileSync(join(__dirname, '../../src/styles/popup-iklan.css'), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.pi-tirai, \.pi-tirai \*/);
  });
});
