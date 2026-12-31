# Panduan desain SurePath

**Satu sumber untuk semua tampilan SurePath.** Kalau dokumen lain berbeda dengan ini, panduan ini yang berlaku. Dua bab punya dokumen rinci sendiri yang ikut berlaku: Apps Mitra (§19) dan email (§23).

| | |
|---|---|
| Versi panduan | 4.0, 31 Desember 2026 |
| Dicocokkan dengan | kode di `main`, v2.104.1 |
| Berlaku untuk | Apps Mitra, dashboard B2B, asuransi, Admin, Operator, layar masuk, website, email, kartu ucapan, PDF, dan deck |
| Pemilik keputusan | Roland. Keputusannya dicatat di §11 |
| Riwayat | v3 (Des 2026) ada di riwayat git berkas ini. v1 (Jun 2026) diarsipkan, lihat §28 |

## 0. Cara memakai panduan ini

1. Baca §1 sampai §11. Itu berlaku di mana pun.
2. Buka bab permukaan yang Anda kerjakan di tabel di bawah. Tokennya sudah ada di berkas CSS yang disebut, jadi jangan menulis hex baru di komponen.
3. Sebelum mengirim, jalankan daftar cek §12.3.
4. Kalau tampilannya berubah, perbarui bab ini di PR yang sama (§27).

| Permukaan | Alamat | Gaya | Berkas gaya | Mode gelap | Bab |
|---|---|---|---|---|---|
| Apps Mitra | `/agapps` | Bersih dan Bukit bertingkat | `agent-clean.css`, `agent-bukit.css` | Ya | §19 |
| Portal B2B | `/b2bapps` | Meja kerja | `meja.css` | Ya | §18 |
| Portal Asuransi | `/insurerapp` | Meja kerja | `meja.css` | Ya | §18 |
| Admin | `/admin` | Meja kerja | `meja.css` | Tidak, selalu terang | §18.5 |
| Operator | `/admin` dengan menu terbatas | Meja kerja, sama dengan Admin | `meja.css` | Tidak, selalu terang | §20 |
| Layar masuk | semua alamat di atas | Satu layar khas per portal: mitra, B2B, asuransi, dan Admin | `agent-foto.css`, `agent-auth.css` untuk mitra, `portal-masuk.css` untuk tiga lainnya | Per portal | §21 |
| Website | `/` | Kertas putih | `site-kertas.css`, `site-pasang.css` | Tidak dirancang | §22 |
| Email | | Kartu kertas, sepuluh desain | `emailDesigns.ts`, `emailLayout.ts` | Tidak | §23 |
| Kartu ucapan | | Adegan kertas yang bergerak | Blender | Tidak | §24 |
| PDF dan deck | | Kertas putih, hijau logo | `services/*Pdf.ts` | Tidak | §25 |
| Portal nasabah | `/custapp` | Ditutup sementara (v2.100.1) | | | `PORTAL_NASABAH.md` |

Berkas gaya ada di `src/styles/` kecuali disebut lain. Token dasar ada di `styles.css` (`--ds-*`) dan `src/styles/sp-clear.css` (`--spc-*`).

**Arti label.** *Tayang* berarti ada di `main` pada versi yang disebut. *Usulan* berarti pernah ditunjukkan tetapi belum disetujui pemilik: jangan dibangun dan jangan ditulis seolah sudah ada.

## 1. Prinsip

1. **Kertas berlapis adalah bahan kita.** Ilustrasi, ikon, kepala layar, email, dan kartu ucapan dipotong dari lembar kertas yang ditumpuk dan disinari satu matahari. Itu yang membuat SurePath dikenali tanpa membaca namanya (§3).
2. **Latar bersih, warna di tempat yang bercerita.** Kanvas putih atau abu netral, tanpa nuansa hijau atau mint. Bidang hijau besar hanya di kepala layar, layar masuk, dan ilustrasi.
3. **Hijau berarti bisa dipilih atau sedang aktif.** Emas berarti uang yang menunggu. Merah berarti ada yang salah, dan selalu disertai kata.
4. **Satu tombol hijau penuh per layar.** Aksi lain lebih tenang.
5. **Tidak ramai.** Satu tugas per layar, satu gambar per layar, satu sorotan per daftar. Layar beli tidak memuat apa pun yang tidak membantu orang membeli.
6. **Angka jujur.** Yang gagal dimuat disebut gagal, bukan ditulis nol. Yang tidak terbaca dibiarkan kosong. Tidak ada angka contoh di layar sungguhan.
7. **Terasa di jari.** Tombol turun saat ditekan dan kembali dengan pegas. Kerangka muat meniru bentuk layar aslinya.
8. **Tidak tampak generik.** Hindari gradien ungu, kartu ikon tiga kolom yang seragam, foto stok orang tersenyum, slogan kosong, dan hiasan tanpa arti. Kalau satu layar bisa dipakai perusahaan lain hanya dengan mengganti logonya, layar itu belum selesai.
9. **Tetap ringan.** Yang bergerak hanya `transform` dan `opacity`. Gambar di bawah batas ukuran di §13.

## 2. Warna

### 2.1 Dari logo

| Peran | Hex | Di logo | Dipakai untuk |
|---|---|---|---|
| **Hijau Hutan** (`brand-700`) | `#187038` | perisai | Tombol utama, tautan, ikon aktif. Kontras 6,4:1 di putih |
| **Hijau Daun** | `#8DC63F` di logo, `#7DB843` di antarmuka (`brand-400`) | daun | Sorotan kecil, progres, garis jalan. Bukan warna teks di latar terang |
| **Charcoal** | `#404040` | tulisan "Sure" | Asal semua abu-abu dan warna teks |

Logo tidak diubah, tidak diwarnai ulang, dan tidak diganti maskot. Berkasnya: `/logo-sm.png` (perisai, untuk aplikasi), `/logo-full.png` (perisai dan tulisan, untuk halaman klien), `/logo.png` (website). Di website dan aplikasi, namanya ditulis sebagai teks: **Sure** berwarna tinta, **Path** hijau hutan.

### 2.2 Skala brand (Tailwind `brand-*`, mendukung alpha)

`#F2F8EE` 50 · `#E1F0D6` 100 · `#C3E2AC` 200 · `#9FCF78` 300 · `#7DB843` 400 · `#4E9A3A` 500 · `#2B8040` 600 · **`#187038` 700** · `#135A2D` 800 · `#0F4724` 900

### 2.3 Netral

Skala dasar (`--spc-ink-*`): `#FFFFFF` · `#F6F6F6` 50 · `#EFEFEF` 100 · `#E3E3E3` 200 · `#CFCFCF` 300 · `#A3A3A3` 400 · `#737373` 500 · `#525252` 600 · `#404040` 700 · `#1C1C1C` 900.

Permukaan baru memakai pasangan ini, yang sama di Apps Mitra (`--agc-*`) dan Meja kerja (`--mj-*`):

| Peran | Terang | Gelap Apps Mitra | Gelap Meja kerja |
|---|---|---|---|
| Kanvas | `#F5F5F5` | `#121315` | `#121412` |
| Kartu | `#FFFFFF` | `#181A1D` | `#1C1F1D` |
| Isian | `#F2F2F2` | `#202327` | `#292D2A` |
| Teks utama | `#171918` | `#F0F2F4` | `#F1F3F1` |
| Teks kedua | `#4A4E4C` | | `#C6CBC7` |
| Teks kecil | `#666A68` | | `#A0A7A2` |

### 2.4 Status

| Peran | Meja kerja | Dasar (`--spc-*`, `--ds-*`) | Aturan |
|---|---|---|---|
| Selesai | `#3B6414` di `#EFF5E7` | `#2B8040` | Centang dan kata |
| Menunggu, uang belum cair | `#8A5C0C` di `#FDF3DC` | `#C97A00` | Emas hanya untuk uang dan penantian |
| Salah, ditolak | `#BE2F2F` di `#FBEBE9` | `#E5484D` | Selalu ada alasan dan langkah berikutnya |
| Informasi | | jade `#14776B` di `#EEF8F6` | Bukan biru |

Status tidak pernah dibedakan lewat warna saja.

### 2.5 Peran, bukan nilai

Komponen memakai peran (`--spc-surface`, `--mj-kartu`, `--ag-brand-700`), bukan hex. Mode gelap cukup mengganti nilai perannya.

| Awalan | Berkas | Dipakai di |
|---|---|---|
| `--ds-*` | `styles.css` | Komponen bersama `components/ui`, kelas Tailwind `ds-*` |
| `--spc-*`, `brand-*` | `sp-clear.css` | Dasar semua portal, Pathy |
| `--ag-*`, `--agt-*` | `agent-terrace.css` §0 | Apps Mitra: skala huruf, sudut, nada kategori |
| `--agc-*` | `agent-clean.css` | Apps Mitra: latar, garis, dan teks mode terang. Menang atas `--ag-*` |
| `--agk-*` | `agent-bukit.css` | Apps Mitra: bayangan, tekan, kerangka, gerak |
| `--mj-*` | `meja.css` | B2B, asuransi, Admin |
| `--sk-*` | `site-kertas.css` | Website |
| `--pa-*` | `agent-auth.css` | Layar masuk mitra |

Awalan lama yang masih hidup tetapi tidak dipakai untuk layar baru: `--sp-brand-*`, `--b2b-*`, `--icy-*`, `--ds-admin-*`.

### 2.6 Tanpa biru

