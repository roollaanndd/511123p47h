# Pembukuan di Admin > Keuangan

Pembukuan berpasangan untuk usaha SurePath sebagai penyalur asuransi. Dokumen ini menjelaskan cara kerjanya, cara memasang, dan cara mundur. Semua angka di sini contoh.

**Keadaan:** kodenya di cabang `claude/keuangan-akuntansi`. Migrasi `20261231010000` sampai `20261231060000` dan fungsi `accounting-api` belum dipasang. Sampai terpasang, menunya menampilkan pesan belum aktif dan tidak mengubah apa pun.

Bagian akuntansi dan pajak di bawah adalah rancangan sistem, bukan nasihat pajak. Yang bertanda **(akuntan)** perlu dipastikan akuntan atau konsultan pajak perusahaan sebelum angka resmi dipakai.

## 1. Aturan dasarnya

1. **Premi nasabah bukan pendapatan.** Premi yang lewat rekening SurePath dicatat sebagai titipan (2110), lalu menjadi utang ke asuransi (2120) saat polis terbit.
2. **Pendapatan SurePath** adalah komisi dari asuransi dan biaya layanan, diakui saat polis terbit dan premi lunas **(akuntan)**.
3. **Komisi mitra dan koin** adalah beban sekaligus utang sampai dibayar. Yang masuk dompet sebelum polis terbit ditahan di 1330, lalu menjadi beban di bulan yang sama dengan pendapatannya. Bila polisnya batal dan komisinya tidak kembali, sisanya langsung menjadi beban.
4. **Tabel usaha tetap sumbernya.** Pembukuan membaca order, pembayaran, dompet, koin, dan pencairan tiap 5 menit. Tidak ada trigger di tabel usaha, jadi pembukuan yang bermasalah tidak pernah menggagalkan pembayaran.
5. **Jurnal tidak diubah dan tidak dihapus.** Koreksi memakai jurnal pembalik. Bulan bisa ditutup; transaksi yang datang terlambat masuk ke hari pertama bulan terbuka berikutnya, dengan tanggal kejadian aslinya tetap tercatat.

### Contoh satu polis

| Kejadian | Debit | Kredit |
|---|---|---|
| Nasabah membayar 5.000.000 | 1140 Uang masuk menunggu mutasi | 2110 Titipan premi nasabah |
| Polis terbit | 2110 Titipan premi nasabah | 2120 Utang premi ke asuransi |
| Komisi dari asuransi 1.000.000 | 1210 Piutang komisi | 4110 Komisi dari asuransi |
| Komisi mitra 500.000 | 5110 Komisi mitra | 2130 Utang komisi mitra |
| Disetor ke asuransi | 2120 Utang premi ke asuransi | 1190 Uang keluar menunggu mutasi |
| Terlihat di mutasi bank | 1111 Bank / 1190 | 1140 / 1111 Bank |

Nasabah yang membayar langsung ke asuransi (`payee = 'INSURER'`) tidak menimbulkan titipan, hanya piutang komisi.

## 2. Berkas dan lapisannya

| Lapisan | Tempat |
|---|---|
| Database: akun, jurnal, kejadian, mutasi, permintaan, laporan, jadwal | `supabase/migrations/202612310[1-6]0000_accounting_*.sql` |
| Server | `supabase/functions/accounting-api`, inti murninya di `supabase/functions/_shared/accounting/` (`aksi`, `mutasi`, `cocok`, `samar`) |
| Klien | `services/akuntansi/` |
| Layar | `components/admin/keuangan/`, gaya `src/styles/keuangan.css` |
| Uji | `supabase/tests/accounting/*.sql`, `services/__tests__/akuntansi*.test.ts*` |

Semua tabel `sp_acc_*` tertutup untuk `anon` dan `authenticated`. Hanya fungsi `sp_acc_api_*` yang bisa dipanggil, dan hanya oleh `service_role` lewat `accounting-api`. Setiap migrasi berakhir dengan `sp_acc_lock_down()` yang memeriksa ulang hal ini.

## 3. Siapa boleh apa

Peran di `sp_users` saja tidak cukup. Master Admin menunjuk orangnya satu per satu di Pengaturan pembukuan, dan tingkatnya dibatasi perannya.

| Tingkat | Boleh | Paling tinggi untuk |
|---|---|---|
| Melihat | membaca laporan | semua peran keuangan |
| Mencatat | mengunggah mutasi, mencocokkan, membuat permintaan | FINANCE |
| Mencatat dan menyetujui | menyetujui permintaan orang lain, memastikan mutasi, menutup bulan | ADMIN, FINANCE_MANAGER |
| Penyetuju senior | menyetujui nilai besar dan perubahan aturan | FINANCE_DIRECTOR, MASTER_ADMIN |

OPERATOR, mitra, nasabah, B2B, dan asuransi tidak punya akses. Angka pendapatan SurePath hanya tampil di sini.

