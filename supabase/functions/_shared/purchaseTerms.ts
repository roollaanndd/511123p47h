// purchaseTerms.ts — Syarat & Ketentuan Pembelian Asuransi melalui SurePath.
//
// DRAF — perlu ditinjau konsultan hukum sebelum dipakai resmi.
//
// Satu sumber teks untuk:
//   • halaman konfirmasi SPPA nasabah (/sppa/:token) dan lembar persetujuan agen,
//   • server (data-gateway) yang menyimpan versi yang disetujui,
//   • docs/SYARAT_KETENTUAN_PEMBELIAN.md (uji memastikan isinya sama).
//
// Mengubah ISI teks wajib menaikkan PURCHASE_TERMS_VERSION, supaya setiap
// persetujuan yang tersimpan selalu menunjuk teks yang benar-benar dibaca
// nasabah. Murni: tanpa impor, aman untuk Deno dan Vite.

export const PURCHASE_TERMS_VERSION = '2026-12-draft-2';

export const PURCHASE_TERMS_TITLE = 'Syarat & Ketentuan Pembelian Asuransi melalui SurePath';

/** Tampil di atas teks selama status masih draf. */
export const PURCHASE_TERMS_DRAFT_NOTICE =
  'DRAF — perlu ditinjau konsultan hukum sebelum dipakai resmi.';

export interface PurchaseTermsSection {
  id: string;
  heading: string;
  paragraphs: readonly string[];
}

