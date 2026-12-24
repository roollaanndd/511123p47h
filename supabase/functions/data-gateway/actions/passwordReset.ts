// passwordReset.ts — tautan atur/atur-ulang kata sandi lewat Resend (v2.18.3).
//
// KENAPA ADA
// `supabase.auth.resetPasswordForEmail` dan `/auth/v1/recover` mengirim surat
// lewat SMTP Supabase Auth, yang di proyek ini BUKAN Resend (pengiriman bawaan
// Supabase: ±2 email/jam dan tidak andal ke alamat di luar tim). Audit email
// 11 Des 2026 menemukan permintaan reset tidak pernah sampai. Modul ini
// membuat tautan pemulihan dengan `auth.admin.generateLink` (tidak mengirim
// apa pun) lalu mengirimnya sendiri lewat katalog Email CRM (`password-reset`).
//
//   request_password_reset { email }  (PUBLIK) → selalu { sent: true }
//
// Keamanan:
//  - Tidak membocorkan apakah email terdaftar: respons dan lantai waktu sama.
//  - Tautan hanya dikirim ke alamat pemilik akun; tidak pernah dikembalikan
//    ke pemanggil publik.
//  - Batas: 100 permintaan/jam per IP (AUTH_EMAIL_PER_IP_PER_HOUR) dan 3/jam per email.
//
// Modul ini sengaja bebas impor `npm:` supaya bisa diuji di vitest; pengiriman
// email lewat `ctx.sendCatalogEmail` yang disambungkan dispatcher.

import type { GatewayContext, ActionResult } from './types.ts';
import { AUTH_EMAIL_PER_IP_PER_HOUR } from '../../_shared/rateLimit.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

export const APP_ORIGIN = 'https://myinsurepath.com';
export const RESET_REDIRECT = `${APP_ORIGIN}?reset=1`;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_RESPONSE_MS = 900;

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function firstName(full: unknown, fallback = 'Kak'): string {
  const n = String(full ?? '').trim().split(/\s+/)[0] ?? '';
  return n.slice(0, 40) || fallback;
}

/** Tautan dan kode dari satu token GoTrue. */
export interface EmailLink { link: string; otp: string | null }

/**
 * Panjang kode yang ditampilkan kolom kode di semua aplikasi
 * (`EMAIL_CODE_LENGTH` di services/emailCode.ts). Sama dengan setelan
 * Supabase Auth "Email OTP Length" produksi, yaitu 8 (v2.52.1, keputusan
 * pemilik: aplikasi mengikuti setelan, setelan tidak diubah).
 */
export const EMAIL_CODE_LENGTH = 8;

/**
 * Kode yang ikut terbit bersama tautan (`properties.email_otp`). Tautan dan
 * kode adalah token yang SAMA: memakai salah satunya menghabiskan keduanya,
 * dan masa berlakunya sama (setelan "Email OTP Expiration" di Supabase Auth).
 *
 * Kode 6–10 angka (rentang yang bisa disetel GoTrue) ikut ke email. Kolom di
 * aplikasi menerima 6–10 angka lewat tombol, dan memeriksa otomatis begitu
 * EMAIL_CODE_LENGTH angka terisi. Bila panjangnya berbeda dari
 * EMAIL_CODE_LENGTH, kode tetap dikirim dan log mencatat panjangnya saja
 * (tidak pernah kodenya), supaya ketidakcocokan setelan cepat ketahuan.
 */
export function otpFrom(data: unknown): string | null {
  const otp = String((data as { properties?: { email_otp?: unknown } })?.properties?.email_otp ?? '');
  if (!/^\d{6,10}$/.test(otp)) return null;
  if (otp.length !== EMAIL_CODE_LENGTH) {
    console.warn(JSON.stringify({
      event: 'email_otp_length_mismatch',
      expected: EMAIL_CODE_LENGTH,
      got: otp.length,
      fix: 'Samakan EMAIL_CODE_LENGTH (aplikasi) dengan Supabase Auth > Email OTP Length',
    }));
  }
  return otp;
}

async function generateLinkWithCode(
  db: any,
  type: 'recovery' | 'magiclink',
  email: string,
  redirectTo: string,
): Promise<EmailLink | null> {
  try {
    const { data, error } = await db.auth.admin.generateLink({ type, email, options: { redirectTo } });
    if (error) return null;
    const link = (data as { properties?: { action_link?: string } })?.properties?.action_link ?? null;
    return link ? { link, otp: otpFrom(data) } : null;
  } catch {
    return null;
  }
}

