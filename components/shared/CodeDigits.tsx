// CodeDigits — kolom kode/PIN berbentuk kotak per digit (v2.25.0).
//
// Satu <input> asli menampung nilainya (tempel, isi otomatis kode SMS/email
// lewat autocomplete="one-time-code", keyboard fisik, pembaca layar), dan
// kotak-kotak di atasnya hanya tampilan. Jadi tidak ada fokus yang loncat
// antar-input yang mudah rusak di iOS.
//
// `onComplete` dipanggil sekali setiap kali panjang nilai menyentuh `length`,
// supaya layar induk bisa langsung memverifikasi tanpa tombol.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';

// Gaya milik komponen ini sendiri, supaya sama di semua aplikasi
// (Nasabah, Mitra, Admin, B2B, Insurer) tanpa bergantung CSS aplikasi lain.
// v2.25.1: getar salah, gelombang "memeriksa", dan kilau saat berhasil.
const MOTION_CSS = `
@keyframes cd-shake {
  10%, 90% { transform: translateX(-1px); }
  20%, 80% { transform: translateX(3px); }
  30%, 50%, 70% { transform: translateX(-6px); }
  40%, 60% { transform: translateX(6px); }
}
.cd-shake { animation: cd-shake 0.38s cubic-bezier(0.36, 0.07, 0.19, 0.97) both; }
@keyframes cd-wave {
  0%, 100% { transform: translateY(0); }
  40% { transform: translateY(-5px); }
}
.cd-wave { animation: cd-wave 0.9s cubic-bezier(0.45, 0, 0.55, 1) infinite; }
@keyframes cd-glint {
  from { transform: translateX(-120%) skewX(-18deg); }
  to { transform: translateX(220%) skewX(-18deg); }
}
.cd-glint { animation: cd-glint 0.7s cubic-bezier(0.16, 1, 0.3, 1) both; }
@media (prefers-reduced-motion: reduce) {
  .cd-shake, .cd-wave, .cd-glint { animation: none; }
}
`;

export interface CodeDigitsHandle {
  focus: () => void;
}

interface Props {
  value: string;
  onChange: (value: string) => void;
  onComplete?: (value: string) => void;
  length?: number;
  /** Tampilkan titik, bukan angka (PIN). */
  masked?: boolean;
  disabled?: boolean;
  /** Kotak merah + getar saat nilai terakhir salah. Ganti `errorKey` untuk getar ulang. */
  invalid?: boolean;
  errorKey?: number;
  /** Nilai sedang diperiksa server: kotak bergelombang pelan. */
  checking?: boolean;
  /** Nilai benar: kotak berubah hijau berurutan lalu berkilau. */
  success?: boolean;
  autoFocus?: boolean;
  /** Nama untuk pembaca layar, mis. "PIN 6 digit". */
  label: string;
  describedBy?: string;
  /** Kode sekali pakai: biarkan browser/HP mengisi otomatis dari pesan. */
  oneTimeCode?: boolean;
  id?: string;
  /**
   * 'adaptive' mengikuti tema terang/gelap aplikasi (portal Mitra).
   * 'login' selalu terang dengan aksen hijau halaman masuk (LoginSplitShell).
   */
  tone?: 'adaptive' | 'login';
  /** 'boxes' = kotak digit standar; 'dots' = 6 titik kaca ala Passcode iPhone. */
  variant?: 'boxes' | 'dots';
}

const TONES = {
  adaptive: {
    invalid: 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    success: 'border-emerald-500 bg-emerald-500 text-white dark:border-emerald-400 dark:bg-emerald-500',
    active: 'border-brand-600 ring-4 ring-brand-500/15 bg-white text-ds-ink dark:bg-white/10',
    filled: 'border-brand-300 bg-white text-ds-ink dark:border-brand-400/40 dark:bg-white/10',
    empty: 'border-neutral-200 bg-neutral-50 text-ds-ink dark:border-white/10 dark:bg-white/5',
    caret: 'bg-brand-600',
  },
  login: {
    invalid: 'border-rose-400 bg-rose-50 text-rose-700',
    success: 'border-[#187038] bg-[#187038] text-white',
    active: 'border-[#187038] ring-4 ring-[#187038]/15 bg-white text-neutral-900',
    filled: 'border-[#187038]/40 bg-white text-neutral-900',
    empty: 'border-neutral-200 bg-neutral-50 text-neutral-900',
    caret: 'bg-[#187038]',
  },
} as const;

const POP = { type: 'spring', stiffness: 520, damping: 26, mass: 0.6 } as const;

