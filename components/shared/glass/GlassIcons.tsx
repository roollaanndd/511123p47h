// GlassIcons.tsx — keluarga ikon "Kristal" SurePath (v2.57.0 untuk Portal B2B
// dan Portal Asuransi; v2.62.0 diperluas ke seluruh ID Icon Manager, Agent App
// dan Admin, DESIGN_SYSTEM.md §17.3).
//
// Digambar sendiri di grid 24 dengan garis 1.75 (sama dengan Lucide/AgIcon,
// jadi bisa berdampingan), ujung membulat. Setiap ikon punya satu bidang
// "faset" tipis (`currentColor` 14%) yang memberi kesan kaca bersegi tanpa
// menambah warna: ikon tetap satu warna dan mengikuti warna teks.
//
// Tanda tangan props sama dengan ikon Lucide ({ size, strokeWidth, className }),
// sehingga bisa dipakai di B2BNavItem, PortalTabBar dan PortalSideRail tanpa
// adaptor. Ikon dekoratif: aria-hidden, kecuali `title` diisi.
import React from 'react';

export interface GlassIconProps {
  size?: number | string;
  strokeWidth?: number | string;
  className?: string;
  /** Isi hanya bila ikon berdiri sendiri tanpa label teks. */
  title?: string;
  style?: React.CSSProperties;
}

export const FACET = 0.14;

/** Gambar mentah tiap ikon (tanpa <svg>), dipakai juga oleh AgIcon dan KristalIcon. */
export const KRISTAL_DRAW: Record<string, (facet: number) => React.ReactNode> = {};

function make(name: string, draw: (facet: number) => React.ReactNode) {
  KRISTAL_DRAW[name] = draw;
  const Icon: React.FC<GlassIconProps> = ({ size = 20, strokeWidth = 1.75, className = '', title, style }) => (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`sp-glass-icon sp-glass-icon--${name} ${className}`}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      {title ? <title>{title}</title> : null}
      {draw(FACET)}
    </svg>
  );
  Icon.displayName = `GlassIcon(${name})`;
  return Icon;
}

const facet = (f: number) => ({ fill: 'currentColor', fillOpacity: f, stroke: 'none' as const });

/** Beranda: rumah dengan atap bersegi dan pintu. */
export const GiHome = make('home', (f) => (
  <>
    <path d="M4 10.5 12 4l8 6.5" />
    <path {...facet(f)} d="M6 9.4 12 4.6l6 4.8V20H6z" />
    <path d="M6 9.5V20h12V9.5" />
    <path d="M10 20v-5.2a2 2 0 0 1 4 0V20" />
  </>
));

/** Order unit: mobil dengan tanda tambah. */
export const GiOrderUnit = make('order-unit', (f) => (
  <>
    <path {...facet(f)} d="M3.5 15.5 5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h5.2a2 2 0 0 1 1.8 1.1L17 11l1.5 4.5v1.5h-15z" />
    <path d="M3.5 15.5 5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h5.2a2 2 0 0 1 1.8 1.1L17 11" />
    <path d="M3.5 15.5V18h2v-1.2h7" />
    <path d="M5 11h9.5" />
    <circle cx="7.4" cy="14.2" r=".6" fill="currentColor" stroke="none" />
    <path d="M19 14v6M16 17h6" />
  </>
));

/** Penawaran cepat: label harga dengan kilau. */
export const GiQuote = make('quote', (f) => (
  <>
    <path {...facet(f)} d="M3.5 12.6V5a1.5 1.5 0 0 1 1.5-1.5h7.6l8 8a1.5 1.5 0 0 1 0 2.1l-6.5 6.5a1.5 1.5 0 0 1-2.1 0z" />
    <path d="M3.5 12.6V5a1.5 1.5 0 0 1 1.5-1.5h7.6l8 8a1.5 1.5 0 0 1 0 2.1l-6.5 6.5a1.5 1.5 0 0 1-2.1 0z" />
    <circle cx="8" cy="8" r="1.4" />
    <path d="m11 14.5 3.5-3.5" />
  </>
));

/** Impor massal: tumpukan lembar dengan panah masuk. */
export const GiBulkImport = make('bulk-import', (f) => (
  <>
    <rect {...facet(f)} x="6.5" y="3.5" width="13" height="15" rx="2" />
    <path d="M8.5 3.5h9a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2" />
    <rect x="4.5" y="6" width="11" height="14.5" rx="2" />
    <path d="M10 10v6.2M7.5 13.8l2.5 2.5 2.5-2.5" />
  </>
));

