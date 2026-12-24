import React from 'react';
import { formatIDR, keepAmounts } from '../car-wizard/WizardUI';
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
  /** `md` = teks 14px dengan dasar hitung 12px, dipakai pembelian nasabah. */
  size?: 'sm' | 'md';
}> = ({ lines, total, totalLabel = 'Total bayar', className = '', size = 'sm' }) => {
  const md = size === 'md';
  const totalCls = `${md ? 'text-base' : 'text-[13px]'} text-neutral-900 dark:text-white`;
  return (
    <div className={`divide-y divide-neutral-100 dark:divide-white/10 ${md ? 'text-sm' : 'text-xs'} ${className}`}>
      {lines.map((line) => (
        <div key={line.key} className={`flex items-start justify-between gap-3 ${md ? 'py-2' : 'py-1.5'}`}>
          <div className="min-w-0">
            <p className={line.group === 'discount' ? 'text-brand-700 dark:text-brand-300 font-semibold' : 'text-neutral-600 dark:text-neutral-300'}>
              {line.label}
            </p>
            {line.note && <p className={md ? 'text-xs leading-normal text-neutral-500 dark:text-neutral-400' : 'text-[11px] leading-4 text-neutral-400'}>{keepAmounts(line.note)}</p>}
          </div>
          <span
            className={`shrink-0 whitespace-nowrap tabular-nums font-semibold ${
              line.group === 'discount' ? 'text-brand-700 dark:text-brand-300' : 'text-neutral-700 dark:text-neutral-200'
            }`}
          >
            {line.amount < 0 ? `− ${formatIDR(-line.amount)}` : line.amount === 0 ? 'Termasuk' : formatIDR(line.amount)}
          </span>
        </div>
      ))}
      {total !== undefined && (
        <div className={`flex items-center justify-between gap-3 pb-1 ${md ? 'pt-3' : 'pt-2.5'}`}>
          <span className={`${totalCls} font-bold`}>{totalLabel}</span>
          <span className={`${totalCls} whitespace-nowrap font-black tabular-nums`}>{formatIDR(total)}</span>
        </div>
      )}
    </div>
  );
};

export default PremiumLinesList;
