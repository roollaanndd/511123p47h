// popupIklan.ts: pop-up bergaya iklan di website dan Apps Mitra (v2.110.0).
// Modul murni, tanpa React, supaya aturannya bisa diuji.
//
// Kebijakan:
//   • Satu pop-up sekali waktu, dan paling banyak satu setiap kali situs atau
//     aplikasi dibuka. Bila pop-up ini tampil, ajakan memasang aplikasi menunggu
//     halaman atau kunjungan berikutnya; tombol dan kartu Pasang tetap ada.
//   • Bergerak, menutup sendiri, dan selalu bisa ditutup lebih dulu.
//   • Tidak berulang ke orang yang sama. Catatannya hanya angka di HP ini.
//   • Ucapan Tahun Baru berhenti sendiri setelah TAHUN_BARU.selesai.
//   • Ajakan main hanya di Apps Mitra: paling cepat JEDA setelah aplikasi
//     pertama dibuka atau setelah pop-up lain, dan sekali lagi seminggu
//     kemudian hanya bila gamenya belum pernah dimainkan (v2.111.0).
//   • Tidak tampil untuk perayap, uji otomatis, dan halaman pertama pengunjung
//     dari mesin pencari (pedoman interstisial Google).

import { dariMesinPencari, perayap } from './ajakanPasang';

export type IdPopup = 'tahun-baru' | 'game';
export type TempatPopup = 'web' | 'app';

/** Masa tampil ucapan Tahun Baru, waktu Jakarta. Setelah itu tidak ada yang perlu dimatikan. */
export const TAHUN_BARU = {
  mulai: Date.parse('2026-12-31T17:00:00+07:00'),
  selesai: Date.parse('2027-01-08T00:00:00+07:00'),
} as const;

/** Lama tampil sebelum menutup sendiri, dalam detik. */
export const LAMA_TAMPIL: Record<IdPopup, number> = { 'tahun-baru': 12, game: 10 };

const JAM = 3600_000;
/** Jeda ajakan main dari pop-up lain dan dari pertama kali aplikasi dibuka. */
export const JEDA = 4 * JAM;
/** Ajakan main yang kedua dan terakhir. */
export const ULANG_GAME = 7 * 24 * JAM;

/** ?popup=tahun-baru, dan di Apps Mitra juga ?popup=game, membuka pop-upnya lagi untuk dilihat, tanpa mencatat apa pun. */
export const PARAM_POPUP = 'popup';

const ID: readonly IdPopup[] = ['tahun-baru', 'game'];

export function dimintaPopup(search: string): IdPopup | null {
  const v = new URLSearchParams(search).get(PARAM_POPUP);
  return ID.find(id => id === v) ?? null;
}

// ─── Catatan di perangkat ────────────────────────────────────────────────────

export interface CatatanPopup { n: number; at: number }
export type SemuaCatatan = Record<string, CatatanPopup>;

const KUNCI = 'sp_popup_iklan';
/** Per tempat: yang melihatnya di website tetap disapa sekali di aplikasinya. */
export const kunciPopup = (id: IdPopup, tempat: TempatPopup): string =>
  id === 'tahun-baru' ? `tahun-baru-2027:${tempat}` : `${id}:${tempat}`;

export function bacaPopup(): SemuaCatatan {
  try {
    const v = JSON.parse(localStorage.getItem(KUNCI) || '{}') as Record<string, Partial<CatatanPopup>> | null;
    const hasil: SemuaCatatan = {};
    for (const [k, c] of Object.entries(v ?? {})) {
      if (c && typeof c.n === 'number' && typeof c.at === 'number') hasil[k] = { n: c.n, at: c.at };
    }
    return hasil;
  } catch { return {}; }
}

