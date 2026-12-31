// Menu Admin yang isinya berkas (v2.94.0): order polis, klaim, penarikan,
// perubahan polis, dan klien korporat. Daftarnya sama dengan Beranda, disaring
// menurut jenisnya, dengan panel keputusan dan tab yang sama persis.
import React, { useMemo } from 'react';
import type { Berkas, JenisBerkas } from '../../../services/berkas';
import type { BerkasAdmin, KlaimAdmin, OrderAdmin } from '../../../services/berkasAdmin';
import { BATAS_ORDER } from '../../../services/adminBerkas';
import { needsPhotoAttention } from '../../../services/surveyPhotoVerification';
import { buildFullOrderReportSpec, buildSummaryOrderReportSpec, type ExportableOrder } from '../../../services/orderExport';
import PolicyReportExportMenu from '../../shared/PolicyReportExportMenu';
import { useToast } from '../../ui/Toast';
import Meja, { Tombol, type MenuMeja, type SaringMenu } from '../../shared/meja/Meja';
import { PaperIcon, type PaperIconName } from '../../shared/meja/ikon';
import { AlatAdmin } from './BerandaAdmin';
import { PanelAdmin, useOperator } from './PanelAdmin';
import { tabAdmin } from './IsiAdmin';
import { tulisAlamatAdmin, type MenuBerkasAdmin } from './alamatAdmin';
import type { GagalMuat } from './useBerkasAdmin';
import { useSamarAdmin } from './samarAdmin';

const dariMitra = (b: Berkas) => { const o = b.sumber as OrderAdmin; return !!o.agent_id && o.agent_id !== o.client_id; };
const BATAL: SaringMenu = { id: 'batal', label: 'Ditolak atau batal', cocok: (b) => b.batal };

