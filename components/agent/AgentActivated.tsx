// ─────────────────────────────────────────────────────────────────────────────
// Layar "akun aktif" untuk mitra baru (v2.38.0).
//
// Muncul sekali, tepat setelah operator memverifikasi mitra yang sebelumnya
// melihat status menunggu (aturannya di services/agentOnboardingChecklist.ts).
// Isinya: kode agen dengan tombol salin, tautan ajakan, dan dua langkah
// pertama. Animasi mengikuti `prefers-reduced-motion`.
// ─────────────────────────────────────────────────────────────────────────────

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check, Copy, ShieldCheck, Sparkles } from 'lucide-react';
import { Language } from '../../types';
import { referralLink } from '../../services/agentOnboardingChecklist';

const tx = (lang: Language, en: string, id: string) => (lang === Language.EN ? en : id);

export const AgentActivated: React.FC<{
  lang: Language;
  open: boolean;
  agentCode?: string | null;
  referralCode?: string | null;
  onClose: () => void;
  /** Langkah pertama: membuat penawaran untuk nasabah. */
  onStartQuote?: () => void;
}> = ({ lang, open, agentCode, referralCode, onClose, onStartQuote }) => {
  const reduce = useReducedMotion();
  const [copied, setCopied] = useState<'code' | 'link' | null>(null);
  const primaryRef = useRef<HTMLButtonElement>(null);
  const link = referralLink(referralCode ?? agentCode);

  useEffect(() => {
    if (!open) return;
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const copy = async (what: 'code' | 'link', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied(c => (c === what ? null : c)), 1800);
    } catch { /* clipboard diblokir: teks tetap terlihat untuk disalin manual */ }
  };

  const share = async () => {
    if (!link) return;
    const text = tx(lang, 'Get insured with me on SurePath', 'Lindungi diri bersama saya di SurePath');
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: 'SurePath', text, url: link }); return; } catch { /* dibatalkan */ }
    }
    void copy('link', link);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="sp-scrim fixed inset-0 z-[80] flex items-end justify-center bg-slate-950/60 p-4 sm:items-center"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-labelledby="agent-activated-title"
            data-testid="agent-activated"
            className="w-full max-w-sm rounded-3xl border border-ds-border bg-ds-card p-6 text-center shadow-2xl"
            initial={reduce ? false : { y: 32, scale: 0.96, opacity: 0 }}
            animate={{ y: 0, scale: 1, opacity: 1 }}
            exit={reduce ? { opacity: 0 } : { y: 24, opacity: 0 }}
            transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 320, damping: 26 }}
            onClick={e => e.stopPropagation()}
          >
            <motion.span
              aria-hidden="true"
              className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
              initial={reduce ? false : { scale: 0.4, rotate: -12 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 14, delay: 0.1 }}
            >
              <ShieldCheck size={32} />
            </motion.span>

            <h2 id="agent-activated-title" className="text-lg font-black text-ds-ink">
              {tx(lang, 'Your partner account is active', 'Akun mitra Anda sudah aktif')}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ds-ink2">
              {tx(lang,
                'You can now issue orders for customers and withdraw your commission.',
                'Sekarang Anda bisa menerbitkan order untuk nasabah dan menarik komisi.')}
            </p>

            {agentCode && (
              <div className="mt-5 rounded-2xl bg-slate-50 dark:bg-white/5 p-4">
                <p className="text-[11px] font-black uppercase tracking-widest text-ds-ink2">
                  {tx(lang, 'Your agent code', 'Kode agen Anda')}
                </p>
                <div className="mt-1 flex items-center justify-center gap-2">
                  <span className="font-mono text-xl font-black tracking-wider text-ds-ink">{agentCode}</span>
                  <button type="button" onClick={() => void copy('code', agentCode)}
                    aria-label={tx(lang, 'Copy agent code', 'Salin kode agen')}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-ds-ink2 hover:bg-ds-card">
                    {copied === 'code' ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-snug text-ds-ink2">
                  {tx(lang,
                    'Insurers only ever see this code on your orders, never your name or number.',
                    'Asuransi hanya melihat kode ini di order Anda, bukan nama atau nomor Anda.')}
                </p>
              </div>
            )}

            <ol className="mt-5 space-y-2 text-left">
              <li className="flex items-start gap-3 text-xs text-ds-ink">
                <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-[11px] font-black text-brand-700 dark:text-brand-300">1</span>
                <span>{tx(lang, 'Make your first quote for a customer.', 'Buat penawaran pertama untuk nasabah.')}</span>
              </li>
              <li className="flex items-start gap-3 text-xs text-ds-ink">
                <span aria-hidden="true" className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-700/10 text-[11px] font-black text-brand-700 dark:text-brand-300">2</span>
                <span>{tx(lang, 'Share your link so customers can buy with your code.', 'Bagikan tautan Anda supaya nasabah membeli dengan kode Anda.')}</span>
              </li>
            </ol>

            <div className="mt-6 space-y-2">
              {onStartQuote && (
                <button ref={primaryRef} type="button" onClick={() => { onStartQuote(); onClose(); }}
                  className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-700 text-white hover:bg-brand-800 dark:bg-brand-400 dark:text-slate-950 px-4 py-2.5 text-xs font-black">
                  <Sparkles size={14} aria-hidden="true" />
                  {tx(lang, 'Make a quote', 'Buat penawaran')}
                </button>
              )}
              {link && (
                <button type="button" onClick={() => void share()}
                  className="min-h-11 w-full rounded-xl border border-ds-border px-4 py-2.5 text-xs font-black text-ds-ink hover:bg-slate-50 dark:hover:bg-white/5">
                  {copied === 'link' ? tx(lang, 'Link copied', 'Tautan disalin') : tx(lang, 'Share my link', 'Bagikan tautan saya')}
                </button>
              )}
              <button ref={onStartQuote ? undefined : primaryRef} type="button" onClick={onClose}
                className="min-h-11 w-full rounded-xl px-4 py-2.5 text-xs font-bold text-ds-ink2 hover:text-ds-ink">
                {tx(lang, 'Later', 'Nanti saja')}
              </button>
            </div>
            <span className="sr-only" aria-live="polite">
              {copied === 'code' ? tx(lang, 'Agent code copied', 'Kode agen disalin') : copied === 'link' ? tx(lang, 'Link copied', 'Tautan disalin') : ''}
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AgentActivated;
