// PurchaseTermsView.tsx — Syarat & Ketentuan Pembelian (teks dari
// supabase/functions/_shared/purchaseTerms.ts). Dipakai di halaman konfirmasi
// SPPA nasabah dan lembar atestasi agen. Ringkas saat tertutup; saat dibuka
// tampil sebagai area gulir supaya tombol persetujuan tetap dekat.

import React, { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChevronDown, FileText } from 'lucide-react';
import {
  PURCHASE_TERMS_DRAFT_NOTICE,
  PURCHASE_TERMS_SECTIONS,
  PURCHASE_TERMS_TITLE,
  PURCHASE_TERMS_VERSION,
} from '../../supabase/functions/_shared/purchaseTerms';

interface Props {
  /** Buka sejak awal (mis. di halaman khusus). */
  defaultOpen?: boolean;
  /** Dipanggil saat pengguna membuka teks (untuk menandai sudah dibaca). */
  onOpen?: () => void;
  className?: string;
}

const PurchaseTermsView: React.FC<Props> = ({ defaultOpen = false, onOpen, className = '' }) => {
  const reduce = useReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();

  const toggle = () => {
    setOpen((v) => {
      if (!v) onOpen?.();
      return !v;
    });
  };

  return (
    <div className={`rounded-2xl border border-neutral-200 bg-white dark:border-white/10 dark:bg-white/5 ${className}`}>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-controls={panelId}
        className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left"
      >
        <FileText size={18} className="shrink-0 text-brand-700 dark:text-brand-300" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-bold text-neutral-900 dark:text-white">{PURCHASE_TERMS_TITLE}</span>
          <span className="block text-2xs text-neutral-500 dark:text-neutral-400">
            Versi {PURCHASE_TERMS_VERSION} · {open ? 'Tutup' : 'Baca selengkapnya'}
          </span>
        </span>
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: reduce ? 0 : 0.2, ease: [0.22, 1, 0.36, 1] }}
          className="shrink-0 text-neutral-500"
          aria-hidden
        >
          <ChevronDown size={18} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="terms"
            initial={reduce ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduce ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div
              className="mx-4 mb-4 max-h-80 overflow-y-auto overscroll-contain rounded-xl bg-neutral-50 px-4 py-3 dark:bg-white/5"
              tabIndex={0}
              aria-label={PURCHASE_TERMS_TITLE}
            >
              <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-2xs font-bold text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
                {PURCHASE_TERMS_DRAFT_NOTICE}
              </p>
              {PURCHASE_TERMS_SECTIONS.map((section) => (
                <section key={section.id} className="mb-4 last:mb-0">
                  <h3 className="mb-1 text-xs font-bold text-neutral-900 dark:text-white">{section.heading}</h3>
                  {section.paragraphs.map((p, i) => (
                    <p key={i} className="mb-1.5 text-xs leading-relaxed text-neutral-600 dark:text-neutral-300">{p}</p>
                  ))}
                </section>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default PurchaseTermsView;
