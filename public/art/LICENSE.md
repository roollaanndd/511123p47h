# Lisensi aset visual SurePath

Terakhir diperbarui: 31 Desember 2026. Aturan pemakaian: `docs/DESIGN_SYSTEM.md` §13.

## Karya asli SurePath

Dibuat untuk SurePath, hak cipta milik pemilik SurePath. Tidak memakai stok, foto, atau karya pihak ketiga. Semua dihasilkan oleh kode di repo ini.

| Aset | Generator |
|---|---|
| `mascot/pathy-{wave,think,celebrate,search,oops}.svg` | `scripts/art/build-brand-art.mjs` |
| `mascot/pathy-{wave,celebrate}.png` | Rasterisasi langsung dari SVG asli di atas (untuk klien email) |
| `brand/{customer,operator,admin}-hero.svg` | `scripts/art/build-brand-art.mjs` |
| `agent/*.svg`, `terrace-pattern.svg` | `scripts/art/build-agent-art.mjs` |
| `kertas/{jual,stnk,komisi,penawaran,pasang,verifikasi,klaim,klien,peringkat}-{840,1680}.webp` | `scripts/art/kertas/kertas.py` (Blender), arah dipilih pemilik 24 Des 2026 |
| `bukit/{bukit-780,bukit-1170,matahari,bulan,koin,lencana-1,lencana-2,lencana-3}.webp` | `scripts/art/kertas/bukit.py` (Blender), bahan dan cahaya yang sama dengan `kertas/` |
| `melaju/{jauh,tengah,dekat,jalan,mobil,roda}.webp` | `scripts/art/kertas/melaju.py` (Blender), lapisan jalan yang bergerak di kepala Beranda, bahan yang sama dengan `bukit/` |
| `/email/tahun-baru-2027.gif`, `/email/tahun-baru-2027-diam.jpg`, `/email/tahun-baru-2027-logo.png` (di luar folder ini) | Kartu ucapan tahun baru 2027 (Blender dan Pillow), dari lapisan `kertas/` dan `melaju/` yang sama serta logo SurePath. Berkas kerjanya disimpan pemilik, tidak di repo |
| `popup/tb-*.webp` | Lapisan kartu ucapan tahun baru 2027 di atas (Blender), dipotong dan diubah ke webp untuk pop-up Tahun Baru |
| `/email/penutup-2026.gif`, `/email/penutup-2026-diam.jpg` (di luar folder ini) | Kartu ucapan penutup tahun 2026 (Blender dan Pillow), dari lapisan `kertas/` dan `melaju/` yang sama. Berkas kerjanya disimpan pemilik, tidak di repo |
| `/email/kartu-{polis,sambutan,pengajuan,perbaikan,pembayaran,pengingat,klaim,keamanan,kabar,laporan}-1.jpg` (di luar folder ini) | `scripts/art/email/adegan.py` (Blender), ilustrasi kepala email per jenis, bahan dan cahaya yang sama dengan `kertas/`, dengan logo SurePath |
| `/email/pathy-sapa.png`, `/email/pathy-senang.png` (di luar folder ini) | Salinan `mascot/pathy-wave.png` dan `mascot/pathy-celebrate.png` untuk aplikasi email |
| `game/*.webp` | `scripts/art/game/seni.py`, `adegan.py`, `ringan.py`, `sampul_ringan.py`, `tempat.py`, dan `tokoh.py` (Blender), diubah ke webp oleh `konversi.py`, bahan dan cahaya yang sama dengan `kertas/` |
| `heroes/{agent,b2b,insurer}-hero.webp` | Foto editorial arsitektur fintech orisinal SurePath (WebP, Des 2026) |

## Aset lama yang asalnya belum tercatat

Sudah ada di repo sebelum catatan ini dibuat. Pemilik perlu memastikan asalnya. Jangan menambah aset baru dengan cara yang sama.

