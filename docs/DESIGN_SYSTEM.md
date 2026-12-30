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
- Situs publik (v2.70.0): pindah halaman memakai View Transitions (`services/pageTransition.ts`, gaya `::view-transition-*` di `styles.css`), navbar memakai `view-transition-name: sp-site-nav` supaya diam. Halaman situs yang sedang diunduh menampilkan `SitePageSkeleton`, bukan pemuat portal penuh.
- Apps Mitra (v2.30.2): bagian layar masuk dengan `ag-rise` (`--i` untuk urutan); wadah daftar memakai `ag-stagger` sehingga baris muncul berurutan 40ms per baris, berhenti di baris ke-8. Angka uang utama memakai `AgCountUp`. Cincin progres memakai `ag-ring-progress` dengan `--ring-circ`. Tombol tidak diberi `transition-all`; pakai `transition` atau tidak sama sekali.

## 7. Ikonografi

- Lucide / `AgIcon`, garis **1.75**, ukuran 20 (aksi), 22 (dock), 16 (inline).
- Ikon monokrom mengikuti warna teks. Ikon aktif berada di kapsul hijau hutan dengan ikon putih.
- **Tidak ada** ubin ikon multi-warna. Ubin layanan memakai kapsul `--spc-surface-2` dengan ikon ink.
- Pengecualian Apps Mitra: lapisan Terrace (v2.15.0, permintaan owner) memakai ubin bernada kategori (`AgTile tone=`). Ikon di dalamnya tetap satu warna dari keluarga `AgIcon`.
- Apps Mitra hanya memakai `AgIcon` (keluarga "Jalur"). Ikon baru digambar di grid 24 dengan garis 1.75; `coin` dan `medal` ditambahkan di v2.30.2. Medali peringkat memakai kelas `ag-medal--1/2/3`, bukan emoji.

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
| **Sheet** | Kaca kuat, radius atas 28, scrim hitam 40%. Apps Mitra (v2.73.0): lapisan latar diberi kelas `sp-scrim`, hasilnya terang dan kabur 10 px, bukan hitam (`docs/design/AGENT_APP_STANDARD.md` §0.0) |

Pola navigasi seluler v2.9.32 (mengecil saat scroll, swipe, tahan untuk pintasan, push drawer) tetap berlaku.

Sejak v2.30.0 setiap navigasi bawah memakai `useAutoHideNav` (`components/shared/nav/hooks.ts`) dan kelas `.nav-autohide` + `data-nav-hidden`: di bawah 1024 px menyingkir setelah gulir turun ±28 px, kembali saat gulir naik ±10 px, di puncak, di ujung halaman, saat pindah menu, dan saat tab mendapat fokus keyboard. Tidak menyingkir saat kolom isian fokus atau lembar menu terbuka. Indikator menu aktif adalah satu elemen bersama (`layoutId`) yang bergeser antar tab. Navigasi bawah baru wajib memakai keduanya, bukan logika scroll sendiri.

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

**Keputusan owner (12 Des 2026):** semua apps memakai aturan polish di §12. Abu-abu harus netral (tidak kebiruan), dan nama warna biru Tailwind dialihkan ke jade di tingkat config.

## 12. Aturan polish (wajib sebelum rilis)

Sumber: tips UI yang owner kirim 12 Des 2026, diadaptasi ke SurePath. Bila tips bertentangan dengan aturan brand (§11), **aturan brand menang**. Kolom "Dijaga oleh" menunjukkan di mana aturan ditegakkan otomatis; sisanya dicek manual memakai daftar di §12.3.

### 12.1 Aturan

