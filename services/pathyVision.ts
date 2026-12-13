// pathyVision.ts — analisa foto kendaraan sebagai pekerjaan Pathy.
//
// Permintaan pemilik (21 Okt 2026): analisa foto di menu pembelian asuransi
// kendaraan diarahkan supaya dilakukan oleh Pathy.
//
// BATASAN YANG PERLU DIKETAHUI, dan ini bukan pilihan gaya:
// `pathy-agent` HARI INI TIDAK BISA MELIHAT GAMBAR. Parameter `documents`-nya
// hanya menerima FIELD TEKS — `sanitizeDocuments()` di fungsi itu membuang
// objek/array dan memotong string. Jadi mengarahkan foto ke pathy-agent butuh
// kemampuan vision baru di sisi server, dan itu berarti men-deploy pathy-agent
// — yang per 21 Okt berarti menaruh fungsi kedua di jalur darurat
// (lihat docs/INCIDENT_2026-10-21_data-gateway.md).
//
// Jadi yang dilakukan modul ini:
//   - panggilan vision tetap lewat `ai-proxy`, satu-satunya jalur vision yang
//     ADA dan terbukti sehat (kunci OpenRouter diuji 200, model diizinkan)
//   - hasilnya menjadi bagian dari REKAMAN PERCAKAPAN PATHY (sp_pathy_messages),
//     sehingga muncul di CMS bersama percakapan Pathy lainnya
//   - atribusi ke Pathy dipusatkan di sini, bukan disebar sebagai teks di UI
//
// Dengan begitu analisa itu benar-benar tercatat sebagai pekerjaan Pathy di
// produk, bukan sekadar label, dan ketika vision pindah ke pathy-agent nanti
// hanya isi fungsi ini yang berubah — pemanggilnya tidak.
// v2.26.0 (permintaan pemilik 13 Des 2026): penilaian foto survei harus
// ketat, terukur dan tidak berubah-ubah. Skornya kini dihitung KODE di server
// (verify-survey-photos, mode pemeriksaan awal) dari tabel poin tetap; model
// AI hanya melaporkan temuan per foto dengan temperature 0. Di bawah 80 =
// ditolak, dan setiap potongan poin dikembalikan sebagai rincian.
// Lihat docs/SURVEY_PHOTO_SCORING.md.
import type { DamageIssue, SurveyAnalysisResult } from './geminiService';
import { recordPathyTurn } from './pathyLog';
import { prepareSurveyPhoto } from './surveyPhotoMeta';
import { requestSurveyPreflight, type SurveyScore } from './surveyPhotoVerification';

export interface PathyVehicleContext {
  brand: string;
  model: string;
  color: string;
  plate: string;
  chassis?: string;
}

export interface PathySurveyPhoto {
  /** Slot foto (front/back/right/left/interior/chassis atau depan/belakang/…). */
  id: string;
  /** Berkas asli dari perangkat (paling lengkap sinyalnya). */
  file?: File;
  /** Atau dataURL foto. */
  data?: string;
}

/** Ringkas hasil analisa jadi satu paragraf untuk rekaman Pathy. */
function ringkasUntukRekaman(r: SurveyAnalysisResult): string {
  if (!r.success) return `Analisa foto GAGAL. ${r.error ?? 'Sebab tidak diketahui.'}`;
  const d = r.scoreDetail;
  const bagian = [
    `Verdict: ${r.auditVerdict ?? '-'}`,
    `Skor: ${r.score ?? '-'}${d ? ` (aturan ${d.version})` : ''}`,
    d && d.deductions.length ? `Potongan: ${d.deductions.map((x) => `${x.label} ${x.hard ? 'TOLAK' : x.points}`).join('; ')}` : null,
    r.summary ? `Kesimpulan: ${r.summary}` : null,
  ].filter(Boolean);
  return bagian.join(' · ');
}

function severityOf(points: number | null, hard: boolean): DamageIssue['severity'] {
  if (hard || (points ?? 0) <= -25) return 'Severe';
  if ((points ?? 0) <= -10) return 'Moderate';
  return 'Minor';
}

