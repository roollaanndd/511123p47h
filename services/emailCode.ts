// emailCode.ts — verifikasi kode cadangan dari email (v2.22.0).
//
// Email verifikasi, tautan masuk dan atur ulang kata sandi membawa tautan
// DAN kode. Keduanya token GoTrue yang sama (generateLink → email_otp), jadi:
//  - memakai salah satunya menghabiskan keduanya (sekali pakai),
//  - masa berlakunya sama (setelan "Email OTP Expiration" di Supabase Auth),
//  - percobaan kode dibatasi GoTrue per IP ("token verifications").
//
// Kode dipakai saat email dibuka di perangkat lain: pengguna mengetiknya di
// layar yang masih terbuka, dan sesi terbentuk di perangkat ini.
import { supabase } from './db';

export type EmailCodeType = 'signup' | 'magiclink' | 'recovery';

/**
 * Jumlah kotak kode, dan panjang yang dikirim otomatis begitu lengkap.
 * Sama dengan setelan Supabase Auth "Email OTP Length" produksi: 8 (v2.52.1;
 * sebelumnya 6 sehingga kode 8 angka di email tidak bisa diketik). Kode lain
 * 6–10 angka tetap bisa dikirim lewat tombol, jadi perubahan setelan tidak
 * mengunci pengguna.
 */
export const EMAIL_CODE_LENGTH = 8;

/**
 * Batas kode salah per email yang dikirim. Setelah ini layar meminta email baru,
 * jadi satu kode tidak bisa ditebak berulang kali dari layar yang sama. GoTrue
 * tetap membatasi verifikasi per IP di sisi server.
 */
export const MAX_WRONG_EMAIL_CODES = 5;

export type EmailCodeFailure = 'wrong' | 'rate' | 'network';

/** Hanya angka, maksimal 10 (GoTrue bisa disetel 6–10 digit). */
export const normalizeEmailCode = (raw: string): string => raw.replace(/\D/g, '').slice(0, 10);

export const isEmailCodeShape = (code: string): boolean => /^\d{6,10}$/.test(code);

/** Jenis kegagalan: hanya 'wrong' yang dihitung ke batas kode salah. */
export function emailCodeFailureKind(raw: unknown): EmailCodeFailure {
  const msg = String((raw as { message?: string })?.message ?? raw ?? '');
  const status = Number((raw as { status?: number })?.status ?? 0);
  if (status === 429 || /rate limit|too many|security purposes/i.test(msg)) return 'rate';
  if (/failed to fetch|network|load failed|timeout/i.test(msg)) return 'network';
  return 'wrong';
}

/** Pesan ramah, tanpa membocorkan apakah email terdaftar. */
export function emailCodeErrorMessage(raw: unknown, en = false): string {
  const kind = emailCodeFailureKind(raw);
  if (kind === 'network') {
    return en
      ? 'Connection problem. Check your internet, then try again.'
      : 'Koneksi bermasalah. Cek internet kamu, lalu coba lagi.';
  }
  if (kind === 'rate') {
    return en
      ? 'Too many attempts. Wait a few minutes, then try again.'
      : 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.';
  }
  return en
    ? 'The code is wrong or has expired. Check the latest email, or send a new one.'
    : 'Kode salah atau sudah kedaluwarsa. Cek email terbaru, atau kirim ulang.';
}

export async function verifyEmailCode(
  email: string,
  code: string,
  type: EmailCodeType,
  en = false,
): Promise<{ ok: true } | { ok: false; error: string; kind: EmailCodeFailure }> {
  const token = normalizeEmailCode(code);
  const address = email.trim().toLowerCase();
  if (!address || !isEmailCodeShape(token)) {
    return { ok: false, kind: 'wrong', error: en ? 'Enter the code from the email.' : 'Masukkan kode dari email.' };
  }
  try {
    const { data, error } = await supabase.auth.verifyOtp({ email: address, token, type });
    if (error || !data?.session) {
      const raw = error ?? 'invalid';
      return { ok: false, kind: emailCodeFailureKind(raw), error: emailCodeErrorMessage(raw, en) };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, kind: emailCodeFailureKind(e), error: emailCodeErrorMessage(e, en) };
  }
}
