import React from 'react';
import { Building2, CreditCard, Landmark } from 'lucide-react';
import {
  ONLINE_PAYMENT_DEFAULT,
  SUREPATH_DEFAULT_BANK,
  type QuotationPaymentMethod,
  type QuotationPaymentSelection,
} from '../../services/quotationPayment';
import { useOnlinePayment } from '../../hooks/useOnlinePayment';

interface Props {
  value: QuotationPaymentSelection;
  onChange: (next: QuotationPaymentSelection) => void;
  insurerName?: string;
  lang?: 'EN' | 'ID';
  compact?: boolean;
}

const OPTIONS: Array<{
  id: QuotationPaymentMethod;
  icon: React.FC<{ size?: number; className?: string }>;
  titleId: string;
  titleEn: string;
  subId: string;
  subEn: string;
}> = [
  {
    id: 'SUREPATH_BANK',
    icon: Landmark,
    titleId: 'Rek. SurePath',
    titleEn: 'SurePath Bank',
    subId: 'BCA 5730-807-807',
    subEn: 'BCA 5730-807-807',
  },
  {
    id: 'PAYMENT_GATEWAY',
    icon: CreditCard,
    titleId: 'Pembayaran online',
    titleEn: 'Online payment',
    subId: 'Tautan bayar resmi',
    subEn: 'Official payment link',
  },
  {
    id: 'INSURER_BANK',
    icon: Building2,
    titleId: 'Bank Asuransi',
    titleEn: 'Insurer Bank',
    subId: 'Transfer manual langsung',
    subEn: 'Direct insurer transfer',
  },
];

const QuotationPaymentSelector: React.FC<Props> = ({
  value,
  onChange,
  insurerName,
  lang = 'ID',
  compact = false,
}) => {
  const isEn = lang === 'EN';
  // Pilihan online hanya ditawarkan bila server mengaktifkannya.
  const onlinePayment = useOnlinePayment();
  const options = OPTIONS.filter((o) => o.id !== 'PAYMENT_GATEWAY' || onlinePayment);

  const handleSelectMethod = (method: QuotationPaymentMethod) => {
    if (method === 'INSURER_BANK') {
      onChange({
        ...value,
        method,
        bankName: value.method === 'INSURER_BANK' ? (value.bankName ?? '') : '',
        bankAccount: value.method === 'INSURER_BANK' ? (value.bankAccount ?? '') : '',
        bankAccountName:
          value.method === 'INSURER_BANK' && value.bankAccountName
            ? value.bankAccountName
            : (insurerName ?? ''),
      });
      return;
    }
    onChange({ method });
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/95 dark:bg-ds-card2 p-3 space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
          {isEn ? 'Payment Destination on PDF' : 'Tujuan Pembayaran di PDF'}
        </p>
        <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
          {value.method === 'SUREPATH_BANK'
            ? SUREPATH_DEFAULT_BANK.bankAccount
            : value.method === 'PAYMENT_GATEWAY'
              ? ONLINE_PAYMENT_DEFAULT.label
              : (insurerName || (isEn ? 'Insurer account' : 'Rekening asuransi'))}
        </span>
      </div>

      <div className={`grid ${options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'} ${compact ? 'gap-1.5' : 'gap-2'}`}>
        {options.map(opt => {
          const Icon = opt.icon;
          const active = value.method === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => handleSelectMethod(opt.id)}
              aria-pressed={active}
              className={`rounded-xl border p-2 text-left transition-all active:scale-[0.98] ${
                active
                  ? 'border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/50 ring-1 ring-emerald-500/30'
                  : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-slate-900/40 hover:border-emerald-400/60'
              }`}
            >
              <div className="flex items-start gap-1.5">
                <Icon
                  size={13}
                  className={active ? 'text-emerald-700 dark:text-emerald-400 shrink-0 mt-px' : 'text-slate-400 shrink-0 mt-px'}
                />
                {/* v2.18.4 — label boleh dua baris; dulu terpotong ("Rek. SurePa…"). */}
                <span className={`text-[11px] font-black leading-tight text-left line-clamp-2 break-words ${
                  active ? 'text-emerald-950 dark:text-white' : 'text-slate-700 dark:text-slate-200'
                }`}>
                  {isEn ? opt.titleEn : opt.titleId}
                </span>
              </div>
              <p className="text-[10px] leading-snug text-slate-500 dark:text-slate-400 mt-0.5 text-left line-clamp-2 break-words">
                {isEn ? opt.subEn : opt.subId}
              </p>
            </button>
          );
        })}
      </div>

      {value.method === 'INSURER_BANK' && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {isEn ? 'Insurer Bank' : 'Nama Bank Asuransi'}
            </label>
            <input
              type="text"
              value={value.bankName ?? ''}
              onChange={e => onChange({ ...value, bankName: e.target.value })}
              placeholder="Contoh: BANK MANDIRI"
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {isEn ? 'Account Number' : 'No. Rekening'}
            </label>
            <input
              type="text"
              value={value.bankAccount ?? ''}
              onChange={e => onChange({ ...value, bankAccount: e.target.value })}
              placeholder="Contoh: 123-00-0456789-0"
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-mono font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
              {isEn ? 'Account Holder' : 'Atas Nama'}
            </label>
            <input
              type="text"
              value={value.bankAccountName ?? ''}
              onChange={e => onChange({ ...value, bankAccountName: e.target.value })}
              placeholder={insurerName || 'PT Asuransi ...'}
              className="w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
            />
          </div>
        </div>
      )}
    </div>
  );
};

export default QuotationPaymentSelector;
