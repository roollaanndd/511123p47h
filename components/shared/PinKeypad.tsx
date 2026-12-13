// PinKeypad — papan angka 3×4 untuk layar PIN (v2.25.0).
//
// Tombol besar ala aplikasi bank, jadi PIN bisa diisi dengan satu jempol tanpa
// keyboard HP menutupi separuh layar. Keyboard fisik tetap jalan lewat input
// tersembunyi di CodeDigits.
import React from 'react';
import { Delete } from 'lucide-react';

interface Props {
  onDigit: (digit: string) => void;
  onBackspace: () => void;
  disabled?: boolean;
  /** Tombol kiri bawah (mis. "Lupa PIN?"). Kosong = sel dibiarkan kosong. */
  extra?: React.ReactNode;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

const tap = () => {
  try { navigator.vibrate?.(8); } catch { /* tidak semua perangkat punya getar */ }
};

const keyCls =
  'ag-press h-14 rounded-2xl text-2xl font-bold text-ds-ink bg-ds-card2 border border-ds-border ' +
  'hover:bg-brand-50 hover:border-brand-200 dark:hover:bg-white/10 active:scale-95 ' +
  'transition-all duration-100 disabled:opacity-40 disabled:cursor-not-allowed ' +
  'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25';

const PinKeypad: React.FC<Props> = ({ onDigit, onBackspace, disabled = false, extra }) => (
  <div className="grid grid-cols-3 gap-2.5 select-none" role="group" aria-label="Papan angka">
    {KEYS.map(k => (
      <button
        key={k}
        type="button"
        disabled={disabled}
        onClick={() => { tap(); onDigit(k); }}
        className={keyCls}
      >
        {k}
      </button>
    ))}
    <div className="flex items-center justify-center">{extra}</div>
    <button
      type="button"
      disabled={disabled}
      onClick={() => { tap(); onDigit('0'); }}
      className={keyCls}
    >
      0
    </button>
    <button
      type="button"
      disabled={disabled}
      onClick={() => { tap(); onBackspace(); }}
      aria-label="Hapus satu angka"
      className="ag-press h-14 rounded-2xl flex items-center justify-center text-ds-ink3 hover:text-ds-ink hover:bg-ds-card2 active:scale-95 transition-all duration-100 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/25"
    >
      <Delete size={24} />
    </button>
  </div>
);

export default PinKeypad;