| # | Aturan | Di SurePath | Dijaga oleh |
|---|---|---|---|
| 1 | Bayangan lembut dan menyebar | Dua lapis: dekat sangat tipis + jauh lebar dengan spread negatif. Warna `rgb(28 28 28 / ≤0.22)`, bukan hitam pekat. Skala `shadow-sm…2xl` sudah dilunakkan di config. | `tailwind.config.cjs`, guard `heavy-shadow` |
| 2 | Radius dalam = radius luar − padding | Kartu 20 dengan padding 8 → elemen di dalamnya 12. Kartu 20 dengan padding 16 → 4 (atau tanpa radius). Jangan radius sama di dalam dan di luar. | review |
| 3 | Tidak ada warna murni; abu-abu ditint | Abu-abu ditint ke **charcoal logo** (netral, `#404040` = `neutral-700`), **bukan** ke biru. Tidak ada `#000`, `#00F`, `#0F0`. `slate/gray/zinc` dialihkan ke `neutral`. | config, guard `blue` |
| 4 | Satu set ikon | Lucide saja, garis 1.75, ukuran 16/20/22 (lihat §7). **Tidak ada emoji di UI.** Emoji hanya boleh di isi pesan WhatsApp/teks yang dikirim pengguna. | guard `emoji` (ratchet) |
| 5 | Format angka | Rupiah lewat `formatIDR()` / `formatIDRCompact()` dari `src/i18n.ts`: `Rp 1.234.567`, tanpa desimal. Persen dan desimal pakai koma Indonesia (`2,5%`). Angka dalam tabel dan KPI pakai `tabular-nums`. Jangan `toLocaleString()` tanpa locale. | guard `bare-toLocaleString` |
| 6 | Sedikit garis rata (alignment lines) | Dalam satu kartu, teks rata kiri pada satu garis. Angka rata kanan pada satu garis. Hindari campuran tengah/kiri/kanan. | review |
| 7 | Meta tag dan gambar pratinjau | Setiap `*.html` punya `title`, `description`, `og:title`, `og:description`, `og:image` 1200×630 (`/og-banner.png`), `twitter:card`, `theme-color`. | guard `html-meta` |
| 8 | Animasi ≥ 24fps | Hanya `transform` dan `opacity` yang dianimasikan. Durasi pakai token §6. | review |
| 9 | Semua shade satu hue | Gradien dan state hover memakai skala yang sama (`brand-*`, `jade-*`), tidak mencampur hue. | review |
| 10 | Tombol dalam satu baris | Label tombol tidak boleh patah: `whitespace-nowrap`, label pendek (≤ 3 kata). Dua tombol bersebelahan sama tinggi. | review |
| 11 | Gradien dengan easing | Gradien memakai ≥ 3 stop (atau `in oklab`) agar tidak ada pita abu-abu di tengah. | review |
| 12 | Nol bergaris di kode | Nomor polis, plat nomor, kode referral, ID order pakai `font-mono` atau `.sp-code`: fitur `zero` aktif otomatis. | `styles.css` |
| 13 | Elemen yang tumpang tindih di-fade sebagai grup | Fade pembungkusnya, bukan anak satu per satu, agar tidak muncul tumpukan transparan. | review |
| 14 | Sorotan benar-benar menonjol | Satu sorotan per layar/daftar (badge "Terbaik", kartu terpilih). Kalau semua disorot, tidak ada yang tersorot. | review |
| 15 | Pakai design system | Warna dari token (`brand-*`, `jade-*`, `neutral-*`, `--spc-*`, `--ds-*`), bukan hex di komponen. | guard `blue`, debt register `design.md` §15 |
| 16 | Cincin fokus tetap ada | `outline-none` tanpa `focus:ring-*` otomatis mendapat outline hijau dari `styles.css`. Jangan matikan fokus keyboard. | `styles.css` |
| 17 | Tidak ada scroll ke samping | `html, body { overflow-x: clip }`. Tabel lebar dibungkus `overflow-x-auto` di dalam kartu. Cek di 360px. | `styles.css`, cek layar |
| 18 | Tidak ada teks kecil yang tipis | Minimum 11px (`text-2xs`), dan teks ≤ 12px berat ≥ 500. `text-[6–10px]` dilarang di kode baru. | guard `tiny-text` (ratchet) |
| 19 | Urgensi dalam kata-kata | "Jatuh tempo besok" lebih jelas daripada titik merah saja. Warna merah selalu disertai teks. | review |
| 20 | Layar penuh pakai `svh` | `h-screen`/`min-h-screen` sudah = `100svh` lewat config. Jangan tulis `100vh` mentah. | config, guard `raw-vh` |
| 21 | Bayangan di atas warna ikut ditint | Elemen berwarna (tombol hijau, kartu hero) memakai bayangan hijau tua (`shadow-ds-green`, `rgba(24,112,56,…)`), bukan abu-abu. Elemen putih tetap netral. | review |
| 22 | Tanda kutip menggantung | Testimoni dan kutipan pakai `.sp-quote`. | `styles.css` |

### 12.2 Pemetaan warna lama

| Kelas/Hex lama | Sekarang | Alasan |
|---|---|---|
| `blue-*`, `sky-*`, `cyan-*`, `sp-blue-*` | `jade-*` (hijau-toska) | Owner: tanpa biru. Info/status netral memakai jade. |
| `indigo-*`, `violet-*` | `plum-*` | Kategori grafik tetap terbedakan tanpa biru. |
| `slate-*`, `gray-*`, `zinc-*` | `neutral-*` | Abu-abu kebiruan → abu netral sesuai charcoal logo. |
| `--ds-primary` `#00C16A` | `#187038` (hijau hutan logo) | `#00C16A` tidak ada di logo; teks putih kini kontras 6.4:1. |
| `--ds-surface-2` `#F3FAF6`, border `#E0EEE5` | `#F6F6F6`, `#E8E8E8` | Owner: latar putih tanpa nuansa hijau. |
| Dark mode `#1A1D29` dkk. | `#141414 / #1C1C1C / #262626` | Gelap netral, tidak kebiruan. |

Kode **baru** memakai nama aslinya (`jade-600`, `neutral-500`), bukan nama lama yang dialihkan. Guard `blue` menolak bertambahnya pemakaian nama lama.

### 12.3 Daftar cek sebelum PR UI

1. `npm run lint` lolos (termasuk `check-design-polish`).
2. Buka layar yang diubah di 360px dan 1280px: tidak ada scroll samping, tombol satu baris, teks ≥ 11px.
3. Tab dari atas ke bawah: cincin fokus terlihat di setiap elemen.
4. Angka uang pakai `formatIDR`, kode pakai `font-mono`.
5. Empty state memakai `EmptyState` + maskot (lihat §13), bukan teks polos.
6. Tidak ada emoji, tidak ada biru, tidak ada hex baru di komponen.
7. Tombol: tekan, fokus, memuat dan nonaktif terasa sesuai §14 (coba dengan mouse dan keyboard).
8. Data yang ditampilkan menu itu lolos aturan keamanan `docs/SECURITY_POLICY.md` §0 (hanya kolom yang perlu, milik pemanggil).


---

## 13. Maskot, ilustrasi dan aset

### 13.1 Pathy, maskot SurePath

Pathy adalah perisai hijau yang lembut (bahu bulat, ujung bawah membulat) dengan tunas dua daun, wajah di panel terang, tanda centang kecil di perut dan kaki kecil. Warnanya diambil dari logo (forest `#2B8040` ke `#135A2D`, daun `#8DC63F`). Ramah, tenang, tidak kekanak-kanakan. Logo SurePath tidak pernah diubah atau diganti dengan Pathy.

Aturan gambar (digambar ulang v2.23.2): semua pose memakai badan, panel wajah, tunas dan kaki yang sama persis; yang berubah hanya tangan, mata, mulut dan properti. Tebal garis tetap: lengan 10, garis wajah 3, properti 3,5 (kanvas 160). Mata gelap di panel terang supaya wajah tetap terbaca di 32px. Ubah lewat `scripts/art/build-brand-art.mjs`, lalu cek lembar kontak di ukuran besar, 64px dan 32px sebelum commit.

