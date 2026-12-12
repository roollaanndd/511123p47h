// SurveyPhotoVerificationPanel — hasil verifikasi AI foto survei di detail
// order (Antrean Review admin/underwriter).
//
// Prinsip yang ditampilkan ke reviewer: AI tidak pernah menolak. Hasilnya
// hanya "Lolos" atau "Perlu dicek underwriter" beserta alasannya; keputusan
// setuju/tolak tetap tombol manusia di bawah panel ini. Foto dimuat lewat
// signed URL pendek (SecureDocImage → documents_signed_url), tidak pernah URL
// publik.

import React, { useState } from 'react';
import { RefreshCw, ShieldCheck, AlertTriangle, Copy, Clock, PenTool, ScanLine } from 'lucide-react';
import { SecureDocImage } from '../shared/SecureDoc';
import { orderDocCanonicalUrl } from '../../services/storage';
import {
  requestSurveyPhotoVerification,
  readSurveyPhotoVerification,
  ID_MATCH_LABEL,
  type IdMatch,
  type SurveyPhotoVerification,
  type SurveyPhotoResult,
} from '../../services/surveyPhotoVerification';

const MATCH_TONE: Record<IdMatch, string> = {
  COCOK: 'text-emerald-700 dark:text-emerald-400',
  MIRIP: 'text-amber-800 dark:text-amber-400',
  BEDA: 'text-rose-700 dark:text-rose-300',
  TIDAK_TERBACA: 'text-ds-ink3',
  TIDAK_ADA_DATA: 'text-ds-ink3',
};

const SEVERITY_LABEL = { RINGAN: 'Ringan', SEDANG: 'Sedang', BERAT: 'Berat' } as const;

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

const StatusPill: React.FC<{ ok: boolean; label: string }> = ({ ok, label }) => (
  <span
    className={`inline-flex items-center gap-1 text-2xs font-black uppercase tracking-widest px-2.5 py-1 rounded-full ${
      ok ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/10 text-amber-800 dark:text-amber-400'
    }`}
  >
    {ok ? <ShieldCheck size={10} /> : <AlertTriangle size={10} />}
    {label}
  </span>
);

const IdRow: React.FC<{ label: string; expected?: string | null; read?: string | null; match?: IdMatch }> = ({ label, expected, read, match }) => (
  <div className="bg-ds-card2 rounded-2xl p-3">
    <p className="text-2xs font-black uppercase tracking-widest text-ds-ink3">{label}</p>
    <p className="text-xs mt-1 text-ds-ink">
      STNK: <span className="font-bold break-all">{expected || '-'}</span>
    </p>
    <p className="text-xs text-ds-ink">
      Foto: <span className="font-bold break-all">{read || '-'}</span>
    </p>
    {match && <p className={`text-2xs font-black uppercase tracking-widest mt-1 ${MATCH_TONE[match]}`}>{ID_MATCH_LABEL[match]}</p>}
  </div>
);

