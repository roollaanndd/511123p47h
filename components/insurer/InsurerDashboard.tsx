// InsurerDashboard — Beranda Portal Asuransi sebagai Meja kerja (v2.85.0).
//
// Order individual, batch armada, pengajuan korporat dan klaim menjadi satu
// daftar: mana yang menunggu Anda, mana yang menunggu pihak lain. Keputusan,
// penawaran, unggah polis dan klaim diselesaikan di berkasnya langsung.
// Aturan giliran dan batas terlambat (24 jam) ada di services/berkas.ts.
import React, { useEffect, useMemo, useState } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { INSURER_HIDE_AMOUNTS_KEY, maskAmount } from '../../services/opsInsurerSecurity';
import { agentCodeLabel } from '../../services/insurerAgentCode';
import type { InsurerBulkBatch, InsurerOrder } from '../../services/insurerService';
import { telatBerkas, type BerkasAsuransi } from '../../services/berkas';
import type { PolicyReportSpec } from '../../services/policyReportExport';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import { useToast } from '../ui/Toast';
import Meja, { Tombol, type AngkaMeja } from '../shared/meja/Meja';
import { PaperIcon } from '../shared/meja/ikon';
import { rupiah, rupiahRingkas } from '../shared/meja/format';
import { PanelAsuransi } from './meja/PanelAsuransi';
import { lupakanDokumenOrder, tabAsuransi } from './meja/IsiAsuransi';
import { tulisAlamatAsuransi } from './insurerRoutes';

