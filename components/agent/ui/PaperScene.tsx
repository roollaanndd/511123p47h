import React from 'react';
import '../../../src/styles/agent-paper.css';

/* Ilustrasi "kertas berlapis" Apps Mitra (v2.74.0), dibuat sendiri dengan
 * scripts/art/kertas/kertas.py. Tiap adegan 1680x1200 dengan tanah kertas dan
 * satu garis hijau di bawah. Garis itu setinggi di semua adegan, jadi menyambung
 * saat layar digeser, dan tanahnya diteruskan sampai ke balik panel di bawahnya
 * supaya tidak ada celah di ukuran HP mana pun. */

export type PaperSceneName =
  | 'jual' | 'stnk' | 'komisi' | 'penawaran' | 'pasang' | 'verifikasi'
  | 'klaim' | 'klien' | 'peringkat';

export interface PaperSceneProps {
  name: PaperSceneName;
  /** Kosong bila teks di sebelahnya sudah menjelaskan isinya. */
  alt?: string;
  /** Tahan unduhan sampai gambar ini diperlukan. */
  ready?: boolean;
  className?: string;
}

const PaperScene: React.FC<PaperSceneProps> = ({ name, alt = '', ready = true, className = '' }) => (
  <div className={`agp-stage ${className}`.trim()} data-scene={name}>
    {ready && (
      <img
        className="agp"
        src={`/art/kertas/${name}-840.webp`}
        srcSet={`/art/kertas/${name}-840.webp 840w, /art/kertas/${name}-1680.webp 1680w`}
        sizes="(max-height: 700px) 420px, 700px"
        width={1680}
        height={1200}
        alt={alt}
        aria-hidden={alt ? undefined : true}
        decoding="async"
        draggable={false}
      />
    )}
  </div>
);

export default PaperScene;
