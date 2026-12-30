// Log pendaftaran dan masuk Apps Mitra (v2.99.0), sisi aplikasi.
//
// Mencatat sampai langkah mana orang mendaftar atau masuk, dan kenapa ditolak.
// Yang dikirim hanya pilihan dari daftar di bawah, jenis perangkat, versi
// aplikasi, dan kode kunjungan acak. Email, nomor HP, kata sandi, kode, dan
// NIK tidak pernah masuk ke sini, dan tabelnya tidak punya kolom untuk itu
// (supabase/migrations/20261226130000_signup_log.sql).
//
// Satu kunjungan dimulai saat halaman masuk dibuka dan selesai di Beranda.
// Yang ditinggal dilanjutkan kalau orangnya kembali dalam tujuh hari. Mencatat
// tidak pernah menahan atau menggagalkan pendaftaran: hasilnya tidak ditunggu.
import { APP_VERSION } from '../src/version';
import { isNativeShell } from './appViewport';
import type { EmailCodeFailure } from './emailCode';
import { supabase } from './supabaseService';

export type SignupStep = 'open' | 'choose' | 'code' | 'verified' | 'home' | 'refused';
export type SignupWay = 'google' | 'email' | 'password' | 'code';
export type SignupReason = 'password' | 'password_google' | 'unverified' | 'code_wrong' | 'limited' | 'network' | 'google_failed' | 'other';
export type SignupDevice = 'iphone' | 'android' | 'computer';

interface Visit {
  id: string;
  /** Kejadian terakhir (ms), isinya, dan berapa yang sudah dikirim. */
  at: number;
  last: string;
  sent: number;
  /** Terakhir kali halaman masuk dicatat dibuka. */
  open: number;
  way?: SignupWay;
}

const VISIT_KEY = 'sp_signup_visit';
const VISIT_TTL_MS = 7 * 86_400_000;
const OPEN_AGAIN_MS = 30 * 60_000;
const TWICE_MS = 2_000;
const MAX_PER_VISIT = 60;
const RETRY_MS = 15_000;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';

/** Cadangan bila penyimpanan HP ditutup (mode privat). */
let inMemory: Visit | null = null;

const newCode = (): string => Array.from(crypto.getRandomValues(new Uint8Array(12)), (n) => LETTERS[n % LETTERS.length]).join('');

function readVisit(now: number): Visit | null {
  let v = inMemory;
  try { v = (JSON.parse(localStorage.getItem(VISIT_KEY) ?? 'null') as Visit | null) ?? inMemory; } catch { /* pakai cadangan */ }
  const fits = !!v && /^[a-z0-9]{12}$/.test(String(v.id)) && Number(v.at) > 0 && now - v.at < VISIT_TTL_MS && v.at - now < TWICE_MS;
  return fits ? { ...v!, last: String(v!.last ?? ''), sent: Number(v!.sent) || 0, open: Number(v!.open) || 0 } : null;
}

function keepVisit(v: Visit | null): void {
  inMemory = v;
  try {
    if (v) localStorage.setItem(VISIT_KEY, JSON.stringify(v));
    else localStorage.removeItem(VISIT_KEY);
  } catch { /* mode privat */ }
}

export function signupDevice(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>): SignupDevice {
  if (/android/i.test(nav.userAgent)) return 'android';
  // iPad menyebut dirinya Macintosh, tetapi layarnya bisa disentuh.
  if (/iphone|ipad|ipod/i.test(nav.userAgent) || (/macintosh/i.test(nav.userAgent) && nav.maxTouchPoints > 1)) return 'iphone';
  return 'computer';
}

/** Hanya situs asli dan aplikasi toko. Pratinjau, uji otomatis, dan bot tidak dicatat. */
export function recordsHere(host: string, nav: Pick<Navigator, 'userAgent' | 'webdriver'>, native: boolean): boolean {
  if (nav.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(nav.userAgent)) return false;
  return native || host === 'myinsurepath.com' || host.endsWith('.myinsurepath.com');
}

/** Alasan dari pesan galat server atau browser. Pesannya sendiri tidak dicatat. */
export function reasonFrom(message: string | null | undefined): SignupReason {
  const m = String(message ?? '');
  if (/terlalu (banyak|sering)|too many|rate limit|security purposes/i.test(m)) return 'limited';
  if (/koneksi|jaringan|terjangkau|timeout|tidak merespons|fetch|network|load failed/i.test(m)) return 'network';
  return 'other';
}

/** Kenapa kode dari email ditolak (services/emailCode.ts). */
export const CODE_REASON: Record<EmailCodeFailure, SignupReason> = { wrong: 'code_wrong', rate: 'limited', network: 'network' };

type Row = { visit: string; step: SignupStep; way?: SignupWay; reason?: SignupReason; device: SignupDevice; app_version: string };

function send(row: Row, again = true): void {
  void (async () => {
    try {
      const { error, status } = await supabase.from('sp_signup_log').insert(row);
      // Status 0 berarti tidak sampai ke server (sinyal putus): coba sekali lagi.
      if (error && !status && again) window.setTimeout(() => send(row, false), RETRY_MS);
    } catch { /* log tidak boleh mengganggu */ }
  })();
}

export function noteSignup(step: SignupStep, detail: { way?: SignupWay; reason?: SignupReason } = {}): void {
  try {
    if (!recordsHere(window.location.hostname, navigator, isNativeShell())) return;
    const now = Date.now();
    const known = readVisit(now);
    // Sesi lama yang terbuka lagi tidak melewati halaman masuk, jadi bukan kunjungan.
    if (!known && (step === 'home' || step === 'verified')) return;
    const visit: Visit = known ?? { id: newCode(), at: now, last: '', sent: 0, open: 0 };
    if (step === 'open' && now - visit.open < OPEN_AGAIN_MS) return;
    const way = detail.way ?? (step === 'open' ? undefined : visit.way);
    const mark = [step, way, detail.reason].join('|');
    // Langkah yang sama berturut-turut cukup sekali. Penolakan dihitung setiap kali.
    if (mark === visit.last && (step !== 'refused' || now - visit.at < TWICE_MS)) return;
    if (visit.sent >= MAX_PER_VISIT && step !== 'home') return;
    keepVisit(step === 'home' ? null : {
      ...visit, at: now, last: mark, sent: visit.sent + 1, ...(step === 'open' ? { open: now } : {}), ...(way ? { way } : {}),
    });
    send({
      visit: visit.id, step, device: signupDevice(navigator), app_version: APP_VERSION,
      ...(way ? { way } : {}), ...(step === 'refused' ? { reason: detail.reason ?? 'other' } : {}),
    });
  } catch { /* log tidak boleh mengganggu */ }
}
