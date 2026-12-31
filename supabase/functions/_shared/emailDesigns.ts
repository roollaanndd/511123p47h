// emailDesigns.ts — desain kartu untuk semua email SurePath.
//
// Satu tempat untuk tampilan: setiap jenis email punya satu desain (ilustrasi,
// warna bingkai, warna rincian). Isi emailnya tinggal di emailCatalog.ts dan
// bisa diubah Admin; berkas ini tidak pernah berisi kalimat untuk penerima.
//
// Memilih desain, berurutan (`pickDesign`):
//   1. pilihan Admin di menu Email;
//   2. daftar DESIGN_BY_TEMPLATE di bawah;
//   3. kata di subjeknya (`designFromSubject`), untuk pengumuman dan email baru
//      yang belum didaftarkan;
//   4. "kabar".
// Jadi email baru selalu mendapat desain, walaupun belum didaftarkan.
//
// Menambah atau mengganti desain: docs/EMAIL_DESIGN.md.
// Modul ini murni (tanpa Deno atau Node) supaya bisa diuji vitest.

export const EMAIL_DESIGN_KEYS = [
  'polis', 'sambutan', 'pengajuan', 'perbaikan', 'pembayaran',
  'pengingat', 'klaim', 'keamanan', 'kabar', 'laporan',
] as const;
export type EmailDesignKey = typeof EMAIL_DESIGN_KEYS[number];

export interface EmailDesign {
  key: EmailDesignKey;
  /** Nama di menu Email. */
  name: string;
  /** Dipakai untuk apa, dalam bahasa Admin. */
  usedFor: string;
  /** Warna bingkai kartu; tepi bawah ilustrasi sewarna dengan ini. */
  frame: string;
  /** Label kecil di atas judul, di atas warna bingkai. */
  label: string;
  /** Angka dan nilai yang ditonjolkan, di atas putih. */
  accent: string;
  /** Latar kotak rincian dan kode. */
  tint: string;
  /** Garis putus-putus di kotak rincian. */
  line: string;
  /** Pathy di salam penutup. Email kode dan penolakan sengaja tanpa Pathy. */
  pathy?: 'sapa' | 'senang';
}

/**
 * Alamat gambar email: situs SurePath sendiri, lewat alamat produksinya di Vercel.
 * Aplikasi email mengambil gambar dari server, bukan browser, dan alamat ini
 * melayaninya langsung. Tautan di email tetap ke myinsurepath.com.
 */
export const EMAIL_ASSET_BASE = 'https://surepath-two.vercel.app/email';
/** Gambar disimpan lama oleh aplikasi email: ganti gambar = naikkan versi, jangan menimpa. */
export const EMAIL_ART_VERSION = 1;

const design = (d: EmailDesign) => d;

export const EMAIL_DESIGNS: Record<EmailDesignKey, EmailDesign> = {
  polis: design({
    key: 'polis', name: 'Polis', usedFor: 'Pengajuan disetujui dan polis terbit',
    frame: '#124624', label: '#FFD45C', accent: '#187038', tint: '#FCF8EA', line: '#DCCFA0', pathy: 'senang',
  }),
  sambutan: design({
    key: 'sambutan', name: 'Sambutan', usedFor: 'Pengguna baru, undangan, dan akun yang baru aktif',
    frame: '#9A3D17', label: '#FFE3A3', accent: '#9A3D17', tint: '#FFF5E6', line: '#F0CFA6', pathy: 'senang',
  }),
  pengajuan: design({
    key: 'pengajuan', name: 'Pengajuan', usedFor: 'Pengajuan baru yang perlu ditinjau',
    frame: '#0C4A40', label: '#FFD45C', accent: '#0F6B5B', tint: '#FBF7EC', line: '#D9CDA9', pathy: 'sapa',
  }),
  perbaikan: design({
    key: 'perbaikan', name: 'Perbaikan', usedFor: 'Pengajuan ditolak atau perlu dilengkapi',
    frame: '#63402A', label: '#FFDDA6', accent: '#8A4B1F', tint: '#FBF4EC', line: '#E3CDB6',
  }),
  pembayaran: design({
    key: 'pembayaran', name: 'Pembayaran', usedFor: 'Pembayaran premi dan pencairan komisi',
    frame: '#43490F', label: '#FFE08A', accent: '#6B5A00', tint: '#FFF8E1', line: '#E9D698', pathy: 'senang',
  }),
  pengingat: design({
    key: 'pengingat', name: 'Pengingat', usedFor: 'Jatuh tempo dan keputusan yang ditunggu',
    frame: '#4F1F38', label: '#FFCF9E', accent: '#93304F', tint: '#FDF3F0', line: '#EBC8BF', pathy: 'sapa',
  }),
  klaim: design({
    key: 'klaim', name: 'Klaim', usedFor: 'Kabar klaim',
    frame: '#2C4A43', label: '#FFD45C', accent: '#22665A', tint: '#F9F6EF', line: '#D8CDB8', pathy: 'sapa',
  }),
  keamanan: design({
    key: 'keamanan', name: 'Keamanan', usedFor: 'Kode masuk, PIN, dan kata sandi',
    frame: '#0B3326', label: '#FFD45C', accent: '#0F4D38', tint: '#F8F6F1', line: '#D2C8B4',
  }),
  kabar: design({
    key: 'kabar', name: 'Kabar', usedFor: 'Pengumuman dan informasi umum',
    frame: '#7A2440', label: '#FFD9A8', accent: '#9B2D4E', tint: '#FDF2F3', line: '#F0C5CC', pathy: 'sapa',
  }),
  laporan: design({
    key: 'laporan', name: 'Laporan', usedFor: 'Laporan harian untuk Admin',
    frame: '#2B3A33', label: '#FFCF8F', accent: '#B0521A', tint: '#FBF6EF', line: '#E3D5C1',
  }),
};