type Tata = MenuMeja & { jenis: JenisBerkas[]; ikon: PaperIconName; kosong: [string, string] };
const ORDER: Tata = {
  jenis: ['order'], judul: 'Order polis', petunjukCari: 'Cari nomor, nama, pelat, KTP, atau asuransi', ikon: 'policy',
  saring: [
    { id: 'tinjau', label: 'Perlu keputusan', cocok: (b) => b.perlu === 'tinjau' },
    { id: 'terbit', label: 'Perlu polis', cocok: (b) => b.perlu === 'terbitkan' },
    { id: 'foto', label: 'Foto perlu dicek', cocok: (b) => b.perlu === 'tinjau' && needsPhotoAttention((b.sumber as OrderAdmin).vehicle_details) },
    { id: 'info', label: 'Menunggu jawaban', cocok: (b) => b.giliran === 'mitra' || b.giliran === 'nasabah' },
    { id: 'selesai', label: 'Terbit', cocok: (b) => !b.giliran && !b.batal }, BATAL,
  ],
  sumber: { label: 'Semua sumber', opsi: [{ id: 'MITRA', label: 'Dari mitra', cocok: dariMitra }, { id: 'LANGSUNG', label: 'Langsung dari nasabah', cocok: (b) => !dariMitra(b) }] },
  kosong: ['Belum ada order polis', 'Order dari mitra dan nasabah langsung muncul di sini.'],
};
const TATA: Record<MenuBerkasAdmin, Tata> = {
  policy_orders: ORDER,
  approvals: ORDER,
  claims_admin: {
    jenis: ['klaim'], judul: 'Klaim', petunjukCari: 'Cari nomor klaim, nama, polis, atau lokasi', ikon: 'claims',
    saring: [
      { id: 'putus', label: 'Perlu keputusan', cocok: (b) => b.perlu === 'klaim' },
      { id: 'bayar', label: 'Perlu dibayar', cocok: (b) => b.perlu === 'bayar-klaim' },
      { id: 'curiga', label: 'Foto mencurigakan', cocok: (b) => ['REVIEW_REQUIRED', 'REJECTED'].includes((b.sumber as KlaimAdmin).ai_fraud_verdict ?? '') },
      { id: 'info', label: 'Menunggu jawaban', cocok: (b) => b.giliran === 'nasabah' || b.giliran === 'b2b' },
      { id: 'selesai', label: 'Dibayar', cocok: (b) => !b.giliran && !b.batal }, { ...BATAL, label: 'Ditolak' },
    ],
    sumber: {
      label: 'Semua pelapor',
      opsi: [
        { id: 'NASABAH', label: 'Nasabah', cocok: (b) => !(b.sumber as KlaimAdmin).b2b_batch_id },
        { id: 'ARMADA', label: 'Klien armada', cocok: (b) => !!(b.sumber as KlaimAdmin).b2b_batch_id },
      ],
    },
    kosong: ['Belum ada klaim', 'Klaim dari nasabah dan klien armada langsung muncul di sini.'],
  },
  withdrawals: {
    jenis: ['penarikan'], judul: 'Penarikan mitra', petunjukCari: 'Cari nama mitra, bank, atau pemilik rekening', ikon: 'withdraw',
    saring: [
      { id: 'setuju', label: 'Perlu persetujuan', cocok: (b) => b.perlu === 'setujui-tarik' },
      { id: 'kirim', label: 'Siap dikirim', cocok: (b) => b.perlu === 'cairkan' },
      { id: 'cek', label: 'Cek di Xendit', cocok: (b) => b.giliran === 'sp' && !b.perlu },
      { id: 'bank', label: 'Diproses bank', cocok: (b) => b.giliran === 'bank' },
      { id: 'cair', label: 'Sudah cair', cocok: (b) => !b.giliran && !b.batal }, { ...BATAL, label: 'Ditolak atau gagal' },
    ],
    kosong: ['Belum ada penarikan', 'Permintaan tarik saldo dari mitra langsung muncul di sini.'],
  },
  endorsements: {
    jenis: ['endorsemen'], judul: 'Perubahan polis', petunjukCari: 'Cari nomor order, nama, atau isi perubahan', ikon: 'endorsements',
    saring: [
      { id: 'putus', label: 'Perlu keputusan', cocok: (b) => b.perlu === 'endorsemen' }, { id: 'setuju', label: 'Disetujui', cocok: (b) => !b.giliran && !b.batal }, { ...BATAL, label: 'Ditolak' },
    ],
    kosong: ['Belum ada permintaan', 'Permintaan ganti alamat, pelat, atau nilai pertanggungan dari mitra muncul di sini.'],
  },
  b2b: {
    jenis: ['batch', 'pengajuan'], judul: 'Klien korporat', petunjukCari: 'Cari perusahaan, nomor order, atau asuransi', ikon: 'bag',
    saring: [
      { id: 'tugas', label: 'Pilih asuransi', cocok: (b) => b.perlu === 'tugaskan' || b.perlu === 'teruskan' },
      { id: 'kejar', label: 'Asuransi terlambat', cocok: (b) => b.perlu === 'kejar' },
      { id: 'ins', label: 'Di asuransi', cocok: (b) => b.giliran === 'ins' && b.perlu !== 'kejar' },
      { id: 'klien', label: 'Menunggu klien', cocok: (b) => b.giliran === 'b2b' },
      { id: 'selesai', label: 'Selesai', cocok: (b) => !b.giliran && !b.batal }, { ...BATAL, label: 'Tidak dilanjutkan' },
    ],
    sumber: { label: 'Order dan pengajuan', opsi: [{ id: 'ORDER', label: 'Order armada', cocok: (b) => b.jenis === 'batch' }, { id: 'AJUAN', label: 'Pengajuan', cocok: (b) => b.jenis === 'pengajuan' }] },
    kosong: ['Belum ada order korporat', 'Order armada dan pengajuan dari klien B2B langsung muncul di sini.'],
  },
};

/** Saringan yang menyangkut pekerjaan Admin diganti dengan yang di tangan Operator. */
const DI_ADMIN: SaringMenu = { id: 'admin', label: 'Menunggu Admin', cocok: (b) => b.giliran === 'admin' };
const saringOperator = (saring: SaringMenu[]): SaringMenu[] => saring.map((s) => (
  s.id === 'terbit' || s.id === 'bayar' ? DI_ADMIN : s.id === 'putus' ? { ...s, label: 'Perlu diperiksa' } : s
));

