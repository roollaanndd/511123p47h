// Waktu tiap langkah di Catur. Pemanggil memberi `key` baru tiap giliran, jadi
// waktunya mulai penuh lagi. Berhenti saat aplikasi ditinggalkan atau dijeda.
import React, { useEffect, useRef, useState } from 'react';
import { CLOCKS, type Clock } from './progress';
import { Line } from './shared';

const LOW = 10;
const show = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

export const MoveClock: React.FC<{ seconds: Clock; /** Giliran pemilik jam ini. */ turn: boolean; running: boolean; onLow: () => void; onOut: () => void; onOpen: () => void }> = ({ seconds, turn, running, onLow, onOut, onOpen }) => {
  const [left, setLeft] = useState<number>(seconds);
  const calls = useRef({ onLow, onOut });
  useEffect(() => { calls.current = { onLow, onOut }; });
  useEffect(() => {
    if (!running || !turn || seconds === 0) return undefined;
    let last = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const step = document.hidden ? 0 : Math.min(1, (now - last) / 1000);
      last = now;
      setLeft(s => Math.max(0, s - step));
    }, 250);
    return () => window.clearInterval(timer);
  }, [running, turn, seconds]);
  const whole = Math.ceil(left);
  const low = turn && whole <= LOW;
  useEffect(() => { if (low && seconds > 0) calls.current.onLow(); }, [low, seconds]);
  useEffect(() => { if (turn && seconds > 0 && left <= 0) calls.current.onOut(); }, [turn, seconds, left]);

  if (seconds === 0) return <button type="button" className="agt-clock ag-press" aria-label="Tanpa waktu. Atur waktu tiap langkah" onClick={onOpen}><Line name="clock" /></button>;
  return (
    <button type="button" className="agt-clock ag-press" data-on={turn || undefined} data-low={low || undefined} aria-label={`Waktu ${show(turn ? whole : seconds)}. Atur waktu tiap langkah`} onClick={onOpen}>
      {show(turn ? whole : seconds)}
    </button>
  );
};

const NAMES: Record<Clock, string> = { 30: '30 detik', 60: '1 menit', 0: 'Tanpa waktu' };
export const ClockChoice: React.FC<{ value: Clock; onPick: (c: Clock) => void }> = ({ value, onPick }) => (
  <div className="agt-times" role="group" aria-label="Waktu tiap langkah">
    {CLOCKS.map(c => <button key={c} type="button" className="ag-press" aria-pressed={c === value} onClick={() => onPick(c)}>{NAMES[c]}</button>)}
  </div>
);