export const PURCHASE_TERMS_SECTIONS: readonly PurchaseTermsSection[] = [
  {
    id: 'para-pihak',
    heading: '1. Para pihak dan kedudukan SurePath',
    paragraphs: [
      'SurePath (myinsurepath.com) adalah platform pemasaran digital produk asuransi yang dikelola PT Ruang Proteksi Indonesia ("SurePath"). SurePath memasarkan produk asuransi milik perusahaan asuransi rekanan yang berizin dan diawasi Otoritas Jasa Keuangan (OJK), langsung maupun melalui agen dan mitra yang terdaftar di SurePath.',
      'SurePath bukan perusahaan asuransi dan bukan penanggung risiko. Pihak yang menanggung risiko, menerbitkan polis, dan membayar klaim adalah perusahaan asuransi yang namanya tercantum pada SPPA dan polis ("Penanggung").',
      'Agen atau mitra SurePath membantu Anda mengisi data, tetapi tidak berwenang mengubah ketentuan polis, menjanjikan pembayaran klaim, atau memberi potongan di luar yang tercantum pada rincian premi.',
    ],
  },
  {
    id: 'sppa',
    heading: '2. Surat Permintaan Penutupan Asuransi (SPPA)',
    paragraphs: [
      'SPPA adalah permintaan Anda kepada Penanggung untuk menutup asuransi. Isinya: data pemegang polis, data kendaraan, jenis jaminan, periode, rincian premi, dan pernyataan Anda. Penanggung menilai risiko dan menerbitkan polis berdasarkan SPPA ini, sehingga SPPA menjadi bagian yang tidak terpisahkan dari polis.',
      'Bila SPPA diisi oleh agen atas nama Anda, Anda tetap wajib membaca seluruh isinya dan menyetujuinya sendiri sebelum membayar. Bila ada data yang salah, jangan setujui; minta agen memperbaikinya lebih dulu.',
      'Persetujuan elektronik yang Anda berikan di SurePath (mencentang pernyataan, mengetik nama, lalu memilih tombol persetujuan) berlaku sebagai persetujuan Anda atas SPPA dan Syarat & Ketentuan ini. SurePath mencatat waktu persetujuan, versi dokumen, sidik digital isi SPPA, dan sidik perangkat (dalam bentuk tersamar) sebagai bukti.',
    ],
  },
  {
    id: 'kejujuran-data',
    heading: '3. Kewajiban memberi keterangan yang benar',
    paragraphs: [
      'Perjanjian asuransi didasarkan pada itikad baik. Anda wajib memberi keterangan yang benar, lengkap, dan sesuai dokumen asli (KTP, STNK, BSTK, foto kendaraan), termasuk keadaan yang Anda ketahui dapat memengaruhi penilaian risiko, misalnya penggunaan kendaraan, kerusakan yang belum diperbaiki, atau klaim yang sedang berjalan.',
      'Keterangan yang tidak benar, tidak lengkap, atau disembunyikan dapat membuat klaim tidak dibayar dan pertanggungan dibatalkan sesuai ketentuan polis dan peraturan perundang-undangan (antara lain Pasal 251 KUHD sebagaimana dimaknai Putusan Mahkamah Konstitusi Nomor 83/PUU-XXII/2024: pembatalan pertanggungan didasarkan pada kesepakatan Penanggung dan Tertanggung atau putusan pengadilan).',
      'Anda wajib memberi tahu SurePath atau Penanggung bila ada perubahan data selama periode polis, misalnya perubahan penggunaan kendaraan, nomor polisi, atau alamat.',
    ],
  },
  {
    id: 'penilaian-foto-ai',
    heading: '4. Penilaian foto kendaraan dengan bantuan AI',
    paragraphs: [
      'Foto kendaraan yang diunggah dinilai otomatis dengan bantuan kecerdasan buatan (AI) dan aturan skor tertulis milik SurePath, antara lain untuk mencocokkan identitas kendaraan dan mendeteksi foto yang diedit, dibuat AI, atau diambil ulang dari layar.',
      'Hasil penilaian bersifat indikatif dan bisa keliru. Hasil itu bukan keputusan penutupan asuransi dan bukan keputusan klaim. Keputusan akhir underwriting tetap ada pada Penanggung, yang dapat meminta survei ulang atau dokumen tambahan.',
      'Mengunggah foto milik kendaraan lain, foto lama, atau foto yang direkayasa termasuk keterangan tidak benar sebagaimana dimaksud pada bagian 3.',
    ],
  },
  {
    id: 'premi-biaya',
    heading: '5. Premi, biaya, dan diskon',
    paragraphs: [
      'Total yang Anda bayar tercantum pada rincian premi di SPPA, per komponen: premi dasar, tambahan premi (bila ada), perluasan jaminan yang dipilih, biaya polis, bea meterai, biaya layanan aplikasi SurePath, ongkos kirim polis cetak (bila dipilih), dikurangi diskon.',
      'Premi dihitung sesuai tarif yang berlaku menurut ketentuan OJK dan Penanggung. Biaya layanan aplikasi dan ongkos kirim adalah biaya SurePath dan ditampilkan terpisah dari premi. Tidak ada biaya lain di luar yang tercantum.',
      'Diskon yang diberikan agen dibiayai dari komisi agen dan tidak mengurangi jaminan polis.',
    ],
  },
  {
    id: 'pembayaran',
    heading: '6. Pembayaran',
    paragraphs: [
      'Pembayaran dilakukan sesuai petunjuk resmi dari SurePath, melalui penyedia pembayaran resmi yang ditunjuk SurePath, bila tersedia, atau cara lain yang disebut dalam petunjuk itu. SurePath tidak menyimpan data kartu Anda.',
      'Bayar hanya sesuai petunjuk pembayaran resmi dari SurePath untuk order Anda, dan jangan membayar sebelum menerimanya. Jangan mentransfer premi ke rekening pribadi siapa pun, termasuk rekening agen.',
      'Batas waktu pembayaran mengikuti yang tertulis pada tagihan resmi. Pembayaran tercatat setelah dikonfirmasi oleh penyedia pembayaran atau SurePath. Pembayaran bukan berarti polis sudah terbit (lihat bagian 7).',
    ],
  },
  {
    id: 'penerbitan-polis',
    heading: '7. Penerbitan polis dan periode pertanggungan',
    paragraphs: [
      'Pertanggungan berlaku setelah premi diterima dan Penanggung menyetujui permintaan Anda, mulai tanggal yang tercantum pada SPPA, untuk periode yang tercantum pada polis. Penanggung berhak menolak permintaan, meminta survei, atau menetapkan syarat tambahan.',
      'Polis elektronik (e-polis) dikirim ke email dan WhatsApp yang tercantum pada SPPA dan dapat dibuka di aplikasi SurePath. E-polis memiliki kekuatan hukum yang sama dengan polis cetak. Polis cetak dikirim ke alamat pada SPPA bila Anda memilih pengiriman pos.',
      'Ketentuan polis yang diterbitkan Penanggung (polis standar dan klausula yang dilekatkan) mengatur jaminan, pengecualian, risiko sendiri, kewajiban, dan tata cara klaim. Bila ada perbedaan antara ringkasan di SurePath dan polis, yang berlaku adalah polis.',
    ],
  },
  {
    id: 'pembatalan-pengembalian',
    heading: '8. Pembatalan dan pengembalian dana',
    paragraphs: [
      'Bila Penanggung menolak permintaan Anda sebelum polis terbit, seluruh pembayaran (premi dan biaya) dikembalikan ke metode pembayaran atau rekening atas nama Anda.',
      'Pembatalan setelah polis terbit, termasuk besar premi yang dikembalikan, mengikuti ketentuan polis Penanggung. Biaya polis, bea meterai, biaya layanan aplikasi, dan ongkos kirim yang sudah terpakai dapat tidak dikembalikan sesuai ketentuan polis.',
      'Pengembalian dana diproses melalui penyedia pembayaran resmi yang ditunjuk SurePath, bila tersedia, atau transfer bank ke rekening atas nama pemegang polis, dengan target paling lama 14 hari kerja sejak disetujui. Lama dana masuk juga bergantung pada bank atau penerbit kartu.',
    ],
  },
  {
    id: 'data-pribadi',
    heading: '9. Data pribadi',
    paragraphs: [
      'SurePath memproses data pribadi Anda (identitas, kontak, data kendaraan, foto, dan data pembayaran) sesuai Undang-Undang Nomor 27 Tahun 2022 tentang Pelindungan Data Pribadi, untuk: menyusun SPPA, menilai foto kendaraan, mengirim SPPA dan data pendukung ke Penanggung, memproses pembayaran melalui penyedia pembayaran resmi yang ditunjuk SurePath, bila tersedia, mengirim e-polis, melayani klaim dan keluhan, serta memenuhi kewajiban hukum.',
      'Data Anda dibagikan hanya kepada Penanggung, penyedia pembayaran, dan penyedia layanan yang membantu proses di atas, dengan kewajiban menjaga kerahasiaannya. Agen hanya melihat data nasabahnya sendiri. Data agen tidak dikirim ke Penanggung selain kode agen.',
      'Anda berhak mengakses, memperbaiki, dan meminta penghapusan data, serta menarik persetujuan, melalui halo@myinsurepath.com atau menu Hapus Akun di aplikasi. Penarikan persetujuan tidak membatalkan pemrosesan yang sudah dilakukan sebelumnya dan dapat membuat polis tidak dapat diproses. Data tertentu tetap disimpan selama diwajibkan peraturan.',
    ],
  },
  {
    id: 'anti-fraud',
    heading: '10. Pencegahan kecurangan',
    paragraphs: [
      'SurePath menerapkan pemeriksaan untuk mencegah kecurangan, antara lain pencocokan identitas kendaraan, deteksi foto ganda atau hasil rekayasa, pencatatan persetujuan, dan pemeriksaan pembayaran.',
      'SurePath dan Penanggung berhak menolak atau menunda pemrosesan, membatalkan pengajuan sebelum polis terbit, dan melaporkan kepada pihak berwenang bila ditemukan indikasi pemalsuan dokumen, penggunaan data orang lain tanpa izin, atau keterangan yang sengaja tidak benar.',
      'Bila Anda menerima permintaan pembayaran di luar petunjuk resmi SurePath, atau agen meminta Anda menyetujui SPPA yang datanya tidak sesuai, laporkan ke halo@myinsurepath.com.',
    ],
  },
  {
    id: 'pengaduan',
    heading: '11. Pengaduan dan penyelesaian sengketa',
    paragraphs: [
      'Keluhan dapat disampaikan ke SurePath melalui halo@myinsurepath.com atau menu bantuan di aplikasi. Keluhan atas jaminan dan klaim juga dapat disampaikan langsung ke Penanggung melalui saluran pengaduan yang tercantum pada polis.',
      'Bila keluhan tidak selesai, Anda dapat menghubungi OJK melalui Kontak OJK 157 atau Aplikasi Portal Perlindungan Konsumen (APPK), atau mengajukan penyelesaian sengketa ke Lembaga Alternatif Penyelesaian Sengketa Sektor Jasa Keuangan (LAPS SJK), sesuai peraturan OJK tentang pelindungan konsumen.',
    ],
  },
  {
    id: 'lain-lain',
    heading: '12. Lain-lain',
    paragraphs: [
      'Syarat & Ketentuan ini tunduk pada hukum Negara Republik Indonesia. Versi yang Anda setujui dicatat bersama persetujuan Anda. Perubahan di kemudian hari tidak berlaku surut atas pembelian yang sudah disetujui.',
      'Dokumen ini dibuat dalam Bahasa Indonesia. Bila ada terjemahan, yang berlaku adalah versi Bahasa Indonesia.',
    ],
  },
];

/** Teks polos (untuk PDF, salin, atau pencarian). */
export function purchaseTermsPlainText(): string {
  return [
    PURCHASE_TERMS_TITLE,
    `Versi ${PURCHASE_TERMS_VERSION}`,
    '',
    ...PURCHASE_TERMS_SECTIONS.flatMap((s) => [s.heading, ...s.paragraphs, '']),
  ].join('\n').trim();
}