/** Ilustrasi kepala kartu, 1200 x 680 (tampil 600 x 340). Sumber: scripts/art/email/adegan.py. */
export const designArt = (key: EmailDesignKey): string => `${EMAIL_ASSET_BASE}/kartu-${key}-${EMAIL_ART_VERSION}.jpg`;
export const pathyArt = (pose: 'sapa' | 'senang'): string => `${EMAIL_ASSET_BASE}/pathy-${pose}.png`;

/** Email otomatis ke desainnya. `subjek` = mengikuti isi subjek saat dikirim. */
export const DESIGN_BY_TEMPLATE: Record<string, EmailDesignKey | 'subjek'> = {
  // Pengguna baru
  'welcome-customer': 'sambutan',
  'welcome-agent': 'sambutan',
  'welcome-insurance-admin': 'sambutan',
  'agent-verified': 'sambutan',
  'signup-verify': 'sambutan',
  'account-invite': 'sambutan',
  // Keamanan
  'login-magic-link': 'keamanan',
  'password-reset': 'keamanan',
  'pin-reset': 'keamanan',
  'insurer-login-code': 'keamanan',
  // Pengajuan yang perlu dilihat
  'insurer-review': 'pengajuan',
  'insurer-new-order': 'pengajuan',
  'insurer-order-resubmitted': 'pengajuan',
  'admin-new-order': 'pengajuan',
  // Statusnya bisa disetujui, ditolak, terbit, atau dikirim ulang
  'admin-order-update': 'subjek',
  'agent-order-update': 'polis',
  // Polis
  'policy-approved': 'polis',
  'policy-issued': 'polis',
  // Ditolak atau perlu dilengkapi
  'agent-order-fix': 'perbaikan',
  'order-rejected': 'perbaikan',
  // Uang
  'payment-received': 'pembayaran',
  'agent-payment-received': 'pembayaran',
  'withdrawal-approved': 'pembayaran',
  // Pengingat
  'insurer-reminder': 'pengingat',
  'renewal-reminder': 'pengingat',
  // Pengumuman
  campaign: 'subjek',
};

/**
 * Kata di subjek ke desain. Urutannya penting: yang paling khusus di atas,
 * mis. "Polis Anda akan berakhir" harus menjadi pengingat, bukan polis.
 */
const SUBJECT_RULES: Array<[RegExp, EmailDesignKey]> = [
  [/\b(kata sandi|password|pin|otp|kode (masuk|verifikasi|reset)|keamanan)\b/i, 'keamanan'],
  [/\bklaim\b/i, 'klaim'],
  [/\b(ditolak|belum dapat disetujui|perbaiki|diperbaiki dulu|perlu (diperbaiki|dilengkapi)|dilengkapi)\b/i, 'perbaikan'],
  [/\b(pembayaran|bayar|dibayar|lunas|tagihan|invoice|komisi|pencairan|penarikan|refund)\b/i, 'pembayaran'],
  [/\b(pengingat|jatuh tempo|berakhir|perpanjang|perpanjangan|jangan lupa)\b/i, 'pengingat'],
  [/\b(laporan|rekap|ringkasan)\b/i, 'laporan'],
  [/\b(selamat datang|selamat bergabung|undangan|aktifkan akun|terverifikasi)\b/i, 'sambutan'],
  [/\b(disetujui|polis (sudah )?terbit|polis aktif|e-?polis)\b/i, 'polis'],
  [/\b(pengajuan|order|penawaran|ditinjau|dikirim ulang)\b/i, 'pengajuan'],
  [/\bpolis\b/i, 'polis'],
];

export function designFromSubject(subject: string): EmailDesignKey {
  const s = String(subject ?? '');
  return SUBJECT_RULES.find(([re]) => re.test(s))?.[1] ?? 'kabar';
}

export const isDesignKey = (v: unknown): v is EmailDesignKey =>
  typeof v === 'string' && (EMAIL_DESIGN_KEYS as readonly string[]).includes(v);

/** `subject` = teks subjek sebelum nama dan nomor order ditambahkan. */
export function pickDesign(templateKey: string, subject: string, chosen?: unknown): EmailDesignKey {
  if (isDesignKey(chosen)) return chosen;
  const set = Object.prototype.hasOwnProperty.call(DESIGN_BY_TEMPLATE, templateKey) ? DESIGN_BY_TEMPLATE[templateKey] : 'subjek';
  return isDesignKey(set) ? set : designFromSubject(subject);
}
