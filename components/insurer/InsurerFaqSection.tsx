// Panduan Portal Asuransi — jawaban mengikuti layar dan aturan yang berlaku
// sekarang (Meja kerja, batas tunggu 24 jam).
import React from 'react';
import Tanya, { type ButirTanya } from '../shared/meja/Tanya';

const ISI: ButirTanya[] = [
  {
    id: 'putusan', kelompok: 'Keputusan',
    tanya: 'Bagaimana memutuskan sebuah order?',
    jawab: 'Buka order dari Beranda atau menu Polis. Periksa data, dokumen, dan hasil pemeriksaannya di tab yang tersedia, lalu pilih Setujui, Minta tambahan, atau Tolak. Permintaan dan penolakan perlu catatan, supaya pengirimnya tahu alasannya.',
  },
  {
    id: 'perbaikan', kelompok: 'Keputusan',
    tanya: 'Apa yang terjadi setelah order ditolak atau diminta melengkapi?',
    jawab: 'Kabarnya hanya sampai ke pengirim order dan SurePath. Pengirimnya bisa memperbaiki order yang sama lalu mengirimnya lagi. Order itu kembali ke giliran Anda dengan tanda "Sudah diperbaiki", lengkap dengan apa yang diubah, dan batas 24 jam dihitung dari kiriman ulangnya.',
  },
  {
    id: 'telat', kelompok: 'Keputusan',
    tanya: 'Kapan sebuah berkas disebut lewat waktu?',
    jawab: 'Setelah menunggu Anda lebih dari 24 jam. Berkas itu diberi tanda merah dan tampil paling atas di Beranda. Batas ini sama untuk order, batch, penawaran, dan klaim.',
  },
  {
    id: 'beda', kelompok: 'Keputusan',
    tanya: 'Apa bedanya Batch B2B dan Penawaran B2B?',
    jawab: 'Batch B2B berisi armada yang sudah dibayar klien dan menunggu polis induk dari Anda. Penawaran B2B berisi pengajuan perusahaan yang belum punya harga: Anda mengirim penawaran, meminta dokumen, atau menolaknya.',
  },
  {
    id: 'epolis', kelompok: 'Penerbitan',
    tanya: 'Bagaimana menerbitkan e-polis?',
    jawab: 'Setelah order disetujui, buka lagi order itu, isi nomor polis, lalu unggah PDF-nya, paling besar 15 MB. Polisnya tersimpan di order itu. Periksa dulu sebelum mengirim, karena polis yang sudah terbit tidak bisa diganti dari portal.',
  },
  {
    id: 'laporan', kelompok: 'Laporan',
    tanya: 'Bagaimana mengunduh laporan?',
    jawab: 'Tombol Laporan ada di Beranda, Polis, dan Pembayaran, dalam bentuk Excel, CSV, atau PDF. Laporan pembayaran mengikuti saringan yang sedang Anda pilih.',
  },
  {
    id: 'segar', kelompok: 'Akun',
    tanya: 'Seberapa cepat berkas baru muncul?',
    jawab: 'Portal memeriksa berkas baru setiap 5 menit selama tab ini terbuka, dan langsung memeriksa lagi saat Anda kembali ke tab ini. Anda juga bisa memperbaruinya sendiri dari kotak pencarian.',
  },
  {
    id: 'masuk', kelompok: 'Akun',
    tanya: 'Bagaimana cara masuk, dan berapa lama saya tetap masuk?',
    jawab: 'Masuk dengan email kantor yang didaftarkan SurePath, lalu isi kode 6 angka yang dikirim ke email itu. Anda tetap masuk selama tab ini terbuka, paling lama 7 hari. Saat Anda memilih Keluar, akses di tab ini langsung dicabut.',
  },
  {
    id: 'mitra', kelompok: 'Akun',
    tanya: 'Mengapa nama dan komisi mitra tidak tampil?',
    jawab: 'Portal ini menampilkan kode mitra saja, bersama data nasabah yang perlu Anda nilai, premi, dan status pembayarannya. Pertanyaan tentang mitra bisa disampaikan ke SurePath dengan menyebut kodenya.',
  },
];

const InsurerFaqSection: React.FC = () => (
  <section id="insurer-faq" className="mj-hal" aria-labelledby="insurer-faq-judul">
    <h2 id="insurer-faq-judul" className="mj-hal__h2">Panduan singkat</h2>
    <Tanya isi={ISI} />
  </section>
);

export default InsurerFaqSection;
