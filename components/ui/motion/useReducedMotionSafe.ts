import { useReducedMotion } from 'motion/react';

/** true bila pengguna meminta animasi dikurangi. Semua komponen motion menghormatinya. */
export function useCalm(): boolean {
  return Boolean(useReducedMotion());
}