| Pose | File | Pakai untuk |
|---|---|---|
| `wave` | `/art/mascot/pathy-wave.svg` | Sambutan, onboarding, layar pertama |
| `think` | `/art/mascot/pathy-think.svg` | Memproses, menunggu hasil, Pathy AI berpikir |
| `celebrate` | `/art/mascot/pathy-celebrate.svg` | Polis terbit, klaim disetujui, target tercapai |
| `search` | `/art/mascot/pathy-search.svg` | Daftar kosong, hasil pencarian kosong, halaman tidak ditemukan |
| `oops` | `/art/mascot/pathy-oops.svg` | Error yang bisa dipulihkan, koneksi gagal |

Komponen:

```tsx
import { EmptyState, Mascot } from '../ui';

<EmptyState title="Belum ada klaim" description="Klaim yang Anda ajukan muncul di sini." pose="search" action={<Button>Ajukan klaim</Button>} />
<Mascot pose="celebrate" size={96} />                     // dekoratif: alt kosong
<Mascot pose="wave" size={64} label="Pathy menyapa" />     // bermakna: alt diisi
```

Aturan:

1. Satu maskot per layar, paling besar 160px. Jangan di dalam tabel atau baris daftar.
2. Maskot menemani teks, tidak menggantikannya. Judul dan aksi tetap ada.
3. `AgentEmpty` (portal Agen, Operator, Insurer) sudah memakai `EmptyState`, jadi semua empty state di sana otomatis bermaskot.
4. Jangan menambah pose dengan menggambar manual di komponen. Tambah pose di generator (13.3), lalu daftarkan di `MASCOT_POSES`.

### 13.2 Ilustrasi portal

| Set | Lokasi | Generator |
|---|---|---|
| Hero Customer, Operator, Admin | `/art/brand/*-hero.svg` (320×200) | `scripts/art/build-brand-art.mjs` |
| Hero dan onboarding Agen, produk, pola terasering | `/art/agent/*.svg`, `/art/terrace-pattern.svg` | `scripts/art/build-agent-art.mjs` |
| Hero Agen, B2B, Insurer (SVG + PNG @2x) | `/art/{agent,b2b,insurer}-hero.*` | sebelum generator; asal PNG belum tercatat (lihat lisensi) |

Gaya: bentuk datar dengan gradien lembut 3 stop, warna hanya dari logo (forest, leaf, charcoal) ditambah jade dan amber sebagai aksen. Tanpa biru, tanpa outline hitam tebal, tanpa teks di dalam gambar (teks harus bisa diterjemahkan dan dibaca screen reader).

### 13.3 Membuat atau mengubah aset

```bash
node scripts/art/build-brand-art.mjs   # maskot Pathy + hero portal
node scripts/art/build-agent-art.mjs   # aset portal Agen
```

SVG hasil generator di-commit. Ubah generator, bukan file SVG-nya, supaya semua pose tetap konsisten. Logo insurer di `public/insurer-logos/` diambil dari situs resmi masing-masing insurer dan hanya untuk menunjukkan kemitraan; jangan buat logo tiruan.

### 13.4 Lisensi

Setiap aset di `public/art/` tercatat di `public/art/LICENSE.md`. Aset baru dari luar hanya boleh masuk kalau lisensinya gratis untuk penggunaan komersial dan dicatat di file itu (nama, sumber, lisensi, tanggal). Tanpa catatan lisensi, aset tidak di-merge.

## 14. Mikro interaksi tombol (v2.21.0)

Setiap tombol di semua apps memberi umpan balik yang tenang dan konsisten. Lapisan global ada di akhir `styles.css` (selector `:where(...)`, spesifisitas nol), jadi tombol polos langsung ikut tanpa kelas tambahan, dan kelas Tailwind di tombol tertentu tetap menang.

| Keadaan | Perilaku | Cara |
|---|---|---|
| Diam | Warna sesuai varian, radius dan bayangan lembut (§12) | `Button` dari `components/ui` atau kelas ds |
| Hover (perangkat ber-mouse) | Warna sedikit lebih gelap atau tint, 180ms | `hover:bg-ds-green-dk` dan sejenisnya; tombol utama boleh `sp-btn-lift` untuk bayangan hijau lembut |
| Tekan | Skala 0.97, 90ms, tanpa ripple berwarna | Global lewat properti `scale`; tombol yang sudah punya `active:scale-*` memakai nilainya sendiri, tidak dobel |
| Fokus keyboard | Cincin fokus hijau, tidak pernah dihapus | Aturan `:focus-visible` global; jangan `outline-none` tanpa `focus-visible:ring-*` |
| Memuat | Spinner di dalam tombol, label tetap, tombol nonaktif, `aria-busy="true"`, kursor progress | `<Button loading>` |
| Berhasil | Ikon centang singkat atau label berubah sekitar 1,5 detik, lalu kembali; untuk hal penting pakai toast | Ikon dari lucide (§7), tanpa emoji |
| Nonaktif | Opacity 40%, kursor not-allowed, tidak menyusut saat ditekan | atribut `disabled` atau `aria-disabled="true"` |

Aturan:

1. Durasi 150 sampai 250ms dengan easing `cubic-bezier(.2,.8,.2,1)`; tekan boleh 90ms supaya terasa sigap.
2. Hanya warna, bayangan, opacity dan skala kecil yang bergerak. Tidak ada goyang, pantul besar atau perubahan ukuran tata letak.
3. `prefers-reduced-motion`: skala tekan mati, transisi warna tetap.
4. Target sentuh minimal 44px (`size="md"`). Tombol ikon wajib `aria-label`.
5. Satu tombol utama per layar atau kartu. Aksi lain memakai `secondary`, `ghost` atau `outline`.
6. Jangan menambah `transition-*` sendiri pada tombol baru kecuali butuh sesuatu yang lain dari tabel ini.

