// SurveySlotGuide — siluet panduan per sisi foto survei (wizard beli mobil).
//
// Permintaan pemilik (16 Des 2026): agen harus jelas diminta 5 foto, yaitu
// depan, kiri, kanan, belakang, dan interior. Siluet garis sederhana ini
// menunjukkan sudut yang diminta di setiap kotak foto. Warna mengikuti
// currentColor sehingga cocok di tema terang maupun gelap.
import React from 'react';

export type SurveyGuideSide = 'front' | 'left' | 'right' | 'back' | 'dashboard';

const CarSide: React.FC<{ flip?: boolean }> = ({ flip }) => (
  <g transform={flip ? 'translate(96 0) scale(-1 1)' : undefined}>
    <path d="M8 40 L12 30 Q14 27 18 27 L30 27 L40 18 Q42 16 46 16 L66 16 Q70 16 73 19 L81 27 L86 28 Q90 29 90 33 L90 40 Z" />
    <path d="M42 27 L48 20 L58 20 L58 27 Z M62 20 L70 20 L76 27 L62 27 Z" />
    <circle cx="26" cy="41" r="6" />
    <circle cx="72" cy="41" r="6" />
    {/* lampu depan sebagai penanda arah */}
    <path d="M86 32 L90 32" />
  </g>
);

const CarFront: React.FC = () => (
  <g>
    <path d="M22 44 L22 30 L28 18 Q30 14 35 14 L61 14 Q66 14 68 18 L74 30 L74 44 Z" />
    <path d="M30 28 L34 19 L62 19 L66 28 Z" />
    <rect x="25" y="33" width="10" height="5" rx="1.5" />
    <rect x="61" y="33" width="10" height="5" rx="1.5" />
    <rect x="40" y="38" width="16" height="5" rx="1" />
    <path d="M22 44 L22 49 L30 49 L30 44 M66 44 L66 49 L74 49 L74 44" />
  </g>
);

const CarBack: React.FC = () => (
  <g>
    <path d="M22 44 L22 30 L28 18 Q30 14 35 14 L61 14 Q66 14 68 18 L74 30 L74 44 Z" />
    <path d="M31 27 L35 19 L61 19 L65 27 Z" />
    <rect x="24" y="31" width="9" height="6" rx="1.5" />
    <rect x="63" y="31" width="9" height="6" rx="1.5" />
    <rect x="40" y="34" width="16" height="5" rx="1" />
    <path d="M22 44 L22 49 L30 49 L30 44 M66 44 L66 49 L74 49 L74 44" />
  </g>
);

const Interior: React.FC = () => (
  <g>
    <path d="M10 22 Q48 10 86 22 L86 30 L10 30 Z" />
    <circle cx="32" cy="38" r="10" />
    <circle cx="32" cy="38" r="3" />
    <path d="M22 38 L29 38 M35 38 L42 38 M32 41 L32 48" />
    <rect x="52" y="32" width="22" height="10" rx="2" />
    <path d="M58 46 L68 46" />
  </g>
);

const SurveySlotGuide: React.FC<{ side: SurveyGuideSide; className?: string }> = ({ side, className = '' }) => (
  <svg
    viewBox="0 0 96 56"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {side === 'front' && <CarFront />}
    {side === 'back' && <CarBack />}
    {side === 'left' && <CarSide flip />}
    {side === 'right' && <CarSide />}
    {side === 'dashboard' && <Interior />}
  </svg>
);

export default SurveySlotGuide;
