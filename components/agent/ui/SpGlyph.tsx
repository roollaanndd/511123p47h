// SpGlyph — ikon DNA "Jalur Perlindungan" untuk Apps Mitra (tahap 2).
//
// Semua bentuk diambil dari logo SurePath:
// - Perisai lembut: bentuk ubin ikon dan tombol Jual di dock.
// - Tunas daun (#8DC63F): satu aksen per ikon untuk tindakan dan sukses.
// - Emas (#E0A23A): hanya untuk uang dan level Mitra.
//
// Kisi 32, badan putih, garis hutan 1.8. Murni presentasional.
// `managedId` menjaga Icon Manager admin tetap berlaku: bila admin mengunggah
// gambar untuk id itu, gambar admin yang tampil di dalam ubin perisai.

import React, { useEffect, useState } from 'react';
import { useAdminIcon } from './AgIcon';

const S = '#187038';
const L = '#8DC63F';
const G = '#E0A23A';
const W = '#FFFFFF';

const LEAF = 'M0 0 C0.4 -3.4 2.8 -5.6 6.4 -5.8 C6.2 -2.2 3.8 0.2 0 0 Z';
const Leaf: React.FC<{ x: number; y: number; s?: number; rot?: number }> = ({ x, y, s = 1, rot = 0 }) => (
  <path transform={`translate(${x} ${y}) rotate(${rot}) scale(${s})`} d={LEAF} fill={L} stroke="none" />
);
const DOC = 'M9 4.5 H18.5 L24 10 V25.5 C24 26.3 23.3 27 22.5 27 H9 C8.2 27 7.5 26.3 7.5 25.5 V6 C7.5 5.2 8.2 4.5 9 4.5 Z';

/** Perisai lembut di viewBox 56 (dari lengkung logo). */
export const SP_SHIELD =
  'M28 3 C40.5 3 50 5 51.5 14 C52.3 19 52.5 24 52.2 30 C51.5 42 41.5 49.5 28 53 '
  + 'C14.5 49.5 4.5 42 3.8 30 C3.5 24 3.7 19 4.5 14 C6 5 15.5 3 28 3 Z';

