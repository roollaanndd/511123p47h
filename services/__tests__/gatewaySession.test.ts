import { describe, it, expect } from 'vitest';
import { isSessionRejection } from '../db';

// v2.25.0: callGateway hanya mengulang 401 yang berarti sesi ditolak.
// 401 bisnis (PIN salah, kode reset salah) tidak boleh diulang, supaya satu
// percobaan tidak terhitung dua kali di pembatas server.
describe('isSessionRejection', () => {
  it('mengenali penolakan sesi dari gateway dan dari lapisan Functions', () => {
    expect(isSessionRejection({ error: 'Not authenticated', status: 401 })).toBe(true);
    expect(isSessionRejection({ error: 'Unauthorized: invalid token', status: 401 })).toBe(true);
    expect(isSessionRejection({ error: 'Unauthorized: missing bearer token', status: 401 })).toBe(true);
    expect(isSessionRejection({ error: 'Invalid JWT', status: 401 })).toBe(true);
    expect(isSessionRejection({ error: 'JWT expired', status: 401 })).toBe(true);
    expect(isSessionRejection({ error: 'Gateway error 401', status: 401 })).toBe(true);
  });

  it('tidak mengulang 401 bisnis', () => {
    expect(isSessionRejection({ error: 'PIN salah. Sisa 4 percobaan.', status: 401 })).toBe(false);
    expect(isSessionRejection({ error: 'Kode reset salah.', status: 401 })).toBe(false);
    expect(isSessionRejection({ error: 'Unauthorized: internal service action', status: 401 })).toBe(false);
  });

  it('tidak menganggap error lain atau respons sukses sebagai penolakan sesi', () => {
    expect(isSessionRejection({ error: 'Akun terkunci', status: 423 })).toBe(false);
    expect(isSessionRejection({ status: 200 })).toBe(false);
  });
});
