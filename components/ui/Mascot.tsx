import React from 'react';

/**
 * Pathy, maskot SurePath: perisai hijau lembut dengan tunas daun dan wajah
 * di panel terang (digambar ulang v2.23.1).
 * Aset SVG statis di public/art/mascot (dibuat oleh
 * scripts/art/build-brand-art.mjs, karya orisinal; lisensi di
 * public/art/LICENSE.md). Lihat docs/DESIGN_SYSTEM.md §13 untuk kapan
 * memakai pose mana.
 *
 * Dekoratif secara default (alt kosong): teks di sebelahnya yang membawa
 * makna. Berikan `label` bila maskot berdiri sendiri.
 */
export type MascotPose = 'wave' | 'think' | 'celebrate' | 'search' | 'oops';

export const MASCOT_POSES: readonly MascotPose[] = ['wave', 'think', 'celebrate', 'search', 'oops'];

export interface MascotProps {
  pose?: MascotPose;
  size?: number;
  label?: string;
  className?: string;
}

export const Mascot: React.FC<MascotProps> = ({ pose = 'wave', size = 96, label, className = '' }) => (
  <img
    src={`/art/mascot/pathy-${pose}.svg`}
    width={size}
    height={size}
    alt={label ?? ''}
    aria-hidden={label ? undefined : true}
    loading="lazy"
    decoding="async"
    draggable={false}
    className={`select-none shrink-0 ${className}`}
  />
);

export default Mascot;
