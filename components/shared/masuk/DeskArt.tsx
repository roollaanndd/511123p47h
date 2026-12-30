// Meja kerja di belakang layar masuk asuransi (v2.105.0).
//
// Fotonya asli; lembar paling atas diganti berkas pengajuan SurePath. Yang di
// sini hanya tintanya: empat centang tertulis saat dibuka, cap DISETUJUI turun
// saat kodenya benar atau berkasnya ditekan, dan lingkaran kuning tergambar di
// kolom keputusan saat ditolak.
import React, { useState } from 'react';
import { PortalPhotoLayer, type SceneMood } from './PortalStage';

/** Dari satuan berkas (lebar 1000) ke titik di foto (2688 x 1760), mengikuti miringnya kertas. */
const TICKS = [
  'matrix(0.5443 -0.0693 0.0701 0.5121 1099.2 859.4)',
  'matrix(0.5465 -0.0699 0.0706 0.5162 1104.7 899.5)',
  'matrix(0.5486 -0.0705 0.0712 0.5204 1110.3 940)',
  'matrix(0.5508 -0.0711 0.0718 0.5247 1115.9 981.2)',
];
const DECISION = 'matrix(0.5521 -0.0721 0.0876 0.5318 1409.3 1051.4)';

export const DeskArt: React.FC<{ mood: SceneMood }> = ({ mood }) => {
  const [turn, setTurn] = useState(0);
  const stamped = mood === 'done' || (mood !== 'bad' && turn % 2 === 1);
  return (
    <PortalPhotoLayer scene="meja">
      <span className="pm-desk__sun" />
      <svg className="pm-desk__ink" viewBox="0 0 2688 1760">
        {TICKS.map((matrix, i) => (
          <g key={`${matrix}-${turn >> 1}`} transform={matrix}>
            <path className="pm-desk__tick" pathLength={1} style={{ '--i': i } as React.CSSProperties} d="M-13 -1C-9 3-6 7-3 12 3-4 11-17 24-28" />
          </g>
        ))}
        <g transform={DECISION}>
          {mood === 'bad' && <path className="pm-desk__ring" pathLength={1} d="M-300-62C-120-104 190-108 318-58 420-10 352 62 170 78-40 98-330 84-376 14-402-34-330-66-214-80" />}
          {stamped && (
            <g className="pm-desk__stamp">
              <rect x="-196" y="-56" width="392" height="112" rx="16" />
              <rect x="-184" y="-44" width="368" height="88" rx="9" />
              <text textAnchor="middle" y="20">DISETUJUI</text>
            </g>
          )}
        </g>
      </svg>
      <span className="pm-desk__file" onPointerDown={() => setTurn(n => n + 1)} />
    </PortalPhotoLayer>
  );
};

export default DeskArt;
