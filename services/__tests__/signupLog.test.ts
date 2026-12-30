// Log pendaftaran Apps Mitra, sisi aplikasi (v2.99.0). Yang dijaga: tidak ada
// data yang diketik ikut terkirim, dan kegagalan mencatat tidak pernah terasa.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const db = vi.hoisted(() => ({ insert: vi.fn(), from: vi.fn() }));
vi.mock('../supabaseService', () => ({ supabase: { from: db.from } }));

import { CODE_REASON, noteSignup, reasonFrom, recordsHere, signupDevice } from '../signupLog';

const SQL = readFileSync('supabase/migrations/20261226130000_signup_log.sql', 'utf8');
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-A155F) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36';
const sent = () => db.insert.mock.calls.map(([row]) => row as Record<string, string>);
const steps = () => sent().map((r) => [r.step, r.way, r.reason].filter(Boolean).join(' '));
/** Situs asli dan browser biasa; di jsdom keduanya diganti. */
const live = (native = true) => { (window as unknown as { Capacitor?: unknown }).Capacitor = native ? { isNativePlatform: () => true } : undefined; };

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-30T10:00:00Z'));
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ANDROID);
  Object.defineProperty(navigator, 'webdriver', { value: false, configurable: true });
  db.insert.mockReset().mockResolvedValue({ error: null, status: 201 });
  db.from.mockReset().mockReturnValue({ insert: db.insert });
  localStorage.clear(); live();
  noteSignup('home'); localStorage.clear(); db.insert.mockClear();
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); live(false); });

describe('di mana log mencatat', () => {
  const nav = (userAgent: string, webdriver = false) => ({ userAgent, webdriver });
  it('situs asli dan aplikasi toko, bukan pratinjau, uji otomatis, atau bot', () => {
    expect(recordsHere('myinsurepath.com', nav(ANDROID), false)).toBe(true);
    expect(recordsHere('www.myinsurepath.com', nav(ANDROID), false)).toBe(true);
    expect(recordsHere('localhost', nav(ANDROID), true)).toBe(true);
    for (const host of ['localhost', 'surepath-git-x.vercel.app', 'myinsurepath.com.contoh.id', 'palsumyinsurepath.com']) expect(recordsHere(host, nav(ANDROID), false), host).toBe(false);
    expect(recordsHere('myinsurepath.com', nav(ANDROID, true), false)).toBe(false);
    expect(recordsHere('myinsurepath.com', nav('Mozilla/5.0 (compatible; Googlebot/2.1)'), false)).toBe(false);
  });
  it('di luar itu tidak ada yang terkirim atau tersimpan', () => {
    live(false);
    noteSignup('open');
    expect(db.from).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
  });
});

