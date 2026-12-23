// Agent / user profile management.
//
// All functions that read or write the `sp_users` table (agent profiles,
// customer profiles, B2B client profiles, admin user lookups, verification
// toggles, B2B profile helpers) live here.

import { supabase, callGateway } from './db';
import { pickTrustProfile, type AccountTrustProfile } from './agentOnboardingChecklist';
import type { SpUser } from './dbTypes';

// ─── Agent Profile ────────────────────────────────────────────────────────────

export async function getAgentProfile(agentId: string): Promise<SpUser | null> {
  const { data, error } = await callGateway('get_user_profile', { user_id: agentId });
  if (error) return null;
  return (data as SpUser) ?? null;
}

export async function updateAgentProfile(
  _agentId: string,
  updates: { name?: string; phone?: string; address?: string },
): Promise<boolean> {
  const { error } = await callGateway('update_my_profile', updates);
  if (error) { console.error('updateAgentProfile:', error); return false; }
  return true;
}

export async function getAgentByEmail(_email: string): Promise<SpUser | null> {
  // Always called with the current user's own email after Supabase Auth sign-in.
  // Route through the gateway so the result is always the authenticated caller's
  // own profile, avoiding a direct open query on sp_users.
  const { data, error } = await callGateway('get_my_profile');
  if (error || !data) return null;
  return data as SpUser;
}

// Returns the current user's profile, creating it server-side (from the
// verified JWT identity) if it doesn't exist yet. Safe to call repeatedly.
//
// ROLE STICKINESS: the gateway ignores `role` if a profile already exists —
// once picked, the user's role is immutable through this endpoint. The `existed`
// flag on the return tells the caller whether the profile was pre-existing
// (so they can respect it) or freshly created (so the caller's requested role
// was honored).
export async function ensureProfile(params?: {
  name?: string;
  phone?: string;
  role?: 'CUSTOMER' | 'AGENT';
  ktp?: string | null;
  address?: string | null;
  referral_code?: string | null;
}): Promise<(SpUser & { __existed?: boolean }) | null> {
  const res = await callGateway('ensure_profile', params);
  if (res.error) {
    console.error('ensureProfile error:', res.error);
    return null;
  }
  if (!res.data) return null;
  return { ...(res.data as SpUser), __existed: res.existed === true };
}

// Fetch-only variant used on login. Distinguishes:
//   - profile found         → { profile }
//   - server says no profile → { noProfile: true }         (safe to show role picker)
//   - transient failure      → { transientError: true }    (do NOT create a wrong-role row)
// Retries transient errors with exponential backoff up to `retries` attempts.
export async function fetchMyProfileForLogin(
  retries = 3,
): Promise<
  | { profile: SpUser; noProfile?: false; transientError?: false }
  | { profile?: null; noProfile: true; transientError?: false }
  | { profile?: null; noProfile?: false; transientError: true; lastError?: string }
> {
  let lastError: string | undefined;
  for (let attempt = 0; attempt < retries; attempt++) {
    const res = await callGateway('get_my_profile');
    if (res.data) return { profile: res.data as SpUser };
    // 404 with the specific "no profile" body → genuinely new user
    if (res.status === 404) return { noProfile: true };
    // Anything else — 401 (auth), 5xx (server), network abort — is transient.
    lastError = res.error;
    if (attempt < retries - 1) {
      await new Promise(r => setTimeout(r, 800 * (attempt + 1))); // 0.8s, 1.6s, 2.4s
    }
  }
  return { transientError: true, lastError };
}

// ─── Tingkat kepercayaan akun (gerbang verifikasi) ───────────────────────────
//
// Aturannya hidup di satu tempat di server (`supabase/functions/_shared/trust.ts`)
// dan `get_my_profile` mengembalikan hasilnya, jadi klien TIDAK menyalin aturan
// tier — termasuk masa tenggang akun lama, yang kalau disalin salah akan
// mengunci mitra lama dari fitur yang sebenarnya masih boleh mereka pakai.
//
// 0 = belum tepercaya · 1 = email wajar, menunggu verifikasi · 2 = terverifikasi penuh.
export type AccountTrustTier = 0 | 1 | 2;