/** Pengajuan: papan klip dengan centang. */
export const GiSubmission = make('submission', (f) => (
  <>
    <rect {...facet(f)} x="5" y="5" width="14" height="16" rx="2.2" />
    <rect x="5" y="5" width="14" height="16" rx="2.2" />
    <path d="M9 5V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v1" />
    <path d="m8.8 13.2 2.2 2.2 4.2-4.4" />
  </>
));

/** Batch: lapisan bertumpuk. */
export const GiBatches = make('batches', (f) => (
  <>
    <path {...facet(f)} d="m12 3.5 8.5 4.3L12 12 3.5 7.8z" />
    <path d="m12 3.5 8.5 4.3L12 12 3.5 7.8z" />
    <path d="m3.5 12 8.5 4.2 8.5-4.2" />
    <path d="m3.5 16.2 8.5 4.3 8.5-4.3" />
  </>
));

/** Penawaran tersimpan: dokumen dengan baris harga. */
export const GiQuotes = make('quotes', (f) => (
  <>
    <path {...facet(f)} d="M6 3.5h8l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1-1.5z" />
    <path d="M14 3.5H6.5A1.5 1.5 0 0 0 5 5v14a1.5 1.5 0 0 0 1.5 1.5h10A1.5 1.5 0 0 0 18 19V7.5z" />
    <path d="M14 3.5v4h4" />
    <path d="M8.5 11.5h7M8.5 14.5h4" />
    <circle cx="14.8" cy="17" r="1.3" />
  </>
));

/** Pembayaran: dompet dengan kartu. */
export const GiPayments = make('payments', (f) => (
  <>
    <path {...facet(f)} d="M4 8h15.5a1 1 0 0 1 1 1v9.5a1.5 1.5 0 0 1-1.5 1.5H5.5A1.5 1.5 0 0 1 4 18.5z" />
    <path d="M4 7.5v11A1.5 1.5 0 0 0 5.5 20H19a1.5 1.5 0 0 0 1.5-1.5V9a1 1 0 0 0-1-1H5.5A1.5 1.5 0 0 1 4 6.5 1.5 1.5 0 0 1 5.5 5H17" />
    <path d="M15.5 12.5h5v3h-5a1.5 1.5 0 0 1 0-3z" />
  </>
));

/** Dokumen & polis: map berisi lembar. */
export const GiDocuments = make('documents', (f) => (
  <>
    <path {...facet(f)} d="M3.5 7.5V18A1.5 1.5 0 0 0 5 19.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z" />
    <path d="M3.5 7v11A1.5 1.5 0 0 0 5 19.5h14a1.5 1.5 0 0 0 1.5-1.5V9.5A1.5 1.5 0 0 0 19 8h-7l-2-2.5H5A1.5 1.5 0 0 0 3.5 7z" />
    <path d="M8 13h8M8 16h5" />
  </>
));

/** Analitik: grafik naik dalam bingkai. */
export const GiAnalytics = make('analytics', (f) => (
  <>
    <path {...facet(f)} d="M4 20h16V14l-4-3.5-4 3-4-4.5-4 4z" />
    <path d="M4 4v16h16" />
    <path d="m4 13 4-4 4 4.5 4-3 4 3.5" />
  </>
));

/** Kalender armada: kalender dengan titik jadwal. */
export const GiCalendar = make('calendar', (f) => (
  <>
    <rect {...facet(f)} x="3.5" y="5" width="17" height="5" rx="0" />
    <rect x="3.5" y="5" width="17" height="15.5" rx="2.2" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <circle cx="8.5" cy="14.5" r=".9" fill="currentColor" stroke="none" />
    <circle cx="12" cy="14.5" r=".9" fill="currentColor" stroke="none" />
    <path d="m14.5 16.5 1.4 1.4 2.6-2.8" />
  </>
));

/** Bengkel rekanan: kunci pas di dalam perisai. */
export const GiWorkshop = make('workshop', (f) => (
  <>
    <path {...facet(f)} d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="M13.8 8.2a2.6 2.6 0 0 0-3.4 3.3l-2.2 2.2 1.4 1.4 2.2-2.2a2.6 2.6 0 0 0 3.3-3.4l-1.4 1.4-1.2-.3-.3-1.2z" />
  </>
));

