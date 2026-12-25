// Menu Polis, Batch B2B, Penawaran B2B dan Klaim di Portal Asuransi (v2.87.0).
//
// Keempatnya daftar berkas yang sama dengan Beranda, hanya disaring menurut
// jenisnya. Keputusan, unggah polis, penawaran dan klaim selesai di berkasnya,
// dengan panel dan tab yang sama di mana pun berkas itu dibuka.
import React, { useMemo } from 'react';
import { Eye, EyeOff, RefreshCw } from 'lucide-react';
import type { InsurerOrder } from '../../../services/insurerService';
import type { Berkas, BerkasAsuransi, JenisBerkas } from '../../../services/berkas';
import { orderSourceOf } from '../../../services/insurerOrderQueue';
import { buildFullOrderReportSpec, type ExportableOrder } from '../../../services/orderExport';
import PolicyReportExportMenu from '../../shared/PolicyReportExportMenu';
import { useToast } from '../../ui/Toast';
import Meja, { Tombol, type MenuMeja } from '../../shared/meja/Meja';
import { PaperIcon, type PaperIconName } from '../../shared/meja/ikon';
import { rupiah } from '../../shared/meja/format';
import { tulisAlamatAsuransi, type MenuBerkasAsuransi } from '../insurerRoutes';
import { laporanPolis } from './laporanAsuransi';
import { PanelAsuransi } from './PanelAsuransi';
import { tabAsuransi } from './IsiAsuransi';
import { useSamar } from './samar';

const TATA: Record<MenuBerkasAsuransi, MenuMeja & { jenis: JenisBerkas; ikon: PaperIconName; kosong: [string, string] }> = {
  orders: {
    jenis: 'order', judul: 'Polis', petunjukCari: 'Cari nomor, nama, pelat, atau kode mitra', ikon: 'policy',
    saring: [
      { id: 'putus', label: 'Perlu keputusan', cocok: (b) => b.perlu === 'putus' },
      { id: 'epolis', label: 'Perlu e-polis', cocok: (b) => b.perlu === 'polis' },
      { id: 'info', label: 'Menunggu jawaban', cocok: (b) => b.giliran === 'mitra' || b.giliran === 'nasabah' },
      { id: 'terbit', label: 'Terbit', cocok: (b) => !b.giliran && !b.batal },
      { id: 'batal', label: 'Ditolak atau batal', cocok: (b) => b.batal },
    ],
    sumber: {
      label: 'Semua sumber',
      opsi: [
        { id: 'MITRA', label: 'Dari mitra', cocok: (b) => orderSourceOf(b.sumber as InsurerOrder) === 'MITRA' },
        { id: 'LANGSUNG', label: 'Langsung dari nasabah', cocok: (b) => orderSourceOf(b.sumber as InsurerOrder) === 'LANGSUNG' },
      ],
    },
    kosong: ['Belum ada order polis', 'Order dari mitra dan nasabah SurePath akan muncul di sini.'],
  },
  batch: {
    jenis: 'batch', judul: 'Batch B2B', petunjukCari: 'Cari perusahaan, nomor batch, atau polis', ikon: 'box',
    saring: [
      { id: 'terbitkan', label: 'Perlu polis induk', cocok: (b) => b.perlu === 'polis-induk' },
      { id: 'terbit', label: 'Terbit', cocok: (b) => !b.giliran },
    ],
    kosong: ['Belum ada batch untuk Anda', 'Batch muncul setelah klien membayar dan SurePath menugaskannya ke Anda.'],
  },
  tawaran: {
    jenis: 'pengajuan', judul: 'Penawaran B2B', petunjukCari: 'Cari perusahaan, jenis, atau proyek', ikon: 'quote',
    saring: [
      { id: 'tawar', label: 'Perlu penawaran', cocok: (b) => b.perlu === 'tawar' },
      { id: 'klien', label: 'Menunggu klien', cocok: (b) => b.giliran === 'b2b' },
      { id: 'pilih', label: 'Klien sudah memilih', cocok: (b) => !b.giliran && !b.batal },
      { id: 'batal', label: 'Tidak dilanjutkan', cocok: (b) => b.batal },
    ],
    kosong: ['Belum ada pengajuan korporat', 'Pengajuan yang ditugaskan SurePath ke Anda akan muncul di sini.'],
  },
  claims: {
    jenis: 'klaim', judul: 'Klaim', petunjukCari: 'Cari nomor klaim, nama, pelat, atau polis', ikon: 'claims',
    saring: [
      { id: 'putus', label: 'Perlu keputusan', cocok: (b) => b.perlu === 'klaim' },
      { id: 'info', label: 'Menunggu jawaban', cocok: (b) => b.giliran === 'nasabah' || b.giliran === 'b2b' },
      { id: 'bayar', label: 'Disetujui', cocok: (b) => b.tahap >= 2 && !b.batal },
      { id: 'batal', label: 'Ditolak', cocok: (b) => b.batal },
    ],
    kosong: ['Belum ada klaim', 'Klaim nasabah dan klien armada atas polis Anda akan muncul di sini.'],
  },
};

