import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  bacaPopup, catatPopup, halamanWebBoleh, kunciPopup, layarSibuk, pilihPopup, TAHUN_BARU, type KeadaanPopup,
} from '../popupIklan';
import { GAMBAR_TAHUN_BARU } from '../../components/shared/iklan/AdeganTahunBaru';

const HP = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
const satuJan = Date.parse('2027-01-01T09:00:00+07:00');
const k = (ubah: Partial<KeadaanPopup> = {}): KeadaanPopup => ({
  tempat: 'web', path: '/', search: '', referrer: '', halamanKe: 1, ua: HP, otomatis: false, catatan: {}, now: satuJan, ...ubah,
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
    for (const g of GAMBAR_TAHUN_BARU) expect(existsSync(join(akar, g)), g).toBe(true);
    expect(GAMBAR_TAHUN_BARU.reduce((n, g) => n + statSync(join(akar, g)).size, 0)).toBeLessThan(200 * 1024);
  });
  it('gerak berhenti bila perangkat memintanya', () => {
    const css = readFileSync(join(__dirname, '../../src/styles/popup-iklan.css'), 'utf8');
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.pi-tirai, \.pi-tirai \*/);
  });
});