/** Riwayat aktivitas: jam dengan daftar. */
export const GiAudit = make('audit', (f) => (
  <>
    <circle {...facet(f)} cx="9.5" cy="12" r="6" />
    <circle cx="9.5" cy="12" r="6" />
    <path d="M9.5 9v3l2 1.5" />
    <path d="M17.5 8h3M18 12h2.5M17.5 16h3" />
  </>
));

/** Bantuan: gelembung percakapan dengan tanda tanya. */
export const GiHelp = make('help', (f) => (
  <>
    <path {...facet(f)} d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V17h-.5A1.5 1.5 0 0 1 4 15.5z" />
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V17h-.5A1.5 1.5 0 0 1 4 15.5z" />
    <path d="M10 8.6a2 2 0 1 1 2.6 1.9c-.4.1-.6.5-.6.9v.6" />
    <circle cx="12" cy="14" r=".7" fill="currentColor" stroke="none" />
  </>
));

/** Akun perusahaan: gedung kantor. */
export const GiCompany = make('company', (f) => (
  <>
    <path {...facet(f)} d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 15 5v15.5z" />
    <path d="M5 20.5V5a1.5 1.5 0 0 1 1.5-1.5h7A1.5 1.5 0 0 1 15 5v15.5" />
    <path d="M15 9.5h3.5A1.5 1.5 0 0 1 20 11v9.5" />
    <path d="M3.5 20.5h17" />
    <path d="M8.5 7.5h3M8.5 11h3M8.5 14.5h3" />
  </>
));

/** Polis: perisai dengan lembar dan centang. */
export const GiPolicy = make('policy', (f) => (
  <>
    <path {...facet(f)} d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="m8.8 12 2.2 2.2 4.2-4.4" />
  </>
));

/** Klaim: perisai dengan tanda seru. */
export const GiClaim = make('claim', (f) => (
  <>
    <path {...facet(f)} d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z" />
    <path d="M12 8v4.5" />
    <circle cx="12" cy="15.6" r=".8" fill="currentColor" stroke="none" />
  </>
));

/** Profil penanggung: orang dalam lingkaran. */
export const GiProfile = make('profile', (f) => (
  <>
    <circle {...facet(f)} cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="10" r="2.8" />
    <path d="M6.8 18.2a6 6 0 0 1 10.4 0" />
  </>
));

/** Menu order (kelompok Buat pesanan): kilau dengan tanda tambah. */
export const GiCreate = make('create', (f) => (
  <>
    <rect {...facet(f)} x="3.5" y="3.5" width="17" height="17" rx="5" />
    <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
    <path d="M12 8v8M8 12h8" />
  </>
));

/** Diunggah / e-polis. */
export const GiUpload = make('upload', (f) => (
  <>
    <path {...facet(f)} d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15z" />
    <path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" />
    <path d="M12 15V4.5M8 8.5l4-4 4 4" />
  </>
));

/** Penanda keputusan / menunggu. */
export const GiPending = make('pending', (f) => (
  <>
    <circle {...facet(f)} cx="12" cy="12" r="8.5" />
    <circle cx="12" cy="12" r="8.5" />
    <path d="M12 7.5V12l3 2" />
  </>
));

// ─── Kristal v2.62.0: ikon untuk seluruh ID Icon Manager dan menu Agent App ───
// Digambar sendiri dengan aturan yang sama (grid 24, garis 1.75, satu faset).
// Metode "sampel dulu, lalu set penuh" mengikuti sergiobanhos/generate-icons
// (MIT); tidak ada path yang disalin dari Lucide atau set lain. Lisensi di
// docs/ICON_SYSTEM_AUDIT.md.

const SHIELD_PATH = 'M12 3 4.5 6v5.5c0 4.5 3.2 8 7.5 9.5 4.3-1.5 7.5-5 7.5-9.5V6z';

/** Komisi: koin dengan tanda persen dan koin kedua di belakang. */
export const GiCommission = make('commission', (f) => (
  <>
    <circle {...facet(f)} cx="10" cy="12" r="6.5" />
    <circle cx="10" cy="12" r="6.5" />
    <path d="M12 5.8A6.5 6.5 0 1 1 12 18.2" />
    <path d="m8 14.4 4-4.8" />
    <circle cx="8.2" cy="9.9" r=".9" fill="currentColor" stroke="none" />
    <circle cx="11.8" cy="14.1" r=".9" fill="currentColor" stroke="none" />
  </>
));

