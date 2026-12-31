import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { trackEvent } from '../../../src/analytics';
import { hitungHalaman } from '../../../services/ajakanPasang';
import { bacaPopup, catatPembukaan, catatPopup, layarSibuk, pernahMain, pilihPopup, type IdPopup, type TempatPopup } from '../../../services/popupIklan';
import type { CaraTutup } from './PopupIklan';

/* Menjalankan keputusan services/popupIklan.ts: pop-up dan gambarnya baru
 * diunduh setelah layarnya tenang, dan baru dibuka setelah semua gambarnya siap
 * serta tidak ada lembar lain. Gagal diunduh berarti tidak tampil dan tidak dicatat. */

const muat = {
  'tahun-baru': () => import('./PopupTahunBaru'),
  game: () => import('./PopupGame'),
};
const PopupTahunBaru = lazy(muat['tahun-baru']);
const PopupGame = lazy(muat.game);

const siapkanGambar = (src: string): Promise<void> => {
  const g = new Image();
  g.src = src;
  return g.decode();
};

const setelahTenang = (cb: () => void, jeda: number): (() => void) => {
  let id = 0;
  const mulai = () => { id = window.setTimeout(cb, jeda); };
  if (document.readyState === 'complete') mulai();
  else window.addEventListener('load', mulai, { once: true });
  return () => { window.clearTimeout(id); window.removeEventListener('load', mulai); };
};

export interface OpsiPopup {
  tempat: TempatPopup;
  en: boolean;
  /** Layarnya sudah jadi dan boleh ditutupi (di Apps Mitra: Beranda, tanpa lembar lain). */
  siap: boolean;
  onPasang?: () => void;
  /** Apps Mitra: membuka menu Game. */
  onMain?: () => void;
}

/** Alamat saat halamannya dibuka: pintu masuk Apps Mitra merapikan alamatnya sebelum Beranda tampil. */
const cariAwal = (): string => {
  try { return new URL(performance.getEntriesByType('navigation')[0].name).search; } catch { return window.location.search; }
};

export function rencanaPopup(tempat: TempatPopup): { id: IdPopup; diminta: boolean } | null {
  if (typeof window === 'undefined') return null;
  const catatan = bacaPopup();
  if (tempat === 'app') catatPembukaan();
  const rencana = pilihPopup({
    tempat, path: window.location.pathname, search: tempat === 'app' ? cariAwal() : window.location.search, referrer: document.referrer,
    halamanKe: tempat === 'web' ? hitungHalaman(window.location.pathname) : 1,
    ua: navigator.userAgent || '', otomatis: navigator.webdriver === true, catatan, sudahMain: pernahMain(), now: Date.now(),
  });
  // Adegan game diukur dengan cqw; browser yang belum mengenalnya (iOS 15) dilewati.
  if (rencana?.id === 'game' && window.CSS?.supports?.('width', '1cqw') === false) return null;
  return rencana;
}

/** `aktif` tetap true selama halaman ini, juga sesudah ditutup: ajakan lain menunggu pembukaan berikutnya. */
export function usePopupIklan(tempat: TempatPopup) {
  const [rencana] = useState(() => rencanaPopup(tempat));
  return { aktif: rencana !== null, rencana };
}

export const PemutarPopup: React.FC<OpsiPopup & { rencana: { id: IdPopup; diminta: boolean } }> = ({ rencana, tempat, en, siap, onPasang, onMain }) => {
  const [keadaan, setKeadaan] = useState<'tunggu' | 'buka' | 'selesai'>('tunggu');
  const { id, diminta } = rencana;

  useEffect(() => {
    if (!siap || keadaan !== 'tunggu') return;
    let batal = false;
    let ulang = 0;
    const buka = () => {
      if (batal) return;
      if (layarSibuk()) { ulang = window.setTimeout(buka, 1200); return; }
      if (!diminta) catatPopup(id, tempat);
      trackEvent('popup_iklan', { id, aksi: 'tampil', tempat });
      setKeadaan('buka');
    };
    const lepas = setelahTenang(() => {
      muat[id]()
        .then(m => Promise.all(m.GAMBAR.map(siapkanGambar)))
        .then(buka)
        .catch(() => { /* jaringan putus: coba lagi di pembukaan berikutnya */ });
    }, tempat === 'web' ? 900 : 700);
    return () => { batal = true; window.clearTimeout(ulang); lepas(); };
  }, [siap, keadaan, id, diminta, tempat]);

  const tutup = useCallback((cara: CaraTutup) => {
    trackEvent('popup_iklan', { id, aksi: cara, tempat });
    setKeadaan('selesai');
  }, [id, tempat]);

  if (keadaan !== 'buka') return null;
  return (
    <Suspense fallback={null}>
      {id === 'game'
        ? <PopupGame en={en} onMain={() => onMain?.()} onTutup={tutup} />
        : <PopupTahunBaru en={en} tempat={tempat} onPasang={onPasang} onTutup={tutup} />}
    </Suspense>
  );
};
