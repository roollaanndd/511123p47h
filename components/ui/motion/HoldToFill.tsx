// HoldToFill — tahan tombol sampai terisi penuh untuk aksi yang tidak boleh
// tersentuh tidak sengaja (tolak pengajuan, tarik saldo). Lepas sebelum penuh = batal.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Check } from 'lucide-react';
import { useHaptic } from '../useHaptic';
import { useCalm } from './useReducedMotionSafe';

export interface HoldToFillProps {
  label: string;
  doneLabel?: string;
  onComplete: () => void;
  /** Lama menahan (ms). */
  duration?: number;
  tone?: 'forest' | 'danger';
  disabled?: boolean;
  className?: string;
}

const TONE = {
  forest: { base: 'bg-[var(--sp-forest-tint)] text-[var(--sp-forest)]', fill: 'bg-[var(--sp-forest)]', ring: 'focus-visible:outline-[var(--sp-forest)]' },
  danger: { base: 'bg-rose-50 text-rose-700', fill: 'bg-rose-600', ring: 'focus-visible:outline-rose-600' },
} as const;

export const HoldToFill: React.FC<HoldToFillProps> = ({
  label, doneLabel = 'Selesai', onComplete, duration = 900, tone = 'forest', disabled, className = '',
}) => {
  const [progress, setProgress] = useState(0);
  const [done, setDone] = useState(false);
  const raf = useRef<number | null>(null);
  const start = useRef(0);
  const haptic = useHaptic();
  const calm = useCalm();
  const t = TONE[tone];
  const hold = calm ? Math.min(duration, 600) : duration;

  const stop = useCallback(() => {
    if (raf.current != null) cancelAnimationFrame(raf.current);
    raf.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const tick = useCallback((now: number) => {
    const p = Math.min(1, (now - start.current) / hold);
    setProgress(p);
    if (p >= 1) {
      raf.current = null;
      setDone(true);
      haptic.success();
      onComplete();
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }, [hold, haptic, onComplete]);

  const begin = () => {
    if (disabled || done) return;
    haptic.tap();
    start.current = performance.now();
    raf.current = requestAnimationFrame(tick);
  };

  const cancel = () => {
    if (done) return;
    stop();
    setProgress(0);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); begin(); }
  };
  const onKeyUp = (e: React.KeyboardEvent) => {
    if (e.key === ' ' || e.key === 'Enter') cancel();
  };

  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={begin}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onContextMenu={(e) => e.preventDefault()}
      aria-label={`${label} — tahan untuk konfirmasi`}
      className={`relative w-full select-none overflow-hidden rounded-2xl px-5 py-3.5 text-sm font-extrabold touch-none focus-visible:outline focus-visible:outline-2 disabled:opacity-50 ${t.base} ${t.ring} ${className}`}
    >
      <span
        aria-hidden
        className={`absolute inset-y-0 left-0 ${t.fill}`}
        style={{ width: `${progress * 100}%` }}
      />
      <span className="relative z-10 flex items-center justify-center gap-2" style={{ color: progress > 0.5 || done ? 'white' : undefined }}>
        {done ? <><Check size={16} /> {doneLabel}</> : <>{label}{!/^tahan/i.test(label) && <span className="whitespace-nowrap text-2xs font-semibold opacity-70">· tahan</span>}</>}
      </span>
    </button>
  );
};

export default HoldToFill;