- Tidak ada biru sebagai warna antarmuka. Informasi memakai jade. Penjaga `blue-hex` menolak biru Tailwind.
- Pengecualian yang sudah tayang: nada `LANGIT` di beberapa ikon kertas (jaringan, kalkulator, riwayat, percakapan, bagikan), foto asli yang memang memuat langit atau mobil biru, dan logo perusahaan asuransi yang tetap warna aslinya. Jangan memperluasnya ke tombol, teks, latar, atau grafik.
- Warna di luar hijau boleh di dalam ilustrasi, email, dan kartu ucapan, karena di sana warna membedakan jenis kabarnya (§23, §24).

## 3. Kertas berlapis

Pemilik memilih "A, kertas berlapis" pada 24 Desember 2026. Sejak itu bahan ini dipakai di semua permukaan.

**Cirinya**
- Tiap bentuk adalah lembar kertas yang tepinya sedikit membulat, ditumpuk dari terang di belakang ke gelap di depan, atau sebaliknya untuk langit malam.
- Satu cahaya hangat dari kiri atas. Bayangannya jatuh lembut ke kanan bawah.
- Bendanya sederhana dan khas: jalan, bukit, mobil putih tanpa merek, payung, perisai, amplop, koin. Tidak ada orang berwajah.
- Tidak ada tulisan di dalam gambar, kecuali "Rp" di koin, pelat contoh, dan logo SurePath di kepala email. Tulisan harus bisa diterjemahkan dan dibaca pembaca layar.

**Dibuat dari kode, bukan dari stok.** Semua adegan dirender Blender dari `scripts/art/kertas/kertas.py` dan turunannya, jadi bahan dan cahayanya sama. Daftar pembuatnya di §13.2.

**Kertas di antarmuka**
- Kartu putih dengan garis rambut dan bayangan berlapis, bukan kotak berborder tebal.
- Panel aksi di Meja kerja berdiri di atas dua lembar hijau (`--mj-lembar-1`, `--mj-lembar-2`).
- Kepala bukit hanya di layar utama. Layar lain memakai bar biasa.

**Di balik lembar dan dialog.** Beri lapisan latarnya kelas `sp-scrim`. Hasilnya terang dan hanya diburamkan: Apps Mitra `rgb(250 250 250 / .58)` dengan kabur 10 px, Meja kerja putih 50% dengan kabur 9 px. Tidak pernah hitam di mode terang. Kabur paling tinggi 12 px, karena HP kelas menengah tersendat di atas itu.

**Kaca.** Hanya untuk bar atas dan dock yang mengambang (`--spc-glass` putih 78%, `--spc-glass-strong` putih 90%, kabur 24 px). Selalu ada cadangan padat untuk `prefers-reduced-transparency`. Gaya kaca es di §17 tidak dipakai untuk layar baru.

## 4. Tipografi

| Keluarga | Dipakai untuk |
|---|---|
| **Inter** | Semua teks antarmuka, angka tabel, formulir |
| **Sora** 700 | Judul besar dan angka utama: kepala layar Apps Mitra, judul Meja kerja, website, layar masuk |
| **JetBrains Mono** | Nomor polis, nomor order, pelat, kode |

Ketiganya disimpan sendiri di `/fonts/` (lisensi OFL) dan dimuat dari sana di website, Apps Mitra, B2B, dan asuransi. Cangkang Admin masih mengambilnya dari Google Fonts (utang, `design.md` §15). Jangan menambah keluarga huruf keempat.

| Permukaan | Skala |
|---|---|
| Apps Mitra | 28/34 angka utama · 20/26 judul layar · 16/22 judul kartu · 14/20 isi · 12/16 keterangan |
| Meja kerja | Judul Sora · isi 15/1,45 · keterangan 13 · tombol 15/600 |
| Website | h1 38 sampai 68 px · h2 28 sampai 44 px · pembuka 17 sampai 20 px · isi 16/1,65 · keterangan 14 |
| Dasar `--spc-*` | 36/40 · 30/36 · 24/30 · 20/26 · 17/24 · 15/22 · 13/18 · 11/14 |

- Batas bawah **11 px** (`text-2xs`), dan teks 12 px ke bawah berat minimal 500.
- Angka uang memakai angka tabular (`ag-num` atau `tabular-nums`), bukan huruf mono.
- Huruf kalimat di mana-mana. Tidak ada label HURUF BESAR SEMUA.
- Aturan rinci dan contohnya di §16.3.

## 5. Ruang, sudut, bayangan

- **Ruang:** 8 di dalam kelompok, 16 di dalam kartu dan tepi layar HP, 24 antarbagian (§16.5). Langkah 4, 12, 20, 32, dan 40 tersedia untuk bagian yang memang rapat atau lapang.
- **Website** lebih lapang: 72 px antarbagian di HP, 112 px di komputer, lebar isi paling besar 1160 px.

| Bentuk | Apps Mitra | Meja kerja | Website |
|---|---|---|---|
| Tombol | 12 | 14, kecil 12 | 14, kecil 12 |
| Kartu | 16 sampai 22 | 20 sampai 22 | 24 |
| Lembar bawah | 28 | 24 sampai 26 | |
| Keping dan lencana | penuh | penuh | penuh |

- Sudut dalam = sudut luar dikurangi padding, minimal 8 (§16.1).
- **Bayangan tiga tingkat**: `e1` kartu, `e2` yang melayang, `e3` lembar. Pakai tokennya (`--agk-e1` sampai `-e3`, `--mj-e1`, `--mj-e2`, `--sk-shadow-1` sampai `-3`). Jangan menulis `box-shadow` baru di layar.
- **Garis** 0,5 sampai 1 px. Di daftar, garisnya menjorok mengikuti teks.

## 6. Gerak

| Kejadian | Gerak | Lama |
|---|---|---|
| Ditekan | Skala 0,96 sampai 0,97 | 90 ms turun |
| Dilepas | Kembali dengan pegas `cubic-bezier(.34, 1.4, .64, 1)`; website `cubic-bezier(.22, 1, .36, 1)` | 320 sampai 420 ms |
| Lembar dan dialog | Naik dari tombolnya, keluar `cubic-bezier(.22, 1, .36, 1)` | 200 sampai 320 ms |
| Daftar masuk | Berurutan 25 sampai 45 ms per baris, berhenti di baris ke-8 | paling lama 240 ms |
| Pindah halaman website | View Transitions, navigasi diam di tempat | 260 ms |
| Memuat | Kilau lewat di atas kerangka | 1,5 detik |

- Tombol tidak diberi `transition-all`. `linear` hanya untuk pemutar.
- Gerak tanpa henti hanya di kepala Beranda mitra dan di game, dan berhenti saat tidak terlihat.
- Navigasi bawah memakai `useAutoHideNav` dan `.nav-autohide`: menyingkir setelah gulir turun 28 px, kembali saat naik 10 px, dan tidak menyingkir saat kolom isian aktif. Jangan membuat logika gulir sendiri.
- `prefers-reduced-motion` mematikan semua gerak kecuali perubahan warna dan opacity.

## 7. Ikonografi

Tiga keluarga, masing-masing punya tempatnya.

| Keluarga | Komponen | Dipakai untuk |
|---|---|---|
| **Kertas** | `PaperIcon`, `ikonKertas()` di portal, `PaperIkon` di website | Menu, ubin fitur, produk, keadaan kosong |
| **Kristal** | `KristalIcon`, `KristalTile`, `ModuleIcon` (§17.3) | Ikon garis di bar dan cadangan bila ikon kertas tidak ada |
| **Lucide** | `lucide-react`, garis 1,75 | Kontrol polos: panah, tutup, cari, salin |

- Urutan yang menang: gambar yang diunggah Admin, lalu ikon kertas, lalu ikon garis.
- Ikon kertas terdiri dari empat lembar: terang, tengah, gelap, dan aksen putih atau emas. Nadanya: Hutan, Surya, Bata, Jade, Ungu, Langit. Lembarnya sudah berwarna, jadi jangan ditaruh di atas kapsul berwarna.
- Geraknya hanya saat disentuh (`agent-icons.css`), dan tidak berulang sendiri.
- Ikon baru digambar di grid 32 untuk kertas atau grid 24 untuk garis, lalu dilihat di ukuran 16, 24, dan 48 px sebelum digabung.
- Ikon tanpa teks wajib punya `aria-label`. Tidak ada emoji di antarmuka.

## 8. Komponen inti

Pakai yang sudah ada. Menyalin komponen bersama ke portal lain dengan nama baru tidak diterima saat review.

| Kebutuhan | Bersama (`components/ui`) | Apps Mitra (`components/agent/ui`) | Meja kerja (`components/shared/meja`) |
|---|---|---|---|
| Tombol | `Button`, `IconButton` | `AgButton`, kelas `ag-press` | `Tombol` (`utama`, `bahaya`, `polos`) |
| Lembar | `OverlayPortal` | `AgBottomSheet` | `Lembar` |
| Kepastian | `ConfirmDialog` | `AgBottomSheet` | Langkah kepastian di panel yang sama |
| Daftar | | `AgRow`, `AgSection` | `Grup`, `Baris`, `Meja` |
| Tab dan keping | `UnderlineTabs` | `AgSegmentedTabs`, `AgChip` | `SaringKeping` |
| Angka | | `AgAmount`, `AgCountUp` | `AngkaRingkas` |
| Kosong | `EmptyState` | `AgEmpty` | `Kosong` |
| Gagal | `EmptyState` dengan pose `oops` | `AgLoadError` | `GagalSegar`, `Galat` |
| Memuat | `Skeleton` | `AgHomeSkeleton`, `AgScreenSkeleton`, dan lainnya | `Kerangka`, `.mj-skel` |
| Rangka layar | | `AgTopBar`, `AgDock`, `useFocusBar` | `PortalFrame`, `Halaman` |

