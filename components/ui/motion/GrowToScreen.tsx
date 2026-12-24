// GrowToScreen — lembar yang tumbuh dari titik sentuh hingga memenuhi layar
// (gaya Gojek/Pluang saat membuka layanan). Tutup dengan Esc, tombol, atau klik latar.
import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { X } from 'lucide-react';
import { useCalm } from './useReducedMotionSafe';

export interface GrowOrigin { x: number; y: number }

export interface GrowToScreenProps {
  open: boolean;
  onClose: () => void;
  /** Titik asal animasi (koordinat viewport), mis. dari event klik. */
  origin?: GrowOrigin;
  title?: string;
  children: React.ReactNode;
  className?: string;
}

/** Ambil titik tengah elemen pemicu sebagai origin. */
export function originFromElement(el: Element | null): GrowOrigin | undefined {
  if (!el) return undefined;
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

export const GrowToScreen: React.FC<GrowToScreenProps> = ({ open, onClose, origin, title, children, className = '' }) => {
  const calm = useCalm();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [open, onClose]);

  const cx = origin?.x ?? (typeof window !== 'undefined' ? window.innerWidth / 2 : 200);
  const cy = origin?.y ?? (typeof window !== 'undefined' ? window.innerHeight : 600);

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="grow"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          className={`fixed inset-0 z-[90] overflow-y-auto bg-white ${className}`}
          initial={calm ? { opacity: 0 } : { clipPath: `circle(0px at ${cx}px ${cy}px)` }}
          animate={calm ? { opacity: 1 } : { clipPath: `circle(150vmax at ${cx}px ${cy}px)` }}
          exit={calm ? { opacity: 0 } : { clipPath: `circle(0px at ${cx}px ${cy}px)` }}
          transition={{ duration: calm ? 0.12 : 0.42, ease: [0.22, 1, 0.36, 1] }}
        >
          {/* Kepala lengket: judul terlihat dan tombol tutup tidak menutupi isi. */}
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-white px-5 pb-3 pt-[calc(1rem+env(safe-area-inset-top,0px))]">
            <h2 className="min-w-0 text-lg font-bold leading-tight text-neutral-900">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-700 active:scale-90 transition-transform"
            >
              <X size={18} />
            </button>
          </div>
          {children}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};

export default GrowToScreen;
