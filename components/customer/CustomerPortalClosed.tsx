import React from 'react';
import { ArrowRight, ChevronRight, Link2, LogOut, Mail, MessageCircle, ShieldAlert, UserRound } from 'lucide-react';
import { Language } from '../../types';
import { surepathWhatsAppUrl } from '../../constants';
import { isNativeShell } from '../../services/appViewport';
import { Button } from '../ui/Button';
import { Mascot } from '../ui/Mascot';

// Pengganti portal nasabah selama ditutup sementara (services/customerPortal.ts).
// Tampil untuk siapa pun yang membuka /custapp: pengunjung yang belum masuk,
// aplikasi yang sudah terpasang di HP, dan akun nasabah yang masih masuk.

interface Props {
  lang?: Language;
  navigate: (path: string) => void;
  /** Akun yang sedang masuk, kalau ada. */
  currentUser?: { name?: string | null } | null;
  /** Portal milik akun ini bila bukan portal nasabah. */
  homePath?: string | null;
  onLogout?: () => void;
}

const EMAIL = 'halo@myinsurepath.com';

const CustomerPortalClosed: React.FC<Props> = ({ lang = Language.ID, navigate, currentUser = null, homePath = null, onLogout }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const native = isNativeShell();
  const ownsOtherPortal = !!homePath && homePath !== '/custapp';
  const firstName = String(currentUser?.name ?? '').trim().split(/\s+/)[0] ?? '';

  const waHref = surepathWhatsAppUrl(t(
    'Hello SurePath, I would like help with my insurance.',
    'Halo SurePath, saya ingin dibantu soal asuransi.',
  ));

  const go = (path: string) => (e: React.MouseEvent) => { e.preventDefault(); navigate(path); };

  const links: { path: string; label: string; Icon: typeof Mail }[] = [
    ...(!currentUser ? [{ path: '/agapps', label: t('Sign in as a partner', 'Masuk sebagai mitra'), Icon: UserRound }] : []),
    ...(!ownsOtherPortal ? [{ path: '/hapus-akun', label: t('Delete my account', 'Hapus akun saya'), Icon: ShieldAlert }] : []),
  ];

  return (
    <main className="min-h-[100svh] bg-ds-bg px-5 py-8 font-sora sm:py-12">
      <div className="mx-auto flex w-full max-w-md flex-col gap-5">
        <div className="flex items-center gap-2">
          <img src="/logo-sm.png" width={32} height={32} alt="" className="object-contain" />
          <span className="text-sm font-black text-ds-ink">SurePath</span>
        </div>

        <header className="flex flex-col items-center gap-4 pt-2 text-center">
          <Mascot pose="wave" size={128} shadow eager />
          <div className="space-y-2">
            {firstName && (
              <p className="text-sm font-bold text-ds-green">{t(`Hi ${firstName}`, `Halo ${firstName}`)}</p>
            )}
            <h1 className="text-2xl font-black leading-tight text-ds-ink">
              {t('The customer app is closed for now', 'Aplikasi nasabah ditutup sementara')}
            </h1>
            <p className="text-sm leading-relaxed text-ds-ink2">
              {t(
                'We are preparing it to come back. Until then you cannot register, sign in, or buy a policy here.',
                'Kami sedang menyiapkannya untuk hadir kembali. Selama itu, daftar, masuk, dan beli polis belum bisa di sini.',
              )}
            </p>
          </div>
        </header>

        {ownsOtherPortal && (
          <Button type="button" variant="primary" fullWidth onClick={() => navigate(homePath as string)} rightIcon={<ArrowRight size={16} />}>
            {t('Open your portal', 'Buka portal Anda')}
          </Button>
        )}

        <section className="space-y-3 rounded-3xl border border-ds-border bg-ds-card p-5 shadow-ds-sm">
          <h2 className="text-base font-black text-ds-ink">{t('Need insurance now?', 'Butuh asuransi sekarang?')}</h2>
          <p className="text-sm leading-relaxed text-ds-ink2">
            {t(
              'Our team can help you with the premium, a policy, or a claim.',
              'Tim kami bisa membantu soal premi, polis, atau klaim Anda.',
            )}
          </p>
          <div className="grid gap-2">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-ds-green px-5 text-sm font-bold text-ds-on-green transition-colors hover:bg-ds-green-dk focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green focus-visible:ring-offset-2"
              >
                <MessageCircle size={18} aria-hidden /> {t('Chat on WhatsApp', 'Chat lewat WhatsApp')}
              </a>
            )}
            <a
              href={`mailto:${EMAIL}`}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-ds-border bg-ds-card px-5 text-sm font-bold text-ds-ink transition-colors hover:bg-ds-card2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-green"
            >
              <Mail size={18} aria-hidden /> {EMAIL}
            </a>
          </div>
        </section>

        <section className="flex items-start gap-3 rounded-3xl border border-ds-border bg-ds-card2 p-5">
          <Link2 size={20} className="mt-0.5 shrink-0 text-ds-green" aria-hidden />
          <p className="text-sm leading-relaxed text-ds-ink2">
            <strong className="font-bold text-ds-ink">{t('Got a link from us or a partner?', 'Punya tautan dari kami atau mitra?')}</strong>{' '}
            {t(
              'Quote, approval, payment, and e-policy links still open as usual.',
              'Tautan penawaran, persetujuan, pembayaran, dan e-polis tetap bisa dibuka seperti biasa.',
            )}
          </p>
        </section>

        <nav aria-label={t('Other pages', 'Halaman lain')} className="overflow-hidden rounded-3xl border border-ds-border bg-ds-card">
          {links.map(({ path, label, Icon }) => (
            <a
              key={path}
              href={path}
              onClick={go(path)}
              className="flex min-h-[52px] items-center gap-3 border-b border-ds-border px-5 text-sm font-bold text-ds-ink transition-colors last:border-b-0 hover:bg-ds-card2"
            >
              <Icon size={18} className="shrink-0 text-ds-ink3" aria-hidden />
              <span className="flex-1">{label}</span>
              <ChevronRight size={16} className="shrink-0 text-ds-ink3" aria-hidden />
            </a>
          ))}
          {currentUser && onLogout && (
            <button
              type="button"
              onClick={onLogout}
              className="flex min-h-[52px] w-full items-center gap-3 px-5 text-left text-sm font-bold text-ds-ink transition-colors hover:bg-ds-card2"
            >
              <LogOut size={18} className="shrink-0 text-ds-ink3" aria-hidden />
              <span className="flex-1">{t('Sign out', 'Keluar')}</span>
            </button>
          )}
        </nav>

        {!native && (
          <p className="text-center text-xs text-ds-ink3">
            <a href="/" onClick={go('/')} className="inline-flex min-h-[44px] items-center underline underline-offset-4">
              {t('Back to the website', 'Kembali ke website')}
            </a>
          </p>
        )}
      </div>
    </main>
  );
};

export default CustomerPortalClosed;
