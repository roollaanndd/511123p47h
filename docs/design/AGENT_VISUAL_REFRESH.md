# Apps Mitra: penyegaran visual "Terrace" (v2.15.0)

> **Diarsipkan (v2.33.0).** Arah "Terrace" diganti Arah A "Hijau Hutan Premium". Panduan yang berlaku: `docs/design/AGENT_APP_STANDARD.md` §0. Dokumen ini disimpan sebagai sejarah keputusan.

Dokumen kerja lead desain untuk `/agapps`. Isinya: temuan audit sebelum perubahan,
arah visual, daftar aset (yang sudah dibuat dan yang direncanakan), aturan latar,
nada warna, dan hierarki. Standar wajibnya tetap `AGENT_APP_STANDARD.md`; dokumen
ini menjelaskan alasan di balik R8 versi baru.

## 1. Temuan audit sebelum perubahan (390×844, data tiruan)

Diambil dengan Playwright pada 13 layar (Beranda, Polis, Dompet, Profil, Buat,
Klien, Klaim, Perpanjangan, Jaringan, Endorsemen, Tarik Dana, Peringkat,
Kalkulator).

| # | Temuan | Bukti |
|---|---|---|
| A1 | Semua layar berlatar putih polos; tidak ada pembeda antarlayar | Token atmosfer `--spc-*` transparan, `.ag-stage-backdrop` disembunyikan |
| A2 | Ubin ikon monokrom abu-abu; kategori tidak bisa dibedakan dari warna | `.ag-tile` memakai filter grayscale, latar `slate-100` |
| A3 | Ilustrasi hero hanya ada di posisi 7 Beranda; kartu kepala layar lain memakai spot art kecil yang pudar di kartu putih | `AgentHero` lama |
| A4 | Tiga bahasa kartu gelap yang tidak sejalan: Profil ink-900, kartu mitra arang, promo arang (kartu mitra dihapus dari Profil di v2.17.0) | Screenshot Profil dan Beranda |
| A5 | Keadaan kosong generik (ikon dalam kotak) | Klien, Klaim, Endorsemen, Peringkat, Polis |
| A6 | Tips penjualan memuat angka tanpa sumber ("3×", "60%", "4×", "Rp 90rb") | `AgentHome.tsx`, daftar tips lama |
| A7 | Em dash di teks antarmuka | Banner promo AI, hero Polis |
| A8 | Nominal simulator komisi terpecah ke baris kedua di 390 px ("Rp 30.000.00 / 0") | Dompet |
| A9 | Rel produk ter-snap ke tepi layar, padding kiri 16 px hilang | `scroll-snap-align: start` tanpa `scroll-padding` |
| A10 | Kartu langkah `StepFlowShell` putih di mode gelap, judul putih tak terbaca | `dark:bg-ds-card2/95` tidak dihasilkan Tailwind (warna `var()` tanpa `<alpha-value>`) |

A1–A10 diperbaiki di v2.15.0. Belum diperbaiki dan dicatat terpisah:

- **"Estimasi GWP" = komisi × 8** di Beranda adalah angka perkiraan tanpa dasar
  data. Perlu keputusan pemilik: hapus atau ganti dengan GWP riil dari order.
- **Status order tak dikenal membuat tab Polis crash** (`STATUS_META[status]`
  tanpa cadangan di `AgentOrderStatus.tsx`).
- 18 pemakaian lain `bg-ds-card2/NN` di luar `StepFlowShell` punya cacat yang sama
  dengan A10.

## 2. Arah visual

Pola superapp Indonesia (DANA, Gojek): pita warna di kepala layar, kartu putih
yang menumpang di atas pita, ubin kategori berwarna, ilustrasi datar di kartu
kepala. Yang diambil hanya polanya. Warna, ilustrasi, dan ikon digambar sendiri
dari palet logo (lihat `LIVING_TERRACE.md` §5: tanpa aset merek lain).

### Latar (pengganti R8 lama)

- Kanvas mode terang `#F5F5F3`, kartu putih padat. Kartu putih kini terbaca
  sebagai kartu tanpa bayangan berat.
- **Beranda**: pita hutan (`--agt-band-forest`, gradien `#0F4724 → #2B8040`)
  setinggi 15.25rem, sinar matahari hangat di pojok kanan atas, tekstur garis
  kontur teras (`terrace-band.svg`). Bilah atas berubah ke teks putih.
- **Layar lain**: pita muda per layar (tint nada layar itu, memudar ke kanvas)
  dengan kontur gelap tipis. Pemetaan: Polis/Komisi/Dompet = hutan,
  Klien/Penawaran = jade, Klaim = clay, Perpanjangan/Peringkat = sun,
  Jaringan/Profil = leaf, Endorsemen = plum.
- **Profil**: pita hutan yang sama dengan Beranda (`.ag-profile-band`).

Ini mengubah keputusan lama "latar tetap putih". Dasarnya permintaan pemilik
(Des 2026): tampilan lebih kaya, latar bervariasi dan tidak polos.

