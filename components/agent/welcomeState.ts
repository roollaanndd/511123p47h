// Kapan layar depan dan pengenalan Apps Mitra tampil. Dipisah dari komponennya
// supaya tur setelah masuk bisa membacanya tanpa ikut memuat gambar dan CSS.
import { needsOnboarding } from '../onboardingState';
import { heldSignup, readPartner } from './auth/partnerDevice';

export const WELCOME_SEEN_KEY = 'SP_AGENT_WELCOME_SEEN';

export const hasSeenWelcome = (): boolean => {
  try { return localStorage.getItem(WELCOME_SEEN_KEY) === '1'; } catch { return true; }
};

export const markWelcomeSeen = (): void => {
  try { localStorage.setItem(WELCOME_SEEN_KEY, '1'); } catch { /* mode privat: tampil lagi nanti */ }
};

/** Tautan masuk, konfirmasi email atau reset sandi: langsung ke formulir. */
const AUTH_LINK = /(?:^|[?#&])(?:access_token|refresh_token|token_hash|code|error|error_code|type|reset)=/;

/**
 * Layar depan berfoto (AgentCover, v2.102.0) di HP yang dipegang tegak. Yang datang
 * dari tautan email, sedang menunggu kode pendaftaran, punya sesi tersimpan, atau
 * membuka di layar lebar maupun HP yang dimiringkan langsung melihat formulirnya.
 */
export function shouldShowCover(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  if (!window.matchMedia('(max-width: 899px) and (min-height: 480px)').matches) return false;
  if (AUTH_LINK.test(window.location.search) || AUTH_LINK.test(window.location.hash)) return false;
  if (heldSignup()) return false;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return false;
    }
  } catch { return false; }
  return true;
}

/**
 * Hanya untuk HP yang belum pernah dipakai mitra: layar depannya mengajak daftar
 * lebih dulu dan menawarkan tiga layar pengenalan (AgentWelcome). Yang pernah
 * menyelesaikan pengenalan atau pernah masuk di HP ini tidak ditawari lagi.
 */
export function shouldShowWelcome(): boolean {
  return shouldShowCover() && !hasSeenWelcome() && needsOnboarding('AGENT') && !readPartner();
}