- Yang mencatat tidak pernah bisa menyetujui catatannya sendiri, termasuk Master Admin.
- Nilai mulai batas tertentu (bawaan Rp25 juta, dihitung juga dari jumlah permintaan orang yang sama dalam 24 jam) butuh dua penyetuju, salah satunya senior.
- Persetujuan terikat pada sidik isi permintaan, termasuk berkas buktinya. Isi yang berubah membatalkan persetujuan.
- Beban mulai Rp1 juta wajib berbukti.
- Langkah penting (menyetujui, menutup bulan, menambah rekening, membatalkan pencocokan, memastikan mutasi, mengatur orang) menuntut masuk ulang bila sesinya sudah lebih dari 15 menit.

## 4. Mutasi bank

1. PDF atau CSV dibaca di perangkat admin. Kata sandi PDF tidak pernah dikirim.
2. Server membaca ulang CSV dan memeriksa: saldo awal + semua baris = saldo akhir, saldo berjalan tiap baris, periode menyambung dari unggahan sebelumnya, dan nomor rekeningnya benar.
3. Berkas asli disimpan di bucket privat dengan nama sidik isinya. Sebelum tautan 60 detik diberikan, isinya dihitung ulang dan harus sama.
4. Orang kedua membuka berkas asli lalu memastikan isinya. Bulan tidak bisa ditutup dengan mutasi yang belum dipastikan.
5. Pathy mengelompokkan baris dan mengusulkan pasangannya, dengan alasan dan tingkat keyakinan. Nilai yang sama saja tidak pernah cukup untuk disebut yakin. Orang yang membukukan, bukan Pathy.
6. Berkas yang sama tidak bisa masuk dua kali, dan satu baris hanya bisa dipasangkan sekali.

Pembaca kolomnya ditulis dengan aturan tetap per bank. AI tidak dipakai. Bila suatu saat dipakai untuk mengelompokkan sisa yang tidak dikenali, teksnya disamarkan dulu (`samar.ts`: nama dan semua angka dibuang) dan setelannya mati sampai pemilik menyalakannya.

Pembaca PDF (`services/akuntansi/pembacaPdf.ts`) menunggu izin pemilik untuk paket `pdfjs-dist`. Penyusun kolomnya sudah ada dan teruji.

## 5. Laporan

Laba rugi, neraca dengan pembanding, arus kas, buku besar, neraca saldo, per asuransi, serta umur utang premi dan piutang komisi. Semua bisa diunduh sebagai Excel dan PDF, dan unduhan yang panjang diambil utuh.

Pemeriksaan harian membandingkan buku dengan sumbernya: neraca seimbang, saldo dompet mitra sama dengan utang komisi, titipan tertutup kas, sumber tidak berubah setelah dibukukan, rantai jurnal dan jejak utuh, mutasi dipastikan, dan uang dalam perjalanan tidak terlalu lama.

## 6. DOKU dan penyedia lain

Pembukuan tidak mengenal nama penyedia. Yang dibutuhkan dari penyedia mana pun:

| Kejadian | Jalurnya |
|---|---|
| Pembayaran diterima, dikembalikan, atau dibatalkan | baris `sp_payments` yang ditulis webhook penyedia |
| Pencairan mitra | baris `sp_withdrawals` |
| Biaya penyedia | `sp_acc_api_provider_event(provider, 'FEE', ref, tanggal, nilai)`, aman diulang dengan `ref` yang sama |
| Dana penyedia masuk rekening | mutasi bank, dipasangkan dengan 1130 |

