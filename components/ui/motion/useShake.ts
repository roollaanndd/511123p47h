import '../../../src/styles/sp-motion.css';
// useShake — goyang elemen saat gagal (validasi, PIN salah). Pakai ref + trigger().
import { useCallback, useRef } from 'react';
import { useHaptic } from '../useHaptic';

export function useShake<T extends HTMLElement = HTMLElement>() {
  const ref = useRef<T | null>(null);
  const haptic = useHaptic();

  const shake = useCallback(() => {
    const el = ref.current;
    haptic.error();
    if (!el) return;
    el.classList.remove('sp-shake');
    // memaksa reflow agar animasi bisa diputar ulang beruntun
    void el.offsetWidth;
    el.classList.add('sp-shake');
    const done = () => { el.classList.remove('sp-shake'); el.removeEventListener('animationend', done); };
    el.addEventListener('animationend', done);
  }, [haptic]);

  return { ref, shake };
}
