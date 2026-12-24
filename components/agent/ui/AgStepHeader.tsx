// Langkah alur jual (v2.76.0): satu rel dengan nama tiap langkah.
//
// Judul dan tombol mundur ada di bar atas (ui/focusBar). `inBar` = false hanya
// saat alurnya dirender tanpa bar itu; di situ judulnya tampil di sini.
import React from 'react';
import { useReducedMotion } from 'motion/react';
import { AgIcon } from './kit';

export interface AgStepHeaderProps {
  title: string;
  steps: string[];
  /** Indeks langkah aktif, mulai dari 0. */
  current: number;
  onBack: () => void;
  /** Langkah yang sudah selesai bisa diketuk untuk kembali ke sana. */
  onStepSelect?: (index: number) => void;
  note?: React.ReactNode;
  inBar?: boolean;
  en?: boolean;
}

const AgStepHeader: React.FC<AgStepHeaderProps> = ({ title, steps, current, onBack, onStepSelect, note, inBar = false, en = false }) => {
  const reduce = useReducedMotion();
  const word = en ? 'Step' : 'Langkah';
  return (
    <header className="ag-steps">
      {!inBar && (
        <div className="mb-3 flex items-center gap-3">
          <button type="button" onClick={onBack} aria-label={en ? 'Back' : 'Kembali'} className="ag-iconbtn ag-press shrink-0">
            <AgIcon name="back" size={20} strokeWidth={2.1} />
          </button>
          <h2 className="ag-title min-w-0 truncate">{title}</h2>
        </div>
      )}
      {/* Dibaca pembaca layar setiap kali langkah berganti. */}
      <p className="sr-only" role="status">{`${word} ${current + 1}/${steps.length}: ${steps[current] ?? ''}`}</p>
      <ol className="ag-steps__rail" data-still={reduce || undefined} style={{ ['--n' as string]: steps.length, ['--done' as string]: steps.length > 1 ? current / (steps.length - 1) : 0 }}>
        {steps.map((label, i) => {
          const state = i < current ? 'done' : i === current ? 'active' : 'todo';
          const dot = (
            <>
              <span className="ag-steps__dot" aria-hidden="true">{state === 'done' && <AgIcon name="check" size={11} strokeWidth={3.4} />}</span>
              <span className="ag-steps__label">{label}</span>
            </>
          );
          return (
            <li key={label} className="ag-steps__item" data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
              {state === 'done' && onStepSelect
                ? <button type="button" onClick={() => onStepSelect(i)} className="ag-steps__hit ag-press" title={en ? `Back to ${label}` : `Kembali ke ${label}`}>{dot}</button>
                : <span className="ag-steps__hit">{dot}</span>}
            </li>
          );
        })}
      </ol>
      {note && <p className="ag-steps__note">{note}</p>}
    </header>
  );
};

export default AgStepHeader;
