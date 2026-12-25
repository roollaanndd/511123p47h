// Menu Order, Pengajuan dan Penawaran di Portal B2B (v2.87.0).
//
// Ketiganya daftar berkas yang sama dengan Beranda, hanya disaring menurut
// isinya. Berkas terbuka di sebelah daftarnya dengan panel dan tab yang sama,
// jadi pekerjaan yang bisa selesai di Beranda juga bisa selesai di sini.
import React, { useMemo } from 'react';
import { Plus, RefreshCw } from 'lucide-react';
import { Language } from '../../../types';
import type { SpB2BBatch, SpNotification } from '../../../services/supabaseService';
import { penawaranBisaDiterima, type Berkas, type LangBerkas, type SumberPengajuan } from '../../../services/berkas';
import PolicyReportExportMenu from '../../shared/PolicyReportExportMenu';
import { useToast } from '../../ui/Toast';
import Meja, { Tombol, type SaringMenu } from '../../shared/meja/Meja';
import { PaperIcon, type PaperIconName } from '../../shared/meja/ikon';
import { rupiahRingkas } from '../../shared/meja/format';
import { b2bBerkasPath, type B2BMenuBerkas } from '../b2bRoutes';
import { laporanBatch } from './laporanB2B';
import { PanelB2B } from './PanelB2B';
import { tabB2B } from './IsiB2B';

interface Props {
  menu: B2BMenuBerkas;
  pantau: boolean;
  clientId: string;
  perusahaan: string;
  berkas: Berkas[];
  notifikasi: SpNotification[];
  buka: string | null;
  onBuka: (id: string | null) => void;
  onNavigate: (section: string) => void;
  lang: Language;
  memuat: boolean;
  menyegarkan: boolean;
  gagal: string | null;
  onUlang: () => void;
}

const sumberAjuan = (b: Berkas) => b.sumber as SumberPengajuan;

/** Di menu Penawaran, barisnya menyebut siapa yang menawar dan harga terendahnya. */
function barisPenawaran(b: Berkas, en: boolean): Berkas {
  const { penawaran, pengajuan } = sumberAjuan(b);
  const nama = [...new Set(penawaran.map((q) => q.insurer_name).filter(Boolean))].join(', ');
  const pilihan = penawaran.filter((q) => penawaranBisaDiterima(q));
  const harga = (pilihan.length ? pilihan : penawaran).map((q) => Number(q.premium_amount)).filter((n) => n > 0);
  const mulai = harga.length > 1 ? `${en ? 'from' : 'mulai'} ${rupiahRingkas(Math.min(...harga), en)}` : harga.length ? rupiahRingkas(harga[0], en) : '';
  return { ...b, ket: [b.ket.startsWith(pengajuan.company_name) ? pengajuan.company_name : '', nama, mulai].filter(Boolean).join(' · ') || b.ket };
}

