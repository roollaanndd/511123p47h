# SurePath Clear — Design System v3

**Status:** PROPOSAL, perlu review owner (Roland) sebelum dipakai di portal lain
**Versi:** 3.0 draft · 10 Des 2026 · mulai berlaku di app v2.10.0
**Token:** `src/styles/sp-clear.css` (sumber kebenaran) · Tailwind `azure-*` di `tailwind.config.cjs`
**Penerapan pertama:** Agent app (`/agapps`) dan Pathy
**Menggantikan:** `docs/DESIGN_SYSTEM_v1_2026-06.md` dan bagian warna di `design.md` §2 untuk portal yang sudah dimigrasi

---

## 0. Mengapa berubah

Identitas lama bertumpu pada hijau emerald di semua tempat: kanopi hijau, ubin hijau, tombol hijau, dan status hijau. Akibatnya:

- **Hijau kehilangan makna.** "Berhasil", "aktif", dan "merek" terlihat sama, jadi status sukses tidak lagi menonjol.
- **Kesannya berat dan seperti template super-app.** Kanopi melengkung ala OVO dan ubin multi-warna bersaing dengan data yang penting bagi agen: komisi, polis, dan klaim.
- **Asuransi butuh tenang dan tepercaya.** Bahasa visual neobank modern (netral, satu aksen, kaca) lebih cocok dengan kesan itu.

**Arah baru — "Clear":** netral dulu, kaca di atas atmosfer lembut, satu aksen biru jernih, dan warna hanya untuk makna.

## 1. Prinsip

1. **Netral dulu, warna untuk makna.** 90% layar adalah ink dan kaca. Warna hanya muncul untuk aksen interaksi (Azure) atau status (sukses/peringatan/bahaya).
2. **Aksi utama = Ink, bukan aksen.** Tombol utama hitam (terang) atau putih (gelap), seperti aplikasi modern pada umumnya. Azure dipakai untuk fokus, pilihan aktif, tautan, dan progres.
3. **Kaca harus bisa dibaca.** Teks selalu di atas kaca ≥ 62% opak. Blur tidak boleh jadi alasan kontras turun. Ada fallback tanpa blur dan dukungan `prefers-reduced-transparency`.
4. **Angka adalah pahlawan.** Untuk agen, komisi dan jumlah polis adalah inti layar. Pakai tipografi besar, `tabular-nums`, dan jangan pasang dekorasi di sekitarnya.
5. **Satu bahasa bentuk.** Satu gaya kartu, satu gaya baris, satu gaya ikon (garis 1.75, monokrom).
6. **Gerak bermakna.** Gerak menandai perubahan keadaan, bukan hiasan. Semua gerak menghormati `prefers-reduced-motion`.
7. **Pathy terasa berbeda tapi satu keluarga.** Pathy memakai aksen "Prism" yang hanya ada di permukaan AI, sehingga pengguna selalu tahu kapan sedang bicara dengan AI.

## 2. Warna

### 2.1 Ink — netral dingin

| Token | Hex | Pakai untuk |
|---|---|---|
| `--spc-ink-0` | `#FFFFFF` | Permukaan solid |
| `--spc-ink-50` | `#F4F5F7` | Kanvas terang |
| `--spc-ink-100` | `#ECEEF2` | Permukaan sekunder, chip |
| `--spc-ink-200` | `#DFE2E8` | Garis pemisah kuat |
| `--spc-ink-400` | `#9AA1AE` | Ikon nonaktif (bukan teks) |
| `--spc-ink-500` | `#6B7280` | Teks tersier, minimum untuk teks kecil |
| `--spc-ink-600` | `#4B5262` | Teks sekunder |
| `--spc-ink-900` | `#12161C` | Teks utama, tombol utama |
| `--spc-ink-950` | `#0A0D12` | Kanvas gelap |

### 2.2 Azure — satu-satunya aksen

`#EEF5FF` 50 · `#D9E8FF` 100 · `#B5D2FF` 200 · `#84B4FF` 300 · `#4C8DFF` 400 · **`#1F6BFF` 500** · `#0F55E0` 600 · `#0D44B3` 700 · `#10398C` 800 · `#122F6B` 900

- Di Tailwind tersedia sebagai `azure-*` dengan alpha (`bg-azure-500/10`).
- Teks aksen di atas terang memakai **700** (kontras 7.9:1). Isian aksen memakai **500**.
- Dilarang: gradien ungu/indigo, gradien pelangi di tombol, atau aksen kedua.

### 2.3 Status

| Peran | Terang | Gelap | Tint |
|---|---|---|---|
| Sukses | `#12A150` | `#3CCB7F` | `#E8F7EE` |
| Peringatan | `#C97A00` | `#F5B544` | `#FFF4E0` |
| Bahaya | `#E5484D` | `#FF6B6F` | `#FEECEB` |
| Info | Azure 600 | Azure 300 | Azure 50 |

Hijau **hanya** untuk status sukses: "Lunas", "Aktif", saldo naik. Jangan pakai hijau untuk merek atau dekorasi.

### 2.4 Peran semantik

Komponen memakai peran, bukan skala mentah: `--spc-canvas`, `--spc-surface`, `--spc-text`/`-2`/`-3`, `--spc-border`, `--spc-accent`, `--spc-accent-ink`, `--spc-primary`/`--spc-on-primary`, `--spc-focus`. Mode gelap cukup mengganti nilai peran di `.dark`.

## 3. Kaca & Atmosfer

| Token | Terang | Gelap |
|---|---|---|
| `--spc-glass` | putih 66% | `#181C24` 58% |
| `--spc-glass-strong` | putih 84% | `#181C24` 82% |
| `--spc-glass-edge` | putih 72% | putih 8% |
| `--spc-blur` | `blur(24px) saturate(180%)` | sama |

