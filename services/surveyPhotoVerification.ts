// surveyPhotoVerification.ts — klien untuk edge function verify-survey-photos.
//
// Hasil verifikasi disimpan server di sp_policy_orders.vehicle_details
// .photo_verification. Klien hanya meminta verifikasi dijalankan dan
// membaca hasil yang sudah tersimpan; klien tidak pernah bisa menulis hasil
// (data-gateway membuang photo_verification kiriman klien).
//
// Prinsip: AI tidak pernah menolak nasabah. Hasilnya hanya "Lolos" atau
// "Perlu dicek underwriter", dan keputusan tetap di tangan manusia.

// db dimuat saat dipanggil agar helper murni di bawah bisa diuji tanpa klien
// Supabase (dan tidak menambah apa pun ke bundle panel admin saat render).

export type SurveyPhotoStatus = 'LOLOS' | 'PERLU_CEK';
export type SurveyOverallStatus = 'LOLOS' | 'PERLU_CEK_UNDERWRITER';
export type IdMatch = 'COCOK' | 'MIRIP' | 'BEDA' | 'TIDAK_TERBACA' | 'TIDAK_ADA_DATA';

export interface SurveyPhotoDamage {
  part: string;
  severity: 'RINGAN' | 'SEDANG' | 'BERAT';
  description?: string;
}

export interface SurveyPhotoResult {
  slot: string;
  label: string;
  path: string;
  status: SurveyPhotoStatus;
  reasons: string[];
  notes: string[];
  plate_match?: IdMatch;
  chassis_match?: IdMatch;
  exif?: { takenAt: string | null; software: string | null; device: string | null; source: string } | null;
  duplicate?: { isDuplicate: boolean; matchedSourceType?: string; similarity?: number } | null;
  ai?: {
    plateText?: string | null;
    chassisText?: string | null;
    detectedAngle?: string | null;
    damages?: SurveyPhotoDamage[];
  } | null;
}

export interface SurveyPhotoVerification {
  version: number;
  checked_at: string;
  checked_by_role?: string;
  ai_available?: boolean;
  status: SurveyOverallStatus;
  reasons: string[];
  missing_slots?: string[];
  plate?: { expected: string | null; read: string | null; result: IdMatch };
  chassis?: { expected: string | null; read: string | null; result: IdMatch };
  damages?: Array<SurveyPhotoDamage & { slot?: string }>;
  counts?: { total: number; lolos: number; perluCek: number };
  photos: SurveyPhotoResult[];
}

export interface VerifyResponse {
  success: boolean;
  error?: string;
  skipped?: string;
  data?: SurveyPhotoVerification | { status: SurveyOverallStatus; counts?: SurveyPhotoVerification['counts'] };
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

/** Ambil hasil tersimpan dari vehicle_details (bentuk divalidasi ringan). */
export function readSurveyPhotoVerification(vehicleDetails: unknown): SurveyPhotoVerification | null {
  const pv = (vehicleDetails as any)?.photo_verification;
  if (!pv || typeof pv !== 'object') return null;
  if (pv.status !== 'LOLOS' && pv.status !== 'PERLU_CEK_UNDERWRITER') return null;
  return {
    ...pv,
    reasons: Array.isArray(pv.reasons) ? pv.reasons.map(String) : [],
    photos: Array.isArray(pv.photos) ? pv.photos : [],
  } as SurveyPhotoVerification;
}

export const ID_MATCH_LABEL: Record<IdMatch, string> = {
  COCOK: 'Cocok',
  MIRIP: 'Mirip, cek manual',
  BEDA: 'Tidak cocok',
  TIDAK_TERBACA: 'Tidak terbaca',
  TIDAK_ADA_DATA: 'Data STNK kosong',
};