## 15. Navigasi dan alamat halaman (v2.23.0)

Setiap menu punya alamat halaman sendiri di domain yang sama. Tidak ada subdomain per menu: subdomain memecah sesi login, cookie dan PWA, dan menambah sertifikat serta DNS tanpa manfaat bagi pengguna.

| Aturan | Cara |
|---|---|
| Satu menu, satu alamat | Admin: `/admin/<bagian>` dan `/admin/<bagian>/<tab>` dari `components/admin/adminRoutes.ts`. B2B: `/b2bapps/<menu>` dari `components/b2b/b2bRoutes.ts`. Apps Mitra: `/agapps#<layar>` dari `components/agent/agentRoutes.ts` (hash, karena login membandingkan `/agapps` persis; hash milik login Supabase tidak pernah ditimpa). Slug bahasa Indonesia, huruf kecil, tanda hubung. |
| Menu adalah tautan | Item menu samping, tab dan menu bawah memakai `<a href>`; klik kiri biasa ditangani di aplikasi (`isPlainLeftClick`), klik tengah atau Ctrl/Cmd+klik membuka tab baru. |
| Riwayat browser | Pindah menu memakai `pushState`; `popstate` mengembalikan menu. Kembali dan maju harus selalu berfungsi. |
| Alamat lama | Dialihkan ke alamat baru dengan `replaceState`, tanpa entri riwayat tambahan. Jangan hapus alias lama tanpa alasan. |
| Hak akses | Alamat tidak membuka akses. Menu yang tidak diizinkan untuk role dialihkan ke beranda portal. |
| Login | Tautan dalam bertahan: setelah login pengguna kembali ke alamat yang dibuka, bukan ke beranda. |
| Hosting | Setiap awalan portal punya rewrite di `vercel.json` dan `server.ts` ke shell HTML-nya sebelum fallback publik. |

Urutan menu samping mengikuti seberapa sering dipakai, grup paling atas untuk pekerjaan harian. Label memakai kata kerja atau benda yang jelas dalam bahasa Indonesia; hindari nama teknis vendor (mis. "Pembayaran Premi", bukan "Pembayaran Xendit"). Menambah menu baru berarti menambah slug di file rute dan test `adminRoutes.test.ts` atau `b2bRoutes.test.ts` ikut memeriksanya.

## 16. Standar Craft UI, Motion, Tipografi & Dark Mode (Aturan Tetap)

Aturan tetap berikut berlaku untuk seluruh layar, menu, dan prototipe SurePath (terutama seluruh menu **Agent Apps** dan seluruh portal ke depan).

### 16.1 Lima Aturan UI Craft

1. **Bayangan lebih lembut (Softer shadows):** Gunakan bayangan tipis yang menyebar lembut (`0 2px 10px rgba(15, 31, 23, 0.05)`, `0 10px 28px rgba(15, 31, 23, 0.08)`), bukan noda gelap pekat (selalu jaga alpha ≤ `0.22`).
2. **Sudut serasi (Matching corners):** Radius elemen di dalam kartu selalu mengikuti rumus `innerRadius = max(8px, outerRadius - padding)`. Contoh: kartu `rounded-[24px]` dengan padding `12px` memakai elemen dalam `rounded-[12px]`; kartu `rounded-[20px]` dengan padding `8px` memakai `rounded-[12px]`.
3. **Tanpa warna murni (No pure colors):** Hindari `#000000` murni dan abu-abu steril tanpa tint. Gunakan abu-abu bertint hangat/emerald lembut (`#132219`, `#4A5D52`, `#6B7D72`, `#F4F7F5`) dan tetap patuhi larangan warna biru SurePath (§2 & §12).
4. **Satu set ikon (One icon set):** Ikon modul, menu dan fitur memakai keluarga **Kristal** (§17.3) di semua portal: `KristalIcon`/`ModuleIcon`/`AgIcon`. `lucide-react` hanya untuk kontrol polos (chevron, tutup, cari, spinner, tema) dengan `strokeWidth={1.75}` / `2` dan ukuran seragam per konteks. Nol emoji di seluruh UI.
5. **Format angka rapi (Format your numbers):** Selalu pakai `tabular-nums`, pemisah ribuan (`id-ID` / `en-US`), dua angka desimal bila nominal pecahan ditampilkan, serta ukuran lebih kecil dan warna lebih tenang untuk prefix mata uang (`Rp`) dan angka desimal/sen (`,00`).

### 16.2 Lima Aturan Motion

1. **Jangan pernah pakai `linear` untuk gerak UI:** Selalu gunakan kurva ease-out dengan awal cepat dan berhenti halus: `cubic-bezier(0.22, 1, 0.36, 1)` (hanya spinner putar yang boleh `linear`).
2. **Jangan jatuhkan semua item sekaligus (Staggered lists):** Daftar kartu, baris riwayat, dan menu item masuk berurutan dengan jeda `25–45ms` per item (maksimal total stagger ~`240ms`) agar mata mengikuti hirarki secara alami.
3. **Tombol wajib punya sensasi tekan (Tactile press):** Saat ditekan, tombol menyusut ringan (`scale(0.97)`) lalu memantul halus kembali (`spring` / ease-out `180ms`).
4. **Durasi singkat (`200–300ms`):** Transisi halaman, sheet, popover, dan accordion berlangsung `200–300ms` — tidak pernah 1 detik penuh.
5. **Buka dari titik sentuh (Contextual origin):** Menu dropdown, popover, action sheet, dan panel cepat tumbuh keluar dari tombol yang ditekan (`transform-origin` mengarah ke tombol pemicu, mis. `origin-bottom-center` untuk dock bawah, `origin-top-right` untuk tombol pojok kanan atas).

