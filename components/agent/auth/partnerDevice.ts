// Dua catatan kecil di HP mitra untuk layar masuk dan daftar (v2.81.0).
//
//   akun      nama depan, email, dan cara masuk (Google atau email) mitra yang
//             terakhir masuk di HP ini, supaya kunjungan berikutnya langsung
//             ditawari cara yang benar. Kata sandi, KTP, dan nomor HP tidak
//             pernah disimpan di sini.
//   daftar    email yang sedang menunggu kode. Orang membuka aplikasi email
//             untuk mengambil kode; HP sering menutup aplikasi ini sementara itu.
//             Berlaku 60 menit, sama dengan masa berlaku kodenya.
//
// Keduanya hanya mempercepat pengisian. Yang menentukan siapa yang masuk tetap
// server.

const ACCOUNT_KEY = 'sp_partner_account';
const SIGNUP_KEY = 'sp_partner_signup';
export const SIGNUP_TTL_MS = 60 * 60 * 1000;

export type PartnerSignInWay = 'google' | 'email';

export interface PartnerAccount {
  /** Nama depan saja. */
  name: string;
  email: string;
  /** Cara masuk terakhir. Kosong untuk catatan dari sebelum v2.93.0. */
  via?: PartnerSignInWay;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const readJson = (key: string): Record<string, unknown> | null => {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? 'null') as unknown;
    return v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
};
const remove = (key: string) => { try { localStorage.removeItem(key); } catch { /* mode privat */ } };

export function rememberPartner(user: { name?: unknown; email?: unknown; via?: PartnerSignInWay }): void {
  const email = String(user.email ?? '').trim().toLowerCase();
  if (!EMAIL.test(email)) return;
  const name = String(user.name ?? '').trim().split(/\s+/)[0].slice(0, 40);
  // Tanpa cara masuk yang baru, yang sudah tercatat untuk email ini dipertahankan.
  const known = readPartner();
  const via = user.via ?? (known?.email === email ? known.via : undefined);
  try { localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ name, email, ...(via ? { via } : {}) })); } catch { /* mode privat */ }
}

export function readPartner(): PartnerAccount | null {
  const v = readJson(ACCOUNT_KEY);
  if (!v || typeof v.email !== 'string' || !EMAIL.test(v.email)) return null;
  const via = v.via === 'google' || v.via === 'email' ? v.via : undefined;
  return { email: v.email, name: typeof v.name === 'string' ? v.name.slice(0, 40) : '', ...(via ? { via } : {}) };
}

export const forgetPartner = (): void => remove(ACCOUNT_KEY);

/** ri***@contoh.id: cukup untuk mengenali akun sendiri, tidak untuk disalin orang. */
export function maskEmail(email: string): string {
  const at = email.lastIndexOf('@');
  if (at < 1) return email;
  return `${email.slice(0, at > 2 ? 2 : 1)}***${email.slice(at)}`;
}

export function holdSignup(email: string, now = Date.now()): void {
  try { localStorage.setItem(SIGNUP_KEY, JSON.stringify({ email: email.trim().toLowerCase(), at: now })); } catch { /* mode privat */ }
}

/** Email pendaftaran yang kodenya masih berlaku, atau null. */
export function heldSignup(now = Date.now()): string | null {
  const v = readJson(SIGNUP_KEY);
  const at = Number(v?.at);
  if (!v || typeof v.email !== 'string' || !EMAIL.test(v.email) || !(at > 0) || now - at > SIGNUP_TTL_MS || at - now > 60_000) {
    if (v) remove(SIGNUP_KEY);
    return null;
  }
  return v.email;
}

export const releaseSignup = (): void => remove(SIGNUP_KEY);

/**
 * Nomor WhatsApp Indonesia ditulis 08…, bentuk yang dipakai hampir semua profil
 * mitra. Kosong bila angkanya tidak masuk akal.
 */
export function partnerPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  const local = digits.startsWith('62') ? `0${digits.slice(2).replace(/^0/, '')}` : digits.startsWith('8') ? `0${digits}` : digits;
  return /^08\d{7,12}$/.test(local) ? local : '';
}

/** Kotak masuk di web untuk layanan email yang umum; selain itu tidak ditebak. */
export function inboxLink(email: string): { name: string; href: string } | null {
  const domain = email.slice(email.lastIndexOf('@') + 1).toLowerCase();
  if (domain === 'gmail.com' || domain === 'googlemail.com') return { name: 'Gmail', href: 'https://mail.google.com/mail/' };
  if (/^(outlook|hotmail|live)\./.test(domain)) return { name: 'Outlook', href: 'https://outlook.live.com/mail/' };
  if (/^(yahoo|ymail|rocketmail)\./.test(domain)) return { name: 'Yahoo Mail', href: 'https://mail.yahoo.com/' };
  if (domain === 'icloud.com' || domain === 'me.com') return { name: 'iCloud Mail', href: 'https://www.icloud.com/mail/' };
  return null;
}
