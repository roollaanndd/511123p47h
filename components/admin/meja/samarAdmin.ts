// Sembunyikan nominal saat layar dibagikan. Memakai kunci sesi yang sama dengan
// dashboard lama (adminSecurity.ts), jadi pilihannya terbawa ke angka bisnis.
import { useSyncExternalStore } from 'react';
import { ADMIN_HIDE_AMOUNTS_KEY } from '../../../services/adminSecurity';

const PERISTIWA = 'sp-admin-samar';
const baca = () => { try { return sessionStorage.getItem(ADMIN_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; } };
const langganan = (ubah: () => void) => { window.addEventListener(PERISTIWA, ubah); return () => window.removeEventListener(PERISTIWA, ubah); };

export function useSamarAdmin(): [boolean, () => void] {
  const samar = useSyncExternalStore(langganan, baca, () => false);
  const ganti = () => {
    try { sessionStorage.setItem(ADMIN_HIDE_AMOUNTS_KEY, baca() ? '0' : '1'); } catch { /* mode privat browser */ }
    window.dispatchEvent(new Event(PERISTIWA));
  };
  return [samar, ganti];
}
