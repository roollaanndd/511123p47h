// Bentuk pengguna yang disimpan di SUREPATH_SESSION.
//
// Semua jalur login dan pemuatan ulang sesi memakai fungsi ini, jadi nilai dari
// server (verified, tier, kode agen, foto) sudah ada sejak masuk, tidak baru
// muncul setelah halaman dimuat ulang. NIK, nomor HP, dan alamat sengaja tidak
// ikut: sesi disimpan di localStorage.
import type { UserRole } from '../types';

const PROFILE_FIELDS = [
  'name', 'role', 'verified', 'tier', 'agent_code', 'commission_rate', 'profile_photo_url',
] as const;

type Row = Record<string, any>;

/** Nilai profil terbaru di atas sesi lama. Kolom yang tidak dikirim server tidak menghapus nilai lama. */
export function refreshSessionUser<T extends Row>(user: T, profile: Row): T {
  const next: Row = { ...user, allowed_apps: profile.allowed_apps ?? null };
  for (const key of PROFILE_FIELDS) next[key] = profile[key] ?? user[key];
  return next as T;
}

/** Sesi baru setelah login. `authId` dipakai untuk kode cadangan bila profil belum punya kode. */
export function sessionUserFromProfile(profile: Row, authId: string = profile.id) {
  return refreshSessionUser({
    id: profile.id as string,
    supabaseId: profile.id as string,
    email: profile.email as string,
    role: profile.role as UserRole,
    nodeId: (profile.agent_code ?? `SP-${authId.slice(0, 8).toUpperCase()}`) as string,
    trustScore: (profile.trust_score ?? undefined) as number | undefined,
  }, profile);
}
