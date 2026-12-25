import { useState } from 'react';
import { INSURER_HIDE_AMOUNTS_KEY } from '../../../services/opsInsurerSecurity';

/** Sembunyikan nominal saat layar dilihat orang lain; berlaku di semua menu selama sesi ini. */
export function useSamar(): [boolean, () => void] {
  const [samar, setSamar] = useState<boolean>(() => {
    try { return sessionStorage.getItem(INSURER_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });
  const ganti = () => setSamar((v) => {
    try { sessionStorage.setItem(INSURER_HIDE_AMOUNTS_KEY, v ? '0' : '1'); } catch { /* mode privat browser */ }
    return !v;
  });
  return [samar, ganti];
}
