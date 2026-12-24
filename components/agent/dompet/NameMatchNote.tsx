import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import { matchHolderName, type NameMatch } from '../../../services/agentBankAccounts';

/** Pesan kecocokan nama rekening dengan nama akun. Tidak memblokir pencairan. */
export const NameMatchNote: React.FC<{ holder: string; profileName?: string; compact?: boolean }> = ({ holder, profileName, compact }) => {
  if (!profileName || !holder.trim()) return null;
  const m: NameMatch = matchHolderName(holder, profileName);
  if (m === 'match') {
    return compact ? null : (
      <p className="text-2xs font-semibold flex items-center gap-1" style={{ color: 'var(--spc-success)' }}>
        <CheckCircle2 size={11} /> Nama rekening sama dengan nama akun
      </p>
    );
  }
  if (m === 'unknown') return null;
  return (
    <p className="text-2xs text-ds-amber flex items-start gap-1 leading-relaxed">
      <AlertCircle size={11} className="mt-0.5 shrink-0" />
      <span>
        {m === 'partial' ? 'Nama rekening mirip, tapi tidak sama persis' : 'Nama rekening berbeda'} dengan nama akun ({profileName}).
        {' '}Pencairan tetap bisa diajukan, dan tim Keuangan akan mencocokkannya dengan foto buku tabungan.
      </span>
    </p>
  );
};
