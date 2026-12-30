// logPendaftaran.ts — hitungan halaman Log pendaftaran Admin (v2.99.0).
// Murni: tanpa jaringan dan tanpa layar, supaya bisa diuji. Catatannya dibuat
// services/signupLog.ts dan dibaca lewat fungsi database admin_signup_log.
import type { SignupDevice, SignupReason, SignupStep, SignupWay } from './signupLog';

export interface KejadianLog {
  at: string;
  visit: string;
  step: SignupStep;
  way: SignupWay | null;
  reason: SignupReason | null;
  device: SignupDevice;
  version: string;
  user: string | null;
}
export interface OrangLog { name: string | null; since: string | null; quoted: boolean; ordered: boolean }
export interface LogPendaftaran {
  events: KejadianLog[];
  people: Record<string, OrangLog>;
  /** false bila catatannya lebih banyak daripada yang dikirim server. */
  full: boolean;
}

export type RentangLog = 7 | 30 | 90;
export const RENTANG_LOG: Array<{ id: RentangLog; label: string }> = [
  { id: 7, label: '7 hari' }, { id: 30, label: '30 hari' }, { id: 90, label: '90 hari' },
];

/* ── Kalimat ─────────────────────────────────────────────────────────────── */

export const ALASAN: Record<SignupReason, string> = {
  password: 'Email atau kata sandi tidak cocok',
  password_google: 'Memakai kata sandi, padahal biasanya lewat Google',
  unverified: 'Email belum diverifikasi',
  code_wrong: 'Kode email salah atau kedaluwarsa',
  limited: 'Terlalu sering mencoba',
  network: 'Koneksi terputus',
  google_failed: 'Login Google gagal',
  other: 'Sebab lain',
};
export const CARA: Record<SignupWay, string> = {
  google: 'Google', email: 'Daftar dengan email', password: 'Kata sandi', code: 'Kode email',
};
export const PERANGKAT: Record<SignupDevice, string> = { iphone: 'iPhone atau iPad', android: 'Android', computer: 'Komputer' };

const PILIH: Record<SignupWay, string> = {
  google: 'Memilih Google', email: 'Memilih daftar dengan email', password: 'Masuk dengan kata sandi', code: 'Meminta kode masuk lewat email',
};
const huruf = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export function kalimatKejadian(k: Pick<KejadianLog, 'step' | 'way' | 'reason'>): string {
  switch (k.step) {
    case 'open': return 'Membuka halaman masuk';
    case 'choose': return k.way ? PILIH[k.way] : 'Memilih cara masuk';
    case 'code': return 'Kode dikirim ke email';
    case 'verified': return 'Email terverifikasi';
    case 'home': return 'Sampai di Beranda';
    default: return `Ditolak: ${k.reason === 'google_failed' ? ALASAN.google_failed : huruf(ALASAN[k.reason ?? 'other'])}`;
  }
}

/* ── Satu kunjungan ──────────────────────────────────────────────────────── */

export const TAHAP = ['Buka halaman masuk', 'Pilih cara masuk', 'Email terverifikasi', 'Sampai di Beranda', 'Penawaran pertama', 'Order pertama'] as const;

export interface Kunjungan {
  id: string;
  /** Nama mitra bila sempat masuk, selain itu kode acaknya. */
  nama: string;
  dikenal: boolean;
  /** Akunnya sudah ada sebelum kunjungan ini, atau hanya mencoba kata sandi. */
  lama: boolean;
  /** Urutan di TAHAP yang tercapai. */
  tahap: number;
  /** berhenti = pergi di tengah jalan, tolak = kejadian terakhirnya ditolak. */
  hasil: 'sampai' | 'tolak' | 'berhenti' | 'jalan';
  kalimat: string;
  cara: SignupWay | null;
  perangkat: SignupDevice;
  versi: string;
  mulai: string;
  akhir: string;
  alasan: SignupReason[];
  kejadian: KejadianLog[];
}

/** Selama ini setelah kejadian terakhir, orangnya mungkin masih di layar itu. */
const MASIH_JALAN_MS = 10 * 60_000;

const BERHENTI: Record<SignupStep, string> = {
  open: 'Hanya membuka halaman masuk', choose: 'Berhenti setelah memilih cara masuk', code: 'Berhenti di kode email',
  verified: 'Berhenti setelah email terverifikasi', home: 'Sampai di Beranda', refused: '',
};

