import React from 'react';
import { Mascot, type MascotPose } from './Mascot';

/**
 * Keadaan kosong bersama untuk semua portal (docs/DESIGN_SYSTEM.md §12.3 #5).
 *
 * Urutan hirarki tetap: gambar → judul (apa yang terjadi) → deskripsi (kenapa
 * / apa artinya) → satu aksi. Judul ditulis sebagai kalimat, bukan kode error.
 * `pose` default `search` (belum ada data); pakai `oops` untuk gagal muat,
 * `celebrate` untuk "semua beres".
 */
export interface EmptyStateProps {
  title: string;
  description?: React.ReactNode;
  pose?: MascotPose;
  /** Ganti maskot dengan ilustrasi lain bila konteksnya lebih spesifik. */
  art?: React.ReactNode;
  action?: React.ReactNode;
  size?: 'sm' | 'md';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title, description, pose = 'search', art, action, size = 'md', className = '',
}) => (
  <div
    role="status"
    className={`flex flex-col items-center text-center ${size === 'sm' ? 'gap-1.5 py-6 px-4' : 'gap-2 py-10 px-6'} ${className}`}
  >
    {art ?? <Mascot pose={pose} size={size === 'sm' ? 80 : 112} />}
    <p className={`${size === 'sm' ? 'text-sm' : 'text-base'} font-bold text-ds-ink text-balance`}>{title}</p>
    {description && <p className="text-xs font-medium text-ds-ink3 max-w-[18rem] leading-relaxed text-pretty">{description}</p>}
    {action && <div className="mt-2">{action}</div>}
  </div>
);

export default EmptyState;
