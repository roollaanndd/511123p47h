// DnaActionTiles — deretan aksi cepat berbentuk ubin perisai DNA.
//
// Dipakai Beranda portal Insurer dan Admin. Ikon duotone Phosphor (MIT)
// berwarna DNA; bila admin mengunggah ikon untuk `managedId` lewat Icon
// Manager, unggahan itu yang tampil di dalam perisai.
import React from 'react';
import { SpShieldTile, type SpGlyphName, type SpTint } from './SpGlyph';
import '../../../src/styles/portal-dna.css';

export interface DnaActionTile {
  id: string;
  label: string;
  glyph: SpGlyphName;
  /** hutan untuk produk, daun untuk layanan, emas hanya untuk uang. */
  tint?: SpTint;
  /** Jumlah yang menunggu; 0 atau kosong tidak menampilkan lencana. */
  count?: number;
  /** Id Icon Manager agar unggahan admin tetap berlaku. */
  managedId?: string;
  onClick: (e: React.MouseEvent<HTMLButtonElement>) => void;
}

const DnaActionTiles: React.FC<{ items: DnaActionTile[]; ariaLabel: string; className?: string }> = ({
  items, ariaLabel, className,
}) => (
  <nav aria-label={ariaLabel} className={['sp-dna sp-dna-tiles', className].filter(Boolean).join(' ')}>
    {items.map((item, i) => {
      const count = item.count ?? 0;
      return (
        <button
          key={item.id}
          type="button"
          onClick={item.onClick}
          className="sp-dna-tile"
          style={{ ['--i' as string]: i }}
          aria-label={count > 0 ? `${item.label}, ${count} menunggu` : item.label}
        >
          <span className="sp-dna-tile__shield">
            <SpShieldTile name={item.glyph} tint={item.tint ?? 'forest'} size={52} managedId={item.managedId} />
            {count > 0 && (
              <span aria-hidden="true" className="sp-dna-tile__count">{count > 99 ? '99+' : count}</span>
            )}
          </span>
          <span className="sp-dna-tile__label">{item.label}</span>
        </button>
      );
    })}
  </nav>
);

export default DnaActionTiles;
