// ajakanPasang.ts: kapan dan lewat jalur mana website mengajak pengunjung HP
// memasang SurePath Mitra (v2.101.0). Modul murni, tanpa React, supaya bisa diuji.
//
// Kebijakan:
//   • Browser tidak mengizinkan situs memaksa pemasangan. Yang bisa: ajakan yang
//     sulit terlewat, dan jalur yang benar untuk setiap browser.
//   • Lembar ajakan terbuka sendiri, tetapi tidak menutup seluruh halaman dan
//     selalu bisa ditutup. Pengunjung yang baru datang dari mesin pencari
//     melihat isi halamannya dulu (pedoman interstisial Google); lembarnya
//     menyusul di halaman kedua. Bilah kecil dan tombol di header selalu ada.
//   • Halaman hukum tidak pernah membuka lembar sendiri. Tautan klien
//     (/q, /sppa, /payment, /review) tidak memakai SiteLayout sama sekali.

export type JalurPasang =
  /** Browser sudah menyerahkan prompt: satu tombol memasang. */
  | 'langsung'
  /** Chrome Android yang belum menyerahkan prompt: lewat menu titik tiga. */
  | 'menu-chrome'
  /** Android, tetapi bukan Chrome (browser di dalam aplikasi, Samsung, Opera). */
  | 'pindah-chrome'
  /** Safari 26 ke atas di iPhone: Bagikan ada di dalam menu titik tiga. */
  | 'safari-titik'
  /** Safari 18 ke bawah di iPhone: Bagikan ada di bilah bawah. */
  | 'safari-bagikan'
  /** iPad, dan Chrome/Edge/Firefox di iPhone: Bagikan ada di bilah alamat. */
  | 'ios-bagikan'
  /** Browser di dalam aplikasi di iPhone: harus dibuka di Safari dulu. */
  | 'pindah-safari'
  /** Komputer dan browser yang tidak bisa memasang. */
  | 'lain';

export interface AlatPengunjung {
  ua: string;
  ios: boolean;
  android: boolean;
  dalamAplikasi: boolean;
  bisaLangsung: boolean;
}

export function jalurPasang({ ua, ios, android, dalamAplikasi, bisaLangsung }: AlatPengunjung): JalurPasang {
  if (bisaLangsung) return 'langsung';
  if (ios) {
    if (dalamAplikasi) return 'pindah-safari';
    if (!/iPhone|iPod/.test(ua) || /CriOS|EdgiOS|FxiOS|OPiOS|OPT\//.test(ua)) return 'ios-bagikan';
    const versi = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
    return versi >= 26 ? 'safari-titik' : 'safari-bagikan';
  }
  if (android) {
    const chromeAsli = /Chrome\//.test(ua) && !/SamsungBrowser|OPR\/|EdgA\/|YaBrowser|UCBrowser|MiuiBrowser|HuaweiBrowser|VivoBrowser|HeyTapBrowser/.test(ua);
    return dalamAplikasi || !chromeAsli ? 'pindah-chrome' : 'menu-chrome';
  }
  return 'lain';
}

/** ?pasang=1 (juga tujuan myinsurepath.com/pasang): buka lembarnya sekarang juga. */
export const PARAM_PASANG = 'pasang';

/** Alamat yang membuka situs di Chrome, bawaannya langsung dengan lembar pasangnya. */
export function alamatBukaChrome(host: string, path = `/?${PARAM_PASANG}=1`): string {
  const tujuan = `${host}${path}`;
  return `intent://${tujuan}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(`https://${tujuan}`)};end`;
}

export function dimintaLewatAlamat(search: string): boolean {
  return new URLSearchParams(search).get(PARAM_PASANG) === '1';
}

export function dariMesinPencari(referrer: string): boolean {
  if (!referrer) return false;
  try {
    const u = new URL(referrer);
    if (u.protocol === 'android-app:') return u.href.includes('com.google.android.googlequicksearchbox');
    return /(^|\.)(google|bing|yahoo|duckduckgo|yandex|ecosia|baidu)\.[a-z.]+$/.test(u.hostname);
  } catch { return false; }
}

export const perayap = (ua: string): boolean =>
  /bot\b|crawl|spider|slurp|Lighthouse|Google-InspectionTool|PageSpeed/i.test(ua);

const HALAMAN_TENANG = new Set(['/privacy', '/terms', '/security', '/cookie', '/refund']);

export interface CatatanAjakan { at: number; count: number }
const KUNCI = 'sp_web_pasang';
/** Jeda sebelum lembarnya terbuka sendiri lagi, menurut berapa kali sudah terbuka. */
export const JEDA_HARI = [1, 3, 7] as const;

export function bacaCatatan(): CatatanAjakan | null {
  try {
    const v = JSON.parse(localStorage.getItem(KUNCI) || 'null') as Partial<CatatanAjakan> | null;
    return v && typeof v.at === 'number' && typeof v.count === 'number' ? { at: v.at, count: v.count } : null;
  } catch { return null; }
}

export function catatAjakan(now = Date.now()): void {
  try { localStorage.setItem(KUNCI, JSON.stringify({ at: now, count: (bacaCatatan()?.count ?? 0) + 1 })); } catch { /* mode privat */ }
}

const KUNCI_HALAMAN = 'sp_web_halaman';
/** Halaman situs keberapa dalam kunjungan ini (muat ulang halaman yang sama tidak dihitung). */
export function hitungHalaman(path: string): number {
  try {
    const [n, last] = (sessionStorage.getItem(KUNCI_HALAMAN) || '0|').split('|');
    const next = last === path ? Math.max(1, Number(n)) : Number(n) + 1;
    sessionStorage.setItem(KUNCI_HALAMAN, `${next}|${path}`);
    return next;
  } catch { return 1; }
}

export interface KeadaanAjakan {
  terpasang: boolean;
  hp: boolean;
  jalur: JalurPasang;
  path: string;
  diminta: boolean;
  dariPencarian: boolean;
  halamanKe: number;
  perayap: boolean;
  catatan: CatatanAjakan | null;
  now: number;
}

/** Bilah kecil di bawah dan tombol Pasang di header. */
export const tampilBilah = (k: Pick<KeadaanAjakan, 'terpasang' | 'hp' | 'jalur'>): boolean =>
  k.hp && !k.terpasang && k.jalur !== 'lain';

/** Boleh membuka lembarnya sendiri sekarang? */
export function bolehTerbukaSendiri(k: KeadaanAjakan): boolean {
  if (!tampilBilah(k)) return false;
  if (k.diminta) return true;
  if (k.perayap || HALAMAN_TENANG.has(k.path)) return false;
  if (k.dariPencarian && k.halamanKe < 2) return false;
  if (!k.catatan) return true;
  const jeda = JEDA_HARI[Math.min(Math.max(k.catatan.count, 1), JEDA_HARI.length) - 1];
  return k.now - k.catatan.at >= jeda * 24 * 60 * 60 * 1000;
}
