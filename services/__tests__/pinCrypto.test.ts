// Kripto PIN v2.9.16 — satu implementasi dipakai gateway (Deno) dan test
// (Node). Pastikan PIN mentah tidak bisa dipulihkan dari hash/salt dan OTP
// reset selalu 6 digit angka.
import { describe, it, expect } from 'vitest';
import {
  hashPin, isValidPin, makePinRecord, newOtp, newPinSalt,
  isLegacyPinHash, pepperPinHash, timingSafeEqual, verifyPin, verifyPinRecord,
} from '../../supabase/functions/_shared/pin';

describe('isValidPin — tepat 6 digit angka', () => {
  it('menerima PIN dengan leading zero', () => {
    expect(isValidPin('000000')).toBe(true);
    expect(isValidPin('123456')).toBe(true);
  });

  it('menolak panjang, huruf, whitespace, dan tipe lain', () => {
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('1234567')).toBe(false);
    expect(isValidPin('12a456')).toBe(false);
    expect(isValidPin(' 12345')).toBe(false);
    expect(isValidPin(123456)).toBe(false);
    expect(isValidPin(null)).toBe(false);
  });
});

const KEY = 'secret-server-uji';
const legacy = async (pin: string) => { const salt = newPinSalt(); return { hash: await hashPin(pin, salt), salt }; };

describe('catatan PIN v2: PBKDF2 210k + salt 16 byte + kunci server', () => {
  it('hash tetap 44 karakter dan salt 24, sesuai CHECK di tabel', async () => {
    const rec = await makePinRecord('123456', KEY);
    expect(rec.hash).toHaveLength(44);
    expect(rec.salt).toHaveLength(24);
    expect(rec.hash).toMatch(/^2[A-Za-z0-9+/]{43}$/);
    expect(isLegacyPinHash(rec.hash)).toBe(false);
  });

  it('salt acak: PIN sama dua kali menghasilkan hash berbeda', async () => {
    const a = await makePinRecord('123456', KEY);
    const b = await makePinRecord('123456', KEY);
    expect(a.salt).not.toBe(b.salt);
    expect(a.hash).not.toBe(b.hash);
  });

  it('PIN benar tidak bisa dicocokkan dengan hash dan salt saja, tanpa kunci server', async () => {
    const rec = await makePinRecord('135790', KEY);
    expect(await verifyPin('135790', rec.hash, rec.salt)).toBe(false);
    expect((await verifyPinRecord('135790', rec.hash, rec.salt, ['kunci-lain'])).ok).toBe(false);
    expect(await verifyPinRecord('135790', rec.hash, rec.salt, [KEY])).toEqual({ ok: true, upgrade: null });
    expect((await verifyPinRecord('135791', rec.hash, rec.salt, [KEY])).ok).toBe(false);
  });

  it('format lama diterima dan dinaikkan; hasilnya sama dengan membungkus tanpa PIN', async () => {
    const old = await legacy('135790');
    expect(isLegacyPinHash(old.hash)).toBe(true);
    const r = await verifyPinRecord('135790', old.hash, old.salt, [KEY]);
    expect(r).toEqual({ ok: true, upgrade: await pepperPinHash(old.hash, KEY) });
    expect(await verifyPinRecord('135790', r.upgrade!, old.salt, [KEY])).toEqual({ ok: true, upgrade: null });
    expect(await verifyPinRecord('135791', old.hash, old.salt, [KEY])).toEqual({ ok: false, upgrade: null });
  });

  it('rotasi: hash dari kunci lama diterima sekali lalu ditulis ulang dengan kunci baru', async () => {
    const rec = await makePinRecord('135790', KEY);
    const r = await verifyPinRecord('135790', rec.hash, rec.salt, ['kunci-baru', KEY]);
    expect(r.ok).toBe(true);
    expect(await verifyPinRecord('135790', r.upgrade!, rec.salt, ['kunci-baru'])).toEqual({ ok: true, upgrade: null });
  });

  it('salt rusak, hash salah atau kunci kosong tidak meloloskan apa pun', async () => {
    const rec = await makePinRecord('111111', KEY);
    expect((await verifyPinRecord('111111', rec.hash, 'bukan-base64', [KEY])).ok).toBe(false);
    expect((await verifyPinRecord('111111', 'x'.repeat(44), rec.salt, [KEY])).ok).toBe(false);
    expect((await verifyPinRecord('111111', rec.hash, rec.salt, [])).ok).toBe(false);
    await expect(makePinRecord('111111', '')).rejects.toThrow();
  });
});

describe('timingSafeEqual', () => {
  it('membandingkan isi, bukan identitas referensi', () => {
    const a = 'abcdef';
    const b = 'abcdef';
    expect(timingSafeEqual(a, b)).toBe(true);
    expect(timingSafeEqual('abcdef', 'abcdeg')).toBe(false);
    expect(timingSafeEqual('abc', 'abcd')).toBe(false);
  });
});

describe('newPinSalt / newOtp', () => {
  it('salt selalu 16 byte', () => {
    const salt = newPinSalt();
    expect(salt).toHaveLength(24);
    expect(() => Buffer.from(salt, 'base64')).not.toThrow();
    expect(Buffer.from(salt, 'base64')).toHaveLength(16);
  });

  it('OTP selalu 6 digit dan di dalam rentang 0–999999', () => {
    for (let i = 0; i < 120; i++) {
      const otp = newOtp();
      expect(otp).toMatch(/^\d{6}$/);
      expect(Number(otp)).toBeGreaterThanOrEqual(0);
      expect(Number(otp)).toBeLessThanOrEqual(999999);
    }
  });
});