const GLYPHS = {
  // ── Produk ──
  motor: <>
    <path d="M8 22 L12.5 13.5 H19 L24 22" fill="none" />
    <path d="M19 13.5 L20.6 9.5 H24" fill="none" />
    <circle cx="8" cy="22" r="4.6" /><circle cx="24" cy="22" r="4.6" />
    <path d="M11 13.4 H17" stroke={L} strokeWidth="3.2" />
    <circle cx="8" cy="22" r="1.3" fill={S} stroke="none" /><circle cx="24" cy="22" r="1.3" fill={S} stroke="none" />
  </>,
  mobil: <>
    <path d="M4.5 21 V16.6 C4.5 15.6 5 14.9 5.8 14.5 L9 9.6 C9.4 9 10 8.6 10.8 8.6 H21.2 C22 8.6 22.6 9 23 9.6 L26.2 14.5 C27 14.9 27.5 15.6 27.5 16.6 V21 Z" />
    <path d="M10 14 L11.8 11.2 H20.2 L22 14 Z" fill={L} stroke="none" />
    <circle cx="10" cy="21.6" r="3.1" /><circle cx="22" cy="21.6" r="3.1" />
  </>,
  sehat: <>
    <path d="M16 26 C10 22.2 5 18.6 5 13 C5 9.7 7.5 7.5 10.4 7.5 C12.6 7.5 14.6 8.8 16 10.8 C17.4 8.8 19.4 7.5 21.6 7.5 C24.5 7.5 27 9.7 27 13 C27 18.6 22 22.2 16 26 Z" />
    <path d="M8.5 15.5 H12 L14 12 L17 19 L19 15.5 H23.5" fill="none" stroke={L} strokeWidth="2.3" />
  </>,
  jalan: <>
    <path d="M4.5 28 C7.5 27.4 9.2 26 10.2 24.2" fill="none" stroke={L} strokeWidth="2.2" strokeDasharray="0.1 3.4" />
    <path d="M26.6 6.2 C27.6 6.6 27.6 7.9 26.9 8.6 L22.2 13.3 L25 24 L22.9 26.1 L17.9 17.3 L13.9 21.3 L14.5 24.9 L12.9 26.5 L10.7 22.3 L6.5 20.1 L8.1 18.5 L11.7 19.1 L15.7 15.1 L6.9 10.1 L9 8 L19.7 10.8 L23.6 6.9 C24.4 6.1 25.6 5.8 26.6 6.2 Z" />
  </>,
  gadget: <>
    <rect x="9" y="3.8" width="14" height="24.4" rx="3.4" />
    <rect x="11.6" y="7.4" width="8.8" height="13.2" rx="1.6" fill={L} stroke="none" />
    <path d="M14.4 24.4 H17.6" fill="none" />
  </>,
  hitung: <>
    <rect x="8" y="4.5" width="16" height="23" rx="3.6" />
    <rect x="11" y="8" width="10" height="5" rx="1.6" fill={L} stroke="none" />
    <g fill={S} stroke="none">
      <circle cx="12" cy="17.4" r="1.35" /><circle cx="16" cy="17.4" r="1.35" /><circle cx="20" cy="17.4" r="1.35" />
      <circle cx="12" cy="22" r="1.35" /><circle cx="16" cy="22" r="1.35" />
    </g>
    <circle cx="20" cy="22" r="1.6" fill={L} stroke="none" />
  </>,
  pdf: <>
    <path d={DOC} />
    <path d="M18.5 4.5 V10 H24" fill="none" />
    <rect x="5" y="15.2" width="14" height="7.4" rx="2" fill={L} stroke="none" />
    <path d="M8.2 21 V17 H9.6 C10.4 17 10.9 17.5 10.9 18.2 C10.9 18.9 10.4 19.4 9.6 19.4 H8.2 M12.6 21 V17 H13.6 C14.8 17 15.4 17.8 15.4 19 C15.4 20.2 14.8 21 13.6 21 Z" fill="none" stroke="#FFFFFF" strokeWidth="1.2" />
  </>,
  lain: <>
    <rect x="5.5" y="5.5" width="9" height="9" rx="3" /><rect x="17.5" y="5.5" width="9" height="9" rx="3" />
    <rect x="5.5" y="17.5" width="9" height="9" rx="3" /><rect x="17.5" y="17.5" width="9" height="9" rx="3" fill={L} stroke="none" />
  </>,
  // ── Layanan ──
  polis: <>
    <path d="M16 4 L25.5 7.4 V14.8 C25.5 20.6 21.6 24.9 16 27 C10.4 24.9 6.5 20.6 6.5 14.8 V7.4 Z" />
    <path d="M11.6 15.6 L14.6 18.6 L20.6 12.6" fill="none" stroke={L} strokeWidth="2.6" />
  </>,
  klien: <>
    <circle cx="21.5" cy="12.6" r="3" fill={L} stroke="none" />
    <path d="M17.6 19.4 C18.7 18.6 20 18.2 21.5 18.2 C24.6 18.2 26.8 20.6 26.8 24.6 H18.6" />
    <circle cx="12" cy="11.2" r="3.6" />
    <path d="M5.4 25 C5.4 20.6 8.3 18 12 18 C15.7 18 18.6 20.6 18.6 25 Z" />
  </>,
  jiwa: <>
    <circle cx="21.5" cy="13.6" r="2.9" />
    <path d="M16.8 20.2 C18 19.1 19.6 18.6 21.5 18.6 C24.6 18.6 26.8 21 26.8 25 H17.5" />
    <circle cx="12" cy="11.2" r="3.6" />
    <path d="M5.4 25 C5.4 20.6 8.3 18 12 18 C15.7 18 18.6 20.6 18.6 25 Z" />
    <Leaf x={22.5} y={8.6} s={0.9} rot={-10} />
  </>,
  klaim: <>
    <path d={DOC} />
    <path d="M18.5 4.5 V10 H24" fill="none" /><path d="M11 14 H19 M11 18 H15.5" fill="none" />
    <circle cx="22.6" cy="23" r="5.6" fill={L} stroke="#FFFFFF" strokeWidth="1.6" />
    <path d="M20.2 23 L21.9 24.7 L25.1 21.4" fill="none" stroke="#FFFFFF" strokeWidth="1.9" />
  </>,
  ulang: <>
    <circle cx="16" cy="16" r="9.6" stroke="none" />
    <path d="M25.4 14 A9.6 9.6 0 0 0 8.3 10.4" fill="none" /><path d="M6.6 18 A9.6 9.6 0 0 0 23.7 21.6" fill="none" />
    <path d="M8 5.8 V10.8 H13" fill="none" /><path d="M24 26.2 V21.2 H19" fill="none" />
    <Leaf x={13.4} y={19.2} />
  </>,
  ubah: <>
    <path d="M8.5 4.5 H17.5 L22.5 9.5 V25.5 C22.5 26.3 21.8 27 21 27 H8.5 C7.7 27 7 26.3 7 25.5 V6 C7 5.2 7.7 4.5 8.5 4.5 Z" />
    <path d="M17.5 4.5 V9.5 H22.5" fill="none" /><path d="M10.5 14 H17 M10.5 18 H14" fill="none" />
    <path d="M16.6 25.2 L17.5 21.2 L25 13.7 C25.8 12.9 27.1 12.9 27.9 13.7 C28.7 14.5 28.7 15.8 27.9 16.6 L20.4 24.1 Z" fill={L} />
  </>,
  jaringan: <>
    <path d="M16 10.6 L9 21 M16 10.6 L23 21 M10.6 23.4 H21.4" fill="none" />
    <circle cx="16" cy="8.4" r="4" fill={L} />
    <circle cx="8" cy="23.4" r="3.8" /><circle cx="24" cy="23.4" r="3.8" />
  </>,
  peringkat: <>
    <path d="M4.5 27 V18.5 C4.5 17.9 4.9 17.5 5.5 17.5 H11.5 V27 Z" />
    <path d="M20.5 27 V21.5 H26.5 C27.1 21.5 27.5 21.9 27.5 22.5 V27 Z" />
    <path d="M11.5 27 V12.5 C11.5 11.9 11.9 11.5 12.5 11.5 H19.5 C20.1 11.5 20.5 11.9 20.5 12.5 V27 Z" />
    <path d="M16 3.6 L17.3 6.3 L20.2 6.7 L18.1 8.7 L18.6 11.6 L16 10.2" fill={G} stroke="none" />
    <path d="M16 3.6 L14.7 6.3 L11.8 6.7 L13.9 8.7 L13.4 11.6 L16 10.2" fill={G} stroke="none" />
  </>,
  penawaran: <>
    <path d={DOC} />
    <path d="M18.5 4.5 V10 H24" fill="none" /><path d="M11 13.6 H17 M11 17.4 H14.5" fill="none" />
    <path d="M17.4 22.6 L23.6 16.4 L28 20.8 L21.8 27 H17.4 Z" fill={L} />
    <circle cx="20.6" cy="22.6" r="1.2" fill="#FFFFFF" stroke="none" />
  </>,
  // ── Uang ──
  tarik: <>
    <rect x="4.5" y="11" width="23" height="15.5" rx="4" /><path d="M4.5 15.2 H27.5" fill="none" />
    <circle cx="21.4" cy="20.8" r="2.9" fill={G} stroke="none" />
    <path d="M11 3.8 V9.4 M8.4 7 L11 9.6 L13.6 7" fill="none" />
  </>,
  komisi: <>
    <circle cx="19.6" cy="12.6" r="7.4" />
    <circle cx="12.4" cy="19.4" r="7.4" fill={G} />
    <circle cx="12.4" cy="19.4" r="4.2" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
  </>,
  bagi: <>
    <path d="M12.4 14.3 L19.6 10.4 M12.4 17.7 L19.6 21.6" fill="none" />
    <circle cx="23" cy="8.6" r="3.9" /><circle cx="23" cy="23.4" r="3.9" />
    <circle cx="9" cy="16" r="3.9" fill={L} />
  </>,
  jual: <>
    <path d="M16 4 L25.5 7.4 V14.8 C25.5 20.6 21.6 24.9 16 27 C10.4 24.9 6.5 20.6 6.5 14.8 V7.4 Z" />
    <path d="M16 10.4 V20.4 M11 15.4 H21" fill="none" stroke={L} strokeWidth="2.8" />
  </>,
} satisfies Record<string, React.ReactNode>;