/** Notifikasi: lonceng. */
export const GiBell = make('bell', (f) => (
  <>
    <path {...facet(f)} d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
    <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
    <path d="M12 3.5V5" />
  </>
));

/** Jaringan mitra / agen: tiga simpul terhubung. */
export const GiNetwork = make('network', (f) => (
  <>
    <path {...facet(f)} d="M12 6 6 17h12z" />
    <circle cx="12" cy="6" r="2.5" />
    <circle cx="6" cy="17" r="2.5" />
    <circle cx="18" cy="17" r="2.5" />
    <path d="m10.8 8.2-3.6 6.6M13.2 8.2l3.6 6.6M8.5 17h7" />
  </>
));

/** Mobil (tampak samping). */
export const GiCar = make('car', (f) => (
  <>
    <path {...facet(f)} d="M3.5 17v-1.5L5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h7.2a2 2 0 0 1 1.8 1.1L19 11l1.5 4.5V17z" />
    <path d="M3.5 17v-1.5L5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h7.2a2 2 0 0 1 1.8 1.1L19 11l1.5 4.5V17z" />
    <path d="M5 11h14" />
    <path d="M6 17v2h2.5v-2M15.5 17v2H18v-2" />
    <circle cx="7.6" cy="14" r=".8" fill="currentColor" stroke="none" />
    <circle cx="16.4" cy="14" r=".8" fill="currentColor" stroke="none" />
  </>
));

/** Asuransi mobil: mobil dengan perisai. */
export const GiCarShield = make('car-shield', (f) => (
  <>
    <path {...facet(f)} d="M3.5 15.5 5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h5.2a2 2 0 0 1 1.8 1.1L17 11l-2 1v4.8H3.5z" />
    <path d="M3.5 15.5 5 11l1.6-3.2A2 2 0 0 1 8.4 6.7h5.2a2 2 0 0 1 1.8 1.1L17 11" />
    <path d="M3.5 15.5V18h2v-1.2h7" />
    <path d="M5 11h9.5" />
    <circle cx="7.4" cy="14.2" r=".6" fill="currentColor" stroke="none" />
    <path d="M18.5 12.3 15.5 13.5v2.3c0 1.8 1.3 3.2 3 3.9 1.7-.7 3-2.1 3-3.9v-2.3z" />
  </>
));

/** Motor. */
export const GiMotor = make('motor', (f) => (
  <>
    <circle {...facet(f)} cx="6.5" cy="16.5" r="2.8" />
    <circle {...facet(f)} cx="17.5" cy="16.5" r="2.8" />
    <circle cx="6.5" cy="16.5" r="2.8" />
    <circle cx="17.5" cy="16.5" r="2.8" />
    <path d="M9.3 16.5h5.4l-2.2-7H10M12.5 9.5 15 6.5h2.5M14.7 16.5l2-5.2" />
  </>
));

/** Perpanjangan polis: panah memutar dengan centang. */
export const GiRenewal = make('renewal', (f) => (
  <>
    <circle {...facet(f)} cx="12" cy="12" r="7.5" />
    <path d="M19.5 12a7.5 7.5 0 0 1-12.9 5.2" />
    <path d="M4.5 12A7.5 7.5 0 0 1 17.4 6.8" />
    <path d="M17.6 3.5V7h-3.5" />
    <path d="M6.4 20.5V17h3.5" />
    <path d="m9.2 12 2 2 3.6-3.8" />
  </>
));

/** Pathy dan fitur AI: gelembung percakapan dengan kilau. */
export const GiPathy = make('pathy', (f) => (
  <>
    <path {...facet(f)} d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V17h-.5A1.5 1.5 0 0 1 4 15.5z" />
    <path d="M4 5.5A1.5 1.5 0 0 1 5.5 4h13A1.5 1.5 0 0 1 20 5.5v10a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.5V17h-.5A1.5 1.5 0 0 1 4 15.5z" />
    <path d="M12 6.6c.4 2 1.2 2.8 3.2 3.2-2 .4-2.8 1.2-3.2 3.2-.4-2-1.2-2.8-3.2-3.2 2-.4 2.8-1.2 3.2-3.2z" />
    <circle cx="16.4" cy="13.4" r=".75" fill="currentColor" stroke="none" />
  </>
));