Webhook harus memeriksa tanda tangan sebelum menulis apa pun. Untuk DOKU: HMAC-SHA256 atas Client-Id, Request-Id, Request-Timestamp, Request-Target, dan Digest; dijawab cepat dengan 2xx; dan aman diterima berulang ([panduan notifikasi DOKU](https://developers.doku.com/get-started-with-doku-api/notification/best-practice)). Sambungannya sendiri belum dibuat.

## 7. Model ancaman singkat

| Ancaman | Penjagaannya |
|---|---|
| Akun admin diambil orang | penunjukan per orang, masuk ulang untuk langkah penting, dua orang untuk setiap uang keluar |
| Orang dalam membuat beban palsu | pencatat bukan penyetuju, bukti wajib, bukti yang pernah dipakai ditandai, batas 24 jam |
| Mutasi palsu atau disunting | saldo harus menyambung, berkas asli disimpan dan disidik, dipastikan orang kedua |
| Jurnal diubah diam-diam | tabel hanya bertambah, setiap jurnal memuat sidik jurnal sebelumnya, diperiksa tiap hari terhadap semua pemeriksaan sebelumnya |
| Webhook palsu atau terulang | tanda tangan, kunci unik per kejadian, bentrokan angka ditolak |
| PDF berbahaya | hanya dibaca di browser admin dengan skrip dimatikan (syarat pemasangan pembacanya), batas ukuran dan baris, server hanya menyimpan byte dan memeriksa jenisnya |
| Angka aneh (NaN, minus, desimal panjang) | ditolak di server dan lagi di database |
| Kehilangan data | cadangan menyeluruh ditangani tugas cadangan; pemulihannya dicoba seperti di bawah |

### Uji pemulihan (database lokal, data karangan, 31 Des 2026)

`pg_dump` lalu `pg_restore` ke database kosong: 1.825 jurnal, 576 jejak, dan 371 baris mutasi kembali dengan neraca dan sidik terakhir yang sama. Satu angka yang diubah langsung oleh pemilik database langsung ketahuan oleh `sp_acc_verify_chain()`. Izin tabel dan fungsi ikut pulih tertutup. Catat `head` dan `audit_head` di luar database setiap kali mencadangkan, supaya pemulihan bisa dibandingkan dengan sidik yang tidak bisa ikut diubah.

## 8. Dasar aturan yang dipakai

| Hal | Sumber | Dampaknya di sistem |
|---|---|---|
| Premi yang diterima agen diteruskan ke perusahaan asuransi | [UU 40/2014](https://www.peraturan.go.id/files/uu40-2014bt.pdf) Pasal 28 | titipan dan utang terpisah dari pendapatan, dengan umur dan tenggat |
| Tenggat penyetoran ditulis di perjanjian keagenan | [POJK 69/2016](https://peraturan.bpk.go.id/Download/134970/POJK%20Nomor%2069%20Tahun%202016.pdf) jo. [POJK 36/2024](https://peraturan.go.id/files/peraturan-ojk-no-36-tahun-2024.pdf) | tenggat diisi per asuransi |
| PPN atas komisi agen, dipungut perusahaan asuransi | [PMK 53/2025](https://jdih.kemenkeu.go.id/download/f5252d58-c4a6-45c3-87b7-cb3b6c3abbf9/2025pmkeuangan053.pdf) (mengubah PMK 81/2024) | persennya diisi per asuransi, bawaan kosong **(akuntan)** |
| PPh 23 atas jasa | [PMK 141/2015](https://jdih.kemenkeu.go.id/download/fc84e314-fa16-4917-8bd2-8a805ddd9ac2/141~PMK.03~2015Per.pdf) | persennya diisi per asuransi, bawaan kosong **(akuntan)** |
| PPh 21 atas komisi agen perorangan | [PMK 168/2023](https://jdih.kemenkeu.go.id/api/download/e60a82e0-b218-40f5-9d18-b924aa1e11ce/2023pmkeuangan168.pdf) | akun 2310 tersedia, dasar dan caranya ditetapkan konsultan **(akuntan)** |
| Standar laporan | [SAK Entitas Privat](https://web.iaiglobal.or.id/assets/files/file_berita/Materi%20Presentasi_Sosialisasi%20SAK%20Entitas%20Privat.pdf), berlaku 1 Jan 2025 | bentuk laba rugi, neraca, arus kas **(akuntan)** |
| Penyimpanan buku 10 tahun | UU KUP Pasal 28 | tidak ada penghapusan jurnal, jejak, atau berkas mutasi |

Pertanyaan untuk akuntan: PPN komisi dibebankan atau tidak dan kapan; saat pengakuan komisi dan cadangan pembatalan; diskon sebagai pengurang pendapatan; komisi yang dipotong dari setoran di arus kas; koin yang tidak pernah ditukar.

## 9. Memasang, bertahap

Setiap langkah bisa berhenti sendiri dan tidak mengganggu yang sudah jalan.

1. Migrasi `010000` sampai `050000`. Hanya menambah tabel dan fungsi `sp_acc_*`.
2. Fungsi `accounting-api` dan web. Tunjuk orangnya, isi aturan tiap asuransi, daftarkan rekening, isi saldo awal dari akuntan.
3. Periksa hasil beberapa hari pertama lewat tombol di layar.
4. Migrasi `060000`: jadwal otomatis tiap 5 menit dan pemeriksaan harian.

**Mundur:** lepas jadwalnya (`cron.unschedule('surepath-acc-sync')` dan `'surepath-acc-check'`), lalu matikan `accounting-api`. Order, pembayaran, dompet, dan pencairan tidak terpengaruh. Tabelnya dibiarkan karena berisi catatan keuangan.

## 10. Menjalankan ujinya

```bash
# Postgres lokal yang kosong, jangan database sungguhan
for f in supabase/tests/accounting/00_stub.sql supabase/migrations/202612310[1-6]0000_accounting_*.sql supabase/tests/accounting/[1-9]*.sql; do psql -v ON_ERROR_STOP=1 -q -f "$f" || break; done
npx vitest run services/__tests__/akuntansi*.test.ts*
```

## Belum ada

Daftar aset dan penyusutan otomatis, menambah akun sendiri dari layar, faktur dan bukti potong pajak, serta sambungan langsung ke bank atau DOKU.