**Ukuran tombol**: minimal 44 px untuk disentuh, 48 px untuk aksi utama di HP, 52 px di website. Label satu baris, paling banyak tiga kata, dimulai dengan kata kerja.

**Pop-up bergaya iklan** (`components/shared/iklan/`, `src/styles/popup-iklan.css`, aturannya di `services/popupIklan.ts`, v2.110.0). Satu kartu di tengah: adegan kertas yang bergerak, satu kalimat, satu tombol. Di laptop adegan dan kalimatnya berdampingan.
- Menutup sendiri dengan hitungan yang terlihat di tombol tutup, dan selalu bisa ditutup lebih dulu lewat tombol, area luar, atau Escape. Hitungan berhenti selagi disorot, ditahan, atau dijalankan dengan papan ketik.
- Paling banyak satu setiap kali situs atau aplikasi dibuka, tidak berulang ke orang yang sama, dan punya tanggal berhenti bila isinya musiman. Ajakan pasang mengalah dulu.
- Tidak di layar masuk, PIN, isian, beli, atau pembayaran, dan tidak menumpuk di atas lembar lain.
- Gambarnya diunduh setelah layar tenang, di bawah 200 KB per adegan.
- Ajakan main (`AdeganGame.tsx`, `popup-game.css`, v2.111.0) memakai gambar game yang sudah ada. Jumlah ubin di lantai dan angka di kalimatnya mengikuti `AGENT_GAMES`; tesnya gagal bila game ditambah tanpa memperbarui keduanya. Tidak menjanjikan hadiah.

### 8.1 Keadaan yang wajib ada

Setiap layar yang memuat data punya semuanya, dalam urutan ini:

1. **Memuat**: kerangka berbentuk layar aslinya. Bukan pemutar di tengah layar kosong.
2. **Gagal**: apa yang gagal, tombol coba lagi, dan data terakhir tetap tampil dengan jamnya bila ada.
3. **Kosong**: satu gambar, satu kalimat tentang apa yang akan muncul di sini, paling banyak satu tombol.
4. **Berisi**.
5. **Berhasil**: apa yang terjadi, siapa yang diberi tahu, dan tugas berikutnya.
6. **Tidak punya akses**: katakan terus terang dan beri jalan kembali.

### 8.2 Formulir

- Label selalu terlihat di atas kolom. Contoh isian bukan pengganti label.
- Pesan salah muncul di bawah kolomnya setelah kolom itu ditinggalkan, bukan selagi mengetik, dan menyebut cara memperbaikinya.
- Kolom isian minimal 16 px di HP supaya layar tidak membesar sendiri.
- Isian tidak hilang saat gagal terkirim atau lembarnya tertutup.
- Foto dan kamera didahulukan daripada mengetik: STNK dibaca dulu, orangnya tinggal memeriksa.
- Kotak persetujuan tidak pernah tercentang dari awal.

## 9. Pathy

Pathy punya dua wujud, dan tidak ditukar:

- **Maskot**: perisai hijau dengan tunas dua daun, untuk sambutan, keadaan kosong, dan email tertentu (§13.1).
- **Orb "Leaf"**: lingkaran bergradien hijau logo (`PathyOrb`), tanda asisten AI. Berputar pelan saat berpikir, dan hanya dipakai di permukaan Pathy.

**Layar pembukanya informatif.** Pengguna tidak perlu mengetik untuk mulai: ada sapaan dan tanggal, angka dari datanya sendiri, hal yang perlu perhatian dengan satu tombol per baris, lalu beberapa kartu aksi. Kalau tidak ada yang mendesak, tampil "Semua beres". Hanya hitungan dan tanggal; angka uang tetap di Dompet.

**Percakapan.** Pesan pengguna di gelembung hijau hutan rata kanan. Jawaban Pathy berupa teks biasa yang diawali orb kecil. Hasil terstruktur tampil sebagai kartu putih.

**Tempatnya.** Di Apps Mitra, Pathy ada di bar atas, bukan tombol mengambang. Pathy menjelaskan dan menyiapkan; keputusan tetap di tangan asuransi, dan layar mengatakan itu.

## 10. Aksesibilitas

- Kontras teks minimal 4,5:1, dan 3:1 untuk teks besar dan komponen. Teks putih di atas foto selalu punya lapisan gelap di belakangnya. Warna langit baru di kepala bukit ditambahkan ke uji `agentBukit`.
- Target sentuh minimal 44 x 44 px, dengan jarak 8 px antartombol.
- Cincin fokus selalu terlihat. `styles.css` memasangnya kembali bila ada yang menghapusnya.
- Semua yang bisa dipilih adalah `button` atau `a`. Tab, daftar, dan lembar bisa dijalankan dengan papan ketik, dan fokus kembali ke tombol asal saat lembar ditutup.
- Gambar yang bermakna punya `alt`. Gambar hiasan `alt=""`.
- Hormati `prefers-reduced-motion` dan `prefers-reduced-transparency`.
- Layar aplikasi dikunci dari cubit-perbesar atas permintaan pemilik (`APP_PATHS` di `services/appViewport.ts`). Website publik tetap bisa diperbesar. Karena itu teks aplikasi tidak boleh kecil sejak awal.

## 11. Keputusan pemilik

Yang tertulis di sini mengalahkan tips, selera, dan skill desain mana pun. Tambahkan baris baru di atas, jangan menghapus yang lama.

| Tanggal | Keputusan |
|---|---|
| 31 Des 2026 | Pengajuan dimulai dari satu pintu, di Portal B2B dan di Apps Mitra |
| 31 Des 2026 | Ucapan Tahun Baru dan ajakan main game tampil sebagai pop-up bergaya iklan: bergerak, menutup sendiri, dan bisa ditutup manual. Ucapan di website dan aplikasi, game hanya di aplikasi |
| 31 Des 2026 | Layar masuk memakai foto asli yang interaktif. Tiap portal punya layarnya sendiri, dan yang untuk laptop dirancang untuk laptop |
| 31 Des 2026 | Semua email memakai desain kartu menurut jenis kabarnya, dan desainnya tersimpan untuk email berikutnya |
| 30 Des 2026 | Portal nasabah ditutup sementara |
| 30 Des 2026 | Website menawarkan pemasangan aplikasi dengan jelas di HP |
| 30 Des 2026 | Subjek email pengajuan menyebut nama tertanggung, pelat, dan nomor order. Nomor KTP dan NPWP tidak pernah ada di subjek |
| 26 Des 2026 | Gambar promosi memakai foto asli berlisensi bebas, bukan aset buatan sendiri, tanpa merek mobil |
| 26 Des 2026 | Semua layar aplikasi tidak bisa dicubit-perbesar |
| 25 Des 2026 | Dashboard B2B dan asuransi memakai "A. Meja kerja", lalu Admin mengikuti |
| 25 Des 2026 | Nama dan pencapaian mitra lain tersamar di Peringkat |
| 24 Des 2026 | "A, kertas berlapis". Latar bersih tanpa kehijauan. Latar di balik lembar terang dan hanya diburamkan. Bayangan lembut, tekan yang terasa, kerangka muat |
| 24 Des 2026 | Website ditata ulang: ikon ilustratif, kartu yang rapi, tidak tampak generik, cepat |
| 23 Des 2026 | Satu keluarga ikon buatan sendiri di semua portal (Kristal) |
| 12 Des 2026 | Aturan polish §12 berlaku untuk semua aplikasi |
| 10 Des 2026 | Logo tetap. Tanpa biru. Latar putih. Warna diambil dari logo. Pathy informatif tanpa harus mengetik |

