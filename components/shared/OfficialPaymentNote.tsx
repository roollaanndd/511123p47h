import React from 'react';
import { Info } from 'lucide-react';
import { OFFICIAL_INSTRUCTIONS, OFFICIAL_INSTRUCTIONS_TITLE } from '../../services/paymentService';

const EN = {
  title: 'Payment instructions are sent separately',
  customer: 'The SurePath team or your agent will send the official payment instructions. Do not transfer before you receive them.',
  agent: 'The SurePath team will send the official payment instructions for this order. Do not ask the customer to transfer before you receive them.',
};

/** Tampil di tempat tombol bayar selama pembayaran online belum aktif. */
const OfficialPaymentNote: React.FC<{ audience: 'customer' | 'agent'; english?: boolean; className?: string }> = ({
  audience, english = false, className = '',
}) => (
  <div role="note" className={`flex items-start gap-2.5 rounded-xl border border-neutral-200 bg-neutral-50 p-3.5 text-left dark:border-white/10 dark:bg-white/5 ${className}`}>
    <Info size={16} className="mt-0.5 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden />
    <div>
      <p className="text-sm font-semibold text-neutral-900 dark:text-white">{english ? EN.title : OFFICIAL_INSTRUCTIONS_TITLE}</p>
      <p className="mt-0.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">{english ? EN[audience] : OFFICIAL_INSTRUCTIONS[audience]}</p>
    </div>
  </div>
);

export default OfficialPaymentNote;
