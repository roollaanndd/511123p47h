// ─────────────────────────────────────────────────────────────────────────────
// Kartu "Lengkapi akun" untuk mitra baru (v2.38.0).
//
// v2.93.0: mitra baru langsung masuk Beranda, jadi datanya diminta saat dipakai:
// nomor WhatsApp saat penawaran pertama dikirim, perjanjian dan NIK sebelum
// order pertama. Kartunya menunjukkan apa saja yang masih akan ditanya, dan
// boleh dilengkapi lebih awal. Tiga hal saja; tidak ada yang menahan aplikasi.
//
// Fungsi di sini murni (tanpa React, tanpa jaringan) supaya mudah dites.
// Datanya dari `get_my_profile`, yang sudah mengembalikan profil mitra sendiri.
// ─────────────────────────────────────────────────────────────────────────────

export type OnboardingStepId = 'email' | 'phone' | 'identity';
export type OnboardingStepState = 'done' | 'todo' | 'rejected';

/** Bagian profil yang dipakai daftar langkah. Semua opsional. */
export interface OnboardingProfile {
  phone?: string | null;
  ktp?: string | null;
  ktp_document_url?: string | null;
  profile_photo_url?: string | null;
  identity_status?: string | null;
  identity_reject_reason?: string | null;
  verified?: boolean | null;
  tc_accepted?: boolean | null;
}

export interface OnboardingStep {
  id: OnboardingStepId;
  state: OnboardingStepState;
  /** Alasan penolakan dari operator, hanya untuk langkah KTP. */
  note?: string;
  /** Tempat mengerjakannya: lembar yang sama dengan saat dipakai, atau Profil. */
  opens?: 'agreement' | 'phone' | 'profile';
}

export interface OnboardingChecklist {
  steps: OnboardingStep[];
  done: number;
  /** Langkah berikutnya yang bisa dikerjakan mitra, atau null kalau tinggal menunggu operator. */
  next: OnboardingStepId | null;
}

const filled = (v: unknown) => typeof v === 'string' && v.trim().length > 0;

export function buildOnboardingChecklist(
  profile: OnboardingProfile | null | undefined,
  opts: { agreementOk?: boolean | null } = {},
): OnboardingChecklist {
  const p = profile ?? {};
  const identity = String(p.identity_status ?? '').toUpperCase();
  const verified = p.verified === true;

  // Jawaban server tentang perjanjian versi aktif menang atas catatan S&K lama.
  const agreementDone = opts.agreementOk ?? p.tc_accepted === true;
  const ktpRejected = identity === 'REJECTED' && !verified;
  // v2.44.0: cukup NIK 16 digit, diisi bersama perjanjian. Foto KTP, selfie dan
  // buku tabungan baru diminta sebelum pencairan komisi pertama.
  const nikOk = /^[0-9]{16}$/.test(String(p.ktp ?? '').trim());
  const ktpDone = !ktpRejected && (nikOk || filled(p.ktp_document_url) || identity === 'APPROVED' || verified);

  const steps: OnboardingStep[] = [
    // Mitra yang sudah masuk aplikasi pasti sudah mengonfirmasi email:
    // akun yang belum konfirmasi tidak bisa login.
    { id: 'email', state: 'done' },
    { id: 'phone', state: filled(p.phone) ? 'done' : 'todo', opens: 'phone' },
    {
      id: 'identity',
      state: ktpRejected ? 'rejected' : agreementDone && ktpDone ? 'done' : 'todo',
      note: ktpRejected && filled(p.identity_reject_reason) ? String(p.identity_reject_reason).trim() : undefined,
      // Perjanjian sudah ada tetapi KTP-nya kosong atau ditolak: diisi di Profil.
      opens: ktpRejected || agreementDone ? 'profile' : 'agreement',
    },
  ];

  return {
    steps,
    done: steps.filter(s => s.state === 'done').length,
    next: steps.find(s => s.state !== 'done')?.id ?? null,
  };
}

// ── Layar "akun aktif" ──────────────────────────────────────────────────────
//
// Ditampilkan sekali, saat mitra yang PERNAH melihat status menunggu akhirnya
// diverifikasi. Mitra lama yang tidak pernah menunggu tidak melihatnya, jadi
// akun yang sudah aktif bertahun-tahun tidak mendadak diberi selamat.

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const pendingSeenKey = (agentId: string) => `sp_agent_pending_seen:${agentId}`;
export const activationSeenKey = (agentId: string) => `sp_agent_activation_seen:${agentId}`;

/** Catat bahwa mitra ini pernah melihat status menunggu verifikasi. */
export function notePendingSeen(store: KeyValueStore | null | undefined, agentId: string | null | undefined): void {
  if (!store || !agentId) return;
  try { store.setItem(pendingSeenKey(agentId), '1'); } catch { /* penyimpanan penuh/diblokir */ }
}

/** Apakah layar "akun aktif" perlu muncul sekarang. */
export function shouldShowActivation(
  store: KeyValueStore | null | undefined,
  agentId: string | null | undefined,
  tier: number | null | undefined,
): boolean {
  if (!store || !agentId || tier !== 2) return false;
  try {
    return store.getItem(pendingSeenKey(agentId)) === '1' && store.getItem(activationSeenKey(agentId)) !== '1';
  } catch {
    return false;
  }
}

/** Tandai layar "akun aktif" sudah dilihat supaya tidak muncul lagi. */
export function markActivationSeen(store: KeyValueStore | null | undefined, agentId: string | null | undefined): void {
  if (!store || !agentId) return;
  try { store.setItem(activationSeenKey(agentId), '1'); } catch { /* abaikan */ }
}

/** Tautan ajakan mitra, sama dengan yang ada di Profil dan Jaringan. */
export function referralLink(code: string | null | undefined): string | null {
  return filled(code) ? `https://myinsurepath.com?ref=${encodeURIComponent(String(code).trim())}` : null;
}

// ── Potongan profil dari get_my_profile ────────────────────────────────────

export interface AccountTrustProfile {
  phone?: string | null;
  ktp?: string | null;
  ktp_document_url?: string | null;
  profile_photo_url?: string | null;
  identity_status?: string | null;
  identity_reject_reason?: string | null;
  verified?: boolean | null;
  tc_accepted?: boolean | null;
  agent_code?: string | null;
  referral_code?: string | null;
}

const TRUST_PROFILE_FIELDS: (keyof AccountTrustProfile)[] = [
  'phone', 'ktp', 'ktp_document_url', 'profile_photo_url', 'identity_status',
  'identity_reject_reason', 'verified', 'tc_accepted', 'agent_code', 'referral_code',
];

export function pickTrustProfile(data: unknown): AccountTrustProfile {
  const src = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const k of TRUST_PROFILE_FIELDS) if (k in src) out[k] = src[k];
  return out as AccountTrustProfile;
}
