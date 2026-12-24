# Kesiapan pembayaran

Per 24 Des 2026 **belum ada payment gateway yang aktif** dan `sp_payments` di produksi kosong. Dokumen ini menjelaskan apa yang sudah disiapkan, apa yang belum, dan langkah saat gateway dipasang. Bagian 1, 6 dan 11 untuk pemilik; sisanya untuk engineer.

## 1. Ringkasan

- Semua sakelar pembayaran ada di server dan **mati**. Tidak ada gateway yang dihubungi, dan layar tidak menawarkan pembayaran online. **Ini baru berlaku di produksi setelah tiga fungsi Xendit lama tertimpa deploy**, lihat bagian 9.
- Memasang gateway = menguji satu adapter di sandbox, mendaftarkannya, mengisi kunci, lalu menyalakan satu setelan.
- Komisi, override dan koin dicairkan **satu kali oleh database**, saat order sudah terbit **dan** lunas. Kode aplikasi tidak pernah mengkredit dompet.
- Uang masuk yang bermasalah (dobel, salah nominal, order batal) menjadi tugas Finance, tidak hilang dan tidak otomatis dikembalikan.

## 2. Dua status yang terpisah

| | Nilai | Siapa yang mengubah |
|---|---|---|
| Status review (`status`) | SUBMITTED, UNDER_REVIEW, APPROVED, ISSUED, REJECTED, CANCELLED | operator, admin, penanggung |
| Status bayar (`payment_status`) | UNPAID, PAID | hanya `applyVerifiedPayment` (dan cron yang mencocokkan) |

Order boleh ditagih bila: belum batal/ditolak/dihapus, belum lunas, SPPA wizard agen sudah disetujui, dan nominal dari database minimal Rp 1.000. Tahap review tidak menentukan (perbaikan F2). Satu aturan: `_shared/payments/payable.ts`.

## 3. Dari tagihan sampai komisi cair

```
create_payment_bill / confirm_public_sppa / create-b2b-bulk-invoice
  1. sakelar hidup? tidak -> 503 PAYMENT_NOT_AVAILABLE
  2. order boleh ditagih?
  3. tagihan aktif masih berlaku -> pakai ulang (24 jam)
     sudah habis -> tanya gateway dulu; ternyata dibayar -> catat, jangan buat baru
  4. simpan baris sp_payments, baru panggil gateway
nasabah membayar di halaman gateway
<gateway>-webhook
  5. periksa tanda tangan -> cocokkan mata uang dan nominal (harus persis)
  6. sp_payments PAID -> payment_status PAID -> applied_at (satu pelunas per order)
trigger database sp_orders_payment_lifecycle
  7. ISSUED + PAID -> komisi, override, koin SEKALI, isi commission_credited_at
```

**Kenapa kode aplikasi tidak boleh mengkredit.** Webhook lama mengkredit komisi dan override saat uang masuk. Trigger produksi melakukan hal yang sama saat order terbit dan lunas. Diuji di Postgres 16 dengan SQL trigger dari PR #492: dompet penjual terlindungi oleh baris komisi PAID, tetapi **override upline L1 dan L2 terbayar dua kali**. Bila baris komisi gagal ditulis, komisi penjual juga dobel. Jalur baru diuji dengan enam notifikasi bersamaan, dua tagihan yang sama-sama dibayar, dan bayar sebelum maupun sesudah terbit: selalu satu pencairan.

**Bila trigger tidak ada.** `sp_payment_readiness()` memeriksanya. Pembayaran online tidak bisa dinyalakan tanpa trigger itu. Bila trigger hilang setelah menyala, pembayaran tetap dicatat dan admin menerima notifikasi `SETTLEMENT_NOT_RUN`. Tidak ada kredit cadangan: setelah trigger dipulihkan, pencairan menyusul saat baris order disentuh.

