// b2bClaims.ts — klaim unit armada dari Portal B2B (v2.90.0).
//
// Aturannya ada di _shared/b2bClaim.ts dan dipakai bersama server, jadi pesan
// di formulir sama dengan pesan penolakan server. Semua baca dan tulis lewat
// data-gateway; tabel klaim tidak pernah dibuka langsung dari browser.
import { callGateway, supabase } from './db';
import { uploadClaimPhoto } from './storage';
import { analyzeClaimPhotos } from './claims';
import { BATAS_KLAIM_B2B, type B2BClaimUnit, type B2BClaimView, type IsianKlaim } from '../supabase/functions/_shared/b2bClaim';

export type B2BClaim = B2BClaimView;
export type { B2BClaimUnit, IsianKlaim };

/** Server yang belum diperbarui tidak mengenal aksi klaim B2B. */
const serverLama = (galat: string | undefined): boolean => /unknown action/i.test(galat ?? '');

/** Null berarti server belum mendukung klaim B2B; galat lain dilempar. */
export async function getB2BClaims(opts: { all?: boolean } = {}): Promise<B2BClaim[] | null> {
  const { data, error } = await callGateway('b2b_list_claims', opts.all ? { all: true } : {});
  if (serverLama(error)) return null;
  if (error) throw new Error(error);
  return Array.isArray(data?.claims) ? data.claims as B2BClaim[] : [];
}

/** `lengkap: false` = unitnya terlalu banyak untuk sekali ambil; cari lewat server. */
export async function getB2BClaimUnits(opts: { batchId?: string | null; cari?: string } = {}): Promise<{ units: B2BClaimUnit[]; lengkap: boolean }> {
  const { data, error } = await callGateway('b2b_claim_units', { batch_id: opts.batchId || undefined, q: opts.cari || undefined });
  if (error) throw new Error(error);
  return { units: Array.isArray(data?.units) ? data.units as B2BClaimUnit[] : [], lengkap: data?.lengkap !== false };
}

export async function submitB2BClaim(unit: B2BClaimUnit, isian: IsianKlaim, foto: string[], analisis: string | null): Promise<B2BClaim> {
  const { data, error } = await callGateway('b2b_submit_claim', {
    item_id: unit.id, claim_type: isian.jenis, incident_date: isian.tanggal, incident_time: isian.jam || '',
    location: isian.lokasi, chronology: isian.cerita, amount_estimated: isian.perkiraan, photo_urls: foto, analysis_id: analisis ?? undefined,
  });
  if (error || !data?.claim) throw new Error(error ?? 'Klaim belum terkirim. Coba lagi.');
  return data.claim as B2BClaim;
}

export async function answerB2BClaim(claimId: string, jawaban: string, foto: string[]): Promise<B2BClaim> {
  const { data, error } = await callGateway('b2b_answer_claim', { claim_id: claimId, answer: jawaban, photo_urls: foto });
  if (error || !data?.claim) throw new Error(error ?? 'Jawaban belum terkirim. Coba lagi.');
  return data.claim as B2BClaim;
}

export async function getB2BClaimPhotos(claimId: string): Promise<Array<{ index: number; signed_url: string | null }>> {
  const { data, error } = await callGateway('b2b_claim_photos', { claim_id: claimId });
  if (error) throw new Error(error);
  return Array.isArray(data?.photos) ? data.photos : [];
}

/** Foto masuk ke folder milik akun yang sedang masuk; server memeriksanya lagi. */
export async function unggahFotoKlaim(file: File): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ? uploadClaimPhoto(file, data.user.id, 0) : null;
}

/**
 * Pemeriksaan foto otomatis untuk SurePath. Paling lama 20 detik dan tidak
 * pernah menahan laporan: tanpa hasil pun klaimnya tetap terkirim.
 */
export function periksaFotoKlaim(foto: string[]): Promise<string | null> {
  if (!foto.length || foto.length > BATAS_KLAIM_B2B.fotoMaks) return Promise.resolve(null);
  return Promise.race([
    analyzeClaimPhotos(foto).then((r) => (r.success ? r.analysisId ?? null : null)).catch(() => null),
    new Promise<null>((selesai) => { setTimeout(() => selesai(null), 20_000); }),
  ]);
}
