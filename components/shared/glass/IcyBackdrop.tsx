// IcyBackdrop.tsx — latar es bening untuk portal yang memakai `.sp-icy-glass`
// (v2.57.0, §17). Murni dekoratif: fixed di belakang konten, tidak bisa
// difokus atau diklik. Semua gaya ada di src/styles/sp-icy-glass.css.
import React from 'react';

export const IcyBackdrop: React.FC = () => (
  <div aria-hidden className="sp-icy-backdrop">
    <span className="sp-icy-backdrop__glow sp-icy-backdrop__glow--a" />
    <span className="sp-icy-backdrop__glow sp-icy-backdrop__glow--b" />
    <span className="sp-icy-backdrop__facets" />
    <span className="sp-icy-backdrop__grain" />
  </div>
);

/** Ubin ikon kaca: kapsul putih berkilau; aktif = hijau hutan dengan ikon putih. */
export const GlassIconTile: React.FC<{
  active?: boolean;
  tone?: 'featured';
  size?: number;
  radius?: number;
  className?: string;
  children: React.ReactNode;
}> = ({ active, tone, size = 28, radius, className = '', children }) => (
  <span
    aria-hidden
    className={`icy-tile ${className}`}
    data-active={active ? 'true' : undefined}
    data-tone={tone}
    style={{ ['--icy-tile' as string]: `${size}px`, ['--icy-tile-r' as string]: `${radius ?? Math.round(size * 0.36)}px` } as React.CSSProperties}
  >
    {children}
  </span>
);

export default IcyBackdrop;