- **Atmosfer** (`.spc-atmosphere`) adalah tiga bidang warna lembut yang diburamkan di belakang kaca: Azure kiri-atas, langit kanan-atas, dan peach hangat bawah. Atmosfer inilah yang membuat kaca terlihat seperti kaca. Tanpa atmosfer, kaca hanya terlihat abu-abu.
- **Kartu kaca** = `--spc-glass` + blur + garis tepi putih + sorotan dalam 1px + `--spc-e2`.
- **Jangan** menumpuk kaca di atas kaca lebih dari 2 lapis. Untuk sheet atau modal di atas kaca, pakai `--spc-glass-strong`.
- **Fallback:** tanpa dukungan blur, pakai `glass-strong`. Dengan `prefers-reduced-transparency`, pakai permukaan solid.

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
- Ikon monokrom mengikuti warna teks. Ikon aktif memakai Ink (bukan Azure) di dalam kapsul kaca. Azure dipakai untuk penanda kecil.
- **Tidak ada** ubin ikon multi-warna. Ubin layanan memakai kapsul `--spc-surface-2` dengan ikon ink.

## 8. Komponen inti

| Komponen | Spesifikasi |
|---|---|
| **Tombol utama** | Isian `--spc-primary`, teks `--spc-on-primary`, tinggi 48 (ponsel) / 40 (desktop), radius 16, berat 600 |
| **Tombol sekunder** | Kaca + garis `--spc-border-strong`, teks `--spc-text` |
| **Tombol tinted** | `--spc-accent-tint` + teks `--spc-accent-ink`, untuk aksi kontekstual ("Tanya Pathy", "Lihat semua") |
| **Tombol bahaya** | Teks `--spc-danger` di tint bahaya; isian penuh hanya untuk konfirmasi akhir |
| **Kartu** | Kaca, radius 20, padding 16–20, judul Headline + caption |
| **Kartu hero (angka)** | Kaca kuat radius 28; label caption → angka Display → baris delta (warna status) → 2 aksi |
| **Baris daftar** | Tinggi ≥ 56, ikon dalam kapsul 36, judul Body 600, sub Footnote, chevron ink-400 |
| **Chip / segmented** | Pill; terpilih = isian `--spc-primary` (bukan Azure) |
| **Input** | Tinggi 48, radius 12, isian `--spc-surface`, fokus = garis Azure + `--spc-focus` |
| **Badge status** | Pill 22px, tint status + teks status, caption 600 |
| **Dock bawah** | Pill kaca kuat `e3`, 5 tujuan, aktif = kapsul ink dengan ikon putih + label |
| **Top bar** | Transparan di atas atmosfer → kaca saat scroll; judul besar menyusut (pola #9) |
| **Sheet** | Kaca kuat, radius atas 28, grabber, scrim ink 40% |
| **Toast** | Pill ink-900 teks putih, ikon status |

Pola navigasi seluler v2.9.32 (scroll-shrink, swipe, hold-for-shortcuts, push drawer) tetap berlaku. Yang berubah hanya kulitnya.

## 9. Pathy — "Prism"

- **Identitas:** orb kecil berisi `--spc-prism` (conic biru → langit → mint → peach) yang berputar pelan saat Pathy berpikir. Ini satu-satunya gradien multi-warna di sistem, dan hanya boleh dipakai untuk Pathy.
- **Permukaan:** layar penuh di atas atmosfer. Header kaca berisi orb, nama, dan status. Pesan pengguna memakai gelembung ink (teks putih) rata kanan. Jawaban Pathy tanpa gelembung (teks langsung di kanvas), seperti asisten AI modern, dengan kartu kaca untuk hasil terstruktur (polis, premi, draf penawaran).
- **Composer:** pill kaca kuat di bawah dengan tombol kirim ink bulat. Saran cepat berupa chip kaca di atas composer.
- **Status berpikir:** orb berputar + teks "Pathy sedang mengecek…". Tidak ada titik-titik melompat.
- **Larangan:** gradien Prism di tombol, teks, atau latar layar non-Pathy.

## 10. Aksesibilitas

- Kontras teks ≥ 4.5:1 (normal) dan ≥ 3:1 (≥ 18px/600). `--spc-text-3` lolos 4.6:1 di atas kaca terang.
- Target sentuh ≥ 44×44. Fokus keyboard selalu terlihat (`--spc-focus`).
- Kaca punya fallback solid. Status tidak hanya dibedakan lewat warna: selalu ada ikon atau teks.

## 11. Migrasi

| Tahap | Cakupan | Status |
|---|---|---|
| 1 | Token + dokumen ini | Draf, review owner |
| 2 | Agent app shell, beranda, dock, kartu, layar dalam | v2.10.0 |
| 3 | Pathy (komponen bersama, juga dipakai Customer app) | v2.10.0 |
| 4 | Customer app | menunggu persetujuan arah |
| 5 | B2B, Operator, Insurer, Admin | menunggu persetujuan arah |

Selama migrasi, portal lama tetap memakai `--sp-brand-*` hijau. Hapus token lama hanya setelah tahap 5 selesai.

**Yang perlu diputuskan owner:**
1. Apakah aksen Azure `#1F6BFF` disetujui sebagai warna merek baru? Logo SurePath saat ini hijau. Pilihannya: logo ikut biru, logo menjadi monokrom (ink), atau logo tetap hijau sebagai pengecualian.
2. Apakah tombol utama berwarna Ink (hitam) disetujui, atau tombol utama memakai Azure?
3. Apakah Customer app dan portal lain ikut dimigrasi setelah Agent app?
