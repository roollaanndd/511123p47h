import '../../../src/styles/sp-motion.css';
// Spinner — cincin hijau SurePath. Dipakai di tombol, kartu, dan layar muat.
import React from 'react';

export interface SpinnerProps {
  size?: number;
  /** Warna cincin; default mewarisi warna teks (currentColor). */
  className?: string;
  label?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({ size = 20, className = '', label = 'Memuat' }) => (
  <svg
    role="status"
    aria-label={label}
    width={size}
    height={size}
    viewBox="0 0 24 24"
    className={`sp-spin ${className}`}
    fill="none"
  >
    <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.18" strokeWidth="3" />
    <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
);

export default Spinner;
