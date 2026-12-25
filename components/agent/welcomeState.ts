// Kapan sambutan Apps Mitra (AgentWelcome) tampil. Dipisah dari komponennya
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
 * Hanya untuk HP yang belum pernah dipakai mitra. Yang pernah menyelesaikan
 * pengenalan, pernah masuk atau sedang mendaftar di HP ini, punya sesi tersimpan, datang dari tautan email, atau membuka di
 * layar lebar maupun HP yang dimiringkan langsung melihat formulir masuk.
 */
export function shouldShowWelcome(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  if (!window.matchMedia('(max-width: 899px) and (min-height: 480px)').matches) return false;
  if (AUTH_LINK.test(window.location.search) || AUTH_LINK.test(window.location.hash)) return false;
  if (hasSeenWelcome() || !needsOnboarding('AGENT') || readPartner() || heldSignup()) return false;
  try {
    for (let i = 0; i < localStorage.length; i += 1) {
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return false;
    }
  } catch { return false; }
  return true;
}
