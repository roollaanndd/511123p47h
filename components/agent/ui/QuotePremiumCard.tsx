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
  /** Apa yang dihitung, misalnya "Toyota Avanza (2022)". */
  subject: string;
  /** Keterangan di bawah angka, misalnya nama nasabah dan harga kendaraan. */
  meta?: string;
  premiumLabel: string;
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
  subject, meta, premiumLabel, premium, basePremiumLabel, basePremium, discountAmount,
  discountRate, discountMax, discountLabel, discountRowLabel, discountNote, discountId, onDiscountChange, children,
}) => {
  const labelId = useId();
  const noteId = `${discountId}-note`;
  return (
    <section className="agb-premi" aria-labelledby={labelId}>
      <div className="agb-premi__sky">
        <p className="agb-premi__subject">{subject}</p>
        <p id={labelId} className="agb-premi__label">{premiumLabel}</p>
        <p className="agb-premi__amount" data-size={heroAmountSize(premium)}>
          <AgCountUp value={premium} format={formatIDR} durationMs={300} />
        </p>
        {meta && <p className="agb-premi__meta">{meta}</p>}
        <div className="agb-premi__hills" aria-hidden="true">
          <img className="agb-premi__sun" src="/art/bukit/matahari.webp" alt="" width={56} height={56} decoding="async" />
          <div className="agb-premi__hill"><AgPaperEdge shape={3} /></div>
          <div className="agb-premi__hill"><AgPaperEdge shape={1} /></div>
        </div>
      </div>
      <div className="agb-premi__sheet">
        <AgPaperEdge shape={0} />
        <dl className="agb-premi__rows">
          <div><dt>{basePremiumLabel}</dt><dd>{formatIDR(basePremium)}</dd></div>
          {discountAmount > 0 && (
            <div data-tone="save"><dt>{discountRowLabel}</dt><dd>−{formatIDR(discountAmount)}</dd></div>
          )}
        </dl>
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
