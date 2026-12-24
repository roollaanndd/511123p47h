import React, { useEffect, useState } from 'react';
import { Cookie } from 'lucide-react';
import {
  COOKIE_SETTINGS_EVENT,
  getCookieConsent,
  setCookieConsent,
  type CookieConsent,
} from '../../services/cookieConsent';

// Banner persetujuan cookie. Muncul sekali sampai pengunjung memilih, dan
// muncul lagi saat tautan "Pengaturan Cookie" di footer dibuka. Dua tombol
// sama besar dan sama mudah dipilih: menolak tidak boleh lebih sulit daripada
// mengizinkan (tanpa dark pattern).

function isEnglish(): boolean {
  try { return localStorage.getItem('SUREPATH_LANG') === 'EN'; } catch { return false; }
}

const CookieConsentBanner: React.FC = () => {
  const [open, setOpen] = useState<boolean>(() => getCookieConsent() === null);
  const [en, setEn] = useState<boolean>(isEnglish);

  useEffect(() => {
    const reopen = () => { setEn(isEnglish()); setOpen(true); };
    window.addEventListener(COOKIE_SETTINGS_EVENT, reopen);
    return () => window.removeEventListener(COOKIE_SETTINGS_EVENT, reopen);
  }, []);

  if (!open) return null;

  const t = (id: string, enStr: string) => (en ? enStr : id);
  const choose = (value: CookieConsent) => { setCookieConsent(value); setOpen(false); };
  const current = getCookieConsent();

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-labelledby="sp-cookie-title"
      aria-describedby="sp-cookie-desc"
      className="fixed inset-x-3 bottom-3 sm:inset-x-auto sm:left-4 sm:bottom-4 sm:max-w-md z-[9990] rounded-2xl border border-ds-border bg-ds-card text-ds-ink shadow-2xl p-4"
      style={{ paddingBottom: 'calc(1rem + env(safe-area-inset-bottom, 0px))' }}
    >
      <div className="flex items-start gap-3">
        <Cookie size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-ds-green" />
        <div className="min-w-0">
          <p id="sp-cookie-title" className="text-sm font-bold">
            {t('Pilih soal cookie analitik', 'Choose about analytics cookies')}
          </p>
          <p id="sp-cookie-desc" className="mt-1 text-xs leading-relaxed text-ds-ink2">
            {t(
              'Kami ingin memakai Google Analytics untuk melihat halaman mana yang membantu dan mana yang membingungkan. Cookie ini baru dipasang kalau Anda mengizinkan. Cookie untuk login dan bahasa tetap jalan karena dibutuhkan aplikasi.',
              'We would like to use Google Analytics to see which pages help and which confuse. This cookie is only set if you allow it. Cookies for sign-in and language still run because the app needs them.',
            )}{' '}
            <a href="/cookie" className="font-semibold underline underline-offset-2 text-ds-ink">
              {t('Baca kebijakan cookie', 'Read the cookie policy')}
            </a>
          </p>
          {current && (
            <p className="mt-1 text-2xs text-ds-ink2">
              {t('Pilihan Anda sekarang: ', 'Your current choice: ')}
              <strong>{current === 'granted' ? t('diizinkan', 'allowed') : t('ditolak', 'declined')}</strong>
            </p>
          )}
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => choose('denied')}
          className="min-h-[44px] rounded-xl border border-ds-border bg-ds-card2 px-3 text-sm font-semibold text-ds-ink hover:border-ds-border-strong focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-green"
        >
          {t('Tolak', 'Decline')}
        </button>
        <button
          type="button"
          onClick={() => choose('granted')}
          className="min-h-[44px] rounded-xl bg-ds-green px-3 text-sm font-semibold text-ds-on-green hover:bg-ds-green-dk focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ds-green"
        >
          {t('Izinkan', 'Allow')}
        </button>
      </div>
    </div>
  );
};

export default CookieConsentBanner;
