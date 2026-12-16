// SurveyReportPdfButton — unduh atau cetak Laporan Analisa Foto Survei (PDF).
//
// Dipakai admin (Antrean Review) dan portal asuransi. Isi laporan disusun dari
// hasil resmi yang tersimpan (lihat buildSurveyVerificationReportModel), memuat
// aturan penilaian, temuan per foto, SHA-256 tiap foto, versi aturan, dan
// catatan bahwa hasil dibuat AI sehingga bisa keliru. Gambar foto bersifat
// opsional: bila gagal dimuat, laporan tetap dibuat tanpa gambar.
import React, { useState } from 'react';
import { Download, Printer } from 'lucide-react';
import type { SurveyScore } from '../../services/surveyPhotoVerification';
import type { SurveyVerificationReportContext } from '../../services/surveyReportPdf';

export interface SurveyReportPdfButtonProps {
  score: SurveyScore & { checked_at?: string | null };
  context: SurveyVerificationReportContext;
  /** Muat gambar per slot server (dataURL). Opsional. */
  loadImages?: () => Promise<Record<string, string>>;
  className?: string;
}

type Mode = 'download' | 'print';

function printBlob(url: string): void {
  const frame = document.createElement('iframe');
  frame.style.position = 'fixed';
  frame.style.width = '0';
  frame.style.height = '0';
  frame.style.border = '0';
  frame.setAttribute('aria-hidden', 'true');
  frame.src = url;
  frame.onload = () => {
    try {
      frame.contentWindow?.focus();
      frame.contentWindow?.print();
    } catch {
      window.open(url, '_blank', 'noopener');
    }
    // Beri waktu dialog cetak terbuka sebelum bingkai dibuang.
    window.setTimeout(() => { frame.remove(); URL.revokeObjectURL(url); }, 60_000);
  };
  document.body.appendChild(frame);
}

const SurveyReportPdfButton: React.FC<SurveyReportPdfButtonProps> = ({ score, context, loadImages, className = '' }) => {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (mode: Mode) => {
    setBusy(mode);
    setError(null);
    try {
      const pdf = await import('../../services/surveyReportPdf');
      const model = pdf.buildSurveyVerificationReportModel(score, context);
      let images: Record<string, string> = {};
      if (loadImages) {
        try { images = await loadImages(); } catch { images = {}; }
      }
      const blob = await pdf.buildSurveyVerificationPdf(model, images);
      const url = URL.createObjectURL(blob);
      if (mode === 'print') {
        printBlob(url);
      } else {
        const a = document.createElement('a');
        a.href = url;
        a.download = pdf.surveyVerificationFileName(context.orderNumber);
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      }
    } catch {
      setError('Laporan belum berhasil dibuat. Coba lagi sebentar lagi.');
    } finally {
      setBusy(null);
    }
  };

  const btn = 'inline-flex items-center gap-1.5 text-2xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full border border-neutral-300 dark:border-neutral-700 text-neutral-800 dark:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50';

  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <button type="button" className={btn} disabled={busy !== null} onClick={() => run('download')}>
        <Download size={11} aria-hidden="true" />
        {busy === 'download' ? 'Menyiapkan PDF…' : 'Unduh laporan PDF'}
      </button>
      <button type="button" className={btn} disabled={busy !== null} onClick={() => run('print')}>
        <Printer size={11} aria-hidden="true" />
        {busy === 'print' ? 'Menyiapkan cetak…' : 'Cetak laporan'}
      </button>
      {error && <p role="alert" className="w-full text-2xs text-rose-700 dark:text-rose-300">{error}</p>}
    </div>
  );
};

export default SurveyReportPdfButton;