/** Percakapan (log Pathy, WhatsApp): gelembung bulat dengan tiga titik. */
export const GiChat = make('chat', (f) => (
  <>
    <path {...facet(f)} d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4.5 19l1-4A7.5 7.5 0 1 1 20 11.5z" />
    <path d="M20 11.5a7.5 7.5 0 0 1-11.2 6.5L4.5 19l1-4A7.5 7.5 0 1 1 20 11.5z" />
    <circle cx="9" cy="11.5" r=".9" fill="currentColor" stroke="none" />
    <circle cx="12.5" cy="11.5" r=".9" fill="currentColor" stroke="none" />
    <circle cx="16" cy="11.5" r=".9" fill="currentColor" stroke="none" />
  </>
));

/** Email. */
export const GiMail = make('mail', (f) => (
  <>
    <rect {...facet(f)} x="3.5" y="5.5" width="17" height="13" rx="2.2" />
    <rect x="3.5" y="5.5" width="17" height="13" rx="2.2" />
    <path d="m4 7 8 6 8-6" />
  </>
));

/** Tarik dana: dompet dengan panah keluar. */
export const GiWithdraw = make('withdraw', (f) => (
  <>
    <path {...facet(f)} d="M3.5 8.5A1.5 1.5 0 0 1 5 7h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 19H5a1.5 1.5 0 0 1-1.5-1.5z" />
    <path d="M3.5 8.5A1.5 1.5 0 0 1 5 7h10a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 15 19H5a1.5 1.5 0 0 1-1.5-1.5z" />
    <path d="M5.5 7 13 4.2l1.3 2.8" />
    <path d="M12.5 11.5h4v3h-4a1.5 1.5 0 0 1 0-3z" />
    <path d="M20.2 9.5V18M18 15.8l2.2 2.2 2.2-2.2" />
  </>
));

/** Peringkat / tier: piala. */
export const GiTrophy = make('trophy', (f) => (
  <>
    <path {...facet(f)} d="M8 4h8v5a4 4 0 0 1-8 0z" />
    <path d="M8 4h8v5a4 4 0 0 1-8 0z" />
    <path d="M8 6H5.5v1a3 3 0 0 0 3 3" />
    <path d="M16 6h2.5v1a3 3 0 0 1-3 3" />
    <path d="M12 13v4" />
    <path d="M8.5 20.5h7" />
    <path d="M9.5 20.5v-1.8a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.8" />
  </>
));

/** Klien / pengguna: dua orang. */
export const GiPeople = make('people', (f) => (
  <>
    <path {...facet(f)} d="M3.5 19.5c.5-3.2 2.9-5 5.5-5s5 1.8 5.5 5z" />
    <circle cx="9" cy="8.5" r="3" />
    <path d="M3.5 19.5c.5-3.2 2.9-5 5.5-5s5 1.8 5.5 5" />
    <path d="M15.5 5.7a3 3 0 0 1 0 5.6" />
    <path d="M17.5 14.8c1.7.6 2.7 2.1 3 4.7" />
  </>
));

/** Produk: kotak. */
export const GiBox = make('box', (f) => (
  <>
    <path {...facet(f)} d="M4 8l8 4.5v8L4 16z" />
    <path d="M12 3.5 20 8v8l-8 4.5L4 16V8z" />
    <path d="M4 8l8 4.5L20 8M12 12.5v8" />
    <path d="m8 5.8 8 4.5" />
  </>
));

/** Barang / gawai: ponsel. */
export const GiGadget = make('gadget', (f) => (
  <>
    <rect {...facet(f)} x="7" y="3" width="10" height="18" rx="2.5" />
    <rect x="7" y="3" width="10" height="18" rx="2.5" />
    <path d="M10.5 6h3" />
    <circle cx="12" cy="17.5" r=".9" fill="currentColor" stroke="none" />
  </>
));

/** Perlindungan diri: orang dengan perisai kecil. */
export const GiPersonalSafety = make('personal-safety', (f) => (
  <>
    <path {...facet(f)} d="M18 11.5 14.5 12.9v2.6c0 2 1.5 3.6 3.5 4.3 2-.7 3.5-2.3 3.5-4.3v-2.6z" />
    <circle cx="10" cy="7.5" r="2.8" />
    <path d="M4.5 19.5c.5-3.4 2.7-5.3 5.5-5.3 1.2 0 2.3.3 3.2 1" />
    <path d="M18 11.5 14.5 12.9v2.6c0 2 1.5 3.6 3.5 4.3 2-.7 3.5-2.3 3.5-4.3v-2.6z" />
  </>
));

