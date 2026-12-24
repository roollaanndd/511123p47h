// ─── useHaptic Hook ──────────────────────────────────────────────────────────
//
// Wraps navigator.vibrate with sensible defaults and a user-togglable
// disable flag (stored in localStorage as `sp_haptics_off`, set from
// Profil › Getar saat menekan in Apps Mitra).
//
// Usage:
//   const haptic = useHaptic();
//   haptic.tap();       // 10ms — light tap (button press, tab switch)
//   haptic.success();   // 20ms — success (payment confirmed, claim submitted)
//   haptic.error();     // [10,40,10] — error pattern (validation failed)
//   haptic.selection(); // 5ms — selection change (radio, segment)
//
// On iOS Safari there is no navigator.vibrate; iOS 18+ gets a system switch tick (see ./haptics).
// On Android Chrome (the primary SurePath platform), it works as expected.
//
// v2.41.0: the patterns, the off switch and the "already buzzed" clock live in
// ./haptics so the global tap listener (useTapHaptics) never vibrates twice
// for a press a component already handled.

import { useEffect } from 'react';
import { installTapHaptics, vibrate as vibrateCore, type HapticPattern } from './haptics';

export type { HapticPattern } from './haptics';

// Satu objek untuk semua pemakai: aman ditaruh di dependensi hook.
const HAPTIC = {
  tap: () => { vibrateCore('tap'); },
  selection: () => { vibrateCore('selection'); },
  success: () => { vibrateCore('success'); },
  warning: () => { vibrateCore('warning'); },
  error: () => { vibrateCore('error'); },
  raw: (pattern: HapticPattern) => { vibrateCore(pattern); },
};

export function useHaptic() {
  return HAPTIC;
}

/**
 * Getar ringan untuk setiap tombol, tab, menu dan pilihan yang ditekan selama
 * layar ini terpasang. Satu pendengar untuk seluruh dokumen; pasang sekali di
 * akar portal. Elemen bisa memilih keluar dengan `data-no-haptic` atau memilih
 * pola dengan `data-haptic="selection"`.
 */
export function useTapHaptics(enabled = true) {
  useEffect(() => (enabled ? installTapHaptics() : undefined), [enabled]);
}
