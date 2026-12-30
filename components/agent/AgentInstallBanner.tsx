import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, X } from 'lucide-react';
import {
  usePwaInstall, promptInstall, isMobileView, isAndroid,
  isInstallOfferSnoozed, snoozeInstallOffer,
} from '../../services/pwaInstall';
import InstallAppSheet from '../shared/InstallAppSheet';

// ─── Ajakan pasang di layar masuk Apps Mitra (v2.70.0) ───────────────────────
//
// Sebelum versi ini, /agapps sengaja tidak menawarkan pasang sebelum login
// (lembar penuh menutupi formulir masuk), sementara skrip di agent.html memanggil
// preventDefault() pada `beforeinstallprompt`. Hasilnya: di layar masuk tidak ada
// ajakan apa pun, dan bilah mini Chrome sendiri juga ikut tertahan. Pengunjung
// mengira aplikasinya tidak bisa dipasang.
//
// Komponen ini mengisi celah itu tanpa menutupi formulir: kartu kecil di bawah
// layar (logo, nama aplikasi, satu tombol). Tombolnya menjalankan pemasangan
// asli bila browser sudah menyerahkan prompt; selain itu membuka panduan
// bergambar (iPhone, Android tanpa prompt). "Nanti" memakai tunda bersama 7 hari
// per versi dari services/pwaInstall.ts. Setelah login, ajakan pindah ke
// AgentInstallNudge dan kartu Beranda seperti sebelumnya.

interface Props {
  lang: string;
}

const AgentInstallBanner: React.FC<Props> = ({ lang }) => {
  const en = String(lang).toUpperCase() === 'EN';
  const t = (id: string, enStr: string) => (en ? enStr : id);
  const { installed, canPrompt, method } = usePwaInstall();
  const [visible, setVisible] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState(false);
  const shownRef = useRef(false);

  useEffect(() => {
    if (shownRef.current || installed || isInstallOfferSnoozed()) return;
    const mobile = isMobileView();
    // Ponsel: tawarkan bila ada jalan pasang yang jujur (prompt asli, panduan
    // iPhone, menu Chrome Android, atau pindah dari browser di dalam aplikasi).
    // Komputer: hanya bila ada prompt asli, karena ikon pasang di bilah
    // alamat sudah cukup jelas di sana.
    const offer = canPrompt
      || (mobile && (method === 'ios-safari' || method === 'ios-in-app' || (method === 'browser-menu' && isAndroid())));
    if (!offer) return;
    const id = window.setTimeout(() => {
      shownRef.current = true;
      setVisible(true);
    }, 1400);
    return () => window.clearTimeout(id);
  }, [installed, canPrompt, method]);

  if (installed || (!visible && !sheet)) return null;

  const dismiss = () => { snoozeInstallOffer(); setVisible(false); };

  const onInstall = async () => {
    if (canPrompt) {
      setBusy(true);
      const outcome = await promptInstall();
      setBusy(false);
      if (outcome !== 'unavailable') { setVisible(false); return; }
    }
    setSheet(true);
  };

  return createPortal(
    <>
      {visible && !sheet && (
        <div
          className="fixed inset-x-0 z-[9400] flex justify-center px-3 sm:justify-end sm:px-6"
          style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)' }}
          role="region"
          aria-label={t('Pasang aplikasi SurePath Mitra', 'Install the SurePath Mitra app')}
        >
          <div className="sp-luxe-banner sp-luxe-head w-full max-w-sm rounded-[1.4rem] border border-ds-border p-3 pr-2 shadow-[0_24px_48px_-20px_rgb(23_25_24_/_0.45)]">
            <div className="flex items-center gap-3">
              <div className="sp-luxe-logo flex h-12 w-12 shrink-0 items-center justify-center rounded-[0.9rem]">
                <img src="/logo-sm.png" alt="" className="h-8 w-auto object-contain" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold tracking-[0.04em] text-ds-green">SurePath Mitra</p>
                <p className="mt-0.5 text-sm font-bold leading-tight text-ds-ink">
                  {t('Pasang di HP, buka sekali ketuk', 'Install it, open in one tap')}
                </p>
              </div>
              <button
                type="button"
                onClick={onInstall}
                disabled={busy}
                className="flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 text-white px-3.5 py-2.5 text-[0.8125rem] font-bold active:scale-[0.97] transition-transform disabled:opacity-70"
              >
                <Download size={15} />
                {busy ? t('Memasang…', 'Installing…') : t('Pasang', 'Install')}
              </button>
              <button
                type="button"
                onClick={dismiss}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ds-ink3 hover:bg-ds-card2 hover:text-ds-ink active:scale-95 transition"
                aria-label={t('Nanti saja', 'Not now')}
              >
                <X size={15} />
              </button>
            </div>
          </div>
        </div>
      )}
      {sheet && (
        <InstallAppSheet
          lang={String(lang)}
          audience="agent"
          onClose={() => { setSheet(false); setVisible(false); snoozeInstallOffer(); }}
        />
      )}
    </>,
    document.body,
  );
};

export { AgentInstallBanner };
export default AgentInstallBanner;
