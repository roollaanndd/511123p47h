import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import type { TempatPopup } from '../../../services/popupIklan';
import '../../../src/styles/popup-iklan.css';

/* Rangka pop-up bergaya iklan (v2.110.0): satu kartu di tengah layar, adegan
 * bergerak di atas, satu kalimat dan satu tombol di bawah (di laptop berdampingan).
 *
 * Menutup sendiri setelah `detik`; hitungannya terlihat di tombol tutup. Bisa
 * ditutup lebih dulu lewat tombol itu, area di luar kartu, atau Escape. Hitungan
 * berhenti selama kartunya disorot, ditahan, atau tabnya tidak terlihat, dan
 * berhenti seterusnya begitu Tab dipakai (WCAG 2.2.1).
 *
 * Kapan pop-up tampil diatur di services/popupIklan.ts. */

export type CaraTutup = 'otomatis' | 'tombol' | 'luar' | 'escape' | 'aksi';

const LANGKAH = 100;
const LINGKAR = 2 * Math.PI * 19;

const gerakDikurangi = (): boolean => {
  try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; }
};

export interface PopupIklanProps {
  /** Id judul di dalam adegan atau isinya, dibaca pembaca layar sebagai nama kartu. */
  judulId: string;
  detik: number;
  en: boolean;
  tempat: TempatPopup;
  adegan: React.ReactNode;
  /** Isi panel; `tutup` dipakai tombol di dalamnya. */
  children: (tutup: (sesudah?: () => void) => void) => React.ReactNode;
  onTutup: (cara: CaraTutup) => void;
}

const PopupIklan: React.FC<PopupIklanProps> = ({ judulId, detik, en, tempat, adegan, children, onTutup }) => {
  const [lewat, setLewat] = useState(0);
  const [pergi, setPergi] = useState(false);
  const [berhenti, setBerhenti] = useState(false);
  const kartu = useRef<HTMLDivElement>(null);
  const jeda = useRef({ sorot: false, tahan: false });
  const selesai = useRef(false);

  const tutup = useCallback((cara: CaraTutup, sesudah?: () => void) => {
    if (selesai.current) return;
    selesai.current = true;
    setPergi(true);
    window.setTimeout(() => { onTutup(cara); sesudah?.(); }, gerakDikurangi() ? 0 : 240);
  }, [onTutup]);

  // Hitungan mundur.
  useEffect(() => {
    if (berhenti || pergi) return;
    const id = window.setInterval(() => {
      if (jeda.current.sorot || jeda.current.tahan || document.visibilityState === 'hidden') return;
      setLewat(v => v + LANGKAH);
    }, LANGKAH);
    return () => window.clearInterval(id);
  }, [berhenti, pergi]);
  const habis = lewat >= detik * 1000;
  useEffect(() => { if (habis && !berhenti) tutup('otomatis'); }, [habis, berhenti, tutup]);

  // Fokus masuk ke kartu dan kembali ke tempat asalnya; halaman di belakang diam.
  useEffect(() => {
    const asal = document.activeElement as HTMLElement | null;
    kartu.current?.focus({ preventScroll: true });
    const akar = document.documentElement;
    const lama = akar.style.overflow;
    akar.style.overflow = 'hidden';
    const video = Array.from(document.querySelectorAll('video')).filter(v => !v.paused);
    video.forEach(v => v.pause());
    return () => {
      akar.style.overflow = lama;
      video.forEach(v => { v.play().catch(() => {}); });
      try { asal?.focus?.({ preventScroll: true }); } catch { /* elemennya sudah hilang */ }
    };
  }, []);

  useEffect(() => {
    const tekan = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); tutup('escape'); return; }
      if (e.key !== 'Tab' || !kartu.current) return;
      setBerhenti(true);
      const isi = Array.from(kartu.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'));
      if (!isi.length) return;
      const pertama = isi[0], akhir = isi[isi.length - 1];
      const di = document.activeElement;
      if (e.shiftKey && (di === pertama || di === kartu.current)) { e.preventDefault(); akhir.focus(); }
      else if (!e.shiftKey && (di === akhir || di === kartu.current || !kartu.current.contains(di))) { e.preventDefault(); pertama.focus(); }
    };
    window.addEventListener('keydown', tekan, true);
    return () => window.removeEventListener('keydown', tekan, true);
  }, [tutup]);

  const sisa = Math.max(1, Math.ceil(detik - lewat / 1000));
  const lepas = () => { jeda.current.tahan = false; };

  return createPortal(
    <div className={`pi-tirai pi-tirai--${tempat}${pergi ? ' is-pergi' : ''}`} onClick={e => { if (e.target === e.currentTarget) tutup('luar'); }}>
      <div
        ref={kartu} className="pi-kartu" role="dialog" aria-modal="true" aria-labelledby={judulId} aria-describedby={`${judulId}-info`} tabIndex={-1}
        onPointerEnter={e => { if (e.pointerType === 'mouse') jeda.current.sorot = true; }}
        onPointerLeave={() => { jeda.current.sorot = false; lepas(); }}
        onPointerDown={() => { jeda.current.tahan = true; }} onPointerUp={lepas} onPointerCancel={lepas}
      >
        <button type="button" className="pi-tutup" onClick={() => tutup('tombol')} aria-label={en ? 'Close' : 'Tutup'}>
          {!berhenti && <span className="pi-sisa" aria-hidden="true">{sisa}</span>}
          <span className="pi-silang">
            {!berhenti && (
              <svg viewBox="0 0 44 44" aria-hidden="true">
                <circle cx="22" cy="22" r="19" className="pi-rel" />
                <circle cx="22" cy="22" r="19" className="pi-isi" strokeDasharray={LINGKAR} strokeDashoffset={LINGKAR * Math.min(1, lewat / (detik * 1000))} />
              </svg>
            )}
            <X size={17} strokeWidth={2.4} aria-hidden="true" />
          </span>
        </button>
        <p id={`${judulId}-info`} className="pi-tersembunyi">
          {en ? `Closes by itself in ${detik} seconds. Press Tab to keep it open.` : `Menutup sendiri dalam ${detik} detik. Tekan Tab supaya tetap terbuka.`}
        </p>
        <div className="pi-adegan">{adegan}</div>
        <div className="pi-panel">{children(sesudah => tutup('aksi', sesudah))}</div>
      </div>
    </div>,
    document.body,
  );
};

export default PopupIklan;
