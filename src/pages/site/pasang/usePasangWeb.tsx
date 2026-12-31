import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { trackEvent } from '../../../analytics';
import { COOKIE_CONSENT_EVENT, getCookieConsent } from '../../../../services/cookieConsent';
import { isAndroid, isInAppBrowser, isIos, isMobileView, promptInstall, usePwaInstall } from '../../../../services/pwaInstall';
import {
  bacaCatatan, bolehTerbukaSendiri, catatAjakan, dariMesinPencari, dimintaLewatAlamat,
  hitungHalaman, jalurPasang, PARAM_PASANG, perayap, tampilBilah,
} from '../../../../services/ajakanPasang';
import type { HasilPasang } from './LembarPasang';

/* Ajakan memasang SurePath Mitra di website: lembar yang terbuka sendiri, bilah
 * kecil di bawah, dan tombol Pasang di header. Lembarnya potongan terpisah yang
 * baru diunduh setelah halaman tenang, jadi tidak menahan tampilnya halaman. */

const muatLembar = () => import('./LembarPasang');
const LembarPasang = lazy(muatLembar);
const InstallAppSheet = lazy(() => import('../../../../components/shared/InstallAppSheet'));

const setelahTenang = (cb: () => void, jeda: number): (() => void) => {
  let id = 0;
  const mulai = () => { id = window.setTimeout(cb, jeda); };
  if (document.readyState === 'complete') mulai();
  else window.addEventListener('load', mulai, { once: true });
  return () => { window.clearTimeout(id); window.removeEventListener('load', mulai); };
};

const Bilah: React.FC<{ en: boolean; onPasang: () => void }> = ({ en, onPasang }) => {
  // Menyingkir saat halaman digulir ke bawah, kembali saat digulir ke atas.
  const [turun, setTurun] = useState(false);
  useEffect(() => {
    let lama = window.scrollY;
    const gulir = () => {
      const y = window.scrollY;
      if (Math.abs(y - lama) < 12) return;
      setTurun(y > lama && y > 120);
      lama = y;
    };
    window.addEventListener('scroll', gulir, { passive: true });
    document.documentElement.dataset.bilahPasang = '';
    return () => { window.removeEventListener('scroll', gulir); delete document.documentElement.dataset.bilahPasang; };
  }, []);
  useEffect(() => { document.documentElement.dataset.bilahPasang = turun ? 'turun' : 'tampil'; }, [turun]);
  return createPortal(
    <div className="sk-bilah" data-turun={turun ? 'ya' : 'tidak'} role="region" aria-label={en ? 'Install SurePath Apps' : 'Pasang SurePath Apps'}>
      <span className="sk-bilah__ikon"><img src="/logo-sm.png" alt="" width={28} height={33} /></span>
      <span className="sk-bilah__teks"><b>SurePath Apps</b><span>{en ? 'On your home screen' : 'Buka dari layar utama'}</span></span>
      <button type="button" className="sk-btn sk-btn--primary" onClick={onPasang} tabIndex={turun ? -1 : 0}>{en ? 'Install' : 'Pasang'}</button>
    </div>,
    document.body,
  );
};

/** `tahan`: ada pop-up lain di halaman ini, jadi lembarnya tidak terbuka sendiri. */
export function usePasangWeb(en: boolean, tahan = false) {
  const { installed, canPrompt, method } = usePwaInstall();
  const [hp] = useState(isMobileView);
  const [lembar, setLembar] = useState<null | 'awal' | 'panduan'>(null);
  const [lembarKomputer, setLembarKomputer] = useState(false);
  const [cookieDipilih, setCookieDipilih] = useState(() => getCookieConsent() !== null);
  const sudah = useRef(false);

  const jalur = useMemo(() => jalurPasang({
    ua: navigator.userAgent || '', ios: isIos(), android: isAndroid(), dalamAplikasi: isInAppBrowser(), bisaLangsung: canPrompt,
  }), [canPrompt]);
  const tampil = tampilBilah({ terpasang: installed, hp, jalur });

  useEffect(() => {
    const pilih = () => setCookieDipilih(true);
    window.addEventListener(COOKIE_CONSENT_EVENT, pilih);
    return () => window.removeEventListener(COOKIE_CONSENT_EVENT, pilih);
  }, []);

  // Lembarnya terbuka sendiri. Keputusannya diambil saat waktunya tiba, bukan
  // saat halaman dimuat, karena prompt browser bisa datang di antaranya.
  useEffect(() => {
    if (sudah.current || !tampil) return;
    const path = window.location.pathname;
    const diminta = dimintaLewatAlamat(window.location.search);
    const boleh = bolehTerbukaSendiri({
      terpasang: installed, hp, jalur, path, diminta,
      dariPencarian: dariMesinPencari(document.referrer),
      halamanKe: hitungHalaman(path),
      perayap: perayap(navigator.userAgent || ''),
      catatan: bacaCatatan(), now: Date.now(),
    });
    const unduh = setelahTenang(() => { void muatLembar(); }, 500);
    if (!boleh || tahan) return unduh;
    const buka = setelahTenang(() => {
      if (sudah.current) return;
      sudah.current = true;
      catatAjakan();
      if (diminta) {
        const u = new URL(window.location.href);
        u.searchParams.delete(PARAM_PASANG);
        window.history.replaceState(window.history.state, '', u.pathname + u.search + u.hash);
      }
      setLembar('awal');
    }, diminta ? 250 : 1400);
    return () => { unduh(); buka(); };
  }, [tampil, installed, hp, jalur, tahan]);

  const pasangLangsung = useCallback(async (): Promise<HasilPasang> => promptInstall(), []);

  /** Tombol Pasang di mana pun: langsung bila bisa, panduan yang tepat bila tidak. */
  const onInstall = useCallback(async (dari = 'tombol') => {
    sudah.current = true;
    trackEvent('install_app_click', { from: dari, method: jalur });
    if (canPrompt && await promptInstall() !== 'unavailable') return;
    if (hp && jalur !== 'lain') setLembar('panduan');
    else setLembarKomputer(true);
  }, [canPrompt, hp, jalur]);

  const node = (
    <>
      {tampil && !lembar && cookieDipilih && <Bilah en={en} onPasang={() => { void onInstall('bilah'); }} />}
      <Suspense fallback={null}>
        {lembar && <LembarPasang en={en} jalur={jalur} mulai={lembar} onTutup={() => setLembar(null)} onPasang={() => { trackEvent('install_app_click', { from: 'lembar', method: jalur }); return pasangLangsung(); }} />}
        {lembarKomputer && <InstallAppSheet lang={en ? 'EN' : 'ID'} audience="agent" onClose={() => setLembarKomputer(false)} />}
      </Suspense>
    </>
  );

  return { onInstall, node, /** Tidak ada yang bisa ditawarkan di sini. */ terpasang: installed || method === 'unsupported', diHp: tampil };
}
