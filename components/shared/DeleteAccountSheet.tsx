import React from 'react';
import { X, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { Language } from '../../types';
import { Button } from '../ui/Button';
import { OverlayPortal } from '../ui/OverlayPortal';
import { forgetPartner } from '../agent/auth/partnerDevice';
import {
  DELETION_CONFIRM_WORD, requestAccountDeletion, type DeletionSource,
} from '../../services/accountDeletion';

// Hapus akun mandiri (v2.28.0). Dipakai di profil Nasabah, profil Mitra dan
// halaman web /hapus-akun. Apple 5.1.1(v) dan Google Play meminta jalan hapus
// akun dari dalam app; untuk layanan keuangan, pemrosesan boleh manual asal
// waktunya disebutkan dan data yang disimpan karena kewajiban hukum diungkapkan.
// Teks di bawah adalah pengungkapan itu, jadi ubah bersama docs/STORE_RELEASE.md.

export const DELETION_PROCESSING_DAYS = 30;

interface Props {
  role: 'CUSTOMER' | 'AGENT';
  lang?: Language;
  source?: DeletionSource;
  onClose: () => void;
  /** Dipanggil setelah permintaan diterima; pemanggil mengeluarkan pengguna. */
  onDeleted: () => void;
}

export default function DeleteAccountSheet({ role, lang = Language.ID, source = 'APP', onClose, onDeleted }: Props) {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [confirm, setConfirm] = React.useState('');
  const [reason, setReason] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [done, setDone] = React.useState(false);

  const ready = confirm.trim().toUpperCase() === DELETION_CONFIRM_WORD;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || loading) return;
    setError('');
    setLoading(true);
    const res = await requestAccountDeletion(confirm.trim(), reason.trim(), source);
    setLoading(false);
    if ('error' in res) { setError(res.error); return; }
    forgetPartner();
    setDone(true);
  };

  const input = 'w-full rounded-xl border border-ds-border bg-ds-card px-4 py-3 text-sm text-ds-ink focus:outline-none focus:ring-2 focus:ring-ds-green';

  return (
    <OverlayPortal>
    <div className="sp-scrim fixed inset-0 z-[2600] flex items-end sm:items-center justify-center bg-black/60 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
      <div className="relative w-full max-w-md max-h-[92svh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-ds-border bg-ds-card p-6 shadow-ds-md">
        {!done && (
          <button onClick={onClose} type="button" disabled={loading} className="absolute right-4 top-4 p-1 text-ds-ink3" aria-label={t('Close', 'Tutup')}>
            <X size={18} />
          </button>
        )}

        {done ? (
          <div className="space-y-4 text-center">
            <CheckCircle2 size={40} className="mx-auto text-ds-green" />
            <h2 id="delete-account-title" className="text-lg font-bold text-ds-ink">{t('Request received', 'Permintaan diterima')}</h2>
            <p className="text-sm text-ds-ink3">
              {t(
                `Your account is now deactivated. We will remove your personal data within ${DELETION_PROCESSING_DAYS} days.`,
                `Akun Anda sudah dinonaktifkan. Kami menghapus data pribadi Anda dalam ${DELETION_PROCESSING_DAYS} hari.`,
              )}
            </p>
            <Button variant="primary" fullWidth onClick={onDeleted}>{t('Sign out', 'Keluar')}</Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div className="flex items-center gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-ds-red-lt text-ds-red">
                <ShieldAlert size={20} />
              </span>
              <h2 id="delete-account-title" className="text-lg font-bold text-ds-ink">{t('Delete account', 'Hapus akun')}</h2>
            </div>

            <ul className="space-y-2 text-sm text-ds-ink2 list-disc pl-5">
              <li>{t('Your account is deactivated right away and you will be signed out.', 'Akun langsung dinonaktifkan dan Anda akan keluar.')}</li>
              <li>{t(
                `Within ${DELETION_PROCESSING_DAYS} days we remove your name, email, phone number, ID card number, address, photos and documents.`,
                `Dalam ${DELETION_PROCESSING_DAYS} hari kami menghapus nama, email, nomor telepon, NIK, alamat, foto dan dokumen Anda.`,
              )}</li>
              <li>{t(
                'Records of policies, claims, payments and commissions are kept as required by law, without details that identify you.',
                'Catatan polis, klaim, pembayaran dan komisi tetap disimpan sesuai kewajiban hukum, tanpa data yang mengenali Anda.',
              )}</li>
              <li>{t('Deleting your account does not cancel policies that were already issued.', 'Menghapus akun tidak membatalkan polis yang sudah terbit.')}</li>
              {role === 'AGENT' && (
                <li>{t(
                  'Any remaining commission balance is paid out before the account is deleted.',
                  'Sisa saldo komisi dicairkan lebih dulu sebelum akun dihapus.',
                )}</li>
              )}
            </ul>

            <label className="block text-sm text-ds-ink">
              {t('Reason (optional)', 'Alasan (opsional)')}
              <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} rows={2} className={`${input} mt-1.5 resize-none`} />
            </label>

            <label className="block text-sm text-ds-ink">
              {t(`Type ${DELETION_CONFIRM_WORD} to confirm`, `Ketik ${DELETION_CONFIRM_WORD} untuk mengonfirmasi`)}
              <input value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="off" autoCapitalize="characters" className={`${input} mt-1.5`} />
            </label>

            {error && <p role="alert" className="rounded-xl bg-ds-red-lt p-3 text-sm text-ds-red">{error}</p>}

            <div className="flex gap-3">
              <Button type="button" variant="secondary" fullWidth onClick={onClose} disabled={loading}>{t('Cancel', 'Batal')}</Button>
              <Button type="submit" variant="danger" fullWidth loading={loading} disabled={!ready}>{t('Delete my account', 'Hapus akun saya')}</Button>
            </div>
          </form>
        )}
      </div>
    </div>
    </OverlayPortal>
  );
}
