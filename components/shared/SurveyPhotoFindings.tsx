// SurveyPhotoFindings — temuan analisa per foto survei.
//
// Dipakai wizard agen (hasil pemeriksaan awal), panel admin dan portal
// asuransi. Untuk setiap foto: potongan poin beserta kode aturannya, tanda
// forensik visual (AI, edit, layar, unduhan) dengan buktinya, yang terbaca AI,
// data berkas (EXIF), duplikat, sidik SHA-256, dan catatan forensik 0 poin.
// Skor tidak dihitung di sini; semua angka datang dari server.
import React from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { AlertTriangle, CheckCircle2, Fingerprint } from 'lucide-react';
import {
  formatPoints,
  type SurveyDeduction,
  type SurveyPhotoDetail,
} from '../../services/surveyPhotoVerification';
import {
  FORENSIC_LEVEL_LABEL,
  forensicNotes,
  forensicSignals,
} from '../../supabase/functions/_shared/surveyPhotoForensics';

/** Label slot sesuai permintaan pemilik: Depan, Kiri, Kanan, Belakang, Interior. */
export const FINDING_SLOT_LABEL: Record<string, string> = {
  front: 'Depan',
  left: 'Sisi kiri',
  right: 'Sisi kanan',
  back: 'Belakang',
  interior: 'Interior (dashboard)',
  chassis: 'Nomor rangka',
};
const SLOT_ORDER = ['front', 'left', 'right', 'back', 'interior', 'chassis'];
const SEVERITY_LABEL: Record<string, string> = { RINGAN: 'Ringan', SEDANG: 'Sedang', BERAT: 'Berat' };
const EASE = [0.22, 1, 0.36, 1] as const;

function formatWib(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return `${d.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB`;
}

/** SHA-256 dipendekkan untuk layar; nilai lengkap ada di title dan PDF. */
export function shortHash(sha?: string | null): string {
  if (!sha) return '-';
  return sha.length > 24 ? `${sha.slice(0, 16)}…${sha.slice(-8)}` : sha;
}

const Line: React.FC<{ label: string; value?: React.ReactNode }> = ({ label, value }) =>
  value === undefined || value === null || value === '' ? null : (
    <p className="text-2xs leading-snug text-neutral-500 dark:text-neutral-400">
      {label}: <span className="font-bold text-neutral-800 dark:text-neutral-100 break-words">{value}</span>
    </p>
  );

const SubTitle: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-2xs font-bold uppercase tracking-wide text-neutral-500 dark:text-neutral-400">{children}</p>
);

export interface SurveyPhotoFindingsProps {
  photos: SurveyPhotoDetail[];
  deductions: SurveyDeduction[];
  /** Gambar kecil per slot server (front/left/right/back/interior/chassis). */
  renderThumb?: (photo: SurveyPhotoDetail) => React.ReactNode;
  className?: string;
}