**Definisi produksi ada di repo sebagai rujukan.** `sp_orders_payment_lifecycle`, `sp_settle_order_earnings()` dan `sp_payment_term_days()` tidak punya migrasi di `supabase/migrations/`; salinannya di `supabase/schema/production-payment-lifecycle.sql` (sama dengan produksi per 24 Des 2026, bukan migrasi). CHECK `payment_status` produksi hanya `UNPAID/PAID`, sedangkan migrasi `20261215100000` memuat lima nilai: jangan menulis nilai lain. "Lewat jatuh tempo" dihitung dari `payment_due_at` (`_shared/billingReminders.ts`, `services/billingCycle.ts`), tidak disimpan.

## 4. Kontrak gateway

`_shared/payments/types.ts`, tiga fungsi per adapter:

| Fungsi | Kewajiban |
|---|---|
| `createBill` | Mengembalikan tautan `https`. Tanpa tautan = galat, bukan halaman sukses. Batas waktu 12 detik. |
| `readNotification` | Tanda tangan diperiksa atas teks mentah sebelum isi dibaca. |
| `fetchStatus` | Keadaan satu tagihan menurut nomor tagihan SurePath. |

Uji kontrak: `services/__tests__/payments/providerContract.ts` (sukses, ganda, tanda tangan salah, nominal salah/sebagian, terlambat setelah batal, habis, timeout, ditolak, tanpa tautan, replay, proses mati di tengah). Adapter baru wajib lulus semuanya.

## 5. Yang siap dan yang belum

| Bagian | Keadaan |
|---|---|
| Inti, sakelar, uji kontrak, gateway tiruan | Siap |
| Adapter DOKU Checkout, Xendit Invoice | Kode ada dan lulus uji tiruan. **Belum pernah diuji ke sandbox**, tidak terdaftar |
| Migrasi `20261224120000_payment_readiness.sql` | Ditulis dan diuji lokal, **belum diterapkan** |
| Transfer manual (Finance) | Aksi server siap, mati, belum ada layar |
| Tugas refund | Dibuat otomatis dan muncul di notifikasi admin. Daftar lewat aksi server, belum ada layar |
| Pencairan komisi otomatis | Belum. `doku-disburse` tidak sesuai dokumentasi DOKU. Di repo kedua fungsi pencairan menjawab 503; di produksi baru berlaku **setelah** deploy (bagian 9) |
| Transfer manual untuk batch B2B | Belum. Batch baru bisa terbit setelah PAID, jadi batch menunggu gateway |

## 6. Hari integrasi

1. Pemilik menandatangani kontrak gateway dan menyerahkan akses dashboard sandbox.
2. Terapkan migrasi `20261224120000`. Cek `select sp_payment_readiness();` menjawab `{"settlement_trigger": true}`.
3. Isi secret di Supabase (jangan di repo atau chat):
   - DOKU: `DOKU_CLIENT_ID`, `DOKU_SECRET_KEY`, `DOKU_ENV` = `sandbox`.
   - Xendit: `XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN` (pasangan mode uji).
4. Daftarkan **satu** adapter di `_shared/payments/registry.ts`.
5. Alamat notifikasi di dashboard gateway, selalu host Supabase dan **bukan** `myinsurepath.com` (alamat itu tidak meneruskan ke fungsi):
   - `https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/doku-webhook`
   - `https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/xendit-webhook`
6. Fungsi webhook wajib `verify_jwt = false`. `doku-webhook` dan `xendit-webhook` sudah dideklarasikan begitu.
7. Tanyakan ke gateway apakah mereka mewajibkan daftar IP asal. Edge function tidak punya IP keluar yang tetap; bila wajib, perlu perantara ber-IP tetap. **(perlu dicek)**
8. Deploy ke lingkungan uji, setel `PAYMENT_PROVIDER` = `doku` atau `xendit`, jalankan kasus sandbox.

**Kasus sandbox yang harus lulus:**

- [ ] Bayar lewat setiap metode yang akan dibuka; order PAID, status review tidak berubah
- [ ] Bayar lalu terbit, dan terbit lalu bayar: komisi, override dan koin masing-masing satu kali
- [ ] Kirim ulang notifikasi yang sama dari dashboard: tidak ada perubahan
- [ ] Notifikasi dengan tanda tangan diubah: 401
- [ ] Tagihan habis: tautan baru bisa dibuat
- [ ] Batalkan order, lalu bayar tautan lamanya: muncul tugas refund
- [ ] Matikan webhook, bayar, lalu `finance_check_payment_status`: order PAID
- [ ] Nominal di notifikasi sama persis dengan tagihan, termasuk bila gateway menambah biaya ke pembeli
- [ ] Batch B2B: SUBMITTED, INVOICED, PAID, unit READY