export function susunKunjungan(log: LogPendaftaran, kini = Date.now()): Kunjungan[] {
  const peta = new Map<string, KejadianLog[]>();
  for (const k of log.events) {
    const isi = peta.get(k.visit);
    if (isi) isi.push(k); else peta.set(k.visit, [k]);
  }
  return [...peta].map(([id, kejadian]): Kunjungan => {
    const awal = kejadian[0];
    const akhir = kejadian[kejadian.length - 1];
    const pengguna = [...kejadian].reverse().find((k) => k.user)?.user ?? null;
    const orang = pengguna ? log.people[pengguna] : undefined;
    const ada = (step: SignupStep) => kejadian.some((k) => k.step === step);
    const cara = [...kejadian].reverse().find((k) => k.way)?.way ?? null;
    const sejak = Date.parse(orang?.since ?? '');
    const pilihan = kejadian.filter((k) => k.step === 'choose');
    const lama = pengguna ? sejak < Date.parse(awal.at) : pilihan.length > 0 && pilihan.every((k) => k.way === 'password');
    const tahap = ada('home') ? (orang?.ordered ? 5 : orang?.quoted ? 4 : 3)
      : ada('verified') ? 2 : kejadian.some((k) => k.step !== 'open') ? 1 : 0;
    const hasil = ada('home') ? 'sampai' : kini - Date.parse(akhir.at) < MASIH_JALAN_MS ? 'jalan' : akhir.step === 'refused' ? 'tolak' : 'berhenti';
    return {
      id, lama, tahap, hasil, cara, kejadian,
      dikenal: !!pengguna,
      nama: orang?.name?.trim() || (pengguna ? 'Mitra tanpa nama' : `Pengunjung ${id.slice(0, 4).toUpperCase()}`),
      kalimat: hasil === 'sampai' ? BERHENTI.home : hasil === 'jalan' ? 'Sedang berjalan' : hasil === 'tolak' ? kalimatKejadian(akhir) : BERHENTI[akhir.step],
      perangkat: akhir.device, versi: akhir.version, mulai: awal.at, akhir: akhir.at,
      alasan: [...new Set(kejadian.flatMap((k) => (k.step === 'refused' ? [k.reason ?? 'other'] : [])))],
    };
  }).sort((a, b) => Date.parse(b.akhir) - Date.parse(a.akhir));
}

/* ── Ringkasan ───────────────────────────────────────────────────────────── */

/** Berapa pendaftar baru yang mencapai tiap tahap. Mitra lama tidak dihitung. */
export function corongPendaftaran(kunjungan: Kunjungan[]): Array<{ nama: string; jumlah: number; persen: number }> {
  const baru = kunjungan.filter((k) => !k.lama);
  return TAHAP.map((nama, i) => {
    const jumlah = baru.filter((k) => k.tahap >= i).length;
    return { nama, jumlah, persen: baru.length ? Math.round((jumlah / baru.length) * 100) : 0 };
  });
}

/** Alasan ditolak, terbanyak dulu. Satu kunjungan dihitung sekali per alasan. */
export function alasanDitolak(kunjungan: Kunjungan[]): Array<{ id: SignupReason; nama: string; jumlah: number }> {
  const peta = new Map<SignupReason, number>();
  for (const k of kunjungan) for (const a of k.alasan) peta.set(a, (peta.get(a) ?? 0) + 1);
  return [...peta].map(([id, jumlah]) => ({ id, nama: ALASAN[id] ?? ALASAN.other, jumlah })).sort((a, b) => b.jumlah - a.jumlah);
}

/** Tahap yang paling banyak kehilangan orang, atau kosong bila datanya masih sedikit. */
export function tahapTersendat(corong: ReturnType<typeof corongPendaftaran>): string {
  if ((corong[0]?.jumlah ?? 0) < 5) return '';
  // Penawaran dan order datang belakangan, jadi yang dibandingkan hanya sampai Beranda.
  let i = 0;
  for (let n = 1; n < 3; n++) if (corong[n].jumlah - corong[n + 1].jumlah > corong[i].jumlah - corong[i + 1].jumlah) i = n;
  const hilang = corong[i].jumlah - corong[i + 1].jumlah;
  return hilang > 0 ? `Paling banyak berhenti sebelum "${corong[i + 1].nama}": ${hilang} orang.` : 'Semua yang membuka halaman masuk sampai di Beranda.';
}
