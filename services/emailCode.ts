// emailCode.ts — verifikasi kode cadangan dari email (v2.21.0).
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

/** Hanya angka, maksimal 10 (GoTrue bisa disetel 6–10 digit). */
export const normalizeEmailCode = (raw: string): string => raw.replace(/\D/g, '').slice(0, 10);

export const isEmailCodeShape = (code: string): boolean => /^\d{6,10}$/.test(code);

/** Pesan ramah, tanpa membocorkan apakah email terdaftar. */
export function emailCodeErrorMessage(raw: unknown, en = false): string {
  const msg = String((raw as { message?: string })?.message ?? raw ?? '');
  const status = Number((raw as { status?: number })?.status ?? 0);
  if (status === 429 || /rate limit|too many|security purposes/i.test(msg)) {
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
): Promise<{ ok: true } | { ok: false; error: string }> {
  const token = normalizeEmailCode(code);
  const address = email.trim().toLowerCase();
  if (!address || !isEmailCodeShape(token)) {
    return { ok: false, error: en ? 'Enter the code from the email.' : 'Masukkan kode dari email.' };
  }
  try {
    const { data, error } = await supabase.auth.verifyOtp({ email: address, token, type });
    if (error || !data?.session) return { ok: false, error: emailCodeErrorMessage(error ?? 'invalid', en) };
    return { ok: true };
  } catch (e) {
    return { ok: false, error: emailCodeErrorMessage(e, en) };
  }
}
