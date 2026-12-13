// SurveyPhotoVerificationPanel — hasil penilaian foto survei di detail order
// (Antrean Review admin/underwriter).
//
// Skor dihitung server dari tabel aturan tetap (docs/SURVEY_PHOTO_SCORING.md):
// mulai 100, setiap temuan memotong poin yang sudah ditentukan, temuan berat
// langsung menolak. Di bawah 80 = ditolak otomatis. Panel ini hanya
// menampilkan hasil tersimpan beserta dasar tiap potongan, dan bisa meminta
// penilaian ulang. Foto dimuat lewat signed URL pendek (SecureDocImage).

import React, { useState } from 'react';
import { RefreshCw, Copy, Clock, PenTool, ScanLine, MapPin, FileText } from 'lucide-react';
import { SecureDocImage } from '../shared/SecureDoc';
import SurveyScoreBreakdown from '../shared/SurveyScoreBreakdown';
import { orderDocCanonicalUrl } from '../../services/storage';
import {
  requestSurveyPhotoVerification,
  readSurveyPhotoVerification,
  type SurveyPhotoVerification,
  type SurveyPhotoDetail,
  type SurveyLevel,
} from '../../services/surveyPhotoVerification';

const SEVERITY_LABEL = { RINGAN: 'Ringan', SEDANG: 'Sedang', BERAT: 'Berat' } as const;
const LEVEL_LABEL: Record<SurveyLevel, string> = { TIDAK: 'Tidak', MUNGKIN: 'Mungkin', JELAS: 'Jelas' };

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const ReadRow: React.FC<{ label: string; value?: string | null }> = ({ label, value }) =>
  value ? (
    <p className="text-2xs text-ds-ink3 leading-snug">
      {label}: <span className="font-bold text-ds-ink break-all">{value}</span>
    </p>
  ) : null;

const PhotoCard: React.FC<{ photo: SurveyPhotoDetail; flagged: boolean }> = ({ photo, flagged }) => {
  const read = photo.read;
  const meta = photo.meta;
  const damages = read?.damages ?? [];
  const signals: Array<[string, SurveyLevel | undefined]> = [
    ['Diedit', read?.edited],
    ['Buatan AI', read?.aiGenerated],
    ['Foto layar', read?.screenPhoto],
    ['Unduhan', read?.downloaded],
  ];
  return (
    <div className={`rounded-2xl border p-3 space-y-2 ${flagged ? 'border-rose-500/30 bg-rose-500/5' : 'border-ds-border bg-ds-card2'}`}>
      <div className="aspect-[4/3] rounded-xl overflow-hidden bg-ds-border/40">
        {photo.path ? (
          <SecureDocImage url={orderDocCanonicalUrl(photo.path)} alt={`Foto survei ${photo.label}`} className="w-full h-full object-cover" />
        ) : null}
      </div>
      <p className="text-xs font-black text-ds-ink">{photo.label}</p>
      {read ? (
        <div className="space-y-0.5">
          <ReadRow label="Plat terbaca" value={read.plateText} />
          <ReadRow label="Rangka terbaca" value={read.chassisText} />
          <ReadRow label="Warna" value={read.bodyColor} />
          <ReadRow label="Merek" value={read.make} />
          <ReadRow label="Tanggal di foto" value={read.stampDate} />
          <p className="text-2xs text-ds-ink3 leading-snug">
            {signals
              .filter(([, v]) => v && v !== 'TIDAK')
              .map(([k, v]) => `${k}: ${LEVEL_LABEL[v as SurveyLevel]}`)
              .join(' · ') || 'Tidak ada tanda edit, AI, foto layar atau unduhan.'}
          </p>
        </div>
      ) : (
        <p className="text-2xs text-amber-800 dark:text-amber-300">Foto ini belum terbaca oleh Pathy.</p>
      )}
      {damages.length > 0 && (
        <div className="space-y-1">
          <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Kerusakan terlihat</p>
          {damages.slice(0, 4).map((d, i) => (
            <p key={i} className="text-2xs text-ds-ink leading-snug">
              <span className="font-bold">{d.part}</span> · {SEVERITY_LABEL[d.severity] ?? d.severity}
              {d.description ? ` · ${d.description}` : ''}
            </p>
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1 border-t border-ds-border">
        {photo.duplicate && (
          <span className="inline-flex items-center gap-1 text-2xs font-bold text-rose-700 dark:text-rose-300">
            <Copy size={10} /> Mirip {photo.duplicate.similarity ?? ''}% ({photo.duplicate.kind})
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3">
          <Clock size={10} /> {meta?.takenAt ? `Diambil ${formatDateTime(meta.takenAt)}` : 'Tanggal ambil tidak tercatat'}
        </span>
        {meta?.fileName && (
          <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3 break-all">
            <FileText size={10} /> {meta.fileName}
          </span>
        )}
        {meta?.software && (
          <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3">
            <PenTool size={10} /> {meta.software}
          </span>
        )}
        {meta?.gps && (
          <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3">
            <MapPin size={10} /> {meta.gps.lat.toFixed(4)}, {meta.gps.lng.toFixed(4)}
          </span>
        )}
        {meta?.device && <span className="text-2xs text-ds-ink3">{meta.device}</span>}
      </div>
    </div>
  );
};

export interface SurveyPhotoVerificationPanelProps {
  orderNumber: string;
  vehicleDetails: unknown;
  /** Dipanggil setelah penilaian ulang berhasil, agar daftar ikut diperbarui. */
  onUpdated?: (result: SurveyPhotoVerification) => void;
}

const SurveyPhotoVerificationPanel: React.FC<SurveyPhotoVerificationPanelProps> = ({ orderNumber, vehicleDetails, onUpdated }) => {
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

  const flaggedSlots = new Set((result?.deductions ?? []).filter((d) => d.slot && (d.hard || (d.points ?? 0) < 0)).map((d) => d.slot));

  return (
    <section aria-labelledby="pv-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <ScanLine size={14} className="text-ds-ink3" />
          <p id="pv-title" className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Penilaian Foto Survei</p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="inline-flex items-center gap-1.5 text-2xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full border border-ds-border text-ds-ink hover:bg-ds-border/40 disabled:opacity-50"
        >
          <RefreshCw size={11} className={running ? 'animate-spin' : ''} />
          {running ? 'Menilai foto…' : result ? 'Nilai ulang' : 'Nilai foto sekarang'}
        </button>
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
          {result.photos.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {result.photos.map((p) => <PhotoCard key={p.slot} photo={p} flagged={flaggedSlots.has(p.slot)} />)}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default SurveyPhotoVerificationPanel;
