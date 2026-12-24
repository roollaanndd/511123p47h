// pin.ts — hash/verifikasi PIN 6 digit agen SurePath.
//
// Dipakai data-gateway (Deno) dan unit test (Node/Vitest). sengaja memakai
// WebCrypto saja supaya satu implementasi jalan di dua runtime. Parameter
// mengikuti pola services/authService.ts: PBKDF2-HMAC-SHA256, 210.000 iterasi,
// salt acak 16 byte, hasil 32 byte. PIN mentah TIDAK pernah disimpan dan
// TIDAK pernah dipakai sebagai kunci audit.

import { deriveKey, hmac } from './policyLink.ts';

const ITERATIONS = 210000;

const PIN_RE = /^\d{6}$/;

export const isValidPin = (value: unknown): value is string =>
  typeof value === 'string' && PIN_RE.test(value);

const toBase64 = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes));

const fromBase64 = (value: string): Uint8Array | null => {
  try {
    const raw = atob(value);
    return Uint8Array.from(raw, c => c.charCodeAt(0));
  } catch {
    return null;
  }
};

/** Salt 16 byte, base64 — sama panjangnya dengan salt di authService.ts. */
export const newPinSalt = (): string =>
  toBase64(crypto.getRandomValues(new Uint8Array(16)));

export async function hashPin(pin: string, saltB64: string): Promise<string> {
  const salt = fromBase64(saltB64);
  if (!salt || salt.length !== 16) throw new Error('Salt PIN tidak valid');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pin),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return toBase64(new Uint8Array(bits));
}

// ── Format tersimpan ───────────────────────────────────────────────────────
//
// sp_users.pin_hash dan pin_salt bisa dibaca pemilik sesi lewat REST, dan 6
// digit hanya sejuta kemungkinan. Karena itu hasil PBKDF2 dibungkus HMAC dengan
// kunci yang hanya ada di server ("lada"): tanpa kunci itu, tebakan di luar
// server tidak bisa dicocokkan.
//
//   v1 (lama)     base64 PBKDF2                          44 karakter, berakhir "="
//   v2 (sekarang) "2" + base64 HMAC(lada, v1) tanpa "="  44 karakter, tidak berakhir "="
//
// Panjangnya sengaja tetap 44 supaya CHECK di tabel tidak perlu diubah.

export const PIN_PEPPER_LABEL = 'pin-pepper-v1';

export const isLegacyPinHash = (hash: unknown): boolean => typeof hash === 'string' && hash.endsWith('=');

/** Bungkus hash v1 menjadi v2. Tidak butuh PIN-nya, jadi hash lama bisa dinaikkan kapan saja. */
export async function pepperPinHash(v1: string, secret: string): Promise<string> {
  const mac = await hmac(await deriveKey(secret, PIN_PEPPER_LABEL), new TextEncoder().encode(v1));
  return `2${toBase64(mac).replace(/=+$/, '')}`;
}

/** Catatan PIN baru, selalu v2. */
export async function makePinRecord(pin: string, secret: string): Promise<{ hash: string; salt: string }> {
  if (!secret) throw new Error('PIN pepper missing');
  const salt = newPinSalt();
  return { hash: await pepperPinHash(await hashPin(pin, salt), secret), salt };
}

/**
 * Cocokkan PIN dengan catatan v1 atau v2. `secrets[0]` adalah kunci yang
 * berlaku; sisanya kunci lama selama rotasi. `upgrade` terisi bila hash
 * tersimpan perlu diganti ke v2 dengan kunci yang berlaku.
 */
export async function verifyPinRecord(
  pin: string, hash: string, salt: string, secrets: readonly string[],
): Promise<{ ok: boolean; upgrade: string | null }> {
  const no = { ok: false, upgrade: null };
  try {
    const v1 = await hashPin(pin, salt);
    if (isLegacyPinHash(hash)) {
      return timingSafeEqual(v1, hash) ? { ok: true, upgrade: secrets[0] ? await pepperPinHash(v1, secrets[0]) : null } : no;
    }
    let match = -1;
    for (let i = 0; i < secrets.length; i++) {
      if (timingSafeEqual(await pepperPinHash(v1, secrets[i]), hash) && match < 0) match = i;
    }
    if (match < 0) return no;
    return { ok: true, upgrade: match === 0 ? null : await pepperPinHash(v1, secrets[0]) };
  } catch {
    return no;
  }
}

/** Perbandingan konstan terhadap panjang string yang sama. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Hash v1 langsung; dipakai kode OTP reset di tabel yang tidak bisa dibaca klien. */
export async function verifyPin(pin: string, hash: string, salt: string): Promise<boolean> {
  try {
    return timingSafeEqual(await hashPin(pin, salt), hash);
  } catch {
    return false;
  }
}

/**
 * OTP reset 6 digit, tiap angka sama besar peluangnya: bait 250 ke atas dibuang
 * supaya 0-249 terbagi rata ke 10 angka.
 */
export function newOtp(): string {
  let otp = '';
  while (otp.length < 6) {
    for (const b of crypto.getRandomValues(new Uint8Array(12))) {
      if (b < 250 && otp.length < 6) otp += Math.floor(b / 25);
    }
  }
  return otp;
}
