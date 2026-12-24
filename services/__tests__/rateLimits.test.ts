// rateLimits.test.ts: batas laju portal Asuransi (PLT-09) dan daftar akun (PLT-10).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  allowInsurerRequest, AUTH_EMAIL_PER_IP_PER_HOUR, INSURER_IP_PER_HOUR, INSURER_TOKEN_PER_HOUR,
} from '../../supabase/functions/_shared/rateLimit';

/** Penghitung seperti sp_rate_limits: satu jam, satu action. */
function counter() {
  const seen = new Map<string, number>();
  const check = async (id: string, limit: number) => {
    const n = (seen.get(id) ?? 0) + 1;
    seen.set(id, n);
    return n <= limit;
  };
  return { seen, check };
}
const future = new Date(Date.now() + 86_400_000).toISOString();
const past = new Date(Date.now() - 1000).toISOString();
const VALID: Record<string, { id: string; expires_at: string }> = {
  'tok-a': { id: 'a', expires_at: future }, 'tok-b': { id: 'b', expires_at: future }, 'tok-old': { id: 'old', expires_at: past },
};
const findToken = async (t: string) => ({ data: VALID[t] ?? null, error: null });

describe('PLT-09: portal Asuransi', () => {
  it('dua staf satu kantor, masing-masing dua tab polling 60 detik, tidak pernah ditolak', async () => {
    const { check } = counter();
    for (let minute = 0; minute < 60; minute++) {
      for (const token of ['tok-a', 'tok-a', 'tok-b', 'tok-b']) {
        expect(await allowInsurerRequest({ token, ip: '10.0.0.1', findToken, check }), `menit ${minute}`).toBe(true);
      }
    }
  });

  it('token sah tetap punya batas sendiri', async () => {
    const { check } = counter();
    let ok = 0;
    for (let i = 0; i < INSURER_TOKEN_PER_HOUR + 5; i++) {
      if (await allowInsurerRequest({ token: 'tok-a', ip: '1', findToken, check })) ok++;
    }
    expect(ok).toBe(INSURER_TOKEN_PER_HOUR);
    expect(INSURER_TOKEN_PER_HOUR).toBeGreaterThanOrEqual(200);
  });

  it.each([['asal', 'tebakan'], ['kedaluwarsa', 'tok-old'], ['kosong', '']])('token %s tetap kena batas IP', async (_n, token) => {
    const { check, seen } = counter();
    let ok = 0;
    for (let i = 0; i < 80; i++) if (await allowInsurerRequest({ token, ip: '9.9.9.9', findToken, check })) ok++;
    expect(ok).toBe(INSURER_IP_PER_HOUR);
    expect([...seen.keys()]).toEqual(['ip:9.9.9.9']);
  });

  it('gagal membaca tabel token jatuh ke batas IP, bukan lolos', async () => {
    const { check, seen } = counter();
    await allowInsurerRequest({ token: 'tok-a', ip: '2', check, findToken: async () => ({ data: null, error: { message: 'x' } }) });
    expect([...seen.keys()]).toEqual(['ip:2']);
  });

  it('dispatcher memakai aturan ini, dan layar yang polling tidak dibatasi 200 per perusahaan lagi', () => {
    const read = (p: string) => readFileSync(join(process.cwd(), 'supabase/functions/data-gateway', p), 'utf8');
    expect(read('index.ts')).toContain('allowInsurerRequest(');
    // Hanya pengiriman penawaran (tulis, bukan polling) yang masih dibatasi per perusahaan.
    expect(read('actions/insurers.ts').split('checkRateLimit(`insurer:${authToken.insurer_id}`, 200)')).toHaveLength(2);
  });
});

describe('PLT-10: daftar, atur ulang sandi, tautan masuk', () => {
  const read = (f: string) => readFileSync(join(process.cwd(), 'supabase/functions/data-gateway/actions', f), 'utf8');
  it('batas per IP cukup untuk satu kantor, batas per email tetap ketat', () => {
    expect(AUTH_EMAIL_PER_IP_PER_HOUR).toBe(100);
    expect(read('signupEmail.ts')).toContain('-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR)');
    expect(read('signupEmail.ts')).toContain('-email:${key}`, 3)');
    expect(read('passwordReset.ts')).toContain('pwreset-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR)');
    expect(read('passwordReset.ts')).toContain('maglink-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR)');
    expect(read('passwordReset.ts')).toContain('pwreset-email:${emailKey}`, 3)');
    expect(read('passwordReset.ts')).toContain('maglink-email:${emailKey}`, 5)');
  });
});
