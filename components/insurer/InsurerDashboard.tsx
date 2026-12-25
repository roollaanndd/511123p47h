// InsurerDashboard — Beranda Portal Asuransi sebagai Meja kerja (v2.86.0).
//
// Order individual, batch armada, pengajuan korporat dan klaim menjadi satu
// daftar: mana yang menunggu Anda, mana yang menunggu pihak lain. Keputusan,
// penawaran, unggah polis dan klaim diselesaikan di berkasnya langsung.
// Aturan giliran dan batas terlambat (24 jam) ada di services/berkas.ts.
import React, { useMemo } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import { maskAmount } from '../../services/opsInsurerSecurity';
import type { InsurerBulkBatch, InsurerOrder } from '../../services/insurerService';
import { telatBerkas, type BerkasAsuransi } from '../../services/berkas';
import PolicyReportExportMenu from '../shared/PolicyReportExportMenu';
import { useToast } from '../ui/Toast';
import Meja, { Tombol, type AngkaMeja } from '../shared/meja/Meja';
import { PaperIcon } from '../shared/meja/ikon';
import { rupiahRingkas } from '../shared/meja/format';
import { PanelAsuransi } from './meja/PanelAsuransi';
import { tabAsuransi } from './meja/IsiAsuransi';
import { laporanPolis } from './meja/laporanAsuransi';
import { useSamar } from './meja/samar';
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

const InsurerDashboard: React.FC<Props> = ({
  authToken, nama, berkas, orders, batches, buka, onBuka, memuat, menyegarkan, gagal, diperbarui, onUlang,
}) => {
  const toast = useToast();
  const [samar, gantiSamar] = useSamar();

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
