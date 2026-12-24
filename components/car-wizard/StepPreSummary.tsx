import React from 'react';
import type { PremiumLine } from '../../services/premiumLines';
import PremiumLinesList from '../shared/PremiumLinesList';
import { Section } from './parts';

interface StepPreSummaryProps {
  lines: PremiumLine[];
  total: number;
  termYears: number;
  period: React.ReactNode;
  quotation: React.ReactNode;
}

/** Tanggal mulai dan rincian biaya, sebelum nasabah mengambil foto. */
const StepPreSummary: React.FC<StepPreSummaryProps> = ({ lines, total, termYears, period, quotation }) => (
  <>
    {period}
    <Section title="Rincian biaya" hint={termYears > 1 ? `Untuk ${termYears} tahun, dibayar sekali di depan.` : 'Untuk 1 tahun, dibayar sekali.'}>
      <PremiumLinesList size="md" lines={lines} total={total} className="border-t border-ds-border" />
    </Section>
    <Section title="Baru mau membandingkan?" hint="Unduh penawarannya dulu. Foto mobil baru diperlukan kalau Anda jadi membeli.">
      {quotation}
    </Section>
  </>
);

export default StepPreSummary;
