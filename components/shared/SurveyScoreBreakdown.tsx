// SurveyScoreBreakdown — rincian skor foto survei (v2.26.0 + AI-image detection banner).
//
// Dipakai wizard agen, wizard nasabah, B2B, portal insurer, dan panel admin supaya hasil
// penilaian tampil sama & informatif di mana pun: status, skor dari 100, status keaslian
// foto (deteksi gambar AI), batas lulus, dan setiap potongan poin dengan alasannya.
import { AlertTriangle, CheckCircle2, CircleSlash, Fingerprint, HelpCircle, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  formatPoints,
  SCORE_STATUS_LABEL,
  type SurveyDeduction,
  type SurveyScore,
} from '../../services/surveyPhotoVerification';
import SurveyAiDisclaimer from './SurveyAiDisclaimer';
import { damageNotesFrom, ratingFor } from '../../supabase/functions/_shared/surveyPhotoRules';
import SurveyScoringRules from './SurveyScoringRules';

const SLOT_LABEL: Record<string, string> = {
  front: 'Depan',
  back: 'Belakang',
  right: 'Sisi kanan',
  left: 'Sisi kiri',
  interior: 'Dashboard',
  chassis: 'Nomor rangka',
};

const AI_DETECTION_CODES = new Set(['AI_METADATA', 'AI_IMAGE_CLEAR', 'AI_IMAGE_POSSIBLE']);

const STATUS_STYLE: Record<SurveyScore['status'], {
  box: string;
  badge: string;
  bar: string;
  text: string;
  Icon: typeof CheckCircle2;
}> = {
  LOLOS: {
    box: 'border-emerald-200/90 bg-white dark:border-emerald-500/30 dark:bg-ds-card2',
    badge: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    bar: 'bg-brand-700 dark:bg-emerald-400',
    text: 'text-emerald-800 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  DITOLAK: {
    box: 'border-rose-200/90 bg-white dark:border-rose-500/30 dark:bg-ds-card2',
    badge: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    bar: 'bg-rose-600 dark:bg-rose-400',
    text: 'text-rose-700 dark:text-rose-300',
    Icon: CircleSlash,
  },
  BELUM_DAPAT_DINILAI: {
    box: 'border-amber-200/90 bg-white dark:border-amber-500/30 dark:bg-ds-card2',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    bar: 'bg-amber-500 dark:bg-amber-400',
    text: 'text-amber-800 dark:text-amber-300',
    Icon: HelpCircle,
  },
};

function DeductionRow({ d }: { d: SurveyDeduction }) {
  const slot = d.slot ? SLOT_LABEL[d.slot] ?? d.slot : null;
  const isAiFlag = AI_DETECTION_CODES.has(d.code);
  const tone = d.hard || isAiFlag
    ? 'text-rose-700 dark:text-rose-300'
    : (d.points ?? 0) < 0 ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-600 dark:text-neutral-400';
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <p className={`text-xs font-semibold ${tone}`}>
            {d.label}
            {slot && <span className="ml-1.5 font-normal text-neutral-500 dark:text-neutral-400">· {slot}</span>}
          </p>
          {isAiFlag && (
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 dark:bg-rose-500/20 px-2 py-0.5 text-2xs font-bold text-rose-800 dark:text-rose-200">
              AI-Generated
            </span>
          )}
        </div>
        {d.detail && <p className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">{d.detail}</p>}
        <p className="mt-0.5 font-mono text-2xs text-neutral-500 dark:text-neutral-400">Aturan {d.code}</p>
      </div>
      <span className={`shrink-0 text-xs font-bold tabular-nums ${tone}`}>{formatPoints(d)}</span>
    </li>
  );
}

export interface SurveyScoreBreakdownProps {
  score: SurveyScore;
  /** Ringkas: sembunyikan potongan bernilai 0 (hanya catatan). */
  compact?: boolean;
  /** Tampilkan panel "Aturan penilaian" (default ya). */
  showRules?: boolean;
  className?: string;
}

