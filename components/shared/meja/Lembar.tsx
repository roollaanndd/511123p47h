// Lembar — sheet putih di atas halaman yang hanya diburamkan, tidak digelapkan.
// HP: naik dari bawah. Layar lebar: di tengah, atau di sisi kanan (`sisi`).
import React, { useEffect, useRef } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ExternalLink, X } from 'lucide-react';
import { OverlayPortal } from '../../ui/OverlayPortal';
import { useMediaQuery, useSheetFocus } from '../nav';
import '../../../src/styles/meja.css';

let terkunci = 0;
/** Halaman di belakang tidak ikut bergulir selama ada lapisan terbuka. */
export function useKunciGulir(buka: boolean) {
  useEffect(() => {
    if (!buka) return;
    const akar = document.documentElement;
    if (terkunci++ === 0) akar.style.overflow = 'hidden';
    return () => { if (--terkunci === 0) akar.style.overflow = ''; };
  }, [buka]);
}

export interface LembarProps {
  buka: boolean;
  onTutup: () => void;
  judul: string;
  labelTutup: string;
  /** Panel tinggi di sisi kanan pada layar lebar. */
  sisi?: boolean;
  lapis?: 'sheet' | 'palette';
  atas?: React.ReactNode;
  kaki?: React.ReactNode;
  children: React.ReactNode;
}

const Lembar: React.FC<LembarProps> = ({ buka, onTutup, judul, labelTutup, sisi, lapis = 'sheet', atas, kaki, children }) => {
  const ref = useRef<HTMLDivElement>(null);
  const tenang = useReducedMotion();
  const lebar = useMediaQuery('(min-width: 700px)');
  useSheetFocus(buka, ref);
  useKunciGulir(buka);
  useEffect(() => {
    if (!buka) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onTutup(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [buka, onTutup]);

  const awal = tenang ? { opacity: 0 } : lebar ? (sisi ? { opacity: 0, x: 40 } : { opacity: 0, y: -14, scale: 0.98 }) : { y: '100%' };
  const akhir = tenang ? { opacity: 1 } : lebar ? { opacity: 1, x: 0, y: 0, scale: 1 } : { y: 0 };
  return (
    <OverlayPortal layer={lapis}>
      <AnimatePresence>
        {buka && (
          <div className="mj-lapis" key="lembar">
            <motion.div
              className="mj-tirai" aria-hidden="true" onClick={onTutup}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: tenang ? 0.01 : 0.2 }}
            />
            <motion.div
              ref={ref} className="mj-lembar" data-sisi={sisi || undefined} role="dialog" aria-modal="true" aria-label={judul}
              initial={awal} animate={akhir} exit={awal}
              transition={tenang ? { duration: 0.01 } : { type: 'spring', stiffness: 420, damping: 38, mass: 0.85 }}
            >
              <header>
                <h2>{judul}</h2>
                <button type="button" className="mj-bulat" data-polos onClick={onTutup} aria-label={labelTutup}><X size={20} aria-hidden /></button>
              </header>
              {atas}
              <div className="mj-lembar__isi">{children}</div>
              {kaki && <div className="mj-lembar__kaki">{kaki}</div>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </OverlayPortal>
  );
};

export default Lembar;

/** Satu foto sepenuh layar. */
export const FotoPenuh: React.FC<{ foto: { url: string; nama: string } | null; onTutup: () => void; labelTutup: string }> = ({ foto, onTutup, labelTutup }) => {
  const ref = useRef<HTMLDivElement>(null);
  useSheetFocus(!!foto, ref);
  useKunciGulir(!!foto);
  useEffect(() => {
    if (!foto) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onTutup(); } };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [foto, onTutup]);
  if (!foto) return null;
  return (
    <OverlayPortal>
      <div className="mj-lapis">
        <div ref={ref} className="mj-foto-penuh" role="dialog" aria-modal="true" aria-label={foto.nama}>
          <header>
            <span>{foto.nama}</span>
            <a className="mj-bulat" href={foto.url} target="_blank" rel="noopener noreferrer" aria-label={`${foto.nama}, ukuran asli`} title="Ukuran asli"><ExternalLink size={18} aria-hidden /></a>
            <button type="button" className="mj-bulat" onClick={onTutup} aria-label={labelTutup}><X size={20} aria-hidden /></button>
          </header>
          <img src={foto.url} alt={foto.nama} onClick={onTutup} />
        </div>
      </div>
    </OverlayPortal>
  );
};
