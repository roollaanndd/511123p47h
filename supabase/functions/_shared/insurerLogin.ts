// insurerLogin.ts — aturan murni login Insurer lewat email terdaftar (v2.10.2).
//
// Alur: Insurer mengetik email kantor → bila email itu terdaftar sebagai
// pic_email/admin_email insurer aktif, server mengirim kode 6 digit (berlaku
// 10 menit, maksimal 5 percobaan) → kode benar menerbitkan sesi Insurer 7 hari
// yang sama dengan token undangan. Token undangan tetap berfungsi.
//
// Dipakai data-gateway (Deno) dan unit test (Node/Vitest): hanya WebCrypto.
// Kode mentah TIDAK pernah disimpan: yang tersimpan SHA-256(salt:kode) dengan
// salt acak per permintaan, dan pembandingan berwaktu konstan.

export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000;
export const LOGIN_CODE_MAX_ATTEMPTS = 5;
/** Permintaan kode per alamat email per jam (selain batas per-IP gateway). */
export const LOGIN_CODE_REQUESTS_PER_EMAIL_PER_HOUR = 5;
export const INSURER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const EMAIL_RE = /^[^\s@<>"'(),;:]+@[^\s@<>"'(),;:]+\.[a-z]{2,}$/i;
const CODE_RE = /^\d{6}$/;

/** Huruf kecil, tanpa spasi; null bila bukan email yang wajar (≤254 char). */
export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const e = raw.trim().toLowerCase();
  if (e.length < 6 || e.length > 254 || !EMAIL_RE.test(e)) return null;
  return e;
}

/** Terima "123 456" / "123-456" dari tempel; kembalikan 6 digit atau null. */
export function normalizeCode(raw: unknown): string | null {
  if (typeof raw !== 'string' && typeof raw !== 'number') return null;
  const c = String(raw).replace(/[\s-]/g, '');
  return CODE_RE.test(c) ? c : null;
}

/**
 * 6 digit dari CSPRNG (bukan Math.random), tanpa bias modulo: nilai di atas
 * kelipatan 1.000.000 terbesar yang muat di uint32 dibuang lalu diambil ulang.
 */
const CODE_SPACE = 1_000_000;
const UNBIASED_LIMIT = Math.floor(0x1_0000_0000 / CODE_SPACE) * CODE_SPACE;
export function newLoginCode(): string {
  const buf = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0] < UNBIASED_LIMIT) return String(buf[0] % CODE_SPACE).padStart(6, '0');
  }
}

export const newSalt = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)))
    .map(b => b.toString(16).padStart(2, '0')).join('');

export async function sha256Hex(s: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, '0')).join('');
}

export const hashLoginCode = (code: string, salt: string): Promise<string> =>
  sha256Hex(`${salt}:${code}`);

/** Perbandingan berwaktu konstan untuk dua hex sepanjang sama. */
export function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export interface LoginCodeRow {
  id: string;
  code_hash: string;
  salt: string;
  expires_at: string;
  attempts: number;
  consumed_at: string | null;
}

export type CodeCheck = 'ok' | 'invalid' | 'expired' | 'locked';

/** Keputusan murni untuk satu baris kode (tanpa I/O), mudah diuji. */
export async function checkLoginCode(row: LoginCodeRow | null, code: string, now = Date.now()): Promise<CodeCheck> {
  if (!row || row.consumed_at) return 'invalid';
  if (new Date(row.expires_at).getTime() <= now) return 'expired';
  if ((row.attempts ?? 0) >= LOGIN_CODE_MAX_ATTEMPTS) return 'locked';
  const hash = await hashLoginCode(code, row.salt);
  return timingSafeHexEqual(hash, row.code_hash) ? 'ok' : 'invalid';
}
