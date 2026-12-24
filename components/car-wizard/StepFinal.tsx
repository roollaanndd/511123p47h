import React from 'react';
import type { PremiumLine } from '../../services/premiumLines';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';
import PremiumLinesList from '../shared/PremiumLinesList';
import { CoverageFacts, PeriodFact, VehicleFacts } from './orderFacts';
import { Fact, Notice, Section } from './parts';

interface StepFinalProps {
  vehicle: any;
  coverage: any;
  kycData: any;
  survey: any;
  insurerName?: string | null;
  policyStart: string;
  policyEnd: string;
  lines: PremiumLine[];
  total: number;
  /** Pengajuan ditinjau tim dulu, jadi langkah pembayaran dilewati. */
  needsReview: boolean;
  onEdit: (step: number) => void;
}

const Edit: React.FC<{ what: string; onClick: () => void }> = ({ what, onClick }) => (
  <button type="button" onClick={onClick} aria-label={`Ubah ${what}`} className="-my-2.5 -mr-2 min-h-[44px] shrink-0 rounded-lg px-2 text-sm font-bold text-ds-green hover:underline">Ubah</button>
);

const StepFinal: React.FC<StepFinalProps> = ({
  vehicle, coverage, kycData, survey, insurerName, policyStart, policyEnd, lines, total, needsReview, onEdit,
}) => (
  <>
    {!kycData.name?.trim() && (
      <Notice tone="warn" title="Nama pemegang polis belum diisi" action={<Edit what="data diri" onClick={() => onEdit(3)} />}>
        Pengajuan tanpa nama akan ditolak.
      </Notice>
    )}
    {needsReview && (
      <Notice title="Pengajuan ini diperiksa dulu">
        {survey.verdict === 'CLEAN'
          ? `${insurerName ?? 'Perusahaan asuransi'} perlu menyetujui mobil ini dulu.`
          : 'Tim kami dan perusahaan asuransi memeriksa foto mobil Anda dulu.'}
        {' '}Anda membayar premi setelah disetujui.
      </Notice>
    )}
    <Section title="Mobil" action={<Edit what="data mobil" onClick={() => onEdit(0)} />}>
      <dl className="divide-y divide-ds-border"><VehicleFacts vehicle={vehicle} /></dl>
    </Section>
    <Section title="Perlindungan" action={<Edit what="perlindungan" onClick={() => onEdit(1)} />}>
      <dl className="divide-y divide-ds-border">
        <CoverageFacts coverage={coverage} insurerName={insurerName} />
        <PeriodFact start={policyStart} end={policyEnd} />
      </dl>
    </Section>
    <Section title="Pemegang polis" action={<Edit what="data diri" onClick={() => onEdit(3)} />}>
      <dl className="divide-y divide-ds-border">
        <Fact label="Nama">{kycData.name || 'Belum diisi'}</Fact>
        <Fact label="NIK">{kycData.ktp ? <span className="font-mono">{kycData.ktp}</span> : 'Belum diisi'}</Fact>
        <Fact label="Nomor HP">{kycData.phone || 'Belum diisi'}</Fact>
        <Fact label="Email">{kycData.email || 'Belum diisi'}</Fact>
      </dl>
    </Section>
    <Section title="Foto mobil" action={<Edit what="foto mobil" onClick={() => onEdit(5)} />}>
      <p className="text-sm leading-normal text-ds-ink2">
        {survey.verdict === 'CLEAN' ? `Memenuhi syarat, nilai ${survey.score} dari 100.` : 'Diperiksa manual oleh tim kami.'}
      </p>
    </Section>
    <div className="lg:hidden">
      <Section title="Rincian biaya">
        <PremiumLinesList size="md" lines={lines} total={total} className="border-t border-ds-border" />
      </Section>
    </div>
    {needsReview && <OfficialPaymentNote audience="customer" />}
  </>
);

export default StepFinal;
