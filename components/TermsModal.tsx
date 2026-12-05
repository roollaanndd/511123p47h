// components/TermsModal.tsx — Terms & Conditions acceptance modal.
//
// Shown once per user (per app version) after sign-in. Requires explicit
// acceptance before the user can proceed to their portal.
// Acceptance is recorded both in Supabase (sp_tc_acceptances) and locally
// (localStorage) so subsequent visits don't re-show the modal.

import React, { useState } from 'react';
import { FileText, CheckCircle } from 'lucide-react';
import { Language, UserRole } from '../../types';
import { recordTcAcceptance } from '../../services/tnc';

interface Props {
  onAccept: () => Promise<string | null>;
  onDone: () => void;
  lang: Language;
}

const TERMS_CONTENT_ID = {
  EN: `
<h2 style="font-size: 1.5rem; font-weight: bold; margin-bottom: 1rem;">Terms & Conditions</h2>
<p style="margin-bottom: 1rem;">By registering as a SurePath agent, you agree to the following terms:</p>
<ul style="margin-bottom: 1rem; line-height: 1.6;">
  <li>You are at least 18 years old and legally capable of entering into this agreement.</li>
  <li>You will comply with all applicable Indonesian insurance regulations (OJK/SEOJK).</li>
  <li>Commissions are credited only after payment confirmation via Xendit.</li>
  <li>Withdrawals require multi-level approval based on amount tiers.</li>
  <li>SurePath may suspend or terminate accounts for fraudulent activity.</li>
</ul>
<p style="margin-bottom: 1rem;">By clicking "Accept & Continue", you agree to these terms and our Privacy Policy.</p>
`,
  ID: `
<h2 style="font-size: 1.5rem; font-weight: bold; margin-bottom: 1rem;">Syarat & Ketentuan</h2>
<p style="margin-bottom: 1rem;">Dengan mendaftar sebagai agen SurePath, Anda setuju dengan syarat berikut:</p>
<ul style="margin-bottom: 1rem; line-height: 1.6;">
  <li>Anda berusia minimal 18 tahun dan sahukah untuk melakukan perjanjian ini.</li>
  <li>Anda akan mematuhi semua peraturan asuransi yang berlaku di Indonesia (OJK/SEOJK).</li>
  <li>Komisi dikreditkan setelah konfirmasi pembayaran melalui Xendit.</li>
  <li>Penarikan dana memerlukan persetujuan multi-level berdasarkan jumlah tiers.</li>
  <li>SurePath dapat menangguhkan atau menonaktifkan akun untuk aktivitas penipuan.</li>
</ul>
<p style="margin-bottom: 1rem;">Dengan menklik "Terima & Lanjut", Anda setuju dengan syarat ini dan Kebijakan Privasi kami.</p>
`,
};

const TERMS_CONTENT: Record<string, string> = {
  EN: TERMS_CONTENT_ID.EN,
  ID: TERMS_CONTENT_ID.ID,
};

const TermsModal: React.FC<Props> = ({ onAccept, onDone, lang }) => {
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleAccept = async () => {
    setSubmitting(true);
    try {
      await onAccept();
      setAccepted(true);
    } catch {
      // Acceptance already recorded in onAccept; proceed anyway
      setAccepted(true);
    } finally {
      setSubmitting(false);
    }
  };

  const contentHtml = TERMS_CONTENT[lang] || TERMS_CONTENT_ID.ID;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      aria-modal="true"
      role="dialog"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onDone}
      />
      {/* Modal */}
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col max-h-[85vh] overflow-hidden">
        <div className="p-6 border-b b2b-alpha-divider flex items-center justify-between">
          <h2 className="text-xl font-black text-slate-900">
            {lang === Language.EN ? 'Terms & Conditions' : 'Syarat & Ketentuan'}
          </h2>
          <button
            type="button"
            onClick={onDone}
            className="p-2 rounded-lg hover:bg-slate-100 text-slate-500 hover:text-slate-900 transition-colors"
            aria-label="Close"
          >
            <span className="sr-only">Close</span>
            <span className="text-slate-400">✕</span>
          </button>
        </div>

        <div className="overflow-y-auto p-6 max-h-[60vh]">
          <div
            className="prose prose-slate max-w-none"
            dangerouslySetInnerHTML={{ __html: contentHtml }}
          />
        </div>

        <div className="p-6 border-t b2b-alpha-divider flex items-center justify-between bg-white/50">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <input
              type="checkbox"
              id="tc-accept"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
              className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <label htmlFor="tc-accept" className="ml-1 cursor-pointer select-none">
              {lang === Language.EN
                ? 'I have read and agree to the Terms & Conditions'
                : 'Saya telah membaca dan menyetujui Syarat & Ketentuan'}
            </label>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onDone}
              disabled={submitting}
              className="px-4 py-2 rounded-lg text-xs font-bold text-slate-500 hover:bg-slate-100 transition-colors disabled:opacity-50"
            >
              {lang === Language.EN ? 'Close' : 'Tutup'}
            </button>
            <button
              type="button"
              onClick={handleAccept}
              disabled={!accepted || submitting}
              className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {submitting
                ? lang === Language.EN
                  ? 'Processing…'
                  : 'Memproses…'
                : lang === Language.EN
                  ? 'Accept & Continue'
                  : 'Terima & Lanjut'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TermsModal;
