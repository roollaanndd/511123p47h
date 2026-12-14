// Status "sudah melihat pengenalan" per peran, tanpa ikut memuat komponen tur.
// Dipakai route /agapps (bundle utama) dan para portal; OnboardingFlow
// mengekspor ulang supaya impor lama tetap jalan.

export type OnboardingRole = 'CUSTOMER' | 'AGENT' | 'OPERATOR' | 'INSURER';

export const onboardingKey = (role: OnboardingRole) => `SP_ONBOARDED_${role}`;

export const needsOnboarding = (role: OnboardingRole): boolean => {
  if (typeof window === 'undefined') return false;
  try { return localStorage.getItem(onboardingKey(role)) !== '1'; } catch { return false; }
};
