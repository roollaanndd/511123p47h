import React from 'react';
import { ShieldAlert, Mail } from 'lucide-react';
import { Language, UserRole } from '../../types';
import { RevampedPortalLoader as PortalLoader } from '../routes/RevampedPortalLoader';
import { Button } from '../../components/ui/Button';
import DeleteAccountSheet, { DELETION_PROCESSING_DAYS } from '../../components/shared/DeleteAccountSheet';
import { canSelfDelete } from '../../services/accountDeletion';
import { isCustomerPortalOpen } from '../../services/customerPortal';

const AuthGate = React.lazy(() => import('../../components/AuthGate'));

// Public account-deletion page (v2.28.0). Google Play asks for a web address
// where people can request deletion without reinstalling the app, and both
// stores want the steps, what is deleted, what is kept and for how long. The
// wording below is that disclosure: keep it in line with DeleteAccountSheet
// and docs/STORE_RELEASE.md.

interface Props {
  lang: Language;
  currentUser: { role?: string | null } | null;
  navigate: (path: string) => void;
  onLogout: () => void;
  onAuthSuccess: (user: any) => void;
  loginError?: string | null;
  onDismissLoginError?: () => void;
}

const DeleteAccountPage: React.FC<Props> = ({ lang, currentUser, navigate, onLogout, onAuthSuccess, loginError = null, onDismissLoginError }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [open, setOpen] = React.useState(false);
  const role = currentUser?.role ?? null;
  const selfService = !!currentUser && canSelfDelete(role);
  // Selama portal nasabah ditutup sementara, /custapp tidak punya formulir
  // masuk. Hak menghapus akun tidak boleh ikut tertutup, jadi formulirnya
  // dibuka di halaman ini, tanpa jalan mendaftar.
  const [signingIn, setSigningIn] = React.useState(false);
  const signInAsCustomer = () => (isCustomerPortalOpen() ? navigate('/custapp') : setSigningIn(true));

  if (signingIn && !currentUser) {
    return (
      <React.Suspense fallback={<PortalLoader lang={lang} />}>
        <AuthGate
          onAuthSuccess={onAuthSuccess}
          initialLang={lang}
          externalError={loginError}
          onDismissExternalError={onDismissLoginError}
          intendedRole={UserRole.CUSTOMER}
          signInOnly={{
            title: t('Sign in to delete your account', 'Masuk untuk menghapus akun'),
            subtitle: t('So we know which account to delete.', 'Supaya kami tahu akun mana yang dihapus.'),
            onBack: () => setSigningIn(false),
          }}
        />
      </React.Suspense>
    );
  }

  const deleted = [
    t('Name, email address and phone number', 'Nama, alamat email dan nomor telepon'),
    t('ID number (NIK) and address', 'NIK dan alamat'),
    t('Profile photo, ID photo and uploaded documents', 'Foto profil, foto KTP dan dokumen yang diunggah'),
    t('Sign-in details, PIN and notification settings', 'Data masuk, PIN dan pengaturan notifikasi'),
  ];
  const kept = [
    t('Policy, claim and payment records, without identifying details, as required by insurance and tax rules',
      'Catatan polis, klaim dan pembayaran, tanpa data yang mengenali Anda, sesuai kewajiban aturan asuransi dan pajak'),
    t('Commission and payout records for partners, for the same reason',
      'Catatan komisi dan pencairan untuk mitra, dengan alasan yang sama'),
  ];

  return (
    <main className="min-h-[100svh] bg-ds-card2 px-5 py-10 font-sora">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <header className="space-y-2">
          <a href="/" className="inline-flex items-center gap-2" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
            <img src="/logo-sm.png" width={32} height={32} alt="SurePath" className="object-contain" />
            <span className="text-sm font-black text-ds-ink">SurePath</span>
          </a>
          <h1 className="text-2xl font-black text-ds-ink">{t('Delete your SurePath account', 'Hapus akun SurePath')}</h1>
          <p className="text-sm leading-relaxed text-ds-ink2">
            {t(
              'Customers and partners can ask us to delete their account at any time, from the app or from this page.',
              'Nasabah dan mitra bisa meminta penghapusan akun kapan saja, dari aplikasi atau dari halaman ini.',
            )}
          </p>
        </header>

        <section className="rounded-3xl border border-ds-border bg-ds-card p-5 space-y-3">
          <h2 className="text-base font-black text-ds-ink">{t('How to request it', 'Cara meminta')}</h2>
          <ol className="list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-ds-ink2">
            <li>{t('Sign in to the SurePath app or website.', 'Masuk ke aplikasi atau website SurePath.')}</li>
            <li>{t('Open Profile and choose Delete account, or use the button on this page.', 'Buka Profil lalu pilih Hapus akun, atau pakai tombol di halaman ini.')}</li>
            <li>{t('Type HAPUS to confirm. Your account is switched off and you are signed out straight away.', 'Ketik HAPUS untuk konfirmasi. Akun Anda langsung dinonaktifkan dan Anda keluar.')}</li>
          </ol>
          <p className="text-sm leading-relaxed text-ds-ink2">
            {t(
              `We remove your personal data within ${DELETION_PROCESSING_DAYS} days. Partners with commission still to be paid out get it paid first.`,
              `Data pribadi Anda kami hapus dalam ${DELETION_PROCESSING_DAYS} hari. Untuk mitra yang masih punya komisi, komisinya dicairkan dulu.`,
            )}
          </p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-3xl border border-ds-border bg-ds-card p-5">
            <h2 className="text-sm font-black text-ds-ink">{t('What we delete', 'Yang dihapus')}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ds-ink2">
              {deleted.map((d) => <li key={d}>{d}</li>)}
            </ul>
          </div>
          <div className="rounded-3xl border border-ds-border bg-ds-card p-5">
            <h2 className="text-sm font-black text-ds-ink">{t('What we keep', 'Yang disimpan')}</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-relaxed text-ds-ink2">
              {kept.map((d) => <li key={d}>{d}</li>)}
            </ul>
            <p className="mt-2 text-xs leading-relaxed text-ds-ink3">
              {t('Deleting your account does not cancel a policy that has already been issued.', 'Menghapus akun tidak membatalkan polis yang sudah terbit.')}
            </p>
          </div>
        </section>

        <section className="rounded-3xl border border-ds-border bg-ds-card p-5 space-y-3">
          {selfService ? (
            <>
              <div className="flex items-start gap-3">
                <ShieldAlert size={20} className="mt-0.5 shrink-0 text-ds-red" />
                <p className="text-sm leading-relaxed text-ds-ink2">
                  {t('You are signed in. You can send the request now.', 'Kamu sedang masuk. Kamu bisa mengirim permintaan sekarang.')}
                </p>
              </div>
              <Button type="button" variant="danger" fullWidth onClick={() => setOpen(true)}>
                {t('Delete my account', 'Hapus akun saya')}
              </Button>
            </>
          ) : currentUser ? (
            <p className="text-sm leading-relaxed text-ds-ink2">
              {t(
                'Team, corporate and insurer accounts are closed by your SurePath administrator. Email us at the address below.',
                'Akun tim, korporat dan asuransi ditutup lewat admin SurePath. Kirim email ke alamat di bawah.',
              )}
            </p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button type="button" variant="secondary" fullWidth onClick={signInAsCustomer}>
                {t('Sign in as customer', 'Masuk sebagai nasabah')}
              </Button>
              <Button type="button" variant="secondary" fullWidth onClick={() => navigate('/agapps')}>
                {t('Sign in as partner', 'Masuk sebagai mitra')}
              </Button>
            </div>
          )}
          <p className="flex items-start gap-2 text-xs leading-relaxed text-ds-ink3">
            <Mail size={14} className="mt-0.5 shrink-0" />
            <span>
              {t(
                'Cannot sign in? Email halo@myinsurepath.com from the email address on your account and we will process it the same way.',
                'Tidak bisa masuk? Kirim email ke halo@myinsurepath.com dari alamat email akun Anda, dan kami proses dengan cara yang sama.',
              )}
            </span>
          </p>
        </section>

        <p className="text-center text-xs text-ds-ink3">
          <a href="/privacy" className="underline underline-offset-4" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }}>
            {t('Privacy policy', 'Kebijakan privasi')}
          </a>
        </p>
      </div>

      {open && selfService && (
        <DeleteAccountSheet
          role={role === 'AGENT' ? 'AGENT' : 'CUSTOMER'}
          lang={lang}
          source="WEB"
          onClose={() => setOpen(false)}
          onDeleted={() => { setOpen(false); onLogout(); }}
        />
      )}
    </main>
  );
};

export default DeleteAccountPage;
