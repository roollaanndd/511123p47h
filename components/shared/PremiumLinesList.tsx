import React from 'react';
import { formatIDR } from '../car-wizard/WizardUI';
import type { PremiumLine } from '../../services/premiumLines';

/**
 * v2.27.0 — rincian premi per baris. Setiap komponen (premi dasar, banjir,
 * huru-hara, bengkel resmi, biaya polis, materai, dst.) tampil sendiri,
 * tidak digabung, dan jumlah semua baris sama dengan total yang ditagih.
 */
export const PremiumLinesList: React.FC<{
  lines: PremiumLine[];
  total?: number;
  totalLabel?: string;
  className?: string;
}> = ({ lines, total, totalLabel = 'Total bayar', className = '' }) => (
  <div className={`divide-y divide-slate-100 dark:divide-white/10 text-xs ${className}`}>
    {lines.map((line) => (
      <div key={line.key} className="flex items-start justify-between gap-3 py-1.5">
        <div className="min-w-0">
          <p className={line.group === 'discount' ? 'text-brand-700 dark:text-brand-300 font-semibold' : 'text-slate-600 dark:text-slate-300'}>
            {line.label}
          </p>
          {line.note && <p className="text-[11px] leading-4 text-slate-400">{line.note}</p>}
        </div>
        <span
          className={`shrink-0 tabular-nums font-semibold ${
            line.group === 'discount' ? 'text-brand-700 dark:text-brand-300' : 'text-slate-700 dark:text-slate-200'
          }`}
        >
          {line.amount < 0 ? `− ${formatIDR(-line.amount)}` : line.amount === 0 ? 'Termasuk' : formatIDR(line.amount)}
        </span>
      </div>
    ))}
    {total !== undefined && (
      <div className="flex items-center justify-between gap-3 pt-2.5 pb-1">
        <span className="text-[13px] font-bold text-slate-900 dark:text-white">{totalLabel}</span>
        <span className="text-[13px] font-black tabular-nums text-slate-900 dark:text-white">{formatIDR(total)}</span>
      </div>
    )}
  </div>
);

export default PremiumLinesList;
