// Satu pilihan "sembunyikan angka" untuk Beranda dan Dompet (v2.77.0). Hanya
// pilihan tampilan yang disimpan di HP, bukan angkanya.
import { useCallback, useState } from 'react';

const HIDE_BALANCE_KEY = 'sp_agent_hide_balance';

export function useHideBalance(): [boolean, () => void] {
  const [hidden, setHidden] = useState<boolean>(() => {
    try { return localStorage.getItem(HIDE_BALANCE_KEY) === '1'; } catch { return false; }
  });
  const toggle = useCallback(() => {
    setHidden(prev => {
      const next = !prev;
      try { localStorage.setItem(HIDE_BALANCE_KEY, next ? '1' : '0'); } catch { /* mode privat */ }
      return next;
    });
  }, []);
  return [hidden, toggle];
}
