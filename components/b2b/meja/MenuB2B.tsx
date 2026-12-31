// Menu Order, Pengajuan, Penawaran dan Klaim di Portal B2B (v2.87.0, v2.90.0).
//
// Semuanya daftar berkas yang sama dengan Beranda, hanya disaring menurut
// isinya. Berkas terbuka di sebelah daftarnya dengan panel dan tab yang sama,
// jadi pekerjaan yang bisa selesai di Beranda juga bisa selesai di sini.
import React, { useMemo } from 'react';
import { Mail, MessageCircle, Plus, RefreshCw } from 'lucide-react';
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
import { useLaporKlaim } from './konteksKlaim';
import { tujuanAjukanLagi } from '../menuB2B';
import type { B2BClaim } from '../../../services/b2bClaims';
import { SUREPATH_EMAIL, SUREPATH_WHATSAPP_ON, surepathWhatsAppUrl } from '../../../constants';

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
  /** Server sudah menerima klaim B2B; null selagi belum diketahui. */
  klaimAktif?: boolean | null;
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
  menu, pantau, clientId, perusahaan, berkas, notifikasi, buka, onBuka, onNavigate, lang, memuat, menyegarkan, gagal, onUlang, klaimAktif = null,
}) => {
  const en = lang === Language.EN;
  const t = (id: string, eng: string) => (en ? eng : id);
  const bahasa: LangBerkas = en ? 'EN' : 'ID';
  const sisi = pantau ? 'pantau' as const : 'b2b' as const;
  const toast = useToast();

  const lapor = useLaporKlaim();
  // Lapor klaim sebelum portal klaim aktif: WhatsApp bila saklar WhatsApp SurePath
  // menyala (constants.ts), kalau tidak lewat email dengan perusahaan di subjek.
  const klaimPesan = t(`Halo SurePath, saya dari ${perusahaan} ingin melaporkan klaim.`, `Hello SurePath, I am from ${perusahaan} and would like to report a claim.`);
  const klaimWa = surepathWhatsAppUrl(klaimPesan);

  const isi = useMemo(() => (menu === 'batches'
    ? berkas.filter((b) => b.jenis === 'batch')
    : menu === 'claims'
      ? berkas.filter((b) => b.jenis === 'klaim')
    : menu === 'submissions'
      ? berkas.filter((b) => b.jenis === 'pengajuan')
      : berkas.filter((b) => b.jenis === 'pengajuan' && sumberAjuan(b).penawaran.length > 0).map((b) => barisPenawaran(b, en))), [berkas, menu, en]);

  // Satu pintu: semua yang baru dimulai dari halaman Buat pengajuan.
  const BUAT: [string, string] = ['new', t('Buat pengajuan', 'Create a request')];
  const TATA: Record<B2BMenuBerkas, { judul: string; cari: string; saring: SaringMenu[]; tabAwal?: string; ikon: PaperIconName; kosong: [string, string]; buat: [string, string] }> = {
    batches: {
      judul: t('Order kendaraan', 'Vehicle orders'), cari: t('Cari nomor order, polis, atau asuransi', 'Search order, policy, or insurer'),
      saring: [
        { id: 'tagihan', label: t('Buat tagihan', 'Create invoice'), cocok: (b) => b.perlu === 'tagihan' },
        { id: 'bayar', label: t('Harus dibayar', 'To pay'), cocok: (b) => b.perlu === 'bayar' },
        { id: 'terbitkan', label: t('Menunggu polis', 'Awaiting policy'), cocok: (b) => b.tahap === 2 && !b.batal },
        { id: 'terbit', label: t('Polis terbit', 'Policy issued'), cocok: (b) => !b.giliran && !b.batal },
        { id: 'batal', label: t('Dibatalkan', 'Cancelled'), cocok: (b) => b.batal },
      ],
      ikon: 'box', kosong: [t('Belum ada order', 'No orders yet'), pantau ? t('Order klien akan muncul di sini.', 'Client orders will show here.') : t('Order satu unit, atau impor seluruh armada dari satu file Excel.', 'Order one unit, or import a whole fleet from one Excel file.')],
      buat: BUAT,
    },
    submissions: {
      judul: t('Permintaan penawaran', 'Quote requests'), cari: t('Cari jenis, proyek, atau lokasi', 'Search type, project, or location'),
      saring: [
        { id: 'sp', label: t('Disiapkan SurePath', 'With SurePath'), cocok: (b) => b.giliran === 'sp' && b.tahap < 3 },
        { id: 'ins', label: t('Ditinjau asuransi', 'Under review'), cocok: (b) => b.giliran === 'ins' },
        { id: 'jawab', label: t('Perlu dokumen', 'Documents needed'), cocok: (b) => b.perlu === 'jawab' },
        { id: 'tawaran', label: t('Penawaran masuk', 'Quotes in'), cocok: (b) => b.perlu === 'tawaran' },
        { id: 'terima', label: t('Diterima', 'Accepted'), cocok: (b) => b.tahap >= 3 },
        { id: 'batal', label: t('Tidak dilanjutkan', 'Not continued'), cocok: (b) => b.batal },
      ],
      ikon: 'document', kosong: [t('Belum ada permintaan penawaran', 'No quote requests yet'), pantau ? t('Pengajuan klien akan muncul di sini.', 'Client requests will show here.') : t('Ajukan armada besar, jaminan proyek, atau kesehatan karyawan. SurePath mencarikan penawarannya.', 'Request a large fleet, a project bond, or employee health. SurePath finds the quotes.')],
      buat: BUAT,
    },
    quotes: {
      judul: t('Penawaran masuk', 'Quotes received'), cari: t('Cari asuransi atau jenis pengajuan', 'Search insurer or request type'), tabAwal: 'tawaran',
      saring: [
        { id: 'putus', label: t('Perlu diputuskan', 'To decide'), cocok: (b) => b.perlu === 'tawaran' },
        { id: 'terima', label: t('Diterima', 'Accepted'), cocok: (b) => b.tahap >= 3 },
        { id: 'lewat', label: t('Kedaluwarsa', 'Expired'), cocok: (b) => b.perlu === 'ajukan-ulang' },
        { id: 'batal', label: t('Tidak dilanjutkan', 'Not continued'), cocok: (b) => b.batal },
      ],
      ikon: 'quote', kosong: [t('Belum ada penawaran', 'No quotes yet'), pantau ? t('Penawaran untuk klien akan muncul di sini.', 'Quotes for clients will show here.') : t('Harga dari asuransi muncul di sini setelah pengajuan Anda ditinjau.', 'Prices from insurers show here once your request has been reviewed.')],
      buat: BUAT,
    },
    claims: {
      judul: t('Klaim', 'Claims'), cari: t('Cari pelat, nomor klaim, atau polis', 'Search plate, claim number, or policy'),
      saring: [
        { id: 'jawab', label: t('Perlu dijawab', 'Needs an answer'), cocok: (b) => b.perlu === 'jawab-klaim' },
        { id: 'periksa', label: t('Diperiksa', 'Under review'), cocok: (b) => !b.batal && b.tahap < 2 && b.perlu !== 'jawab-klaim' },
        { id: 'setuju', label: t('Disetujui', 'Approved'), cocok: (b) => b.tahap === 2 },
        { id: 'bayar', label: t('Dibayar', 'Paid'), cocok: (b) => b.tahap > 2 },
        { id: 'batal', label: t('Tidak disetujui', 'Not approved'), cocok: (b) => b.batal },
      ],
      ikon: 'claims', kosong: klaimAktif === false
        ? [t('Lapor klaim lewat portal segera aktif', 'Claims in the portal are coming soon'), (SUREPATH_WHATSAPP_ON
          ? t('Sementara itu, laporkan lewat WhatsApp SurePath. Siapkan pelat nomor, tanggal dan lokasi kejadian, foto kerusakan, serta surat laporan polisi bila ada.', 'Until then, report through SurePath on WhatsApp. Have the plate number, date and place, photos of the damage, and any police report ready.')
          : t(`Sementara itu, laporkan lewat email ke ${SUREPATH_EMAIL}. Sertakan pelat nomor, tanggal dan lokasi kejadian, foto kerusakan, serta surat laporan polisi bila ada.`, `Until then, report by email to ${SUREPATH_EMAIL}. Include the plate number, date and place, photos of the damage, and any police report.`))]
        : [t('Belum ada klaim', 'No claims yet'), pantau ? t('Klaim dari klien akan muncul di sini.', 'Client claims will show here.') : t('Bila unit Anda mengalami kejadian, laporkan di sini. Anda bisa melihat sampai mana klaimnya diperiksa.', 'If something happens to one of your units, report it here. You can follow how far the review has come.')],
      buat: ['claims', t('Lapor klaim', 'Report a claim')],
    },
  };
  const tata = TATA[menu];
  const bisaBuat = !pantau && (menu !== 'claims' || !!lapor);
  const buat = (utama: boolean) => bisaBuat && (
    <Tombol jenis={utama ? 'utama' : undefined} onClick={() => (menu === 'claims' ? lapor?.({}) : onNavigate(tata.buat[0]))}><Plus size={18} aria-hidden />{tata.buat[1]}</Tombol>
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
          {(menu === 'claims' ? isi : berkas).length > 0 && buat(true)}
        </>
      )}
      kosong={(
        <div className="mj-kosong">
          <PaperIcon name={tata.ikon} size={84} />
          <h2>{tata.kosong[0]}</h2>
          <p>{tata.kosong[1]}</p>
          <div className="mj-aksi">
            {pantau ? <Tombol onClick={onUlang}>{t('Perbarui', 'Refresh')}</Tombol>
              : menu === 'claims' && klaimAktif === false
                ? (klaimWa
                  ? <a className="mj-b" data-jenis="utama" href={klaimWa} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden />{t('Lapor lewat WhatsApp', 'Report on WhatsApp')}</a>
                  : <a className="mj-b" data-jenis="utama" href={`mailto:${SUREPATH_EMAIL}?subject=${encodeURIComponent(t(`Lapor klaim: ${perusahaan}`, `Claim report: ${perusahaan}`))}&body=${encodeURIComponent(klaimPesan)}`}><Mail size={18} aria-hidden />{t('Lapor lewat email', 'Report by email')}</a>)
                : buat(true)}
          </div>
        </div>
      )}
      panel={(b) => <PanelB2B b={b} clientId={clientId} perusahaan={pantau && b.jenis === 'pengajuan' ? sumberAjuan(b).pengajuan.company_name : pantau && b.jenis === 'klaim' ? (b as Berkas<B2BClaim>).sumber.company_name ?? perusahaan : perusahaan} bahasa={lang} onAjukan={() => onNavigate(tujuanAjukanLagi(b))} />}
      tab={(b) => tabB2B(b, { bahasa: lang, clientId, perusahaan, notifikasi, sisi })}
    />
  );
};

export default MenuB2B;