const CodeDigits = forwardRef<CodeDigitsHandle, Props>(({
  value, onChange, onComplete, length = 6, masked = false, disabled = false,
  invalid = false, errorKey = 0, checking = false, success = false, autoFocus = false,
  label, describedBy, oneTimeCode = false, id, tone = 'adaptive', variant = 'boxes',
}, ref) => {
  const palette = TONES[tone];
  const calm = Boolean(useReducedMotion());
  const inputRef = useRef<HTMLInputElement>(null);
  const [focused, setFocused] = useState(false);
  const lastCompleted = useRef<string | null>(null);

  useImperativeHandle(ref, () => ({ focus: () => inputRef.current?.focus() }), []);

  useEffect(() => {
    if (value.length < length) lastCompleted.current = null;
  }, [value, length]);

  useEffect(() => {
    if (autoFocus && !disabled) inputRef.current?.focus();
  }, [autoFocus, disabled]);

  const handle = (raw: string) => {
    const next = raw.replace(/\D/g, '').slice(0, length);
    onChange(next);
    if (next.length === length && lastCompleted.current !== next) {
      lastCompleted.current = next;
      onComplete?.(next);
    }
  };

  const activeIndex = Math.min(value.length, length - 1);
  const dim = disabled && !checking && !success;

  return (
    <div
      key={errorKey}
      className={`relative ${invalid && errorKey > 0 ? 'cd-shake' : ''}`}
      onClick={() => inputRef.current?.focus()}
    >
      <style>{MOTION_CSS}</style>
      <input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        autoComplete={oneTimeCode ? 'one-time-code' : 'off'}
        // Pengelola kata sandi jangan menawarkan isi PIN.
        data-1p-ignore
        data-lpignore="true"
        maxLength={length}
        value={value}
        disabled={disabled}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        aria-busy={checking || undefined}
        onChange={(e) => handle(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-text disabled:cursor-not-allowed"
        style={{ caretColor: 'transparent', fontSize: 16 }}
      />
      {variant === 'dots' && masked ? (
        <div className="flex items-center justify-center gap-4 py-3 pointer-events-none" aria-hidden>
          {Array.from({ length }).map((_, i) => {
            const filled = value[i] !== undefined;
            const dotCls = success
              ? 'bg-emerald-500 border-emerald-400 shadow-[0_0_16px_rgba(16,185,129,0.55)]'
              : invalid
                ? 'bg-rose-500 border-rose-400 shadow-[0_0_14px_rgba(244,63,94,0.45)]'
                : filled
                  ? 'bg-brand-700 dark:bg-brand-400 border-brand-600 dark:border-brand-300 shadow-[0_0_12px_rgba(24,112,56,0.35)]'
                  : 'bg-white/40 dark:bg-white/10 border-neutral-400/50 dark:border-white/30 backdrop-blur-md';
            return (
              <motion.span
                key={i}
                animate={calm ? undefined : {
                  scale: success ? [1, 1.35, 1.1] : filled ? [0.75, 1.22, 1] : 1,
                  y: success ? [0, -5, 0] : 0,
                }}
                transition={success
                  ? { duration: 0.42, delay: i * 0.045, ease: [0.16, 1, 0.3, 1] }
                  : POP}
                style={checking && !calm ? { animationDelay: `${i * 0.08}s` } : undefined}
                className={`block w-4 h-4 rounded-full border-2 transition-colors duration-200 ${dotCls} ${checking ? 'cd-wave' : ''} ${dim ? 'opacity-50' : ''}`}
              />
            );
          })}
        </div>
      ) : (
        // Kode email 8 angka (v2.52.1): kotak dan jarak sedikit lebih rapat
        // supaya tetap muat satu baris di layar HP sempit.
        <div className={`flex justify-center pointer-events-none ${length > 6 ? 'gap-1.5 sm:gap-2' : 'gap-2 sm:gap-2.5'}`} aria-hidden>
          {Array.from({ length }).map((_, i) => {
            const ch = value[i];
            const filled = ch !== undefined;
            const active = focused && !disabled && i === activeIndex && value.length < length;
            const look = success ? palette.success
              : invalid ? palette.invalid
              : active ? palette.active
              : filled ? palette.filled
              : palette.empty;
            return (
              <motion.span
                key={i}
                // Kotak sedikit terangkat saat terisi, memantul saat berhasil.
                animate={calm ? undefined : {
                  y: success ? [0, -6, 0] : filled && !invalid ? -1 : 0,
                  scale: success ? [1, 1.08, 1] : active ? 1.04 : 1,
                }}
                transition={success
                  ? { duration: 0.42, delay: i * 0.045, ease: [0.16, 1, 0.3, 1] }
                  : POP}
                style={checking && !calm ? { animationDelay: `${i * 0.08}s` } : undefined}
                className={`relative overflow-hidden flex flex-1 min-w-0 max-w-[3rem] items-center justify-center ${length > 6 ? 'h-12 sm:h-14 rounded-xl text-xl sm:text-2xl' : 'h-14 sm:h-[60px] rounded-2xl text-2xl'} border-2 font-mono font-black transition-colors duration-200 ${look} ${checking ? 'cd-wave' : ''} ${dim ? 'opacity-50' : ''}`}
              >
                <AnimatePresence mode="popLayout" initial={false}>
                  {filled ? (
                    <motion.span
                      key={masked ? `dot-${i}` : `ch-${i}-${ch}`}
                      initial={calm ? false : { scale: 0.3, opacity: 0, y: masked ? 0 : 8 }}
                      animate={{ scale: 1, opacity: 1, y: 0 }}
                      exit={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }}
                      transition={calm ? { duration: 0 } : POP}
                      className="flex items-center justify-center"
                    >
                      {masked ? <span className="block w-3 h-3 rounded-full bg-current" /> : ch}
                    </motion.span>
                  ) : active ? (
                    <motion.span
                      key={`caret-${i}`}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.12 }}
                      className={`block w-0.5 h-6 animate-pulse rounded-full ${palette.caret}`}
                    />
                  ) : null}
                </AnimatePresence>
                {success && !calm && (
                  <span
                    className="cd-glint pointer-events-none absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/50 to-transparent"
                    style={{ animationDelay: `${0.25 + i * 0.045}s` }}
                  />
                )}
              </motion.span>
            );
          })}
        </div>
      )}
    </div>
  );
});

CodeDigits.displayName = 'CodeDigits';

export default CodeDigits;