export type SpGlyphName = keyof typeof GLYPHS;
export const SP_GLYPH_NAMES = Object.keys(GLYPHS) as SpGlyphName[];

/** Ikon DNA tanpa ubin (32-grid). */
export const SpGlyph: React.FC<{ name: SpGlyphName; size?: number; className?: string }> = ({ name, size = 32, className }) => (
  <svg
    viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false"
    fill={W} stroke={S} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
    className={className} style={{ display: 'block', flexShrink: 0 }}
  >
    {GLYPHS[name]}
  </svg>
);

/** Ikon DNA yang tetap mengikuti Icon Manager admin bila ada unggahan untuk `managedId`. */
export const SpManagedGlyph: React.FC<{ name: SpGlyphName; managedId: string; size?: number }> = ({ name, managedId, size = 32 }) => {
  const adminSrc = useAdminIcon(managedId);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [adminSrc]);
  if (adminSrc && !failed) {
    return (
      <img
        src={adminSrc} alt="" aria-hidden="true" draggable={false} width={size} height={size}
        onError={() => setFailed(true)}
        style={{ width: size, height: size, objectFit: 'contain', display: 'block' }}
      />
    );
  }
  return <SpGlyph name={name} size={size} />;
};

/** Warna ubin: hutan untuk produk, daun untuk layanan, emas untuk uang. Maks tiga. */
export type SpTint = 'forest' | 'leaf' | 'gold';