describe('isi catatan', () => {
  it('hanya kolom yang diizinkan, dengan nilai yang diterima tabelnya', () => {
    noteSignup('open');
    noteSignup('choose', { way: 'password' });
    noteSignup('refused', { way: 'password', reason: 'password_google' });
    expect(db.from).toHaveBeenCalledWith('sp_signup_log');
    for (const row of sent()) {
      expect(Object.keys(row).every((k) => ['visit', 'step', 'way', 'reason', 'device', 'app_version'].includes(k))).toBe(true);
      expect(row.visit).toMatch(/^[a-z0-9]{12}$/);
      expect(row.device).toBe('android');
      expect(row.app_version).toMatch(/^\d{1,3}\.\d{1,3}\.\d{1,3}$/);
    }
    expect(steps()).toEqual(['open', 'choose password', 'refused password password_google']);
    expect(new Set(sent().map((r) => r.visit)).size).toBe(1);
  });

  it('setiap pilihan di aplikasi ada di daftar tabelnya', () => {
    const list = (name: string) => [...(new RegExp(`${name}\\s+CHECK \\((?:\\w+) IN \\(([^)]*)\\)`).exec(SQL)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    const source = readFileSync('services/signupLog.ts', 'utf8');
    const type = (name: string) => [...(new RegExp(`export type ${name} = ([^;]*);`).exec(source)?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1]);
    for (const [t, c] of [['SignupStep', 'sp_signup_log_step_ck'], ['SignupWay', 'sp_signup_log_way_ck'], ['SignupReason', 'sp_signup_log_reason_ck'], ['SignupDevice', 'sp_signup_log_device_ck']]) {
      expect(type(t).length, t).toBeGreaterThan(2);
      expect(list(c).sort(), c).toEqual(type(t).sort());
    }
  });

  it('halaman masuk dan daftar tidak meneruskan yang diketik ke log', () => {
    for (const file of ['components/AuthGate.tsx', 'components/agent/AgentOnboarding.tsx', 'App.tsx']) {
      const calls = readFileSync(file, 'utf8').match(/\b(?:note|noteSignup)\((?:[^()]|\([^()]*\))*\)/g) ?? [];
      expect(calls.length, file).toBeGreaterThan(0);
      for (const c of calls) expect(c, file).not.toMatch(/formData|address|password\b(?!['_])|email(?!')|\.name/);
    }
  });
});

describe('satu kunjungan', () => {
  it('langkah yang sama berturut-turut cukup sekali, penolakan dihitung setiap kali', () => {
    noteSignup('open'); noteSignup('open');
    noteSignup('choose', { way: 'email' }); noteSignup('choose', { way: 'email' });
    for (let i = 0; i < 2; i++) { vi.advanceTimersByTime(5_000); noteSignup('refused', { way: 'email', reason: 'code_wrong' }); noteSignup('refused', { way: 'email', reason: 'code_wrong' }); }
    expect(steps()).toEqual(['open', 'choose email', 'refused email code_wrong', 'refused email code_wrong']);
  });

  it('selesai di Beranda: cara masuknya ikut, lalu kunjungan berikutnya berkode baru', () => {
    noteSignup('open'); noteSignup('choose', { way: 'google' }); noteSignup('home');
    expect(steps()).toEqual(['open', 'choose google', 'home google']);
    expect(localStorage.getItem('sp_signup_visit')).toBeNull();
    // Sesi yang dibuka lagi tanpa halaman masuk tidak dicatat.
    noteSignup('home'); noteSignup('verified', { way: 'code' });
    expect(sent()).toHaveLength(3);
    noteSignup('open');
    expect(sent()[3].visit).not.toBe(sent()[0].visit);
  });

  it('yang ditinggal dilanjutkan dalam tujuh hari, setelah itu kunjungan baru', () => {
    noteSignup('open'); noteSignup('choose', { way: 'email' });
    vi.advanceTimersByTime(6 * 86_400_000); noteSignup('code', { way: 'email' });
    vi.advanceTimersByTime(8 * 86_400_000); noteSignup('open');
    const v = sent().map((r) => r.visit);
    expect(v[2]).toBe(v[0]);
    expect(v[3]).not.toBe(v[0]);
  });

  it('catatan di HP yang rusak diganti, dan jumlahnya dibatasi', () => {
    localStorage.setItem('sp_signup_visit', '{"id":"<script>","at":1}');
    noteSignup('open');
    expect(sent()[0].visit).toMatch(/^[a-z0-9]{12}$/);
    for (let i = 0; i < 100; i++) { vi.advanceTimersByTime(3_000); noteSignup('refused', { way: 'password', reason: 'password' }); }
    expect(sent()).toHaveLength(60);
    noteSignup('home');
    expect(steps().at(-1)).toBe('home password');
  });
});

describe('tidak pernah mengganggu', () => {
  it('galat server, penyimpanan tertutup, dan klien yang melempar ditelan', async () => {
    db.insert.mockRejectedValueOnce(new Error('x'));
    expect(() => noteSignup('open')).not.toThrow();
    db.from.mockImplementationOnce(() => { throw new Error('x'); });
    expect(() => noteSignup('choose', { way: 'google' })).not.toThrow();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('tertutup'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('tertutup'); });
    expect(() => noteSignup('code', { way: 'email' })).not.toThrow();
    await vi.runAllTimersAsync();
  });

  it('sinyal putus dicoba sekali lagi, penolakan server tidak', async () => {
    db.insert.mockResolvedValue({ error: { message: 'Failed to fetch' }, status: 0 });
    noteSignup('open');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(db.insert).toHaveBeenCalledTimes(2);
    db.insert.mockClear().mockResolvedValue({ error: { message: 'x' }, status: 401 });
    noteSignup('choose', { way: 'google' });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(db.insert).toHaveBeenCalledTimes(1);
  });
});

describe('perangkat dan alasan', () => {
  it('jenis perangkat dari browser', () => {
    expect(signupDevice({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X)', maxTouchPoints: 5 })).toBe('iphone');
    expect(signupDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 5 })).toBe('iphone');
    expect(signupDevice({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', maxTouchPoints: 0 })).toBe('computer');
    expect(signupDevice({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', maxTouchPoints: 0 })).toBe('computer');
  });
  it('pesan galat menjadi alasan, bukan ikut tercatat', () => {
    expect(reasonFrom('Terlalu banyak permintaan. Coba lagi dalam 1 jam.')).toBe('limited');
    expect(reasonFrom('Failed to fetch')).toBe('network');
    expect(reasonFrom('Timeout: server tidak merespons dalam 15 detik. Coba lagi.')).toBe('network');
    expect(reasonFrom('Pendaftaran belum berhasil. Coba lagi sebentar lagi.')).toBe('other');
    expect(reasonFrom(undefined)).toBe('other');
    expect(CODE_REASON).toEqual({ wrong: 'code_wrong', rate: 'limited', network: 'network' });
  });
});

describe('tabel di database', () => {
  it('tidak bisa dibaca lewat API, dan pembatasannya ada', () => {
    expect(SQL).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(SQL).toMatch(/REVOKE ALL ON public\.sp_signup_log FROM PUBLIC, anon, authenticated;/);
    expect(SQL).toMatch(/GRANT INSERT \(visit, step, way, reason, device, app_version\) ON public\.sp_signup_log TO anon, authenticated;/);
    expect(SQL).not.toMatch(/FOR SELECT|GRANT SELECT|GRANT ALL/);
    expect(SQL.match(/SECURITY DEFINER/g)).toHaveLength(3);
    expect(SQL.match(/SET search_path = ''/g)).toHaveLength(3);
    expect(SQL.match(/REVOKE ALL ON FUNCTION/g)).toHaveLength(3);
    expect(SQL).toMatch(/caller\.role NOT IN \('MASTER_ADMIN', 'ADMIN'\)/);
    expect(SQL).toMatch(/interval '90 days'/);
  });
  it('tidak punya kolom untuk data pribadi', () => {
    const kolom = /CREATE TABLE IF NOT EXISTS public\.sp_signup_log \(([\s\S]*?)CONSTRAINT/.exec(SQL)?.[1] ?? '';
    expect(kolom).toContain('visit');
    expect(kolom).not.toMatch(/\b(email|phone|name|nik|ktp|ip|user_agent|message)\b/i);
  });
});
