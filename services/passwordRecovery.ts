// passwordRecovery.ts — aturan layar "Buat kata sandi baru" (v2.25.0).
//
// Alurnya: email reset (Resend) membawa tautan unik per akun + kode 6 digit.
// Tautan → GoTrue memverifikasi token sekali pakai → kembali ke
// https://myinsurepath.com?reset=1 dengan sesi pemulihan untuk akun itu saja
// → AuthGate menampilkan formulir → updateUser menyimpan sandi di Supabase
// Auth → sesi lain akun itu dikeluarkan → pengguna diarahkan ke aplikasinya.
//
// Berkas ini hanya logika murni supaya bisa diuji tanpa browser.

export type RecoveryLinkProblem = 'expired' | 'invalid' | null;

export interface RecoveryUrlState {
  /** URL ini milik alur atur ulang kata sandi. */
  isRecovery: boolean;
  /** GoTrue mengembalikan galat: tautan kedaluwarsa, sudah dipakai, atau rusak. */
  problem: RecoveryLinkProblem;
}

/**
 * Baca `?reset=1` dan hash/query dari GoTrue. Tautan yang sudah dipakai atau
 * kedaluwarsa kembali sebagai `#error=access_denied&error_code=otp_expired`.
 */
export function readRecoveryUrl(search: string, hash: string): RecoveryUrlState {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
  const isRecovery = q.get('reset') === '1' || h.get('type') === 'recovery';
  const code = h.get('error_code') ?? q.get('error_code') ?? '';
  const err = h.get('error') ?? q.get('error') ?? '';
  const desc = h.get('error_description') ?? q.get('error_description') ?? '';
  let problem: RecoveryLinkProblem = null;
  if (/otp_expired|expired/i.test(`${code} ${desc}`)) problem = 'expired';
  else if (code || err) problem = 'invalid';
  return { isRecovery, problem };
}

export const MIN_PASSWORD_LENGTH = 8;

export interface PasswordRuleState {
  length: boolean;
  letter: boolean;
  number: boolean;
}

export function passwordRules(pw: string): PasswordRuleState {
  return {
    length: pw.length >= MIN_PASSWORD_LENGTH,
    letter: /[A-Za-z]/.test(pw),
    number: /\d/.test(pw),
  };
}

export const isPasswordAcceptable = (pw: string): boolean => {
  const r = passwordRules(pw);
  return r.length && r.letter && r.number;
};

/** Pesan galat updateUser yang bisa dipahami pengguna. */
export function resetPasswordErrorMessage(raw: unknown, en = false): string {
  const msg = String((raw as { message?: string })?.message ?? raw ?? '');
  const code = String((raw as { code?: string })?.code ?? '');
  const status = Number((raw as { status?: number })?.status ?? 0);
  const t = (e: string, id: string) => (en ? e : id);
  if (code === 'same_password' || /should be different/i.test(msg)) {
    return t('The new password must be different from the old one.', 'Kata sandi baru harus berbeda dari yang lama.');
  }
  if (code === 'weak_password' || /weak|at least \d+ characters|should contain/i.test(msg)) {
    return t(
      'That password is too weak. Use at least 8 characters with letters and numbers.',
      'Kata sandi terlalu lemah. Pakai minimal 8 karakter berisi huruf dan angka.',
    );
  }
  if (/session.*(missing|not found)|jwt|expired|invalid.*token/i.test(msg) || code === 'session_not_found') {
    return linkProblemMessage('expired', en);
  }
  if (status === 429 || /rate limit|too many/i.test(msg)) {
    return t('Too many attempts. Wait a few minutes, then try again.', 'Terlalu banyak percobaan. Tunggu beberapa menit, lalu coba lagi.');
  }
  if (/failed to fetch|network/i.test(msg)) {
    return t('Connection problem. Check your internet, then try again.', 'Koneksi bermasalah. Cek internet kamu, lalu coba lagi.');
  }
  return t('The password could not be saved. Try again.', 'Kata sandi belum tersimpan. Coba lagi.');
}

export function linkProblemMessage(problem: Exclude<RecoveryLinkProblem, null>, en = false): string {
  return problem === 'expired'
    ? (en
      ? 'This reset link has expired or was already used. Enter your email to get a new one.'
      : 'Tautan reset ini sudah kedaluwarsa atau sudah dipakai. Masukkan email kamu untuk minta tautan baru.')
    : (en
      ? 'This reset link is not valid. Enter your email to get a new one.'
      : 'Tautan reset ini tidak valid. Masukkan email kamu untuk minta tautan baru.');
}
