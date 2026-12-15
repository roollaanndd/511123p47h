import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { resolve } from 'path';
import {
  supabase,
  callGateway,
  ensureFreshSession,
  isSessionRejection,
  isPostgrestAuthError,
  SESSION_EXPIRED_EVENT,
} from '../db';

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

describe('isPostgrestAuthError', () => {
  it('mendeteksi galat JWT / 401 PostgREST', () => {
    expect(isPostgrestAuthError({ status: 401, message: 'Unauthorized' })).toBe(true);
    expect(isPostgrestAuthError({ code: 'PGRST301', message: 'JWSError' })).toBe(true);
    expect(isPostgrestAuthError({ message: 'JWT expired' })).toBe(true);
    expect(isPostgrestAuthError({ message: 'Invalid JWT' })).toBe(true);
  });

  it('tidak menganggap galat domain/RLS biasa sebagai galat sesi', () => {
    expect(isPostgrestAuthError({ code: '23505', message: 'duplicate key value' })).toBe(false);
    expect(isPostgrestAuthError(null)).toBe(false);
  });
});

describe('session resilience (singleflight refresh & zombie-session guard)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('ensureFreshSession menggabungkan pemanggilan refresh paralel menjadi 1 request', async () => {
    let resolveRefresh!: (v: any) => void;
    const refreshSpy = vi.spyOn(supabase.auth, 'refreshSession').mockImplementation(
      () => new Promise(resolve => { resolveRefresh = resolve; }),
    );

    const p1 = ensureFreshSession();
    const p2 = ensureFreshSession();
    const p3 = ensureFreshSession();
    const p4 = ensureFreshSession();

    resolveRefresh({ data: { session: { access_token: 'stub' } }, error: null });
    const results = await Promise.all([p1, p2, p3, p4]);

    expect(refreshSpy).toHaveBeenCalledTimes(1);
    expect(results).toEqual(['stub', 'stub', 'stub', 'stub']);
  });

  it('callGateway memancarkan SESSION_EXPIRED_EVENT ketika sesi kosong dan refresh gagal', async () => {
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({ data: { session: null }, error: null } as any);
    vi.spyOn(supabase.auth, 'refreshSession').mockResolvedValue({ data: { session: null }, error: null } as any);

    const onExpired = vi.fn();
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    try {
      const res = await callGateway('get_my_profile');
      expect(res.error).toBe('Not authenticated');
      expect(res.status).toBe(401);
      expect(onExpired).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
    }
  });

  it('App.tsx selalu mendengarkan SIGNED_OUT dan SESSION_EXPIRED_EVENT serta membersihkan zombie session', () => {
    const appSrc = readFileSync(resolve(process.cwd(), 'App.tsx'), 'utf8');
    expect(appSrc).toContain('SESSION_EXPIRED_EVENT');
    expect(appSrc).toContain("if (event === 'SIGNED_OUT') clearExpiredSession();");
    expect(appSrc).toContain('if (error && isSessionRejection({ error, status }))');
  });
});

