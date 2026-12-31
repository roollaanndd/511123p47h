// Kartu premi di ringkasan penawaran (Hitung cepat kendaraan, Perjalanan, PA,
// dan MPAR). Menggantikan kotak hitam lama: langit hijau dengan bukit kertas
// yang turun ke lembar putih, satu keluarga dengan kepala Beranda dan Dompet.
//
// Murni tampilan. Angkanya datang dari pemanggil dan tidak dihitung di sini;
// batas diskon tetap dijaga di onDiscountChange milik pemanggil.
import React, { useId } from 'react';
import { formatIDR } from '../../car-wizard/WizardUI';
import { AgCountUp, heroAmountSize } from './kit';
import { AgPaperEdge } from './BukitHero';

export interface QuotePremiumCardProps {
  /** Apa yang dihitung, misalnya "Estimasi premi Toyota Avanza (2022)". */
  premiumLabel: string;
  /** Satuan di belakang angka, misalnya "/tahun". */
  unit?: string;
  /** Keterangan di bawah angka; tiap butir tidak terpotong di tengah. */
  meta?: string[];
  premium: number;
  basePremiumLabel: string;
  basePremium: number;
  discountAmount: number;
  discountRate: number;
  discountMax: number;
  discountLabel: string;
  discountRowLabel: string;
  discountNote: string;
  /** id kolom diskon; keterangannya memakai `${discountId}-note`. */
  discountId: string;
  onDiscountChange: (raw: string) => void;
  /** Kolom tambahan di lembar putih, misalnya nama calon nasabah. */
  children?: React.ReactNode;
}

const QuotePremiumCard: React.FC<QuotePremiumCardProps> = ({
  premiumLabel, unit, meta = [], premium, basePremiumLabel, basePremium, discountAmount,
  discountRate, discountMax, discountLabel, discountRowLabel, discountNote, discountId, onDiscountChange, children,
}) => {
  const labelId = useId();
  const noteId = `${discountId}-note`;
  // Tanpa diskon, premi dasar sama dengan angka besarnya: tidak diulang.
  const showRows = discountAmount > 0 || basePremium !== premium;
  return (
    <section className="agb-premi" aria-labelledby={labelId}>
      <div className="agb-premi__sky">
        <p id={labelId} className="agb-premi__label">{premiumLabel}</p>
        <p className="agb-premi__amount" data-size={heroAmountSize(premium)}>
          <span><AgCountUp value={premium} format={formatIDR} durationMs={300} /></span>
          {unit && <small>{unit}</small>}
        </p>
        {meta.length > 0 && (
          <p className="agb-premi__meta">
            {meta.map((item, i) => <React.Fragment key={`${i}-${item}`}>{i > 0 && ' · '}<span>{item}</span></React.Fragment>)}
          </p>
        )}
        <div className="agb-premi__hills" aria-hidden="true">
          <img className="agb-premi__sun" src="/art/bukit/matahari.webp" alt="" width={48} height={48} decoding="async" />
          <div className="agb-premi__hill"><AgPaperEdge shape={3} /></div>
          <div className="agb-premi__hill"><AgPaperEdge shape={1} /></div>
        </div>
      </div>
      <div className="agb-premi__sheet">
        <AgPaperEdge shape={0} />
        {showRows && (
          <dl className="agb-premi__rows">
            <div><dt>{basePremiumLabel}</dt><dd>{formatIDR(basePremium)}</dd></div>
            {discountAmount > 0 && (
              <div data-tone="save"><dt>{discountRowLabel}</dt><dd>−{formatIDR(discountAmount)}</dd></div>
            )}
          </dl>
        )}
        <div className="agb-premi__field">
          <div className="min-w-0">
            <label htmlFor={discountId}>{discountLabel}</label>
            <p id={noteId}>{discountNote}</p>
          </div>
          <span className="agb-premi__input">
            <input
              id={discountId}
              type="number"
              min="0"
              max={discountMax}
              step="0.5"
              inputMode="decimal"
              value={discountRate}
              onFocus={event => event.currentTarget.select()}
              onChange={event => onDiscountChange(event.target.value)}
              aria-describedby={noteId}
            />
            <span aria-hidden="true">%</span>
          </span>
        </div>
        {children}
      </div>
    </section>
  );
};

export default QuotePremiumCard;