interface Props {
  menu: MenuBerkasAsuransi;
  authToken: string;
  nama: string;
  berkas: BerkasAsuransi[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  memuat: boolean;
  menyegarkan: boolean;
  gagal: string | null;
  onUlang: () => void;
}

const MenuAsuransi: React.FC<Props> = ({ menu, authToken, nama, berkas, buka, onBuka, memuat, menyegarkan, gagal, onUlang }) => {
  const toast = useToast();
  const [samar, gantiSamar] = useSamar();
  const tata = TATA[menu];
  const isi = useMemo<Berkas[]>(() => berkas.filter((b) => b.jenis === tata.jenis), [berkas, tata.jenis]);
  const labelSamar = samar ? 'Tampilkan nominal' : 'Sembunyikan nominal';

  const laporan = (terlihat: Berkas[]) => {
    const orders = terlihat.map((b) => b.sumber as InsurerOrder);
    return (
      <PolicyReportExportMenu<any>
        // Excel dan CSV memuat data SPPA lengkap per order; PDF tetap ringkas.
        getSpec={() => buildFullOrderReportSpec(orders.map((o) => ({ ...o, insurer_name: nama })) as unknown as ExportableOrder[], {
          audience: 'insurer', filenameBase: 'SurePath-Data-SPPA-Insurer', title: `Data SPPA, ${nama}`, subtitle: `${orders.length} data`,
          summary: [
            { label: 'Jumlah Polis', value: String(orders.length) },
            { label: 'Total Premi', value: rupiah(orders.reduce((s, o) => s + (o.total_premium ?? 0), 0)) },
          ],
        })}
        getPdfSpec={() => laporanPolis(nama, orders, terlihat)}
        label="Unduh laporan" variant="compact" disabled={!orders.length}
        onError={() => toast.error('Laporan belum bisa diunduh. Coba lagi.')}
      />
    );
  };

  return (
    <Meja
      key={menu} sisi="ins" lang="ID" berkas={isi} buka={buka} onBuka={onBuka} nama={nama} idJudul="insurer-menu-title" samar={samar}
      menu={tata} memuat={memuat} gagal={gagal} onUlang={onUlang}
      alamat={(id) => `${window.location.origin}${tulisAlamatAsuransi({ hal: 'home', berkas: id })}`}
      alat={(terlihat) => (
        <>
          <button type="button" className="mj-bulat" onClick={gantiSamar} aria-pressed={samar} aria-label={labelSamar} title={labelSamar}>{samar ? <Eye size={18} aria-hidden /> : <EyeOff size={18} aria-hidden />}</button>
          <button type="button" className="mj-bulat" onClick={onUlang} disabled={menyegarkan} aria-label="Perbarui"><RefreshCw size={18} className={menyegarkan ? 'mj-putar' : ''} aria-hidden /></button>
          {menu === 'orders' && laporan(terlihat)}
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name={tata.ikon} size={84} />
          <h2>{tata.kosong[0]}</h2>
          <p>{tata.kosong[1]}</p>
          <Tombol onClick={onUlang}>Perbarui</Tombol>
        </div>
      )}
      panel={(b) => <PanelAsuransi key={`${b.id}:${b.perlu ?? ''}:${b.status}`} b={b} token={authToken} />}
      tab={(b) => tabAsuransi(b, { token: authToken, asuransi: nama })}
    />
  );
};

export default MenuAsuransi;