### 16.3 Lima Aturan Tipografi

1. **Empat skala utama (`14, 16, 20, 28`):**
   - `14px` (`text-[14px]` / `text-sm`): teks isi, label utama, input, tombol.
   - `16px` (`text-[16px]` / `text-base`): subjudul kartu, nama item daftar, CTA penting.
   - `20px` (`text-[20px]` / `text-xl`): judul seksi & angka KPI kartu.
   - `28px` (`text-[28px]`): judul hero layar & saldo/metric utama.
   - *(Metadata/chip mikro tetap mengikuti lantai minimum `11px–12px` dari §12 bila benar-benar diperlukan.)*
2. **Hanya dua bobot utama:** `font-normal` (`400`) untuk teks bacaan dan `font-bold` (`700`) untuk judul & angka fokus (hindari mencampur 4–5 bobot berbeda dalam satu kartu).
3. **Line height terkontrol:** `leading-[1.5]` (`1.5`) untuk teks bacaan/paragraf, dan lebih rapat `leading-[1.15]`–`leading-[1.25]` untuk judul `20px` & `28px`.
4. **Abu-abu untuk detail sekunder:** Metadata, tanggal, dan sublabel memakai abu-abu bertint yang lebih ringan (`#566A5E` / `var(--ag-muted)`) namun tetap mudah dibaca (kontras ≥ 4.5:1).
5. **Rata kiri untuk paragraf (Align left):** Paragraf penjelasan, deskripsi kartu, dan catatan selalu `text-left` — hindari paragraf multi-baris `text-center` yang melelahkan dibaca (kecuali judul/ikon pendek 1 baris pada empty state atau splash).

### 16.4 Lima Aturan Dark Mode

1. **Hindari hitam murni (`#000000`):** Pakai abu-abu gelap bertint (`#111513`, `#161B18`) agar lebih lembut dan kedalaman tetap terjaga.
2. **Elevasi lewat permukaan lebih terang:** Di mode gelap, bayangan hampir tak terlihat — semakin tinggi kartu/popover, semakin terang permukaannya (`#161B18` → `#1E2521` → `#262F2A`).
3. **Lembutkan teks:** Gunakan off-white (`#ECF2EE`) untuk judul dan abu-abu lembut (`#A6B5AC`) untuk teks bacaan, bukan putih `#FFFFFF` menyilaukan.
4. **Desaturasi warna brand:** Kurangi saturasi hijau/aksen di permukaan gelap agar tidak bergetar di mata.
5. **Verifikasi kontras:** Minimal `4.5:1` untuk teks isi dan `3:1` untuk teks besar / komponen UI.

### 16.5 Lima Aturan Spasi (Spacing)

1. **Satu skala spasi (`8, 16, 24`):** Gunakan hanya kelipatan `8px`, `16px`, dan `24px` (`gap-2`, `gap-4`, `gap-6`, `p-4`, `p-6`) — hindari angka acak seperti `13px`, `18px`, atau `22px`.
2. **Kelompokkan elemen (Proximity):** Jarak `8px` di dalam satu kelompok elemen terkait, dan `24px` antar kelompok/seksi yang berbeda.
3. **Satu garis margin:** Seluruh elemen pada layar mulai di garis kiri yang sama (`px-4` / `16px` di seluler) agar mata memindai lurus tanpa zig-zag.
4. **Padding seragam di kartu:** Ruang dalam kartu sama di keempat sisinya (`p-4` / `16px` atau `p-6` / `24px`).
5. **Ruang untuk ibu jari (Thumb room):** Tombol aksi utama minimal setinggi `48px` (`min-h-[48px]`) dengan jarak minimal `8px` (`gap-2`) antar tombol bersebelahan.

### 16.6 Tata Letak Responsif (Mobile, Tablet, Web)

1. **Mobile:** 4 kolom, margin tepi `16px`, satu fokus tugas per layar, navigasi utama di bagian bawah (bottom dock) dalam jangkauan ibu jari.
2. **Tablet:** Jangan sekadar meregangkan tampilan ponsel — gunakan grid 8 kolom, tampilkan daftar dan detail berdampingan (master-detail), dan pindahkan navigasi ke side rail.
3. **Web (Desktop):** Grid 12 kolom, sidebar penuh, dan batasi lebar maksimum konten (`max-w-6xl` / panjang baris bacaan tetap nyaman) agar teks tidak melebar tak terkendali.
4. **Breakpoint berbasis konten, bukan merek perangkat:** Geser lebar jendela — titik di mana tata letak mulai patah/sempit itulah breakpoint yang dipakai.



## 17. Kaca Es (Icy Glass) — Portal B2B dan Portal Asuransi (v2.57.0)

> Sejak v2.86.0 rangka dan Beranda kedua portal memakai Meja kerja (§18). Bagian ini berlaku untuk menu yang belum pindah; di dalam `.mj` tokennya menjadi kertas putih polos.

**Keputusan owner (23 Des 2026):** UI portal B2B, menu order B2B dan portal asuransi dibuat lebih modern: kaca penuh yang berkilau (glossy) di atas latar es bening yang transparan dan blur, tetap sesuai DNA SurePath, dengan ikon khusus, transisi halus, skeleton loading dan stepper. Ini pengecualian sadar dari §3 ("tidak ada atmosfer berwarna") **khusus untuk dua portal ini**; Agent, Customer, Operator dan Admin tetap memakai kanvas putih §3.

**Sumber:** `src/styles/sp-icy-glass.css` (token dan kelas `.icy-*`), komponen di `components/shared/glass/`. Cakupan dipasang dengan kelas `sp-icy-glass` di akar `B2BPortal` (`.sp-b2b-root`) dan `InsurerPortal` (`.sp-insurer-premium`). Di luar cakupan itu kelas `.icy-*` tidak punya efek.

