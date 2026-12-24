// Penilaian foto survei di langkah "Foto mobil". Dipisah dari tampilannya karena
// tombol yang memulainya ada di bilah bawah wizard.
import { useState } from 'react';
import { pathyAnalyzeVehiclePhotos } from '../../services/pathyVision';

/** Pesan ramah pemilik untuk kegagalan jaringan murni. */
const PESAN_OFFLINE = 'Mohon maaf, kami sedang offline saat ini.';

/**
 * v2.7.12 — saat diagnosa "audit foto tidak berfungsi": sebab teknis
 * tercatat di rekaman Pathy dan console sejak 22 Okt, tapi pengguna (dan
 * pemilik) hanya pernah melihat "sedang offline" — tak bisa dibedakan antara
 * putus internet, sesi habis, atau kuota AI. Kini sebab yang dikenali
 * dipetakan ke pesan bisa-ditindaklanjuti; yang tak dikenal tetap offline.
 */
function mapAiError(raw: unknown): string {
  const s = String(raw ?? '').toLowerCase();
  if (/login|unauthorized|401|sesi/.test(s)) {
    return 'Sesi login Anda sudah berakhir. Keluar lalu masuk lagi, kemudian nilai ulang fotonya.';
  }
  if (/\b429\b|hourly ai request cap|rate limit|kuota|quota/.test(s)) {
    return 'Penilaian foto sudah mencapai batas untuk jam ini. Coba lagi sekitar satu jam lagi.';
  }
  if (/not configured|\b503\b|openrouter/.test(s)) {
    return 'Penilaian foto sedang tidak aktif. Hubungi tim kami bila perlu bantuan.';
  }
  if (/abort|timeout|terlalu lama/.test(s)) {
    return 'Penilaian foto terlalu lama dan dihentikan. Coba lagi.';
  }
  return PESAN_OFFLINE;
}

/** Jumlah foto paling sedikit sebelum penilaian bisa dimulai. */
export const MIN_SURVEY_PHOTOS = 3;

interface Options {
  survey: any;
  setSurvey: (s: any) => void;
  stnkResult: any;
  vehicle: any;
  photoValidation: Record<string, { status: 'LOADING' | 'VALID' | 'INVALID'; msg?: string }>;
  setLoading: (l: boolean) => void;
  setLoadingType: (t: 'KTP' | 'STNK' | 'SURVEY' | null) => void;
}

export function useSurveyAnalysis({ survey, setSurvey, stnkResult, vehicle, photoValidation, setLoading, setLoadingType }: Options) {
  const [error, setError] = useState<string | null>(null);

  const runSurveyAI = async () => {
    setError(null);
    const images = Object.entries(survey.photos).map(([slotId, data]) => ({ slotId, data: data as string }));
    if (images.length < MIN_SURVEY_PHOTOS) {
      setError(`Tambahkan minimal ${MIN_SURVEY_PHOTOS} foto mobil dulu.`);
      return;
    }
    const unverified = images.filter(({ slotId }) => photoValidation[slotId]?.status !== 'VALID');
    if (unverified.length > 0) {
      setError('Tunggu sampai semua foto selesai diperiksa, lalu ganti foto yang ditandai merah.');
      return;
    }
    setLoading(true);
    setLoadingType('SURVEY');

    const photoEntries = images.map(({ slotId, data }) => ({ id: slotId, data }));

    const expectedData = {
      brand: vehicle.brand,
      model: vehicle.model,
      color: stnkResult?.color || "N/A",
      plate: vehicle.plate,
      chassis: vehicle.vin || stnkResult?.vin || undefined,
    };

    let response: any;
    try {
      // Lewat Pathy: hasilnya ikut tercatat di rekaman percakapan Pathy
      // sehingga terlihat di CMS bersama percakapan Pathy lainnya.
      response = await pathyAnalyzeVehiclePhotos(photoEntries, expectedData);
    } catch (e) {
      response = { success: false, error: String((e as Error)?.message ?? e) };
    }

    setLoading(false);
    setLoadingType(null);

    if (response.success) {
      // v2.26.0 — skor dan keputusan datang dari tabel poin tetap di server:
      // LOLOS (CLEAN), DITOLAK (REJECTED, di bawah 80) atau belum dapat dinilai
      // (REVIEW_REQUIRED, sebagian foto belum terbaca AI).
      const finalScore = response.score || 0;
      const isRejected = response.auditVerdict === 'REJECTED';
      const needsManual = response.auditVerdict === 'REVIEW_REQUIRED';

      setSurvey((prev: any) => ({
        ...prev,
        score: finalScore,
        summary: response.summary || '',
        underwritingReport: response.underwritingReport || '',
        detailedIssues: response.detailedIssues || [],
        photoFlags: response.photoFlags || [],
        verdict: isRejected ? 'REJECTED' : (needsManual ? 'REVIEW_REQUIRED' : 'CLEAN'),
        rejectionReason: response.rejectionReason || '',
        scoreDetail: response.scoreDetail ?? null,
        manualVerif: needsManual,
        identityMatchScore: response.identityMatchScore,
        bodyConditionScore: response.bodyConditionScore,
        paintConditionScore: response.paintConditionScore,
        glassConditionScore: response.glassConditionScore,
        interiorConditionScore: response.interiorConditionScore,
        fraudRiskScore: response.fraudRiskScore,
        fraudAnalysis: response.fraudAnalysis,
        recommendations: response.recommendations || [],
      }));
    } else {
      // Pengguna melihat pesan ramah (permintaan pemilik, 22 Okt 2026); sebab
      // teknisnya TIDAK dibuang. Ia tetap tercatat di rekaman Pathy
      // (sp_pathy_messages, degraded=true) oleh pathyAnalyzeVehiclePhotos, dan
      // di console. Jangan kembali ke pesan generik TANPA jejak: itu yang
      // membuat laporan "analisa foto tidak berfungsi" pada 21 Okt harus
      // ditelusuri dari nol selama berjam-jam.
      console.warn('[useSurveyAnalysis] analisa Pathy gagal:', response?.error);
      setError(mapAiError(response?.error));
      setSurvey((prev: any) => ({
        ...prev,
        score: 0,
        verdict: 'MANUAL_REQUIRED',
        underwritingReport: `${PESAN_OFFLINE} Pesanan Anda tetap diproses dengan verifikasi manual oleh tim kami.`,
        manualVerif: true,
      }));
    }
  };

  return { run: runSurveyAI, error, clearError: () => setError(null) };
}
