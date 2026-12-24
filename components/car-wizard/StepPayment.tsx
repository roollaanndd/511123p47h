import React from 'react';
import { formatIDR } from './WizardUI';
import { Button } from '../ui';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';

interface StepPaymentProps {
  totalPayable: number;
  /** Dari server: apakah tautan pembayaran online bisa dibuat. */
  onlinePayment: boolean;
  onSubmit: () => void;
  loading: boolean;
}

/**
 * Langkah terakhir pembelian mobil oleh nasabah: mengirim pengajuan. Pembayaran
 * hanya lewat tautan resmi dari server atau petunjuk resmi dari tim SurePath,
 * jadi layar ini tidak menampilkan rekening atau metode yang belum bisa dipakai.
 */
const StepPayment: React.FC<StepPaymentProps> = ({ totalPayable, onlinePayment, onSubmit, loading }) => (
  <div className="space-y-5 pb-24">
    <section className="rounded-2xl border border-neutral-200 bg-white p-5">
      <p className="text-sm text-neutral-600">Total premi</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-neutral-900">{formatIDR(totalPayable)}</p>
      <h3 className="mt-5 text-sm font-semibold text-neutral-900">Setelah pengajuan dikirim</h3>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-700">
        <li>Tim SurePath memeriksa data dan foto kendaraan.</li>
        <li>{onlinePayment ? 'Anda membayar lewat tautan pembayaran resmi.' : 'Anda menerima petunjuk pembayaran resmi, lalu membayar premi.'}</li>
        <li>Perusahaan asuransi menerbitkan polis. Perlindungan berlaku setelah polis terbit.</li>
      </ol>
    </section>

    {!onlinePayment && <OfficialPaymentNote audience="customer" />}

    <Button size="lg" fullWidth loading={loading} onClick={onSubmit}>
      {onlinePayment ? 'Kirim dan lanjut bayar' : 'Kirim pengajuan'}
    </Button>
  </div>
);

export default StepPayment;
