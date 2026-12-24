import React from 'react';
import { formatIDR } from '../../src/i18n';
import { Mascot } from '../ui';

export const PageTransition: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="animate-pop-in w-full h-full">
    {children}
  </div>
);

export const SmartProcessingView = ({ label, sublabel }: { label: string, sublabel?: string }) => (
  <div role="status" className="flex min-h-[320px] flex-col items-center justify-center p-8 text-center">
    <Mascot pose="think" size={112} />
    <h3 className="mt-4 text-xl font-bold text-ds-ink">{label}</h3>
    <p className="mt-2 max-w-[280px] text-sm leading-normal text-ds-ink2">
      {sublabel || 'Tunggu sebentar, data sedang diproses.'}
    </p>
  </div>
);

export const Badge = ({ children }: { children?: React.ReactNode, color?: string }) => (
  <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200">
    {children}
  </span>
);

/** Jaga "Rp" dan angkanya tetap satu baris di tengah kalimat. */
export const keepAmounts = (text: string): string => text.replace(/Rp (?=\d)/g, 'Rp\u00a0');

export { formatIDR };
