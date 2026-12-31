// Bantuan & FAQ — jawaban singkat, dengan tombol langsung ke menunya.
import React from 'react';
import { MessageCircle } from 'lucide-react';
import { Language } from '../../types';
import { PATHY_OPEN_EVENT } from '../shared/PathyChat';
import { Halaman } from '../shared/meja/Halaman';
import { Tombol } from '../shared/meja/Meja';
import Tanya, { type ButirTanya } from '../shared/meja/Tanya';

interface Props {
  lang: Language;
  onNavigate?: (section: string) => void;
}

type Pasangan = [id: string, en: string];
interface Butir { id: string; kelompok: Pasangan; tanya: Pasangan; jawab: Pasangan; menu?: [menu: string, id: string, en: string] }

const ORDER: Pasangan = ['Order', 'Orders'];
const TAWARAN: Pasangan = ['Penawaran', 'Quotes'];
const BAYAR: Pasangan = ['Pembayaran dan dokumen', 'Payments and documents'];
const KLAIM: Pasangan = ['Klaim', 'Claims'];
const AKUN: Pasangan = ['Akun', 'Account'];

const ISI: Butir[] = [
  {
    id: 'unit', kelompok: ORDER, menu: ['new-unit', 'Mulai satu kendaraan', 'Start with one vehicle'],
    tanya: ['Kendaraan apa saja yang bisa saya order?', 'Which vehicles can I order cover for?'],
    jawab: [
      'Mobil, motor, dan alat berat. Mobil dan motor bisa memakai perlindungan menyeluruh atau kerugian total (TLO), alat berat hanya TLO. Polis berlaku 6 bulan atau 1 tahun, dan mobil baru bisa sampai 3 tahun bila asuransinya mendukung.',
      'Cars, motorcycles, and heavy equipment. Cars and motorcycles can take comprehensive or total loss (TLO) cover; heavy equipment takes TLO only. Policies run for 6 months or 1 year, and new cars can go up to 3 years where the insurer supports it.',
    ],
  },
  {
    id: 'impor', kelompok: ORDER, menu: ['new-bulk', 'Unggah banyak kendaraan', 'Upload many vehicles'],
    tanya: ['Bagaimana memasukkan banyak kendaraan sekaligus?', 'How do I add many vehicles at once?'],
    jawab: [
      'Di Buat pengajuan, pilih Banyak kendaraan. Unduh template Excel, isi, lalu unggah kembali (.xlsx, .xls, atau .csv, paling besar 10 MB). Anda mencocokkan kolomnya, memeriksa premi tiap unit, lalu mengirimnya sebagai satu order.',
      'In Create a request, choose Many vehicles. Download the Excel template, fill it in, and upload it (.xlsx, .xls, or .csv, up to 10 MB). You match the columns, check the premium for each unit, then submit it as one order.',
    ],
  },
  {
    id: 'tahap', kelompok: ORDER, menu: ['batches', 'Lihat order saya', 'See my orders'],
    tanya: ['Apa arti tahapan di sebuah order?', 'What do the stages of an order mean?'],
    jawab: [
      'Diajukan berarti order tercatat dan Anda bisa membuat tagihannya. Tagihan berarti siap dibayar. Dibayar berarti asuransi sedang menerbitkan polis. Polis terbit berarti polis induknya bisa diunduh.',
      'Submitted means the order is recorded and you can create its invoice. Invoice means it is ready to pay. Paid means the insurer is issuing the policy. Policy issued means the master policy can be downloaded.',
    ],
  },
  {
    id: 'berakhir', kelompok: ORDER, menu: ['fleet', 'Buka Kalender Armada', 'Open the fleet calendar'],
    tanya: ['Bagaimana saya tahu perlindungan yang akan berakhir?', 'How do I see which covers are about to end?'],
    jawab: [
      'Kalender Armada menampilkan unit yang perlindungannya berakhir dalam 90 hari, dari yang paling dekat. Jadwalnya bisa diunduh untuk tim Anda.',
      'The Fleet Calendar lists units whose cover ends within 90 days, nearest first. You can download the schedule for your team.',
    ],
  },
  {
    id: 'pengajuan', kelompok: TAWARAN, menu: ['new', 'Buat pengajuan', 'Create a request'],
    tanya: ['Bagaimana mengajukan jaminan proyek atau kesehatan karyawan?', 'How do I request a project bond or employee health cover?'],
    jawab: [
      'Di Buat pengajuan, pilih Jaminan proyek atau Kesehatan karyawan. Anda bisa memilih sampai 3 asuransi dan melampirkan dokumen pendukung. SurePath meneruskannya, dan penawaran yang masuk tampil di Riwayat, bagian Penawaran masuk.',
      'In Create a request, choose Project bond or Employee health. You can choose up to 3 insurers and attach supporting documents. SurePath passes it on, and quotes appear in Activity, under Quotes received.',
    ],
  },
  {
    id: 'banding', kelompok: TAWARAN, menu: ['quotes', 'Buka Penawaran masuk', 'Open Quotes received'],
    tanya: ['Bagaimana membandingkan beberapa penawaran?', 'How do I compare several quotes?'],
    jawab: [
      'Buka pengajuannya. Semua penawaran tampil berdampingan: premi, nilai pertanggungan, dan masa berlakunya. Anda menerima satu penawaran dari sana.',
      'Open the request. All quotes are shown side by side: premium, sum insured, and how long each is valid. You accept one from there.',
    ],
  },
  {
    id: 'bayar', kelompok: BAYAR, menu: ['payments', 'Buka Pembayaran', 'Open Payments'],
    tanya: ['Bagaimana cara membayar tagihan?', 'How do I pay an invoice?'],
    jawab: [
      'Buka order-nya atau menu Pembayaran, lalu pilih Bayar. Halaman pembayaran resmi terbuka di tab baru. Setelah pembayaran diterima, order Anda berlanjut ke penerbitan polis.',
      'Open the order or the Payments menu, then choose Pay. The official payment page opens in a new tab. Once the payment is received, your order moves on to policy issuance.',
    ],
  },
  {
    id: 'tautan', kelompok: BAYAR, menu: ['documents', 'Buka Dokumen', 'Open Documents'],
    tanya: ['Mengapa tautan unduhan polis hanya berlaku 5 menit?', 'Why do policy download links last only 5 minutes?'],
    jawab: [
      'Supaya polis perusahaan Anda tidak bisa dibuka orang lain dari tautan lama. Bila tautannya sudah mati, pilih Unduh polis sekali lagi untuk mendapat yang baru.',
      'So nobody else can open your company\'s policy from an old link. If a link has expired, choose Download policy again to get a new one.',
    ],
  },
  {
    id: 'laporan', kelompok: BAYAR, menu: ['batches', 'Buka daftar order', 'Open the order list'],
    tanya: ['Bagaimana mengunduh laporan?', 'How do I download a report?'],
    jawab: [
      'Tombol laporan ada di Beranda dan di menu Riwayat, bagian Order, dalam bentuk Excel, CSV, atau PDF. Daftar kendaraan satu order ada di tab Unit pada order itu.',
      'The report button is on Home and in Activity, under Orders, as Excel, CSV, or PDF. The vehicle list of one order is in that order\'s Units tab.',
    ],
  },
  {
    id: 'klaim', kelompok: KLAIM, menu: ['claims', 'Buka Klaim', 'Open Claims'],
    tanya: ['Bagaimana melaporkan klaim untuk satu unit?', 'How do I report a claim for one unit?'],
    jawab: [
      'Buka menu Klaim. Pilih unitnya, isi tanggal, lokasi, dan ceritanya, lalu tambahkan foto. Yang bisa diklaim adalah unit yang polisnya sudah terbit.',
      'Open the Claims menu. Choose the unit, enter the date, place, and what happened, then add photos. You can claim for units whose policy has been issued.',
    ],
  },
  {
    id: 'klaim-dokumen', kelompok: KLAIM, menu: ['claims', 'Buka Klaim', 'Open Claims'],
    tanya: ['Dokumen apa yang disiapkan untuk klaim?', 'Which documents should I have ready for a claim?'],
    jawab: [
      'STNK, SIM pengemudi saat kejadian, dan surat laporan polisi bila ada pihak lain atau kendaraan hilang. Bila asuransi butuh yang lain, permintaannya muncul di klaim itu dan Anda menjawabnya di sana.',
      'The vehicle registration, the driver\'s licence, and a police report if others were involved or the vehicle was stolen. If the insurer needs more, the request appears on that claim and you answer it there.',
    ],
  },
  {
    id: 'akun', kelompok: AKUN, menu: ['profile', 'Buka Profil & Keamanan', 'Open Profile & Security'],
    tanya: ['Bagaimana akun perusahaan saya dilindungi?', 'How is my company account protected?'],
    jawab: [
      'Akun Anda hanya menampilkan data perusahaan Anda sendiri. Portal keluar sendiri setelah 30 menit tidak dipakai, dengan peringatan 5 menit sebelumnya. Kata sandi bisa diganti di Profil & Keamanan.',
      'Your account shows only your own company\'s data. The portal signs out after 30 minutes without use, with a warning 5 minutes before. You can change your password in Profile & Security.',
    ],
  },
];

