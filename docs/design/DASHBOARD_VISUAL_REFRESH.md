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
| A2 | Admin | Dua bar tab bertumpuk di atas judul "Command Center". **Tidak diubah** di rilis ini: ini arsitektur navigasi (workspace switcher), bukan gaya. | |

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

- A2: dua bar tab bertumpuk di admin. Perlu keputusan owner soal navigasi
  (gabungkan "Dashboard / Konsol Operasi / Prospek Kontak / Analytics" dengan
  switcher workspace, atau pindahkan judul ke atas).
- ~~Workspace admin lain masih kartu putih polos~~ — selesai di v2.17.0, lihat
  bagian di bawah. Workspace Operasional (`AdminDashboard`, peran ADMIN) sengaja
  belum disentuh: hero dan tata letaknya dirancang terpisah (PR #332).
- Pil status tabel B2B masih huruf kapital ber-tracking lebar.
- B2B "Pertumbuhan MoM −100%" merah saat bulan berjalan belum punya batch
  lunas: angka benar secara aritmetika tapi menyesatkan; perlu aturan tampilan
  (mis. "Belum ada pembayaran bulan ini").

## v2.17.0 — enam workspace admin

Keuangan, Penagihan, Dukungan, Onboarding agen, Marketing, dan Insurer memakai
primitif bersama di `components/admin/workspaces/shared/WorkspaceUI.tsx`:

| Primitif | Isi |
|---|---|
| `WorkspaceBand` | `.dt-band`: lencana mata (titik matahari), judul h2, sub, panel kaca dengan ≤2 angka kunci |
| `WorkspaceMetricStrip` | Strip 4 metrik (2 kolom di ponsel) persis pola strip Command; `urgent` → latar `--dt-tint` + angka `--dt-ink` |
| `WorkspacePanel` | Kartu putih `rounded-[14px]` + kepala 15 px semibold, sub 13 px (tanpa mata kapital `tracking-[0.22em]`) |
| `WS_BTN` / `WS_BTN_PRIMARY` | Tombol baris 32 px, huruf biasa; utama forest dengan teks putih |
| `StatusText` | Status lewat `lib/statusMeta`, dengan cadangan Indonesia untuk kode penarikan/B2B |

Aturan nada: tanpa biru/ungu-sebagai-info; tindakan = sun/clay, uang = forest,
proses = jade, tim/klaim = plum, pertumbuhan = leaf. Metrik yang butuh tindakan
diletakkan di dua posisi pertama, seperti Command.

Temuan saat audit (sebelum): judul hero keenam workspace hampir tak terlihat
karena `.sp-admin-root main :where(h1,h2,h3)` (0,1,1) mengalahkan `text-white`
pada induk; dikunci dengan `.dt-band .dt-band__title` (0,2,0). Teks "Setujui"
di Keuangan berwarna hijau di atas tombol hijau.

Belum dikerjakan: tombol Tolak/Setujui penarikan di Keuangan, "Hubungi" di
Penagihan, "Detail" di Dukungan, dan aksi cepat di Keuangan/Insurer belum punya
handler (sudah begitu sebelum rilis ini). Penarikan punya alur persetujuan
berjenjang (<10jt L1, ≥10jt +L2, ≥25jt +L3), jadi menyambungkannya perlu
pekerjaan tersendiri, bukan perubahan gaya. Metrik Insurer masih "—".
