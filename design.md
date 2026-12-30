# SurePath: desain dalam satu halaman

> **Panduan lengkapnya satu: [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md).** Halaman ini hanya ringkasan, aturan tema, daftar utang desain, dan aturan mengubahnya. Nilai warna, huruf, komponen, dan aturan tiap portal ada di sana.
>
> Pendampingnya: [`product.md`](product.md). Nomor bab di sini meloncat karena komentar kode dan uji menunjuk ke §1, §4, §15, dan §16.

## 1. Gaya yang disetujui

**Kertas berlapis, bersih, dan terasa di jari.** Kanvas putih atau abu netral, hijau logo hanya untuk yang bisa dipilih atau sedang aktif, dan ilustrasi yang dipotong dari lembar kertas.

- Logo tidak diubah. Tanpa biru. Warna diambil dari logo: `#187038`, `#8DC63F`, charcoal.
- Satu tugas per layar, satu tombol hijau penuh, satu gambar.
- Emas hanya untuk uang yang menunggu. Merah selalu disertai kata.
- Bayangan lembut, tombol yang turun saat ditekan, kerangka muat yang meniru layar aslinya.
- Tulisan seperti orang berbicara, dalam Bahasa Indonesia, memakai "Anda".
- Tidak generik: kalau layarnya bisa dipakai perusahaan lain hanya dengan mengganti logo, layar itu belum selesai.

| Mau mengerjakan | Buka di `docs/DESIGN_SYSTEM.md` |
|---|---|
| Apps Mitra | §19, lalu `docs/design/AGENT_APP_STANDARD.md` |
| Dashboard B2B, asuransi, Admin | §18 |
| Operator, halaman untuk klien | §20 |
| Layar masuk | §21 |
| Website | §22 |
| Email | §23, lalu `docs/EMAIL_DESIGN.md` |
| Kartu ucapan, PDF, deck | §24, §25 |
| Kalimat di layar | §26 |
| Memeriksa sebelum mengirim | §12.3 |

## 4. Tema terang dan gelap

| Permukaan | Aturan |
|---|---|
| Admin | **Selalu terang.** Tidak ada tema gelap dan tidak ada jam otomatis. Rangkanya memaksa mode terang selama terbuka dan mengembalikan pilihan pengguna saat ditutup, tanpa menulis `sp_dark_mode`. Dijaga `adminThemeMode.test.ts`. Mengubahnya butuh keputusan pemilik |
| Apps Mitra, Portal B2B, Portal Asuransi, Operator | Punya mode gelap yang dipilih pengguna. Di Apps Mitra pengaturannya di Profil |
| Website | Dirancang untuk terang |
| Email, kartu ucapan, PDF | Terang |

Pemilik tema satu-satunya `components/shared/theme.ts` (kunci `sp_dark_mode`, kelas `dark` di `<html>`). Aturan CSS terang yang memakai `!important` wajib punya pasangan gelapnya, kecuali untuk Admin. Nilai gelapnya ada di `docs/DESIGN_SYSTEM.md` §2.3 dan §16.4.

## 15. Utang desain

Dihitung ulang 31 Desember 2026 pada v2.104.0. Yang dijaga `npm run check:design` tidak boleh bertambah; setelah dikurangi, turunkan batasnya dengan `node scripts/check-design-polish.mjs --update`.

| Utang | Jumlah | Cara melunasinya |
|---|---|---|
| Nama kelas biru lama (`blue-*`, `sky-*`) yang dialihkan ke jade | 340 | Ganti ke `jade-*` saat menyentuh berkasnya |
| Nama kelas abu lama (`slate-*`, `gray-*`) | 2.181 | Ganti ke `neutral-*` atau token |
| Teks di bawah 11 px | 110 | `text-2xs` atau `badge` |
| Emoji di antarmuka | 67 | Ikon kertas atau Kristal |
| Bayangan hitam pekat | 27 | Token bayangan (§5) |
| `100vh` mentah | 14 | `svh` |
| `toLocaleString()` tanpa format | 1 | `formatIDR` |
| `transition-all` | 349 | `transition` pada properti yang memang berubah |
| Lebar tetap 300 px ke atas di kelas | 35 | Lebar mengikuti isi |
| Hex di dalam komponen | sekitar 1.660 | Mulai dari keping status dan kartu lama. Gambar SVG boleh tetap |
| Operator belum memakai gaya baru | satu portal | Tunggu keputusan pemilik (§20) |
| Formulir order B2B dan sebagian menu Admin masih isi lama yang dibungkus gaya Meja kerja | beberapa menu | Susun ulang dari komponen Meja (§18) |
| Warna PDF tidak seragam, masih emerald lama | empat berkas | Samakan dengan `sppaPdf.ts` (§25.1) |
| Sampul penawaran mengambil fotonya dari situs luar saat dibuat | satu berkas | Simpan fotonya di repo dan catat lisensinya (§13.4) |
| Huruf Admin dan Operator diambil dari Google Fonts | dua cangkang HTML | Pakai `/fonts/` seperti `agent.html` |
| Sisa mode gelap lama di website dengan latar kebiruan (`siteKit.tsx`), muncul bila mode gelap menyala di browser yang sama | satu berkas | Paksa terang, atau hapus cabangnya |
| "Anda" dan "kamu" bercampur di website, formulir masuk umum, dan Pathy | puluhan kalimat | Samakan ke "Anda" (§26) |
| Asal beberapa video dan hero lama belum tercatat | lihat `public/art/LICENSE.md` | Pemilik memastikan asalnya, atau ganti |

## 16. Aturan mengubah

1. Perilaku dan aturan bisnis tidak ikut berubah saat tampilannya diperbarui, kecuali pemilik memintanya.
2. Tidak ada tombol palsu, angka contoh di layar sungguhan, atau fitur yang ditulis ada padahal belum.
3. Perubahan tampilan disertai bukti: gambar sebelum dan sesudah, atau hasil uji di browser.
4. **Setiap rilis yang mengubah tampilan memperbarui `docs/DESIGN_SYSTEM.md` di PR yang sama** (§27 di sana).
5. Kalau panduan dan kode berbeda, jangan memilih diam-diam. Tanyakan ke pemilik, lalu perbaiki yang salah.