/** Perjalanan: koper. */
export const GiTravel = make('travel', (f) => (
  <>
    <rect {...facet(f)} x="4" y="8" width="16" height="12" rx="2.2" />
    <rect x="4" y="8" width="16" height="12" rx="2.2" />
    <path d="M9 8V6a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 6v2" />
    <path d="M8 8v12M16 8v12" />
  </>
));

/** Kesehatan: hati dengan denyut. */
export const GiHealth = make('health', (f) => (
  <>
    <path {...facet(f)} d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z" />
    <path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.3 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z" />
    <path d="M7.5 12.5h2.3l1.2-2.2 2 4.2 1.2-2h2.3" />
  </>
));

/** Endorsement: dokumen dengan pena. */
export const GiEndorse = make('endorse', (f) => (
  <>
    <path {...facet(f)} d="M6 3.5h8l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1-1.5z" />
    <path d="M14 3.5H6.5A1.5 1.5 0 0 0 5 5v14a1.5 1.5 0 0 0 1.5 1.5h10A1.5 1.5 0 0 0 18 19V7.5z" />
    <path d="M14 3.5v4h4" />
    <path d="M8.5 9h3" />
    <path d="m9.5 17.3.5-2.1 4.9-4.9 1.6 1.6-4.9 4.9z" />
  </>
));

/** Pesanan polis: tas belanja dengan centang. */
export const GiOrder = make('order', (f) => (
  <>
    <path {...facet(f)} d="M6.2 8.5h11.6l1 10a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2z" />
    <path d="M6.2 8.5h11.6l1 10a2 2 0 0 1-2 2H7.2a2 2 0 0 1-2-2z" />
    <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
    <path d="m9.8 14.3 1.7 1.7 3.2-3.4" />
  </>
));

/** Rate dan tarif: segel dengan tanda persen. */
export const GiRates = make('rates', (f) => (
  <>
    <path {...facet(f)} d="m12 3.5 2.3 1.7 2.8-.2.9 2.7 2.3 1.6-.9 2.7.9 2.7-2.3 1.6-.9 2.7-2.8-.2-2.3 1.7-2.3-1.7-2.8.2-.9-2.7-2.3-1.6.9-2.7-.9-2.7 2.3-1.6.9-2.7 2.8.2z" />
    <path d="m12 3.5 2.3 1.7 2.8-.2.9 2.7 2.3 1.6-.9 2.7.9 2.7-2.3 1.6-.9 2.7-2.8-.2-2.3 1.7-2.3-1.7-2.8.2-.9-2.7-2.3-1.6.9-2.7-.9-2.7 2.3-1.6.9-2.7 2.8.2z" />
    <path d="m9.2 14.8 5.6-5.6" />
    <circle cx="9.6" cy="9.6" r=".9" fill="currentColor" stroke="none" />
    <circle cx="14.4" cy="14.4" r=".9" fill="currentColor" stroke="none" />
  </>
));

/** Perusahaan asuransi: gedung bertiang. */
export const GiInsurer = make('insurer', (f) => (
  <>
    <path {...facet(f)} d="M4 9.5 12 4l8 5.5z" />
    <path d="M4 9.5 12 4l8 5.5M5.5 9.5h13M4 20h16" />
    <path d="M7 12v5.5M12 12v5.5M17 12v5.5" />
  </>
));

/** Dashboard: ubin tata letak. */
export const GiDashboard = make('dashboard', (f) => (
  <>
    <rect {...facet(f)} x="4" y="4" width="7" height="9" rx="2" />
    <rect x="4" y="4" width="7" height="9" rx="2" />
    <rect x="13" y="4" width="7" height="5" rx="2" />
    <rect x="13" y="11" width="7" height="9" rx="2" />
    <rect x="4" y="15" width="7" height="5" rx="2" />
  </>
));

/** Editor website: jendela peramban. */
export const GiWebsite = make('website', (f) => (
  <>
    <rect {...facet(f)} x="3.5" y="4.5" width="17" height="4" />
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" />
    <path d="M3.5 8.5h17" />
    <circle cx="6.5" cy="6.5" r=".6" fill="currentColor" stroke="none" />
    <circle cx="8.7" cy="6.5" r=".6" fill="currentColor" stroke="none" />
    <path d="M7 12.5h6M7 15.5h10" />
  </>
));

