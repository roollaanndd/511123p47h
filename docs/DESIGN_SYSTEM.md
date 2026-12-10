# SurePath Clear — Design System v3

**Status:** Revisi 2 sesuai arahan owner (logo tetap, tanpa biru, latar putih, warna dari logo). Review akhir oleh Roland.
**Versi:** 3.0 draft · 10 Des 2026 · mulai berlaku di app v2.10.0
**Token:** `src/styles/sp-clear.css` (sumber kebenaran) · Tailwind `brand-*` di `tailwind.config.cjs`
**Penerapan pertama:** Agent app (`/agapps`) dan Pathy
**Menggantikan:** `docs/DESIGN_SYSTEM_v1_2026-06.md` dan bagian warna di `design.md` §2 untuk portal yang sudah dimigrasi

---

## 0. Mengapa berubah

Identitas lama memakai hijau emerald di semua tempat: kanopi hijau, latar mint, ubin hijau, tombol hijau. Akibatnya layar terasa berat, latar terlihat kehijauan, dan warna kehilangan makna.

**Arah baru — "Clear" (disetujui owner 10 Des 2026):**
- **Logo tidak diganti.**
- **Latar putih bersih**, tanpa nuansa hijau.
- **Warna diambil dari logo**, dipakai hemat di elemen kecil: tombol, ikon aktif, chip, progres.
- **Kaca putih** untuk lapisan mengambang: top bar, dock, sheet, kartu.
- **Tidak ada biru** sebagai warna aplikasi.

## 1. Prinsip

1. **Putih dulu, hijau logo untuk aksi.** Sebagian besar layar adalah putih + charcoal. Hijau hutan logo dipakai untuk aksi utama dan keadaan aktif.
2. **Hijau tidak pernah jadi latar besar.** Tint hijau hanya boleh di elemen kecil (chip, badge, baris terpilih), tidak di kartu, seksi, atau kanvas.
3. **Kaca harus bisa dibaca.** Kaca putih ≥ 78% opak dengan garis tepi netral tipis supaya tetap terlihat di atas putih. Ada fallback tanpa blur dan dukungan `prefers-reduced-transparency`.
4. **Angka adalah pahlawan.** Komisi, saldo, dan jumlah polis ditampilkan besar dengan `tabular-nums`, tanpa dekorasi.
5. **Satu bahasa bentuk.** Satu gaya kartu, satu gaya baris, ikon garis monokrom 1.75.
6. **Gerak bermakna.** Gerak menandai perubahan keadaan, tidak untuk hiasan. Semua gerak menghormati `prefers-reduced-motion`.
7. **Pathy informatif.** Pathy dibuka dengan ringkasan dari data pengguna dan aksi sekali ketuk. Pengguna tidak harus mengetik untuk mulai.

## 2. Warna

### 2.1 Dari logo

| Peran | Hex | Asal di logo | Pakai untuk |
|---|---|---|---|
| **Hijau Hutan** (`brand-700`) | `#187038` | perisai | Tombol utama, aksen, ikon aktif, tautan. Kontras 6.4:1 di putih |
| **Hijau Daun** (`brand-400`) | `#7DB843` | "Path" | Sorotan kecil: progres, titik aktif, aksen di mode gelap |
| **Charcoal** (`ink-700`) | `#404040` | "Sure" | Teks sekunder kuat. Teks utama memakai `ink-900` `#1C1C1C` |

### 2.2 Skala brand (Tailwind `brand-*`, mendukung alpha)

`#F2F8EE` 50 · `#E1F0D6` 100 · `#C3E2AC` 200 · `#9FCF78` 300 · `#7DB843` 400 · `#4E9A3A` 500 · `#2B8040` 600 · **`#187038` 700** · `#135A2D` 800 · `#0F4724` 900

### 2.3 Netral (ink, selaras charcoal logo)

`#FFFFFF` 0 (kanvas) · `#F6F6F6` 50 (permukaan sekunder) · `#EFEFEF` 100 · `#E3E3E3` 200 · `#A3A3A3` 400 (ikon nonaktif) · `#737373` 500 (teks tersier, minimum teks kecil 4.7:1) · `#525252` 600 (teks sekunder) · `#404040` 700 · `#1C1C1C` 900 (teks utama)

### 2.4 Status

| Peran | Terang | Gelap |
|---|---|---|
| Sukses | brand-600 `#2B8040` | brand-400 |
| Peringatan | `#C97A00` | `#F5B544` |
| Bahaya | `#E5484D` | `#FF6B6F` |

