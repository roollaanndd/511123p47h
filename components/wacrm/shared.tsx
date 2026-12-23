import React from 'react';
import { BUCKET_LABEL, type DpdBucket } from '../../services/wacrmCollectionImport';
import type { DebtorStatus } from './demoData';

export const StatTile: React.FC<{ label: string; value: string; hint?: string; tone?: 'default' | 'warn' | 'danger' | 'good' }> = ({
  label, value, hint, tone = 'default',
}) => {
  const toneClass = tone === 'danger' ? 'text-ds-red' : tone === 'warn' ? 'text-ds-amber' : tone === 'good' ? 'text-ds-green' : 'text-ds-ink';
  return (
    <div className="rounded-2xl border border-ds-border bg-ds-card p-4 shadow-ds-card">
      <p className="text-xs font-semibold text-ds-ink3">{label}</p>
      <p className={`mt-1 text-xl font-extrabold tabular-nums ${toneClass}`}>{value}</p>
      {hint && <p className="mt-0.5 text-2xs text-ds-ink3">{hint}</p>}
    </div>
  );
};

const BUCKET_TONE: Record<DpdBucket, string> = {
  current: 'bg-ds-card2 text-ds-ink2 border-ds-border',
  b1_30: 'bg-ds-amber-lt text-ds-amber border-transparent',
  b31_60: 'bg-ds-amber-lt text-ds-amber border-transparent',
  b61_90: 'bg-ds-red-lt text-ds-red border-transparent',
  b90p: 'bg-ds-red-lt text-ds-red border-transparent',
};

export const BucketBadge: React.FC<{ bucket: DpdBucket }> = ({ bucket }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-2xs font-bold whitespace-nowrap ${BUCKET_TONE[bucket]}`}>
    {BUCKET_LABEL[bucket]}
  </span>
);

export const STATUS_LABEL: Record<DebtorStatus, string> = {
  open: 'Belum bayar',
  paid: 'Sudah bayar',
  promise: 'Janji bayar',
  optout: 'Minta berhenti',
  wrong_number: 'Salah nomor',
  relief: 'Minta keringanan',
};

const STATUS_TONE: Record<DebtorStatus, string> = {
  open: 'bg-ds-card2 text-ds-ink2',
  paid: 'bg-ds-green-tint text-ds-green',
  promise: 'bg-ds-blue-lt text-jade-700',
  optout: 'bg-ds-red-lt text-ds-red',
  wrong_number: 'bg-ds-red-lt text-ds-red',
  relief: 'bg-ds-amber-lt text-ds-amber',
};

export const StatusBadge: React.FC<{ status: DebtorStatus }> = ({ status }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-bold whitespace-nowrap ${STATUS_TONE[status]}`}>
    {STATUS_LABEL[status]}
  </span>
);

export const SectionTitle: React.FC<{ title: string; description?: string; action?: React.ReactNode }> = ({ title, description, action }) => (
  <div className="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h2 className="text-lg font-extrabold text-ds-ink">{title}</h2>
      {description && <p className="mt-0.5 text-sm text-ds-ink3 max-w-2xl">{description}</p>}
    </div>
    {action}
  </div>
);

/** Pratinjau gelembung WhatsApp: tampilan saja, tidak mengirim apa pun. */
export const WaPhonePreview: React.FC<{ sender: string; body: string; time?: string }> = ({ sender, body, time = '09.00' }) => (
  <div className="mx-auto w-full max-w-[300px] rounded-[2rem] border border-ds-border bg-ds-card p-2 shadow-ds-card">
    <div className="rounded-[1.6rem] overflow-hidden border border-ds-border">
      <div className="flex items-center gap-2 bg-brand-700 px-3 py-2.5">
        <div className="h-7 w-7 rounded-full bg-white/20 flex items-center justify-center text-2xs font-bold text-white">MF</div>
        <div className="min-w-0">
          <p className="truncate text-xs font-bold text-white">{sender}</p>
          <p className="text-2xs text-white/70">Akun bisnis resmi</p>
        </div>
      </div>
      <div className="min-h-[220px] bg-neutral-100 p-3">
        <div className="max-w-[92%] rounded-xl rounded-tl-sm bg-white px-3 py-2 shadow-sm">
          <p className="whitespace-pre-wrap break-words text-xs leading-relaxed text-neutral-800">{body}</p>
          <p className="mt-1 text-right text-2xs text-neutral-500">{time}</p>
        </div>
      </div>
    </div>
  </div>
);
