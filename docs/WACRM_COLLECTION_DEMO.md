# Pathy Coll: pengingat penagihan WhatsApp (demo untuk multifinance)

Status: **demo** (v2.40.0). Data fiktif, tidak ada pesan WhatsApp yang terkirim.

## Tujuan

Menawarkan ke perusahaan multifinance (calon pertama: Mutiara Finance) alat
pengingat tagihan dan informasi lewat WhatsApp resmi, dengan:

1. impor data debitur dari Excel apa adanya, dibantu AI;
2. pengingat otomatis per tahap jatuh tempo yang patuh aturan;
3. balasan debitur yang diberi label dan ditindaklanjuti petugas;
4. laporan dari pesan terkirim sampai pembayaran.

## Yang ada di demo (`/wacrm`)

| Menu | Isi |
|---|---|
| Masuk | Login sendiri. Peran: Master Admin, Admin, Marketing (`WACRM_ROLES`). |
| Ringkasan | Debitur aktif, total tunggakan, pengingat hari ini, janji bayar, sebaran DPD, alur demo 4 langkah. |
| Debitur | Cari dan saring per kelompok tunggakan dan status. Nomor WA disamarkan. |
| Impor | Excel → cari baris judul → cocokkan kolom (aturan, lalu AI) → periksa setiap baris → tambahkan. |
| Pengingat | H-7, H-3, H-1, H0, H+1, H+3, H+7. Template bisa diedit, pemeriksa kata terlarang, pratinjau WA, jam penagihan, gerbang sebelum kirim, tombol simulasi. |
| Kotak masuk | Balasan contoh dengan label maksud dan saran langkah; status diubah oleh petugas. |
| Laporan | Corong terkirim → dibaca → dibalas → janji bayar → sudah bayar, per kelompok DPD. |

Kode: `components/wacrm/*`, `services/wacrmCollection*.ts`, `services/wacrmAiMapper.ts`,
rute `src/app/routes/wacrm.tsx`.

## Impor Excel dengan AI

- Dibaca di browser (SheetJS). Batas 10 MB dan 5.000 baris per file.
- Baris judul dicari otomatis (laporan cabang sering punya judul di atas tabel).
- Kolom dicocokkan dengan sinonim (mis. "NO PK", "Nama Konsumen", "HP / WA").
- Untuk yang tidak dikenali, AI menerima **judul kolom dan bentuk nilai saja**
  (contoh: "angka 7 digit", "tanggal dd-mm-yyyy"), bukan nama, nomor atau
  nominal debitur. Saran AI ditandai dan bisa diubah sebelum dipakai.
- Pemeriksaan baris: nomor WA Indonesia dinormalkan ke +62, tanggal dibaca dari
  beberapa format dan nomor seri Excel, nominal "Rp 1.250.000" dibaca sebagai
  angka, kontrak ganda ditolak, DPD dihitung dari jatuh tempo bila kosong.
- Kontrak yang sudah ada diperbarui, bukan digandakan.

## Kepatuhan (wajib sebelum produksi)

- Jam penagihan POJK 22/2023: Senin sampai Sabtu 08.00 sampai 20.00 waktu
  setempat debitur, bukan hari libur nasional. Demo baru memakai WIB.
- Tanpa ancaman, tanpa mempermalukan, tanpa menghubungi pihak lain selain
  debitur. Pemeriksa kata terlarang ada di `lintCollectionMessage`.
- Permintaan berhenti dihormati, salah nomor dihentikan.
- Template WhatsApp kategori Utility, disetujui Meta, lewat WhatsApp Cloud API
  resmi (bukan WhatsApp Web tidak resmi).
- Jejak audit setiap kirim dan perubahan status.
- Data debitur milik klien: perjanjian pemrosesan data (UU PDP), penyimpanan
  terpisah per klien, akses per peran.

## Arsitektur yang diusulkan

- **SurePath `/wacrm`**: layar untuk tim penagihan klien (impor, pengingat,
  kotak masuk, laporan).
- **Mesin WhatsApp: WACRM** (fork `roollaanndd/wacrm` dari `ArnasDon/wacrm`,
  MIT): kirim template, webhook pesan masuk dan status. Disambungkan lewat
  edge function `wacrm-proxy` dan `wacrm-webhook` yang sudah ada; kunci API
  hanya di secret Supabase.
- **Pola dari `suryapamungkas/penagihan-piutang` (MIT)**: gerbang sebelum
  kirim, antrean persetujuan, daftar frasa terlarang, label maksud balasan,
  tombol berhenti darurat. Ditulis ulang, bukan di-fork.
- Repo yang tidak dipakai: library WhatsApp tidak resmi (Baileys, WAHA,
  Evolution) karena risiko blokir nomor dan kepatuhan; listmonk dan lago karena
  lisensi AGPL; chatwoot dan novu karena terlalu besar untuk kebutuhan ini.

## Tahap berikutnya (perlu persetujuan)

1. Sinkronkan fork WACRM dengan upstream (72 commit, termasuk perbaikan keamanan).
2. Tabel `sp_wacrm_*` per klien (migrasi), peran klien (mis. `COLLECTION_CLIENT`)
   dan pemisahan data per tenant.
3. Nomor WhatsApp Business klien dan persetujuan template oleh Meta.
4. Tautan bayar (Virtual Account) per kontrak dan rekonsiliasi pembayaran dari
   file atau API klien, supaya status "sudah bayar" berasal dari data, bukan
   dari balasan.
5. Antrean kirim terjadwal (cron) dengan batas per menit, jam per zona waktu
   debitur, hari libur nasional.
6. Uji coba terbatas dengan data nyata hanya setelah perjanjian data ditandatangani.