**Sebelum produksi:**

- [ ] Kunci produksi dan `DOKU_ENV` = `production`; alamat notifikasi di dashboard produksi
- [ ] Nama gateway di S&K pembelian dan kebijakan privasi disesuaikan (naikkan `PURCHASE_TERMS_VERSION`). Sejak `2026-12-draft-2` teksnya netral: "penyedia pembayaran resmi yang ditunjuk SurePath, bila tersedia". Perlu ditinjau konsultan hukum
- [ ] Hapus fungsi gateway yang tidak dipilih dari Supabase, lalu dari `config.toml`, daftar uang di `scripts/check-edge-functions.mjs`, dan repo (urutan ini, jangan dibalik)
- [ ] Satu transaksi sungguhan bernilai kecil, dicocokkan sampai mutasi bank, lalu direfund
- [ ] Finance tahu siapa memeriksa notifikasi `REFUND_TASK` dan `SETTLEMENT_NOT_RUN` setiap hari

**Rollback:** setel `PAYMENT_PROVIDER` = `off`. Berlaku tanpa deploy. Tagihan baru berhenti dan layar kembali ke petunjuk resmi, sementara notifikasi untuk tagihan yang terlanjur dibuka tetap dicatat. Jangan menghapus kunci atau adapter sampai tagihan terakhir habis (24 jam).

## 7. Pencocokan harian

Finance membandingkan laporan settlement gateway dengan `sp_payments` yang PAID pada tanggal itu, per `external_id`:

| Ditemukan | Tindakan |
|---|---|
| Ada di gateway, tidak PAID di SurePath | `finance_check_payment_status` dengan `order_id` (atau `batch_id` untuk B2B). Tetap jalan setelah `PAYMENT_PROVIDER` = `off`, selama adapternya masih terdaftar |
| Notifikasi `PAYMENT_UNKNOWN_BILL` (satu per nomor tagihan) | Cari nomor tagihan di dashboard gateway, bereskan manual |
| PAID di SurePath, tidak ada di gateway | Hentikan pembayaran online, selidiki |
| PAID tanpa `applied_at` | Harus punya tugas refund terbuka |

DOKU mengirim ulang notifikasi maksimal tiga kali (30 menit, 6 jam, 12 jam setelah percobaan pertama), jadi pencocokan harian bukan pilihan.

## 8. Batal, refund, tagihan habis

- Agen dan nasabah **tidak bisa** membatalkan order lunas (409 `ORDER_PAID`).
- Staf boleh, dengan alasan minimal 10 karakter. Tugas refund disimpan lebih dulu; bila gagal, order tidak ikut batal. Trigger database membuat tugas yang sama untuk jalur lain (penanggung, API mitra).
- Tugas refund juga dibuat untuk: bayar setelah batal, bayar dua kali, nominal tidak cocok. Bila komisi sudah cair, tugas itu menandainya; penarikan komisi dilakukan manual.
- Uang dikembalikan di luar aplikasi, lalu Finance menutup tugas dengan nomor referensi.
- Tagihan berlaku 24 jam (perbaikan F7).

## 9. Pencairan komisi

**Keadaan produksi per 24 Des 2026, sebelum deploy:** `create-xendit-invoice`, `xendit-webhook` dan `xendit-disburse` hidup dengan kode lama tanpa sakelar, dan Vault berisi `XENDIT_SECRET_KEY`. Artinya persetujuan akhir sebuah penarikan bisa benar-benar mentransfer uang, dan webhook lama mengkredit komisi sendiri di samping trigger (override terbayar dua kali). Dulu ketiganya ditandai `#!undeclared`, jadi workflow deploy melewatinya. Sekarang ketiganya dideklarasikan, sehingga deploy berikutnya menimpanya dengan versi yang menjawab 503. `scripts/check-edge-functions.mjs` menolak bila ada fungsi uang yang tidak dideklarasikan.

