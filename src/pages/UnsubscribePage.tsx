import React from 'react';
import { MailX, CheckCircle2, AlertCircle } from 'lucide-react';
import { Language } from '../../types';
import { Button } from '../../components/ui/Button';
import { callPublicGateway } from '../../services/db';

// Halaman berhenti berlangganan email kampanye (v2.31.0).
//
// Tautan di setiap email kampanye membawa ?token= (lihat
// supabase/functions/_shared/unsubscribe.ts). Halaman ini TIDAK langsung
// memproses saat dibuka: pemindai tautan di kotak masuk sering membuka semua
// tautan, jadi langganan baru berhenti setelah pengunjung memilih tombol.

interface Props {
  lang: Language;
  navigate: (path: string) => void;
}

type State = 'idle' | 'busy' | 'done' | 'error';

export function readUnsubscribeToken(search: string): string {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return (q.get('token') ?? '').trim();
}

const UnsubscribePage: React.FC<Props> = ({ lang, navigate }) => {
  const t = (en: string, id: string) => (lang === Language.EN ? en : id);
  const [token] = React.useState(() => (typeof window === 'undefined' ? '' : readUnsubscribeToken(window.location.search)));
  const [state, setState] = React.useState<State>('idle');
  const [message, setMessage] = React.useState('');
  const [masked, setMasked] = React.useState('');

  const confirm = async () => {
    setState('busy');
    const { data, error } = await callPublicGateway('email_unsubscribe', { token });
    if (error) {
      setMessage(error);
      setState('error');
      return;
    }
    setMasked(String((data as { email?: string } | undefined)?.email ?? ''));
    setState('done');
  };

  return (
    <main className="min-h-[100svh] bg-ds-card2 px-5 py-10 font-sora">
      <div className="mx-auto w-full max-w-xl space-y-5">
        <header className="space-y-2">
          <a href="/" className="inline-flex items-center gap-2" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
            <img src="/logo-sm.png" width={32} height={32} alt="SurePath" className="object-contain" />
            <span className="text-sm font-black text-ds-ink">SurePath</span>
          </a>
          <h1 className="text-2xl font-black text-ds-ink">{t('Stop announcement emails', 'Berhenti menerima email pengumuman')}</h1>
          <p className="text-sm leading-relaxed text-ds-ink2">
            {t(
              'You will no longer get announcements and offers by email. Emails about your policy, bills, sign-in codes and claims will still be sent, because you need them to use the service.',
              'Anda tidak akan menerima pengumuman dan penawaran lewat email lagi. Email tentang polis, tagihan, kode masuk, dan klaim tetap dikirim karena dibutuhkan untuk layanan Anda.',
            )}
          </p>
        </header>

        <section className="rounded-3xl border border-ds-border bg-ds-card p-5 space-y-4" aria-live="polite">
          {!token && (
            <p className="flex items-start gap-2 text-sm leading-relaxed text-ds-ink2">
              <AlertCircle size={18} className="mt-0.5 flex-shrink-0 text-amber-700" aria-hidden="true" />
              {t(
                'Open this page from the link at the bottom of a SurePath email, or email halo@myinsurepath.com and we will stop the emails for you.',
                'Buka halaman ini dari tautan di bagian bawah email SurePath, atau kirim email ke halo@myinsurepath.com dan kami hentikan untuk Anda.',
              )}
            </p>
          )}

          {token && state !== 'done' && (
            <>
              <p className="flex items-start gap-2 text-sm leading-relaxed text-ds-ink2">
                <MailX size={18} className="mt-0.5 flex-shrink-0 text-ds-green" aria-hidden="true" />
                {t('Choose the button below to confirm.', 'Pilih tombol di bawah untuk memastikan.')}
              </p>
              {state === 'error' && (
                <p role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-700">{message}</p>
              )}
              <Button type="button" variant="primary" fullWidth loading={state === 'busy'} disabled={state === 'busy'} onClick={() => void confirm()}>
                {t('Stop announcement emails', 'Berhenti berlangganan')}
              </Button>
            </>
          )}

          {state === 'done' && (
            <p className="flex items-start gap-2 text-sm leading-relaxed text-ds-ink">
              <CheckCircle2 size={18} className="mt-0.5 flex-shrink-0 text-ds-green" aria-hidden="true" />
              {masked
                ? t(`Done. ${masked} will no longer get announcement emails.`, `Selesai. ${masked} tidak akan menerima email pengumuman lagi.`)
                : t('Done. You will no longer get announcement emails.', 'Selesai. Kamu tidak akan menerima email pengumuman lagi.')}
            </p>
          )}
        </section>

        <p className="text-xs leading-relaxed text-ds-ink2">
          {t('Changed your mind? Email halo@myinsurepath.com. ', 'Berubah pikiran? Kirim email ke halo@myinsurepath.com. ')}
          <a href="/privacy" className="font-bold underline text-ds-green" onClick={(e) => { e.preventDefault(); navigate('/privacy'); }}>
            {t('Privacy Policy', 'Kebijakan Privasi')}
          </a>
        </p>
      </div>
    </main>
  );
};

export default UnsubscribePage;
