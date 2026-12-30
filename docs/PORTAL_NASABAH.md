# Portal nasabah: buka atau tutup dengan satu setelan

Portal nasabah (`/custapp`) ditutup sementara atas arahan pemilik, 30 Des 2026 (v2.100.1). Portal mitra, B2B, operator, asuransi, dan admin tidak berubah.

## Membukanya lagi

Di `services/customerPortal.ts`, ubah `CUSTOMER_PORTAL_OPEN` menjadi `true`, naikkan versi, lalu rilis web seperti biasa. Tidak ada berkas lain yang perlu diubah, dan ujinya mengikuti setelan itu.

## Yang mengikuti setelan ini

| Tempat | Saat ditutup |
|---|---|
| `/custapp`, `/custapp/*`, `/nasabah` | Halaman keterangan `components/customer/CustomerPortalClosed.tsx`, tanpa formulir |
| Akun nasabah yang masih masuk | Halaman keterangan yang sama, dengan Hapus akun dan Keluar |
| `/login`, `/choose-app` | Kartu Nasabah diganti satu baris keterangan |
| Aplikasi yang dipasang dari website (`/custapp?source=pwa`) | Membuka pemilih aplikasi |
| Formulir masuk umum dan layar pilihan akun baru | Hanya mitra (dan klien korporat) yang bisa didaftarkan |
| Pendaftaran yang belum selesai (tautan email, Google) | Profil nasabah tidak dibuat (`services/signInProfile.ts`) |
| App toko (Capacitor) | Langsung ke Apps Mitra |
| Pindah aplikasi (Master Admin, akun dengan beberapa aplikasi) | App Nasabah tidak ditawarkan |
| Beranda dan kalkulator di website | Tawaran memasang app nasabah dan membeli sendiri disembunyikan |
| Halaman produk di website | Tombol beli dan daftar minat menuju tim di WhatsApp |

Tidak mengikuti setelan (teks tetap): `public/llms.txt` dan deskripsi di `public/manifest.webmanifest`.

## Yang selalu terbuka

- Tautan untuk klien: `/q/:kode`, `/sppa/:token`, `/payment/success`, `/payment/failed`, `/polis/:token`, `/review/:id`. `StandaloneRoutes` mengklaimnya sebelum portal mana pun.
- `/hapus-akun`. Selama portal ditutup, formulir masuk nasabah ada di halaman itu sendiri, tanpa jalan mendaftar (`AuthGate` dengan `signInOnly`). Halaman ini syarat toko aplikasi dan UU PDP, jadi jangan ikut ditutup.
- Atur ulang kata sandi, untuk semua akun.

## Uji

`services/__tests__/portalNasabah.test.tsx` menguji kedua keadaan lewat susunan route yang asli. `tests/e2e.spec.ts` mengujinya di browser.