Status tidak pernah dibedakan lewat warna saja. Selalu ada ikon atau teks.

### 2.5 Peran semantik

Komponen memakai peran, bukan nilai mentah: `--spc-canvas` (putih), `--spc-surface`, `--spc-surface-2`, `--spc-text`/`-2`/`-3`, `--spc-border`, `--spc-accent`, `--spc-accent-tint`, `--spc-leaf`, `--spc-primary`/`--spc-on-primary`, `--spc-focus`. Mode gelap cukup mengganti nilai peran di `.dark`; di sana primary berubah jadi hijau daun dengan teks gelap.

## 3. Kaca

| Token | Terang | Gelap |
|---|---|---|
| `--spc-glass` | putih 78% | `#1C1C1C` 70% |
| `--spc-glass-strong` | putih 90% | `#1C1C1C` 88% |
| `--spc-glass-edge` | hitam 6% | putih 8% |
| `--spc-blur` | `blur(24px) saturate(180%)` | sama |

- **Tidak ada atmosfer berwarna.** Kanvas putih polos (owner). Kaca terasa sebagai kaca karena blur di atas konten yang lewat di bawahnya: top bar, dock, sheet.
- **Kartu** = kaca + garis tepi netral + bayangan netral lembut. Tidak ada bayangan berwarna.
- Untuk sheet atau modal di atas kaca, pakai `glass-strong`. Lapisan kaca maksimal 2.

## 4. Tipografi

Satu keluarga: **Inter**. Sora tidak dipakai lagi di portal yang sudah dimigrasi. Angka memakai `font-variant-numeric: tabular-nums`.

| Gaya | Ukuran / tinggi baris | Berat | Tracking |
|---|---|---|---|
| Display (angka utama) | 36/40 | 700 | −0.03em |
| Title 1 | 30/36 | 700 | −0.025em |
| Title 2 | 24/30 | 700 | −0.02em |
| Title 3 | 20/26 | 600 | −0.015em |
| Headline | 17/24 | 600 | −0.01em |
| Body | 15/22 | 400–500 | 0 |
| Footnote | 13/18 | 500 | 0 |
| Caption | 11/14 | 600 | +0.02em (huruf kapital opsional) |

Batas bawah tetap **11px** (`text-2xs`). Pakai huruf kalimat (sentence case) di mana-mana. Huruf kapital semua hanya untuk caption pendek.

## 5. Ruang, radius, elevasi

- **Ruang:** kelipatan 4 → 4 · 8 · 12 · 16 · 20 · 24 · 32 · 40. Gutter layar ponsel 16, jarak antar-seksi 24–32.
- **Radius:** 8 (chip kecil) · 12 (input, tombol kecil) · 16 (tombol, baris) · 20 (kartu) · 28 (sheet, kartu hero) · pill (dock, segmented, badge).
- **Elevasi:** `e1` untuk baris dan chip yang terangkat, `e2` untuk kartu kaca, `e3` untuk dock, sheet, dan menu. Bayangan selalu netral, tidak berwarna.

## 6. Gerak

| Token | Nilai | Pakai |
|---|---|---|
| `--spc-dur-fast` | 120ms | tekan, hover |
| `--spc-dur` | 200ms | ganti keadaan |
| `--spc-dur-slow` | 320ms | transisi layar, sheet |
| `--spc-ease` | `cubic-bezier(.2,.8,.2,1)` | standar |
| `--spc-ease-spring` | `cubic-bezier(.34,1.4,.64,1)` | ikon aktif, pop |

- Efek tekan: skala 0.97, tanpa ripple berwarna.
- Ganti layar: fade + geser 8px sesuai arah.
- Dengan `prefers-reduced-motion`, hanya opacity yang berubah.

## 7. Ikonografi

- Lucide / `AgIcon`, garis **1.75**, ukuran 20 (aksi), 22 (dock), 16 (inline).
- Ikon monokrom mengikuti warna teks. Ikon aktif berada di kapsul hijau hutan dengan ikon putih.
- **Tidak ada** ubin ikon multi-warna. Ubin layanan memakai kapsul `--spc-surface-2` dengan ikon ink.

## 8. Komponen inti