export interface AccountTrust {
  tier: AccountTrustTier;
  /** Alasan dari server, dalam Bahasa Indonesia. */
  reasons: string[];
  /**
   * v2.60.0 — boleh membuat order polis sekarang. Mitra dengan data KYC
   * lengkap (perjanjian, NIK, nomor HP) bernilai true walau tier masih 1.
   * Bila server lama belum mengirim field ini, diturunkan dari tier.
   */
  canOrder: boolean;
  /**
   * v2.38.0 — potongan profil untuk daftar langkah mitra baru. Hanya field
   * yang dibutuhkan layar itu; tidak ada rahasia (hash PIN sudah dibuang server).
   */
  profile?: AccountTrustProfile;
}

export type { AccountTrustProfile } from './agentOnboardingChecklist';

/**
 * Tier kepercayaan caller. `null` berarti belum bisa dipastikan (jaringan,
 * atau gateway belum di-deploy dengan field ini) — pemanggil harus memilih
 * sikap terbuka, karena server tetap penjaga sebenarnya untuk setiap aksi
 * berisiko. Mengunci UI atas dugaan hanya menghukum pengguna yang sah.
 */
export async function getMyAccountTrust(): Promise<AccountTrust | null> {
  const { data, error } = await callGateway('get_my_profile');
  if (error || !data) return null;
  const tier = (data as any).trust_tier;
  if (tier !== 0 && tier !== 1 && tier !== 2) return null;
  return {
    tier,
    reasons: Array.isArray((data as any).trust_reasons) ? (data as any).trust_reasons : [],
    canOrder: typeof (data as any).trust_can_order === 'boolean' ? (data as any).trust_can_order : tier === 2,
    profile: pickTrustProfile(data),
  };
}

export async function getUserByEmail(_email: string): Promise<SpUser | null> {
  // Same as above — always fetches the current authenticated user's own profile.
  const { data, error } = await callGateway('get_my_profile');
  if (error || !data) return null;
  return data as SpUser;
}

// ─── Admin: Agent Management (via data-gateway) ───────────────────────────────

export async function getAllAgents(): Promise<SpUser[]> {
  const { data, error } = await callGateway('admin_list_users', { role: 'AGENT', limit: 500 });
  if (error) { console.error('getAllAgents:', error); return []; }
  return (data ?? []) as SpUser[];
}

export async function getAdminUser(userId: string): Promise<SpUser | null> {
  const { data, error } = await callGateway('admin_get_user', { user_id: userId });
  if (error) { console.error('getAdminUser:', error); return null; }
  return data as SpUser ?? null;
}

export async function updateAgentVerification(agentId: string, verified: boolean): Promise<boolean> {
  // v2.9.20 — aksi ini dulu mengirim `verified` lewat admin_update_user.
  // Gateway sengaja membuang field itu sejak v1.44.0 (pentest M2) supaya
  // verifikasi hanya lewat jalur diaudit; akibatnya Approve di Manajemen Mitra
  // selalu ditolak dengan "No valid fields to update" dan agen kembali ke
  // Pending Approval setelah daftar dimuat ulang. admin_verify_agent adalah
  // jalur resmi: menulis verified + trust_score + allowed_apps dan mencatat
  // notifikasi ke admin maupun agen.
  const { error } = await callGateway('admin_verify_agent', { agent_id: agentId, approve: verified });
  if (error) { console.error('updateAgentVerification:', error); return false; }
  return true;
}

/** v2.41.0: uses admin_set_commission_rate. admin_update_user has rejected
 *  commission_rate since v1.44.0, so the old call never saved anything.
 *  Returns the error message on failure, else null. */
export async function updateAgentCommissionRate(agentId: string, rate: number): Promise<string | null> {
  const { error } = await callGateway('admin_set_commission_rate', { agent_id: agentId, rate });
  if (error) { console.error('updateAgentCommissionRate:', error); return String(error); }
  return null;
}

