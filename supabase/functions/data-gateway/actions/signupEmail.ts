// signupEmail.ts — pendaftaran mandiri & undangan akun lewat Resend (v2.18.6).
//
// KENAPA ADA
// `supabase.auth.signUp`, `supabase.auth.resend` dan `auth.admin.inviteUserByEmail`
// mengirim surat lewat SMTP bawaan Supabase Auth. Di proyek ini SMTP kustom
// belum disetel (lihat workflow supabase-auth-inspect, 10 Des 2026:
// `custom_smtp_configured=false`), sehingga pengiriman dibatasi ±2 email/jam
// dan tidak andal ke alamat di luar tim. Akibatnya email verifikasi pendaftar
// (Nasabah, Mitra) dan email undangan (Mitra, B2B, staf internal) tidak masuk.
//
// Modul ini membuat tautan dengan `auth.admin.generateLink` / `createUser`
// (keduanya TIDAK mengirim surat) lalu mengirimnya sendiri lewat katalog
// Email CRM: `signup-verify` dan `account-invite` — pola yang sama dengan
// `request_password_reset` (v2.18.3).
//
//   register_with_email { email, password, data }  (PUBLIK) → selalu { sent: true }
//   resend_signup_verification { email }           (PUBLIK) → selalu { sent: true }
//
// Keamanan:
//  - Tidak membocorkan apakah email terdaftar: respons dan lantai waktu sama.
//    Email yang sudah terkonfirmasi menerima tautan MASUK (ke pemiliknya
//    sendiri), bukan pesan "sudah terdaftar" di layar.
//  - Tautan tidak pernah dikembalikan ke pemanggil publik.
//  - v2.22.0: email juga membawa kode cadangan (`kode`, dari `email_otp` hasil
//    generateLink yang sama) untuk dibuka di perangkat lain. Kode = token yang
//    sama dengan tautan: sekali pakai, masa berlaku sama, dan tidak pernah
//    dikembalikan ke pemanggil. Undangan akun tidak membawa kode.
//  - Metadata dibatasi: peran hanya CUSTOMER atau AGENT, panjang tiap kolom
//    dibatasi. Peran tetap ditentukan gateway (`ensure_profile`) saat login.
//  - Kirim ulang memakai generateLink `signup` TANPA kata sandi: GoTrue menolak
//    email yang belum punya akun (tidak membuat akun baru) dan email yang sudah
//    terkonfirmasi, jadi tautan hanya terbit untuk akun yang memang menunggu
//    verifikasi. (`magiclink` tidak dipakai di sini karena GoTrue membuat
//    akun baru bila emailnya belum ada.)
//  - Batas: 100 permintaan/jam per IP (AUTH_EMAIL_PER_IP_PER_HOUR) dan 3/jam per email untuk tiap aksi.
//
// Modul ini sengaja bebas impor `npm:` supaya bisa diuji di vitest.

import type { GatewayContext, ActionResult } from './types.ts';
import { APP_ORIGIN, generateMagicCode, generateRecoveryLink, otpFrom, type MailOutcome } from './passwordReset.ts';
import { isUntrustedEmail } from '../../_shared/trust.ts';
import { AUTH_EMAIL_PER_IP_PER_HOUR } from '../../_shared/rateLimit.ts';

const json = (body: unknown, status = 200): ActionResult => ({ status, body });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_RESPONSE_MS = 900;
const SELF_SIGNUP_ROLES = new Set(['CUSTOMER', 'AGENT']);
const TOO_MANY = 'Terlalu banyak permintaan. Coba lagi dalam 1 jam.';

/** Halaman tujuan setelah tautan verifikasi ditekan, per peran. */
export function signupRedirectFor(role: string): string {
  return role === 'AGENT' ? `${APP_ORIGIN}/agapps` : APP_ORIGIN;
}

async function sha256Hex(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function firstName(full: unknown, fallback = 'Kak'): string {
  const n = String(full ?? '').trim().split(/\s+/)[0] ?? '';
  return n.slice(0, 40) || fallback;
}

const clip = (v: unknown, max: number): string | null => {
  const s = String(v ?? '').trim();
  return s ? s.slice(0, max) : null;
};

/** Metadata pendaftaran yang diizinkan dari pengunjung anonim. */
export function sanitizeSignupData(raw: unknown): Record<string, string> {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const role = String(d.role ?? 'CUSTOMER').trim().toUpperCase();
  const out: Record<string, string> = { role: SELF_SIGNUP_ROLES.has(role) ? role : 'CUSTOMER' };
  const fields: Array<[string, number]> = [
    ['name', 120], ['phone', 32], ['ktp', 16], ['address', 300], ['referral_code', 40],
    ['terms_version', 16], ['privacy_version', 16],
  ];
  for (const [k, max] of fields) {
    const v = clip(d[k], max);
    if (v) out[k] = v;
  }
  // v2.31.0 — bukti persetujuan (UU PDP): waktu dicatat server, bukan perangkat.
  // Belum wajib di server supaya aplikasi versi lama yang masih terbuka tetap
  // bisa mendaftar; formulir web dan aplikasi sudah mewajibkan centang.
  if (d.age_confirmed === 'yes' && out.terms_version && out.privacy_version) {
    out.age_confirmed = 'yes';
    out.consented_at = new Date().toISOString();
  } else {
    delete out.terms_version;
    delete out.privacy_version;
  }
  return out;
}

/** Aturan kata sandi pendaftaran. Sama dengan services/passwordRecovery.ts. */
export function signupPasswordProblem(password: string): string | null {
  if (password.length < 8) return 'Kata sandi minimal 8 karakter, dengan huruf dan angka.';
  if (password.length > 72) return 'Kata sandi maksimal 72 karakter.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Kata sandi harus berisi huruf dan angka.';
  }
  return null;
}