interface Props {
  authToken: string;
  nama: string;
  berkas: BerkasAsuransi[];
  orders: InsurerOrder[];
  batches: InsurerBulkBatch[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  memuat: boolean;
  menyegarkan: boolean;
  gagal: string | null;
  diperbarui: number | null;
  onUlang: () => void;
}

const laporanPolis = (nama: string, orders: InsurerOrder[], berkas: BerkasAsuransi[]): PolicyReportSpec<InsurerOrder> => ({
  filenameBase: 'SurePath-Laporan-Polis-Insurer',
  title: `Laporan Polis, ${nama}`,
  subtitle: 'Ringkasan pengajuan & polis terdaftar di portal asuransi',
  sheetName: 'Laporan Polis',
  summary: [
    { label: 'Total Pengajuan', value: String(orders.length) },
    { label: 'Polis Terbit', value: String(orders.filter((o) => o.status === 'ISSUED').length) },
    { label: 'Menunggu Keputusan', value: String(berkas.filter((b) => b.jenis === 'order' && b.perlu === 'putus').length) },
    { label: 'Total Premi', value: rupiah(orders.reduce((s, o) => s + (o.total_premium ?? 0), 0)) },
  ],
  columns: [
    { header: 'No. Order', width: 18, value: (o) => o.order_number ?? o.id.slice(0, 8) },
    { header: 'No. Polis', width: 18, value: (o) => o.policy_number ?? '-' },
    { header: 'Nasabah', width: 22, value: (o) => o.client_name ?? '-' },
    { header: 'Kode Agen', width: 14, value: (o) => agentCodeLabel(o).text },
    { header: 'Produk', width: 22, value: (o) => o.product_name ?? '-' },
    { header: 'Jaminan', width: 14, value: (o) => o.coverage_type ?? '-' },
    { header: 'Total Premi (IDR)', width: 18, align: 'right', value: (o) => o.total_premium ?? 0 },
    { header: 'Status', width: 14, value: (o) => o.status },
    { header: 'Keputusan', width: 14, value: (o) => o.insurer_decision ?? '-' },
    { header: 'Tanggal', width: 14, value: (o) => new Date(o.created_at).toLocaleDateString('id-ID') },
  ],
  rows: orders,
});

const InsurerDashboard: React.FC<Props> = ({
  authToken, nama, berkas, orders, batches, buka, onBuka, memuat, menyegarkan, gagal, diperbarui, onUlang,
}) => {
  const toast = useToast();
  const [samar, setSamar] = useState<boolean>(() => {
    try { return sessionStorage.getItem(INSURER_HIDE_AMOUNTS_KEY) === '1'; } catch { return false; }
  });
  useEffect(() => lupakanDokumenOrder, []);
  const gantiSamar = () => setSamar((v) => {
    try { sessionStorage.setItem(INSURER_HIDE_AMOUNTS_KEY, v ? '0' : '1'); } catch { /* mode privat browser */ }
    return !v;
  });

  const angka = useMemo<AngkaMeja[]>(() => {
    const telat = berkas.filter((b) => telatBerkas(b)).length;
    const putus = berkas.filter((b) => b.perlu === 'putus' || b.perlu === 'tawar' || b.perlu === 'klaim').length;
    const terbitkan = berkas.filter((b) => b.perlu === 'polis' || b.perlu === 'polis-induk').length;
    const premi = orders.filter((o) => o.status === 'ISSUED').reduce((n, o) => n + (Number(o.total_premium) || 0), 0)
      + batches.filter((b) => b.status === 'ISSUED').reduce((n, b) => n + (Number(b.total_amount) || 0), 0);
    return [
      { id: 'telat', label: 'Lewat 24 jam', nilai: String(telat), nada: telat ? 'merah' : undefined, cocok: (b) => telatBerkas(b) },
      { id: 'putus', label: 'Perlu keputusan', nilai: String(putus), cocok: (b) => b.perlu === 'putus' || b.perlu === 'tawar' || b.perlu === 'klaim' },
      { id: 'terbit', label: 'Perlu diterbitkan', nilai: String(terbitkan), cocok: (b) => b.perlu === 'polis' || b.perlu === 'polis-induk' },
      { id: 'premi', label: 'Premi polis terbit', nilai: maskAmount(rupiahRingkas(premi), samar), cocok: (b) => (b.jenis === 'order' || b.jenis === 'batch') && !b.giliran && !b.batal },
    ];
  }, [berkas, orders, batches, samar]);

  const jam = diperbarui ? new Date(diperbarui).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) : '';
  const labelSamar = samar ? 'Tampilkan nominal' : 'Sembunyikan nominal';
  return (
    <Meja
      sisi="ins" lang="ID" berkas={berkas} buka={buka} onBuka={onBuka} nama={nama} idJudul="insurer-dash-title" samar={samar}
      angka={angka} memuat={memuat} gagal={gagal} onUlang={onUlang}
      alamat={(id) => `${window.location.origin}${tulisAlamatAsuransi({ hal: 'home', berkas: id })}`}
      alat={(
        <>
          <button type="button" className="mj-bulat" onClick={gantiSamar} aria-pressed={samar} aria-label={labelSamar} title={labelSamar}>
            {samar ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}
          </button>
          <button type="button" className="mj-bulat" onClick={onUlang} disabled={menyegarkan} title={jam ? `Diperbarui ${jam}` : undefined} aria-label={jam ? `Perbarui, terakhir ${jam}` : 'Perbarui'}>
            <RefreshCw size={18} className={menyegarkan ? 'mj-putar' : ''} aria-hidden />
          </button>
          <PolicyReportExportMenu
            getSpec={() => laporanPolis(nama, orders, berkas)} label="Unduh laporan" variant="compact" disabled={!orders.length}
            onExported={() => toast.success('Laporan polis sudah diunduh.')} onError={() => toast.error('Laporan belum bisa dibuat. Coba lagi.')}
          />
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name="policy" size={84} />
          <h2>Belum ada berkas untuk Anda</h2>
          <p>Order, armada, pengajuan korporat dan klaim yang ditugaskan SurePath langsung muncul di halaman ini.</p>
          <div className="mj-aksi"><Tombol onClick={onUlang} sibuk={menyegarkan}>Periksa lagi</Tombol></div>
        </div>
      )}
      panel={(b) => <PanelAsuransi key={`${b.id}:${b.perlu ?? ''}:${b.status}`} b={b} token={authToken} />}
      tab={(b) => tabAsuransi(b, { token: authToken, asuransi: nama })}
    />
  );
};

export default InsurerDashboard;
