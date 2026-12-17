// emailCode.test.ts — kode cadangan dari email (v2.22.0).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { verifyOtp } = vi.hoisted(() => ({ verifyOtp: vi.fn() }));
vi.mock('../db', () => ({ supabase: { auth: { verifyOtp } } }));

import {
  EMAIL_CODE_LENGTH, MAX_WRONG_EMAIL_CODES, emailCodeErrorMessage, emailCodeFailureKind,
  isEmailCodeShape, normalizeEmailCode, verifyEmailCode,
} from '../emailCode';

describe('emailCode', () => {
  // Blok kurung kurawal: nilai kembalian beforeEach dipanggil vitest sebagai teardown.
  beforeEach(() => { verifyOtp.mockReset(); });

  it('hanya menyimpan angka, maksimal 10', () => {
    expect(normalizeEmailCode(' 48 29-15 ')).toBe('482915');
    expect(normalizeEmailCode('12345678901234')).toBe('1234567890');
    expect(isEmailCodeShape('482915')).toBe(true);
    expect(isEmailCodeShape('48291')).toBe(false);
    expect(isEmailCodeShape('abcdef')).toBe(false);
  });

  it('pesan galat tidak membocorkan apakah email terdaftar', () => {
    expect(emailCodeErrorMessage({ message: 'Token has expired or is invalid', status: 403 }))
      .toMatch(/salah atau sudah kedaluwarsa/);
    expect(emailCodeErrorMessage({ message: 'User not found' })).toMatch(/salah atau sudah kedaluwarsa/);
    expect(emailCodeErrorMessage({ status: 429 })).toMatch(/Terlalu banyak percobaan/);
    expect(emailCodeErrorMessage({ message: 'Email rate limit exceeded' }, true)).toMatch(/Too many attempts/);
  });

  it('tidak memanggil server untuk kode yang bentuknya salah', async () => {
    const res = await verifyEmailCode('a@b.co', '12', 'signup');
    expect(res.ok).toBe(false);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it('meneruskan email kecil, kode bersih, dan tipe ke verifyOtp', async () => {
    verifyOtp.mockResolvedValue({ data: { session: { access_token: 'x' } }, error: null });
    const res = await verifyEmailCode('  Rina@Example.COM ', '482 915', 'recovery');
    expect(res).toEqual({ ok: true });
    expect(verifyOtp).toHaveBeenCalledWith({ email: 'rina@example.com', token: '482915', type: 'recovery' });
  });

  it('gagal bila server tidak mengembalikan sesi', async () => {
    verifyOtp.mockResolvedValue({ data: { session: null }, error: { message: 'Token has expired or is invalid' } });
    const res = await verifyEmailCode('a@b.co', '482915', 'signup');
    expect(res).toEqual({ ok: false, kind: 'wrong', error: expect.stringMatching(/kedaluwarsa/) });
  });

  it('v2.25.0: hanya kode salah yang dihitung ke batas, bukan koneksi atau batas server', () => {
    expect(EMAIL_CODE_LENGTH).toBe(8);
    expect(MAX_WRONG_EMAIL_CODES).toBe(5);
    expect(emailCodeFailureKind({ message: 'Token has expired or is invalid', status: 403 })).toBe('wrong');
    expect(emailCodeFailureKind({ status: 429 })).toBe('rate');
    expect(emailCodeFailureKind(new TypeError('Failed to fetch'))).toBe('network');
    expect(emailCodeErrorMessage(new TypeError('Failed to fetch'))).toMatch(/Koneksi bermasalah/);
  });

  it('v2.25.0: galat jaringan dari verifyOtp diberi jenis network', async () => {
    verifyOtp.mockRejectedValue(new TypeError('Failed to fetch'));
    const res = await verifyEmailCode('a@b.co', '482915', 'signup');
    expect(res).toEqual({ ok: false, kind: 'network', error: expect.stringMatching(/Koneksi/) });
  });
});
