# DOKU: pembayaran premi dan pencairan komisi

Sejak v2.31.0 SurePath menagih premi lewat **DOKU Checkout** dan mencairkan
komisi agen lewat **Kirim DOKU** (SNAP). Xendit tidak dipakai lagi untuk
tagihan atau pencairan baru. Fungsi Xendit (`create-xendit-invoice`,
`xendit-webhook`, `xendit-disburse`) tetap terpasang supaya tagihan Xendit
yang masih berjalan tetap tercatat lunas saat dibayar.

Kode bersama: `supabase/functions/_shared/doku.ts`. Uji: 
`services/__tests__/dokuPayments.test.ts`.

## Alur

| Langkah | Edge function | Catatan |
|---|---|---|
| Link bayar order | `create-doku-invoice` | Pemilik order atau admin, order `SUBMITTED`. Link berlaku 24 jam dan dipakai ulang sampai 5 menit sebelum kedaluwarsa; setelah itu ditandai `EXPIRED` dan dibuat link baru. |
| Link bayar batch B2B | `create-b2b-bulk-invoice` | Batch `SUBMITTED` atau `INVOICED`. Link kedaluwarsa membuat batch kembali `SUBMITTED` lalu link baru dibuat. Layar batch punya tombol "Perbarui link bayar". |
| Notifikasi bayar | `doku-webhook` | Diverifikasi dengan `Client-Id` dan `Signature` (HMACSHA256) sebelum apa pun dibaca. Hanya `transaction.status = SUCCESS` yang melunasi; `FAILED` diabaikan karena nasabah bisa mencoba metode lain di halaman yang sama. DOKU tidak mengirim notifikasi kedaluwarsa. |
| Pencairan komisi | `doku-disburse` | Kunci dicek sebelum penarikan diklaim. Cek rekening (inquiry) dan cocokkan nama dulu, baru transfer. Gagal sebelum transfer: penarikan kembali `APPROVED`. Ditolak bank: saldo dikembalikan (`reverse_withdrawal`), status `FAILED`. Hasil tidak pasti: tetap `PROCESSING` untuk direkonsiliasi, tidak dikembalikan otomatis. |

Data DOKU disimpan di kolom lama `sp_payments.xendit_payload`
(`{provider:'DOKU', expires_at, token_id, session_id}`) dan
`sp_payments.xendit_invoice_id`; tidak ada migrasi.

## Kunci di Supabase Vault

Diisi oleh pemilik akun DOKU, bukan lewat kode. Fungsi membaca Vault
(`get_app_secret`) lalu env function.

**DOKU Checkout (wajib untuk tagihan):**
- `DOKU_CLIENT_ID`
- `DOKU_SECRET_KEY`
- `DOKU_ENV` (opsional): isi `sandbox` untuk menguji di api-sandbox.doku.com; kosong = produksi.

**Kirim DOKU (wajib untuk pencairan):**
- `KIRIMDOKU_PRIVATE_KEY`: kunci privat RSA (PEM, PKCS#8 atau PKCS#1, tanpa passphrase). Kunci publiknya diunggah ke dashboard DOKU.
- `KIRIMDOKU_CUSTOMER_NUMBER`: nomor akun Kirim DOKU pengirim.
- `KIRIMDOKU_SENDER_NAME`: nama perusahaan pengirim.
- `KIRIMDOKU_SENDER_ID_NUMBER`: nomor identitas pengirim.
- `KIRIMDOKU_SENDER_ID_TYPE` (opsional, bawaan `KTP`).
- `KIRIMDOKU_CLIENT_ID` dan `KIRIMDOKU_SECRET_KEY` (opsional): bila Kirim DOKU memakai kredensial terpisah; bila kosong dipakai pasangan `DOKU_*`.

Bila kunci belum lengkap, `create-doku-invoice` menjawab 503 dan
`doku-disburse` menjawab 503 `NOT_CONFIGURED` dengan daftar nama kunci yang
kurang (tanpa nilai). Tidak ada uang yang bergerak.

## Pengaturan di dashboard DOKU

- **Notification URL:** `https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/doku-webhook`
  (juga dikirim per tagihan lewat `override_notification_url`).
- **Kunci publik RSA** untuk SNAP/Kirim DOKU.
- **Persetujuan ASPI:** Kirim DOKU (SNAP) perlu lulus uji fungsional sandbox
  dan uji portal bersama DOKU sebelum pencairan produksi bisa jalan.

## Bank yang didukung pencairan

BCA 014, Mandiri 008, BNI 009, BRI 002, CIMB Niaga 022, Permata 013,
Danamon 011, BSI 451 (`KIRIMDOKU_BANK_CODES`).