/** v2.41.0: activate or deactivate an account. Returns the error, else null. */
export async function setUserSuspended(userId: string, suspended: boolean): Promise<string | null> {
  const { error } = await callGateway('admin_set_user_suspended', { user_id: userId, suspended });
  if (error) { console.error('setUserSuspended:', error); return String(error); }
  return null;
}

/** Edit profil user oleh admin — nama, nomor, alamat, dsb. Role diubah lewat
 *  handleRoleChange yang memanggil admin_update_user langsung; wrapper ini
 *  khusus field profil biasa. Returns the error string on failure, else null. */
export async function adminUpdateUserProfile(
  userId: string,
  updates: { name?: string; phone?: string; address?: string; ktp?: string },
): Promise<string | null> {
  const cleaned: Record<string, unknown> = { user_id: userId };
  if (updates.name !== undefined) cleaned.name = updates.name.trim();
  if (updates.phone !== undefined) cleaned.phone = updates.phone.trim();
  if (updates.address !== undefined) cleaned.address = updates.address.trim();
  if (updates.ktp !== undefined) cleaned.ktp = updates.ktp.trim();
  const { error } = await callGateway('admin_update_user', cleaned);
  return error ?? null;
}

/** Hapus pengguna (sp_users + auth). MASTER_ADMIN & ADMIN saja; server menolak
 *  self-delete dan menolak non-master menghapus MASTER_ADMIN. */
export async function adminDeleteUser(userId: string): Promise<string | null> {
  const { error } = await callGateway('admin_delete_user', { user_id: userId });
  return error ?? null;
}

// ─── Agent Registration ───────────────────────────────────────────────────────

export async function registerAgent(data: {
  name: string;
  email: string;
  phone: string;
  ktp?: string;
  address?: string;
}): Promise<SpUser | null> {
  const { data: result, error } = await callGateway('admin_register_agent', data);
  if (error) { console.error('registerAgent:', error); return null; }
  return result as SpUser;
}

// ─── Kelola akun mitra dari CMS admin (v2.7.6) ───────────────────────────────
//
// Semua pekerjaan istimewanya ada di supabase/functions/data-gateway/actions/
// mitraAccounts.ts; fungsi-fungsi di sini cuma pembungkus bertipe. Yang penting
// untuk diingat pemanggilnya: `temp_password` HANYA ada di respons, tidak
// pernah di basis data, jadi kalau layar itu ditutup kata sandinya hilang dan
// harus disetel ulang.

export interface CreateMitraInput {
  name: string;
  email: string;
  phone: string;
  ktp?: string | null;
  address?: string | null;
  upline_code?: string | null;
  /** 'invite' mengirim email undangan; 'temp' mengembalikan kata sandi sementara (MASTER_ADMIN). */
  mode?: 'invite' | 'temp';
}

export async function createMitra(
  input: CreateMitraInput,
): Promise<{ agent?: SpUser; tempPassword?: string | null; mode?: string; error?: string }> {
  const res = await callGateway('admin_create_mitra', input as unknown as Record<string, unknown>);
  if (res.error) return { error: res.error };
  return {
    agent: res.data as SpUser,
    tempPassword: (res.temp_password as string | null) ?? null,
    mode: res.mode as string | undefined,
  };
}

// Pengguna internal (ADMIN/FINANCE/OPERATOR/INSURANCE_ADMIN) — pola dua mode
// yang sama dengan createMitra. v2.7.58 menggantikan admin_invite_user yang
// cuma punya mode undangan.
export interface CreateInternalUserInput {
  name: string;
  email: string;
  role: string;
  phone?: string | null;
  mode?: 'invite' | 'password';
  /** Wajib saat mode='password'; tidak dibaca saat mode='invite'. */
  password?: string;
  /** v2.18.6 — INSURANCE_ADMIN: insurer yang ditautkan ke akun ini. */
  insurer_id?: string | null;
}

export async function createInternalUser(
  input: CreateInternalUserInput,
): Promise<{ user?: SpUser; tempPassword?: string | null; mode?: string; welcomeEmail?: string; error?: string }> {
  const res = await callGateway('admin_create_internal_user', input as unknown as Record<string, unknown>);
  if (res.error) return { error: res.error };
  return {
    user: res.data as SpUser,
    tempPassword: (res.temp_password as string | null) ?? null,
    mode: res.mode as string | undefined,
    // v2.18.3 — status email sambutan admin perusahaan asuransi.
    welcomeEmail: res.welcome_email as string | undefined,
  };
}

