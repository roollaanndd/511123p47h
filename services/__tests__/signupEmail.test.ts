// register_with_email / resend_signup_verification (v2.18.6) — email
// verifikasi pendaftar lewat Resend, bukan SMTP bawaan Supabase Auth.
// Yang dijaga: surat benar-benar dikirim lewat katalog, respons tidak
// membocorkan apakah email terdaftar, tautan tidak dikembalikan ke pemanggil,
// metadata dari pengunjung anonim dibatasi, dan kirim ulang tidak membuat akun.
import { describe, it, expect, vi } from 'vitest';
import {
  handleSignupEmailAction,
  sanitizeSignupData,
  signupPasswordProblem,
  signupRedirectFor,
} from '../../supabase/functions/data-gateway/actions/signupEmail.ts';

type GenArg = { type: string; email: string; password?: string; options?: { data?: Record<string, string>; redirectTo?: string } };

function makeCtx(opts: {
  params: Record<string, unknown>;
  signup?: 'ok' | 'exists' | 'weak' | 'none';
  profile?: Record<string, unknown> | null;
  rateOk?: boolean;
  otp?: string;
}) {
  const send = vi.fn(async () => ({ ok: true }));
  const generateLink = vi.fn(async (arg: GenArg) => {
    if (arg.type === 'magiclink') {
      return { data: { properties: { action_link: 'https://auth.example/magic#t', email_otp: opts.otp } }, error: null };
    }
    switch (opts.signup ?? 'ok') {
      case 'exists': return { data: null, error: { code: 'email_exists', message: 'already registered' } };
      case 'weak': return { data: null, error: { code: 'weak_password', message: 'Password should be stronger' } };
      case 'none': return { data: null, error: { code: 'validation_failed', message: 'Signup requires a valid password' } };
      default: return { data: { properties: { action_link: 'https://auth.example/verify#t', email_otp: opts.otp } }, error: null };
    }
  });
  const ctx = {
    params: opts.params,
    reqIp: '1.2.3.4',
    checkRateLimit: vi.fn(async () => opts.rateOk ?? true),
    sendCatalogEmail: send,
    db: {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.profile ?? null }) }) }) }),
      auth: { admin: { generateLink } },
    },
  };
  return { ctx: ctx as never, send, generateLink };
}

describe('register_with_email', () => {
  it('membuat tautan signup dan mengirim signup-verify lewat katalog', async () => {
    const { ctx, send, generateLink } = makeCtx({
      params: { email: ' Budi@Contoh.co.id ', password: 'rahasia1', data: { name: 'Budi Santoso', role: 'AGENT', phone: '0811' } },
    });
    const res = await handleSignupEmailAction('register_with_email', ctx);
    expect(res?.body).toEqual({ data: { sent: true } });
    const arg = generateLink.mock.calls[0][0] as GenArg;
    expect(arg.type).toBe('signup');
    expect(arg.email).toBe('budi@contoh.co.id');
    expect(arg.password).toBe('rahasia1');
    expect(arg.options?.data?.role).toBe('AGENT');
    expect(arg.options?.redirectTo).toBe(signupRedirectFor('AGENT'));
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'signup-verify', to: 'budi@contoh.co.id',
      vars: expect.objectContaining({ nama: 'Budi', verify_url: 'https://auth.example/verify#t' }),
    }));
  });

  it('email sudah terdaftar: respons sama, pemilik menerima tautan masuk', async () => {
    const { ctx, send } = makeCtx({
      params: { email: 'ada@contoh.co.id', password: 'rahasia1', data: { name: 'Ada' } },
      signup: 'exists',
    });
    const res = await handleSignupEmailAction('register_with_email', ctx);
    expect(res?.status).toBe(200);
    expect(res?.body).toEqual({ data: { sent: true } });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ key: 'login-magic-link', to: 'ada@contoh.co.id' }));
  });

  it('tidak pernah mengembalikan tautan ke pemanggil', async () => {
    const { ctx } = makeCtx({ params: { email: 'a@contoh.co.id', password: 'rahasia1' } });
    const res = await handleSignupEmailAction('register_with_email', ctx);
    expect(JSON.stringify(res?.body)).not.toContain('auth.example');
  });

  it('kata sandi lemah ditolak dengan pesan yang jelas', async () => {
    expect((await handleSignupEmailAction('register_with_email',
      makeCtx({ params: { email: 'a@contoh.co.id', password: '123' } }).ctx))?.status).toBe(400);
    const weak = await handleSignupEmailAction('register_with_email',
      makeCtx({ params: { email: 'a@contoh.co.id', password: 'abcdefg1' }, signup: 'weak' }).ctx);
    expect(weak?.status).toBe(400);
  });

  it('v2.31.0: minimal 8 karakter dengan huruf dan angka', async () => {
    for (const pw of ['abc12', 'abcdefgh', '12345678']) {
      const res = await handleSignupEmailAction('register_with_email',
        makeCtx({ params: { email: 'a@contoh.co.id', password: pw } }).ctx);
      expect(res?.status).toBe(400);
    }
    expect(signupPasswordProblem('rahasia1')).toBeNull();
    expect(signupPasswordProblem('x1'.repeat(40))).toMatch(/maksimal 72/);
  });

  it('menolak email tidak valid atau domain uji, dan menghormati batas laju', async () => {
    expect((await handleSignupEmailAction('register_with_email',
      makeCtx({ params: { email: 'bukan-email', password: 'rahasia1' } }).ctx))?.status).toBe(400);
    expect((await handleSignupEmailAction('register_with_email',
      makeCtx({ params: { email: 'x@example.com', password: 'rahasia1' } }).ctx))?.status).toBe(400);
    expect((await handleSignupEmailAction('register_with_email',
      makeCtx({ params: { email: 'a@contoh.co.id', password: 'rahasia1' }, rateOk: false }).ctx))?.status).toBe(429);
  });
});

