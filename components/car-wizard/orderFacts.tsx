// Ringkasan pesanan mobil nasabah, dipakai di samping langkah dan di pemeriksaan akhir.
import React from 'react';
import { InsuranceType } from '../../types';
import { formatPeriodDate } from '../shared/CoveragePeriodCard';
import { formatIDR } from './WizardUI';
import { Fact } from './parts';

export const coverageName = (type: InsuranceType): string =>
  type === InsuranceType.COMPREHENSIVE ? 'Lengkap (All Risk)' : 'Rusak berat atau hilang (TLO)';

export function extraNames(coverage: any): string[] {
  return [
    coverage.authorized && 'Bengkel resmi',
    coverage.flood && 'Banjir dan angin topan',
    coverage.earthquake && 'Gempa bumi dan tsunami',
    coverage.srcc && 'Kerusuhan',
    coverage.terrorism && 'Terorisme dan sabotase',
    coverage.tpl > 0 && `Ganti rugi orang lain sampai ${formatIDR(coverage.tpl)}`,
  ].filter(Boolean) as string[];
}

export const VehicleFacts: React.FC<{ vehicle: any }> = ({ vehicle }) => (
  <>
    <Fact label="Mobil">{[vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Belum diisi'}</Fact>
    <Fact label="Tahun">{vehicle.year}</Fact>
    <Fact label="Plat nomor">{vehicle.plate ? <span className="font-mono">{vehicle.plate}</span> : 'Belum diisi'}</Fact>
    <Fact label="Harga mobil">{vehicle.price ? <span className="whitespace-nowrap tabular-nums">{formatIDR(vehicle.price)}</span> : 'Belum diisi'}</Fact>
  </>
);

export const CoverageFacts: React.FC<{ coverage: any; insurerName?: string | null }> = ({ coverage, insurerName }) => {
  const extras = extraNames(coverage);
  return (
    <>
      <Fact label="Asuransi">{insurerName ?? 'Belum dipilih'}</Fact>
      <Fact label="Perlindungan">{coverageName(coverage.type)}</Fact>
      <Fact label="Tambahan">{extras.length ? extras.map((x) => <span key={x} className="block">{x}</span>) : 'Tidak ada'}</Fact>
    </>
  );
};

export const PeriodFact: React.FC<{ start: string; end: string }> = ({ start, end }) => (
  <Fact label="Berlaku">
    <span className="block whitespace-nowrap">{formatPeriodDate(start)}</span>
    <span className="block whitespace-nowrap">sampai {formatPeriodDate(end)}</span>
  </Fact>
);
