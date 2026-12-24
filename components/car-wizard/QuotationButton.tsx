import React, { useState } from 'react';
import { FileDown } from 'lucide-react';
import { publishAndDownloadQuotation } from '../../services/quotationService';
import { fromAgentQuote } from '../../services/quotationSlipAdapter';
import type { PremiumLine } from '../../services/premiumLines';
import { Button } from '../ui';

/** Unduh penawaran resmi (PDF) tanpa mengirim pengajuan. */
const QuotationButton: React.FC<{ vehicle: any; coverage: any; premiumBreakdown: any; clientName: string }> = ({ vehicle, coverage, premiumBreakdown, clientName }) => {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async () => {
    if (!premiumBreakdown || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      // v2.27.0 — baris yang sama dengan layar rincian premi (diskon dicetak terpisah).
      const rows = (premiumBreakdown.premiumLines as PremiumLine[])
        .filter((line) => line.group !== 'discount')
        .map((line) => ({ label: line.label, amount: line.amount }));
      const romanMonths = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
      const totalPremium = Math.round(premiumBreakdown.totalPayable);
      await publishAndDownloadQuotation(fromAgentQuote({
        quoteNumber: `QS/SP/${new Date().getFullYear()}/${romanMonths[new Date().getMonth()]}/${String(Date.now()).slice(-4)}`,
        validUntil: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
        clientName: clientName || 'Nasabah',
        agentName: 'SurePath Digital',
        vehicleBrand: vehicle.brand,
        vehicleModel: vehicle.model,
        vehicleYear: vehicle.year,
        vehiclePlate: vehicle.plate,
        vehiclePrice: vehicle.price,
        coverageType: coverage.type === 'COMPREHENSIVE' ? 'COMPREHENSIVE' : 'TLO',
        zone: Number(vehicle.region) || undefined,
        ojkRate: premiumBreakdown.baseRate ? premiumBreakdown.baseRate / 100 : undefined,
        rateBand: 'MIN',
        rows,
        discountAmount: Math.round(premiumBreakdown.discountAmount || 0),
        totalPremium,
      }), { sourceApp: 'CUSTOMER', totalPremiumNumeric: totalPremium });
    } catch (e) {
      console.error('[QuotationButton] unduh penawaran gagal:', e);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <Button variant="secondary" fullWidth className="min-h-[48px]" loading={busy} leftIcon={<FileDown size={18} strokeWidth={1.75} aria-hidden />} onClick={() => void download()}>
        {busy ? 'Menyiapkan PDF' : 'Unduh penawaran (PDF)'}
      </Button>
      {failed && <p role="alert" className="mt-2 text-xs font-medium text-rose-700 dark:text-rose-300">PDF belum bisa dibuat. Coba lagi.</p>}
    </div>
  );
};

export default QuotationButton;
