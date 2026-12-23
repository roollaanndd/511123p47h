// GlassIcons.tsx — keluarga ikon "Kristal" untuk Portal B2B dan Portal Asuransi
// (v2.57.0, DESIGN_SYSTEM.md §17).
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

const FACET = 0.14;

function make(name: string, draw: (facet: number) => React.ReactNode) {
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
} as const;

export type GlassIconName = keyof typeof GLASS_ICONS;