const PhotoCard: React.FC<{ photo: SurveyPhotoResult }> = ({ photo }) => {
  const ok = photo.status === 'LOLOS';
  const damages = photo.ai?.damages ?? [];
  return (
    <div className={`rounded-2xl border p-3 space-y-2 ${ok ? 'border-ds-border bg-ds-card2' : 'border-amber-500/30 bg-amber-500/5'}`}>
      <div className="aspect-[4/3] rounded-xl overflow-hidden bg-ds-border/40">
        {photo.path ? (
          <SecureDocImage
            url={orderDocCanonicalUrl(photo.path)}
            alt={`Foto survei ${photo.label}`}
            className="w-full h-full object-cover"
          />
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-black text-ds-ink">{photo.label}</p>
        <StatusPill ok={ok} label={ok ? 'Lolos' : 'Perlu dicek'} />
      </div>
      {photo.reasons.length > 0 && (
        <ul className="space-y-1">
          {photo.reasons.slice(0, 4).map((r, i) => (
            <li key={i} className="text-2xs text-amber-800 dark:text-amber-300 leading-snug">• {r}</li>
          ))}
        </ul>
      )}
      {photo.notes.length > 0 && (
        <ul className="space-y-1">
          {photo.notes.slice(0, 3).map((n, i) => (
            <li key={i} className="text-2xs text-ds-ink3 leading-snug">• {n}</li>
          ))}
        </ul>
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
        {photo.duplicate?.isDuplicate && (
          <span className="inline-flex items-center gap-1 text-2xs font-bold text-rose-700 dark:text-rose-300">
            <Copy size={10} /> Mirip {photo.duplicate.similarity ?? ''}% dengan {photo.duplicate.matchedSourceType === 'CLAIM' ? 'foto klaim' : 'order lain'}
          </span>
        )}
        <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3">
          <Clock size={10} /> {photo.exif?.takenAt ? `Diambil ${formatDateTime(photo.exif.takenAt)}` : 'Tanggal ambil tidak tercatat'}
        </span>
        {photo.exif?.software && (
          <span className="inline-flex items-center gap-1 text-2xs text-ds-ink3">
            <PenTool size={10} /> {photo.exif.software}
          </span>
        )}
        {photo.exif?.device && <span className="text-2xs text-ds-ink3">{photo.exif.device}</span>}
      </div>
    </div>
  );
};

export interface SurveyPhotoVerificationPanelProps {
  orderNumber: string;
  vehicleDetails: unknown;
  /** Dipanggil setelah verifikasi ulang berhasil, agar daftar ikut diperbarui. */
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
    if (!res.success) { setError(res.error ?? 'Verifikasi gagal dijalankan.'); return; }
    if (res.skipped) { setInfo('Mobil baru tanpa survei foto, verifikasi tidak diperlukan.'); return; }
    const next = readSurveyPhotoVerification({ photo_verification: res.data });
    if (next) {
      setResult(next);
      onUpdated?.(next);
    }
  };

  const ok = result?.status === 'LOLOS';

  return (
    <section aria-labelledby="pv-title" className="space-y-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <ScanLine size={14} className="text-ds-ink3" />
          <p id="pv-title" className="text-2xs font-black uppercase tracking-widest text-ds-ink3">Verifikasi AI Foto Survei</p>
        </div>
        <button
          type="button"
          onClick={run}
          disabled={running}
          className="inline-flex items-center gap-1.5 text-2xs font-black uppercase tracking-widest px-3 py-1.5 rounded-full border border-ds-border text-ds-ink hover:bg-ds-border/40 disabled:opacity-50"
        >
          <RefreshCw size={11} className={running ? 'animate-spin' : ''} />
          {running ? 'Memeriksa foto…' : result ? 'Ulangi verifikasi' : 'Jalankan verifikasi AI'}
        </button>
      </div>

      {error && <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">{error}</p>}
      {info && <p className="text-xs text-ds-ink3">{info}</p>}

      {!result ? (
        <div className="bg-ds-card2 rounded-2xl p-4">
          <p className="text-xs text-ds-ink">
            {hasSurveyPhotos ? 'Foto survei belum diverifikasi AI.' : 'Order ini belum punya foto survei yang terarsip.'}
          </p>
          <p className="text-2xs text-ds-ink3 mt-1">AI hanya membantu memilah. Keputusan setuju atau tolak tetap di tangan underwriter.</p>
        </div>
      ) : (
        <>
          <div className={`rounded-2xl p-4 border ${ok ? 'border-emerald-500/20 bg-emerald-500/5' : 'border-amber-500/30 bg-amber-500/5'}`}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <StatusPill ok={ok} label={ok ? 'Lolos' : 'Perlu dicek underwriter'} />
              <p className="text-2xs text-ds-ink3">
                Diperiksa {formatDateTime(result.checked_at)}
                {result.counts ? ` · ${result.counts.lolos}/${result.counts.total} foto lolos` : ''}
              </p>
            </div>
            {result.reasons.length > 0 && (
              <ul className="mt-3 space-y-1">
                {result.reasons.slice(0, 8).map((r, i) => (
                  <li key={i} className="text-xs text-ds-ink leading-snug">• {r}</li>
                ))}
              </ul>
            )}
            {result.ai_available === false && (
              <p className="text-2xs text-ds-ink3 mt-2">Layanan AI tidak tersedia saat pemeriksaan, jadi semua foto dirujuk ke underwriter.</p>
            )}
            <p className="text-2xs text-ds-ink3 mt-2">AI tidak menolak nasabah. Hasil ini hanya rujukan untuk underwriter.</p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <IdRow label="Plat nomor" expected={result.plate?.expected} read={result.plate?.read} match={result.plate?.result} />
            <IdRow label="Nomor rangka" expected={result.chassis?.expected} read={result.chassis?.read} match={result.chassis?.result} />
          </div>

          {result.photos.length > 0 && (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
              {result.photos.map((p) => <PhotoCard key={p.slot} photo={p} />)}
            </div>
          )}
        </>
      )}
    </section>
  );
};

export default SurveyPhotoVerificationPanel;
