// Susunan menu Portal B2B (v2.112.0): satu pintu untuk membuat pengajuan, dan
// sepuluh tujuan di rel menu.
//
// Halaman yang tidak lagi punya baris sendiri di rel tetap beralamat dan tetap
// bisa dicari: ia dibuka dari pintunya (formulir) atau dari menu serumpun di
// kepala halaman (Riwayat, Klaim, Profil).
import type { PaperIconName } from '../shared/meja/ikon';
import type { B2BSection } from './b2bRoutes';
import type { Berkas } from '../../services/berkas';

/** Dua bahasa: Inggris dulu, seperti `t(en, id)` di portal ini. */
export type DuaBahasa = readonly [en: string, id: string];

export type ProdukAjuan = 'FLEET_MV' | 'BONDING' | 'GROUP_HEALTH';

export interface PilihanBuat {
  id: string;
  /** Tujuan untuk `onNavigate`; `new-single:<produk>` membuka formulirnya di produk itu. */
  tuju: string;
  ikon: PaperIconName;
  judul: DuaBahasa;
  isi: DuaBahasa;
  tombol: DuaBahasa;
  grup: 'kendaraan' | 'lainnya';
}

const TAWARAN: DuaBahasa = ['Request a quote', 'Minta penawaran'];
export const PILIHAN_BUAT: readonly PilihanBuat[] = [
  { id: 'satu', tuju: 'new-unit', ikon: 'car', grup: 'kendaraan', judul: ['One vehicle', 'Satu kendaraan'], isi: ['Scan the registration, the premium is worked out straight away', 'Pindai STNK, premi langsung terhitung'], tombol: ['Start', 'Mulai'] },
  { id: 'banyak', tuju: 'new-bulk', ikon: 'box', grup: 'kendaraan', judul: ['Many vehicles', 'Banyak kendaraan'], isi: ['Upload one Excel file with every unit, for total loss (TLO) cover', 'Unggah satu file Excel berisi semua unit, untuk perlindungan TLO'], tombol: ['Upload', 'Unggah'] },
  { id: 'armada', tuju: 'new-single:FLEET_MV', ikon: 'quote', grup: 'kendaraan', judul: ['Fleet with special terms', 'Armada dengan syarat khusus'], isi: ['All risk, or cover for up to 3 years', 'All Risk, atau polis sampai 3 tahun'], tombol: TAWARAN },
  { id: 'hitung', tuju: 'new-quote', ikon: 'calculator', grup: 'kendaraan', judul: ['Just work out the premium', 'Hitung premi dulu'], isi: ['See the price and download a quote, without ordering', 'Lihat harganya dan unduh penawaran, tanpa order'], tombol: ['Calculate', 'Hitung'] },
  { id: 'proyek', tuju: 'new-single:BONDING', ikon: 'document', grup: 'lainnya', judul: ['Project bond', 'Jaminan proyek'], isi: ['For tenders and contracts', 'Untuk tender dan kontrak'], tombol: TAWARAN },
  { id: 'sehat', tuju: 'new-single:GROUP_HEALTH', ikon: 'health', grup: 'lainnya', judul: ['Employee health', 'Kesehatan karyawan'], isi: ['Start from the number of employees', 'Mulai dari jumlah karyawan'], tombol: TAWARAN },
];

const PRODUK: readonly string[] = ['FLEET_MV', 'BONDING', 'GROUP_HEALTH'] satisfies ProdukAjuan[];
/** Produk yang disebut tujuan `new-single:<produk>`; null bila tidak ada atau tidak dikenal. */
export const produkDariTujuan = (tuju: string): ProdukAjuan | null => {
  const produk = tuju.startsWith('new-single:') ? tuju.slice('new-single:'.length) : '';
  return PRODUK.includes(produk) ? produk as ProdukAjuan : null;
};

/** Mengajukan lagi dari sebuah berkas: langsung ke formulir jenis yang sama. */
export function tujuanAjukanLagi(b: Berkas): string {
  const produk = (b.sumber as { pengajuan?: { product_type?: string } }).pengajuan?.product_type ?? '';
  return PRODUK.includes(produk) ? `new-single:${produk}` : 'new';
}

/** `label` pendek untuk pemilih di kepala halaman; `nama` lengkap untuk pencarian. */
export interface AnggotaSerumpun { id: B2BSection; label: DuaBahasa; nama?: DuaBahasa; ikon: PaperIconName }
/** Halaman yang berbagi satu baris di rel. Yang pertama adalah baris relnya. */
export const SERUMPUN_B2B: ReadonlyArray<{ induk: DuaBahasa; isi: readonly AnggotaSerumpun[] }> = [
  {
    induk: ['Activity', 'Riwayat'],
    isi: [
      { id: 'batches', label: ['Orders', 'Order'], ikon: 'box' },
      { id: 'submissions', label: ['Requests', 'Permintaan'], nama: ['Quote requests', 'Permintaan penawaran'], ikon: 'document' },
      { id: 'quotes', label: ['Quotes', 'Penawaran'], nama: ['Quotes received', 'Penawaran masuk'], ikon: 'quote' },
    ],
  },
  {
    induk: ['Claims', 'Klaim'],
    isi: [
      { id: 'claims', label: ['My claims', 'Klaim saya'], ikon: 'claims' },
      { id: 'workshops', label: ['Partner workshops', 'Bengkel rekanan'], ikon: 'settings' },
    ],
  },
  {
    induk: ['Profile & Security', 'Profil & Keamanan'],
    isi: [
      { id: 'profile', label: ['Company profile', 'Profil perusahaan'], ikon: 'profile' },
      { id: 'audit', label: ['Activity log', 'Riwayat aktivitas'], ikon: 'history' },
    ],
  },
];

export const serumpunB2B = (section: string) => SERUMPUN_B2B.find((s) => s.isi.some((a) => a.id === section)) ?? null;

/** Baris rel yang menyala untuk sebuah halaman. */
export function indukMenuB2B(section: string): string {
  if (section === 'new' || section.startsWith('new-')) return 'new';
  return serumpunB2B(section)?.isi[0].id ?? section;
}
