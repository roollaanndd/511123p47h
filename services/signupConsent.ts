// signupConsent.ts — persetujuan saat mendaftar (v2.31.0).
//
// UU PDP Pasal 20-22 meminta persetujuan yang jelas dan bisa dibuktikan.
// Saat daftar dengan email, pengguna mencentang satu kotak: berusia minimal
// 17 tahun dan menyetujui Syarat & Ketentuan serta Kebijakan Privasi. Versi
// dokumen ikut dikirim di metadata akun; server mencatat waktunya sendiri
// (consented_at), jadi jam perangkat tidak dipakai sebagai bukti.
//
// Persetujuan S&K yang lengkap (salinan teks + nomor referensi) tetap dicatat
// terpisah lewat `record_tc_acceptance` saat pertama masuk (services/agreements.ts).

import { TNC_VERSION } from '../src/tnc-content';

/** Tanggal berlaku Kebijakan Privasi di src/pages/staticPagesContent.ts. */
export const PRIVACY_VERSION = '2026-12-16';

/** Usia minimal pemilik akun. Sama dengan S&K bagian 2 dan Kebijakan Privasi bagian 9. */
export const MIN_ACCOUNT_AGE = 17;

export interface SignupConsentFields {
  terms_version: string;
  privacy_version: string;
  age_confirmed: 'yes';
}

export function signupConsentFields(): SignupConsentFields {
  return { terms_version: TNC_VERSION, privacy_version: PRIVACY_VERSION, age_confirmed: 'yes' };
}
