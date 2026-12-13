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

// Gaya getar milik komponen ini sendiri, supaya sama di semua aplikasi
// (Nasabah, Mitra, Admin, B2B, Insurer) tanpa bergantung CSS aplikasi lain.
const SHAKE_CSS = `
@keyframes cd-shake {
  10%, 90% { transform: translateX(-1px); }
  20%, 80% { transform: translateX(3px); }
  30%, 50%, 70% { transform: translateX(-6px); }
  40%, 60% { transform: translateX(6px); }
}
.cd-shake { animation: cd-shake 0.38s cubic-bezier(0.36, 0.07, 0.19, 0.97) both; }
@media (prefers-reduced-motion: reduce) { .cd-shake { animation: none; } }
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
}

const TONES = {
  adaptive: {
    invalid: 'border-rose-400 bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300',
    active: 'border-brand-600 ring-4 ring-brand-500/15 bg-white text-ds-ink dark:bg-white/10',
    filled: 'border-brand-300 bg-white text-ds-ink dark:border-brand-400/40 dark:bg-white/10',
    empty: 'border-neutral-200 bg-neutral-50 text-ds-ink dark:border-white/10 dark:bg-white/5',
    caret: 'bg-brand-600',
  },
  login: {
    invalid: 'border-rose-400 bg-rose-50 text-rose-700',
    active: 'border-[#187038] ring-4 ring-[#187038]/15 bg-white text-neutral-900',
    filled: 'border-[#187038]/40 bg-white text-neutral-900',
    empty: 'border-neutral-200 bg-neutral-50 text-neutral-900',
    caret: 'bg-[#187038]',
  },
} as const;

const CodeDigits = forwardRef<CodeDigitsHandle, Props>(({
  value, onChange, onComplete, length = 6, masked = false, disabled = false,
  invalid = false, errorKey = 0, autoFocus = false, label, describedBy,
  oneTimeCode = false, id, tone = 'adaptive',
}, ref) => {
  const palette = TONES[tone];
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

  return (
    <div
      key={errorKey}
      className={`relative ${invalid && errorKey > 0 ? 'cd-shake' : ''}`}
      onClick={() => inputRef.current?.focus()}
    >
      <style>{SHAKE_CSS}</style>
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
        onChange={(e) => handle(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        className="absolute inset-0 w-full h-full opacity-0 cursor-text disabled:cursor-not-allowed"
        style={{ caretColor: 'transparent', fontSize: 16 }}
      />
      <div className="flex justify-center gap-2 sm:gap-2.5 pointer-events-none" aria-hidden>
        {Array.from({ length }).map((_, i) => {
          const ch = value[i];
          const filled = ch !== undefined;
          const active = focused && !disabled && i === activeIndex && value.length < length;
          const look = invalid ? palette.invalid : active ? palette.active : filled ? palette.filled : palette.empty;
          return (
            <span
              key={i}
              className={`relative flex flex-1 min-w-0 max-w-[3rem] items-center justify-center h-14 sm:h-[60px] rounded-2xl border-2 font-mono text-2xl font-black transition-all duration-150 ${look} ${disabled ? 'opacity-50' : ''}`}
            >
              {filled
                ? (masked
                  ? <span className="w-3 h-3 rounded-full bg-current" />
                  : ch)
                : active && <span className={`w-0.5 h-6 animate-pulse rounded-full ${palette.caret}`} />}
            </span>
          );
        })}
      </div>
    </div>
  );
});

CodeDigits.displayName = 'CodeDigits';

export default CodeDigits;