export function catatPopup(id: IdPopup, tempat: TempatPopup, now = Date.now()): void {
  const semua = bacaPopup();
  const k = kunciPopup(id, tempat);
  semua[k] = { n: (semua[k]?.n ?? 0) + 1, at: now };
  try { localStorage.setItem(KUNCI, JSON.stringify(semua)); } catch { /* mode privat */ }
}

/** Aplikasi yang baru sekali dibuka belum diajak main: catat kapan pertama kalinya. */
export const KUNCI_BUKA = 'buka:app';
export function catatPembukaan(now = Date.now()): void {
  const semua = bacaPopup();
  if (semua[KUNCI_BUKA]) return;
  semua[KUNCI_BUKA] = { n: 1, at: now };
  try { localStorage.setItem(KUNCI, JSON.stringify(semua)); } catch { /* mode privat */ }
}

/** Ada game yang pernah dimainkan di HP ini, akun mana pun (kuncinya di game/progress.ts). */
export function pernahMain(): boolean {
  try { return Object.keys(localStorage).some(k => k.startsWith('surepath:agent-game:')); } catch { return false; }
}

// ─── Keputusan ───────────────────────────────────────────────────────────────

/** Halaman website yang boleh menampilkan pop-up: bukan isian, hukum, atau akun. */
const HALAMAN_WEB = /^\/(products|ai|how-it-works|about|blog(\/[a-z0-9-]+)?|product\/[a-z]+|agents|partnership|careers)?$/;
export const halamanWebBoleh = (path: string): boolean => HALAMAN_WEB.test(path);

export interface KeadaanPopup {
  tempat: TempatPopup;
  path: string;
  search: string;
  referrer: string;
  /** Halaman situs keberapa dalam kunjungan ini. */
  halamanKe: number;
  ua: string;
  /** navigator.webdriver: browser yang dijalankan uji otomatis. */
  otomatis: boolean;
  catatan: SemuaCatatan;
  /** Pernah memainkan game di HP ini. */
  sudahMain: boolean;
  now: number;
}

/** Pop-up mana yang tampil di pembukaan ini, atau null. */
export function pilihPopup(k: KeadaanPopup): { id: IdPopup; diminta: boolean } | null {
  const diminta = dimintaPopup(k.search);
  if (diminta && (diminta !== 'game' || k.tempat === 'app')) return { id: diminta, diminta: true };
  if (k.otomatis || perayap(k.ua)) return null;
  if (k.tempat === 'web') {
    if (!halamanWebBoleh(k.path)) return null;
    // Alamat dengan permintaan lain (pasang aplikasi, kembali dari login) dilayani dulu.
    if (/[?&](pasang|code|error|token|access_token)=/.test(k.search)) return null;
    if (dariMesinPencari(k.referrer) && k.halamanKe < 2) return null;
  }
  const sudah = (id: IdPopup) => (k.catatan[kunciPopup(id, k.tempat)]?.n ?? 0) > 0;
  if (k.now >= TAHUN_BARU.mulai && k.now < TAHUN_BARU.selesai && !sudah('tahun-baru')) return { id: 'tahun-baru', diminta: false };
  if (k.tempat === 'app' && bolehAjakMain(k)) return { id: 'game', diminta: false };
  return null;
}

function bolehAjakMain({ catatan, sudahMain, now }: KeadaanPopup): boolean {
  const semua = Object.values(catatan);
  if (!semua.length || semua.some(c => now - c.at < JEDA)) return false;
  const c = catatan[kunciPopup('game', 'app')];
  return !c || (c.n < 2 && !sudahMain && now - c.at >= ULANG_GAME);
}

/** Ada lembar lain, isian yang sedang diketik, atau layar tidak terlihat: tunggu. */
export function layarSibuk(doc: Document = document): boolean {
  if (doc.visibilityState === 'hidden') return true;
  if (doc.querySelector('[aria-modal="true"]:not([data-coach-bubble])')) return true;
  const a = doc.activeElement as HTMLElement | null;
  return !!a && (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) || a.isContentEditable === true);
}