describe('sanitizeSignupData', () => {
  it('peran hanya CUSTOMER atau AGENT', () => {
    expect(sanitizeSignupData({ role: 'MASTER_ADMIN' }).role).toBe('CUSTOMER');
    expect(sanitizeSignupData({ role: 'insurance_admin' }).role).toBe('CUSTOMER');
    expect(sanitizeSignupData({ role: 'agent' }).role).toBe('AGENT');
  });

  it('membuang kolom asing dan memotong panjang', () => {
    const out = sanitizeSignupData({ name: 'x'.repeat(500), is_admin: true, ktp: '1'.repeat(40) });
    expect(out.name).toHaveLength(120);
    expect(out.ktp).toHaveLength(16);
    expect(out).not.toHaveProperty('is_admin');
  });

  it('v2.31.0: menyimpan bukti persetujuan dengan waktu dari server', () => {
    const out = sanitizeSignupData({ terms_version: 'v2.0', privacy_version: '2026-12-16', age_confirmed: 'yes', consented_at: '1999-01-01' });
    expect(out.terms_version).toBe('v2.0');
    expect(out.privacy_version).toBe('2026-12-16');
    expect(out.age_confirmed).toBe('yes');
    expect(out.consented_at).not.toBe('1999-01-01');
    expect(Date.parse(out.consented_at)).toBeGreaterThan(Date.parse('2026-01-01'));
  });

  it('v2.31.0: tanpa konfirmasi usia, versi dokumen tidak dicatat sebagai persetujuan', () => {
    const out = sanitizeSignupData({ terms_version: 'v2.0', privacy_version: '2026-12-16' });
    expect(out).not.toHaveProperty('terms_version');
    expect(out).not.toHaveProperty('consented_at');
  });
});

describe('resend_signup_verification', () => {
  it('kirim ulang tanpa kata sandi, sehingga tidak membuat akun baru', async () => {
    const { ctx, send, generateLink } = makeCtx({
      params: { email: 'budi@contoh.co.id' },
      profile: { name: 'Budi', role: 'AGENT' },
    });
    const res = await handleSignupEmailAction('resend_signup_verification', ctx);
    expect(res?.body).toEqual({ data: { sent: true } });
    const arg = generateLink.mock.calls[0][0] as GenArg;
    expect(arg.type).toBe('signup');
    expect(arg.password).toBeUndefined();
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ key: 'signup-verify' }));
  });

  it('email tanpa akun menunggu verifikasi: respons sama, tidak ada surat', async () => {
    const { ctx, send } = makeCtx({ params: { email: 'nobody@contoh.co.id' }, signup: 'none' });
    const res = await handleSignupEmailAction('resend_signup_verification', ctx);
    expect(res?.body).toEqual({ data: { sent: true } });
    expect(send).not.toHaveBeenCalled();
  });

  it('aksi lain diteruskan', async () => {
    expect(await handleSignupEmailAction('get_my_profile', makeCtx({ params: {} }).ctx)).toBeNull();
  });
});

// v2.22.0 — kode cadangan di email yang sama dengan tautan.
describe('kode cadangan', () => {
  it('kode dari GoTrue ikut di email verifikasi, tidak pernah di respons', async () => {
    const { ctx, send } = makeCtx({ params: { email: 'k@contoh.co.id', password: 'rahasia1' }, otp: '482915' });
    const res = await handleSignupEmailAction('register_with_email', ctx);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'signup-verify', vars: expect.objectContaining({ kode: '482915' }),
    }));
    expect(JSON.stringify(res?.body)).not.toContain('482915');
  });

  it('kirim ulang juga membawa kode baru', async () => {
    const { ctx, send } = makeCtx({ params: { email: 'k@contoh.co.id' }, otp: '135790' });
    await handleSignupEmailAction('resend_signup_verification', ctx);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ vars: expect.objectContaining({ kode: '135790' }) }));
  });

  it('email terdaftar menerima tautan masuk beserta kodenya', async () => {
    const { ctx, send } = makeCtx({ params: { email: 'ada@contoh.co.id', password: 'rahasia1' }, signup: 'exists', otp: '246810' });
    await handleSignupEmailAction('register_with_email', ctx);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'login-magic-link', vars: expect.objectContaining({ kode: '246810' }),
    }));
  });

  it('nilai yang bukan angka tidak dikirim sebagai kode', async () => {
    const { ctx, send } = makeCtx({ params: { email: 'k@contoh.co.id', password: 'rahasia1' }, otp: '<b>12</b>' });
    await handleSignupEmailAction('register_with_email', ctx);
    const vars = (send.mock.calls[0] as unknown as [{ vars: Record<string, string> }])[0].vars;
    expect(vars.kode).toBeUndefined();
  });
});
