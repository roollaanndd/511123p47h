// SpGlyph — ikon DNA "Jalur Perlindungan" untuk semua portal SurePath
// (Apps Mitra, Insurer, B2B, Admin).
//
// Bentuk ikon diambil dari set duotone Phosphor (MIT, lihat spGlyphPaths.ts),
// lalu diwarnai dengan DNA SurePath:
// - Garis: hutan (#187038). Di ubin gelap, CSS menggantinya dengan hijau muda.
// - Lapisan latar: daun (#8DC63F), atau emas (#E0A23A) hanya untuk uang dan level.
// - Perisai lembut dari logo: bentuk ubin dan tanda Jual.
//
// Murni presentasional. `managedId` menjaga Icon Manager admin tetap berlaku:
// bila admin mengunggah gambar untuk id itu, gambar admin yang tampil.

import React, { useEffect, useState } from 'react';
import { useAdminIcon } from './useAdminIcon';
import { SP_GLYPH_PATHS } from './spGlyphPaths';

const INK = '#187038';
const LEAF_GREEN = '#8DC63F';
const GOLD = '#E0A23A';

const LEAF = 'M0 0 C0.4 -3.4 2.8 -5.6 6.4 -5.8 C6.2 -2.2 3.8 0.2 0 0 Z';

/** Perisai lembut di viewBox 56 (dari lengkung logo). */
export const SP_SHIELD =
  'M28 3 C40.5 3 50 5 51.5 14 C52.3 19 52.5 24 52.2 30 C51.5 42 41.5 49.5 28 53 '
  + 'C14.5 49.5 4.5 42 3.8 30 C3.5 24 3.7 19 4.5 14 C6 5 15.5 3 28 3 Z';

/** Glyph yang lapisan latarnya emas: hanya uang dan level Mitra. */
const GOLD_GLYPHS = new Set<string>(['tarik', 'komisi', 'peringkat', 'bayar', 'keuangan']);

export type SpGlyphName = keyof typeof SP_GLYPH_PATHS | 'jual';
export const SP_GLYPH_NAMES = [...Object.keys(SP_GLYPH_PATHS), 'jual'] as SpGlyphName[];

/** Ikon DNA tanpa ubin. */
export const SpGlyph: React.FC<{ name: SpGlyphName; size?: number; className?: string }> = ({ name, size = 32, className }) => {
  const svgProps = {
    width: size, height: size, 'aria-hidden': true as const, focusable: 'false' as const,
    className: ['sp-glyph', className].filter(Boolean).join(' '),
    style: { display: 'block', flexShrink: 0 } as React.CSSProperties,
  };
  if (name === 'jual') {
    // Tanda merek: perisai logo dengan plus daun. Satu-satunya glyph buatan sendiri.
    return (
      <svg viewBox="0 0 32 32" {...svgProps}>
        <path className="sp-glyph__ink" d="M16 4 L25.5 7.4 V14.8 C25.5 20.6 21.6 24.9 16 27 C10.4 24.9 6.5 20.6 6.5 14.8 V7.4 Z"
          fill="#FFFFFF" stroke={INK} strokeWidth={1.8} strokeLinejoin="round" />
        <path d="M16 10.4 V20.4 M11 15.4 H21" fill="none" stroke={LEAF_GREEN} strokeWidth={2.8} strokeLinecap="round" />
      </svg>
    );
  }
  const { duo, ink } = SP_GLYPH_PATHS[name];
  const accent = GOLD_GLYPHS.has(name) ? GOLD : LEAF_GREEN;
  return (
    <svg viewBox="0 0 256 256" {...svgProps}>
      {duo.map((d, i) => <path key={`d${i}`} className="sp-glyph__duo" d={d} fill={accent} opacity={0.55} />)}
      {ink.map((d, i) => <path key={`i${i}`} className="sp-glyph__ink" d={d} fill={INK} />)}
    </svg>
  );
};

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
  const icon = Math.round(size * 0.5);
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