function padFrom(started: number) {
  return async () => {
    const left = MIN_RESPONSE_MS - (Date.now() - started);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
  };
}

type LinkResult = { link: string | null; otp: string | null; code: string | null };

async function generateSignupLink(
  db: any,
  o: { email: string; password?: string; data?: Record<string, string>; redirectTo: string },
): Promise<LinkResult> {
  try {
    const { data, error } = await db.auth.admin.generateLink({
      type: 'signup',
      email: o.email,
      ...(o.password ? { password: o.password } : {}),
      options: { ...(o.data ? { data: o.data } : {}), redirectTo: o.redirectTo },
    });
    if (error) {
      return { link: null, otp: null, code: String((error as { code?: string; message?: string }).code ?? (error as { message?: string }).message ?? 'error') };
    }
    return { link: (data as { properties?: { action_link?: string } })?.properties?.action_link ?? null, otp: otpFrom(data), code: null };
  } catch (err) {
    return { link: null, otp: null, code: String((err as { message?: string })?.message ?? 'error') };
  }
}

const alreadyExists = (code: string | null) => !!code && /email_exists|already.*registered/i.test(code);

/** Email sudah terkonfirmasi → kirim tautan masuk ke pemiliknya. */
async function sendLoginLinkInstead(ctx: GatewayContext, email: string, name: string): Promise<void> {
  if (!ctx.sendCatalogEmail) return;
  const minted = await generateMagicCode(ctx.db, email);
  if (!minted) return;
  const res = await ctx.sendCatalogEmail({
    key: 'login-magic-link', to: email,
    vars: { nama: firstName(name), login_url: minted.link, menit: '60', ...(minted.otp ? { kode: minted.otp } : {}) },
  });
  if (!res.ok) console.error('[signup] kirim tautan masuk gagal');
}

async function sendVerify(ctx: GatewayContext, email: string, name: string, link: string, otp: string | null): Promise<void> {
  if (!ctx.sendCatalogEmail) { console.error('[signup] email belum dikonfigurasi'); return; }
  const res = await ctx.sendCatalogEmail({
    key: 'signup-verify', to: email,
    // v2.22.0: kode cadangan untuk email yang dibuka di perangkat lain.
    vars: { nama: firstName(name), verify_url: link, email, ...(otp ? { kode: otp } : {}) },
  });
  if (!res.ok) console.error('[signup] kirim verifikasi gagal');
}

async function rateGate(ctx: GatewayContext, prefix: string, email: string): Promise<ActionResult | null> {
  if (ctx.reqIp && !(await ctx.checkRateLimit(`${prefix}-ip:${ctx.reqIp}`, AUTH_EMAIL_PER_IP_PER_HOUR))) return json({ error: TOO_MANY }, 429);
  const key = await sha256Hex(email);
  if (!(await ctx.checkRateLimit(`${prefix}-email:${key}`, 3))) return json({ error: TOO_MANY }, 429);
  return null;
}

