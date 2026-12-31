// emailCatalog.ts — katalog template email SurePath (v2.11.0).
//
// Satu sumber untuk SEMUA email transaksional dan kampanye: isi, nada, variabel,
// dan pemicunya. Admin dapat mengubah teks (subjek, judul, pembuka, paragraf,
// tombol, catatan) dan menyalakan/mematikan template lewat Email CRM; struktur
// (tabel data, kode OTP, tautan tombol) tetap milik kode supaya email tidak
// bisa dirusak dari dashboard.
//
// Kontrak:
//   - modul ini MURNI (tanpa Deno/Node API) supaya bisa diuji vitest;
//   - teks dari admin dianggap teks biasa: di-escape SEBELUM variabel
//     disisipkan, hanya `**tebal**` yang diubah menjadi <strong>;
//   - nilai variabel selalu di-escape; subjek dibersihkan dari CR/LF;
//   - tombol hanya dirender bila URL-nya https://;
//   - template `locked` (kode OTP/keamanan) tidak bisa dimatikan;
//   - tampilannya dari emailDesigns.ts (jenis email ke desain) dan
//     emailLayout.ts (susunan kartu). Template baru cukup didaftarkan di sini
//     dan di DESIGN_BY_TEMPLATE; kalau lupa, desainnya mengikuti kata di subjek.
//
// Nada penulisan: hangat, jelas, tidak berlebihan. Satu hal utama per email,
// kalimat pendek, "Anda" (bukan "kamu"), tanpa emoji dan tanpa seruan berlebih.

import {
  renderEmail, paragraphBlock, buttonBlock, calloutBlock, tokenBlock, dataTableBlock, linkHtml, plainEmail,
} from './emailLayout.ts';
import { isDesignKey, pickDesign, type EmailDesignKey } from './emailDesigns.ts';

// Salinan lokal (bukan impor dari email.ts) supaya modul ini bebas Deno dan
// lolos tsc/vitest di sisi Node.
const escapeHtml = (s: string): string =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c));

export type EmailAudience = 'Nasabah' | 'Agen' | 'Insurer' | 'Pengguna' | 'Admin';
export type EmailCategory = 'Akun' | 'Keamanan' | 'Polis' | 'Keuangan' | 'Pengingat' | 'Kampanye';

export interface EmailVarDef { key: string; label: string; sample: string }

export interface EmailTemplateText {
  subject: string;
  preheader: string;
  eyebrow: string;
  heading: string;
  intro: string;
  body: string[];
  callout: string;
  ctaLabel: string;
  note: string;
}

export interface EmailTemplateDef {
  key: string;
  name: string;
  description: string;
  audience: EmailAudience;
  category: EmailCategory;
  /** Kapan email ini dikirim, dalam bahasa admin. */
  trigger: string;
  /** Alur pengirim (lihat FLOW_FROM di email.ts). */
  flow: string;
  /** Tidak boleh dimatikan (kode OTP/keamanan). */
  locked: boolean;
  /**
   * Email tentang satu pengajuan. Subjeknya selalu menyebut pengajuan itu:
   * nama tertanggung, plat (bila ada) dan nomor order ditambahkan saat dirender,
   * juga pada subjek yang diubah admin (keputusan pemilik 30 Des 2026).
   * Nomor KTP/NPWP tidak pernah masuk subjek karena subjek tampil di layar kunci.
   * Batas kirim harian tidak menahannya; Admin tetap bisa mematikannya.
   */
  submission?: boolean;
  vars: EmailVarDef[];
  /** Variabel yang dirender sebagai kode besar. */
  tokenVar?: string;
  /** Variabel berisi URL tombol. Tanpa ini tidak ada tombol. */
  ctaUrlVar?: string;
  /**
   * Kode cadangan untuk tautan (v2.22.0): dirender SETELAH tombol, untuk
   * email yang dibuka di perangkat lain. Kosong atau bukan angka → tidak tampil.
   */
  codeVar?: string;
  /** Tabel data: label tetap, nilai dari variabel. */
  rows?: Array<{ label: string; var: string; emphasis?: boolean }>;
  /** Email singkat berisi kode tidak memakai salam penutup. */
  signoff?: boolean;
  /** Tautan kedua (mis. masuk ke portal) — variabel URL dan label tombol sekunder. */
  secondaryUrlVar?: string;
  secondaryLabel?: string;
  /** Tautan berhenti berlangganan (v2.31.0, wajib untuk email kampanye). */
  unsubscribeUrlVar?: string;
  defaults: EmailTemplateText;
}

export type EmailTemplateOverride = Partial<EmailTemplateText> & {
  enabled?: boolean;
  /** Desain pilihan Admin; '' atau kosong = otomatis (emailDesigns.ts). */
  design?: EmailDesignKey | '';
};

const APP = 'https://myinsurepath.com';

const v = (key: string, label: string, sample: string): EmailVarDef => ({ key, label, sample });

const NAME = v('nama', 'Nama penerima', 'Rina');
const PLATE = v('plat', 'Plat kendaraan (kosong bila bukan kendaraan)', 'B 1234 XYZ');

