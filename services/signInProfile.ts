// signInProfile.ts — satu pintu dari akun Auth ke profil SurePath (v2.93.0).
//
// App.tsx dan AuthGate sama-sama mendengar "sudah masuk", jadi keduanya dulu
// meminta gateway membuat profil pada saat yang sama. Satu permintaan menang,
// yang lain ditolak karena profilnya sudah ada, dan pendaftar Google bisa
// terlempar ke layar pilihan peran yang lama. Di sini permintaan untuk akun
// yang sama digabung, dan penolakan "sudah ada" berarti: baca lagi.
import { ensureProfile, fetchMyProfileForLogin, supabase } from './supabaseService';
import { signupConsentFields } from './signupConsent';
import { isCustomerPortalOpen } from './customerPortal';
import type { SpUser } from './dbTypes';

export type SelfServeRole = 'CUSTOMER' | 'AGENT';

export interface AuthAccount {
  id: string;
  email?: string | null;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
}

export type SignInProfile =
  | { kind: 'ready'; profile: SpUser; created: boolean }
  /** Akun baru tanpa peran: pemanggil menanyakannya, tidak pernah menebak. */
  | { kind: 'choose-role' }
  /** Akun nasabah baru selama portal nasabah ditutup: tidak dibuatkan profil. */
  | { kind: 'customer-closed' }
  | { kind: 'unavailable'; reason: string };

const REREAD_DELAY_MS = 700;
const running = new Map<string, Promise<SignInProfile>>();

const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

/**
 * Nama tampilan sampai orangnya mengisi sendiri: nama dari Google, atau bagian
 * depan email yang dirapikan (rina.saputri92 → Rina Saputri).
 */
export function displayNameFor(user: Pick<AuthAccount, 'email' | 'user_metadata'>): string {
  const given = text(user.user_metadata?.full_name) || text(user.user_metadata?.name);
  if (given) return given;
  const words = text(user.email).split('@')[0].replace(/[^\p{L}]+/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return words.slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ') || 'Pengguna';
}

/** Peran yang sudah dipilih saat mendaftar, kalau tidak ada: aplikasi yang dibuka. */
export function selfServeRole(user: Pick<AuthAccount, 'user_metadata'>, entry: SelfServeRole | null): SelfServeRole | null {
  const meta = text(user.user_metadata?.role).toUpperCase();
  return meta === 'AGENT' || meta === 'CUSTOMER' ? meta : entry;
}

/**
 * Akun yang hanya punya Google tidak punya kata sandi, jadi layar masuk tidak
 * boleh memintanya. Akun yang juga punya email tetap ditanya kata sandi.
 */
export function isGoogleOnly(user: Pick<AuthAccount, 'app_metadata'> | null | undefined): boolean {
  const meta = user?.app_metadata ?? {};
  const providers = Array.isArray(meta.providers) ? meta.providers : [meta.provider];
  return providers.includes('google') && !providers.includes('email');
}

async function load(user: AuthAccount, entry: SelfServeRole | null): Promise<SignInProfile> {
  const found = await fetchMyProfileForLogin();
  if (found.profile) return { kind: 'ready', profile: found.profile, created: false };
  if (found.transientError) return { kind: 'unavailable', reason: found.lastError ?? 'profile lookup failed' };

  const role = selfServeRole(user, entry);
  if (!role) return { kind: 'choose-role' };
  if (role === 'CUSTOMER' && !isCustomerPortalOpen()) {
    // Pernah mulai mendaftar sebagai nasabah, sekarang membuka Apps Mitra:
    // ditanya, tidak ditebak.
    return entry === 'AGENT' ? { kind: 'choose-role' } : { kind: 'customer-closed' };
  }

  let referral: string | null = null;
  try { referral = localStorage.getItem('SUREPATH_REF') || null; } catch { /* mode privat */ }
  const made = await ensureProfile({ name: displayNameFor(user), role, referral_code: referral }).catch(() => null);
  if (made) {
    if (referral) { try { localStorage.removeItem('SUREPATH_REF'); } catch { /* mode privat */ } }
    const created = made.__existed !== true;
    if (created && role === 'AGENT') void noteSignupConsent(user);
    return { kind: 'ready', profile: made, created };
  }
  // Ditolak bisa berarti tab lain sudah membuatnya lebih dulu.
  await new Promise(done => setTimeout(done, REREAD_DELAY_MS));
  const again = await fetchMyProfileForLogin(1);
  return again.profile
    ? { kind: 'ready', profile: again.profile, created: false }
    : { kind: 'unavailable', reason: 'profile creation failed' };
}

/** Baca profil akun ini, atau buat bila memang belum ada. Aman dipanggil bersamaan. */
export function loadSignInProfile(user: AuthAccount, entry: SelfServeRole | null): Promise<SignInProfile> {
  const key = `${user.id}:${selfServeRole(user, entry) ?? ''}`;
  const current = running.get(key);
  if (current) return current;
  const next = load(user, entry).finally(() => running.delete(key));
  running.set(key, next);
  return next;
}

/**
 * Persetujuan S&K dan Kebijakan Privasi saat mendaftar dicatat di akun, juga
 * untuk pendaftar Google yang tidak melewati formulir (UU PDP Pasal 24). Yang
 * sudah tercatat tidak ditimpa. Tidak menahan masuk.
 *
 * Ini bukan persetujuan Perjanjian Kemitraan: itu tetap ditandatangani sendiri
 * sebelum order pertama.
 */
export async function noteSignupConsent(user: AuthAccount): Promise<void> {
  if (text(user.user_metadata?.terms_version)) return;
  try {
    await supabase.auth.updateUser({
      data: { ...signupConsentFields(), consented_at: new Date().toISOString(), consent_via: isGoogleOnly(user) ? 'google' : 'email' },
    });
  } catch { /* dicoba lagi lewat perjanjian sebelum order pertama */ }
}