/**
 * Ubin perisai + ikon. Ikon sedikit di atas tengah mengikuti bentuk perisai.
 * Bila admin mengunggah ikon untuk `managedId`, gambar itu tampil di dalam perisai.
 */
export const SpShieldTile: React.FC<{
  name: SpGlyphName; tint?: SpTint; size?: number; managedId?: string; className?: string;
}> = ({ name, tint = 'forest', size = 56, managedId, className }) => {
  const icon = Math.round(size * 0.57);
  return (
    <span className={['sp-shield', className].filter(Boolean).join(' ')} data-tint={tint} style={{ width: size, height: size }}>
      <svg viewBox="0 0 56 56" width={size} height={size} aria-hidden="true" focusable="false" className="sp-shield__bg">
        <path d={SP_SHIELD} />
      </svg>
      <span className="sp-shield__icon" style={{ width: icon, height: icon }}>
        {managedId ? <SpManagedGlyph name={name} managedId={managedId} size={icon} /> : <SpGlyph name={name} size={icon} />}
      </span>
    </span>
  );
};

/** Tanda tombol Jual di dock: perisai hutan, garis emas, plus putih. */
export const SpJualMark: React.FC<{ size?: number }> = ({ size = 46 }) => (
  <svg viewBox="0 0 56 56" width={size} height={size} aria-hidden="true" focusable="false" className="sp-jual-mark" style={{ display: 'block' }}>
    <defs>
      <linearGradient id="sp-jual-grad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#2E8A3E" />
        <stop offset="1" stopColor="#0E3B22" />
      </linearGradient>
    </defs>
    <path d={SP_SHIELD} fill="url(#sp-jual-grad)" stroke="#E0A23A" strokeWidth="1.6" />
    <path d="M28 18 V36 M19 27 H37" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
  </svg>
);

/**
 * Seni kepala Beranda: garis kontur topo, Garis Jalur daun yang tergambar saat
 * muncul, dan tunas daun di ujungnya. Dekoratif.
 */
export const SpHeaderArt: React.FC = () => (
  <svg className="sp-head-art" viewBox="0 0 390 300" preserveAspectRatio="xMidYMin slice" aria-hidden="true" focusable="false">
    <g fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1">
      <path d="M-20 70 C60 40 120 90 200 64 C270 42 320 20 410 44" />
      <path d="M-20 104 C70 74 130 124 210 98 C280 76 330 54 410 78" />
      <path d="M-20 138 C80 108 140 158 220 132 C290 110 340 88 410 112" />
      <path d="M-20 172 C90 142 150 192 230 166 C300 144 350 122 410 146" />
    </g>
    <path
      className="sp-head-art__path"
      d="M-6 214 C70 214 110 180 168 150 C226 120 266 128 304 92 C330 68 352 52 384 44"
      fill="none" stroke="#8DC63F" strokeWidth="2.4" strokeLinecap="round" pathLength={1}
    />
    <path transform="translate(368 46) rotate(-38) scale(2.2)" d={LEAF} fill="#8DC63F" opacity="0.95" />
  </svg>
);
