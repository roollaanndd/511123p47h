// InsurerHero — kepala halaman portal Insurer (v2.34.0, DNA "Jalur Perlindungan").
//
// Pita atas memakai kepala DNA yang sama dengan Apps Mitra: gradasi hutan,
// cahaya daun dan Garis Jalur yang tergambar saat muncul. Foto editorial
// /art/heroes/insurer-hero.webp tetap ada sebagai tekstur samar.
// Isi tambahan (children) dan chip berada di badan kartu yang terang di
// bawahnya, jadi daftar, kolom cari dan kartu peringatan tetap terbaca.
// API sama seperti sebelumnya; semua tab Insurer ikut berubah tanpa disentuh.
import React from 'react';
import DnaHero from '../shared/dna/DnaHero';

interface Props {
  /** Teks eyebrow kecil di atas judul. */
  eyebrow: string;
  /** Judul utama — biasanya nama insurer. */
  title: string;
  /** Deskripsi 1–2 baris di bawah judul. */
  description?: React.ReactNode;
  /** Chip pills row di bawah konten (optional). */
  chips?: React.ReactNode;
  /** Toolbar aksi kanan-atas (mis. privacy eye, export CSV, refresh). */
  actions?: React.ReactNode;
  /** Konten tambahan di badan kartu. */
  children?: React.ReactNode;
  /** Titik hidup di samping eyebrow. Default true. */
  pulse?: boolean;
}

const InsurerHero: React.FC<Props> = ({
  eyebrow, title, description, chips, actions, children, pulse = true,
}) => {
  const hasBody = Boolean(children) || Boolean(chips);
  return (
    <section
      className="relative rounded-[24px] border border-neutral-200/80 dark:border-white/10 shadow-sm text-ds-ink"
      // Badan kartu memakai token kepala portal yang sama seperti sebelumnya
      // (putih bersih di tema Insurer), jadi isi di bawah pita tetap terbaca.
      style={{ background: 'var(--ds-admin-hero, #ffffff)' }}
    >
      <DnaHero
        className={hasBody ? 'sp-dna-hero--band' : undefined}
        eyebrow={eyebrow}
        title={title}
        description={description}
        actions={actions}
        photo="/art/heroes/insurer-hero.webp"
        pulse={pulse}
      />
      {hasBody && (
        <div className="relative px-6 pb-5 sm:px-7">
          {children}
          {chips && (
            <div className="mt-4 pt-3.5 border-t border-neutral-200/80 dark:border-white/15 flex flex-wrap items-center gap-2">
              {chips}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

// Chip helper — crisp light tint in Polished White mode + translucent glass in dark mode
export const InsurerHeroChip: React.FC<{
  children: React.ReactNode;
  tone?: 'neutral' | 'amber' | 'emerald';
}> = ({ children, tone = 'neutral' }) => {
  const toneCls = tone === 'amber'
    ? 'bg-amber-50 text-amber-800 border border-amber-200 dark:bg-amber-400/20 dark:text-amber-100 dark:border-amber-300/25'
    : tone === 'emerald'
    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-ds-admin-lime/20 dark:text-ds-admin-lime dark:border-ds-admin-lime/25'
    : 'bg-neutral-100/90 text-neutral-700 border border-neutral-200/80 dark:bg-white/10 dark:text-white/95 dark:border-white/15';
  return (
    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-2xs font-bold backdrop-blur-sm ${toneCls}`}>
      {children}
    </span>
  );
};

export default InsurerHero;