const B2BFaq: React.FC<Props> = ({ lang, onNavigate }) => {
  const en = lang === Language.EN;
  const p = (x: Pasangan) => x[en ? 1 : 0];
  const isi: ButirTanya[] = ISI.map((b) => ({
    id: b.id, kelompok: p(b.kelompok), tanya: p(b.tanya), jawab: p(b.jawab),
    tuju: b.menu && onNavigate ? { label: b.menu[en ? 2 : 1], onPilih: () => onNavigate(b.menu![0]) } : undefined,
  }));
  return (
    <Halaman
      judul={en ? 'Help & FAQ' : 'Bantuan & FAQ'} ket={en ? 'Short answers, with a button to the right menu' : 'Jawaban singkat, dengan tombol langsung ke menunya'}
      alat={<Tombol kecil onClick={() => window.dispatchEvent(new CustomEvent(PATHY_OPEN_EVENT))}><MessageCircle size={16} aria-hidden />{en ? 'Ask Pathy' : 'Tanya Pathy'}</Tombol>}
    >
      <Tanya isi={isi} label={en ? { cari: 'Search questions', hapus: 'Clear search', semua: 'All', saring: 'Filter topics', kosong: 'No answers match that', tampilkan: 'Show all' } : undefined} />
    </Halaman>
  );
};

export default B2BFaq;
