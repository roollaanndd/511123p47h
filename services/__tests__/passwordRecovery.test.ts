// passwordRecovery.test.ts — layar kata sandi baru dari tautan reset (v2.25.0).
import { describe, expect, it } from 'vitest';
import {
  isPasswordAcceptable, linkProblemMessage, passwordRules, readRecoveryUrl, resetPasswordErrorMessage,
} from '../passwordRecovery';

describe('readRecoveryUrl', () => {
  it('mengenali tautan reset yang sah', () => {
    expect(readRecoveryUrl('?reset=1', '#access_token=x&type=recovery')).toEqual({ isRecovery: true, problem: null });
    expect(readRecoveryUrl('', '#access_token=x&type=recovery')).toEqual({ isRecovery: true, problem: null });
    expect(readRecoveryUrl('?reset=1', '')).toEqual({ isRecovery: true, problem: null });
  });

  it('tautan yang sudah dipakai atau kedaluwarsa ditandai, bukan menampilkan formulir kosong', () => {
    expect(readRecoveryUrl(
      '?reset=1',
      '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
    )).toEqual({ isRecovery: true, problem: 'expired' });
    expect(readRecoveryUrl('?reset=1', '#error=server_error')).toEqual({ isRecovery: true, problem: 'invalid' });
  });

  it('halaman biasa bukan alur reset', () => {
    expect(readRecoveryUrl('', '')).toEqual({ isRecovery: false, problem: null });
    expect(readRecoveryUrl('?ref=abc', '#top')).toEqual({ isRecovery: false, problem: null });
  });
});

describe('aturan kata sandi baru', () => {
  it('minimal 8 karakter, ada huruf dan angka', () => {
    expect(passwordRules('abc')).toEqual({ length: false, letter: true, number: false });
    expect(isPasswordAcceptable('abcdefgh')).toBe(false);
    expect(isPasswordAcceptable('12345678')).toBe(false);
    expect(isPasswordAcceptable('surepath1')).toBe(true);
  });
});

describe('resetPasswordErrorMessage', () => {
  it('menerjemahkan galat Supabase ke bahasa yang dipahami', () => {
    expect(resetPasswordErrorMessage({ code: 'same_password', message: 'New password should be different from the old password.' }))
      .toMatch(/berbeda dari yang lama/);
    expect(resetPasswordErrorMessage({ code: 'weak_password', message: 'Password is known to be weak' }))
      .toMatch(/terlalu lemah/);
    expect(resetPasswordErrorMessage({ message: 'Auth session missing!' })).toMatch(/kedaluwarsa atau sudah dipakai/);
    expect(resetPasswordErrorMessage({ status: 429, message: 'x' })).toMatch(/Terlalu banyak/);
    expect(resetPasswordErrorMessage({ message: 'boom' })).toMatch(/belum tersimpan/);
  });

  it('pesan tautan bermasalah mengarahkan ke minta tautan baru', () => {
    expect(linkProblemMessage('expired')).toMatch(/minta tautan baru/);
    expect(linkProblemMessage('invalid', true)).toMatch(/get a new one/);
  });
});
