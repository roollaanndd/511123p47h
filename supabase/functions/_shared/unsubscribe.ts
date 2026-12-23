// unsubscribe.ts — tautan berhenti berlangganan email kampanye (v2.31.0).
//
// Setiap email kampanye membawa tautan unik:
//   https://myinsurepath.com/berhenti-langganan?token=<email-base64url>.<hmac>
// Token ditandatangani HMAC-SHA256, jadi orang lain tidak bisa membuat token
// untuk email yang bukan miliknya. Email tidak pernah muncul sebagai parameter
// sendiri di URL (index.html menyamarkan `token` sebelum dikirim ke analitik).
//
// Kunci: EMAIL_UNSUBSCRIBE_SECRET bila diset; kalau tidak, diturunkan dari
// service role key dengan label tetap, sehingga tidak perlu rahasia baru.
// Mengganti salah satunya membuat tautan lama tidak berlaku (berhenti
// langganan tetap bisa lewat halo@myinsurepath.com).

const enc = new TextEncoder();
const LABEL = 'surepath-unsubscribe-v1';
export const UNSUBSCRIBE_PAGE = 'https://myinsurepath.com/berhenti-langganan';

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

async function hmac(secret: string, message: string): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(message)));
}

function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** Kunci penandatangan. null bila tidak ada rahasia sama sekali (jangan kirim kampanye). */
export async function unsubscribeSecret(env: (k: string) => string | undefined): Promise<string | null> {
  const own = env('EMAIL_UNSUBSCRIBE_SECRET')?.trim();
  if (own && own.length >= 32) return own;
  const sr = env('SUPABASE_SERVICE_ROLE_KEY')?.trim();
  if (!sr) return null;
  return b64url(await hmac(sr, LABEL));
}

export function normalizeEmail(raw: unknown): string {
  return String(raw ?? '').trim().toLowerCase();
}

export async function unsubscribeToken(email: string, secret: string): Promise<string> {
  const e = normalizeEmail(email);
  return `${b64url(enc.encode(e))}.${b64url(await hmac(secret, `${LABEL}:${e}`))}`;
}

/** Email pemilik token, atau null bila token rusak atau tanda tangannya salah. */
export async function verifyUnsubscribeToken(token: unknown, secret: string): Promise<string | null> {
  const t = String(token ?? '');
  if (t.length < 10 || t.length > 700) return null;
  const [p, sig, extra] = t.split('.');
  if (!p || !sig || extra !== undefined) return null;
  const emailBytes = fromB64url(p);
  const sigBytes = fromB64url(sig);
  if (!emailBytes || !sigBytes) return null;
  const email = new TextDecoder().decode(emailBytes);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || email !== normalizeEmail(email)) return null;
  const expected = await hmac(secret, `${LABEL}:${email}`);
  return sameBytes(expected, sigBytes) ? email : null;
}

export async function unsubscribeUrl(email: string, secret: string): Promise<string> {
  return `${UNSUBSCRIBE_PAGE}?token=${await unsubscribeToken(email, secret)}`;
}

/** a***@domain.com — untuk ditampilkan di halaman konfirmasi. */
export function maskEmail(email: string): string {
  const [user, domain] = email.split('@');
  if (!user || !domain) return '';
  return `${user[0]}${'*'.repeat(Math.max(1, Math.min(user.length - 1, 5)))}@${domain}`;
}