Sampai deploy itu terbukti (docs/DEPLOYMENT.md, urutan rilis langkah 4): jangan menyetujui penarikan. Pengaman tambahan yang disarankan ke pemilik: rotasi atau hapus `XENDIT_SECRET_KEY` di Vault sampai Xendit benar-benar dipilih.

Setelah deploy: setelan terpisah, `PAYOUT_PROVIDER`, mati. Saat mati, penarikan tetap APPROVED dan tidak ada uang bergerak. Untuk DOKU, `doku-disburse` harus ditulis ulang (kode Kirim DOKU di draf PR #493 bisa jadi awal): tanda tangan RSA untuk token, cek nama rekening sebelum transfer, dan jawaban yang tidak jelas tidak boleh dianggap gagal. Kerjakan setelah penerimaan pembayaran stabil.

## 10. Memilih DOKU atau Xendit

Minta jawaban tertulis dari keduanya, bandingkan dengan daftar yang sama:

1. Biaya per metode, siapa yang menanggung, dan apakah biaya mengubah nominal di notifikasi.
2. Lama settlement ke rekening PT per metode.
3. Metode yang disetujui untuk **premi asuransi**, dan batas nominal per transaksi (premi mobil bisa di atas Rp 10 juta).
4. Refund: metode apa yang bisa, siapa yang memicu, berapa lama.
5. Keaslian notifikasi. DOKU menandatangani isi pesan. Xendit Invoice memakai token tetap di header, jadi token yang bocor cukup untuk memalsukan notifikasi; bila memilih Xendit, tambahkan cek status sebelum melunasi.
6. Pencairan ke banyak rekening agen dalam kontrak yang sama.
7. Syarat onboarding dan lamanya.

## 11. Keputusan pemilik

| No | Keputusan | Rekomendasi |
|---|---|---|
| 1 | **Termin 14 atau 30 hari.** Database: 14 hari sejak polis terbit. Aplikasi: 30 hari sejak order dibuat, dan inilah yang berlaku karena aplikasi mengisi tanggalnya lebih dulu dan trigger (menurut SQL PR #492) hanya mengisi yang kosong. | 14 hari sejak terbit. Polis sudah aktif sebelum dibayar, jadi termin pendek mengecilkan risiko. Caranya: hapus `payment_due_at` dari `create_policy_order`, lalu ubah angka cadangan di `billingCycle.ts`, `insurers.ts` dan cron. |
| 2 | **Bayar sebelum atau sesudah terbit.** Produksi dibangun untuk terbit dulu; bayar lebih awal juga bekerja. | Terbit dulu untuk penjualan agen, dan izinkan bayar lebih awal. Untuk nasabah yang membeli sendiri, minta operator menunggu pembayaran sebelum menerbitkan. |
| 3 | **Transfer manual sementara.** Siap di server, dua orang wajib (pencatat dan penyetuju). | Nyalakan (`MANUAL_TRANSFER_ENABLED` = `on`) setelah migrasi diterapkan, layar Finance dibuat, dan ada dua akun Finance milik dua orang berbeda. |
| 4 | **Siapa berwenang menyetujui refund.** Sekarang semua peran Finance bisa menutup tugas. | Finance Manager, dan Finance Director mulai Rp 25 juta, mengikuti jenjang penarikan. |
| 5 | **DOKU atau Xendit.** | Putuskan dari jawaban bagian 10. Secara teknis notifikasi DOKU lebih kuat. |
| 6 | **Toleransi selisih premi.** Sekarang Rp 10; di atas itu order ditandai, di bawah tarif minimum OJK ditolak. | Pertahankan Rp 10 selama sebulan, lalu lihat berapa order yang ditandai. |
| 7 | **Order yang premi-nya ditandai, boleh ditagih?** Sekarang boleh; staf hanya diberi tahu. | Tahan tagihannya sampai staf memeriksa, setelah layar peninjauannya ada. |
| 8 | **Pencairan komisi otomatis.** | Tunda sampai pembayaran masuk berjalan stabil satu bulan. |
