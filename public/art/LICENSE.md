# Lisensi aset visual SurePath

Terakhir diperbarui: 24 Desember 2026. Aturan pemakaian: `docs/DESIGN_SYSTEM.md` §13.

## Karya asli SurePath

Dibuat untuk SurePath, hak cipta milik pemilik SurePath. Tidak memakai stok, foto, atau karya pihak ketiga. Semua dihasilkan oleh kode di repo ini.

| Aset | Generator |
|---|---|
| `mascot/pathy-{wave,think,celebrate,search,oops}.svg` | `scripts/art/build-brand-art.mjs` |
| `mascot/pathy-{wave,celebrate}.png` | Rasterisasi langsung dari SVG asli di atas (untuk klien email) |
| `brand/{customer,operator,admin}-hero.svg` | `scripts/art/build-brand-art.mjs` |
| `agent/*.svg`, `terrace-pattern.svg` | `scripts/art/build-agent-art.mjs` |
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
| `photo/mitra-1.webp` (sambutan Apps Mitra, layar 1; dipotong dan diperkecil) | https://unsplash.com/photos/92W3YA_TJ0Q, Fajar Herlambang STUDIO | Lisensi Unsplash (gratis untuk komersial, tanpa wajib atribusi): https://unsplash.com/license | 24 Des 2026 | Claude (v2.73.0) |
| `photo/mitra-2.webp` (sambutan Apps Mitra, layar 2; dipotong dan diperkecil) | https://unsplash.com/photos/u53GoREaqkw, Yudha Aprilian | Lisensi Unsplash (gratis untuk komersial, tanpa wajib atribusi): https://unsplash.com/license | 24 Des 2026 | Claude (v2.73.0) |
| `photo/mitra-3.webp` (sambutan Apps Mitra, layar 3; dipotong, diperkecil, tulisan merek di topi dihapus) | https://unsplash.com/photos/yWCIbVfdlbQ, Adhitya Anzaroktavian | Lisensi Unsplash (gratis untuk komersial, tanpa wajib atribusi): https://unsplash.com/license | 24 Des 2026 | Claude (v2.73.0) |
| `/fonts/inter-latin-var.woff2` | https://github.com/rsms/inter (`@fontsource-variable/inter`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/inter-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |
| `/fonts/sora-latin-var.woff2` | https://github.com/sora-xor/sora-font (`@fontsource-variable/sora`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/sora-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |
| `/fonts/jetbrains-mono-latin-var.woff2` | https://github.com/JetBrains/JetBrainsMono (`@fontsource-variable/jetbrains-mono`, subset latin) | SIL OFL 1.1, salinan di `public/art/licenses/jetbrains-mono-OFL.txt` | 24 Des 2026 | Claude (v2.73.0) |

Foto orang di sambutan Apps Mitra adalah model foto stok, bukan mitra SurePath. Jangan diberi nama, kutipan, atau angka hasil.

## Logo pihak ketiga

`/insurer-logos/*.png` adalah logo milik masing-masing perusahaan asuransi, dipakai hanya untuk menunjukkan kemitraan. Bukan bagian dari lisensi ini dan tidak boleh diubah.

## Menambah aset dari luar

Hanya aset dengan lisensi gratis untuk penggunaan komersial. Tambahkan baris: nama file, sumber (URL), lisensi, tanggal, siapa yang menambahkan.
