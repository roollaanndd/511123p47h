// DnaHero — kepala DNA "Jalur Perlindungan" untuk portal Insurer, B2B dan Admin.
//
// Bentuknya sama dengan kepala Beranda Apps Mitra: gradasi hutan, cahaya daun
// di sudut kanan atas dan Garis Jalur yang tergambar saat muncul. Foto
// editorial portal (bila ada) hanya jadi tekstur samar di belakangnya.
// Murni presentasional: semua data dan aksi datang dari pemanggil.
import React from 'react';
import { SpHeaderArt } from './SpGlyph';
import '../../../src/styles/portal-dna.css';

export interface DnaHeroProps {
  /** Baris kecil di atas judul, mis. sapaan atau nama ruang kerja. */
  eyebrow: React.ReactNode;
  title: React.ReactNode;
  /** id untuk judul, dipakai `aria-labelledby` section. */
  titleId?: string;
  description?: React.ReactNode;
  /** Tombol di kanan atas. Tombol polos otomatis bergaya kaca. */
  actions?: React.ReactNode;
  /** Foto latar editorial, ditampilkan samar. */
  photo?: string;
  /** Titik hidup di samping eyebrow. */
  pulse?: boolean;
  className?: string;
  /** Isi tambahan di dalam pita hutan, di bawah judul. */
  children?: React.ReactNode;
}

const DnaHero: React.FC<DnaHeroProps> = ({
  eyebrow, title, titleId, description, actions, photo, pulse = true, className, children,
}) => (
  <section
    aria-labelledby={titleId}
    className={['sp-dna sp-dna-hero', className].filter(Boolean).join(' ')}
  >
    <div aria-hidden="true" className="sp-dna-hero__layers">
      {photo && <img src={photo} alt="" className="sp-dna-hero__photo" />}
      <SpHeaderArt />
    </div>
    <div className="sp-dna-hero__body">
      <div className="sp-dna-hero__top">
        <div className="sp-dna-hero__text">
          <p className="sp-dna-hero__eyebrow">
            {pulse && <span aria-hidden="true" className="sp-dna-hero__pulse" />}
            {eyebrow}
          </p>
          <h1 id={titleId} className="sp-dna-hero__title">{title}</h1>
          {description && <p className="sp-dna-hero__desc">{description}</p>}
        </div>
        {actions && <div className="sp-dna-hero__actions">{actions}</div>}
      </div>
      {children}
    </div>
  </section>
);

export default DnaHero;
