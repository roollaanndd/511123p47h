import React from 'react';

/**
 * Pathy "Prism" orb — identitas visual Pathy di design system SurePath Clear
 * (docs/DESIGN_SYSTEM.md §9). Satu-satunya gradien multi-warna di sistem dan
 * hanya dipakai di permukaan Pathy. `thinking` memutarnya pelan (dihentikan
 * oleh prefers-reduced-motion lewat kelas `.pathy-orb`).
 */
const PathyOrb: React.FC<{ size?: number; thinking?: boolean; className?: string }> = ({
  size = 32, thinking = false, className = '',
}) => (
  <span
    aria-hidden="true"
    className={`pathy-orb ${thinking ? 'pathy-orb--thinking' : ''} ${className}`}
    style={{ width: size, height: size, ['--orb-ring' as string]: `${Math.max(2, Math.round(size / 10))}px` }}
  />
);

export default PathyOrb;
