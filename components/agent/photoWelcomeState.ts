// Status layar sambutan berfoto Apps Mitra (v2.73.0), dipisah dari komponennya
// supaya tur setelah masuk bisa membacanya tanpa ikut memuat foto dan CSS.
import { needsOnboarding } from '../onboardingState';

export const PHOTO_WELCOME_KEY = 'SP_AGENT_PHOTO_WELCOME';

export const hasSeenPhotoWelcome = (): boolean => {
  try { return localStorage.getItem(PHOTO_WELCOME_KEY) === '1'; } catch { return true; }
};

export const markPhotoWelcomeSeen = (): void => {
  try { localStorage.setItem(PHOTO_WELCOME_KEY, '1'); } catch { /* mode privat: tampil lagi nanti */ }
};

/** Tautan masuk, konfirmasi email atau reset sandi: langsung ke formulir. */
const AUTH_LINK = /(?:^|[?#&])(?:access_token|refresh_token|token_hash|code|error|error_code|type|reset)=/;

/**
 * Hanya untuk HP yang belum pernah dipakai mitra. Yang pernah menyelesaikan
 * pengenalan, punya sesi tersimpan, datang dari tautan email, atau membuka di
 * layar lebar langsung melihat formulir masuk seperti sebelumnya.
 */
export function shouldShowPhotoWelcome(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  if (!window.matchMedia('(max-width: 899px)').matches) return false;
  if (AUTH_LINK.test(window.location.search) || AUTH_LINK.test(window.location.hash)) return false;
  if (hasSeenPhotoWelcome() || !needsOnboarding('AGENT')) return false;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return false;
    }
  } catch { return false; }
  return true;
}
