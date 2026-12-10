# Penyegaran visual dashboard B2B & Admin (v2.16.0)

Lanjutan dari `AGENT_VISUAL_REFRESH.md` (v2.15.0). Permintaan owner: bawa arah
visual Apps Mitra (lebih kaya, hierarki jelas, latar tidak polos) ke dashboard
B2B (`/b2bapps`) dan dashboard Admin (`/admin`).

Semua pengukuran di bawah diambil di Chromium 1440×900 dengan data tiruan
(4 pengajuan, 2 penawaran, 2 batch untuk B2B; 64 pesanan, 2 klaim, 2 penarikan
untuk Admin).

## Temuan audit (sebelum)

| # | Layar | Temuan | Bukti |
|---|---|---|---|
| B1 | B2B Dashboard | `HeroArt` (±540 px) ditambah kartu sapaan terpisah (±220 px) menduplikasi kepala halaman. Strip "Perlu Tindakan" dan KPI baru mulai di bawah lipatan. | Strip tindakan mulai di y≈934 pada layar 900 px |
| B2 | Semua `B2BTable` | Isi baris bergeser satu kolom ke kanan dari judulnya. Penyebab: `tr::before` (garis hover) — Chromium menjadikan pseudo-elemen pada `<tr>` sel anonim walau `position:absolute`. | `th` x=289/439/663, `td` x=439/663/774 |
| B2′ | Admin `.adm-table` | Bug yang sama (pola `tr::before` disalin). Dipakai di AdminDashboard (workspace Operasional), Konsol Operasi, InsurerAdmin. | `th` x=248/326/559, `td` x=326/559/811 |
| B3 | B2B | Sisa indigo di grafik Analitik, pil filter, kartu Pembayaran/Dokumen, aksen insurer default. | 101 kelas `indigo-*` + 5 hex indigo |
| B4 | B2B KPI | Nilai uang memakai JetBrains Mono dan `truncate`; di Analitik terpotong jadi "Rp 298.420.0…". Tombol huruf kapital + `tracking-widest` terasa berteriak. | |
| B5 | B2B Dashboard | Strip tindakan memakai `grid-template-columns` inline, jadi di ponsel tetap 2–3 kolom. | |
| A1 | Admin Ringkasan (`CommandDashboard`) | Angka terpenting (premi diterbitkan) ada di kartu putih yang identik dengan semua kartu lain; enam metrik di bawahnya juga identik, hanya dibedakan titik oranye 6 px untuk yang butuh tindakan. | |
| A2 | Admin | Dua bar tab bertumpuk di atas judul "Command Center". Tidak diubah di v2.16.0; **diselesaikan di v2.16.1** (lihat bagian A2 di bawah). | Judul mulai di y≈166 (sebelumnya y≈230) pada 1440×900 |

## Yang diubah

**Lapisan baru `src/styles/dash-terrace.css`** (diimpor oleh `B2BPortal` dan
`AdminPortal`). Nada sama dengan `agent-terrace.css`: forest `#187038`, leaf,
sun, clay, jade, plum.

- `.dt-band` — pita kepala hutan: gradien `#0F4724 → #187038 → #2B8040`,
  tekstur kontur `terrace-band.svg`, cahaya matahari di kiri atas.
  `.dt-band__art` menaruh ilustrasi di kanan dengan masker pudar ke kiri,
  sehingga teks selalu berada di atas warna solid. Di ponsel ilustrasi menjadi
  latar samar penuh.
- `.dt-band-btn--solid|--sun|--glass` — tombol di atas pita. Satu aksi utama
  putih, satu aksi kedua kuning matahari, sisanya kaca gelap ber-blur.
- `.dt-tile` + `.dt-tone-*` — ubin ikon solid bernada; `--dt-ink` dan
  `--dt-tint` per nada untuk angka dan latar.
- `.dt-glow` — cahaya nada di pojok kartu, pengganti garis aksen 2 px.
- `.dt-num` — Inter dengan digit tabular. Monospace tetap untuk nomor dokumen
  (nomor batch, nomor polis).

**B2B**

