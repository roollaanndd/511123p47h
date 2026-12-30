# Desain email SurePath

Semua email SurePath memakai satu susunan kartu kertas berlapis. Yang berbeda antarjenis hanya ilustrasi dan warnanya, dipilih dari jenis email atau kata di subjeknya. Isinya bisa diganti tanpa menyentuh desain.

| Desain | Dipakai untuk | Email otomatis |
|---|---|---|
| `polis` | Pengajuan disetujui dan polis terbit | `policy-approved`, `policy-issued`, `agent-order-update` |
| `sambutan` | Pengguna baru, undangan, akun yang baru aktif | `welcome-*`, `agent-verified`, `signup-verify`, `account-invite`, surat Auth konfirmasi dan undangan |
| `pengajuan` | Pengajuan baru yang perlu ditinjau | `insurer-review`, `insurer-new-order`, `insurer-order-resubmitted`, `admin-new-order`, `send-insurer-email` |
| `perbaikan` | Pengajuan ditolak atau perlu dilengkapi | `order-rejected`, `agent-order-fix` |
| `pembayaran` | Pembayaran premi dan pencairan komisi | `payment-received`, `agent-payment-received`, `withdrawal-approved` |
| `pengingat` | Jatuh tempo dan keputusan yang ditunggu | `renewal-reminder`, `insurer-reminder` |
| `klaim` | Kabar klaim | belum ada email otomatisnya, siap dipakai |
| `keamanan` | Kode masuk, PIN, kata sandi | `login-magic-link`, `password-reset`, `pin-reset`, `insurer-login-code`, surat Auth kode dan kata sandi |
| `kabar` | Pengumuman dan informasi umum | pengumuman yang subjeknya tidak menyebut hal lain |
| `laporan` | Laporan harian untuk Admin | `daily-report` |

`admin-order-update` dan pengumuman (`campaign`) mengikuti subjeknya: "Ditolak oleh asuransi" memakai `perbaikan`, "Polis terbit oleh asuransi" memakai `polis`.

## Di mana apa disimpan

| Bagian | Berkas |
|---|---|
| Warna, nama, daftar email ke desain, kata di subjek ke desain | `supabase/functions/_shared/emailDesigns.ts` |
| Susunan kartu: judul, rincian, kode, tombol, langkah, catatan | `supabase/functions/_shared/emailLayout.ts` |
| Isi tiap email | `supabase/functions/_shared/emailCatalog.ts`, bisa diubah di Admin, menu Email |
| Ilustrasi | `public/email/kartu-<desain>-<versi>.jpg`, dibuat `scripts/art/email/adegan.py` |
| Surat bawaan Supabase Auth, template Resend, surat manual | `scripts/build-email-templates.ts`, dari susunan kartu yang sama |

Hanya ada satu sumber desain. Jangan menulis HTML email sendiri di fungsi mana pun, dan jangan mengubah `supabase/templates/email/*.html` langsung.

## Urutan memilih desain

1. Pilihan Admin di menu Email (kolom "Desain kartu").
2. Daftar `DESIGN_BY_TEMPLATE`.
3. Kata di subjek (`designFromSubject`), sebelum nama nasabah dan nomor order ditambahkan.
4. `kabar`.

## Mengganti isi

Di Admin, menu Email, bagian Template: subjek, judul, kalimat, tombol, catatan, dan desain kartu. Pratinjaunya memakai perakit yang sama dengan email aslinya. "Kembalikan bawaan" mengembalikan isi dan desain.

Paragraf yang ditulis `**1. Judul.** isi` tampil sebagai langkah bernomor. `**tebal**` menebalkan.

## Menambah email otomatis baru

1. Tambahkan isinya di `EMAIL_CATALOG`.
2. Daftarkan desainnya di `DESIGN_BY_TEMPLATE`. Uji `emailDesigns.test.ts` gagal bila ini terlupa.
3. Kirim lewat `sendCatalogEmail`. Versi teks, batas kirim, dan riwayat sudah ikut.

## Email yang dikirim manual lewat Resend

Resend punya satu template per desain, dengan alias `surepath-polis`, `surepath-sambutan`, dan seterusnya. Isian: `PRATINJAU`, `LABEL`, `JUDUL`, `PEMBUKA`, `RINCIAN`, `RINCIAN_TEKS`, `ISI`, `TOMBOL`, `TAUTAN`, `CATATAN`. Teks biasa ditulis langsung, satu paragraf per isian; tanda `<` dan `&` dari data orang harus di-escape. `RINCIAN` diisi HTML dari `dataTableBlock` dan `RINCIAN_TEKS` isi yang sama sebagai teks, atau keduanya dikosongkan. Pengirimnya SurePath dengan alamat umum.

Setelah susunan kartu berubah, buat ulang isinya dan perbarui template di Resend:

```bash
npx tsx scripts/build-email-templates.ts resend ./keluar
```

Untuk isi yang tidak muat di template, rakit satu surat jadi:

```bash
npx tsx scripts/build-email-templates.ts surat isi.json ./keluar
```

```json
{
  "subjek": "Klaim Anda disetujui",
  "label": "Klaim",
  "judul": "Klaim Anda sudah disetujui",
  "pembuka": "Halo Rina, klaim berikut sudah disetujui.",
  "rincian": [{ "label": "No. klaim", "nilai": "KLM-2026-0021" }, { "label": "Nilai", "nilai": "Rp 3.200.000", "utama": true }],
  "isi": ["Dana dikirim ke rekening yang terdaftar."],
  "tombol": { "teks": "Lihat klaim", "tautan": "https://myinsurepath.com" }
}
```

`desain` boleh diisi. Tanpa itu, desainnya dari subjek.

## Mengganti atau menambah ilustrasi

1. Ubah adegannya di `scripts/art/email/adegan.py` (Blender lewat paket `bpy`; `SORA_TTF` menunjuk ke font Sora). Tepi bawah gambar harus sewarna `frame` desainnya.
2. Naikkan `VERSI` di sana dan `EMAIL_ART_VERSION` di `emailDesigns.ts`. Aplikasi email menyimpan gambar lama, jadi nama berkasnya harus baru.
3. Biarkan berkas versi lama: email yang sudah terkirim masih memakainya.
4. Naikkan ke situs dulu, baru pasang fungsinya. Email memuat gambarnya dari `EMAIL_ASSET_BASE` di `emailDesigns.ts`, yaitu situs yang sama lewat alamat produksinya di Vercel, karena aplikasi email mengambil gambar dari server dan bukan dari browser.

## Yang dijaga

- Semua hal penting berupa teks, jadi email tetap lengkap saat gambar diblokir.
- Tidak ada pelacak, skrip, gradient, atau gambar dari luar domain SurePath. Folder `/email/` boleh dimuat aplikasi email lewat setelan di `vercel.json`.
- Setiap nilai di-escape. Teks dari Admin tidak pernah menjadi HTML.
- Kalau kartu gagal dirakit, isinya tetap terkirim sebagai email polos. Versi teks selalu ikut.
- Kode dan penolakan memakai kartu yang tenang, tanpa Pathy.
- Ukuran di bawah 12 KB untuk isi biasa, jauh dari batas potong Gmail (102 KB).
- Uji: `emailDesigns`, `emailCatalog`, `emailDesign`, `emailTemplates`, `adminEmailCrmView`.
