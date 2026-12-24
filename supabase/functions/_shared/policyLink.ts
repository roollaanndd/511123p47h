// policyLink.ts — tautan khusus e-polis (v2.35.0).
//
// Agen membagikan e-polis ke nasabah lewat WhatsApp atau tautan. Tautannya
// hanya boleh membuka SATU e-polis, berlaku 30 hari, dan tidak membuka data
// lain. Token stateless: HMAC-SHA256 atas `<orderId>.<expiryEpoch>` dengan
// kunci turunan dari service-role key (label "policy-link-v1"), jadi tidak ada
// tabel baru dan kunci bisa diganti dengan menaikkan label.
//
// Format token: base64url(`<orderId>.<expiryEpoch>`) + base64url(mac), tanpa
// pemisah. MAC HMAC-SHA256 selalu 32 byte = 43 karakter base64url, jadi token
// dipecah dari belakang. Satu segmen [A-Za-z0-9_-] juga membuat token ikut
// disamarkan oleh redaksi GA4 (index.html spRedact, services/analytics.ts).
// Modul ini murni Web Crypto (tanpa Deno.env) supaya bisa diuji di vitest;
// pemanggil menyerahkan secret-nya.

export const POLICY_LINK_LABEL = 'policy-link-v1';
export const POLICY_LINK_TTL_SEC = 30 * 86_400;
export const DEFAULT_APP_URL = 'https://myinsurepath.com';

const enc = new TextEncoder();
const MAC_B64_LEN = 43;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function b64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromB64url(s: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(s)) return null;
  try {
    const pad = s.length % 4 === 0 ? '' : '='.repeat(4 - (s.length % 4));
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + pad);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return new Uint8Array(await crypto.subtle.sign('HMAC', k, data as BufferSource));
}

/** Kunci diturunkan dari secret dan label, bukan secret itu sendiri. */
export async function deriveKey(secret: string, label: string = POLICY_LINK_LABEL): Promise<Uint8Array> {
  if (!secret) throw new Error('policy link secret missing');
  return hmac(enc.encode(secret), enc.encode(label));
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function signPolicyLinkToken(
  secret: string,
  orderId: string,
  // `label` memisahkan jenis tautan (mis. "sppa-link-v1"): token e-polis tidak
  // pernah sah sebagai token SPPA, dan sebaliknya.
  opts: { nowMs?: number; ttlSec?: number; label?: string } = {},
): Promise<{ token: string; expiresAt: string }> {
  if (!UUID_RE.test(orderId)) throw new Error('invalid order id');
  const nowSec = Math.floor((opts.nowMs ?? Date.now()) / 1000);
  const exp = nowSec + (opts.ttlSec ?? POLICY_LINK_TTL_SEC);
  const payload = enc.encode(`${orderId.toLowerCase()}.${exp}`);
  const mac = await hmac(await deriveKey(secret, opts.label), payload);
  return { token: `${b64url(payload)}${b64url(mac)}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export type PolicyLinkVerdict =
  | { ok: true; orderId: string; expiresAt: string }
  | { ok: false; reason: 'MALFORMED' | 'BAD_SIGNATURE' | 'EXPIRED' };

export async function verifyPolicyLinkToken(
  secret: string,
  token: string,
  nowMs: number = Date.now(),
  label: string = POLICY_LINK_LABEL,
): Promise<PolicyLinkVerdict> {
  if (typeof token !== 'string' || token.length > 300 || token.length <= MAC_B64_LEN) {
    return { ok: false, reason: 'MALFORMED' };
  }
  const payload = fromB64url(token.slice(0, -MAC_B64_LEN));
  const mac = fromB64url(token.slice(-MAC_B64_LEN));
  if (!payload || !mac || mac.length !== 32) return { ok: false, reason: 'MALFORMED' };
  const expected = await hmac(await deriveKey(secret, label), payload);
  if (!constantTimeEqual(mac, expected)) return { ok: false, reason: 'BAD_SIGNATURE' };
  const text = new TextDecoder().decode(payload);
  const m = text.match(/^([0-9a-f-]{36})\.(\d{1,12})$/);
  if (!m || !UUID_RE.test(m[1])) return { ok: false, reason: 'MALFORMED' };
  const exp = Number(m[2]);
  if (!Number.isFinite(exp) || exp * 1000 <= nowMs) return { ok: false, reason: 'EXPIRED' };
  return { ok: true, orderId: m[1], expiresAt: new Date(exp * 1000).toISOString() };
}

/** Alamat publik aplikasi; hanya https yang diterima, selain itu bawaan. */
export function resolveAppUrl(raw: string | null | undefined): string {
  try {
    const u = new URL(String(raw ?? ''));
    if (u.protocol === 'https:') return u.origin;
  } catch { /* bawaan */ }
  return DEFAULT_APP_URL;
}

export function policyLinkUrl(appUrl: string, token: string): string {
  return `${resolveAppUrl(appUrl)}/polis/${token}`;
}

/** Halaman konfirmasi SPPA nasabah (persetujuan sebelum bayar). */
export function sppaLinkUrl(appUrl: string, token: string): string {
  return `${resolveAppUrl(appUrl)}/sppa/${token}`;
}

/** Path objek di bucket policy-documents dari URL yang disimpan di order. */
export function policyObjectPath(storedUrl: string | null | undefined, orderNumber: string): string | null {
  if (!storedUrl) return null;
  let pathname: string;
  try { pathname = new URL(storedUrl).pathname; } catch { pathname = String(storedUrl); }
  const raw = pathname.split('/policy-documents/')[1];
  if (!raw) return null;
  let path: string;
  try { path = decodeURIComponent(raw); } catch { return null; }
  if (path.includes('..') || !path.startsWith(`${orderNumber}/`)) return null;
  return path;
}

/** Nama ditampilkan sebagian di halaman publik: "Budi S****o". */
export function maskName(name: string | null | undefined): string {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '-';
  return words
    .map((w, i) => (i === 0 || w.length <= 2 ? w : `${w[0]}${'*'.repeat(Math.max(1, w.length - 2))}${w[w.length - 1]}`))
    .join(' ');
}