/** v2.18.6 — tautkan (atau lepas, insurerId null) akun Admin Perusahaan
 *  Asuransi ke satu insurer, supaya bisa masuk Insurer App. */
export async function linkInsuranceAdmin(
  userId: string,
  insurerId: string | null,
): Promise<{ insurer?: { id: string; name: string } | null; error?: string }> {
  const res = await callGateway('admin_link_insurance_admin', { user_id: userId, insurer_id: insurerId });
  if (res.error) return { error: res.error };
  return { insurer: (res.data?.insurer as { id: string; name: string } | null) ?? null };
}

export async function sendMitraPasswordReset(
  userId: string,
): Promise<{ email?: string; recoveryLink?: string | null; error?: string }> {
  const res = await callGateway('admin_send_mitra_reset', { user_id: userId });
  if (res.error) return { error: res.error };
  return { email: res.data?.email, recoveryLink: (res.recovery_link as string | null) ?? null };
}

export async function setMitraTempPassword(
  userId: string,
  requireChange = true,
  // v2.8.8 — kata sandi kustom opsional (MASTER_ADMIN). Tanpa parameter,
  // gateway memakai generator sementara seperti sebelumnya.
  password?: string,
): Promise<{ tempPassword?: string; email?: string; error?: string }> {
  const res = await callGateway('admin_set_mitra_temp_password', {
    user_id: userId,
    require_change: requireChange,
    ...(password ? { password } : {}),
  });
  if (res.error) return { error: res.error };
  return { tempPassword: res.temp_password as string, email: res.data?.email };
}

export async function createCustomerProfile(data: {
  id: string;
  name: string;
  email: string;
  phone: string;
}): Promise<SpUser | null> {
  const payload = {
    id: data.id,
    name: data.name,
    email: data.email,
    phone: data.phone,
    role: 'CUSTOMER',
    trust_score: 85,
    verified: true,
  };
  const { data: result, error } = await supabase
    .from('sp_users')
    .insert(payload)
    .select()
    .single();
  if (error) return null;
  return result as SpUser;
}

export async function createB2BClientProfile(data: {
  id: string;
  name: string;
  email: string;
  phone: string;
  company_name?: string;
}): Promise<SpUser | null> {
  const payload = {
    id: data.id,
    name: data.name,
    email: data.email,
    phone: data.phone,
    role: 'B2B_CLIENT',
    address: data.company_name ?? null,
    trust_score: 85,
    verified: false,
  };
  const { data: result, error } = await supabase
    .from('sp_users')
    .insert(payload)
    .select()
    .single();
  if (error) return null;
  return result as SpUser;
}

// ─── B2B Profile Helpers ──────────────────────────────────────────────────────

export async function getB2BProfile(clientId: string): Promise<SpUser | null> {
  return getAgentProfile(clientId);
}

// FIX 2026-11-20 (v2.9.23): dulu menulis langsung ke `sp_users` dari browser,
// yang diblokir deny-all RLS sehingga perubahan profil B2B tidak pernah
// tersimpan tanpa pesan kesalahan yang jelas. Sekarang rutenya lewat aksi
// gateway `update_my_profile` — identitas caller diverifikasi server-side dari
// JWT, dan izin kolom `company_*` khusus role `B2B_CLIENT` berada di sana.
// `clientId` tidak lagi diperlukan karena aksi selalu beroperasi pada caller
// sendiri, tapi parameter dipertahankan untuk kompatibilitas pemanggil lama.
export async function updateB2BProfile(
  _clientId: string,
  data: Partial<SpUser>
): Promise<boolean> {
  const { error } = await callGateway('update_my_profile', {
    name: data.name,
    phone: data.phone,
    address: data.address,
    company_name: data.company_name,
    company_reg_no: data.company_reg_no,
    company_industry: data.company_industry,
  });
  if (error) { console.error('updateB2BProfile:', error); return false; }
  return true;
}