**Usulan yang belum disetujui:** versi website yang lebih berwarna (PR #606) dan kartu ucapan untuk mitra kerja perusahaan (PR #631). Jangan memakai warnanya sebagai acuan.

## 12. Aturan polish (wajib sebelum rilis)

Sumber: tips UI yang pemilik kirim 12 Des 2026, diadaptasi ke SurePath. Bila tips bertentangan dengan keputusan pemilik (§11), **keputusan pemilik yang menang**. Kolom "Dijaga oleh" menunjukkan di mana aturan ditegakkan otomatis; sisanya dicek manual memakai daftar di §12.3.

### 12.1 Aturan

| # | Aturan | Di SurePath | Dijaga oleh |
|---|---|---|---|
| 1 | Bayangan lembut dan menyebar | Dua lapis: dekat sangat tipis + jauh lebar dengan spread negatif. Warna `rgb(28 28 28 / ≤0.22)`, bukan hitam pekat. Skala `shadow-sm…2xl` sudah dilunakkan di config. | `tailwind.config.cjs`, guard `heavy-shadow` |
| 2 | Radius dalam = radius luar − padding, minimal 8 | Kartu 20 dengan padding 8 → elemen di dalamnya 12. Kartu 20 dengan padding 16 → 8. Jangan radius sama di dalam dan di luar. | review |
| 3 | Tidak ada warna murni; abu-abu ditint | Abu-abu ditint ke **charcoal logo** (netral, `#404040` = `neutral-700`), **bukan** ke biru. Tidak ada `#000`, `#00F`, `#0F0`. `slate/gray/zinc` dialihkan ke `neutral`. | config, guard `blue` |
| 4 | Ikon dari keluarga kita | Kertas untuk menu dan ubin, Kristal untuk ikon garis, Lucide hanya untuk kontrol polos (lihat §7). **Tidak ada emoji di UI.** Emoji hanya boleh di isi pesan WhatsApp/teks yang dikirim pengguna. | guard `emoji` (ratchet) |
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
| `blue-*`, `sky-*`, `cyan-*`, `sp-blue-*` | `jade-*` (hijau-toska) | Tanpa biru (§11). Info/status netral memakai jade. |
| `indigo-*`, `violet-*` | `plum-*` | Kategori grafik tetap terbedakan tanpa biru. |
| `slate-*`, `gray-*`, `zinc-*` | `neutral-*` | Abu-abu kebiruan → abu netral sesuai charcoal logo. |
| `--ds-primary` `#00C16A` | `#187038` (hijau hutan logo) | `#00C16A` tidak ada di logo; teks putih kini kontras 6.4:1. |
| `--ds-surface-2` `#F3FAF6`, border `#E0EEE5` | `#F6F6F6`, `#E8E8E8` | Latar putih tanpa nuansa hijau (§11). |
| Dark mode `#1A1D29` dkk. | `#141414 / #1C1C1C / #262626` | Gelap netral, tidak kebiruan. |

Kode **baru** memakai nama aslinya (`jade-600`, `neutral-500`), bukan nama lama yang dialihkan. Guard `blue` menolak bertambahnya pemakaian nama lama.

### 12.3 Daftar cek sebelum PR UI

1. `npm run lint` lolos (termasuk `check-design-polish`).
2. Buka layar yang diubah di 360px dan 1280px (portal juga di 860px): tidak ada scroll samping, tombol satu baris, teks ≥ 11px. Bila layarnya punya mode gelap, lihat keduanya.
3. Tab dari atas ke bawah: cincin fokus terlihat di setiap elemen.
4. Angka uang pakai `formatIDR`, kode pakai `font-mono`.
5. Keadaan memuat, gagal, kosong, dan berhasil ada semuanya (§8.1). Kosong memakai `EmptyState`, `AgEmpty`, atau `Kosong` menurut portalnya, bukan teks polos.
6. Tidak ada emoji, tidak ada biru, tidak ada hex baru di komponen.
7. Tombol: tekan, fokus, memuat dan nonaktif terasa sesuai §14 (coba dengan mouse dan keyboard).
8. Data yang ditampilkan menu itu lolos aturan keamanan `docs/SECURITY_POLICY.md` §0 (hanya kolom yang perlu, milik pemanggil).
9. Kalimatnya sudah dibaca ulang dengan §26.
10. Panduan ini ikut berubah di PR yang sama (§27).

## 13. Maskot, ilustrasi, foto, dan aset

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
3. Apps Mitra dan Meja kerja memakai adegan atau ikon kertas untuk keadaan kosong, bukan maskot. Maskot dipakai di tabel Admin yang lama, sambutan, dan email.
4. Jangan menambah pose dengan menggambar manual di komponen. Tambah pose di generator (13.3), lalu daftarkan di `MASCOT_POSES`.

### 13.2 Ilustrasi kertas dan pembuatnya

| Set | Lokasi | Pembuat |
|---|---|---|
| Adegan pengenalan dan layar kosong | `/art/kertas/` | `scripts/art/kertas/kertas.py` |
| Kepala bukit, matahari, bulan, koin, lencana | `/art/bukit/` | `scripts/art/kertas/bukit.py` |
| Jalan yang bergerak di kepala Beranda | `/art/melaju/` | `scripts/art/kertas/melaju.py` |
| Ikon kertas untuk website | `/art/situs/ikon-*` | `scripts/art/kertas/situs.py`, lalu `ikon_webp.py` |
| Kepala email | `/email/kartu-*` | `scripts/art/email/adegan.py` |
| Game | `/art/game/` | `scripts/art/game/*.py` |
| Maskot dan hero lama | `/art/mascot/`, `/art/brand/` | `scripts/art/build-brand-art.mjs` |
| Set SVG lama Apps Mitra | `/art/agent/`, `/art/terrace-pattern.svg` | `scripts/art/build-agent-art.mjs` |

- Adegan baru memakai bahan, cahaya, dan mobil dari `kertas.py`. Jangan mencampur gaya lain.
- Satu gambar per layar, dan warnanya menyatu dengan kanvas di belakangnya.
- Ukuran: gambar kepala layar dan benda di bawah 20 KB, sampul game di bawah 26 KB. Gambar di bawah lipatan dimuat belakangan.
- Berkas gambar disimpan browser setahun. Gambar yang berubah mendapat nama baru, tidak menimpa yang lama.

### 13.3 Membuat atau mengubah aset

```bash
node scripts/art/build-brand-art.mjs               # maskot Pathy dan hero lama
python scripts/art/kertas/kertas.py stnk pre       # satu adegan, pratinjau cepat
python scripts/art/kertas/kertas.py                # semua adegan, kualitas akhir
```

Skrip Python memerlukan Blender sebagai modul (`bpy`) dan dijalankan di luar CI; petunjuknya ada di awal tiap berkas. Yang diubah skripnya, bukan gambar jadinya. Logo perusahaan asuransi di `public/insurer-logos/` milik mereka: warnanya tidak diubah, dan tidak dibuat tiruannya.

### 13.4 Foto

Foto dipakai di layar masuk, Promosi di Apps Mitra, poster yang dibagikan mitra, dan sampul penawaran. Website memakai video di dalam bingkai kertas (§22). Tempat lain memakai ilustrasi kertas.

1. Foto sungguhan berlisensi bebas untuk komersial, bukan gambar buatan sendiri yang dibuat menyerupai foto.
2. Tanpa merek mobil, pelat asli, atau wajah yang bisa dikenali. Lambang dihapus, pelat diburamkan atau diganti tulisan SUREPATH.
3. Pilih foto yang bercerita: jalan, cahaya, cuaca, perjalanan. Bukan orang bersalaman atau tersenyum ke kamera.
4. Tulisan di atas foto selalu punya lapisan gelap di belakangnya.
5. Fotonya boleh diwarnai ulang agar menyatu dengan emas dan hijau tua kita, tetapi isinya tidak diubah menjadi kejadian yang tidak pernah ada.
6. WebP dalam dua ukuran. Foto layar masuk di bawah 130 KB.
7. Fotonya disimpan di repo, tidak diambil dari situs lain saat halaman dibuka. Sumber, nama pemotret, dan tanggalnya dicatat di `public/art/LICENSE.md` di PR yang sama.

### 13.5 Lisensi

Setiap aset di `public/art/` tercatat di `public/art/LICENSE.md`. Aset dari luar hanya boleh masuk kalau lisensinya bebas untuk penggunaan komersial dan dicatat di sana (nama, sumber, lisensi, tanggal). Tanpa catatan lisensi, aset tidak digabung.

## 14. Mikro interaksi tombol (v2.21.0)

Setiap tombol di semua apps memberi umpan balik yang tenang dan konsisten. Lapisan global ada di akhir `styles.css` (selector `:where(...)`, spesifisitas nol), jadi tombol polos langsung ikut tanpa kelas tambahan, dan kelas Tailwind di tombol tertentu tetap menang.

| Keadaan | Perilaku | Cara |
|---|---|---|
| Diam | Warna sesuai varian, radius dan bayangan lembut (§12) | `Button` dari `components/ui`, `AgButton`, atau `Tombol` (§8) |
| Hover (perangkat ber-mouse) | Warna sedikit lebih gelap atau tint, 180ms | `hover:bg-ds-green-dk` dan sejenisnya; tombol utama boleh `sp-btn-lift` untuk bayangan hijau lembut |
| Tekan | Skala 0.97, 90ms, tanpa ripple berwarna | Global lewat properti `scale`; tombol yang sudah punya `active:scale-*` memakai nilainya sendiri, tidak dobel |
| Fokus keyboard | Cincin fokus hijau, tidak pernah dihapus | Aturan `:focus-visible` global; jangan `outline-none` tanpa `focus-visible:ring-*` |
| Memuat | Spinner di dalam tombol, label tetap, tombol nonaktif, `aria-busy="true"`, kursor progress | `<Button loading>` |
| Berhasil | Ikon centang singkat atau label berubah sekitar 1,5 detik, lalu kembali; untuk hal penting tampilkan kabar (§8.1) | Tanpa emoji |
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

Aturan tetap berikut berlaku untuk seluruh layar, menu, dan prototipe SurePath. Nilai warnanya mengikuti token yang tayang di §2.

### 16.1 Lima Aturan UI Craft

1. **Bayangan lebih lembut (Softer shadows):** Gunakan bayangan tipis yang menyebar lembut lewat token (`--agk-e1`, `--mj-e1`, `--sk-shadow-2`), bukan noda gelap pekat (selalu jaga alpha ≤ `0.22`).
2. **Sudut serasi (Matching corners):** Radius elemen di dalam kartu selalu mengikuti rumus `innerRadius = max(8px, outerRadius - padding)`. Contoh: kartu `rounded-[24px]` dengan padding `12px` memakai elemen dalam `rounded-[12px]`; kartu `rounded-[20px]` dengan padding `8px` memakai `rounded-[12px]`.
3. **Tanpa warna murni (No pure colors):** Hindari `#000000` murni. Teks memakai tinta hampir hitam (`#171918`, `#4A4E4C`, `#666A68`) dan latar abu netral (`#F5F5F5`), tanpa rona hijau atau biru (§2, §11).
4. **Ikon dari keluarga kita (One icon set):** Menu, ubin dan fitur memakai ikon **kertas**, ikon garis memakai **Kristal** (§7, §17.3). `lucide-react` hanya untuk kontrol polos (chevron, tutup, cari, spinner, tema) dengan `strokeWidth={1.75}` / `2` dan ukuran seragam per konteks. Nol emoji di seluruh UI.
5. **Format angka rapi (Format your numbers):** Selalu pakai `tabular-nums`, pemisah ribuan (`id-ID` / `en-US`), dua angka desimal bila nominal pecahan ditampilkan, serta ukuran lebih kecil dan warna lebih tenang untuk prefix mata uang (`Rp`) dan angka desimal/sen (`,00`).

### 16.2 Lima Aturan Motion

1. **Jangan pernah pakai `linear` untuk gerak UI:** Selalu gunakan kurva ease-out dengan awal cepat dan berhenti halus: `cubic-bezier(0.22, 1, 0.36, 1)` (hanya spinner putar yang boleh `linear`).
2. **Jangan jatuhkan semua item sekaligus (Staggered lists):** Daftar kartu, baris riwayat, dan menu item masuk berurutan dengan jeda `25–45ms` per item (maksimal total stagger ~`240ms`) agar mata mengikuti hirarki secara alami.
3. **Tombol wajib punya sensasi tekan (Tactile press):** Saat ditekan, tombol menyusut ringan (`scale(0.97)`) lalu memantul halus kembali (`spring` / ease-out `180ms`).
4. **Durasi singkat (`200–300ms`):** Transisi halaman, sheet, popover, dan accordion berlangsung `200–300ms`, tidak pernah 1 detik penuh.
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
4. **Abu-abu untuk detail sekunder:** Metadata, tanggal, dan sublabel memakai abu-abu yang lebih ringan (`#666A68`: `--agc-ink-3`, `--mj-ink3`) namun tetap mudah dibaca (kontras ≥ 4.5:1).
5. **Rata kiri untuk paragraf (Align left):** Paragraf penjelasan, deskripsi kartu, dan catatan selalu `text-left`: hindari paragraf multi-baris `text-center` yang melelahkan dibaca (kecuali judul/ikon pendek 1 baris pada empty state atau splash).

### 16.4 Lima Aturan Dark Mode

1. **Hindari hitam murni (`#000000`):** Pakai abu-abu gelap netral (Apps Mitra `#121315`, Meja kerja `#121412`) agar lebih lembut dan kedalaman tetap terjaga.
2. **Elevasi lewat permukaan lebih terang:** Di mode gelap, bayangan hampir tak terlihat: semakin tinggi kartu/popover, semakin terang permukaannya (`#121412` → `#1C1F1D` → `#292D2A`).
3. **Lembutkan teks:** Gunakan off-white (`#F1F3F1`) untuk judul dan abu-abu lembut (`#C6CBC7`) untuk teks bacaan, bukan putih `#FFFFFF` menyilaukan.
4. **Desaturasi warna brand:** Kurangi saturasi hijau/aksen di permukaan gelap agar tidak bergetar di mata.
5. **Verifikasi kontras:** Minimal `4.5:1` untuk teks isi dan `3:1` untuk teks besar / komponen UI.
6. **Admin selalu terang, website dirancang untuk terang.** Admin memaksa mode terang selama terbuka dan mengembalikan pilihan pengguna saat ditutup. Satu-satunya pemilik tema adalah `components/shared/theme.ts` (kunci `sp_dark_mode`).

### 16.5 Lima Aturan Spasi (Spacing)

1. **Satu skala spasi (`8, 16, 24`):** Utamakan `8px`, `16px`, dan `24px` (`gap-2`, `gap-4`, `gap-6`, `p-4`, `p-6`). Langkah lain dari §5 hanya bila benar-benar perlu; hindari angka acak seperti `13px`, `18px`, atau `22px`.
2. **Kelompokkan elemen (Proximity):** Jarak `8px` di dalam satu kelompok elemen terkait, dan `24px` antar kelompok/seksi yang berbeda.
3. **Satu garis margin:** Seluruh elemen pada layar mulai di garis kiri yang sama (`px-4` / `16px` di seluler) agar mata memindai lurus tanpa zig-zag.
4. **Padding seragam di kartu:** Ruang dalam kartu sama di keempat sisinya (`p-4` / `16px` atau `p-6` / `24px`).
5. **Ruang untuk ibu jari (Thumb room):** Tombol aksi utama minimal setinggi `48px` (`min-h-[48px]`) dengan jarak minimal `8px` (`gap-2`) antar tombol bersebelahan.

### 16.6 Tata Letak Responsif (Mobile, Tablet, Web)

1. **Mobile:** 4 kolom, margin tepi `16px`, satu fokus tugas per layar, navigasi utama di bagian bawah (bottom dock) dalam jangkauan ibu jari.
2. **Tablet:** Jangan sekadar meregangkan tampilan ponsel: gunakan grid 8 kolom, tampilkan daftar dan detail berdampingan (Meja kerja melakukannya mulai lebar wadah 860px), dan pindahkan navigasi ke side rail.
3. **Web (Desktop):** Grid 12 kolom, sidebar penuh, dan batasi lebar maksimum konten (`max-w-6xl` / panjang baris bacaan tetap nyaman) agar teks tidak melebar tak terkendali.
4. **Breakpoint berbasis konten, bukan merek perangkat:** Geser lebar jendela: titik di mana tata letak mulai patah/sempit itulah breakpoint yang dipakai.

## 17. Kaca Es, ikon Kristal, stepper, dan kerangka (sebagian sudah digantikan)

Kaca es (v2.57.0, 23 Des 2026) pernah menjadi gaya portal B2B dan asuransi. Sejak v2.86.0 kedua portal memakai Meja kerja (§18). **Jangan memakai kaca es untuk layar baru.** Yang masih dipakai dari bab ini: ikon Kristal, stepper, dan kerangka formulir.

Sumber: `src/styles/sp-icy-glass.css` (kelas `.icy-*`) dan `components/shared/glass/`. Kelas `sp-icy-glass` masih menempel di akar `B2BPortal` dan `InsurerPortal` untuk formulir lama; di dalam `.mj` tokennya menjadi kertas putih polos.

### 17.1 Latar es (`IcyBackdrop`)
Tidak dipasang lagi di rangka portal. Dibiarkan sampai formulir lama selesai dipindah.

### 17.2 Kaca
Kolom isian selalu putih pekat, juga di dalam panel kaca. Jangan memakai `filter` di animasi wadah: `filter` dan opacity di bawah 1 yang menetap pada leluhur memutus `backdrop-filter` di dalamnya. Tanpa dukungan `backdrop-filter`, kacanya menjadi permukaan padat.

### 17.3 Ikon Kristal (`GlassIcons`, `KristalIcon`)
- Digambar sendiri di grid 24, garis 1.75, ujung membulat, satu bidang faset `currentColor` 14%. Satu warna, mengikuti teks. Tanda tangan props sama dengan Lucide, jadi bisa langsung menggantikannya.
- `KRISTAL_BY_ID` memetakan setiap ID Icon Manager dan id menu Admin ke satu gambar menurut arti. Dua tampilan: `KristalIcon` (garis) dan `KristalTile` (ubin hijau logo).
- Sejak v2.80.0 (Apps Mitra) dan v2.86.0 (portal), menu dan ubin memakai ikon kertas (§7). Kristal tetap dipakai untuk ikon garis di bar dan tab, dan sebagai cadangan.
- Gerak hover: ikon membesar 8% dan fasetnya berkilau sekali, mati dengan `prefers-reduced-motion`. Sumber dan lisensi rujukan di `docs/ICON_SYSTEM_AUDIT.md`.
- Ikon baru masuk ke `GLASS_ICONS` (dibuat dengan `make()`), dipetakan di `KRISTAL_BY_ID` bila mewakili ID Icon Manager, dan diuji di `services/__tests__/icyGlassPortals.test.tsx` dan `services/__tests__/kristalIcons.test.tsx`.

### 17.4 Stepper (`GlassStepper`)
- `<ol>` dengan `aria-current="step"`; selesai = centang, aktif = lingkaran hijau, berhenti = silang merah dan teks. Langkah selesai bisa dipilih untuk kembali, langkah depan tidak bisa dilompati.
- Di ponsel labelnya diganti satu baris "Langkah N dari M · nama".
- Dipakai di formulir B2B: banyak kendaraan, minta penawaran, dan satu kendaraan (`StepFlowShell appearance="glass"`). Layar baru di Meja kerja memakai `.mj-jalur--form`; Apps Mitra memakai `steps` di `useFocusBar`.

### 17.5 Kerangka (`GlassSkeleton`)
Bentuknya mengikuti isi asli, satu `role="status"` per kerangka dengan teks "Memuat …", dan bentuknya `aria-hidden`. Meja kerja memakai `Kerangka` dan `.mj-skel`.

### 17.6 Transisi
Ganti halaman: opacity, geser 10 sampai 12px, dan skala 0.995 ke 1, 260ms. Ganti langkah: geser 18px sesuai arah, 260ms. Dengan `prefers-reduced-motion` tinggal opacity.

## 18. Meja kerja: Portal B2B, Portal Asuransi, dan Admin (v2.86.0)

**Keputusan pemilik (25 Des 2026):** "A. Meja kerja", sejalan dengan gaya kertas berlapis Apps Mitra. Menggantikan latar es dan sidebar kaca di §17.

**Yang sama di ketiga dashboard:** rangka, daftar dan berkas, satu aksi utama per panel, ikon kertas di menu, dan token `--mj-*`. **Yang boleh berbeda:** isi menu, angka di kepala bukit, dan pihak yang disebut "Anda". Admin selalu terang; B2B dan asuransi punya mode gelap.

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

- **Satu pintu untuk membuat** (v2.113.0): Portal B2B punya satu menu "Buat pengajuan" (`B2BBuat.tsx`). Pilihannya menyebut apa yang dilindungi, bukan nama formulirnya, dan tiap baris satu tombol. Formulir baru ditambah di `PILIHAN_BUAT` (`components/b2b/menuB2B.ts`), bukan sebagai baris menu.
- **Rel menu paling banyak sepuluh baris.** Halaman yang serumpun berbagi satu baris dan berpindah lewat pemilih di kepala halaman (`.mj-serumpun--tetap`): Order, Permintaan, dan Penawaran di Riwayat; Klaim saya dan Bengkel rekanan di Klaim; Profil dan Riwayat aktivitas di Profil. Semuanya tetap beralamat sendiri dan tetap muncul di pencarian.
- **Isian yang belum dikirim disimpan** 7 hari di perangkat (`services/b2bOrderDraft.ts`), hanya kendaraan dan perlindungannya. Nama, kontak, nomor polisi, nomor rangka, dan foto tidak pernah ditulis ke perangkat.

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

### 18.7 Jejak aktivitas (v2.108.0)
- Satu layar untuk menelusuri email, pengajuan, uang, akses, dan pengaturan: `components/admin/meja/JejakAdmin.tsx`. Berkas order membukanya lewat tombol "Lihat jejak lengkap" di tab Riwayat.
- Setiap baris adalah kalimat: siapa, melakukan apa, pada berkas mana, dan kapan. Kalimatnya disusun di satu tempat, `services/jejak.ts`; kejadian baru ditambah di sana.
- Pelaku otomatis disebut "Sistem", bukan nama fungsi. Data rahasia tidak pernah tampil, juga tidak sebagai bintang. Layar ini hanya membaca, tanpa tombol ubah atau hapus. Isi dan aturannya di [`JEJAK.md`](JEJAK.md).

## 19. Apps Mitra (`/agapps`)

**Tayang.** Bab rinci: [`design/AGENT_APP_STANDARD.md`](design/AGENT_APP_STANDARD.md). Baca §0.0 sampai §0.0.14 di sana sebelum mengubah layar di `components/agent/`. Yang di bawah ini ringkasannya.

| Bagian | Wujudnya | Sumber |
|---|---|---|
| Latar | Kanvas `#F5F5F5`, kartu putih, tanpa kehijauan | `agent-clean.css` |
| Kepala bukit | Hanya Beranda, Dompet, Komisi, dan Profil. Satu angka atau nama besar di langit hijau tua | `ui/BukitHero.tsx`, `AgHeroScene` |
| Bar bawah | Punggung bukit yang naik di bawah menu aktif. Lima menu: Beranda, Polis, Jual, Dompet, Profil. Jual adalah matahari emas, satu-satunya pintu menjual: kamera STNK dulu, lalu Hitung cepat, Penawaran PDF, dan Kalkulator di bawahnya (`PintuJual.tsx`, v2.113.0) | `AgDock`, `ui/DockHills.tsx`, `agent-nav.css` |
| Bar atas | Pathy, notifikasi, akun. Di alur jual berganti menjadi judul, langkah, dan tombol kembali | `AgTopBar`, `useFocusBar` |
| Daftar Polis | Tiga kelompok menurut giliran: Giliran Anda, Menunggu pihak lain, Selesai. Satu baris berisi nama, plat, premi, dan satu kata kerja atau keadaan. Tagihan yang belum dibayar satu kartu di atas (v2.114.0) | `services/giliranOrder.ts`, `AgentOrderStatus.tsx`, `.agb-polis__*` |
| Kartu Foto STNK | Hijau mengilap, seluruh bingkainya tombol kamera. Pengecualian yang disengaja | `StnkScanHero` |
| Kartu premi | Ringkasan penawaran: angka di langit hijau, bukit kertas, lalu lembar putih berisi rincian dan kolom diskon. Tidak ada kotak hitam (keputusan pemilik 31 Des 2026) | `ui/QuotePremiumCard.tsx` |
| Promosi | Foto asli dengan lapisan gelap di balik tulisannya | `AgentPromoBanner.tsx`, `services/promoPoster.ts` |
| Game | Satu ikon di menu Beranda, kertas yang sama, tanpa hadiah uang | `components/agent/game/` |

**Yang khas di sini**
- Hari ini dulu: hal yang butuh tindakan muncul sebelum fitur umum, masing-masing satu tombol.
- Beranda tidak menawarkan jalan kedua untuk menjual atau menghitung. Tiga aksi (Jual polis, Tarik, Komisi) dan satu Menu cepat berisi delapan fitur.
- Emas `#8A5C0C` hanya untuk uang yang menunggu. Komisi yang siap ditarik putih di langit.
- Peringkat tidak menampilkan nama, tier, atau nominal mitra lain.
- Klaim dan Polis selalu menjawab "giliran siapa". Daftar polis tidak memakai penyaring status, lencana, atau hitungan "H-30".
- Data diri diminta saat dipakai, bukan saat mendaftar.
- Mitra baru diarahkan panduan penunjuk di tombol yang sebenarnya: satu titik di Beranda, lima di alur beli, bisa dilewati dan diulang (rinci di §0.0.12 standar Apps Mitra).

**Urutan impor gayanya penting** (`AgentPortal.tsx`): `portal-modernization`, `agent-glass`, `nav-patterns`, `agent-terrace`, `agent-dna`, `agent-light`, `agent-clean`, `agent-bukit`, `agent-nav`, `agent-icons`. Yang belakangan menang. Gaya baru masuk ke `agent-bukit.css` atau berkas fiturnya sendiri, bukan ke berkas yang lebih awal. `agent-coach.css` (panduan penunjuk, v2.107.0) diimpor setelah `agent-glass` karena kelasnya hanya miliknya sendiri.

## 20. Operator dan aplikasi internal lain

**Operator sudah dilebur ke Admin.** Tidak ada aplikasi atau gaya Operator tersendiri. Peran `OPERATOR` membuka `/admin` dengan Meja kerja yang sama (§18.5) dan lima menu: Beranda, Order polis, Klaim, Prospek kontak, dan Daftar mitra. Alamat lama `/operatorapp` diteruskan ke `/admin`.

- **Operator tidak pernah menyentuh uang.** Tidak ada angka bisnis, pembayaran, penarikan, komisi, penerbitan polis, atau keputusan klaim. Order hanya sampai disetujui atau ditolak, klaim hanya sampai diperiksa lalu diteruskan ke Admin. Premi dan nilai klaim nasabah tetap terlihat, karena itu yang ia periksa.
- **Batasnya di server**, bukan di menu: `supabase/functions/_shared/operatorScope.ts` berisi daftar aksi yang boleh dan membuang kolom uang dari jawaban. Menu di `navigation.ts` hanya mengikutinya. Aksi baru tertutup untuk Operator sampai ditambahkan di sana.
- Yang di tangan Admin tetap terlihat sebagai "Menunggu Admin", dengan satu kalimat siapa yang mengerjakannya. Giliran `admin` hanya ada di sisi Operator (`untukOperator` di `services/berkasAdmin.ts`).
- Layar yang berbeda untuk Operator memakai `useOperator()` di `PanelAdmin.tsx`. Jangan membuat menu atau halaman kedua untuk pekerjaan yang sama.
- **Foto verifikasi mitra** (KTP, selfie, buku tabungan) diperiksa di `FotoVerifikasi.tsx`, di berkas mitra dan di Daftar mitra, oleh Admin maupun Operator.

**CRM pemasaran (`/marketingapp`) dan aplikasi penagihan (`/wacrm`)** memakai token dasar. Belum ada desain khusus.

**Halaman untuk klien** (`/q/:kode`, `/sppa/:token`, `/polis/:token`, `/payment/*`): putih, logo lengkap di atas, satu kolom, satu tombol. Orang membukanya dari WhatsApp di HP, jadi tidak ada menu, ajakan memasang, atau hiasan.

**Tanda air** (`ScreenWatermark`) ada di Portal Asuransi dan Admin supaya tangkapan layar bisa ditelusuri. Jangan dilepas demi kebersihan tampilan.

## 21. Layar masuk

Satu aturan untuk semua: **satu gambar yang bercerita tentang pekerjaan orang yang masuk, satu kalimat, satu formulir.** Tiap portal punya layarnya sendiri dan tidak saling meniru.

**Sama di semua portal**
- Aturan masuk, kode email, dan atur ulang kata sandi tidak diubah oleh desain. Layar hanya kulitnya.
- Formulirnya kertas putih dengan label di atas kolom. Tombol utama hijau hutan. Admin satu-satunya yang gelap (§21.4).
- Pesan salah berupa kalimat di dekat formulir. Animasi hanya hiasan dan tidak pernah menjadi satu-satunya tanda.
- Tanpa daftar fitur, lencana, dan slogan. Orang datang untuk masuk.
- Foto mengikuti §13.4, dan gerak berhenti dengan `prefers-reduced-motion`.
- Bekerja dengan papan ketik: fokus di kolom pertama, Enter mengirim.

### 21.1 Apps Mitra: "Jalan senja" (tayang, v2.102.0)

Foto mobil di jalan pegunungan saat matahari terbenam memenuhi layar HP. Saat dibuka, cahaya hijau berjalan di pagar jalan sampai lampu mobilnya menyala. Menekan Masuk membuat lampunya berkedip, kameranya mendekat, dan formulirnya naik sebagai lembar putih di atas foto yang sama. Kata sandi yang ditolak menyalakan lampu hazard, bersama pesannya. Malam hari fotonya menggelap. Laptop melihat fotonya sepenuh layar dengan kartu formulir di sampingnya.

Berkas: `AgentCover.tsx`, `auth/PartnerStage.tsx`, `auth/PartnerShell.tsx`, `agent-foto.css`, `agent-auth.css`. Aturan rinci di AGENT_APP_STANDARD §0.0.11.

### 21.2 Portal B2B: "Armada" (tayang, v2.106.0)

**Fotonya:** lahan parkir dari udara, aspal arang, 119 kendaraan putih dan hitam, empat van hijau SurePath. Orang yang masuk mengurus banyak kendaraan sekaligus.

- **Laptop:** foto sepenuh layar. Merek, satu kalimat, dan kartu putih berdiri di petak parkir yang kosong di kanan. Cat garis parkir memudar di belakang tulisan.
- **HP:** foto menjadi pita di atas, formulirnya lembar putih di bawahnya. Tablet tegak: pita setengah layar.
- **Gerak:** gelombang garis hijau lewat sekali saat dibuka. Menyorot mobil menampilkan "Unit 88", menekannya menandai mobil itu dan mengirim gelombang dari sana. Menunggu server: gelombang berulang. Ditolak: garis kuning berkedip dua kali. Berhasil: semua menyala, lalu panel hijau menutup layar.
- **Berkas:** `B2BLogin.tsx`, `shared/masuk/FleetArt.tsx`. Letak kendaraan (`ROWS`) diukur dari fotonya, jadi mengganti foto berarti mengukur ulang.

### 21.3 Portal Asuransi: "Meja kerja" (tayang, v2.106.0)

**Fotonya:** tumpukan berkas di meja kayu dengan cahaya jendela, pena, dan tanaman. Lembar teratasnya "Pengajuan polis" SurePath. Orang yang masuk memeriksa dan memutuskan.

- **Laptop:** formulirnya selembar kertas di kiri meja, dengan kolom berupa garis isian. Berkasnya di tengah, satu kalimat di kanan bawah.
- **HP:** kertas formulir di atas berkas yang mengintip di belakangnya. Tablet tegak: berkasnya utuh di atas, formulir di bawah.
- **Gerak:** empat centang tertulis berurutan saat dibuka. Kode diterima: cap DISETUJUI turun (di HP di tepi formulirnya). Ditolak: lingkaran kuning tergambar di kolom keputusan. Menekan berkas mencoba capnya.
- **Berkas:** `InsurerLogin.tsx`, `shared/masuk/DeskArt.tsx`. Matriks `TICKS` dan `DECISION` mengikuti miringnya kertas di foto.

### 21.4 Admin: "Kabut pagi" (tayang, v2.106.0)

**Fotonya:** hutan berkabut hijau tua. Seperti layar kunci komputer: jam besar, tanggal, lalu masuk. Tenang dan serius.

- **Tidak bercerita apa pun tentang isi portalnya.** Halaman ini terbuka untuk umum, jadi jangan menambah daftar fitur, nama peran, atau angka di sini.
- **Satu-satunya layar masuk yang gelap:** kolom kaca menyatu, tombol hijau daun `#C6EC8C` ke `#96CC4C` dengan tulisan `#10301C`.
- **Laptop dan HP:** susunannya sama, di tengah. Jamnya mengecil di layar pendek.
- **Gerak:** dua lapis kabut bergeser pelan. Menipis saat kolom diisi, hampir hilang selagi menunggu server, terbuka saat berhasil, menutup bila ditolak.
- **Berkas:** `AdminLogin.tsx`, `shared/masuk/MistArt.tsx`.

**Sama di ketiganya:** `shared/masuk/PortalStage.tsx` (foto, letak kursor, warna bilah status), `fields.tsx` (kolom, kata sandi, tombol, pesan), `photos.ts` (ukuran foto dan pengunduhan awal), `portal-masuk.css`. Warnanya tetap sama di tema gelap. Kolom utuh tanpa menggulir mulai 1280 x 600; diuji di `tests/portalLogin.spec.ts`. Asal foto di `public/art/LICENSE.md`.

### 21.5 Penagihan dan masuk umum (tayang)

`LoginSplitShell` (latar putih, panel charcoal di kiri pada laptop, tombol hijau hutan) dipakai formulir masuk umum. Operator masuk lewat layar Admin (§21.4). Aplikasi penagihan memakai `WacrmLogin`. Keduanya belum diminta untuk diubah.

## 22. Website (`/`)

**Tayang v2.84.0**, dengan ajakan memasang aplikasi sejak v2.101.0. Sumber: `src/styles/site-kertas.css` (`--sk-*`), komponen di `src/pages/site/kertas.tsx`, rangka di `SiteLayout.tsx`.

| Bagian | Aturan |
|---|---|
| Latar | Putih dan `#F6F7F6` bergantian. Garis hijau (`JalurLine`) menyambung antarbagian |
| Judul | Sora 700, rapat, satu gagasan. Contoh yang tayang: "Beli asuransi nggak ribet." |
| Pembuka halaman | `PageHero`: label kecil, judul, satu paragraf, paling banyak dua tombol, dan satu gambar |
| Video | `PaperVideo`: video di dalam bingkai kertas berlapis. Gambar diamnya tampil dulu; videonya diunduh setelah halaman tenang, 480 px di HP dan 720 px di layar besar, dan tidak diputar saat hemat data atau gerak dikurangi |
| Ikon | `PaperIkon` hasil render, bukan ikon garis |
| Kartu | Putih, sudut 24, garis rambut, bayangan dua lapis |
| Aplikasi | `AppPhone` berisi tangkapan layar asli dengan data contoh |
| Muncul saat digulir | `SkReveal`: naik 18 px sekali. Isi tetap terbaca bila skrip gagal |
| Memuat halaman | `SitePageSkeleton`, bukan pemuat portal |
| Bahasa | Indonesia dan Inggris berdampingan lewat `t('Indonesia', 'English')`. Tidak ada teks yang hanya satu bahasa |

- **Ajakan memasang** (`src/pages/site/pasang/`, `services/ajakanPasang.ts`): lembar yang terbuka sendiri di HP, selalu punya jalan keluar yang jelas, dan muncul lagi setelah 1, 3, lalu 7 hari. Tidak muncul di tautan klien, halaman hukum, komputer, dan halaman pertama pengunjung dari mesin pencari.
- **Pop-up bergaya iklan** (§8): hanya di halaman yang tidak memuat isian, dan mulai halaman kedua untuk pengunjung dari mesin pencari.
- **Isi halaman jujur**: hanya produk yang benar bisa dibeli yang punya tombol beli. Yang lain tertulis "Segera hadir". Tanpa testimoni, angka, atau penghargaan karangan.
- **Kecepatan**: gambar terbesar di layar pertama dimuat lebih dulu, sisanya belakangan. Hurufnya dari `/fonts/`, bukan dari luar.

**Usulan, belum disetujui:** versi yang lebih berwarna (PR #606). Pemilik merasa latar putih polos terlalu sepi, tetapi belum memilih warnanya.

## 23. Email

**Tayang v2.104.0**, di aplikasi dan di edge function pengirimnya. Bab rinci, termasuk cara menambah email dan ilustrasi: [`EMAIL_DESIGN.md`](EMAIL_DESIGN.md). Perubahan desain sampai ke penerima setelah edge function pengirimnya dipasang lagi, jadi memasangnya bagian dari rilis itu.

Satu susunan untuk semua: bingkai kertas berwarna, adegan di atas, label kecil, judul, lalu lembar putih berisi rincian dan satu tombol hijau hutan. Yang berbeda hanya ilustrasi dan warnanya.

| Desain | Untuk | Bingkai | Aksen |
|---|---|---|---|
| `polis` | Disetujui, polis terbit | `#124624` | `#187038` |
| `sambutan` | Pengguna baru, undangan | `#9A3D17` | `#9A3D17` |
| `pengajuan` | Pengajuan yang perlu ditinjau | `#0C4A40` | `#0F6B5B` |
| `perbaikan` | Ditolak, perlu dilengkapi | `#63402A` | `#8A4B1F` |
| `pembayaran` | Premi masuk, komisi cair | `#43490F` | `#6B5A00` |
| `pengingat` | Jatuh tempo | `#4F1F38` | `#93304F` |
| `klaim` | Kabar klaim | `#2C4A43` | `#22665A` |
| `keamanan` | Kode, PIN, kata sandi | `#0B3326` | `#0F4D38` |
| `kabar` | Pengumuman | `#7A2440` | `#9B2D4E` |
| `laporan` | Laporan harian Admin | `#2B3A33` | `#B0521A` |

- Sumber warnanya `supabase/functions/_shared/emailDesigns.ts`. Jangan menulis HTML email sendiri.
- Kode dan penolakan memakai kartu yang tenang, tanpa Pathy.
- Semua hal penting berupa teks, jadi email tetap lengkap saat gambarnya diblokir. Versi teks selalu ikut.
- Setiap email pengajuan menyebut nama tertanggung, pelat, dan nomor order di subjeknya. Nomor KTP dan NPWP tidak pernah.
- Pengirimnya SurePath, bukan nama orang.

## 24. Kartu ucapan

Kartu tahun baru dan penutup tahun memakai adegan kertas yang sama, tetapi bergerak dan hanya dipakai sekali. Berkas kerjanya disimpan pemilik di luar repo; gambar jadinya di `/email/`.

- **Ukuran**: GIF 720 x 872 di dalam email, di bawah 2 MB, dengan satu gambar diam bila geraknya tidak didukung. Bingkai pertamanya sudah lengkap, karena sebagian aplikasi email tidak memutar GIF.
- **Kartu bernama untuk dibagikan**: JPG 1080 x 1920, dan semua isinya tetap utuh saat dipotong 4:5.
- **Ceritanya** satu, dari dunia kita: jalan, mobil, bukit, matahari, malam. Bukan kembang api dan pita yang bisa dipakai siapa pun.
- **Kalimatnya** seperti orang yang kenal penerimanya: pendek, hangat, spesifik. Dua orang tidak menerima kalimat yang sama bila namanya tercantum.
- **Pengirimnya** SurePath untuk mitra. Kartu untuk perusahaan yang bekerja sama dikirim atas nama pemilik, bahasanya sedikit lebih resmi, dan memakai nama resmi perusahaannya.
- Tidak ada yang dikirim sebelum pemilik melihat contohnya dan mengatakan ya.

## 25. PDF, deck, dan dokumen

### 25.1 PDF dari aplikasi (tayang)

| Dokumen | Berkas di `services/` | Wujudnya |
|---|---|---|
| Penawaran | `quotationSlipPdf.ts` | Tiga halaman: sampul hijau tua dengan QR, rincian di kertas putih, lalu premi dan pembayaran. Susunannya tidak diubah tanpa persetujuan pemilik |
| SPPA | `sppaPdf.ts` | Kepala hijau hutan dengan garis daun di bawahnya, nomor order dan halaman di kanan |
| Perjanjian, laporan foto, tagihan B2B, jadwal armada | `agreementPdf.ts`, `surveyReportPdf.ts`, `b2bInvoicePdf.ts`, `pdfService.ts` | Kertas putih, masih memakai emerald lama |

- Acuan warna untuk PDF baru atau yang sedang diubah: `sppaPdf.ts`, yaitu hijau `#187038`, daun `#8DC63F`, tinta `#1C1C1C`. Yang berbeda dicatat sebagai utang di `design.md` §15.
- Angka uang rata kanan, satu komponen satu baris, dan totalnya paling jelas. Nama perusahaan asuransi penerbit selalu tertulis.
- Nomor dokumen dan nomor halaman ada di setiap halaman.

### 25.2 Deck dan dokumen panjang

- **Satu gagasan per halaman**, judulnya kalimat yang menyatakan isinya. Pembaca awam harus paham dari judul saja.
- Paling banyak sepuluh halaman isi, di luar pembuka dan penutup, kecuali pemilik meminta lain.
- Huruf isi minimal 13 pt di dokumen dan 18 pt di deck. Halaman tidak dibiarkan setengah kosong.
- Satu dunia gambar dari awal sampai akhir: kertas berlapis kita, bukan campuran foto stok dan ikon.
- Dua bahasa berarti Indonesia lebih dulu, dan keduanya mudah dibedakan serta sama mudahnya dibaca.
- Angka punya sumber. Tangkapan layar memakai data contoh. Nama klien hanya bila sudah diizinkan.
- PT Ruang Proteksi Indonesia **bekerja sama dengan perusahaan asuransi berizin OJK**. Jangan menulis SurePath sendiri berizin.
- Berkasnya bisa diedit: teks tetap teks, bukan gambar.

## 26. Suara tulisan

Tulis seperti orang yang paham dan tidak terburu-buru menjelaskan ke orang yang ia hormati.

| Lakukan | Hindari |
|---|---|
| "Pilih", "buka", "lihat" | "Ketuk", "klik", "silakan" |
| "Anda" di semua layar dan email | Campuran "Anda", "kamu", dan "-mu" |
| "Mobil Anda belum bisa diajukan. Foto kanan belum ada." | "Terjadi kesalahan. Silakan coba lagi." |
| "15 hal menunggu Anda" | "Selamat datang di dashboard" |
| "Perusahaan asuransi menerbitkan polisnya" | "Polis Anda langsung disetujui" |
| "Rp 1.250.000", "Rp 1,8 jt", "2,5%", "5 Desember 2026", "14.30 WIB" | "Rp1250000", "2.5%", "05/12/26" |
| Kalimat pendek dengan satu maksud | Slogan, kata sifat berderet, tanda seru |

- **Istilah**: mitra (bukan agen, di Apps Mitra dan kepada mereka), nasabah atau nama orangnya, perusahaan asuransi, polis, pengajuan, perpanjangan, premi, komisi. Istilah teknis dan nama vendor tidak tampil: "Pembayaran premi", bukan "Pembayaran Xendit".
- **Kata pengganti istilah kantor** (v2.114.0, dijaga `istilahMitra.test.ts` untuk Apps Mitra):

| Pakai | Jangan |
|---|---|
| Komisi tim | Override |
| Anda ajak, mereka ajak | Downline L1, Downline L2 |
| Ubah polis, ajukan perubahan | Endorsemen |
| Tagihan belum dibayar | Outstanding |
| Bayar paling lambat 28 Jan 2027, bayar dalam 29 hari | Termin 30 hari, jatuh tempo H-29 |
| Nilai yang dilindungi, perlindungan, masa berlaku | Harga pertanggungan, pertanggungan, periode polis |
| Premi bulan ini | GWP bulan ini |
| Hubungi lagi | Follow-up |

- **Status dari database** diterjemahkan di satu tempat (`lib/namaAdmin.ts` untuk Admin), tidak pernah tampil mentah.
- **Tombol** menyebut hasilnya: "Kirim tautan pembayaran", bukan "Lanjut" atau "OK".
- **Pesan gagal** menyebut apa yang terjadi, apakah isiannya aman, dan langkah berikutnya.
- **Kabar baik** secukupnya. Satu kalimat, tanpa seruan.
- **Janji**: premi mengikuti tarif OJK, harga akhir dan keputusan klaim di perusahaan asuransi. Jangan menulis "pasti", "termurah", atau "dijamin".
- **Cegah tulisan generik**: tanpa tanda pisah panjang, tanpa "bukan sekadar X, tetapi Y", tanpa deretan tiga kata sifat, tanpa "solusi", "revolusioner", "seamless". Baca keras-keras; kalau tidak ada orang yang akan mengucapkannya, tulis ulang.
- **Data orang** hanya sebanyak yang perlu dilihat. Nomor KTP, rekening, dan kontak tidak ada di daftar, subjek email, atau alamat halaman.

## 27. Merawat panduan ini

**Aturannya satu: setiap rilis yang mengubah tampilan memperbarui panduan ini di PR yang sama.** PR yang mengubah warna, huruf, ikon, susunan, gerak, atau kalimat baku tanpa menyentuh panduan ini belum selesai.

1. Ubah bab permukaannya. Kalau aturannya berlaku di semua tempat, ubah §1 sampai §16 dan hapus versi lamanya, jangan ditumpuk.
2. Tulis versi yang tayang, dan berkas tempat aturannya hidup.
3. Keputusan pemilik masuk ke §11 dengan tanggalnya.
4. Yang belum disetujui diberi label *Usulan*. Setelah tayang, labelnya diganti.
5. Naikkan baris "Dicocokkan dengan" di kepala panduan setelah nilainya diperiksa ke kode.
6. Nomor bab tidak diubah. Komentar kode dan uji menunjuk ke §4, §6, §7, §9, dan §12 sampai §18. Bab baru ditambah di belakang.
7. Uji `agentCraftMotionType.test.tsx` membaca judul §16 dan skala `14, 16, 20, 28` serta `8, 16, 24`. Kalau judulnya memang harus berubah, ubah ujinya di PR yang sama.
8. Repo ini publik. Jangan menulis celah keamanan, data orang, hubungan dengan klien atau perusahaan asuransi, tarif komisi, atau isi log di sini.

Utang desain yang sudah diketahui dicatat di [`design.md`](../design.md) §15, bukan di sini.

## 28. Dokumen desain lama

Disimpan sebagai sejarah keputusan. Jangan dipakai untuk pekerjaan baru.

| Dokumen | Digantikan oleh |
|---|---|
| `DESIGN_SYSTEM_v1_2026-06.md` | Panduan ini |
| `SUREPATH_MASTER_UI_SYSTEM.md` | §2 dan §8 |
| `AGENT_UI_KIT.md` ("Kaca Pagi") | §19 |
| `design/AGENT_VISUAL_REFRESH.md` ("Terrace") | §19 |
| `design/LIVING_TERRACE.md` | §3, §18, §19 |
| `design/DASHBOARD_VISUAL_REFRESH.md` | §18 |
| `CROSS_PORTAL_VISUAL_MODERNIZATION.md` | §18 dan §20 |
| `UI_REDESIGN_2026-10.md`, `ADMIN_PORTAL_2.0_PLAN.md` | §18.5 dan §18.6 |
| `UI_UX_AUDIT_2026-10-13.md`, `PORTAL_NAVIGATION_AUDIT_2026-10-16.md` | §15 dan §18 |
| `UI_UX_REDESIGN_AGENT_FIRST_2026.md`, `APP_REVAMP_EXECUTION.md` | §19 dan `CHANGELOG.md` |
| `OPERATOR_APP_REDESIGN.md` | §20 |
