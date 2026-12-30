// Data order polis di dalam berkas: pertanggungan, kendaraan, tertanggung dan
// pernyataan pemohon. Isi yang sama di Portal Asuransi dan Admin (v2.94.0).
import React from 'react';
import { coverageLabel, readDeclarations, readInsured, readVehicle } from '../../../services/sppaPdf';
import type { ExportableOrder } from '../../../services/orderExport';
import PolicyPeriodSummary from '../PolicyPeriodSummary';
import { Data, Seksi, useMeja } from './Meja';
import { tanggalJam } from './format';

export interface OrderDibaca {
  product_name?: string | null;
  coverage_type?: string | null;
  sum_insured?: number | null;
  total_premium?: number | null;
  addons?: unknown;
  start_date?: string | null;
  end_date?: string | null;
  vehicle_details?: Record<string, any> | null;
}

const isi = (v: string) => (v && v !== '-' ? v : null);

/** `sumber` adalah satu-satunya baris yang berbeda per portal: kode mitra untuk
 *  asuransi, nama mitra untuk Admin. */
export const DataOrder: React.FC<{ o: OrderDibaca; sumber: [string, React.ReactNode] }> = ({ o, sumber }) => {
  const { uang } = useMeja();
  const x = o as unknown as ExportableOrder;
  const orang = readInsured(x), mobil = readVehicle(x), pernyataan = readDeclarations(x);
  const vd = o.vehicle_details ?? {};
  const perluasan = o.addons && typeof o.addons === 'object'
    ? Object.entries(o.addons).filter(([, v]) => Boolean(v) && v !== 'NONE').map(([k, v]) => (typeof v === 'boolean' ? k : `${k}: ${v}`)).join(', ') : '';
  return (
    <>
      <Seksi judul="Pertanggungan">
        <Data baris={[
          ['Produk', o.product_name], ['Jaminan', coverageLabel(o.coverage_type)], ['Nilai pertanggungan', uang(o.sum_insured)],
          ['Total premi', <b key="p">{uang(o.total_premium)}</b>], perluasan ? ['Perluasan', perluasan] : null,
          sumber,
        ]} />
        <PolicyPeriodSummary className="my-2" start={o.start_date} end={o.end_date} sumInsured={o.sum_insured} formatMoney={uang} />
      </Seksi>
      {o.vehicle_details && (
        <Seksi judul="Kendaraan">
          <Data baris={[
            ['Mobil', [vd.make ?? vd.brand, vd.model, vd.year].filter(Boolean).join(' ')],
            ['Pelat', isi(String(vd.plate_number ?? vd.plate ?? `${vd.plateCode ?? ''} ${vd.plateNum ?? ''} ${vd.plateSuffix ?? ''}`).trim())],
            ['Warna', vd.color ? String(vd.color) : null], ['Nomor rangka', isi(mobil.chassis)], ['Nomor mesin', isi(mobil.engine)],
            ['Penggunaan', isi(mobil.use)], ['Leasing', isi(mobil.leasing)],
          ]} />
        </Seksi>
      )}
      <Seksi judul="Tertanggung">
        <Data baris={[
          ['Nama', isi(orang.name)], [orang.company ? 'NPWP' : 'NIK', isi(orang.idValue)], !orang.company && ['Tanggal lahir', isi(orang.birthDate)], !orang.company && ['Pekerjaan', isi(orang.occupation)],
          ['Telepon', isi(orang.phone)], ['Email', isi(orang.email)],
          ['Alamat', [isi(orang.address), isi(orang.city), isi(orang.postalCode)].filter(Boolean).join(', ')],
        ]} />
      </Seksi>
      <Seksi judul="Pernyataan pemohon">
        <Data baris={pernyataan.items.map((d) => [d.text, d.accepted ? 'Ya' : 'Belum'] as [string, string])} />
        <small>{pernyataan.acceptedAt ? `Disetujui pemohon ${tanggalJam(pernyataan.acceptedAt)}` : 'Belum tercatat, karena order dibuat sebelum SPPA digital.'}</small>
      </Seksi>
    </>
  );
};
