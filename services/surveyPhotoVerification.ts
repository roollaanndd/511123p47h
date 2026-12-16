// surveyPhotoVerification.ts — klien untuk edge function verify-survey-photos.
//
// Skor foto survei dihitung SERVER dari temuan tetap (lihat
// docs/SURVEY_PHOTO_SCORING.md). Klien hanya:
//   - meminta pemeriksaan awal (preflight) sebelum order dibuat, dan
//   - meminta pemeriksaan resmi setelah foto diarsipkan, lalu membaca hasil
//     tersimpan di vehicle_details.photo_verification.
// Klien tidak pernah bisa menulis hasil (data-gateway membuang
// photo_verification kiriman klien).
//
// Aturan pemilik (13 Des 2026): skor di bawah 80 ditolak otomatis, dan setiap
// potongan nilai ditampilkan dengan dasarnya.

// db dimuat saat dipanggil agar helper murni di bawah bisa diuji tanpa klien
// Supabase (dan tidak menambah apa pun ke bundle panel admin saat render).

export type SurveyScoreStatus = 'LOLOS' | 'DITOLAK' | 'BELUM_DAPAT_DINILAI';
export type SurveyLevel = 'TIDAK' | 'MUNGKIN' | 'JELAS';

export interface SurveyDeduction {
  code: string;
  label: string;
  /** Poin yang dipotong (negatif atau 0). null = tolak langsung. */
  points: number | null;
  hard: boolean;
  slot: string | null;
  detail: string;
}

export interface SurveyScore {
  status: SurveyScoreStatus;
  score: number;
  threshold: number;
  summary: string;
  version: string;
  prompt_version?: string;
  reference_time?: string;
  missing_slots: string[];
  unread_slots: string[];
  deductions: SurveyDeduction[];
  ai_available?: boolean;
  /**
   * v2.35 — temuan per foto. Pemeriksaan awal (wizard) mengirim foto milik
   * pengirim sendiri; hasil resmi admin memuat semuanya; asuransi menerima
   * versi tanpa data perangkat (lihat _shared/surveyPhotoForensics.ts).
   */
  photos?: SurveyPhotoDetail[];
  /** Bacaan antar foto (kendaraan dan lokasi sama atau tidak). */
  set_read?: SurveySetRead | null;
}

export interface SurveySetRead {
  differentVehicle?: SurveyLevel;
  differentVehicleEvidence?: string;
  differentLocation?: SurveyLevel;
  differentLocationEvidence?: string;
}

export interface SurveyPhotoRead {
  isVehiclePhoto?: boolean;
  angleMatches?: boolean;
  detectedAngle?: string | null;
  unusable?: SurveyLevel;
  plateText?: string | null;
  chassisText?: string | null;
  bodyColor?: string | null;
  make?: string | null;
  damages?: Array<{ part: string; severity: 'RINGAN' | 'SEDANG' | 'BERAT'; description?: string }>;
  edited?: SurveyLevel;
  editedEvidence?: string;
  aiGenerated?: SurveyLevel;
  aiGeneratedEvidence?: string;
  screenPhoto?: SurveyLevel;
  screenPhotoEvidence?: string;
  downloaded?: SurveyLevel;
  downloadedEvidence?: string;
  unusableReason?: string;
  stampDate?: string | null;
}

export interface SurveyPhotoDetail {
  slot: string;
  label: string;
  path: string | null;
  sha256?: string;
  read: SurveyPhotoRead | null;
  meta?: {
    fileName?: string | null;
    originalMime?: string | null;
    takenAt?: string | null;
    software?: string | null;
    device?: string | null;
    gps?: { lat: number; lng: number } | null;
    aiMarkers?: string[];
    /** Versi teredaksi (asuransi, pemeriksaan awal): hanya ada/tidaknya. */
    hasGps?: boolean;
    hasDevice?: boolean;
  } | null;
  duplicate?: { kind: string; similarity?: number } | null;
  same_as_slot?: string | null;
}

/** Hasil resmi yang tersimpan di order (admin melihat semua field). */
export interface SurveyPhotoVerification extends SurveyScore {
  checked_at: string;
  checked_by_role?: string;
  photos: SurveyPhotoDetail[];
}

export interface VerifyResponse {
  success: boolean;
  error?: string;
  skipped?: string;
  data?: SurveyPhotoVerification | SurveyScore;
}

const STATUSES: SurveyScoreStatus[] = ['LOLOS', 'DITOLAK', 'BELUM_DAPAT_DINILAI'];

function cleanDeductions(raw: unknown): SurveyDeduction[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((d) => d && typeof d === 'object' && typeof (d as any).code === 'string')
    .map((d: any) => ({
      code: String(d.code),
      label: String(d.label ?? d.code),
      points: typeof d.points === 'number' ? d.points : null,
      hard: d.hard === true,
      slot: typeof d.slot === 'string' ? d.slot : null,
      detail: String(d.detail ?? ''),
    }));
}