const PhotoFinding: React.FC<{ photo: SurveyPhotoDetail; deductions: SurveyDeduction[]; thumb?: React.ReactNode }> = ({ photo, deductions, thumb }) => {
  const read = photo.read;
  const meta = photo.meta ?? {};
  const signals = forensicSignals(read ?? null);
  const raised = signals.filter((x) => x.level !== 'TIDAK');
  const notes = forensicNotes({ ...photo, read: read ?? null });
  const hard = deductions.some((d) => d.hard);
  const total = deductions.reduce((s, d) => s + (d.points ?? 0), 0);
  const label = FINDING_SLOT_LABEL[photo.slot] ?? photo.label ?? photo.slot;
  const hasGps = meta.hasGps ?? Boolean(meta.gps);
  const hasDevice = meta.hasDevice ?? Boolean(meta.device);
  const damages = read?.damages ?? [];

  return (
    <article
      className={`rounded-xl border p-3 space-y-2.5 ${hard ? 'border-rose-200 bg-rose-50/50 dark:border-rose-500/30 dark:bg-rose-500/5' : 'border-neutral-200 bg-white dark:border-white/10 dark:bg-white/[0.02]'}`}
      aria-label={`Temuan foto ${label}`}
    >
      <div className="flex items-start gap-3">
        {thumb ? <div className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-neutral-100 dark:bg-white/10">{thumb}</div> : null}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">{label}</p>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-bold tabular-nums ${
                hard
                  ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                  : total < 0
                    ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-200'
                    : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-200'
              }`}
            >
              {hard ? 'Tolak' : total < 0 ? `${String(total).replace('-', '−')} poin` : 'Tanpa potongan'}
            </span>
          </div>
          <p className="mt-0.5 flex items-center gap-1 font-mono text-2xs text-neutral-500 dark:text-neutral-400" title={photo.sha256 ?? undefined}>
            <Fingerprint className="h-3 w-3 shrink-0" aria-hidden="true" />
            SHA-256 {shortHash(photo.sha256)}
          </p>
          {read?.detectedAngle ? <Line label="Sudut terlihat" value={read.detectedAngle} /> : null}
        </div>
      </div>

      {deductions.length > 0 && (
        <div className="space-y-1">
          <SubTitle>Potongan di foto ini</SubTitle>
          <ul className="space-y-1">
            {deductions.map((d, i) => (
              <li key={`${d.code}-${i}`} className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-2xs leading-snug text-neutral-800 dark:text-neutral-200">{d.label}</span>
                  {d.detail ? <span className="block text-2xs leading-snug text-neutral-500 dark:text-neutral-400">{d.detail}</span> : null}
                  <span className="block font-mono text-2xs text-neutral-500 dark:text-neutral-400">{d.code}</span>
                </span>
                <span className={`shrink-0 text-2xs font-bold tabular-nums ${d.hard ? 'text-rose-700 dark:text-rose-300' : 'text-neutral-900 dark:text-neutral-100'}`}>
                  {formatPoints(d)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1">
        <SubTitle>Forensik foto</SubTitle>
        {!read ? (
          <p className="flex items-center gap-1.5 text-2xs text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" /> Foto ini belum terbaca AI.
          </p>
        ) : raised.length === 0 ? (
          <p className="flex items-center gap-1.5 text-2xs text-neutral-600 dark:text-neutral-300">
            <CheckCircle2 className="h-3 w-3 shrink-0 text-brand-700 dark:text-emerald-400" aria-hidden="true" />
            AI tidak melihat tanda gambar AI, edit, foto layar, unduhan, atau foto tidak layak.
          </p>
        ) : (
          <ul className="space-y-1">
            {raised.map((x) => (
              <li key={x.key} className="text-2xs leading-snug">
                <span className={`font-bold ${x.level === 'JELAS' ? 'text-rose-700 dark:text-rose-300' : 'text-amber-800 dark:text-amber-300'}`}>
                  {x.label}: {FORENSIC_LEVEL_LABEL[x.level]}
                </span>
                {x.evidence ? <span className="text-neutral-600 dark:text-neutral-300"> · {x.evidence}</span> : null}
              </li>
            ))}
          </ul>
        )}
      </div>

      {read && (
        <div className="space-y-0.5">
          <SubTitle>Terbaca AI</SubTitle>
          <Line label="Plat" value={read.plateText} />
          <Line label="Nomor rangka" value={read.chassisText} />
          <Line label="Warna" value={read.bodyColor} />
          <Line label="Merek" value={read.make} />
          <Line label="Cap tanggal di foto" value={read.stampDate} />
          {damages.length > 0 ? (
            damages.slice(0, 6).map((d, i) => (
              <p key={i} className="text-2xs leading-snug text-neutral-800 dark:text-neutral-200">
                Kerusakan: <span className="font-bold">{d.part}</span> · {SEVERITY_LABEL[d.severity] ?? d.severity}
                {d.description ? ` · ${d.description}` : ''}
              </p>
            ))
          ) : (
            <p className="text-2xs text-neutral-500 dark:text-neutral-400">Tidak ada kerusakan yang jelas terlihat.</p>
          )}
        </div>
      )}

      <div className="space-y-0.5">
        <SubTitle>Data berkas</SubTitle>
        <Line label="Tanggal ambil (EXIF)" value={meta.takenAt ? formatWib(meta.takenAt) : 'tidak ada'} />
        <Line label="Aplikasi pembuat" value={meta.software || 'tidak tercatat'} />
        <Line label="Format asli" value={meta.originalMime || '-'} />
        <Line label="Nama berkas" value={meta.fileName || undefined} />
        <Line label="Perangkat" value={meta.device || (hasDevice ? 'tercatat' : 'tidak tercatat')} />
        <Line label="GPS" value={meta.gps ? `${meta.gps.lat.toFixed(4)}, ${meta.gps.lng.toFixed(4)}` : hasGps ? 'tercatat' : 'tidak tercatat'} />
      </div>

      {notes.length > 0 && (
        <div className="space-y-0.5">
          <SubTitle>Catatan forensik</SubTitle>
          {notes.map((n) => (
            <p key={n.code} className={`text-2xs leading-snug ${n.tone === 'warn' ? 'text-amber-800 dark:text-amber-300' : 'text-neutral-600 dark:text-neutral-300'}`}>
              {n.text}
              {n.tone === 'info' ? <span className="text-neutral-500 dark:text-neutral-400"> (0 poin)</span> : null}
            </p>
          ))}
        </div>
      )}
    </article>
  );
};

const SurveyPhotoFindings: React.FC<SurveyPhotoFindingsProps> = ({ photos, deductions, renderThumb, className = '' }) => {
  const reduceMotion = useReducedMotion();
  if (photos.length === 0) return null;
  const sorted = [...photos].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  return (
    <section className={`space-y-2 ${className}`} aria-label="Temuan per foto">
      <p className="text-xs font-bold text-neutral-900 dark:text-neutral-100">Temuan per foto</p>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {sorted.map((p, i) => (
          <motion.div
            key={p.slot}
            initial={reduceMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0.01 : 0.24, ease: EASE, delay: reduceMotion ? 0 : i * 0.035 }}
          >
            <PhotoFinding photo={p} deductions={deductions.filter((d) => d.slot === p.slot)} thumb={renderThumb?.(p)} />
          </motion.div>
        ))}
      </div>
    </section>
  );
};

export default SurveyPhotoFindings;
