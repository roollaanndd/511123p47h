import { describe, it, expect, beforeEach } from 'vitest';
import {
  shouldAutoAsk, shouldShowHomeCard, recordAsk, readAskRecord,
  markAppOpenedBefore, appOpenedBefore, iosShareIsInMoreMenu, safariMajorVersion,
  type NudgeInput,
} from '../agentInstall';

const DAY = 24 * 60 * 60 * 1000;
const base: NudgeInput = {
  installed: false, method: 'native', onboarded: true, mobile: true,
  appOpenedBefore: false, last: null, now: 10 * DAY,
};

describe('agentInstall — kapan meminta agen memasang aplikasi', () => {
  beforeEach(() => localStorage.clear());

  it('meminta segera setelah onboarding bila belum pernah diminta', () => {
    expect(shouldAutoAsk(base)).toBe(true);
  });

  it('diam selama onboarding masih terbuka (tidak ada dua ajakan sekaligus)', () => {
    expect(shouldAutoAsk({ ...base, onboarded: false })).toBe(false);
  });

  it('diam bila sudah terpasang, di desktop, atau browser tidak bisa memasang', () => {
    expect(shouldAutoAsk({ ...base, installed: true })).toBe(false);
    expect(shouldAutoAsk({ ...base, mobile: false })).toBe(false);
    expect(shouldAutoAsk({ ...base, method: 'unsupported' })).toBe(false);
  });

  it('tidak menagih agen iOS yang sudah memasang tetapi membuka tab Safari', () => {
    expect(shouldAutoAsk({ ...base, method: 'ios-safari', appOpenedBefore: true })).toBe(false);
  });

  it('jeda makin panjang: 1 → 3 → 7 hari, lalu tetap 7', () => {
    const at = 10 * DAY;
    expect(shouldAutoAsk({ ...base, last: { at, count: 1 }, now: at + DAY - 1 })).toBe(false);
    expect(shouldAutoAsk({ ...base, last: { at, count: 1 }, now: at + DAY })).toBe(true);
    expect(shouldAutoAsk({ ...base, last: { at, count: 2 }, now: at + 2 * DAY })).toBe(false);
    expect(shouldAutoAsk({ ...base, last: { at, count: 2 }, now: at + 3 * DAY })).toBe(true);
    expect(shouldAutoAsk({ ...base, last: { at, count: 9 }, now: at + 6 * DAY })).toBe(false);
    expect(shouldAutoAsk({ ...base, last: { at, count: 9 }, now: at + 7 * DAY })).toBe(true);
  });

  it('kartu Beranda tampil di ponsel sampai terpasang', () => {
    expect(shouldShowHomeCard({ installed: false, method: 'ios-safari', mobile: true })).toBe(true);
    expect(shouldShowHomeCard({ installed: true, method: 'native', mobile: true })).toBe(false);
    expect(shouldShowHomeCard({ installed: false, method: 'native', mobile: false })).toBe(false);
  });

  it('catatan permintaan disimpan dan bertambah', () => {
    expect(readAskRecord()).toBeNull();
    recordAsk(100);
    expect(recordAsk(200)).toEqual({ at: 200, count: 2 });
  });

  it('catatan server "sudah punya aplikasi" ditimpa tiap sesi', () => {
    expect(appOpenedBefore()).toBe(false);
    markAppOpenedBefore(true);
    expect(appOpenedBefore()).toBe(true);
    markAppOpenedBefore(false);
    expect(appOpenedBefore()).toBe(false);
  });

  it('tidak menyimpan id akun di localStorage', () => {
    recordAsk(1); markAppOpenedBefore(true);
    expect(Object.keys(localStorage).some(k => k.includes(':'))).toBe(false);
  });

  it('Safari 26 menaruh Bagikan di menu ⋯; versi lama di bilah bawah', () => {
    const s26 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
    const s18 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
    expect(safariMajorVersion(s26)).toBe(26);
    expect(iosShareIsInMoreMenu(s26)).toBe(true);
    expect(iosShareIsInMoreMenu(s18)).toBe(false);
    expect(iosShareIsInMoreMenu('Mozilla/5.0 (iPhone) CriOS/131.0')).toBe(false);
  });
});
