import React from 'react';
import { CalendarDays } from 'lucide-react';
import { termSchedule } from '../../supabase/functions/_shared/policyTerm';

/**
 * v2.55.0 — ringkasan periode polis yang sama di portal asuransi dan portal
 * B2B: tanggal mulai → berakhir, lama pertanggungan, status berjalan, dan
 * (untuk multi-tahun) nilai pertanggungan per tahun. Tampilan saja; tanggal
 * selalu dihitung server.
 */

const iso = (v?: string | null): string | null => {
  if (!v) return null;
  const s = String(v).slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

export function formatPeriodDay(v: string, lang: 'ID' | 'EN' = 'ID'): string {
  const d = new Date(`${v}T00:00:00`);
  if (Number.isNaN(d.getTime())) return v;
  return d.toLocaleDateString(lang === 'EN' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Lama pertanggungan dalam bulan dari dua tanggal (dibulatkan ke bulan terdekat). */
export function periodMonths(start: string, end: string): number {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  return Math.max(0, (ey - sy) * 12 + (em - sm) + (ed - sd >= 15 ? 1 : ed - sd <= -15 ? -1 : 0));
}

export function periodLengthLabel(months: number, lang: 'ID' | 'EN' = 'ID'): string {
  if (months > 0 && months % 12 === 0) {
    const y = months / 12;
    return lang === 'EN' ? `${y} year${y > 1 ? 's' : ''}` : `${y} tahun`;
  }
  return lang === 'EN' ? `${months} months` : `${months} bulan`;
}

type Phase = { key: 'upcoming' | 'active' | 'ended'; label: string; cls: string };

export function periodPhase(start: string, end: string, lang: 'ID' | 'EN' = 'ID', now: Date = new Date()): Phase {
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  const dayMs = 86_400_000;
  const diff = (a: string, b: string) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / dayMs);
  if (today < start) {
    const n = diff(start, today);
    return { key: 'upcoming', label: lang === 'EN' ? `Starts in ${n} day${n > 1 ? 's' : ''}` : `Mulai ${n} hari lagi`, cls: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300' };
  }
  if (today >= end) {
    return { key: 'ended', label: lang === 'EN' ? 'Ended' : 'Sudah berakhir', cls: 'bg-neutral-100 text-neutral-600 dark:bg-white/10 dark:text-neutral-300' };
  }
  const n = diff(end, today);
  return { key: 'active', label: lang === 'EN' ? `Active, ${n} days left` : `Berlaku, sisa ${n} hari`, cls: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' };
}

interface Props {
  start?: string | null;
  end?: string | null;
  /** Nilai pertanggungan tahun pertama, untuk jadwal multi-tahun. */
  sumInsured?: number | null;
  /** Tampilkan jadwal per tahun untuk polis multi-tahun (TSI turun 10%/thn). */
  showSchedule?: boolean;
  formatMoney?: (n: number) => string;
  lang?: 'ID' | 'EN';
  /** compact = satu baris untuk daftar/tabel. */
  variant?: 'compact' | 'full';
  className?: string;
}

const PolicyPeriodSummary: React.FC<Props> = ({
  start, end, sumInsured, showSchedule = true, formatMoney, lang = 'ID', variant = 'full', className = '',
}) => {
  const s = iso(start);
  const e = iso(end);
  if (!s || !e) {
    return <span className={`text-xs text-neutral-500 dark:text-neutral-400 ${className}`}>{lang === 'EN' ? 'Period not set' : 'Periode belum tercatat'}</span>;
  }
  const months = periodMonths(s, e);
  const years = months % 12 === 0 ? months / 12 : 0;
  const multi = years > 1;
  const phase = periodPhase(s, e, lang);
  const lengthChip = (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-semibold ${multi ? 'bg-brand-50 text-brand-800 dark:bg-brand-500/15 dark:text-brand-200' : 'bg-neutral-100 text-neutral-700 dark:bg-white/10 dark:text-neutral-200'}`}>
      {periodLengthLabel(months, lang)}{multi ? (lang === 'EN' ? ' · multi-year' : ' · multi-tahun') : ''}
    </span>
  );

  if (variant === 'compact') {
    return (
      <span className={`inline-flex flex-col gap-1 ${className}`}>
        <span className="whitespace-nowrap tabular-nums text-xs text-neutral-800 dark:text-neutral-100">
          {formatPeriodDay(s, lang)} – {formatPeriodDay(e, lang)}
        </span>
        <span className="flex flex-wrap gap-1">{lengthChip}</span>
      </span>
    );
  }

  const schedule = multi && showSchedule && sumInsured && sumInsured > 0 ? termSchedule(s, years, sumInsured) : [];
  const money = formatMoney ?? ((n: number) => `Rp ${Math.round(n).toLocaleString('id-ID')}`);

  return (
    <div className={`rounded-xl border border-neutral-200 p-3 space-y-2 dark:border-white/10 ${className}`}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <CalendarDays size={16} strokeWidth={1.75} className="mt-0.5 shrink-0 text-neutral-500 dark:text-neutral-400" />
          <div className="min-w-0">
            <p className="text-xs text-neutral-500 dark:text-neutral-400">{lang === 'EN' ? 'Policy period' : 'Periode polis'}</p>
            <p className="text-sm font-semibold tabular-nums text-neutral-900 dark:text-white">
              {formatPeriodDay(s, lang)} – {formatPeriodDay(e, lang)}
            </p>
          </div>
        </div>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-2xs font-semibold ${phase.cls}`}>{phase.label}</span>
      </div>
      <div className="flex flex-wrap gap-1">{lengthChip}</div>
      {schedule.length > 0 && (
        <ul className="divide-y divide-neutral-100 rounded-lg bg-neutral-50 text-xs dark:divide-white/10 dark:bg-white/5">
          {schedule.map(row => (
            <li key={row.year} className="flex items-center justify-between gap-3 px-2.5 py-1.5">
              <span className="text-neutral-600 dark:text-neutral-300">
                <strong className="font-semibold text-neutral-900 dark:text-white">{lang === 'EN' ? `Year ${row.year}` : `Tahun ${row.year}`}</strong>
                {' · '}<span className="tabular-nums">{formatPeriodDay(row.start, lang)} – {formatPeriodDay(row.end, lang)}</span>
              </span>
              <span className="tabular-nums font-semibold text-neutral-900 dark:text-white">{money(row.sumInsured)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default PolicyPeriodSummary;
