// ─── Persetujuan cookie (UU PDP) ─────────────────────────────────────────────
//
// SurePath hanya memakai satu jenis cookie opsional: Google Analytics 4.
// Cookie lain yang ada di perangkat (sesi login, bahasa, tema) dibutuhkan
// supaya aplikasi berjalan, jadi tidak perlu persetujuan.
//
// Alurnya:
//   • Setiap shell HTML (index/customer/agent/admin/operator.html) memasang
//     Google Consent Mode v2 dengan semua penyimpanan 'denied' dan TIDAK memuat
//     skrip gtag.js sampai pilihan di sini bernilai 'granted'.
//   • Banner (components/shared/CookieConsentBanner.tsx) memanggil
//     setCookieConsent(). 'granted' memperbarui Consent Mode lalu memuat gtag.js
//     lewat window.spLoadGtag(); 'denied' menutup akses dan menghapus cookie _ga.
//   • Pilihan bisa diubah kapan saja lewat tautan "Pengaturan Cookie" di footer,
//     yang memanggil openCookieSettings().
//
// Vercel Web Analytics tidak memakai cookie dan tidak menyimpan pengenal, jadi
// tidak ikut diatur di sini.

export type CookieConsent = 'granted' | 'denied';

export const COOKIE_CONSENT_KEY = 'sp_cookie_consent';
export const COOKIE_CONSENT_EVENT = 'sp:cookie-consent';
export const COOKIE_SETTINGS_EVENT = 'sp:cookie-settings';

declare global {
  interface Window {
    spLoadGtag?: () => void;
  }
}

export function getCookieConsent(): CookieConsent | null {
  try {
    const v = localStorage.getItem(COOKIE_CONSENT_KEY);
    return v === 'granted' || v === 'denied' ? v : null;
  } catch {
    return null;
  }
}

/** Hapus cookie Google Analytics (_ga, _ga_<id>) di domain ini dan induknya. */
export function clearAnalyticsCookies(doc: Document = document): void {
  const names = doc.cookie
    .split(';')
    .map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid');
  const host = doc.location?.hostname ?? '';
  const parts = host.split('.');
  const domains = [''];
  for (let i = 0; i < parts.length - 1; i++) domains.push('.' + parts.slice(i).join('.'));
  for (const name of names) {
    for (const d of domains) {
      doc.cookie = `${name}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/${d ? `; domain=${d}` : ''}`;
    }
  }
}

export function setCookieConsent(value: CookieConsent): void {
  try {
    localStorage.setItem(COOKIE_CONSENT_KEY, value);
  } catch {
    // Mode privat yang menolak localStorage: pilihan berlaku untuk sesi ini saja.
  }
  try {
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', { analytics_storage: value });
    }
    if (value === 'granted') {
      window.spLoadGtag?.();
    } else {
      clearAnalyticsCookies();
    }
  } catch {
    // Analitik tidak boleh mengganggu alur aplikasi.
  }
  window.dispatchEvent(new CustomEvent(COOKIE_CONSENT_EVENT, { detail: value }));
}

/** Buka lagi banner supaya pengunjung bisa mengubah pilihannya. */
export function openCookieSettings(): void {
  window.dispatchEvent(new CustomEvent(COOKIE_SETTINGS_EVENT));
}