/** Gambar / Icon Manager: bingkai dengan gunung dan matahari. */
export const GiImage = make('image', (f) => (
  <>
    <path {...facet(f)} d="M3.5 17l5-5 4 4 2.5-2.5 5.5 5V18a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18z" />
    <rect x="3.5" y="4.5" width="17" height="15" rx="2.2" />
    <path d="m3.5 17 5-5 4 4 2.5-2.5 5.5 5.5" />
    <circle cx="15.5" cy="9" r="1.6" />
  </>
));

/** Keamanan: perisai dengan gembok. */
export const GiSecurity = make('security', (f) => (
  <>
    <path {...facet(f)} d={SHIELD_PATH} />
    <path d={SHIELD_PATH} />
    <rect x="9" y="11" width="6" height="4.8" rx="1.2" />
    <path d="M10.2 11V9.6a1.8 1.8 0 0 1 3.6 0V11" />
  </>
));

/** Pengaturan / sistem: roda gigi. */
export const GiSettings = make('settings', (f) => (
  <>
    <path {...facet(f)} d="M18.05 9.93 20.43 10.29 20.43 13.71 18.05 14.07 17.75 14.81 19.17 16.75 16.75 19.17 14.81 17.75 14.07 18.05 13.71 20.43 10.29 20.43 9.93 18.05 9.19 17.75 7.25 19.17 4.83 16.75 6.25 14.81 5.95 14.07 3.57 13.71 3.57 10.29 5.95 9.93 6.25 9.19 4.83 7.25 7.25 4.83 9.19 6.25 9.93 5.95 10.29 3.57 13.71 3.57 14.07 5.95 14.81 6.25 16.75 4.83 19.17 7.25 17.75 9.19z" />
    <path d="M18.05 9.93 20.43 10.29 20.43 13.71 18.05 14.07 17.75 14.81 19.17 16.75 16.75 19.17 14.81 17.75 14.07 18.05 13.71 20.43 10.29 20.43 9.93 18.05 9.19 17.75 7.25 19.17 4.83 16.75 6.25 14.81 5.95 14.07 3.57 13.71 3.57 10.29 5.95 9.93 6.25 9.19 4.83 7.25 7.25 4.83 9.19 6.25 9.93 5.95 10.29 3.57 13.71 3.57 14.07 5.95 14.81 6.25 16.75 4.83 19.17 7.25 17.75 9.19z" />
    <circle cx="12" cy="12" r="2.6" />
  </>
));

/** Transaksi: struk bergerigi. */
export const GiReceipt = make('receipt', (f) => (
  <>
    <path {...facet(f)} d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z" />
    <path d="M6 3.5h12v17l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3z" />
    <path d="M9 8h6M9 11.5h6M9 15h3.5" />
  </>
));

/** Semua ikon keluarga Kristal, untuk galeri dan uji. */
export const GLASS_ICONS = {
  home: GiHome,
  orderUnit: GiOrderUnit,
  quote: GiQuote,
  bulkImport: GiBulkImport,
  submission: GiSubmission,
  batches: GiBatches,
  quotes: GiQuotes,
  payments: GiPayments,
  documents: GiDocuments,
  analytics: GiAnalytics,
  calendar: GiCalendar,
  workshop: GiWorkshop,
  audit: GiAudit,
  help: GiHelp,
  company: GiCompany,
  policy: GiPolicy,
  claim: GiClaim,
  profile: GiProfile,
  create: GiCreate,
  upload: GiUpload,
  pending: GiPending,
  commission: GiCommission,
  bell: GiBell,
  network: GiNetwork,
  car: GiCar,
  carShield: GiCarShield,
  motor: GiMotor,
  renewal: GiRenewal,
  pathy: GiPathy,
  chat: GiChat,
  mail: GiMail,
  withdraw: GiWithdraw,
  trophy: GiTrophy,
  people: GiPeople,
  box: GiBox,
  gadget: GiGadget,
  personalSafety: GiPersonalSafety,
  travel: GiTravel,
  health: GiHealth,
  endorse: GiEndorse,
  order: GiOrder,
  rates: GiRates,
  insurer: GiInsurer,
  dashboard: GiDashboard,
  website: GiWebsite,
  image: GiImage,
  security: GiSecurity,
  settings: GiSettings,
  receipt: GiReceipt,
} as const;

export type GlassIconName = keyof typeof GLASS_ICONS;