interface Props {
  menu: MenuBerkasAdmin;
  nama: string;
  berkas: BerkasAdmin[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  memuat: boolean;
  menyegarkan: boolean;
  gagal: GagalMuat | null;
  diperbarui: number | null;
  onUlang: () => void;
  /** Hanya di menu B2B: pengguna korporat, paket, dan jejak order. */
  onKelola?: () => void;
}

const MenuAdmin: React.FC<Props> = ({ menu, nama, berkas, buka, onBuka, memuat, menyegarkan, gagal, diperbarui, onUlang, onKelola }) => {
  const toast = useToast();
  const [samar] = useSamarAdmin();
  const operator = useOperator();
  const tata = useMemo<Tata>(() => (operator ? { ...TATA[menu], saring: saringOperator(TATA[menu].saring) } : TATA[menu]), [menu, operator]);
  const isi = useMemo<Berkas[]>(() => berkas.filter((b) => tata.jenis.includes(b.jenis)), [berkas, tata]);
  const penuh = tata.jenis[0] === 'order' && isi.length >= BATAS_ORDER;

  const laporan = (terlihat: Berkas[]) => {
    const orders = terlihat.map((b) => b.sumber) as unknown as ExportableOrder[];
    const isiLaporan = { audience: 'admin' as const, filenameBase: 'SurePath-Order-Polis', summary: [{ label: 'Jumlah order', value: String(orders.length) }] };
    return (
      <PolicyReportExportMenu<ExportableOrder>
        label="Unduh laporan" variant="compact" disabled={!orders.length}
        getSpec={() => buildFullOrderReportSpec(orders, { ...isiLaporan, title: 'Data Order Polis (SPPA)', subtitle: `${orders.length} order` })}
        getPdfSpec={() => buildSummaryOrderReportSpec(orders, { ...isiLaporan, title: 'Data Order Polis', subtitle: `${orders.length} order` })}
        onExported={() => toast.success('Laporan order sudah diunduh.')} onError={() => toast.error('Laporan belum bisa dibuat. Coba lagi.')}
      />
    );
  };

  return (
    <Meja
      key={tata.judul} sisi="sp" lang="ID" berkas={isi} buka={buka} onBuka={onBuka} nama={nama} idJudul="admin-menu-title" samar={samar}
      menu={tata} memuat={memuat} gagal={gagal?.isi} ketGagal={gagal?.sebagian ? gagal.isi : undefined} onUlang={onUlang}
      alamat={(id) => `${window.location.origin}${tulisAlamatAdmin(menu, { berkas: id })}`}
      atas={penuh ? <p className="mj-catatan">Menampilkan {BATAS_ORDER.toLocaleString('id-ID')} order terbaru.{operator ? '' : ' Order yang lebih lama ada di Laporan keuangan.'}</p> : undefined}
      alat={(terlihat) => (
        <>
          <AlatAdmin menyegarkan={menyegarkan} diperbarui={diperbarui} onUlang={onUlang} />
          {tata.jenis[0] === 'order' && !operator && laporan(terlihat)}
          {onKelola && <button type="button" className="mj-b" data-kecil onClick={onKelola}>Kelola klien</button>}
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name={tata.ikon} size={84} />
          <h2>{tata.kosong[0]}</h2>
          <p>{tata.kosong[1]}</p>
          <div className="mj-aksi"><Tombol onClick={onUlang} sibuk={menyegarkan}>Periksa lagi</Tombol>{onKelola && <Tombol onClick={onKelola}>Kelola klien</Tombol>}</div>
        </div>
      )}
      panel={(b) => <PanelAdmin key={`${b.id}:${b.perlu ?? ''}:${b.status}`} b={b} />}
      tab={(b) => tabAdmin(b, { semua: berkas, onBuka, muatUlang: onUlang, operator })}
    />
  );
};

export default MenuAdmin;
