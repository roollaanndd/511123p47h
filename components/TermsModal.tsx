// components/TermsModal.tsx — Terms & Conditions acceptance modal.
//
// Shown once per AGENT user after sign-in. Requires explicit acceptance before
// proceeding to the Agent portal and withdrawing commissions.
// Acceptance is recorded both in Supabase (sp_tnc_records + sp_users) and
// locally (localStorage) so subsequent visits don't re-show the modal.

import React, { useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import { Language } from '../types';

interface Props {
  onAccept: () => Promise<string | null>;
  onDone: () => void;
  lang?: Language;
}

const TERMS_POINTS = {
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
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      aria-modal="true"
      role="dialog"
      aria-labelledby="sp-terms-modal-title"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-950/65 backdrop-blur-sm"
        onClick={onDone}
      />

      {/* Modal */}
      <div className="relative w-full max-w-2xl bg-white dark:bg-slate-900 rounded-[24px] shadow-2xl border border-slate-200/80 dark:border-white/10 flex flex-col max-h-[85dvh] overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <ShieldCheck size={20} strokeWidth={1.85} />
            </div>
            <div>
              <h2 id="sp-terms-modal-title" className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                {isEn ? 'Agent Terms & Conditions' : 'Syarat & Ketentuan Agen'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn ? 'SurePath Partner Compliance Agreement' : 'Persetujuan Kepatuhan Mitra SurePath'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDone}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
            aria-label={isEn ? 'Close' : 'Tutup'}
          >
            <X size={18} strokeWidth={1.85} />
          </button>
        </div>

        <div className="overflow-y-auto px-6 py-5 space-y-4 text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
          <p className="font-semibold text-slate-900 dark:text-white">
            {isEn
              ? 'By operating as a SurePath partner agent, you agree to the following terms:'
              : 'Dengan bergabung dan beraktivitas sebagai agen mitra SurePath, Anda menyetujui ketentuan berikut:'}
          </p>
          <ul className="space-y-2.5 list-disc pl-5">
            {points.map((point, idx) => (
              <li key={idx}>{point}</li>
            ))}
          </ul>
          <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
            {isEn
              ? 'By clicking "Accept & Continue", you confirm your acceptance of these Terms & Conditions and our Privacy Policy.'
              : 'Dengan mengklik "Terima & Lanjut", Anda menyatakan menyetujui Syarat & Ketentuan serta Kebijakan Privasi SurePath.'}
          </p>
        </div>

        <div className="px-6 py-4 border-t border-slate-200/70 dark:border-white/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/70 dark:bg-slate-950/40">
          <label htmlFor="tc-accept" className="flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              id="tc-accept"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 accent-emerald-600"
            />
            <span>
              {isEn
                ? 'I have read and agree to the Terms & Conditions'
                : 'Saya telah membaca dan menyetujui Syarat & Ketentuan'}
            </span>
          </label>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onDone}
              disabled={submitting}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {isEn ? 'Close' : 'Tutup'}
            </button>
            <button
              type="button"
              onClick={handleAccept}
              disabled={!checked || submitting}
              className="px-5 py-2 rounded-xl text-xs font-black text-white bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-[0.98]"
            >
              {submitting
                ? (isEn ? 'Processing…' : 'Memproses…')
                : (isEn ? 'Accept & Continue' : 'Terima & Lanjut')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
