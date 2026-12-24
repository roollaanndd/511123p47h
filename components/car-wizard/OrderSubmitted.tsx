import React from 'react';
import OfficialPaymentNote from '../shared/OfficialPaymentNote';
import { Button, Mascot } from '../ui';
import { Fact, Notice } from './parts';

interface OrderSubmittedProps {
  orderNumber: string | null;
  vehicle: any;
  /** Menunggu tim memeriksa foto atau asuransi menyetujui, sebelum pembayaran. */
  pendingApproval: boolean;
  invoiceUrl: string | null;
  invoiceFailed: boolean;
  /** Dokumen yang gagal tersimpan. */
  documentNote: string | null;
  onDone: () => void;
}

/**
 * Layar ini tidak pernah menyebut lunas: yang tahu hanya server, setelah
 * pembayaran benar-benar diterima.
 */
const OrderSubmitted: React.FC<OrderSubmittedProps> = ({ orderNumber, vehicle, pendingApproval, invoiceUrl, invoiceFailed, documentNote, onDone }) => (
  <div className="flex min-h-screen flex-col items-center justify-center bg-white px-4 py-12 dark:bg-ds-dk-bg">
    <div className="w-full max-w-md space-y-4">
      <div className="flex flex-col items-center text-center">
        <Mascot pose="celebrate" size={112} />
        <h1 className="mt-4 text-[28px] font-bold leading-tight text-ds-ink">Pengajuan terkirim</h1>
        <p className="mt-2 text-base leading-normal text-ds-ink2">
          {pendingApproval
            ? 'Tim kami dan perusahaan asuransi memeriksa foto dan data kendaraan dulu. Anda diberi tahu setelah disetujui, lalu bisa membayar premi.'
            : invoiceUrl
              ? 'Selesaikan pembayaran di halaman resmi yang terbuka. Polis diproses setelah pembayaran kami terima.'
              : 'Pesanan tersimpan. Polis diproses setelah premi dibayar.'}
        </p>
      </div>

      <dl className="divide-y divide-ds-border rounded-2xl border border-ds-border bg-ds-card px-4 py-2">
        <Fact label="Nomor pesanan"><span className="font-mono">{orderNumber ?? '-'}</span></Fact>
        <Fact label="Status">{pendingApproval ? 'Menunggu persetujuan' : 'Menunggu pembayaran'}</Fact>
        <Fact label="Mobil">{vehicle.brand} {vehicle.model}{vehicle.plate && <span className="block font-mono text-xs text-ds-ink3">{vehicle.plate}</span>}</Fact>
      </dl>

      {!invoiceUrl && !invoiceFailed && <OfficialPaymentNote audience="customer" />}
      {invoiceFailed && (
        <Notice tone="warn" title="Tautan pembayaran belum ada">
          Pesanan sudah tercatat, tetapi tautan pembayarannya belum bisa dibuat. Tim SurePath akan mengirimkannya. Perlindungan belum berlaku sampai polis terbit.
        </Notice>
      )}
      {documentNote && <Notice tone="warn" title="Sebagian dokumen belum tersimpan">{documentNote}</Notice>}

      {invoiceUrl && (
        <a href={invoiceUrl} target="_blank" rel="noopener noreferrer" className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-ds-green px-5 text-sm font-bold text-ds-on-green hover:bg-ds-green-dk">
          Buka halaman pembayaran
        </a>
      )}
      <Button fullWidth className="min-h-[48px]" variant={invoiceUrl ? 'secondary' : 'primary'} onClick={onDone}>Kembali ke beranda</Button>
    </div>
  </div>
);

export default OrderSubmitted;