### 17.1 Latar es (`IcyBackdrop`)
- Putih beku netral (`#FFFFFF` → `#F5F7F4`) dengan cahaya tipis dari hijau logo (brand-100 62%, brand-200 34%) di dua sudut, satu kilau putih, bidang kristal miring tipis dan butiran beku 4,5%. **Tidak ada biru.**
- Dua cahaya bergeser sangat pelan (38–46 detik). Dengan `prefers-reduced-motion` latar diam; dengan `prefers-reduced-transparency` latar menjadi putih polos.

### 17.2 Kaca
| Token | Terang | Gelap |
|---|---|---|
| `--icy-glass` / `-top` | putih 66% → 86% (gradien atas ke bawah) | `#1E201E` 62% → 72% |
| `--icy-glass-strong` / `-top` | putih 84% → 96% | `#1E201E` 86% → 92% |
| `--icy-edge` | putih 78% (tepi kilau) | putih 9% |
| `--icy-hairline` | ink 7% (tepi netral agar terbaca di putih) | putih 6% |
| `--icy-blur` | `blur(22px) saturate(175%)` | sama |

- Kartu = isi gradien + tepi kilau + garis rambut netral + bayangan netral lembut + sorot dalam 1px di atas (glossy). Bayangan tidak pernah berwarna kecuali tombol/ubin hijau aktif.
- Di Portal B2B token `--b2b-glass*`, sidebar, topbar dan skeleton diarahkan ke token es; `B2BGlass` membaca `--b2b-glass-fill`. Kartu `bg-white` berbentuk kartu (rounded-2xl/3xl, atau rounded-xl berborder) ikut menjadi kaca; **kolom isian tetap putih pekat**.
- Di Portal Asuransi `--ds-card`/`--ds-card2` menjadi transparan dan kartu `bg-ds-card` berbentuk kartu menjadi kaca; hero `--ds-admin-hero`, header, tab bar dan rail samping memakai kaca es.
- **Jangan pakai `filter` (mis. `blur()`) di animasi wadah**: `filter` dan `opacity < 1` yang menetap pada leluhur memutus `backdrop-filter` kartu kaca di dalamnya. Transisi memakai geser + skala + opacity saja.
- Fallback: tanpa dukungan `backdrop-filter` atau dengan `prefers-reduced-transparency`, kaca menjadi permukaan solid.

