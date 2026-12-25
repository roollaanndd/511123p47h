// Tameng tiap bagian polis: bentuknya sama, warna dan tandanya berbeda, jadi
// tetap terbaca oleh yang sulit membedakan warna.
import React from 'react';
import type { ShieldId } from './tameng';

const BODY = 'M16 2.5l11 3.7v8.6c0 7-4.6 12-11 14.7C9.6 26.800 5 21.800 5 14.800V6.200z';

const MARKS: Record<ShieldId, { fill: string; mark: React.ReactNode }> = {
  dasar: { fill: '#187038', mark: <path d="M11 15.500l3.600 3.600 6.600-7" /> },
  banjir: { fill: '#1C7F78', mark: <path d="M9.500 13c2-2 3.500 1.500 5.500 0s4-1.500 7 0M9.500 18c2-2 3.500 1.500 5.500 0s4-1.500 7 0" /> },
  gempa: { fill: '#8A5A33', mark: <path d="M17.500 8.500l-3.500 5 4.500 2.500-3.500 6" /> },
  huru: { fill: '#C2512B', mark: <path d="M16 23c-3.500 0-5.200-2.300-5.200-4.900 0-3.200 3.200-4.300 3.600-8.300 3 1.700 3.200 4 3.200 5.200.8-.4 1.300-1.200 1.400-2 1.500 1.500 2.200 3.200 2.200 5C21.200 20.700 19.500 23 16 23z" /> },
  pihak3: { fill: '#4C7A1E', mark: <><circle cx="12.800" cy="12.500" r="2.200" /><circle cx="19.200" cy="12.500" r="2.200" /><path d="M9.200 20c.3-2.500 1.700-3.800 3.600-3.800s3 1 3.200 2.800c.2-1.800 1.400-2.800 3.200-2.800s3.300 1.300 3.600 3.800" /></> },
  tidak: { fill: '#676C69', mark: <path d="M11.500 11l9 9M20.500 11l-9 9" /> },
};

export const ShieldIcon: React.FC<{ id: ShieldId; size?: number }> = ({ id, size = 28 }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true" focusable="false">
    <path d={BODY} fill={MARKS[id].fill} />
    <g fill="none" stroke="#FFFFFF" strokeWidth="2.200" strokeLinecap="round" strokeLinejoin="round">{MARKS[id].mark}</g>
  </svg>
);

/** Tameng cadangan: berapa kali lagi boleh keliru. */
export const SpareIcon: React.FC<{ lost: boolean }> = ({ lost }) => (
  <svg viewBox="0 0 32 32" className="agg-spare" data-lost={lost || undefined} aria-hidden="true" focusable="false">
    <path d={BODY} fill="#A9D568" />
    <path d="M16 9c-4.500 2.500-5 7.500-2.500 11.500 5-1 6.500-6 2.500-11.500z" fill="#14532F" />
  </svg>
);