/** Skor server → bentuk hasil yang dipakai wizard. */
export function scoreToAnalysis(score: SurveyScore): SurveyAnalysisResult {
  const verdict: SurveyAnalysisResult['auditVerdict'] = score.status === 'LOLOS'
    ? 'CLEAN'
    : score.status === 'DITOLAK' ? 'REJECTED' : 'REVIEW_REQUIRED';
  const issues: DamageIssue[] = score.deductions
    .filter((d) => d.hard || (d.points ?? 0) < 0)
    .map((d) => ({
      part: d.label,
      description: d.detail,
      severity: severityOf(d.points, d.hard),
      scorePenalty: d.hard ? 100 : Math.abs(d.points ?? 0),
    }));
  const hardOnes = score.deductions.filter((d) => d.hard).map((d) => d.label);
  return {
    success: true,
    score: score.score,
    summary: score.summary,
    auditVerdict: verdict,
    detailedIssues: issues,
    rejectionReason: verdict === 'REJECTED'
      ? (hardOnes.length ? `Ditolak otomatis: ${hardOnes.join(', ')}.` : `Skor ${score.score} di bawah batas ${score.threshold}.`)
      : undefined,
    scoreDetail: score,
  };
}

/**
 * Nilai foto survei kendaraan dengan aturan tetap, dicatat sebagai turn Pathy.
 *
 * Perekamannya `void` dengan sengaja: rekaman tidak boleh pernah menunda atau
 * menggagalkan analisa yang sudah berhasil. `recordPathyTurn` sendiri tidak
 * melempar.
 */
export async function pathyAnalyzeVehiclePhotos(
  images: PathySurveyPhoto[],
  vehicle?: PathyVehicleContext,
  profile: 'STANDARD' | 'B2B' = 'STANDARD',
): Promise<SurveyAnalysisResult> {
  let hasil: SurveyAnalysisResult;
  try {
    const prepared = await Promise.all(images.map(async (img) => {
      const source = img.file ?? (img.data ? (img.data.startsWith('data:') ? img.data : `data:image/jpeg;base64,${img.data}`) : null);
      if (!source) return null;
      const p = await prepareSurveyPhoto(source);
      return { slot: img.id, data: p.dataUrl, meta: { photo: p.meta } };
    }));
    const photos = prepared.filter((p): p is NonNullable<typeof p> => p !== null);
    const res = await requestSurveyPreflight(photos, vehicle ? {
      plate: vehicle.plate, chassis: vehicle.chassis ?? null, color: vehicle.color, make: vehicle.brand,
    } : undefined, profile);
    hasil = res.success && res.data
      ? scoreToAnalysis(res.data)
      : { success: false, error: res.error ?? 'Pemeriksaan foto gagal dijalankan.' };
  } catch (e: any) {
    hasil = { success: false, error: e?.message ?? 'Pemeriksaan foto gagal dijalankan.' };
  }

  const konteks = vehicle
    ? `${vehicle.brand} ${vehicle.model} ${vehicle.color} (${vehicle.plate})`
    : 'kendaraan tanpa konteks STNK';

  // `void` saja TIDAK cukup: ia tetap mengevaluasi ekspresinya, jadi throw
  // SINKRON dari perekam akan tetap merambat dan membunuh analisa yang sudah
  // berhasil. Ditemukan oleh ujinya sendiri, bukan diasumsikan aman.
  try {
    const p = recordPathyTurn({
      question: `[Analisa foto kendaraan] ${images.length} foto · ${konteks}`,
      answer: ringkasUntukRekaman(hasil),
      toolsUsed: ['vehicle_photo_survey'],
      degraded: !hasil.success,
    });
    if (p && typeof (p as Promise<void>).catch === 'function') {
      (p as Promise<void>).catch(() => { /* rekaman gagal tidak mengubah hasil */ });
    }
  } catch {
    /* Sengaja ditelan: rekaman adalah pelengkap, analisa adalah produknya. */
  }

  return hasil;
}
