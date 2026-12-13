// SurveyScoreBreakdown — rincian skor foto survei (v2.25.0).
//
// Dipakai wizard agen, wizard nasabah, B2B dan panel admin supaya hasil
// penilaian tampil sama di mana pun: status, skor dari 100, batas lulus, dan
// setiap potongan poin dengan alasannya. Skornya dihitung server dari tabel
// poin tetap (docs/SURVEY_PHOTO_SCORING.md); komponen ini hanya menampilkan.
import React from 'react';
import { AlertTriangle, CheckCircle2, CircleSlash, HelpCircle } from 'lucide-react';
import {
  formatPoints,
  SCORE_STATUS_LABEL,
  type SurveyDeduction,
  type SurveyScore,
} from '../../services/surveyPhotoVerification';

const SLOT_LABEL: Record<string, string> = {
  front: 'Depan',
  back: 'Belakang',
  right: 'Sisi kanan',
  left: 'Sisi kiri',
  interior: 'Dashboard',
  chassis: 'Nomor rangka',
};

const STATUS_STYLE: Record<SurveyScore['status'], { box: string; text: string; Icon: typeof CheckCircle2 }> = {
  LOLOS: {
    box: 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10',
    text: 'text-emerald-700 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  DITOLAK: {
    box: 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10',
    text: 'text-rose-700 dark:text-rose-300',
    Icon: CircleSlash,
  },
  BELUM_DAPAT_DINILAI: {
    box: 'border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10',
    text: 'text-amber-800 dark:text-amber-300',
    Icon: HelpCircle,
  },
};

function DeductionRow({ d }: { d: SurveyDeduction }) {
  const slot = d.slot ? SLOT_LABEL[d.slot] ?? d.slot : null;
  const tone = d.hard
    ? 'text-rose-700 dark:text-rose-300'
    : (d.points ?? 0) < 0 ? 'text-neutral-900 dark:text-neutral-100' : 'text-neutral-500 dark:text-neutral-400';
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className={`text-xs font-semibold ${tone}`}>
          {d.label}
          {slot && <span className="ml-1.5 font-normal text-neutral-500 dark:text-neutral-400">· {slot}</span>}
        </p>
        {d.detail && <p className="mt-0.5 text-2xs leading-relaxed text-neutral-600 dark:text-neutral-400">{d.detail}</p>}
      </div>
      <span className={`shrink-0 text-xs font-black tabular-nums ${tone}`}>{formatPoints(d)}</span>
    </li>
  );
}

export interface SurveyScoreBreakdownProps {
  score: SurveyScore;
  /** Ringkas: sembunyikan potongan bernilai 0 (hanya catatan). */
  compact?: boolean;
  className?: string;
}

export default function SurveyScoreBreakdown({ score, compact = false, className = '' }: SurveyScoreBreakdownProps) {
  const style = STATUS_STYLE[score.status];
  const rows = compact ? score.deductions.filter((d) => d.hard || (d.points ?? 0) !== 0) : score.deductions;
  return (
    <section className={`rounded-2xl border ${style.box} p-3.5 ${className}`} aria-label="Hasil penilaian foto survei">
      <div className="flex items-center justify-between gap-3">
        <div className={`flex items-center gap-2 text-sm font-black ${style.text}`}>
          <style.Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
          {SCORE_STATUS_LABEL[score.status]}
        </div>
        <p className={`text-sm font-black tabular-nums ${style.text}`}>
          {score.score}<span className="text-2xs font-semibold opacity-70"> / 100</span>
        </p>
      </div>
      <p className="mt-1 text-2xs leading-relaxed text-neutral-700 dark:text-neutral-300">
        {score.summary} Batas lulus {score.threshold}.
      </p>

      {rows.length > 0 ? (
        <ul className="mt-2 divide-y divide-black/5 border-t border-black/5 dark:divide-white/10 dark:border-white/10">
          {rows.map((d, i) => <DeductionRow key={`${d.code}-${d.slot ?? 'set'}-${i}`} d={d} />)}
        </ul>
      ) : (
        <p className="mt-2 border-t border-black/5 pt-2 text-2xs text-neutral-600 dark:border-white/10 dark:text-neutral-400">
          Tidak ada potongan poin.
        </p>
      )}

      {score.unread_slots.length > 0 && (
        <p className="mt-2 flex items-start gap-1.5 text-2xs text-amber-800 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Belum terbaca AI: {score.unread_slots.map((s) => SLOT_LABEL[s] ?? s).join(', ')}.
        </p>
      )}
      <p className="mt-2 text-2xs text-neutral-500 dark:text-neutral-400">
        Aturan penilaian {score.version}. Skor dihitung dari tabel poin tetap, jadi foto yang sama selalu mendapat skor yang sama.
      </p>
    </section>
  );
}