### 17.3 Ikon Kristal (`GlassIcons`, `KristalIcon`) — satu set untuk semua portal (v2.62.0)
- Digambar sendiri di grid 24, garis 1.75, ujung membulat, satu bidang faset `currentColor` 14%. Satu warna, mengikuti teks. Tanda tangan props sama dengan Lucide sehingga dipakai langsung di `B2BNavItem`, `PortalTabBar` dan `PortalSideRail`.
- **Sejak v2.62.0 berlaku di semua portal**, khususnya Agent App, Admin, Portal B2B dan Portal Asuransi. `KRISTAL_BY_ID` memetakan setiap ID Icon Manager dan id menu Admin ke satu gambar menurut arti. Dua tampilan: `KristalIcon` (garis) dan `KristalTile` (ubin hijau logo berkilau #2B8040 → #187038, aktif; mode gelap daun #9FCF78 → #7DB843; varian `soft` untuk item tidak aktif). Ubin menggantikan pelat ilustrasi lama sebagai cadangan `ManagedPortalIcon`/`PathyNavIcon`.
- Agent App: `AgIcon` menggambar ikon modul dari Kristal (`AG_KRISTAL`); ikon kontrol tetap gambar Jalur. Admin: mode "line" memakai Kristal, Lucide hanya cadangan.
- Gerak hover: ikon membesar 8% dan faset berkilau sekali (220–700ms, ease-out §16.2), mati dengan `prefers-reduced-motion`. Sumber dan lisensi rujukan di `docs/ICON_SYSTEM_AUDIT.md`.
- Ikon menu sidebar B2B duduk di `GlassIconTile` (kapsul kaca 28px; aktif = gradien hijau hutan dengan ikon putih, sesuai §7). Ikon unggahan admin (`ManagedPortalIcon`) tetap menang di tab bar asuransi.
- Ikon baru masuk ke `GLASS_ICONS` (dibuat dengan `make()`), dipetakan di `KRISTAL_BY_ID` bila mewakili ID Icon Manager, dan diuji di `services/__tests__/icyGlassPortals.test.tsx` dan `services/__tests__/kristalIcons.test.tsx`.

### 17.4 Stepper (`GlassStepper`)
- `<ol>` dengan `aria-current="step"`; titik bernomor 32px (28px di ponsel), selesai = centang hijau di tint brand-50, aktif = gradien hijau dengan cincin daun, berhenti = silang merah + teks. Rel penghubung terisi lewat `scaleX` (tanpa animasi saat reduced-motion).
- Langkah selesai bisa dipilih untuk kembali bila layar memberi `onStepSelect`; langkah depan tidak bisa dilompati.
- Di ponsel label disembunyikan dan diganti satu baris "Langkah N dari M · nama" (kecuali `labelsAlways` untuk 3–4 langkah pendek).
- Dipakai di: Order Unit dan Kalkulator & Penawaran B2B (`StepFlowShell appearance="glass"`), Impor Massal, Pengajuan Lain, dan detail order Portal Asuransi (Diajukan → Keputusan → Unggah e-polis → Terbit, tahap dari `services/insurerWorkflow.ts`). Agent app tetap memakai stepper bar §6.

### 17.5 Skeleton (`GlassSkeleton`)
- Bidang beku netral dengan kilau putih yang lewat (1,5 detik), bentuk mengikuti isi asli: `GlassSkeletonDashboard`, `GlassSkeletonList`, `GlassSkeletonForm`, `GlassSkeletonCard`. Satu `role="status"` per preset dengan teks "Memuat …"; bentuknya `aria-hidden`.
- Skeleton B2B lama (`.b2b-skel`) mendapat kilau yang sama di dalam cakupan; skeleton formulir B2B memuat bentuk stepper.

### 17.6 Transisi
- Ganti halaman: opacity + geser 10–12px + skala 0.995 → 1, 260ms `cubic-bezier(.2,.8,.2,1)`. Ganti langkah wizard: geser 18px sesuai arah + skala, 260ms. Hover kartu `.icy-lift`: naik 2px. Semua kembali ke opacity saja dengan `prefers-reduced-motion`.

## 18. Meja kerja — Portal B2B, Portal Asuransi, dan Admin (v2.86.0)

**Keputusan owner (25 Des 2026):** "A. Meja kerja", sejalan dengan gaya kertas berlapis Agent App. Menggantikan latar es dan sidebar kaca di §17 untuk rangka dan Beranda.

**Sumber:** `components/shared/meja/` (rangka, Beranda, pencarian, notifikasi, lembar), `src/styles/meja.css` (awalan `.mj-`), aturan di `services/berkas.ts`.

### 18.1 Satu berkas, satu giliran
- Semua pekerjaan adalah **berkas**: batch armada, pengajuan korporat, order, klaim. Setiap berkas selalu tahu giliran siapa (`b2b`, `sp`, `ins`), sejak kapan, dan apa yang perlu dilakukan (`perlu`).
- Daftar selalu tiga kelompok: Giliran Anda (terlama di atas), Menunggu pihak lain, Selesai. Terlambat berarti lewat **24 jam** di giliran asuransi. Jangan membuat batas atau hitungan lain di layar: pakai `kelompokBerkas` dan `telatBerkas`.
- Portal Asuransi hanya menampilkan **kode mitra** (`agentCodeLabel`), tidak pernah nama atau kontaknya.

### 18.2 Tata letak
- Lebar kolom kerja 860px ke atas: daftar di kiri, berkas di kanan. Di bawah itu berkas terbuka penuh dengan tombol kembali. Yang diukur wadahnya (`.mj-wadah`, container query), bukan layar.
- Kepala bukit tipis dengan satu kalimat ("2 hal menunggu Anda") dan empat angka. Angka yang bisa menyaring adalah tombol dengan `aria-pressed`.
- Berkas: judul, jalur tahap, panel aksi berlapis kertas, lalu tab Data, Dokumen, Riwayat.

- **Menu yang isinya berkas** (v2.87.0) memakai `Meja` dengan properti `menu`: kepala ringkas tanpa bukit, kotak cari, keping saring, dan urutan. Keping menyebut pekerjaan, bukan nama status server; keping tanpa isi disembunyikan. Jangan membuat daftar, tabel, atau laci rincian sendiri untuk order, pengajuan, penawaran, batch, dan klaim.
- **Menu yang isinya bukan berkas** (v2.88.0: Pembayaran, Dokumen, Kalender Armada, Analitik, Profil, Bantuan) disusun dari `components/shared/meja/Halaman.tsx`: `Halaman`, `AngkaRingkas`, `KotakCari`, `SaringKeping`, `Grup`, `Baris`, `Kosong`, `Kerangka`, `GagalSegar`, dan `Tanya` untuk tanya jawab. Baris yang punya berkas selalu bisa dibuka (`onBuka`); yang tidak punya tidak dibuat seperti tombol.
- **Formulir order lama** (v2.89.0) mendapat huruf, kertas, dan kolom isian Meja kerja dari `.mj-form` di `meja.css` bagian 10, dipasang di `HAL_FORMULIR` (`B2BPortal.tsx`). Formulir baru disusun langsung dari komponen Meja.
- **Formulir berlangkah di lembar** (v2.90.0, `LaporKlaim.tsx`): langkahnya di `.mj-jalur--form`, tombol Kembali dan Lanjut di kaki lembar, galat di bawah kolomnya, dan langkah terakhir selalu ringkasan sebelum dikirim. Isian tidak hilang bila lembarnya ditutup. Foto memakai `UnggahFoto` dengan pratinjau, hapus, dan coba lagi per foto.
- Formulir tidak ditampilkan bila datanya gagal dimuat. Tombol simpan aktif hanya bila ada perubahan.
- Dua penawaran atau lebih dibandingkan di `BandingPenawaran` (tabel berdampingan, kolom pertama diam saat digeser).

### 18.3 Aksi
- Aksi utama hanya satu per panel. Keputusan yang tidak bisa ditarik melewati satu langkah kepastian di panel yang sama, tanpa dialog tambahan.
- Setelah berhasil tampil **kabar**: apa yang terjadi, siapa yang menerima kabarnya, dan tugas berikutnya. Sebut hanya pihak yang memang diberi tahu server.
- Bila gagal, isian tetap ada dan pesannya memakai bahasa sehari-hari.

### 18.4 Keadaan
- Memuat: kerangka berbentuk daftar dan berkas (`.mj-skel`). Kosong: ikon kertas, satu kalimat, satu tombol. Gagal: data terakhir tetap tampil bila ada. Berkas milik akun lain: "Berkas ini tidak bisa dibuka" dengan jalan kembali.
- Lembar dan pencarian memakai latar terang yang hanya diburamkan. Gerak mati dengan `prefers-reduced-motion`.

### 18.5 Admin (v2.94.0)
- Rangkanya `PortalFrame` yang sama, dengan `alamatMenu` (menu berupa tautan), `lipat` (grup yang bisa dilipat), dan tanpa tombol tema karena Admin selalu terang. Nama, penjelasan, ikon, dan urutan menu hanya di `components/admin/meja/menuAdmin.ts`; izin dan alamat tetap di `navigation.ts` dan `adminRoutes.ts`.
- Giliran SurePath ditentukan `services/berkasAdmin.ts` (murni), pemuatan dan keputusan di `services/adminBerkas.ts`, panel di `PanelAdmin.tsx`, isi tab di `IsiAdmin.tsx`. Layar tidak menghitung antrean sendiri.
- Nomor rekening, KTP, dan kontak hanya tampil di dalam berkas yang dibuka, tidak di daftar, pencarian, atau alamat. Tombol "Sembunyikan nominal" menyamarkan semua angka uang di Meja.
- Menu yang belum memakai Meja mendapat kepala dari `AdminPortal.tsx` (nama, satu kalimat, menu serumpun di HP) dan isi lamanya di bawahnya.

### 18.6 Menu Admin tanpa berkas (v2.96.0)
- Halaman baru memakai `components/shared/meja/Halaman.tsx`: angka ringkas, kotak cari, keping saring, grup, baris, grafik per bulan, batang per nama, kerangka, kosong, dan gagal. Contohnya `AngkaBisnis.tsx` dan `PembayaranAdmin.tsx`.
- Isi menu lama dibungkus `.mj-form.mj-menu` (meja.css bagian 13) dan memakai `adminUI.tsx`, `shared/DataTable`, `shared/FilterBar`, `shared/AdminModal`, dan `shared/DetailDrawer`. Jangan menulis kartu angka, tabel, atau dialog sendiri di dalam menu.
- Kode dari database tidak pernah tampil mentah. Terjemahannya satu tempat: `lib/namaAdmin.ts`.
- Angka hanya ditampilkan bila sumbernya server. Yang gagal dimuat disebut gagal, tidak ditulis nol.

## Layar masuk B2B, asuransi, dan admin (v2.105.0)

Tiap portal punya satu foto yang bercerita tentang pekerjaan orang yang masuk, satu formulir, dan geraknya sendiri. Aturan masuk tidak berubah; layar hanya kulitnya. Layar masuk mitra ada di `docs/design/AGENT_APP_STANDARD.md` §0.0.11.

### Portal B2B: "Armada"

**Fotonya:** lahan parkir dari udara, aspal arang, 119 kendaraan putih dan hitam, empat van hijau SurePath. Orang yang masuk mengurus banyak kendaraan sekaligus.

- **Laptop:** foto sepenuh layar. Merek, satu kalimat, dan kartu putih berdiri di petak parkir yang kosong di kanan. Cat garis parkir memudar di belakang tulisan.
- **HP:** foto menjadi pita di atas, formulirnya lembar putih di bawahnya. Tablet tegak: pita setengah layar.
- **Gerak:** gelombang garis hijau lewat sekali saat dibuka. Menyorot mobil menampilkan "Unit 88", menekannya menandai mobil itu dan mengirim gelombang dari sana. Menunggu server: gelombang berulang. Ditolak: garis kuning berkedip dua kali. Berhasil: semua menyala, lalu panel hijau menutup layar.
- **Berkas:** `B2BLogin.tsx`, `shared/masuk/FleetArt.tsx`. Letak kendaraan (`ROWS`) diukur dari fotonya, jadi mengganti foto berarti mengukur ulang.

### Portal Asuransi: "Meja kerja"

**Fotonya:** tumpukan berkas di meja kayu dengan cahaya jendela, pena, dan tanaman. Lembar teratasnya "Pengajuan polis" SurePath. Orang yang masuk memeriksa dan memutuskan.

- **Laptop:** formulirnya selembar kertas di kiri meja, dengan kolom berupa garis isian. Berkasnya di tengah, satu kalimat di kanan bawah.
- **HP:** kertas formulir di atas berkas yang mengintip di belakangnya. Tablet tegak: berkasnya utuh di atas, formulir di bawah.
- **Gerak:** empat centang tertulis berurutan saat dibuka. Kode diterima: cap DISETUJUI turun (di HP di tepi formulirnya). Ditolak: lingkaran kuning tergambar di kolom keputusan. Menekan berkas mencoba capnya.
- **Berkas:** `InsurerLogin.tsx`, `shared/masuk/DeskArt.tsx`. Matriks `TICKS` dan `DECISION` mengikuti miringnya kertas di foto.

### Admin: "Kabut pagi"

**Fotonya:** hutan berkabut hijau tua. Seperti layar kunci komputer: jam besar, tanggal, lalu masuk. Tenang dan serius.

- **Tidak bercerita apa pun tentang isi portalnya.** Halaman ini terbuka untuk umum, jadi jangan menambah daftar fitur, nama peran, atau angka di sini.
- **Satu-satunya layar masuk yang gelap:** kolom kaca menyatu, tombol hijau daun `#C6EC8C` ke `#96CC4C` dengan tulisan `#10301C`.
- **Laptop dan HP:** susunannya sama, di tengah. Jamnya mengecil di layar pendek.
- **Gerak:** dua lapis kabut bergeser pelan. Menipis saat kolom diisi, hampir hilang selagi menunggu server, terbuka saat berhasil, menutup bila ditolak.
- **Berkas:** `AdminLogin.tsx`, `shared/masuk/MistArt.tsx`.

**Sama di ketiganya:** `shared/masuk/PortalStage.tsx` (foto, letak kursor, warna bilah status), `fields.tsx` (kolom, kata sandi, tombol, pesan), `photos.ts` (ukuran foto dan pengunduhan awal), `portal-masuk.css`. Warnanya tetap sama di tema gelap. Kolom utuh tanpa menggulir mulai 1280 x 600; diuji di `tests/portalLogin.spec.ts`. Asal foto di `public/art/LICENSE.md`.
