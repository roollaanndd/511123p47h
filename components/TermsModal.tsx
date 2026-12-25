// components/TermsModal.tsx — Terms & Conditions acceptance modal.
//
// Shown once per AGENT user after sign-in. Requires explicit acceptance before
// proceeding to the Agent portal and withdrawing commissions.
// Acceptance is recorded both in Supabase (sp_tnc_records + sp_users) and
// locally (localStorage) so subsequent visits don't re-show the modal.

import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Language } from '../types';

interface Props {
  onAccept: () => Promise<string | null>;
  onDone: () => void;
  lang?: Language;
}

export const TERMS_POINTS = {
  EN: [
    'You are at least 18 years old and legally capable of entering into this agreement.',
    'You will comply with all applicable Indonesian insurance regulations (OJK / SEOJK).',
    'Commissions are credited only after verified payment confirmation via DOKU.',
    'Withdrawals require multi-level approval based on amount tiers.',
    'SurePath may suspend or terminate accounts for fraudulent or abusive activity.',
  ],
  ID: [
    'Anda berusia minimal 18 tahun dan cakap hukum untuk menyetujui perjanjian ini.',
    'Anda akan mematuhi seluruh peraturan perasuransian yang berlaku di Indonesia (OJK / SEOJK).',
    'Komisi dikreditkan setelah konfirmasi pembayaran terverifikasi melalui DOKU.',
    'Penarikan dana memerlukan persetujuan bertingkat (multi-level) sesuai batas nominal.',
    'SurePath berhak menangguhkan atau menonaktifkan akun apabila ditemukan indikasi kecurangan.',
  ],
} as const;

/** Kalimat di samping kotak centangnya; dipakai juga di pendaftaran mitra langkah 3. */
export const TERMS_TICK = {
  EN: 'I have read and agree to the Terms & Conditions',
  ID: 'Saya telah membaca dan menyetujui Syarat & Ketentuan',
} as const;

const TermsModal: React.FC<Props> = ({ onAccept, onDone, lang = Language.ID }) => {
  const [checked, setChecked] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const isEn = lang === Language.EN;
  const points = isEn ? TERMS_POINTS.EN : TERMS_POINTS.ID;

  const handleAccept = async () => {
    if (!checked || submitting) return;
    setSubmitting(true);
    try {
      await onAccept();
      onDone();
    } catch {
      onDone();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby="sp-terms-modal-title"
    >
      {/* Fail-closed backdrop — agents must accept T&C before entering the portal */}
      <div className="absolute inset-0 bg-white/60 dark:bg-slate-950/70 backdrop-blur-md" />

      {/* Modal */}
      <div className="relative w-full max-w-xl bg-white dark:bg-slate-900 rounded-t-[28px] sm:rounded-[28px] shadow-[0_-1px_0_rgba(0,0,0,0.04),0_24px_60px_-20px_rgba(28,28,28,0.2)] flex flex-col max-h-[92dvh] overflow-hidden">
        <div className="px-5 pt-6 pb-4 sm:px-6 flex items-center gap-3.5">
          <div className="w-12 h-12 shrink-0 rounded-2xl bg-brand-50 dark:bg-white/10 flex items-center justify-center text-brand-700 dark:text-brand-300">
            <ShieldCheck size={26} strokeWidth={1.85} />
          </div>
          <div>
            <h2 id="sp-terms-modal-title" className="text-xl font-bold text-slate-900 dark:text-white tracking-tight">
              {isEn ? 'Agent Terms & Conditions' : 'Syarat & Ketentuan Agen'}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {isEn ? 'SurePath Partner Compliance Agreement' : 'Persetujuan Kepatuhan Mitra SurePath'}
            </p>
          </div>
        </div>

        <div className="overflow-y-auto px-5 pb-5 sm:px-6 space-y-4 text-[0.9375rem] text-slate-700 dark:text-slate-200 leading-relaxed">
          <p className="font-semibold text-slate-900 dark:text-white">
            {isEn
              ? 'By operating as a SurePath partner agent, you agree to the following terms:'
              : 'Dengan bergabung dan beraktivitas sebagai agen mitra SurePath, Anda menyetujui ketentuan berikut:'}
          </p>
          <ol className="divide-y divide-slate-200/80 dark:divide-white/10">
            {points.map((point, idx) => (
              <li key={idx} className="flex gap-3.5 py-3 first:pt-0">
                <span aria-hidden="true" className="w-5 shrink-0 text-right font-bold tabular-nums text-brand-700 dark:text-brand-300">{idx + 1}</span>
                <span>{point}</span>
              </li>
            ))}
          </ol>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'By clicking "Agree & Continue", you confirm your acceptance of these Terms & Conditions and our Privacy Policy.'
              : 'Dengan mengklik "Setuju & Lanjutkan", Anda menyatakan menyetujui Syarat & Ketentuan serta Kebijakan Privasi SurePath.'}
          </p>
        </div>

        <div className="px-5 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:px-6 border-t border-slate-200/70 dark:border-white/10 flex flex-col gap-3">
          <label htmlFor="tc-accept" className="flex min-h-[48px] items-center gap-3 text-[0.9375rem] font-medium text-slate-800 dark:text-slate-100 cursor-pointer select-none">
            <input
              type="checkbox"
              id="tc-accept"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="h-6 w-6 shrink-0 accent-brand-700"
            />
            <span>
              {isEn ? TERMS_TICK.EN : TERMS_TICK.ID}
            </span>
          </label>
          <button
            type="button"
            onClick={handleAccept}
            disabled={!checked || submitting}
            className="min-h-[52px] w-full rounded-2xl px-5 text-base font-bold text-white bg-brand-700 hover:bg-brand-800 disabled:opacity-50 disabled:cursor-not-allowed transition active:scale-[0.98]"
          >
            {submitting
              ? (isEn ? 'Processing…' : 'Memproses…')
              : (isEn ? 'Agree & Continue' : 'Setuju & Lanjutkan')}
          </button>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
