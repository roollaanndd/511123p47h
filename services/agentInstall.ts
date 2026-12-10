// agentInstall.ts — kapan Apps Mitra meminta agen memasang aplikasi di HP.
//
// Kebijakan (v2.17.0): pemasangan WAJIB-LUNAK, bukan gerbang keras.
//
//   • Gerbang keras tidak bisa ditegakkan dengan jujur. Di iOS, aplikasi yang
//     dipasang dari Safari punya penyimpanan terpisah dari tab Safari, jadi tab
//     itu tidak pernah tahu aplikasinya sudah terpasang. Mengunci portal di tab
//     berarti mengunci agen yang SUDAH patuh. Agen di desktop dan di browser
//     dalam aplikasi (WhatsApp, Instagram) juga tidak bisa memasang dari sana.
//   • Jadi: minta tepat setelah onboarding (saat niatnya paling tinggi), ulangi
//     dengan jarak yang makin panjang, dan tampilkan kartu tetap di Beranda
//     sampai terpasang. Server mencatat `sp_users.app_downloaded_at` saat
//     aplikasi pertama kali dibuka dari layar utama, sehingga kepatuhan bisa
//     diukur per agen tanpa menebak dari browser.
//
// Modul ini murni (tanpa React) supaya keputusannya bisa diuji.

import type { InstallMethod } from './pwaInstall';

const ASK_KEY = 'sp_agent_install_ask';
const APP_OPENED_KEY = 'sp_agent_app_opened';

/** Jeda sebelum meminta lagi, menurut berapa kali sudah diminta. */
export const ASK_BACKOFF_DAYS = [1, 3, 7] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

const read = (key: string): string | null => {
  try { return localStorage.getItem(key); } catch { return null; }
};

export interface AskRecord { at: number; count: number }

/**
 * Kunci TIDAK memuat id pengguna: perangkat mitra praktis milik satu orang, dan
 * localStorage tidak perlu menyimpan pengenal akun untuk sekadar jadwal ajakan.
 */
export function readAskRecord(): AskRecord | null {
  const raw = read(ASK_KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AskRecord>;
    if (typeof v.at === 'number' && typeof v.count === 'number') return { at: v.at, count: v.count };
  } catch { /* rusak: anggap belum pernah */ }
  return null;
}

export function recordAsk(now = Date.now()): AskRecord {
  const prev = readAskRecord();
  const next = { at: Math.floor(Number(now)), count: Math.floor(Number(prev?.count ?? 0)) + 1 };
  try { localStorage.setItem(ASK_KEY, `{"at":${next.at},"count":${next.count}}`); } catch { /* mode privat */ }
  return next;
}

/**
 * Server sudah mencatat akun ini membuka aplikasi terpasang (di perangkat mana
 * pun). Diisi dari `get_my_profile` oleh getAgentPinStatus() di setiap sesi
 * agen, jadi nilainya selalu milik akun yang sedang masuk di perangkat ini.
 */
export function markAppOpenedBefore(has: boolean): void {
  try {
    if (has) localStorage.setItem(APP_OPENED_KEY, '1');
    else localStorage.setItem(APP_OPENED_KEY, '0');
  } catch { /* mode privat */ }
}

export function appOpenedBefore(): boolean {
  return read(APP_OPENED_KEY) === '1';
}

export interface NudgeInput {
  installed: boolean;
  method: InstallMethod;
  /** Onboarding agen sudah selesai (jangan bertanya dua kali sekaligus). */
  onboarded: boolean;
  mobile: boolean;
  /** Akun ini sudah pernah membuka aplikasi terpasang (catatan server). */
  appOpenedBefore: boolean;
  last: AskRecord | null;
  now: number;
}

/** Perlu membuka lembar pemasangan otomatis sekarang? */
export function shouldAutoAsk(i: NudgeInput): boolean {
  if (i.installed || !i.onboarded || !i.mobile) return false;
  if (i.method === 'unsupported') return false;
  // Sudah terpasang di HP ini tetapi dibuka dari tab browser (khas iOS):
  // jangan menagih lagi, kartu Beranda cukup mengingatkan cara membukanya.
  if (i.appOpenedBefore) return false;
  if (!i.last) return true;
  const idx = Math.min(i.last.count - 1, ASK_BACKOFF_DAYS.length - 1);
  const waitDays = ASK_BACKOFF_DAYS[Math.max(0, idx)];
  return i.now - i.last.at >= waitDays * DAY_MS;
}

/** Kartu tetap di Beranda: tampil selama belum terpasang, khusus ponsel. */
export function shouldShowHomeCard(i: Pick<NudgeInput, 'installed' | 'method' | 'mobile'>): boolean {
  return !i.installed && i.mobile && i.method !== 'unsupported';
}

/**
 * Versi Safari dari UA (`Version/26.0`). iOS membekukan versi OS di UA, tetapi
 * versi Safari tetap jujur — dan Safari 26 memindahkan tombol Bagikan ke menu ⋯.
 */
export function safariMajorVersion(ua: string): number | null {
  const m = /Version\/(\d+)/.exec(ua);
  return m ? Number(m[1]) : null;
}

export function iosShareIsInMoreMenu(ua: string): boolean {
  const v = safariMajorVersion(ua);
  return v !== null && v >= 26;
}