### Nada warna (`src/styles/agent-terrace.css`)

| Nada | Warna utama | Dipakai untuk |
|---|---|---|
| forest | `#187038` | Polis, komisi, dompet, mobil |
| leaf | `#7DB843` | Jaringan, Pathy, asuransi jiwa |
| sun | `#F5B335` | Perpanjangan, peringkat, motor, edukasi komisi |
| clay | `#E2704A` | Klaim, kecelakaan diri, kutipan PDF |
| jade | `#149080` | Klien, penawaran, perjalanan, kalkulator |
| plum | `#7A4EA3` | Endorsemen, gadget |

Biru tidak dipakai (R8). Satu nada per kategori, konsisten di ubin, kartu
kepala, kartu produk, dan pita layar.

### Hierarki

1. Pita kepala (warna paling kuat) → 2. kartu uang/aksi putih di atasnya →
3. rel produk berilustrasi → 4. ubin berwarna → 5. konten daftar putih.
Edukasi (kartu "Cara kerja komisi") memakai krem hangat, bukan hijau, supaya
tidak bersaing dengan kartu saldo.

## 3. Inventaris aset

Semua aset dibangun dari satu generator: `node scripts/art/build-agent-art.mjs`
menulis `public/art/agent/*.svg` (1,5–4 KB per berkas). Primitif bersama
(tanah, daun, koin, kilau, perisai bertanda centang/hati/plus, dokumen, orang)
menjaga gaya tetap satu keluarga. Komponen: `AgArt` di
`components/agent/ui/art.tsx`. Semua dekoratif (`alt=""`, `aria-hidden`);
informasinya selalu ada di teks sebelahnya.

### Sudah dibuat (19)

| Aset | Ukuran | Dipakai di |
|---|---|---|
| `product-car`, `product-motor`, `product-travel`, `product-pa`, `product-gadget` | 120×120 | Rel "Jual sekarang", grid produk Buat Penawaran / Beli Polis |
| `product-life` | 120×120 | Kartu Asuransi Jiwa di Beli Polis |
| `hero-policy` | 160×128 | Kepala Polis & Order, kosong Polis |
| `hero-clients` | 160×128 | Kepala Buku Klien, kosong Klien |
| `hero-claims` | 160×128 | Kepala Klaim, kosong Klaim |
| `hero-renewals` | 160×128 | Kepala Pusat Renewal, kosong Perpanjangan |
| `hero-network` | 160×128 | Kepala Jaringan Mitra |
| `hero-endorse` | 160×128 | Kepala Endorsemen, kosong Endorsemen |
| `hero-rank` | 160×128 | Kepala Papan Peringkat, kosong Peringkat |
| `hero-wallet` | 160×128 | Kartu Total Komisi, kosong komisi, promo komisi |
| `hero-quote` | 160×128 | Cadangan untuk kepala penawaran |
| `hero-scan` | 160×128 | Promo "survei foto AI" |
| `banner-sell` | 320×150 | Kartu "Cara kerja komisi" di Beranda |
| `terrace-band` | 420×320 | Tekstur kontur pita kepala |

**Icon Manager admin tetap berlaku.** `AgArt` menerima `managedId`; bila admin
mengunggah gambar untuk id produk itu (`car_protection`, `moto_protection`,
`travel_safe`, `personal_safety`, `item_shield`, `family_health`), gambar admin
yang tampil. Diuji di `onboardingSwipeAndAgentIconsSync.test.tsx`.

### Onboarding mitra (v2.17.0, gambar diganti v2.74.0)

Lima adegan SVG `onb-*` sudah dihapus. Sambutan sebelum masuk (`AgentWelcome`) dan tur setelah
masuk (`AgentWelcomeTour`) kini memakai set kertas berlapis `public/art/kertas/*.webp`, dibuat
dengan `scripts/art/kertas/kertas.py` dan ditampilkan lewat `components/agent/ui/PaperScene.tsx`.
Urutan tur dan alasannya (termasuk kenapa tidak ada langkah izin notifikasi) ada di komentar atas
`AgentWelcomeTour.tsx`.

### Fase 2 (direncanakan, belum dibuat)

| Aset | Alasan |
|---|---|
| Ilustrasi kosong khusus (bukan versi kecil hero) untuk Dompet, Koin, Notifikasi | Keadaan kosong sekarang memakai ulang hero |
| Lencana tier (Standard, Bintang, Elite) | Tier memakai emoji dari tabel `sp_agent_tiers` |
| Ilustrasi notifikasi per jenis (order, komisi, klaim) | Daftar notifikasi berisi ikon saja |
| Versi raster/3D lewat generator AI (IMG.LY) | Perlu login peramban pemilik; SVG cukup untuk rilis ini |

## 4. Pemeriksaan sebelum rilis

- Screenshot 13 layar, terang 390×844 dan gelap 360×780.
- `tests/agentApp.spec.ts`: 8/8 lulus.
- Unit test: semua lulus kecuali 10 uji Excel B2B yang bergantung paket `xlsx`
  (lihat catatan lingkungan di PR).