export default function SurveyScoreBreakdown({ score, compact = false, showRules = true, className = '' }: SurveyScoreBreakdownProps) {
  const style = STATUS_STYLE[score.status];
  const rows = compact ? score.deductions.filter((d) => d.hard || (d.points ?? 0) !== 0) : score.deductions;

  // Explicit AI-Generated Image Detection summary
  const aiFlags = score.deductions.filter((d) => AI_DETECTION_CODES.has(d.code));
  const hasHardAiFlag = aiFlags.some((d) => d.code === 'AI_METADATA' || d.code === 'AI_IMAGE_CLEAR');
  const hasPossibleAiFlag = !hasHardAiFlag && aiFlags.some((d) => d.code === 'AI_IMAGE_POSSIBLE');
  const aiFlaggedSlots = [...new Set(aiFlags.map((d) => (d.slot ? SLOT_LABEL[d.slot] ?? d.slot : 'Foto')).filter(Boolean))];
  const clampedScore = Math.max(0, Math.min(100, Number(score.score ?? 0)));
  // v2.103.0 — peringkat A sampai E dari skor dan status (tidak mengubah poin).
  const rating = ratingFor(score.status, clampedScore, score.deductions.some((d) => d.hard));
  // Kondisi awal kendaraan: kerusakan yang terlihat di foto, dicatat untuk asuransi.
  const damages = damageNotesFrom(score.deductions);

  return (
    <section
      className={`rounded-2xl border ${style.box} p-4 shadow-[0_4px_14px_-10px_rgba(28,28,28,0.12)] space-y-3 ${className}`}
      aria-label="Hasil penilaian foto survei"
    >
      {/* Header: Verdict badge + Numeric score */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${style.badge}`}>
            <style.Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {SCORE_STATUS_LABEL[score.status]}
          </span>
          {rating && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-bold ${style.badge}`}
              aria-label={`Peringkat ${rating.rating}, ${rating.label}`}
              title={rating.meaning}
            >
              Peringkat {rating.rating}
              <span className="font-medium">· {rating.label}</span>
            </span>
          )}
        </div>
        <div className="text-right shrink-0">
          <p className={`text-lg font-bold tabular-nums leading-none ${style.text}`}>
            {clampedScore}
            <span className="text-xs font-semibold text-neutral-400 dark:text-neutral-500"> / 100</span>
          </p>
          <p className="text-2xs text-neutral-500 dark:text-neutral-400 mt-0.5 tabular-nums">
            Batas lulus {score.threshold}
          </p>
        </div>
      </div>

      {/* Visual Score Meter */}
      <div className="w-full h-2 rounded-full bg-neutral-100 dark:bg-white/10 overflow-hidden">
        <div
          className={`h-full rounded-full transition-[width] duration-300 ${style.bar}`}
          style={{ width: `${clampedScore}%` }}
        />
      </div>

      <p className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
        {score.summary}
      </p>

      {/* Dedicated AI-Generated Image Detection Verification Banner */}
      {hasHardAiFlag ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 dark:border-rose-500/35 bg-rose-50 dark:bg-rose-500/10 p-3 flex items-start gap-2.5"
        >
          <ShieldAlert className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-rose-800 dark:text-rose-200">
              Terdeteksi Indikasi Gambar Buatan AI ({aiFlaggedSlots.join(', ')})
            </p>
            <p className="text-xs text-rose-700 dark:text-rose-300/90 mt-0.5 leading-relaxed">
              Sistem mendeteksi jejak generator AI atau artefak gambar sintetis. Unggah ulang foto asli kendaraan langsung dari kamera.
            </p>
          </div>
        </div>
      ) : hasPossibleAiFlag ? (
        <div
          role="status"
          className="rounded-xl border border-amber-200 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 p-3 flex items-start gap-2.5"
        >
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
              Perlu Pemeriksaan Keaslian AI ({aiFlaggedSlots.join(', ')})
            </p>
            <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-0.5 leading-relaxed">
              Terdapat tekstur yang menyerupai editan atau hasil AI. Underwriter disarankan memeriksa foto resolusi penuh.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-500/25 bg-emerald-50/60 dark:bg-emerald-500/10 px-3 py-2 flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-brand-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200">
            Tidak ditemukan indikasi gambar AI atau penanda AI di data berkas
          </p>
        </div>
      )}

      {/* Deduction breakdown */}
      {rows.length > 0 ? (
        <ul className="divide-y divide-neutral-100 border-t border-neutral-100 dark:divide-white/10 dark:border-white/10">
          {rows.map((d, i) => <DeductionRow key={`${d.code}-${d.slot ?? 'set'}-${i}`} d={d} />)}
        </ul>
      ) : (
        <p className="border-t border-neutral-100 dark:border-white/10 pt-2.5 text-xs text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
          <CheckCircle2 className="h-3.5 w-3.5 text-brand-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
          Semua foto memenuhi standar inspeksi tanpa potongan poin.
        </p>
      )}

      {damages.length > 0 && (
        <div className="rounded-xl border border-neutral-200/80 dark:border-white/10 bg-neutral-50/70 dark:bg-white/[0.03] px-3 py-2.5">
          <p className="text-xs font-semibold text-neutral-900 dark:text-white">
            Kondisi awal kendaraan tercatat ({damages.length} kerusakan)
          </p>
          <ul className="mt-1 space-y-0.5">
            {damages.map((d, i) => (
              <li key={`${d.slot ?? 'x'}-${i}`} className="text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
                {d.severity === 'BERAT' ? 'Berat' : d.severity === 'SEDANG' ? 'Sedang' : 'Ringan'}
                {d.slot ? ` · ${SLOT_LABEL[d.slot] ?? d.slot}` : ''}{d.detail ? `: ${d.detail}` : ''}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-2xs leading-snug text-neutral-500 dark:text-neutral-400">
            Kerusakan yang sudah ada sebelum polis tidak dijamin asuransi. Catatan ini ikut terkirim ke asuransi.
          </p>
        </div>
      )}

      {score.unread_slots.length > 0 && (
        <p className="flex items-start gap-1.5 text-xs text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-500/10 rounded-xl px-3 py-2">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Belum terbaca AI: {score.unread_slots.map((s) => SLOT_LABEL[s] ?? s).join(', ')}.
        </p>
      )}

      <p className="pt-1 border-t border-neutral-100 dark:border-white/10 text-2xs text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
        <Fingerprint className="h-3.5 w-3.5 shrink-0 text-neutral-400" aria-hidden="true" />
        <span>
          Aturan {score.version || '-'}{score.prompt_version ? ` · panduan ${score.prompt_version}` : ''} · hasil baca AI disimpan per sidik SHA-256 foto, jadi foto yang sama selalu mendapat temuan dan skor yang sama.
        </span>
      </p>

      {showRules && <SurveyScoringRules highlightCodes={score.deductions.map((d) => d.code)} />}

      <SurveyAiDisclaimer />
    </section>
  );
}
