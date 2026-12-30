import { beforeEach, describe, expect, it } from 'vitest';
import {
  alamatBukaChrome, bacaCatatan, bolehTerbukaSendiri, catatAjakan, dariMesinPencari, dimintaLewatAlamat,
  hitungHalaman, jalurPasang, perayap, tampilBilah, type KeadaanAjakan,
} from '../ajakanPasang';

// Aturan ajakan memasang SurePath Mitra di website (v2.101.0).

const UA = {
  chrome: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36',
  safari26: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1',
  safari18: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  chromeIos: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/143.0.0.0 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
};
const alat = (ua: string, lain: Partial<Parameters<typeof jalurPasang>[0]> = {}) =>
  jalurPasang({ ua, ios: false, android: false, dalamAplikasi: false, bisaLangsung: false, ...lain });

describe('jalurPasang', () => {
  it('memilih pemasangan langsung begitu browser siap', () => {
    expect(alat(UA.chrome, { android: true, bisaLangsung: true })).toBe('langsung');
  });
  it('Android: menu Chrome, atau pindah ke Chrome dari browser lain', () => {
    expect(alat(UA.chrome, { android: true })).toBe('menu-chrome');
    expect(alat(UA.samsung, { android: true })).toBe('pindah-chrome');
    expect(alat(UA.chrome, { android: true, dalamAplikasi: true })).toBe('pindah-chrome');
  });
  it('iPhone: letak tombol Bagikan mengikuti versi Safari', () => {
    expect(alat(UA.safari26, { ios: true })).toBe('safari-titik');
    expect(alat(UA.safari18, { ios: true })).toBe('safari-bagikan');
    expect(alat(UA.chromeIos, { ios: true })).toBe('ios-bagikan');
    expect(alat(UA.ipad, { ios: true })).toBe('ios-bagikan');
    expect(alat(UA.safari26, { ios: true, dalamAplikasi: true })).toBe('pindah-safari');
  });
  it('komputer tidak diajak', () => expect(alat('Mozilla/5.0 (X11; Linux x86_64) Chrome/143')).toBe('lain'));
});

describe('kapan lembarnya terbuka sendiri', () => {
  const dasar: KeadaanAjakan = {
    terpasang: false, hp: true, jalur: 'menu-chrome', path: '/', diminta: false, dariPencarian: false,
    halamanKe: 1, perayap: false, catatan: null, now: Date.UTC(2027, 0, 10),
  };
  const HARI = 86_400_000;

  it('kunjungan pertama di HP: terbuka', () => expect(bolehTerbukaSendiri(dasar)).toBe(true));
  it('sudah terpasang atau di komputer: tidak ada ajakan sama sekali', () => {
    for (const k of [{ terpasang: true }, { hp: false }, { jalur: 'lain' as const }]) {
      expect(bolehTerbukaSendiri({ ...dasar, ...k })).toBe(false);
      expect(tampilBilah({ ...dasar, ...k })).toBe(false);
    }
  });
  it('dari mesin pencari: baru di halaman kedua, perayap tidak pernah', () => {
    expect(bolehTerbukaSendiri({ ...dasar, dariPencarian: true })).toBe(false);
    expect(bolehTerbukaSendiri({ ...dasar, dariPencarian: true, halamanKe: 2 })).toBe(true);
    expect(bolehTerbukaSendiri({ ...dasar, perayap: true })).toBe(false);
  });
  it('halaman hukum tenang, kecuali diminta lewat alamat', () => {
    expect(bolehTerbukaSendiri({ ...dasar, path: '/privacy' })).toBe(false);
    expect(bolehTerbukaSendiri({ ...dasar, path: '/privacy', diminta: true })).toBe(true);
  });
  it('jedanya 1, 3, lalu 7 hari', () => {
    const lagi = (count: number, hari: number) => bolehTerbukaSendiri({ ...dasar, catatan: { count, at: dasar.now - hari * HARI } });
    expect([lagi(1, 0.9), lagi(1, 1), lagi(2, 2.9), lagi(2, 3), lagi(9, 6.9), lagi(9, 7)]).toEqual([false, true, false, true, false, true]);
  });
});

describe('catatan di HP pengunjung', () => {
  beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });
  it('menghitung ajakan dan tahan isi yang rusak', () => {
    expect(bacaCatatan()).toBeNull();
    catatAjakan(10); catatAjakan(20);
    expect(bacaCatatan()).toEqual({ at: 20, count: 2 });
    localStorage.setItem('sp_web_pasang', '{rusak');
    expect(bacaCatatan()).toBeNull();
  });
  it('muat ulang halaman yang sama bukan halaman baru', () => {
    expect([hitungHalaman('/'), hitungHalaman('/'), hitungHalaman('/agents')]).toEqual([1, 1, 2]);
  });
});

describe('alamat', () => {
  it('membuka Chrome dengan jalan pulang bila Chrome tidak ada', () => {
    const u = alamatBukaChrome('myinsurepath.com');
    expect(u).toMatch(/^intent:\/\/myinsurepath\.com\/\?pasang=1#Intent;scheme=https;package=com\.android\.chrome;/);
    expect(decodeURIComponent(u)).toContain('S.browser_fallback_url=https://myinsurepath.com/?pasang=1;end');
  });
  it('mengenali permintaan, mesin pencari dan perayap', () => {
    expect([dimintaLewatAlamat('?pasang=1'), dimintaLewatAlamat('?a=pasang')]).toEqual([true, false]);
    expect(['https://www.google.co.id/', 'https://www.bing.com/', 'android-app://com.google.android.googlequicksearchbox/'].every(dariMesinPencari)).toBe(true);
    expect(['', 'https://l.instagram.com/', 'https://googlepalsu.id/', 'bukan alamat'].some(dariMesinPencari)).toBe(false);
    expect(perayap('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)')).toBe(true);
    expect(perayap(UA.chrome)).toBe(false);
  });
});