const MenuB2B: React.FC<Props> = ({
  menu, pantau, clientId, perusahaan, berkas, notifikasi, buka, onBuka, onNavigate, lang, memuat, menyegarkan, gagal, onUlang,
}) => {
  const en = lang === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const bahasa: LangBerkas = en ? 'EN' : 'ID';
  const sisi = pantau ? 'pantau' as const : 'b2b' as const;
  const toast = useToast();

  const isi = useMemo(() => (menu === 'batches'
    ? berkas.filter((b) => b.jenis === 'batch')
    : menu === 'submissions'
      ? berkas.filter((b) => b.jenis === 'pengajuan')
      : berkas.filter((b) => b.jenis === 'pengajuan' && sumberAjuan(b).penawaran.length > 0).map((b) => barisPenawaran(b, en))), [berkas, menu, en]);

  const TATA: Record<B2BMenuBerkas, { judul: string; cari: string; saring: SaringMenu[]; tabAwal?: string; ikon: PaperIconName; kosong: [string, string]; buat: [string, string] }> = {
    batches: {
      judul: t('Order unit dan batch', 'Unit orders and batches'), cari: t('Cari nomor order, polis, atau asuransi', 'Search order, policy, or insurer'),
      saring: [
        { id: 'tagihan', label: t('Buat tagihan', 'Create invoice'), cocok: (b) => b.perlu === 'tagihan' },
        { id: 'bayar', label: t('Harus dibayar', 'To pay'), cocok: (b) => b.perlu === 'bayar' },
        { id: 'terbitkan', label: t('Menunggu polis', 'Awaiting policy'), cocok: (b) => b.tahap === 2 && !b.batal },
        { id: 'terbit', label: t('Polis terbit', 'Policy issued'), cocok: (b) => !b.giliran && !b.batal },
        { id: 'batal', label: t('Dibatalkan', 'Cancelled'), cocok: (b) => b.batal },
      ],
      ikon: 'box', kosong: [t('Belum ada order', 'No orders yet'), pantau ? t('Order klien akan muncul di sini.', 'Client orders will show here.') : t('Order satu unit, atau impor seluruh armada dari satu file Excel.', 'Order one unit, or import a whole fleet from one Excel file.')],
      buat: ['new-unit', t('Order baru', 'New order')],
    },
    submissions: {
      judul: t('Pengajuan', 'Requests'), cari: t('Cari jenis, proyek, atau lokasi', 'Search type, project, or location'),
      saring: [
        { id: 'sp', label: t('Disiapkan SurePath', 'With SurePath'), cocok: (b) => b.giliran === 'sp' && b.tahap < 3 },
        { id: 'ins', label: t('Ditinjau asuransi', 'Under review'), cocok: (b) => b.giliran === 'ins' },
        { id: 'jawab', label: t('Perlu dokumen', 'Documents needed'), cocok: (b) => b.perlu === 'jawab' },
        { id: 'tawaran', label: t('Penawaran masuk', 'Quotes in'), cocok: (b) => b.perlu === 'tawaran' },
        { id: 'terima', label: t('Diterima', 'Accepted'), cocok: (b) => b.tahap >= 3 },
        { id: 'batal', label: t('Tidak dilanjutkan', 'Not continued'), cocok: (b) => b.batal },
      ],
      ikon: 'document', kosong: [t('Belum ada pengajuan', 'No requests yet'), pantau ? t('Pengajuan klien akan muncul di sini.', 'Client requests will show here.') : t('Ajukan armada besar, jaminan proyek, atau kesehatan karyawan. SurePath mencarikan penawarannya.', 'Request a large fleet, a project bond, or employee health. SurePath finds the quotes.')],
      buat: ['new-single', t('Ajuan baru', 'New request')],
    },
    quotes: {
      judul: t('Penawaran', 'Quotes'), cari: t('Cari asuransi atau jenis pengajuan', 'Search insurer or request type'), tabAwal: 'tawaran',
      saring: [
        { id: 'putus', label: t('Perlu diputuskan', 'To decide'), cocok: (b) => b.perlu === 'tawaran' },
        { id: 'terima', label: t('Diterima', 'Accepted'), cocok: (b) => b.tahap >= 3 },
        { id: 'lewat', label: t('Kedaluwarsa', 'Expired'), cocok: (b) => b.perlu === 'ajukan-ulang' },
        { id: 'batal', label: t('Tidak dilanjutkan', 'Not continued'), cocok: (b) => b.batal },
      ],
      ikon: 'quote', kosong: [t('Belum ada penawaran', 'No quotes yet'), pantau ? t('Penawaran untuk klien akan muncul di sini.', 'Quotes for clients will show here.') : t('Harga dari asuransi muncul di sini setelah pengajuan Anda ditinjau.', 'Prices from insurers show here once your request has been reviewed.')],
      buat: ['new-single', t('Ajuan baru', 'New request')],
    },
  };
  const tata = TATA[menu];
  const buat = (utama: boolean) => !pantau && (
    <Tombol jenis={utama ? 'utama' : undefined} onClick={() => onNavigate(tata.buat[0])}><Plus size={18} aria-hidden />{tata.buat[1]}</Tombol>
  );

  return (
    <Meja
      key={menu} sisi={sisi} lang={bahasa} berkas={isi} buka={buka} onBuka={onBuka} nama={perusahaan} idJudul="b2b-menu-title"
      menu={{ judul: tata.judul, petunjukCari: tata.cari, saring: tata.saring, tabAwal: tata.tabAwal }}
      memuat={memuat} gagal={gagal} onUlang={onUlang}
      alamat={(id) => `${window.location.origin}${b2bBerkasPath(id)}`}
      alat={(terlihat) => (
        <>
          <button type="button" className="mj-bulat" onClick={onUlang} disabled={menyegarkan} aria-label={t('Perbarui', 'Refresh')}><RefreshCw size={18} className={menyegarkan ? 'mj-putar' : ''} aria-hidden /></button>
          {menu === 'batches' && (
            <PolicyReportExportMenu
              getSpec={() => laporanBatch(terlihat.map((b) => b.sumber as SpB2BBatch), perusahaan, pantau)} label={t('Unduh laporan', 'Download report')} variant="compact" disabled={!terlihat.length}
              onError={() => toast.error(t('Laporan belum bisa diunduh. Coba lagi.', 'The report could not be downloaded. Try again.'))}
            />
          )}
          {berkas.length > 0 && buat(true)}
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name={tata.ikon} size={84} />
          <h2>{tata.kosong[0]}</h2>
          <p>{tata.kosong[1]}</p>
          <div className="mj-aksi">{pantau ? <Tombol onClick={onUlang}>{t('Perbarui', 'Refresh')}</Tombol> : buat(true)}</div>
        </div>
      )}
      panel={(b) => <PanelB2B b={b} clientId={clientId} perusahaan={pantau && b.jenis === 'pengajuan' ? sumberAjuan(b).pengajuan.company_name : perusahaan} bahasa={lang} onAjukan={() => onNavigate('new-single')} />}
      tab={(b) => tabB2B(b, { bahasa: lang, clientId, perusahaan, notifikasi, sisi })}
    />
  );
};

export default MenuB2B;