/** Tautan (dan kode) pemulihan dari GoTrue tanpa mengirim surat. Null bila akun auth tidak ada. */
export function generateRecoveryCode(db: any, email: string): Promise<EmailLink | null> {
  return generateLinkWithCode(db, 'recovery', email, RESET_REDIRECT);
}

/** Tautan (dan kode) masuk tanpa kata sandi. Null bila akun auth tidak ada. */
export function generateMagicCode(db: any, email: string): Promise<EmailLink | null> {
  return generateLinkWithCode(db, 'magiclink', email, APP_ORIGIN);
}

/** Tautan pemulihan saja. Null bila akun auth tidak ada. */
export async function generateRecoveryLink(db: any, email: string): Promise<string | null> {
  return (await generateRecoveryCode(db, email))?.link ?? null;
}

/** Tautan magic-link saja. Null bila akun auth tidak ada. */
export async function generateMagicLink(db: any, email: string): Promise<string | null> {
  return (await generateMagicCode(db, email))?.link ?? null;
}

export type MailOutcome = 'sent' | 'failed' | 'no_auth_user' | 'unavailable';

/**
 * Buat tautan pemulihan lalu kirim lewat template katalog. `linkVar` adalah
 * nama variabel template yang menampung tautan (`reset_url` / `setup_url`).
 */
export async function sendRecoveryEmail(
  ctx: Pick<GatewayContext, 'db' | 'sendCatalogEmail'>,
  o: { email: string; key: string; linkVar: string; vars: Record<string, string>; idempotencyKey?: string },
): Promise<MailOutcome> {
  if (!ctx.sendCatalogEmail) return 'unavailable';
  const minted = await generateRecoveryCode(ctx.db, o.email);
  if (!minted) return 'no_auth_user';
  const res = await ctx.sendCatalogEmail({
    key: o.key,
    to: o.email,
    // `kode` hanya tampil di template yang memasang `codeVar` (password-reset).
    vars: { ...o.vars, [o.linkVar]: minted.link, ...(minted.otp ? { kode: minted.otp } : {}) },
    idempotencyKey: o.idempotencyKey,
  });
  return res.ok ? 'sent' : 'failed';
}

export async function handlePasswordResetAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (action !== 'request_password_reset') return null;

  const started = Date.now();
  const pad = async () => {
    const left = MIN_RESPONSE_MS - (Date.now() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
  };

  const email = String(ctx.params.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ error: 'Masukkan alamat email yang valid.' }, 400);
  }
  if (ctx.reqIp && !(await ctx.checkRateLimit(`pwreset-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR))) {
    return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
  }
  const emailKey = await sha256Hex(email);
  if (!(await ctx.checkRateLimit(`pwreset-email:${emailKey}`, 3))) {
    return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
  }

  try {
    const { data: profile } = await ctx.db.from('sp_users')
      .select('name').eq('email', email).maybeSingle();
    const outcome = await sendRecoveryEmail(ctx, {
      email,
      key: 'password-reset',
      linkVar: 'reset_url',
      vars: { nama: firstName(profile?.name) },
    });
    if (outcome === 'failed' || outcome === 'unavailable') {
      console.error('[password-reset] kirim gagal', outcome);
    }
  } catch (err) {
    console.error('[password-reset] gagal', (err as { message?: string })?.message?.slice(0, 120));
  }

  await pad();
  return json({ data: { sent: true } });
}

export async function handleEmailMagicLinkAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (action !== 'request_email_login_link') return null;

  const started = Date.now();
  const pad = async () => {
    const left = MIN_RESPONSE_MS - (Date.now() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
  };

  const email = String(ctx.params.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ error: 'Masukkan alamat email yang valid.' }, 400);
  }
  if (ctx.reqIp && !(await ctx.checkRateLimit(`maglink-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR))) {
    return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
  }
  const emailKey = await sha256Hex(email);
  if (!(await ctx.checkRateLimit(`maglink-email:${emailKey}`, 5))) {
    return json({ error: 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.' }, 429);
  }

  try {
    const { data: profile } = await ctx.db.from('sp_users')
      .select('name').eq('email', email).maybeSingle();
    if (!ctx.sendCatalogEmail) throw new Error('mail unavailable');
    const minted = await generateMagicCode(ctx.db, email);
    if (minted) {
      const res = await ctx.sendCatalogEmail({
        key: 'login-magic-link',
        to: email,
        vars: { nama: firstName(profile?.name), login_url: minted.link, menit: '60', ...(minted.otp ? { kode: minted.otp } : {}) },
      });
      if (!res.ok) console.error('[email-login-link] kirim gagal');
    }
  } catch (err) {
    console.error('[email-login-link] gagal', (err as { message?: string })?.message?.slice(0, 120));
  }

  await pad();
  return json({ data: { sent: true } });
}