export const EMAIL_CATALOG: EmailTemplateDef[] = [
  // ── Akun ──────────────────────────────────────────────────────────────────
  {
    key: 'welcome-customer',
    name: 'Selamat datang · Nasabah',
    description: 'Sambutan hangat untuk nasabah baru, satu kali per akun.',
    audience: 'Nasabah', category: 'Akun', flow: 'welcome', locked: false,
    trigger: 'Pertama kali nasabah masuk ke akun barunya.',
    vars: [NAME, v('app_url', 'Tautan aplikasi', APP)],
    ctaUrlVar: 'app_url',
    defaults: {
      subject: 'Selamat datang di SurePath, {{nama}}',
      preheader: 'Akun Anda sudah aktif. Ini yang bisa Anda lakukan lebih dulu.',
      eyebrow: 'Selamat datang',
      heading: 'Halo {{nama}}, selamat datang!',
      intro: 'Terima kasih sudah memilih SurePath. Akun Anda sudah aktif, dan mengurus asuransi kini bisa lebih sederhana.',
      body: [
        '**Simpan semua polis di satu tempat.** Polis dan dokumen Anda bisa dibuka kapan saja dari aplikasi.',
        '**Hitung premi dengan cepat.** Bandingkan produk, lalu ajukan polis langsung dari ponsel Anda.',
      ],
      callout: 'Demi keamanan, SurePath tidak pernah meminta kata sandi atau kode lewat email.',
      ctaLabel: 'Buka SurePath',
      note: '',
    },
  },
  {
    key: 'welcome-agent',
    name: 'Selamat datang · Mitra agen',
    description: 'Sambutan untuk mitra agen baru beserta dua langkah awal.',
    audience: 'Agen', category: 'Akun', flow: 'welcome', locked: false,
    trigger: 'Pertama kali mitra masuk ke akun barunya.',
    vars: [NAME, v('portal_url', 'Tautan portal agen', `${APP}/agapps`)],
    ctaUrlVar: 'portal_url',
    defaults: {
      subject: 'Selamat bergabung di SurePath, {{nama}}',
      preheader: 'Akun mitra Anda aktif. Mulai dari dua langkah ini.',
      eyebrow: 'Mitra SurePath',
      heading: 'Selamat bergabung, {{nama}}!',
      intro: 'Akun mitra Anda sudah aktif. Dua langkah berikut akan membuat Anda siap bertransaksi.',
      body: [
        '**1. Lengkapi profil mitra.** Data diri dan rekening dipakai untuk pencairan komisi.',
        '**2. Buat order pertama.** Pantau statusnya dari portal agen sampai polis terbit.',
      ],
      callout: 'Komisi dicatat otomatis setiap pembayaran nasabah diterima.',
      ctaLabel: 'Buka portal agen',
      note: '',
    },
  },
  {
    key: 'agent-verified',
    name: 'Akun mitra terverifikasi',
    description: 'Kabar baik setelah tim SurePath selesai memverifikasi mitra.',
    audience: 'Agen', category: 'Akun', flow: 'welcome', locked: false,
    trigger: 'Admin menyetujui verifikasi akun mitra.',
    vars: [NAME, v('portal_url', 'Tautan portal agen', `${APP}/agapps`)],
    ctaUrlVar: 'portal_url',
    defaults: {
      subject: 'Akun mitra Anda sudah terverifikasi',
      preheader: 'Anda kini bisa bertransaksi penuh dan menerima komisi.',
      eyebrow: 'Verifikasi akun',
      heading: 'Selamat {{nama}}, akun Anda terverifikasi',
      intro: 'Tim kami sudah memeriksa data Anda dan semuanya lengkap. Akun mitra Anda kini aktif sepenuhnya.',
      body: ['Mulai sekarang Anda dapat membuat penawaran, mengajukan polis, dan menerima komisi penuh dari aplikasi SurePath.'],
      callout: '',
      ctaLabel: 'Mulai bertransaksi',
      note: '',
    },
  },

  {
    key: 'welcome-insurance-admin',
    name: 'Selamat datang · Admin perusahaan asuransi',
    description: 'Sambutan untuk admin dari perusahaan asuransi mitra, berisi tautan atur kata sandi.',
    audience: 'Insurer', category: 'Akun', flow: 'welcome', locked: false,
    trigger: 'Admin SurePath membuat akun Insurance Admin (mode kata sandi manual maupun undangan).',
    vars: [
      NAME,
      v('email', 'Email login', 'nama@asuransi.co.id'),
      v('setup_url', 'Tautan atur kata sandi', `${APP}?reset=1`),
      v('login_url', 'Tautan halaman masuk', `${APP}/admin`),
    ],
    ctaUrlVar: 'setup_url',
    secondaryUrlVar: 'login_url',
    secondaryLabel: 'Buka halaman masuk',
    rows: [{ label: 'Email login', var: 'email', emphasis: true }],
    defaults: {
      subject: 'Akses SurePath untuk perusahaan asuransi Anda',
      preheader: 'Akun admin asuransi Anda sudah dibuat. Atur kata sandi untuk mulai.',
      eyebrow: 'Mitra perusahaan asuransi',
      heading: 'Selamat datang, {{nama}}',
      intro: 'Tim SurePath telah membuat akun admin untuk perusahaan asuransi Anda. Dari akun ini Anda dapat meninjau pengajuan polis, menerbitkan polis, dan memantau klaim nasabah SurePath.',
      body: [
        '**1. Atur kata sandi Anda.** Tekan tombol di bawah untuk membuat kata sandi sendiri. Bila admin kami sudah memberikan kata sandi sementara, Anda tetap bisa memakainya dan akan diminta menggantinya saat masuk pertama.',
        '**2. Masuk ke panel admin.** Gunakan email login di atas di halaman masuk SurePath.',
      ],
      callout: 'Tautan atur kata sandi hanya berlaku sebentar. Bila sudah kedaluwarsa, minta tautan baru lewat "Lupa kata sandi?" di halaman masuk.',
      ctaLabel: 'Atur kata sandi',
      note: 'Email ini dikirim karena akun Anda didaftarkan oleh tim SurePath. Bila Anda tidak mengenal permintaan ini, abaikan email ini.',
    },
  },

  {
    key: 'signup-verify',
    name: 'Verifikasi email pendaftaran',
    description: 'Tautan untuk mengaktifkan akun baru (Nasabah atau Mitra) yang mendaftar sendiri. Selalu aktif.',
    audience: 'Pengguna', category: 'Akun', flow: 'welcome', locked: true,
    trigger: 'Pengunjung mendaftar dengan email dan kata sandi, atau menekan "Kirim ulang email".',
    vars: [NAME, v('verify_url', 'Tautan verifikasi', `${APP}`), v('email', 'Email pendaftar', 'rina@email.com'), v('kode', 'Kode cadangan (8 digit)', '48291537')],
    ctaUrlVar: 'verify_url',
    codeVar: 'kode',
    defaults: {
      subject: 'Aktifkan akun SurePath Anda',
      preheader: 'Satu langkah lagi: tekan tautannya untuk memastikan email ini milik Anda.',
      eyebrow: 'Verifikasi email',
      heading: 'Halo {{nama}}, aktifkan akun Anda',
      intro: 'Terima kasih sudah mendaftar di SurePath dengan {{email}}. Tekan tombol di bawah untuk memastikan email ini milik Anda.',
      body: ['Setelah tombol ditekan, Anda langsung masuk dan bisa memakai akun SurePath. Tautan dan kode di bawah hanya bisa dipakai sekali.'],
      callout: 'Bila Anda tidak mendaftar di SurePath, abaikan email ini. Tidak ada akun yang aktif tanpa tautan ini.',
      ctaLabel: 'Aktifkan akun',
      note: '',
    },
  },
  {
    key: 'account-invite',
    name: 'Undangan akun dari tim SurePath',
    description: 'Undangan untuk akun yang dibuat admin (Mitra, Klien B2B, staf internal), berisi tautan membuat kata sandi. Selalu aktif.',
    audience: 'Pengguna', category: 'Akun', flow: 'welcome', locked: true,
    trigger: 'Admin SurePath membuat akun dengan mode "Kirim undangan".',
    vars: [
      NAME,
      v('peran', 'Peran akun', 'Mitra Agen'),
      v('email', 'Email login', 'rina@email.com'),
      v('setup_url', 'Tautan atur kata sandi', `${APP}?reset=1`),
      v('login_url', 'Tautan halaman masuk', `${APP}/agapps`),
    ],
    ctaUrlVar: 'setup_url',
    secondaryUrlVar: 'login_url',
    secondaryLabel: 'Buka halaman masuk',
    rows: [
      { label: 'Peran', var: 'peran' },
      { label: 'Email login', var: 'email', emphasis: true },
    ],
    defaults: {
      subject: 'Undangan akun SurePath untuk Anda',
      preheader: 'Akun Anda sudah dibuat. Buat kata sandi untuk mulai.',
      eyebrow: 'Undangan akun',
      heading: 'Selamat datang, {{nama}}',
      intro: 'Tim SurePath telah membuatkan akun {{peran}} untuk Anda.',
      body: [
        '**1. Buat kata sandi.** Tekan tombol di bawah untuk membuat kata sandi sendiri.',
        '**2. Masuk.** Gunakan email login di atas di halaman masuk SurePath.',
      ],
      callout: 'Tautan hanya berlaku sebentar. Bila sudah kedaluwarsa, pilih "Lupa kata sandi?" di halaman masuk untuk meminta tautan baru.',
      ctaLabel: 'Buat kata sandi',
      note: 'Email ini dikirim karena akun Anda didaftarkan oleh tim SurePath. Bila Anda tidak mengenal permintaan ini, abaikan email ini.',
    },
  },

  // ── Keamanan ──────────────────────────────────────────────────────────────
  {
    key: 'login-magic-link',
    name: 'Tautan masuk sekali pakai',
    description: 'Tautan masuk yang dikirim ke pemilik akun saat memilih login lewat email.',
    audience: 'Pengguna', category: 'Keamanan', flow: 'password-reset', locked: true,
    trigger: 'Pengguna memilih "Masuk dengan email" di halaman login.',
    vars: [NAME, v('login_url', 'Tautan masuk', `${APP}`), v('menit', 'Masa berlaku (menit)', '60'), v('kode', 'Kode cadangan (8 digit)', '48291537')],
    ctaUrlVar: 'login_url',
    codeVar: 'kode',
    defaults: {
      subject: 'Tautan masuk SurePath Anda',
      preheader: 'Tekan tautannya untuk masuk. Berlaku {{menit}} menit dan hanya bisa dipakai sekali.',
      eyebrow: 'Masuk ke SurePath',
      heading: 'Tautan masuk sekali pakai',
      intro: 'Halo {{nama}}, Anda meminta untuk masuk ke SurePath lewat email.',
      body: ['Tekan tombol di bawah untuk melanjutkan. Tautan ini berlaku {{menit}} menit dan hanya bisa dipakai sekali.'],
      callout: 'Bila Anda tidak meminta ini, abaikan email ini. Tidak ada tindakan lain yang diperlukan.',
      ctaLabel: 'Masuk ke SurePath',
      note: '',
    },
  },

  {
    key: 'password-reset',
    name: 'Atur ulang kata sandi',
    description: 'Tautan untuk membuat kata sandi baru, dikirim lewat Resend.',
    audience: 'Pengguna', category: 'Keamanan', flow: 'password-reset', locked: true,
    trigger: 'Pengguna menekan "Lupa kata sandi?" atau admin mengirim tautan setel ulang.',
    vars: [NAME, v('reset_url', 'Tautan atur ulang', `${APP}?reset=1`), v('kode', 'Kode cadangan (8 digit)', '48291537')],
    ctaUrlVar: 'reset_url',
    codeVar: 'kode',
    defaults: {
      subject: 'Atur ulang kata sandi SurePath Anda',
      preheader: 'Tautan ini hanya berlaku sebentar dan hanya bisa dipakai sekali.',
      eyebrow: 'Keamanan akun',
      heading: 'Atur ulang kata sandi',
      intro: 'Halo {{nama}}, kami menerima permintaan untuk mengatur ulang kata sandi akun SurePath Anda.',
      body: ['Tekan tombol di bawah untuk membuat kata sandi baru. Tautan hanya berlaku sebentar dan hanya bisa dipakai sekali.'],
      callout: 'Bila Anda tidak meminta ini, abaikan email ini. Kata sandi Anda tidak berubah.',
      ctaLabel: 'Buat kata sandi baru',
      note: '',
    },
  },
  {
    key: 'pin-reset',
    name: 'Kode reset PIN agen',
    description: 'Kode 6 digit untuk membuat PIN agen baru. Selalu aktif.',
    audience: 'Agen', category: 'Keamanan', flow: 'pin-reset', locked: true,
    trigger: 'Mitra meminta reset PIN dari portal agen.',
    vars: [NAME, v('kode', 'Kode 6 digit', '482915'), v('menit', 'Masa berlaku (menit)', '10')],
    tokenVar: 'kode', signoff: false,
    defaults: {
      subject: 'Kode reset PIN SurePath Anda',
      preheader: 'Kode berlaku {{menit}} menit. Jangan dibagikan kepada siapa pun.',
      eyebrow: 'Keamanan akun',
      heading: 'Kode untuk mengatur ulang PIN',
      intro: 'Halo {{nama}}, gunakan kode berikut untuk membuat PIN agen yang baru.',
      body: ['Kode berlaku {{menit}} menit dan hanya bisa dipakai sekali. Demi keamanan, jangan bagikan kode ini kepada siapa pun, termasuk yang mengaku dari SurePath.'],
      callout: '',
      ctaLabel: '',
      note: 'Tidak merasa meminta reset PIN? Abaikan email ini. PIN Anda yang lama tetap aman.',
    },
  },
  {
    key: 'insurer-login-code',
    name: 'Kode masuk Insurer Portal',
    description: 'Kode 6 digit untuk masuk ke Insurer Portal lewat email terdaftar. Selalu aktif.',
    audience: 'Insurer', category: 'Keamanan', flow: 'insurer-login', locked: true,
    trigger: 'PIC asuransi meminta kode masuk di halaman login Insurer.',
    vars: [v('nama_insurer', 'Nama perusahaan asuransi', 'Zurich Asuransi Indonesia'), v('kode', 'Kode 6 digit', '739204'), v('menit', 'Masa berlaku (menit)', '10')],
    tokenVar: 'kode', signoff: false,
    defaults: {
      subject: '{{kode}} adalah kode masuk SurePath Anda',
      preheader: 'Kode masuk Insurer Portal: {{kode}}. Berlaku {{menit}} menit.',
      eyebrow: 'Insurer Portal',
      heading: 'Kode masuk Anda',
      intro: 'Gunakan kode ini untuk masuk ke Insurer Portal SurePath sebagai {{nama_insurer}}.',
      body: ['Kode berlaku {{menit}} menit dan hanya bisa dipakai sekali.'],
      callout: '',
      ctaLabel: '',
      note: 'Tidak merasa meminta kode ini? Abaikan email ini. Tidak ada yang bisa masuk tanpa kode di atas.',
    },
  },

  // ── Polis ─────────────────────────────────────────────────────────────────
  {
    key: 'insurer-review',
    name: 'Pengajuan polis menunggu persetujuan',
    description: 'Permintaan persetujuan ke PIC asuransi, lengkap dengan tautan review.',
    audience: 'Insurer', category: 'Polis', flow: 'insurer-review', locked: false, submission: true,
    trigger: 'Order dikirim ke penanggung untuk ditinjau.',
    vars: [
      v('nama_pic', 'Nama PIC', 'Tim Zurich'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'),
      v('premi', 'Total premi', 'Rp 4.850.000'), v('review_url', 'Tautan review', `${APP}/review/contoh`),
      v('portal_url', 'Tautan masuk portal insurer', `${APP}/insurerapp`),
    ],
    ctaUrlVar: 'review_url',
    secondaryUrlVar: 'portal_url',
    secondaryLabel: 'Masuk ke Portal Insurer',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' },
      { label: 'Produk', var: 'produk' }, { label: 'Total premi', var: 'premi', emphasis: true },
    ],
    defaults: {
      subject: 'Pengajuan siap ditinjau',
      preheader: '{{no_order}} atas nama {{nasabah}} siap ditinjau.',
      eyebrow: 'Persetujuan pengajuan',
      heading: 'Ada pengajuan polis yang menunggu keputusan Anda',
      intro: 'Halo {{nama_pic}}, berikut pengajuan baru dari SurePath yang perlu ditinjau.',
      body: [],
      callout: '',
      ctaLabel: 'Tinjau pengajuan',
      note: 'Tautan review berlaku 7 hari. Anda juga bisa masuk ke Portal Insurer dengan kode yang dikirim ke email ini untuk melihat semua pengajuan, menyetujui, meminta informasi tambahan, menolak, dan mengunggah e-polis.',
    },
  },
  {
    key: 'insurer-new-order',
    name: 'Pengajuan baru masuk · Asuransi',
    description: 'Kabar ke admin asuransi begitu ada pengajuan baru untuk asuransinya.',
    audience: 'Insurer', category: 'Polis', flow: 'insurer-review', locked: false, submission: true,
    trigger: 'Order baru dikirim mitra atau nasabah.',
    vars: [
      v('nama_pic', 'Nama PIC', 'Tim OONA'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'),
      v('premi', 'Total premi', 'Rp 4.850.000'), v('portal_url', 'Tautan masuk Portal Asuransi', `${APP}/insurerapp`),
    ],
    ctaUrlVar: 'portal_url',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' },
      { label: 'Produk', var: 'produk' }, { label: 'Total premi', var: 'premi', emphasis: true },
    ],
    defaults: {
      subject: 'Pengajuan baru',
      preheader: 'Pengajuan baru sudah masuk di Portal Asuransi.',
      eyebrow: 'Pengajuan baru',
      heading: 'Ada pengajuan baru untuk Anda',
      intro: 'Halo {{nama_pic}}, pengajuan berikut baru saja masuk. Data, foto dan dokumennya ada di Portal Asuransi.',
      body: ['Di sana Anda bisa menyetujui, meminta foto atau dokumen tambahan, atau menolak dengan alasan. Setelah disetujui, e-polis diunggah di halaman yang sama.'],
      callout: '',
      ctaLabel: 'Buka Portal Asuransi',
      note: 'Masuk dengan alamat email ini. Kodenya dikirim ke email yang sama.',
    },
  },
  {
    key: 'insurer-order-resubmitted',
    name: 'Pengajuan diperbaiki · Asuransi',
    description: 'Kabar bahwa pengajuan yang ditolak atau diminta dilengkapi sudah dikirim ulang.',
    audience: 'Insurer', category: 'Polis', flow: 'insurer-review', locked: false, submission: true,
    trigger: 'Mitra mengirim ulang order setelah ditolak atau diminta melengkapi.',
    vars: [
      v('nama_pic', 'Nama PIC', 'Tim OONA'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'),
      v('alasan', 'Permintaan sebelumnya', 'Foto sisi kanan kurang jelas.'), v('perbaikan', 'Yang diperbaiki', '1 foto atau dokumen baru.'),
      v('portal_url', 'Tautan masuk Portal Asuransi', `${APP}/insurerapp`),
    ],
    ctaUrlVar: 'portal_url',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' },
      { label: 'Catatan Anda', var: 'alasan' }, { label: 'Perbaikan', var: 'perbaikan', emphasis: true },
    ],
    defaults: {
      subject: 'Sudah diperbaiki, menunggu keputusan',
      preheader: 'Pengajuan atas nama {{nasabah}} dikirim ulang.',
      eyebrow: 'Pending',
      heading: 'Pengajuan sudah diperbaiki',
      intro: 'Halo {{nama_pic}}, pengajuan ini sudah diperbaiki sesuai catatan Anda dan menunggu keputusan baru.',
      body: [],
      callout: '',
      ctaLabel: 'Buka Portal Asuransi',
      note: 'Masuk dengan alamat email ini. Kodenya dikirim ke email yang sama.',
    },
  },
  {
    key: 'admin-new-order',
    name: 'Pengajuan baru masuk · Admin SurePath',
    description: 'Kabar ke Admin SurePath begitu ada order baru, dan apakah asuransinya sudah dikabari.',
    audience: 'Admin', category: 'Polis', flow: 'notifications', locked: false, submission: true,
    trigger: 'Order baru dikirim mitra atau nasabah.',
    vars: [
      v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('nasabah', 'Nama nasabah', 'Budi Santoso'),
      v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'), v('asuransi', 'Asuransi', 'OONA Insurance'),
      v('premi', 'Total premi', 'Rp 4.850.000'), v('kabar_asuransi', 'Kabar ke asuransi', 'OONA Insurance juga sudah menerima email ini.'),
      v('admin_url', 'Tautan Admin', `${APP}/admin`),
    ],
    ctaUrlVar: 'admin_url',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' },
      { label: 'Asuransi', var: 'asuransi' }, { label: 'Total premi', var: 'premi', emphasis: true },
    ],
    defaults: {
      subject: 'Pengajuan baru untuk {{asuransi}}',
      preheader: 'Pengajuan atas nama {{nasabah}} baru masuk.',
      eyebrow: 'Order baru',
      heading: 'Ada pengajuan polis baru',
      intro: 'Pengajuan berikut baru masuk dan siap ditinjau.',
      body: ['{{kabar_asuransi}}'],
      callout: '',
      ctaLabel: 'Buka Admin',
      note: '',
    },
  },
  {
    key: 'admin-order-update',
    name: 'Perkembangan order · Admin SurePath',
    description: 'Kabar ke Admin SurePath saat asuransi memutuskan, e-polis terbit, atau mitra mengirim ulang.',
    audience: 'Admin', category: 'Polis', flow: 'notifications', locked: false, submission: true,
    trigger: 'Asuransi menyetujui, menolak, meminta tambahan, mengunggah e-polis, atau mitra mengirim ulang.',
    vars: [
      v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('nasabah', 'Nama nasabah', 'Budi Santoso'),
      v('status', 'Perkembangan', 'Ditolak oleh asuransi'), v('catatan', 'Catatan', 'Foto sisi kanan kurang jelas.'),
      v('admin_url', 'Tautan Admin', `${APP}/admin`),
    ],
    ctaUrlVar: 'admin_url',
    rows: [{ label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'Status', var: 'status', emphasis: true }, { label: 'Catatan', var: 'catatan' }],
    defaults: {
      subject: '{{status}}',
      preheader: '{{nasabah}}: {{status}}.',
      eyebrow: 'Perkembangan order',
      heading: 'Ada perkembangan order',
      intro: 'Order berikut baru saja berubah.',
      body: [],
      callout: '',
      ctaLabel: 'Buka Admin',
      note: '',
    },
  },
  {
    key: 'agent-order-fix',
    name: 'Order perlu diperbaiki · Mitra',
    description: 'Alasan penolakan atau permintaan asuransi, dan ajakan memperbaiki order yang sama.',
    audience: 'Agen', category: 'Polis', flow: 'policies', locked: false, submission: true,
    trigger: 'Order ditolak, atau asuransi meminta foto, dokumen atau penjelasan.',
    vars: [
      NAME, v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('status', 'Status', 'Ditolak, perlu diperbaiki'), v('pemutus', 'Yang memutuskan', 'Asuransi'),
      v('alasan', 'Alasan atau permintaan', 'Foto sisi kanan kurang jelas, mohon foto ulang.'),
      v('portal_url', 'Tautan aplikasi mitra', `${APP}/agapps`),
    ],
    ctaUrlVar: 'portal_url',
    rows: [
      { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'No. order', var: 'no_order' },
      { label: 'Status', var: 'status', emphasis: true }, { label: 'Alasan', var: 'alasan' },
    ],
    defaults: {
      subject: '{{status}}',
      preheader: '{{alasan}}',
      eyebrow: 'Perlu tindakan Anda',
      heading: 'Order ini perlu diperbaiki',
      intro: 'Halo {{nama}}, {{pemutus}} sudah meninjau order nasabah Anda dan meninggalkan catatan di bawah ini.',
      body: ['Buka order di aplikasi, perbaiki data atau tambah fotonya, lalu kirim ulang. Anda tidak perlu mengisi dari awal. Setelah dikirim ulang, statusnya menjadi **Pending** sampai ada keputusan baru.'],
      callout: '',
      ctaLabel: 'Perbaiki order',
      note: '',
    },
  },
  {
    key: 'insurer-reminder',
    name: 'Pengingat persetujuan ke insurer',
    description: 'Pengingat sopan bila pengajuan belum ditinjau (24, 72, dan 120 jam).',
    audience: 'Insurer', category: 'Pengingat', flow: 'insurer-reminder', locked: false, submission: true,
    trigger: 'Pengajuan belum ditinjau setelah 24, 72, dan 120 jam.',
    vars: [
      v('nama_pic', 'Nama PIC', 'Tim Zurich'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('premi', 'Total premi', 'Rp 4.850.000'),
      v('urutan', 'Pengingat ke-', '2'), v('tahap', 'Tahap', 'kedua (72 jam)'),
      v('review_url', 'Tautan review', `${APP}/review/contoh`), v('berlaku_sampai', 'Tautan berlaku sampai', '17 Des 2026'),
      v('portal_url', 'Tautan masuk portal insurer', `${APP}/insurerapp`),
    ],
    ctaUrlVar: 'review_url',
    secondaryUrlVar: 'portal_url',
    secondaryLabel: 'Masuk ke Portal Insurer',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' },
      { label: 'Total premi', var: 'premi', emphasis: true },
    ],
    defaults: {
      subject: 'Pengingat {{urutan}}/3, menunggu keputusan',
      preheader: '{{no_order}} masih menunggu keputusan Anda.',
      eyebrow: 'Pengingat {{urutan}} dari 3',
      heading: 'Pengajuan ini masih menunggu review',
      intro: 'Halo {{nama_pic}}, ini pengingat {{tahap}}. Pengajuan berikut belum sempat ditinjau.',
      body: [],
      callout: '',
      ctaLabel: 'Tinjau sekarang',
      note: 'Tautan berlaku sampai {{berlaku_sampai}}. Bila ada kendala, hubungi tim SurePath.',
    },
  },
  {
    key: 'payment-received',
    name: 'Pembayaran premi diterima · Nasabah',
    description: 'Tanda terima ramah setelah pembayaran premi berhasil.',
    audience: 'Nasabah', category: 'Keuangan', flow: 'policies', locked: false, submission: true,
    trigger: 'Pembayaran premi dikonfirmasi lunas oleh payment gateway.',
    vars: [
      NAME, v('nasabah', 'Nama tertanggung', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'),
      v('jumlah', 'Jumlah dibayar', 'Rp 4.850.000'), v('app_url', 'Tautan aplikasi', APP),
    ],
    ctaUrlVar: 'app_url',
    rows: [
      { label: 'No. order', var: 'no_order' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' },
      { label: 'Jumlah dibayar', var: 'jumlah', emphasis: true },
    ],
    defaults: {
      subject: 'Pembayaran diterima',
      preheader: 'Terima kasih. Pengajuan Anda sedang diproses penanggung.',
      eyebrow: 'Pembayaran diterima',
      heading: 'Terima kasih, pembayaran Anda sudah kami terima',
      intro: 'Halo {{nama}}, premi untuk pesanan Anda sudah lunas. Pengajuan Anda kini diteruskan ke pihak asuransi untuk ditinjau.',
      body: ['Biasanya polis terbit dalam 1 sampai 2 hari kerja. Kami akan mengabari Anda begitu polisnya aktif.'],
      callout: '',
      ctaLabel: 'Lihat pesanan saya',
      note: '',
    },
  },
  {
    key: 'policy-approved',
    name: 'Pengajuan disetujui · Nasabah',
    description: 'Kabar bahwa pengajuan disetujui dan polis sedang diterbitkan.',
    audience: 'Nasabah', category: 'Polis', flow: 'policies', locked: false, submission: true,
    trigger: 'Status order berubah menjadi Disetujui.',
    vars: [NAME, v('nasabah', 'Nama tertanggung', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'), v('app_url', 'Tautan aplikasi', APP)],
    ctaUrlVar: 'app_url',
    rows: [{ label: 'No. order', var: 'no_order' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' }],
    defaults: {
      subject: 'Pengajuan disetujui',
      preheader: 'Polis Anda sedang diterbitkan.',
      eyebrow: 'Pengajuan disetujui',
      heading: 'Pengajuan Anda disetujui',
      intro: 'Halo {{nama}}, pihak asuransi sudah menyetujui pengajuan Anda. Polis sedang disiapkan dan akan segera terbit.',
      body: ['Anda tidak perlu melakukan apa pun. Kami akan memberi kabar lagi begitu polisnya aktif.'],
      callout: '',
      ctaLabel: 'Lihat pesanan saya',
      note: '',
    },
  },
  {
    key: 'policy-issued',
    name: 'Polis terbit · Nasabah',
    description: 'Konfirmasi polis aktif beserta nomor polis.',
    audience: 'Nasabah', category: 'Polis', flow: 'policies', locked: false, submission: true,
    trigger: 'Status order berubah menjadi Polis Diterbitkan.',
    vars: [
      NAME, v('nasabah', 'Nama tertanggung', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('no_polis', 'Nomor polis', 'POL/2026/000123'),
      v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'), v('app_url', 'Tautan aplikasi', APP),
    ],
    ctaUrlVar: 'app_url',
    rows: [{ label: 'No. polis', var: 'no_polis', emphasis: true }, { label: 'No. order', var: 'no_order' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' }],
    defaults: {
      subject: 'Polis terbit',
      preheader: 'Perlindungan Anda kini aktif. e-Polis bisa diunduh di aplikasi.',
      eyebrow: 'Polis terbit',
      heading: 'Polis Anda sudah aktif',
      intro: 'Halo {{nama}}, kabar baik: polis Anda resmi terbit dan perlindungan Anda sudah berjalan.',
      body: ['e-Polis dapat diunduh kapan saja dari aplikasi SurePath. Simpan nomor polis di atas untuk keperluan klaim.'],
      callout: 'Butuh mengajukan klaim? Buka aplikasi dan pilih menu Klaim.',
      ctaLabel: 'Buka e-Polis',
      note: '',
    },
  },
  {
    key: 'order-rejected',
    name: 'Pengajuan belum dapat disetujui · Nasabah',
    description: 'Penyampaian yang empatik bila pengajuan ditolak, lengkap dengan catatan.',
    audience: 'Nasabah', category: 'Polis', flow: 'policies', locked: false, submission: true,
    trigger: 'Order yang dibeli nasabah sendiri ditolak. Untuk order mitra, kabarnya ke mitra dulu.',
    vars: [NAME, v('nasabah', 'Nama tertanggung', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'), v('catatan', 'Catatan penanggung', 'Dokumen STNK kurang jelas.'), v('app_url', 'Tautan aplikasi', APP)],
    ctaUrlVar: 'app_url',
    rows: [{ label: 'No. order', var: 'no_order' }, { label: 'Plat', var: 'plat' }, { label: 'Produk', var: 'produk' }, { label: 'Catatan', var: 'catatan' }],
    defaults: {
      subject: 'Pengajuan belum dapat disetujui',
      preheader: 'Pengajuan Anda belum dapat disetujui. Ini langkah selanjutnya.',
      eyebrow: 'Pembaruan pengajuan',
      heading: 'Pengajuan Anda belum dapat disetujui',
      intro: 'Halo {{nama}}, mohon maaf, pihak asuransi belum dapat menyetujui pengajuan Anda kali ini.',
      body: ['Anda dapat menghubungi agen Anda atau tim SurePath untuk membahas pilihan lain. Kami siap membantu mencarikan solusi yang paling sesuai.'],
      callout: '',
      ctaLabel: 'Hubungi kami lewat aplikasi',
      note: '',
    },
  },
  {
    key: 'agent-order-update',
    name: 'Perubahan status order · Mitra',
    description: 'Pembaruan status order untuk agen yang menangani nasabah.',
    audience: 'Agen', category: 'Polis', flow: 'policies', locked: false, submission: true,
    trigger: 'Status order berubah menjadi Disetujui atau polisnya terbit.',
    vars: [
      NAME, v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE,
      v('status', 'Status baru', 'Polis Diterbitkan'), v('catatan', 'Catatan', 'Polis terbit dengan nomor POL/2026/000123.'),
      v('portal_url', 'Tautan portal agen', `${APP}/agapps`),
    ],
    ctaUrlVar: 'portal_url',
    rows: [{ label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'No. order', var: 'no_order' }, { label: 'Status', var: 'status', emphasis: true }],
    defaults: {
      subject: '{{status}}',
      preheader: 'Status order {{nasabah}} berubah menjadi {{status}}.',
      eyebrow: 'Pembaruan order',
      heading: 'Status order berubah',
      intro: 'Halo {{nama}}, ada perkembangan untuk order nasabah Anda.',
      body: ['{{catatan}}'],
      callout: '',
      ctaLabel: 'Buka portal agen',
      note: '',
    },
  },
  {
    key: 'agent-payment-received',
    name: 'Pembayaran nasabah diterima · Mitra',
    description: 'Kabar untuk agen bahwa nasabahnya sudah membayar.',
    audience: 'Agen', category: 'Keuangan', flow: 'policies', locked: false, submission: true,
    trigger: 'Pembayaran premi nasabah dikonfirmasi lunas.',
    vars: [NAME, v('nasabah', 'Nama nasabah', 'Budi Santoso'), v('no_order', 'Nomor order', 'ORD-2026-0142'), PLATE, v('jumlah', 'Jumlah dibayar', 'Rp 4.850.000'), v('portal_url', 'Tautan portal agen', `${APP}/agapps`)],
    ctaUrlVar: 'portal_url',
    rows: [{ label: 'Nasabah', var: 'nasabah' }, { label: 'Plat', var: 'plat' }, { label: 'No. order', var: 'no_order' }, { label: 'Premi lunas', var: 'jumlah', emphasis: true }],
    defaults: {
      subject: 'Pembayaran nasabah diterima',
      preheader: 'Premi lunas. Order diteruskan ke penanggung.',
      eyebrow: 'Pembayaran diterima',
      heading: 'Pembayaran nasabah Anda sudah lunas',
      intro: 'Halo {{nama}}, premi untuk order berikut sudah kami terima dan order diteruskan ke penanggung.',
      body: ['Komisi Anda dicatat otomatis begitu polis terbit.'],
      callout: '',
      ctaLabel: 'Pantau order',
      note: '',
    },
  },

  // ── Keuangan ──────────────────────────────────────────────────────────────
  {
    key: 'withdrawal-approved',
    name: 'Pencairan komisi disetujui · Mitra',
    description: 'Pemberitahuan pencairan komisi sudah disetujui dan diproses.',
    audience: 'Agen', category: 'Keuangan', flow: 'notifications', locked: false,
    trigger: 'Tim Finance menyetujui penarikan komisi.',
    vars: [NAME, v('jumlah', 'Jumlah pencairan', 'Rp 2.500.000'), v('portal_url', 'Tautan portal agen', `${APP}/agapps`)],
    ctaUrlVar: 'portal_url',
    rows: [{ label: 'Jumlah pencairan', var: 'jumlah', emphasis: true }],
    defaults: {
      subject: 'Pencairan komisi {{jumlah}} sudah disetujui',
      preheader: 'Dana sedang diproses ke rekening terdaftar Anda.',
      eyebrow: 'Pencairan komisi',
      heading: 'Pencairan komisi Anda disetujui',
      intro: 'Halo {{nama}}, tim Finance sudah menyetujui penarikan Anda. Dana sedang diproses ke rekening yang terdaftar.',
      body: ['Waktu tiba di rekening bergantung pada bank Anda, umumnya dalam 1 hari kerja.'],
      callout: '',
      ctaLabel: 'Lihat riwayat dompet',
      note: '',
    },
  },

  // ── Pengingat ─────────────────────────────────────────────────────────────
  {
    key: 'renewal-reminder',
    name: 'Pengingat perpanjangan polis · Nasabah',
    description: 'Pengingat lembut agar polis diperpanjang sebelum jatuh tempo.',
    audience: 'Nasabah', category: 'Pengingat', flow: 'policies', locked: false,
    trigger: 'Polis mendekati jatuh tempo (sesuai jadwal pengingat).',
    vars: [
      NAME, v('no_polis', 'Nomor polis', 'POL/2026/000123'), v('produk', 'Produk', 'Asuransi Kendaraan Comprehensive'),
      v('penanggung', 'Penanggung', 'Zurich Asuransi Indonesia'), v('jatuh_tempo', 'Jatuh tempo', '30 Des 2026'),
      v('app_url', 'Tautan aplikasi', APP),
    ],
    ctaUrlVar: 'app_url',
    rows: [
      { label: 'No. polis', var: 'no_polis' }, { label: 'Produk', var: 'produk' },
      { label: 'Penanggung', var: 'penanggung' }, { label: 'Jatuh tempo', var: 'jatuh_tempo', emphasis: true },
    ],
    defaults: {
      subject: 'Polis Anda akan berakhir pada {{jatuh_tempo}}',
      preheader: 'Perpanjang sebelum jatuh tempo agar perlindungan tidak terputus.',
      eyebrow: 'Perpanjangan polis',
      heading: 'Saatnya memperpanjang polis Anda',
      intro: 'Halo {{nama}}, perlindungan dari polis berikut akan segera berakhir.',
      body: ['Perpanjang sebelum jatuh tempo agar perlindungan Anda tetap berjalan tanpa jeda. Hubungi agen Anda atau buka aplikasi untuk penawaran terbaik.'],
      callout: '',
      ctaLabel: 'Perpanjang polis',
      note: '',
    },
  },

  // ── Kampanye ──────────────────────────────────────────────────────────────
  {
    key: 'campaign',
    name: 'Kampanye & pengumuman',
    description: 'Dasar untuk pengumuman layanan ke pengguna. Isi ditulis di tab Kampanye.',
    audience: 'Pengguna', category: 'Kampanye', flow: 'notifications', locked: false,
    trigger: 'Dikirim manual oleh admin dari tab Kampanye.',
    vars: [NAME, v('cta_url', 'Tautan tombol', APP), v('unsub_url', 'Tautan berhenti berlangganan', `${APP}/berhenti-langganan`)],
    ctaUrlVar: 'cta_url',
    unsubscribeUrlVar: 'unsub_url',
    defaults: {
      subject: 'Kabar terbaru dari SurePath',
      preheader: 'Ada informasi yang perlu Anda ketahui.',
      eyebrow: 'Pengumuman',
      heading: 'Halo {{nama}}',
      intro: 'Ada kabar terbaru dari SurePath untuk Anda.',
      body: [],
      callout: '',
      ctaLabel: 'Buka SurePath',
      note: 'Anda menerima pengumuman layanan ini karena memiliki akun SurePath.',
    },
  },
];

export const EMAIL_CATALOG_BY_KEY: Record<string, EmailTemplateDef> =
  Object.fromEntries(EMAIL_CATALOG.map((t) => [t.key, t]));

export const TEXT_LIMITS: Record<keyof EmailTemplateText, number> = {
  subject: 150, preheader: 200, eyebrow: 60, heading: 150, intro: 600,
  body: 1500, callout: 400, ctaLabel: 40, note: 400,
};

const TEXT_KEYS = Object.keys(TEXT_LIMITS) as Array<keyof EmailTemplateText>;

/** Bersihkan override dari klien: hanya kunci dikenal, string, dipotong, tanpa kontrol. */
export function sanitizeOverride(input: unknown): EmailTemplateOverride {
  const out: EmailTemplateOverride = {};
  if (!input || typeof input !== 'object') return out;
  const src = input as Record<string, unknown>;
  if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
  if (src.design === '' || isDesignKey(src.design)) out.design = src.design;
  const clean = (s: unknown, max: number) =>
    String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').replace(/\r\n?/g, '\n').trim().slice(0, max);
  for (const k of TEXT_KEYS) {
    if (!(k in src)) continue;
    if (k === 'body') {
      const arr = Array.isArray(src.body) ? src.body : [];
      out.body = arr.slice(0, 6).map((p) => clean(p, TEXT_LIMITS.body)).filter(Boolean);
    } else {
      (out as Record<string, unknown>)[k] = clean(src[k], TEXT_LIMITS[k]);
    }
  }
  return out;
}

/** Gabungkan bawaan + override; override kosong untuk teks wajib jatuh ke bawaan. */
export function mergeText(def: EmailTemplateDef, override?: EmailTemplateOverride): EmailTemplateText {
  const merged: EmailTemplateText = { ...def.defaults, body: [...def.defaults.body] };
  if (!override) return merged;
  for (const k of TEXT_KEYS) {
    const val = override[k];
    if (val === undefined) continue;
    if (k === 'body') merged.body = (val as string[]).slice();
    else if (typeof val === 'string' && (val !== '' || k === 'callout' || k === 'note' || k === 'ctaLabel')) {
      (merged as unknown as Record<string, unknown>)[k] = val;
    }
  }
  return merged;
}

const PLACEHOLDER = /\{\{\s*([a-z_]+)\s*\}\}/g;

/** Subjek: teks biasa, variabel apa adanya, tanpa CR/LF. */
function plain(text: string, vars: Record<string, string>): string {
  return text.replace(PLACEHOLDER, (_m, k: string) => vars[k] ?? '').replace(/[\r\n]+/g, ' ').trim();
}

const squash = (s: string) => s.replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
const words = (s: string) => ` ${squash(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;

/** NIK dan NPWP (13 angka atau lebih) yang terlanjur diketik di nama atau pelat tidak masuk subjek. */
const withoutIdNumbers = (vars: Record<string, string>): Record<string, string> => ({
  ...vars,
  ...Object.fromEntries(['nasabah', 'plat'].map((k) => [k, squash(String(vars[k] ?? '').replace(/\d(?:[\s.\/-]{0,3}\d){12,}/g, ' '))])),
});

/**
 * Satu aturan subjek untuk semua email pengajuan:
 *   {kabar}: {nama tertanggung} · {plat} · {nomor order}
 * Kabarnya di depan supaya tetap terbaca di daftar email HP. Bagian yang sudah
 * ada di teksnya (subjek ubahan admin) tidak diulang.
 */
export function submissionSubject(text: string, rawVars: Record<string, string>): string {
  const vars = withoutIdNumbers(rawVars);
  const base = squash(text).replace(/[\s:·,.-]+$/, '');
  const refs = [vars.nasabah, vars.plat, vars.no_order]
    .map((x) => squash(String(x ?? '')).slice(0, 60).trim())
    .filter((x) => x && !words(base).includes(words(x)));
  if (!refs.length) return base;
  return base ? `${base}: ${refs.join(' · ')}` : refs.join(' · ');
}

/** Teks HTML: escape dulu, lalu variabel (juga di-escape), lalu **tebal**. */
function rich(text: string, vars: Record<string, string>): string {
  const withVars = escapeHtml(text).replace(PLACEHOLDER, (_m, k: string) => escapeHtml(vars[k] ?? ''));
  return withVars.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>');
}

/** Kalimat pengantar kode cadangan (HTML aman, tanpa variabel). */
export const CODE_LEAD = 'Membuka email ini di perangkat lain? Masukkan kode berikut di layar SurePath yang sedang terbuka:';

const isHttps = (u: string) => /^https:\/\/[^\s"'<>]+$/i.test(u);

export interface RenderedEmail { subject: string; html: string; text: string; design: EmailDesignKey }

/** Desain yang dipakai sebuah template untuk isi ini. Subjek dibaca sebelum nama nasabah ditambahkan. */
export function catalogDesign(def: EmailTemplateDef, override: EmailTemplateOverride | undefined, vars: Record<string, string>): EmailDesignKey {
  return pickDesign(def.key, plain(mergeText(def, override).subject, vars), override?.design);
}

export function renderCatalogEmail(
  def: EmailTemplateDef,
  override: EmailTemplateOverride | undefined,
  vars: Record<string, string>,
): RenderedEmail {
  const t = mergeText(def, override);
  const val = (k: string) => String(vars[k] ?? '');

  const design = catalogDesign(def, override, vars);

  const blocks: string[] = [];
  if (def.tokenVar) blocks.push(tokenBlock(escapeHtml(val(def.tokenVar)), design));
  if (def.rows?.length) {
    const rows = def.rows
      .map((r) => ({ label: escapeHtml(r.label), value: escapeHtml(val(r.var)), emphasis: r.emphasis }))
      .filter((r) => r.value !== '');
    if (rows.length) blocks.push(dataTableBlock(rows, design));
  }
  for (const p of t.body) {
    // Kosong? Diperiksa dari teks mentah (bukan dengan membuang tag dari HTML).
    if (plain(p, vars).replace(/\*\*/g, '').trim()) blocks.push(paragraphBlock(rich(p, vars), design));
  }
  const ctaUrl = def.ctaUrlVar ? val(def.ctaUrlVar) : '';
  const hasCta = Boolean(t.ctaLabel && ctaUrl && isHttps(ctaUrl));
  if (hasCta) blocks.push(buttonBlock(escapeHtml(ctaUrl), rich(t.ctaLabel, vars)));
  // Kode cadangan hanya menyertai tombol: tanpa tautan, kode juga tidak ada.
  const code = def.codeVar ? val(def.codeVar) : '';
  // 6–10 angka: rentang yang bisa disetel Supabase Auth (produksi: 8).
  const hasCode = hasCta && /^\d{6,10}$/.test(code);
  if (hasCode) {
    blocks.push(paragraphBlock(CODE_LEAD));
    blocks.push(tokenBlock(code, design));
  }
  const secUrl = def.secondaryUrlVar ? val(def.secondaryUrlVar) : '';
  const hasSecondary = Boolean(def.secondaryLabel && secUrl && isHttps(secUrl));
  if (hasSecondary) {
    blocks.push(paragraphBlock(`Atau ${linkHtml(escapeHtml(secUrl), escapeHtml(def.secondaryLabel as string))} untuk mengelola semua pengajuan Anda.`));
  }
  if (t.callout) blocks.push(calloutBlock(rich(t.callout, vars), design));

  const unsubUrl = def.unsubscribeUrlVar ? val(def.unsubscribeUrlVar) : '';
  const hasUnsub = Boolean(unsubUrl && isHttps(unsubUrl));
  if (hasUnsub) {
    blocks.push(paragraphBlock(`Tidak ingin menerima pengumuman dan penawaran lagi? ${linkHtml(escapeHtml(unsubUrl), 'Berhenti berlangganan')}. Email tentang polis, tagihan, dan klaim Anda tetap dikirim.`));
  }

  const subject = def.submission ? submissionSubject(plain(t.subject, withoutIdNumbers(vars)), vars) : plain(t.subject, vars);
  const lines = [
    plain(t.heading, vars), '', plain(t.intro, vars), '',
    ...(def.tokenVar ? [`Kode: ${val(def.tokenVar)}`, ''] : []),
    ...(def.rows ?? []).filter((r) => val(r.var)).map((r) => `${r.label}: ${val(r.var)}`),
    ...(def.rows?.length ? [''] : []),
    ...t.body.map((p) => plain(p, vars).replace(/\*\*/g, '')).filter(Boolean).flatMap((p) => [p, '']),
    ...(hasCta ? [`${plain(t.ctaLabel, vars)}: ${ctaUrl}`, ''] : []),
    ...(hasCode ? [CODE_LEAD, `Kode: ${code}`, ''] : []),
    ...(hasSecondary ? [`${def.secondaryLabel}: ${secUrl}`, ''] : []),
    ...(t.callout ? [plain(t.callout, vars).replace(/\*\*/g, ''), ''] : []),
    ...(t.note ? [plain(t.note, vars)] : []),
    ...(hasUnsub ? ['', `Berhenti berlangganan pengumuman dan penawaran: ${unsubUrl}`] : []),
    '', 'Salam hangat,', 'Tim SurePath', 'PT Ruang Proteksi Indonesia · myinsurepath.com',
  ];
  const text = lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  let html: string;
  try {
    html = renderEmail({
      title: escapeHtml(subject),
      preheader: rich(t.preheader, vars),
      eyebrow: rich(t.eyebrow, vars),
      heading: rich(t.heading, vars),
      intro: rich(t.intro, vars),
      blocks,
      note: t.note ? rich(t.note, vars) : undefined,
      signoff: def.signoff,
      design,
    });
  } catch {
    // Kode masuk dan kabar polis tidak boleh tertahan karena tampilannya.
    html = plainEmail(text);
  }
  return { subject, html, text, design };
}

/** Variabel contoh untuk pratinjau dan email uji. */
export function sampleVars(def: EmailTemplateDef): Record<string, string> {
  return Object.fromEntries(def.vars.map((x) => [x.key, x.sample]));
}