export async function handleSignupEmailAction(
  action: string,
  ctx: GatewayContext,
): Promise<ActionResult | null> {
  if (action !== 'register_with_email' && action !== 'resend_signup_verification') return null;

  const pad = padFrom(Date.now());
  const email = String(ctx.params.email ?? '').trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 254) {
    return json({ error: 'Masukkan alamat email yang valid.' }, 400);
  }
  if (isUntrustedEmail(email)) {
    return json({ error: 'Gunakan alamat email sungguhan, domain tersebut tidak bisa menerima email.' }, 400);
  }

  if (action === 'register_with_email') {
    const password = String(ctx.params.password ?? '');
    const pwProblem = signupPasswordProblem(password);
    if (pwProblem) return json({ error: pwProblem }, 400);
    const data = sanitizeSignupData(ctx.params.data);
    const limited = await rateGate(ctx, 'signup', email);
    if (limited) return limited;

    try {
      const res = await generateSignupLink(ctx.db, {
        email, password, data, redirectTo: signupRedirectFor(data.role),
      });
      if (res.link) {
        await sendVerify(ctx, email, data.name ?? '', res.link, res.otp);
      } else if (alreadyExists(res.code)) {
        await sendLoginLinkInstead(ctx, email, data.name ?? '');
      } else {
        // Kesalahan validasi GoTrue (mis. kata sandi lemah) boleh ditampilkan:
        // tidak membocorkan keberadaan akun.
        if (/weak_password|password/i.test(res.code ?? '')) {
          await pad();
          return json({ error: 'Kata sandi terlalu lemah. Gunakan minimal 8 karakter dengan campuran huruf dan angka.' }, 400);
        }
        console.error('[signup] generateLink gagal', (res.code ?? '').slice(0, 80));
        await pad();
        return json({ error: 'Pendaftaran belum berhasil. Coba lagi sebentar lagi.' }, 502);
      }
    } catch (err) {
      console.error('[signup] gagal', (err as { message?: string })?.message?.slice(0, 120));
    }
    await pad();
    return json({ data: { sent: true } });
  }

  // resend_signup_verification
  const limited = await rateGate(ctx, 'signup-resend', email);
  if (limited) return limited;
  try {
    const { data: profile } = await ctx.db.from('sp_users')
      .select('name, role').eq('email', email).maybeSingle();
    const role = String(profile?.role ?? ctx.params.role ?? 'CUSTOMER').toUpperCase();
    const res = await generateSignupLink(ctx.db, { email, redirectTo: signupRedirectFor(role) });
    if (res.link) await sendVerify(ctx, email, String(profile?.name ?? ''), res.link, res.otp);
    // Tidak ada akun atau sudah terkonfirmasi: tidak mengirim apa pun.
  } catch (err) {
    console.error('[signup-resend] gagal', (err as { message?: string })?.message?.slice(0, 120));
  }
  await pad();
  return json({ data: { sent: true } });
}

// ── Undangan akun yang dibuat admin ──────────────────────────────────────────

const ROLE_LABEL: Record<string, string> = {
  AGENT: 'Mitra Agen',
  B2B_CLIENT: 'Klien Korporat (B2B)',
  CUSTOMER: 'Nasabah',
  INSURANCE_ADMIN: 'Admin Perusahaan Asuransi',
  OPERATOR: 'Operator',
  FINANCE: 'Finance',
  FINANCE_MANAGER: 'Finance Manager',
  FINANCE_DIRECTOR: 'Finance Director',
  ADMIN: 'Admin',
  MASTER_ADMIN: 'Master Admin',
};

const PORTAL_FOR_ROLE: Record<string, string> = {
  AGENT: '/agapps',
  B2B_CLIENT: '/b2bapps',
  CUSTOMER: '',
  OPERATOR: '/operatorapp',
};

export function portalUrlFor(role: string): string {
  return `${APP_ORIGIN}${PORTAL_FOR_ROLE[role] ?? '/admin'}`;
}

function randomPassword(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('') + 'Aa1!';
}

/**
 * Pengganti `auth.admin.inviteUserByEmail`: membuat akun auth terkonfirmasi
 * dengan kata sandi acak yang tidak diketahui siapa pun. Pemilik email
 * membuat kata sandinya sendiri lewat tautan `account-invite` (lihat
 * `sendAccountInvite`). Tidak ada surat yang dikirim Supabase.
 */
export async function createInvitedAuthUser(
  db: any,
  email: string,
  meta: Record<string, unknown>,
): Promise<{ id: string | null; error: { message: string } | null }> {
  const { data, error } = await db.auth.admin.createUser({
    email,
    password: randomPassword(),
    email_confirm: true,
    user_metadata: { ...meta, invited: true },
  });
  if (error) return { id: null, error };
  return { id: data?.user?.id ?? null, error: null };
}

/** Kirim email undangan (tautan atur kata sandi) lewat katalog `account-invite`. */
export async function sendAccountInvite(
  ctx: Pick<GatewayContext, 'db' | 'sendCatalogEmail'>,
  o: { email: string; name: string; role: string; idempotencyKey?: string },
): Promise<MailOutcome> {
  if (!ctx.sendCatalogEmail) return 'unavailable';
  const link = await generateRecoveryLink(ctx.db, o.email);
  if (!link) return 'no_auth_user';
  const res = await ctx.sendCatalogEmail({
    key: 'account-invite',
    to: o.email,
    vars: {
      nama: firstName(o.name),
      peran: ROLE_LABEL[o.role] ?? 'Pengguna',
      email: o.email,
      setup_url: link,
      login_url: portalUrlFor(o.role),
    },
    idempotencyKey: o.idempotencyKey,
  });
  return res.ok ? 'sent' : 'failed';
}