| Aset | Catatan |
|---|---|
| `agent-hero.svg`, `b2b-hero.svg`, `insurer-hero.svg` dan versi `@2x.png` | Gaya sama dengan generator, kemungkinan karya internal |
| `/bg1.mp4` sampai `/bg4.mp4`, `/hero.mp4`, `/promo.mp4`, `/promo-poster.jpg` (di luar folder ini) | Video latar dan promo, sumber belum tercatat |

## Aset pihak ketiga berlisensi

| File | Sumber | Lisensi | Tanggal | Ditambahkan oleh |
|---|---|---|---|---|
| `components/shared/dna/spGlyphPaths.ts` (27 ikon duotone, hanya path yang dipakai, dibuat ulang lewat `scripts/art/build-sp-glyphs.mjs`) | https://github.com/phosphor-icons/core (`@phosphor-icons/core@2.1.1`, gaya duotone) | MIT, salinan di `public/art/licenses/phosphor-icons-MIT.txt` | 2026-12-16 | Claude untuk SurePath |
| `/fonts/inter-latin-var.woff2` | https://github.com/rsms/inter (`@fontsource-variable/inter`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/inter-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |
| `/fonts/sora-latin-var.woff2` | https://github.com/sora-xor/sora-font (`@fontsource-variable/sora`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/sora-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |
| `/fonts/jetbrains-mono-latin-var.woff2` | https://github.com/JetBrains/JetBrainsMono (`@fontsource-variable/jetbrains-mono`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/jetbrains-mono-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |
| `promo/mobil-atas.webp`, `promo/mobil-atas-kecil.webp` | https://unsplash.com/photos/a-car-driving-down-a-road-surrounded-by-trees-F0829mf4dhU (foto Arthur Hinton, terbit 11 Apr 2023) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/mobil-hutan.webp`, `promo/mobil-hutan-kecil.webp` | https://unsplash.com/photos/a-car-drives-on-a-winding-road-through-a-forest--9NmxcyPBDI (foto Tobias Arweiler, terbit 19 Jan 2026) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/motor-pantai.webp`, `promo/motor-pantai-kecil.webp` | https://unsplash.com/photos/scooter-on-a-palm-lined-coastal-road-at-sunset-c86R9KB0XOQ (foto Lens by Benji, terbit 19 Mei 2026) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/motor-senja.webp`, `promo/motor-senja-kecil.webp` | https://unsplash.com/photos/motorcycle-parked-on-a-road-at-sunset-0pwqlrKRlU4 (foto Fridi Antrack, terbit 27 Okt 2025) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/baru-kunci.webp`, `promo/baru-kunci-kecil.webp` | https://unsplash.com/photos/hands-exchanging-a-car-key-against-a-light-background-iDSsOlqFa8w (foto yahdi yasya, terbit 21 Okt 2025) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/mudik-malam.webp`, `promo/mudik-malam-kecil.webp` | https://unsplash.com/photos/a-city-street-filled-with-lots-of-traffic-at-night-iVIt9E_vgn8 (foto Dmitrii Tarnovski, terbit 27 Mei 2023) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/mudik-senja.webp`, `promo/mudik-senja-kecil.webp` | https://unsplash.com/photos/a-car-driving-down-a-street-at-sunset-DgGYisvkIoU (foto Alice Kotlyarenko, terbit 30 Sep 2021) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/hujan-malam.webp`, `promo/hujan-malam-kecil.webp` | https://unsplash.com/photos/bokeh-photography-of-city-lights-during-night-time-dQ2hYWUArk0 (foto Hc Digital, terbit 2 Agu 2020) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/hujan-genangan.webp`, `promo/hujan-genangan-kecil.webp` | https://unsplash.com/photos/a-car-that-is-sitting-in-the-street-88i73zca32k (foto Kyrylo Kholopkin, terbit 30 Sep 2019) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/perpanjangan-spion.webp`, `promo/perpanjangan-spion-kecil.webp` | https://unsplash.com/photos/highway-reflected-in-car-side-mirror--73SvfyE1iU (foto Kate Levitskaya, terbit 30 Agu 2026) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/perpanjangan-bukit.webp`, `promo/perpanjangan-bukit-kecil.webp`, `promo/jalan-bukit.webp` | https://unsplash.com/photos/a-winding-road-in-the-middle-of-a-lush-green-forest--5fL5uvvIDQ (foto Damir Babacic, terbit 14 Mei 2021) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/baru-putih.webp`, `promo/baru-putih-kecil.webp` | https://unsplash.com/photos/white-car-with-silver-headlight-SsSfNNxkVSU (foto WWW PROD, terbit 29 Nov 2020) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `promo/baru-biru.webp`, `promo/baru-biru-kecil.webp` | https://unsplash.com/photos/a-close-up-of-a-sports-car-08j_mdpe92w (foto Winston Tjia, terbit 16 Okt 2022) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 26 Des 2026 | Claude (v2.98.0) |
| `masuk/jalan-senja-1500.webp`, `masuk/jalan-senja-900.webp` | https://unsplash.com/photos/a-car-driving-down-a-road-with-the-sun-behind-it-owC6qAyw80c (foto Daniel J. Schwarz, terbit 14 Des 2022) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 31 Des 2026 | Claude (v2.102.0) |
| `masuk/armada-1000.avif`, `masuk/armada-1600.avif`, `masuk/armada-2400.avif`, `masuk/armada-1600.webp` | https://unsplash.com/photos/aerial-view-of-a-parking-lot-filled-with-cars-9Be9zl05K1k (foto Iain, terbit 2 Mar 2026) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 31 Des 2026 | Claude (v2.106.0) |
| `masuk/meja-1000.avif`, `masuk/meja-1600.avif`, `masuk/meja-2400.avif`, `masuk/meja-1600.webp` | https://unsplash.com/photos/a-piece-of-paper-sitting-on-top-of-a-wooden-table-ZO-SqSjIgxM (foto Joonas Sild, terbit 24 Feb 2024) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 31 Des 2026 | Claude (v2.106.0) |
| `masuk/kabut-900.avif`, `masuk/kabut-1500.avif`, `masuk/kabut-2200.avif`, `masuk/kabut-1500.webp` | https://unsplash.com/photos/a-mountain-covered-in-fog-with-trees-in-the-foreground-0bgEL_6FByo (foto Jisca Lucia, terbit 13 Agu 2024) | Unsplash License, ringkasan di `public/art/licenses/unsplash.txt` | 31 Des 2026 | Claude (v2.106.0) |
| `masuk/kabut-lapis.avif` | Dibuat sendiri dari derau acak | Milik SurePath | 31 Des 2026 | Claude (v2.106.0) |

Foto `promo/` dipotong dan dikecilkan. Pelat nomor, lambang mobil, dan papan iklan yang sempat terlihat diburamkan. Tidak ada wajah yang bisa dikenali.

Foto `masuk/` diwarnai ulang. Di `jalan-senja` lambang mobilnya dihapus dan pelatnya diganti tulisan SUREPATH. Di `armada` mobil van merahnya menjadi hijau SurePath. Di `meja` isi lembar teratasnya diganti berkas pengajuan buatan SurePath. Tidak ada merek mobil, pelat asli, atau dokumen asli yang terlihat.

## Logo pihak ketiga

`/insurer-logos/*.png` adalah logo milik masing-masing perusahaan asuransi, dipakai hanya untuk menunjukkan kemitraan. Bukan bagian dari lisensi ini dan tidak boleh diubah.

## Menambah aset dari luar

Hanya aset dengan lisensi gratis untuk penggunaan komersial. Tambahkan baris: nama file, sumber (URL), lisensi, tanggal, siapa yang menambahkan.
