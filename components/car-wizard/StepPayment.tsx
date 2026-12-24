import React from 'react';
import { formatIDR } from './WizardUI';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';
import { Section } from './parts';

interface StepPaymentProps {
  totalPayable: number;
  /** Dari server: apakah tautan pembayaran online bisa dibuat. */
  onlinePayment: boolean;
}

/**
 * Langkah terakhir pembelian mobil oleh nasabah: mengirim pengajuan. Pembayaran
 * hanya lewat tautan resmi dari server atau petunjuk resmi dari tim SurePath,
 * jadi layar ini tidak menampilkan rekening atau metode yang belum bisa dipakai.
 * Tombol kirim ada di bilah bawah (CarInsuranceWizard).
 */
const StepPayment: React.FC<StepPaymentProps> = ({ totalPayable, onlinePayment }) => (
  <>
    <Section>
      <p className="text-sm text-ds-ink2">Total premi</p>
      <p className="mt-1 whitespace-nowrap text-[28px] font-bold leading-tight tabular-nums text-ds-ink">{formatIDR(totalPayable)}</p>
      <h2 className="mt-6 text-base font-bold text-ds-ink">Setelah pengajuan dikirim</h2>
      <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-normal text-ds-ink2">
        <li>Tim SurePath memeriksa data dan foto kendaraan.</li>
        <li>{onlinePayment ? 'Anda membayar lewat tautan pembayaran resmi.' : 'Anda menerima petunjuk pembayaran resmi, lalu membayar premi.'}</li>
        <li>Perusahaan asuransi menerbitkan polis. Perlindungan berlaku setelah polis terbit.</li>
      </ol>
    </Section>
    {!onlinePayment && <OfficialPaymentNote audience="customer" />}
  </>
);

export default StepPayment;