/** Validasi ringan bentuk skor dari server. null bila bukan skor yang dikenal. */
export function readSurveyScore(raw: unknown): SurveyScore | null {
  const r = raw as any;
  if (!r || typeof r !== 'object' || !STATUSES.includes(r.status)) return null;
  const score = Number(r.score);
  if (r.score === null || r.score === undefined || !Number.isFinite(score)) return null;
  return {
    status: r.status,
    score,
    threshold: Number.isFinite(Number(r.threshold)) && r.threshold !== null ? Number(r.threshold) : 80,
    summary: String(r.summary ?? ''),
    version: String(r.version ?? ''),
    prompt_version: typeof r.prompt_version === 'string' ? r.prompt_version : undefined,
    reference_time: typeof r.reference_time === 'string' ? r.reference_time : undefined,
    missing_slots: Array.isArray(r.missing_slots) ? r.missing_slots.map(String) : [],
    unread_slots: Array.isArray(r.unread_slots) ? r.unread_slots.map(String) : [],
    deductions: cleanDeductions(r.deductions),
    ai_available: typeof r.ai_available === 'boolean' ? r.ai_available : undefined,
    photos: cleanPhotos(r.photos),
    set_read: r.set_read && typeof r.set_read === 'object' ? (r.set_read as SurveySetRead) : null,
  };
}

function cleanPhotos(raw: unknown): SurveyPhotoDetail[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((p) => p && typeof p === 'object' && typeof (p as any).slot === 'string')
    .map((p: any) => ({
      slot: String(p.slot),
      label: String(p.label ?? p.slot),
      path: typeof p.path === 'string' ? p.path : null,
      sha256: typeof p.sha256 === 'string' ? p.sha256 : undefined,
      read: p.read && typeof p.read === 'object' ? p.read : null,
      meta: p.meta && typeof p.meta === 'object' ? p.meta : null,
      duplicate: p.duplicate && typeof p.duplicate === 'object' ? p.duplicate : null,
      same_as_slot: typeof p.same_as_slot === 'string' ? p.same_as_slot : null,
    }));
}

/** Ambil hasil tersimpan dari vehicle_details. */
export function readSurveyPhotoVerification(vehicleDetails: unknown): SurveyPhotoVerification | null {
  const pv = (vehicleDetails as any)?.photo_verification;
  const base = readSurveyScore(pv);
  if (!base) return null;
  return {
    ...base,
    checked_at: String(pv.checked_at ?? ''),
    checked_by_role: typeof pv.checked_by_role === 'string' ? pv.checked_by_role : undefined,
    photos: cleanPhotos(pv.photos),
  };
}

/** Order yang perlu perhatian admin: ditolak otomatis atau belum dapat dinilai. */
export function needsPhotoAttention(vehicleDetails: unknown): boolean {
  const s = readSurveyPhotoVerification(vehicleDetails)?.status;
  return s === 'DITOLAK' || s === 'BELUM_DAPAT_DINILAI';
}

export const SCORE_STATUS_LABEL: Record<SurveyScoreStatus, string> = {
  LOLOS: 'Lolos',
  DITOLAK: 'Ditolak',
  BELUM_DAPAT_DINILAI: 'Belum dapat dinilai',
};

/** Nilai potongan untuk tampilan: "Tolak", "0", atau "−25". */
export function formatPoints(d: Pick<SurveyDeduction, 'hard' | 'points'>): string {
  if (d.hard || d.points === null) return 'Tolak';
  if (d.points === 0) return '0';
  return `${d.points}`.replace('-', '−');
}

/** Minta server memverifikasi foto survei order. Tidak pernah melempar. */
export async function requestSurveyPhotoVerification(orderNumber: string): Promise<VerifyResponse> {
  if (!orderNumber) return { success: false, error: 'order_number kosong' };
  try {
    const { supabase } = await import('./db');
    const { data, error } = await supabase.functions.invoke('verify-survey-photos', {
      body: { order_number: orderNumber },
    });
    if (error) {
      console.warn('[surveyPhotoVerification]', error);
      return { success: false, error: error.message ?? 'Verifikasi foto gagal dijalankan.' };
    }
    return data as VerifyResponse;
  } catch (e: any) {
    console.warn('[surveyPhotoVerification] threw:', e);
    return { success: false, error: e?.message ?? 'Verifikasi foto gagal dijalankan.' };
  }
}

export interface PreflightPhoto {
  slot: string;
  /** data URL hasil kompres (sama persis dengan yang nanti diarsipkan). */
  data: string;
  meta?: Record<string, unknown> | null;
}

export interface PreflightVehicle {
  plate?: string | null;
  chassis?: string | null;
  color?: string | null;
  make?: string | null;
}

/** Pemeriksaan awal sebelum order dibuat. Tidak pernah melempar. */
export async function requestSurveyPreflight(
  photos: PreflightPhoto[],
  vehicle: PreflightVehicle | undefined,
  profile: 'STANDARD' | 'B2B' = 'STANDARD',
): Promise<{ success: boolean; error?: string; data?: SurveyScore }> {
  try {
    const { supabase } = await import('./db');
    const { data, error } = await supabase.functions.invoke('verify-survey-photos', {
      body: { mode: 'preflight', profile, photos, vehicle: vehicle ?? {} },
    });
    if (error) return { success: false, error: error.message ?? 'Pemeriksaan foto gagal dijalankan.' };
    const res = data as { success?: boolean; error?: string; data?: unknown };
    if (!res?.success) return { success: false, error: res?.error ?? 'Pemeriksaan foto gagal dijalankan.' };
    const score = readSurveyScore(res.data);
    return score ? { success: true, data: score } : { success: false, error: 'Jawaban pemeriksaan foto tidak terbaca.' };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Pemeriksaan foto gagal dijalankan.' };
  }
}
