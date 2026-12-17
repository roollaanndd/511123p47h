// request_password_reset (v2.18.3) — reset kata sandi lewat Resend, bukan
// SMTP Supabase Auth. Yang dijaga: tidak membocorkan apakah email terdaftar,
// tautan tidak pernah dikembalikan ke pemanggil publik, dan batas laju.
import { describe, it, expect, vi } from 'vitest';
import { handleEmailMagicLinkAction, handlePasswordResetAction } from '../../supabase/functions/data-gateway/actions/passwordReset.ts';

function makeCtx(opts: { email: string; profile?: Record<string, unknown> | null; link?: string | null; rateOk?: boolean; otp?: string }) {
  const send = vi.fn(async () => ({ ok: true }));
  const ctx = {
    params: { email: opts.email },
    reqIp: '1.2.3.4',
    checkRateLimit: vi.fn(async () => opts.rateOk ?? true),
    sendCatalogEmail: send,
    db: {
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: opts.profile ?? null }) }) }) }),
      auth: { admin: { generateLink: vi.fn(async () => opts.link === null
        ? { data: null, error: { message: 'User not found' } }
        : { data: { properties: { action_link: opts.link ?? 'https://auth.example/verify#t', email_otp: opts.otp } }, error: null }) } },
    },
  };
  return { ctx: ctx as never, send };
}

describe('request_password_reset', () => {
  it('mengirim template password-reset lewat katalog ke email terdaftar', async () => {
    const { ctx, send } = makeCtx({ email: ' Ilham@Asuransi.co.id ', profile: { name: 'Ilham Rizki' } });
    const res = await handlePasswordResetAction('request_password_reset', ctx);
    expect(res?.body).toEqual({ data: { sent: true } });
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'password-reset', to: 'ilham@asuransi.co.id',
      vars: { nama: 'Ilham', reset_url: 'https://auth.example/verify#t' },
    }));
  });

  it('email tak terdaftar: respons sama persis, tidak ada surat', async () => {
    const { ctx, send } = makeCtx({ email: 'nobody@x.com', link: null });
    const res = await handlePasswordResetAction('request_password_reset', ctx);
    expect(res?.status).toBe(200);
    expect(res?.body).toEqual({ data: { sent: true } });
    expect(send).not.toHaveBeenCalled();
  });

  it('tidak pernah mengembalikan tautan ke pemanggil', async () => {
    const { ctx } = makeCtx({ email: 'a@b.co' });
    const res = await handlePasswordResetAction('request_password_reset', ctx);
    expect(JSON.stringify(res?.body)).not.toContain('auth.example');
  });

  it('menolak email tidak valid dan menghormati batas laju', async () => {
    expect((await handlePasswordResetAction('request_password_reset', makeCtx({ email: 'bukan-email' }).ctx))?.status).toBe(400);
    expect((await handlePasswordResetAction('request_password_reset', makeCtx({ email: 'a@b.co', rateOk: false }).ctx))?.status).toBe(429);
  });

  it('aksi lain diteruskan', async () => {
    expect(await handlePasswordResetAction('get_my_profile', makeCtx({ email: 'a@b.co' }).ctx)).toBeNull();
  });
});

// v2.22.0 — kode cadangan ikut di email yang sama dengan tautan.
describe('kode cadangan', () => {
  it('atur ulang kata sandi membawa kode, respons tidak', async () => {
    const { ctx, send } = makeCtx({ email: 'a@b.co', otp: '112233' });
    const res = await handlePasswordResetAction('request_password_reset', ctx);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'password-reset', vars: expect.objectContaining({ kode: '112233' }),
    }));
    expect(JSON.stringify(res?.body)).not.toContain('112233');
  });

  it('tautan masuk lewat email membawa kode', async () => {
    const { ctx, send } = makeCtx({ email: 'a@b.co', otp: '445566' });
    await handleEmailMagicLinkAction('request_email_login_link', ctx);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({
      key: 'login-magic-link', vars: expect.objectContaining({ kode: '445566' }),
    }));
  });
  // v2.52.1 — setelan produksi 8 angka; aplikasi ikut 8.
  it('kode 8 angka ikut di email atur ulang kata sandi bersama tautannya', async () => {
    const { ctx, send } = makeCtx({ email: 'a@b.co', otp: '12345678' });
    const res = await handlePasswordResetAction('request_password_reset', ctx);
    const vars = ((send.mock.calls[0] as unknown[])[0] as { vars: Record<string, string> }).vars;
    expect(vars.kode).toBe('12345678');
    expect(vars.reset_url).toBe('https://auth.example/verify#t');
    expect(JSON.stringify(res?.body)).not.toContain('12345678');
  });

  it('kode di luar 6–10 angka tidak ikut; panjang beda hanya dicatat panjangnya', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const long = makeCtx({ email: 'a@b.co', otp: '12345678901' });
    await handlePasswordResetAction('request_password_reset', long.ctx);
    expect(((long.send.mock.calls[0] as unknown[])[0] as { vars: Record<string, string> }).vars.kode).toBeUndefined();
    const six = makeCtx({ email: 'a@b.co', otp: '123456' });
    await handlePasswordResetAction('request_password_reset', six.ctx);
    expect(((six.send.mock.calls[0] as unknown[])[0] as { vars: Record<string, string> }).vars.kode).toBe('123456');
    expect(JSON.stringify(warn.mock.calls)).toContain('email_otp_length_mismatch');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('123456');
    warn.mockRestore();
  });
});
