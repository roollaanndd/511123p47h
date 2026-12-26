// Mencatat persetujuan Perjanjian Kemitraan dan mengarsipkan PDF-nya. Dipakai
// dua layar: gerbang perjanjian di dalam aplikasi (AgentAgreementGate) dan
// lembar sebelum order pertama (ready/OrderAgreementSheet), supaya aturannya satu.
import { useState } from 'react';
import { Language } from '../../types';
import { acceptAgreement, attachAgreementPdf, getMyAgreement, SpAgentAgreement } from '../../services/supabaseService';
import { generateAgreementPDF, buildAgreementPdfBlob } from '../../services/agreementPdf';
import { uploadAgentAgreementPdfBlob } from '../../services/supabaseService';

export const isKtpNumber = (v: string): boolean => /^[0-9]{16}$/.test(v);
export const isFullName = (v: string): boolean => v.trim().length >= 3;

export function useAgreementConsent({ agent, lang, onAccepted }: {
  agent: any;
  lang: Language;
  onAccepted: (a: SpAgentAgreement) => void;
}) {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<SpAgentAgreement | null>(null);
  const [archive, setArchive] = useState<'busy' | 'saved' | 'skipped'>('busy');

  const pdfFields = (rec: SpAgentAgreement) => ({
    agreementNo: rec.agreement_no,
    docVersion: rec.doc_version,
    fullName: rec.full_name,
    ktpNumber: rec.ktp_number,
    acceptedAt: rec.accepted_at,
    agentEmail: agent?.email,
    agentPhone: agent?.phone,
  });

  const accept = async (fullName: string, ktp: string): Promise<void> => {
    setSubmitting(true);
    setError(null);
    const { rec, error } = await acceptAgreement(fullName, ktp);
    setSubmitting(false);
    if (!rec) {
      // Surface a more specific message for known recoverable cases.
      let msg = t('Failed to record agreement. Please try again.', 'Gagal menyimpan persetujuan. Coba lagi.');
      if (error?.code === '23505') {
        // unique_violation — agent already accepted this doc version: lanjut masuk otomatis.
        const existing = await getMyAgreement().catch(() => null);
        if (existing) {
          onAccepted(existing);
          return;
        }
        msg = t(
          'You have already accepted this agreement version. Reload the app to continue.',
          'Anda telah menyetujui versi perjanjian ini. Muat ulang aplikasi untuk melanjutkan.'
        );
      } else if (error?.code === '42P01') {
        // undefined_table — migration has not been applied yet
        msg = t(
          'Agreement storage is not configured yet. Please contact support.',
          'Penyimpanan perjanjian belum dikonfigurasi. Silakan hubungi dukungan.'
        );
      } else if (error?.code === '23503') {
        // foreign_key_violation — agent_id not in sp_users
        msg = t(
          'Your profile is not fully set up yet. Please log out and log back in.',
          'Profil Anda belum siap. Silakan keluar dan masuk kembali.'
        );
      } else if (error?.code === 'NO_USER') {
        msg = t(
          'Session expired. Please log out and log back in.',
          'Sesi berakhir. Silakan keluar dan masuk kembali.'
        );
      } else {
        // Jangan tampilkan detail error teknis ke klien — bisa bocor struktur DB.
        msg = t('Failed to save agreement. Please try again.', 'Gagal menyimpan perjanjian. Coba lagi.');
      }
      setError(msg);
      return;
    }
    setDone(rec);

    // Arsip PDF perjanjian (audit 28 Okt 2026): sebelumnya PDF hanya dibuat
    // ulang di browser dan tidak pernah tersimpan server-side. Kini hasil PDF
    // diunggah ke bucket privat agent-docs dan path-nya didaftarkan pada baris
    // e-consent (pdf_bucket/pdf_path) + registry sp_documents, sehingga admin
    // memiliki salinan auditable. Kegagalan arsip tidak membatalkan persetujuan
    // — admin masih bisa membangun ulang PDF dari data e-consent.
    (async () => {
      try {
        const blob = await buildAgreementPdfBlob(pdfFields(rec));
        const agentId = agent?.id ?? rec.agent_id;
        const uploaded = await uploadAgentAgreementPdfBlob(blob, agentId, rec.agreement_no);
        if (!uploaded) { console.warn('[agreement] arsip PDF gagal diunggah'); setArchive('skipped'); return; }
        const base = import.meta.env.VITE_SUPABASE_URL ?? '';
        await attachAgreementPdf(rec.id, {
          bucket: 'agent-docs',
          path: uploaded.path,
          url: `${base}/storage/v1/object/agent-docs/${uploaded.path}`,
        });
        setArchive('saved');
      } catch (e) {
        console.warn('[agreement] arsip PDF gagal:', e);
        setArchive('skipped');
      }
    })();
  };

  const download = async (): Promise<void> => { if (done) await generateAgreementPDF(pdfFields(done)); };

  return { accept, submitting, error, setError, done, archive, download };
}
