// SurveyPhotoVerificationPanel — hasil penilaian foto survei di detail order
// (Antrean Review admin/underwriter).
//
// Skor dihitung server dari tabel aturan tetap (docs/SURVEY_PHOTO_SCORING.md):
// mulai 100, setiap temuan memotong poin yang sudah ditentukan, temuan berat
// langsung menolak. Di bawah 80 = ditolak otomatis. Panel ini hanya
// menampilkan hasil tersimpan beserta dasar tiap potongan, dan bisa meminta
// penilaian ulang. Foto dimuat lewat signed URL pendek (SecureDocImage).

import React, { useCallback, useState } from 'react';
import { RefreshCw, ScanLine } from 'lucide-react';
import { SecureDocImage } from '../shared/SecureDoc';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import SurveyPhotoFindings from '../shared/SurveyPhotoFindings';
import SurveyReportPdfButton from '../shared/SurveyReportPdfButton';
import { orderDocCanonicalUrl, resolveDocumentUrl } from '../../services/storage';
import {
  requestSurveyPhotoVerification,
  readSurveyPhotoVerification,
  type SurveyPhotoVerification,
} from '../../services/surveyPhotoVerification';

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export interface SurveyPhotoVerificationPanelProps {
  orderNumber: string;
  vehicleDetails: unknown;
  /** Dipanggil setelah penilaian ulang berhasil, agar daftar ikut diperbarui. */
  onUpdated?: (result: SurveyPhotoVerification) => void;
  /** Untuk kepala laporan PDF. Data agen hanya berupa kode. */
  productName?: string | null;
  clientName?: string | null;
  agentCode?: string | null;
  /** Peran yang hanya membaca hasilnya, tanpa meminta penilaian ulang. */
  tanpaNilaiUlang?: boolean;
}

const str = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : null);

const SurveyPhotoVerificationPanel: React.FC<SurveyPhotoVerificationPanelProps> = ({ orderNumber, vehicleDetails, onUpdated, productName, clientName, agentCode, tanpaNilaiUlang }) => {
  const [result, setResult] = useState<SurveyPhotoVerification | null>(() => readSurveyPhotoVerification(vehicleDetails));
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const hasSurveyPhotos = Array.isArray((vehicleDetails as any)?.survey_photos) && (vehicleDetails as any).survey_photos.length > 0;

  const run = async () => {
    setRunning(true);
    setError(null);
    setInfo(null);
    const res = await requestSurveyPhotoVerification(orderNumber);
    setRunning(false);
    if (!res.success) { setError(res.error ?? 'Penilaian foto belum berhasil.'); return; }
    if (res.skipped) { setInfo('Mobil baru tanpa survei foto, penilaian tidak diperlukan.'); return; }
    const next = readSurveyPhotoVerification({ photo_verification: res.data });
    if (next) {
      setResult(next);
      onUpdated?.(next);
    }
  };

  const vd = (vehicleDetails ?? {}) as Record<string, unknown>;

  // Gambar untuk PDF: URL bertanda tangan pendek, lalu diperkecil jadi JPEG.
  const loadImages = useCallback(async (): Promise<Record<string, string>> => {
    if (!result) return {};
    const { imageUrlToJpegDataUrl } = await import('../../services/surveyReportPdf');
    const out: Record<string, string> = {};
    await Promise.all(result.photos.map(async (p) => {
      if (!p.path) return;
      const signed = await resolveDocumentUrl(orderDocCanonicalUrl(p.path), 300);
      if (!signed) return;
      const data = await imageUrlToJpegDataUrl(signed);
      if (data) out[p.slot] = data;
    }));
    return out;
  }, [result]);

  return (
    <section aria-labelledby="pv-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <ScanLine size={14} className="text-ds-ink3" />
          <p id="pv-title" className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Penilaian Foto Survei</p>
        </div>
        {!tanpaNilaiUlang && <button
          type="button"
          onClick={run}
          disabled={running}
          className="inline-flex items-center gap-1.5 text-2xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full border border-ds-border text-ds-ink hover:bg-ds-border/40 disabled:opacity-50"
        >
          <RefreshCw size={11} className={running ? 'animate-spin' : ''} />
          {running ? 'Menilai foto…' : result ? 'Nilai ulang' : 'Nilai foto sekarang'}
        </button>}
      </div>

      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      {info && <p className="text-xs text-ds-ink3">{info}</p>}

      {!result ? (
        <div className="bg-ds-card2 rounded-2xl p-4">
          <p className="text-xs text-ds-ink">
            {hasSurveyPhotos ? 'Foto survei belum dinilai.' : 'Order ini belum punya foto survei yang tersimpan.'}
          </p>
        </div>
      ) : (
        <>
          <SurveyScoreBreakdown score={result} />
          <p className="text-2xs text-ds-ink3">
            Dinilai {formatDateTime(result.checked_at)}
            {result.reference_time ? ` · acuan waktu unggah ${formatDateTime(result.reference_time)}` : ''}
          </p>
          <SurveyReportPdfButton
            score={result}
            loadImages={loadImages}
            context={{
              orderNumber,
              audience: 'ADMIN',
              productName,
              clientName,
              agentCode,
              vehicle: {
                make: str(vd.make), model: str(vd.model), year: str(vd.year),
                plate: str(vd.plate), color: str(vd.color), chassis: str(vd.chassis_number) ?? str(vd.chassis),
              },
            }}
          />
          {result.photos.length > 0 && (
            <SurveyPhotoFindings
              photos={result.photos}
              deductions={result.deductions}
              renderThumb={(p) => (p.path ? (
                <SecureDocImage url={orderDocCanonicalUrl(p.path)} alt={`Foto survei ${p.label}`} className="w-full h-full object-cover" />
              ) : null)}
            />
          )}
        </>
      )}
    </section>
  );
};

export default SurveyPhotoVerificationPanel;
