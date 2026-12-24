// Langkah alur jual (v2.80.0).
//
// Judul, tombol mundur, dan langkahnya ada di bar atas (ui/focusBar), jadi di
// sini tinggal satu kalimat petunjuk kalau langkahnya memang butuh. `inBar` =
// false hanya saat alurnya dirender tanpa bar itu; judul dan garisnya tampil di
// sini, dan langkah yang sudah selesai bisa diketuk.
import React from 'react';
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
  const word = en ? 'Step' : 'Langkah';
  return (
    <header className="ag-steps" data-bare={inBar && !note ? 'true' : undefined}>
      {/* Dibaca pembaca layar setiap kali langkah berganti. */}
      <p className="sr-only" role="status">{`${word} ${current + 1}/${steps.length}: ${steps[current] ?? ''}`}</p>
      {!inBar && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <button type="button" onClick={onBack} aria-label={en ? 'Back' : 'Kembali'} className="ag-iconbtn ag-press shrink-0">
              <AgIcon name="back" size={20} strokeWidth={2.1} />
            </button>
            <h2 className="ag-title min-w-0 truncate">{title}</h2>
          </div>
          <ol className="ag-steps__line">
            {steps.map((label, i) => {
              const state = i < current ? 'done' : i === current ? 'active' : 'todo';
              return (
                <li key={label} data-state={state} aria-current={state === 'active' ? 'step' : undefined}>
                  {state === 'done' && onStepSelect
                    ? <button type="button" onClick={() => onStepSelect(i)} aria-label={en ? `Back to ${label}` : `Kembali ke ${label}`} />
                    : <span className="sr-only">{label}</span>}
                </li>
              );
            })}
          </ol>
        </>
      )}
      {note && <p className="ag-steps__note">{note}</p>}
    </header>
  );
};

export default AgStepHeader;