- `B2BDashboard`: `HeroArt` + kartu sapaan diganti satu `.dt-band` (sapaan,
  nama perusahaan, 4 alur kerja). Strip tindakan dan KPI kini terlihat tanpa
  gulir: strip mulai di y≈350, KPI di y≈445 (sebelumnya y≈934 dan di bawahnya).
- Strip "Perlu Tindakan": ubin sun (tagihan) / forest (penawaran) / jade
  (batch); 1 kolom di ponsel.
- `B2BKpi` (dipakai Dashboard dan Analitik): ubin ikon bernada, angka bernada,
  tanpa `truncate`; nada baru `jade`.
- `B2BButton`: huruf biasa, `text-[13px] font-bold`.
- Kartu "Penawaran Aktif": kelas `.dt-quotes-active` dengan varian gelap
  (dulu campuran mint inline yang jadi abu-abu di mode gelap).
- Indigo → emerald/forest di seluruh `components/b2b/` (kecuali komentar);
  palet grafik Analitik = forest/leaf/jade/sun/slate. Sky/blue dibiarkan
  sebagai warna semantik "info".
- Tabel: garis hover dipindah ke `td:first-child::before`. Setelah perbaikan
  `th` dan `td` sejajar (289/567/726 dan 289/602/764/1093).

**Admin**

- `CommandDashboard` (workspace Ringkasan, MASTER_ADMIN): ringkasan premi pindah
  ke `.dt-band`; sparkline daun muda di panel kaca; lencana delta tint terang
  ber-teks gelap.
- Strip enam metrik: tiap metrik punya ubin ikon bernada; metrik yang butuh
  tindakan (keputusan, penarikan, klaim) diberi latar `--dt-tint` dan angka
  berwarna.
- `.adm-table`: perbaikan kolom yang sama. Diukur dengan tabel uji di halaman
  admin: sebelum `th` 248/326/559 vs `td` 326/559/811; sesudah keduanya
  248/506/786.
- Admin tetap terang-saja (`design.md` §4). Pita hutan adalah satu titik fokus;
  kartu lain tetap putih, sesuai "aksen hijau yang disiplin" di `design.md` §1.

## Belum dikerjakan

- Workspace admin lain (Keuangan, Penagihan, Dukungan, Onboarding, Marketing,
  Insurer) masih kartu putih polos; pola `.dt-band` + strip metrik bernada bisa
  diterapkan bertahap.
- Pil status tabel B2B masih huruf kapital ber-tracking lebar.
- B2B "Pertumbuhan MoM −100%" merah saat bulan berjalan belum punya batch
  lunas: angka benar secara aritmetika tapi menyesatkan; perlu aturan tampilan
  (mis. "Belum ada pembayaran bulan ini").

## A2 — satu baris navigasi admin (v2.16.1)

Hierarki sebenarnya: section sidebar "Ringkasan" → tab section (Dashboard /
Konsol Operasi / Prospek Kontak / Analytics) → di tab Dashboard saja, pilihan
workspace (8 dashboard per peran). Dua yang terakhir dulu sama-sama bar tab,
bertumpuk, dengan bobot visual setara, padahal workspace hanya berlaku untuk
satu tab dan hanya untuk MASTER_ADMIN.

Pilihan yang ditimbang: (1) menggabung delapan workspace ke tab section —
12 tab, campur dua konsep; (2) breadcrumb — tidak cocok, workspace bukan
tingkat halaman; (3) **workspace sebagai lensa** — satu kontrol pilih di ujung
kanan bar tab yang sama. Dipilih (3).

- `AdminWorkspaceSwitcher` kini `<select>` native berlabel "Workspace" (ikon,
  chevron, tinggi 36 px di desktop, 42 px di ponsel sesuai aturan sentuh
  `portal-modernization.css`).
- `AdminPortal`: `sectionNav` = tab section + pemilih dalam satu baris dengan
  satu garis dasar; di < 640 px pemilih turun ke baris sendiri lebar penuh di
  bawah tab. Dipakai juga di halaman non-dashboard (tanpa pemilih).
- Label default "Ringkasan" → "Command Center" (menghindari tiga "Ringkasan").

Sisa: dashboard Keuangan crash ("toLocaleString" dari undefined) bila gateway
mengembalikan bentuk tak terduga, dan judul pita Finance gelap di atas latar
gelap — keduanya sudah ada sebelum perubahan ini.