| Komponen | Spesifikasi |
|---|---|
| **Tombol utama** | Hijau hutan `--spc-primary`, teks putih, tinggi 48 (ponsel) / 40 (desktop), radius 16, berat 600 |
| **Tombol sekunder** | Putih/kaca + garis `--spc-border-strong`, teks charcoal |
| **Tombol tinted** | `--spc-accent-tint` + teks hijau hutan, untuk aksi kontekstual ("Bantu follow-up", "Lihat semua") |
| **Tombol bahaya** | Teks bahaya di tint bahaya; isian penuh hanya untuk konfirmasi akhir |
| **Kartu** | Putih/kaca, radius 20, garis tepi netral, padding 16–20 |
| **Kartu angka (hero)** | Kaca kuat radius 28; caption → angka Display → baris ringkas → chip status → 2 tombol |
| **Baris daftar** | Tinggi ≥ 56, ikon dalam kapsul netral 36–44, judul 15/600, sub 13 tersier |
| **Chip / segmented** | Pill; terpilih = isian hijau hutan |
| **Input** | Tinggi 48, radius 12, putih, fokus = garis hijau + `--spc-focus` |
| **Ubin ikon** | Kapsul netral `surface-2` dengan ikon charcoal. Tidak ada ubin multi-warna |
| **Dock bawah** | Pill kaca kuat, 5 tujuan; aktif = kapsul hijau hutan dengan ikon + label putih; "Buat" = lingkaran hijau kecil |
| **Top bar** | Putih bening di puncak, menjadi kaca saat scroll; judul besar menyusut |
| **Sheet** | Kaca kuat, radius atas 28, scrim hitam 40% |

Pola navigasi seluler v2.9.32 (mengecil saat scroll, swipe, tahan untuk pintasan, push drawer) tetap berlaku.

## 9. Pathy

**Identitas:** orb **"Leaf"**, gradien conic dari hijau-hijau logo. Orb berputar pelan saat Pathy berpikir. Ini satu-satunya gradien di sistem, dan hanya boleh dipakai di permukaan Pathy.

**Layar pembuka informatif (PathyInsights).** Pengguna tidak perlu mengetik pertanyaan untuk mulai. Begitu dibuka, Pathy menampilkan:

1. **Sapaan + tanggal.** Agen melihat "Briefing pagi", nasabah melihat "Ringkasan polismu".
2. **Tiga angka dari data sendiri.**
   - Agen: pipeline terbuka, polis aktif, dan peringkat.
   - Nasabah: polis aktif, jatuh tempo ≤ 30 hari, dan menunggu bayar.
3. **Perlu perhatian.** Setiap baris punya satu tombol aksi yang mengirim permintaan siap-pakai ke Pathy, misalnya "Bantu follow-up", "Tulis pengingat", atau "Siapkan perpanjangan". Kalau tidak ada yang mendesak, tampil "Semua beres".
4. **Mau mulai dari mana?** Empat kartu aksi besar, masing-masing dengan ikon, judul, dan satu kalimat tentang apa yang akan Pathy kerjakan.

Aturan kepercayaan: hanya hitungan dan tanggal yang ditampilkan. Angka uang tetap di halaman Komisi/Ledger.

**Percakapan.** Pesan pengguna tampil sebagai gelembung charcoal rata kanan. Jawaban Pathy tanpa gelembung (teks langsung, diawali orb kecil). Hasil terstruktur tampil sebagai kartu putih. Status berpikir berupa orb berputar + "Pathy sedang mengecek…".

**Composer.** Pill kaca berisi lampiran, kamera, teks, mic, dan tombol kirim hijau. Chip ketukan cepat baru muncul setelah percakapan dimulai.

## 10. Aksesibilitas

- Kontras teks ≥ 4.5:1 (normal) dan ≥ 3:1 (≥ 18px/600). `--spc-text-3` lolos 4.6:1 di atas kaca terang.
- Target sentuh ≥ 44×44. Fokus keyboard selalu terlihat (`--spc-focus`).
- Kaca punya fallback solid. Status tidak hanya dibedakan lewat warna: selalu ada ikon atau teks.

## 11. Migrasi

| Tahap | Cakupan | Status |
|---|---|---|
| 1 | Token + dokumen ini | Direvisi sesuai arahan owner 10 Des 2026 |
| 2 | Agent app: shell, beranda, dock, semua layar | v2.10.0 (PR) |
| 3 | Pathy, komponen bersama yang juga dipakai Customer app | v2.10.0 (PR) |
| 4 | Customer app | menunggu persetujuan |
| 5 | B2B, Operator, Insurer, Admin | menunggu persetujuan |

Selama migrasi, portal lain tetap memakai `--sp-brand-*` lama.

**Keputusan owner (10 Des 2026):**
- Logo tetap.
- Aplikasi tidak memakai biru.
- Warna diambil dari logo.
- Latar putih tanpa nuansa hijau.
- Pathy harus informatif tanpa harus mengetik.
