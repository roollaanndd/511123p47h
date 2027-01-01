# Standar Desain Apps Mitra (Agent) — Persyaratan Minimum

Status: berlaku mulai v2.14.0, diperbarui v2.33.0 (Arah A), v2.73.0 (Bersih, §0.0), v2.75.0 (Bukit bertingkat, §0.0.1), dan v2.76.0 (satu langkah, §0.0.2). Aturan terbaru ada di §0.0 sampai §0.0.11, dan mengalahkan §0 ke bawah.

**Ini bab rinci untuk Apps Mitra dari [`docs/DESIGN_SYSTEM.md`](../DESIGN_SYSTEM.md) §19.** Aturan umum (warna, huruf, ikon, tulisan, foto, aksesibilitas) ada di sana. Yang ditulis di sini khusus untuk `/agapps`. Kalau keduanya berbeda, cocokkan dengan kode lalu perbaiki yang salah di PR yang sama. `AGENT_VISUAL_REFRESH.md`, `LIVING_TERRACE.md`, dan `AGENT_UI_KIT.md` adalah arsip.

Dasar: perbandingan jujur layar Apps Mitra dengan aplikasi quick-commerce Astro (Desember 2026). Yang diambil adalah **pola informasi**, bukan warna, ilustrasi, atau aset merek mereka.

## 0.0 "Bersih" (v2.73.0), berlaku di atas Arah A

Permintaan pemilik 24 Desember 2026: latar kehijauan di semua layar diganti latar bersih, dan layar di balik sheet tetap terang. Token `--agc-*` di `src/styles/agent-clean.css`. Bila bertentangan dengan §0, bagian ini yang berlaku untuk mode terang.

- **Latar**: putih `#FFFFFF` dan abu netral `#F5F5F5` (kanvas), `#F2F2F2` (isian), `#E7E7E7` (garis). Tidak ada latar bernuansa hijau atau mint. Bidang hijau hanya kepala bukit di Beranda, Dompet, Komisi, dan Profil, dan kartu Foto STNK (§0.0.1).
- **Teks**: `#171918`, `#4A4E4C`, `#666A68`; semuanya lolos 4,5:1 di putih, kanvas, dan isian.
- **Hijau** hanya untuk yang bisa dipilih atau sedang aktif: tombol, tab, ikon, dan progres.
- **Emas** hanya untuk uang yang masih menunggu (`#8A5C0C` untuk teks).
- **Di balik sheet, laci, dan dialog**: beri lapisan latarnya kelas `sp-scrim`. Di Apps Mitra hasilnya putih 58% dan kabur 10 px, tidak pernah hitam. Jangan menulis `bg-black/..` baru tanpa kelas itu, dan jangan menaikkan kabur di atas 12 px (HP kelas menengah).
- **Sheet** baru memakai `AgBottomSheet`, atau `OverlayPortal` bila bentuknya khusus, supaya tidak terkurung di bawah dock.
- **Ilustrasi pengenalan** (v2.74.0): set kertas berlapis lewat `PaperScene`. Warna panggung `#F3F3F3` sama dengan kertas di gambar, garis hijau setinggi di semua adegan, dan tanahnya diteruskan ke balik panel. Adegan baru dibuat dengan `scripts/art/kertas/kertas.py`, bukan gaya lain.

### 0.0.1 "Bukit bertingkat" (v2.75.0)

Permintaan pemilik 24 Desember 2026: tampilan lama lebih disukai, tetapi hierarki, jarak, dan warna hurufnya diperbaiki, dengan gaya kertas berlapis seperti pengenalan. Semua aturannya di `src/styles/agent-bukit.css`, impor CSS terakhir di `AgentPortal.tsx`.

- **Kepala bukit** (`ui/BukitHero.tsx`) hanya untuk Beranda, Dompet, Komisi, dan Profil. Satu angka atau satu nama besar di langit; angka lain di lapisan bukit atau di halaman. Layar lain memakai bar biasa di atas kanvas abu.
- **Teks di atas hijau**: putih untuk angka dan judul, putih 82% untuk keterangan, emas `#FFE1A0` hanya untuk uang yang menunggu. Minimal 4,5:1, diuji di `agentBukit.test.tsx`; tambah warna langit baru di tes itu juga.
- **Kartu Foto STNK** di Hitung cepat adalah pengecualian yang disengaja: hijau mengilap dengan bingkai daun, dan seluruh bingkainya tombol kamera. Pemilik memilihnya di atas versi putih.
- **Satu tombol hijau penuh per layar.** Aksi lain memakai ikon hijau di atas ubin putih.
- **Bayangan** tiga tingkat: `--agk-e1` kartu, `--agk-e2` yang melayang, `--agk-e3` sheet. Jangan menulis `box-shadow` baru di layar.
- **Garis** 0,5 sampai 1 px `--agk-line`, menjorok mengikuti teks pada daftar.
- **Tekan**: kelas `ag-press`. Turun 90 ms, kembali dengan pegas. Dengan "kurangi gerakan" tidak ada skala, hanya warna.
- **Kerangka muat** meniru bentuk layar aslinya: `AgHomeSkeleton`, `AgWalletSkeleton`, `AgProfileSkeleton`, `AgScreenSkeleton` untuk layar daftar, atau `AgListSkeleton` untuk daftarnya saja. Jangan memakai spinner untuk memuat satu layar.
- **Blur** hanya untuk latar sheet dan dock, tidak untuk kartu.
- **Gambar baru** dibuat dengan `scripts/art/kertas/bukit.py`, WebP di bawah 20 KB, tanpa teks di dalam gambar.

### 0.0.2 "Satu langkah" (v2.76.0)

Tahap 2 proposal UI/UX yang disetujui pemilik 24 Desember 2026. Aturan gayanya di `agent-bukit.css` §8 dan §9.

- **Beranda punya dua wajah.** Mitra baru (belum ada polis, komisi, dan saldo) melihat satu kartu langkah berikutnya dan produk yang bisa dijual, tanpa angka nol. Mitra aktif melihat "Hari ini, N hal" (`AgentToday`): perpanjangan, draf, komisi menunggu, masing-masing satu tombol. Data yang gagal dimuat tidak pernah dianggap mitra baru.
- **Pathy ada di bar atas** (`AgTopBar.onPathy`), bukan tombol mengambang. Jangan menaruh apa pun mengambang di atas isi layar selain dock.
- **Alur jual memakai satu jalan mundur.** Layar beralur memanggil `useFocusBar({ title, onBack })`; judul dan tombol kembali pindah ke bar atas, dan layar tidak menggambar tombol kembali kedua. `AgStepHeader` untuk rel langkah berlabel.
- **Jual polis dibuka dengan kamera** (`StnkScanHero`, dipakai juga di Hitung cepat). Formulir muncul setelah STNK terbaca atau setelah "Tanpa STNK, isi data kendaraan sendiri".
- **Pilih asuransi**: harga yang sama ditulis sekali di atas; baris hanya memuat yang membedakan; rincian hanya di baris terpilih. Angka di baris wajib sama dengan total di bilah bawah.
- **Order terkirim** adalah layar sendiri dengan satu tombol utama: kirim tautan pembayaran ke nasabah. Bila gagal terkirim, data tetap ada dan bisa diperiksa lalu dikirim lagi.

### 0.0.3 "Uang dan klaim yang jelas" (v2.77.0)

Tahap 3 proposal UI/UX yang disetujui pemilik 24 Desember 2026. Aturan gayanya di `agent-bukit.css` §10.

- **Dompet satu layar** (`AgentWallet.tsx`, rute `commission`). Di langit hanya yang siap ditarik dan satu tombol. Yang menunggu, yang sedang dicairkan, dan total ada di lapisan bukit; lapisan yang punya daftar bisa diketuk. Riwayat, Komisi, dan Penarikan tiga tab di bawahnya. Rekening, Koin, dan Simulator di lembar kecil. Jangan membuat layar saldo kedua.
- **Tarik dana** (rute `wallet`) hanya formulir. Formulir dibuka oleh saldo yang baru dibaca dari server, tidak pernah oleh angka simpanan. Isi, biaya, dan syarat `WithdrawForm` tidak berubah.
- **Angka lama harus mengaku lama.** Saat sinyal putus, saldo terakhir tetap tampil dengan jamnya dan Tarik dana dikunci. Simpanannya hanya di memori (`useDompet`), per akun, dan hilang saat keluar. Jangan menyimpan saldo ke penyimpanan HP.
- **Klaim menjawab "giliran siapa"** (`claimTurn` di `lib/agentClaimFlow.ts`): mitra, tim klaim, asuransi, atau selesai. Klaim yang menunggu mitra selalu paling atas. Catatan pemeriksa (`adjuster_notes`) wajib tampil; catatan mesin tidak.
- **Kosong bukan gagal.** Pembaca data untuk layar mitra dipanggil dengan `strict = true`. Gagal muat memakai `AgLoadError` dengan tombol coba lagi; daftar yang pernah terbaca tetap di layar.
- **Kosong memakai `AgEmpty`**: satu kalimat apa yang akan muncul di sini, lalu paling banyak satu tombol. Layar yang seluruhnya kosong memakai adegan kertas (`scene`), daftar kecil dan hasil pencarian memakai ikon. Alat cari, saring, dan kepala bergambar baru tampil setelah ada isinya, jadi hanya ada satu gambar per layar.

### 0.0.4 "Jarak ke langkah berikutnya" (v2.78.0)

Bagian Tahap 4 yang tidak butuh akun dari luar. Aturan gayanya di `agent-bukit.css` §11.

- **Peringkat** (`AgentLeaderboard.tsx`, rute `leaderboard`) menjawab "saya di mana": posisi di langit, tiga puncak bukit, jalur ke puncak, dan komisi cair sendiri di lapisan daun. Sejak v2.79.0 papannya tersamar, lihat §0.0.5. Tempat yang belum terisi tertulis "Masih terbuka", tidak diisi contoh.
- **Perjalanan tier** (`TierJourney.tsx`) satu-satunya tempat kemajuan tier. Lengkap di Peringkat, `compact` di Profil. Belum lengkap tidak pernah dibulatkan jadi 100%, dan kenaikan selalu disebut disahkan tim SurePath. Tier awal tidak masuk daftar, sama dengan admin.
- **Profil tidak mengulang angka Beranda atau Dompet.** Yang ada di sini: identitas, perjalanan tier, dokumen, bisnis, data diri, perjanjian, tampilan, dan keamanan.
- **Mode gelap** hanya di Profil, bagian Tampilan & sentuhan.

### 0.0.5 "Data yang jujur" (v2.79.0)

Permintaan pemilik 25 Desember 2026: data kendaraan harus terlihat sebelum asuransi, angka mitra harus sama dengan dashboard lain, dan peringkat tidak boleh membuka nama atau pencapaian orang.

- **Tidak terbaca berarti kosong.** Jangan mengisi nilai bawaan untuk merek, tipe, tahun, wilayah, atau nilai kendaraan. Tulis "Belum terbaca" dan sebut isian yang kurang. Harga baru tampil setelah semua penentunya terisi.
- **Satu jalan dari STNK ke formulir**: `vehicleFromStnk` dan `vehicleValue` di `services/stnkVehicle.ts`, dengan `StnkReadCard` di atas formulirnya. Jangan memanggil `getMarketValue` tanpa tahun di layar mitra.
- **Peringkat tersamar.** Layar mitra hanya menerima `PartnerBoard`: jumlah posisi, dan baris miliknya. Jangan menampilkan nama, kode, tier, atau nominal mitra lain, juga tidak sebagai inisial atau selisih rupiah. Posisi lain memakai nama gunung (`PLACE_NAMES`), jaraknya memakai `climbLine`.
- **Angka mitra** dihitung di `supabase/functions/_shared/agentFigures.ts`: bulan menurut WIB, komisi pada bulan cairnya, polis = order `ISSUED`. Layar dan server memakai modul yang sama.

### 0.0.6 "Lebih hidup, lebih lega" (v2.80.0)

Permintaan pemilik 25 Desember 2026: ikon yang kreatif dan interaktif, bagian promosi di Beranda, kepala alur beli yang tidak ramai, dan perjanjian yang enak dibaca.

- **Ikon**: `PaperIcon` untuk menu, ubin, dan baris (`AgTile`, `AgMark`, `<AgIcon paper>`). Ikon garis (`AgIcon` biasa) tinggal untuk tombol dan bar. Jangan menaruh ikon kertas di atas kapsul berwarna; lembarnya sendiri sudah berwarna. Urutan yang menang: gambar admin, ikon kertas, ikon garis.
- **Gerak ikon** hanya dari `agent-icons.css`: merenggang saat ditekan, gerak khas sekali saat disentuh, muncul berlapis di kisi menu. Tidak ada gerak yang berulang sendiri.
- **Alur bertahap**: layar mengirim `steps` lewat `useFocusBar`; bar atas menulis "Langkah 2 dari 5", garis tipis di tepinya menunjukkan sejauh mana, dan daftar langkah ada di lembar. Jangan menambah rel langkah, judul kedua, atau kartu total di bawah bar.
- **Promosi** (`AgentPromoBanner.tsx`): promosi admin dulu, lalu poster. Tidak bergeser sendiri. Kalimat poster (`services/promoPoster.ts`) menyebut perusahaan asuransi sebagai penerbit polis, tidak memuat harga, diskon, atau janji hasil klaim, dan nomor HP mitra mati dari awal.
- **Izin OJK** dimiliki perusahaan asuransi penerbit polis. Jangan menulis SurePath atau PT Ruang Proteksi Indonesia sebagai "berizin", "terdaftar", penanggung, atau pialang.
- **Perjanjian** (`AgentAgreementGate.tsx`): baca, lalu setujui. Teks tampil kata per kata dari `agreementContent.ts`; hanya tata letaknya yang boleh diubah di sini. Tombolnya tetap bertulis SAYA SETUJU karena disebut di Pasal 11.2, dan kotaknya tidak pernah tercentang dari awal.
- **Yang disimpan di HP** hanya pilihan kalkulator dan id klien (`services/quoteDraft.ts`), 7 hari, dan dihapus saat keluar akun. Jangan menyimpan nama, nomor HP, KTP, atau foto dokumen.

### 0.0.7 "Masuk tanpa hambatan" (v2.81.0)

Pemilik memilih nav bar A dan menyetujui layar masuk serta daftar 3 langkah pada 25 Desember 2026.

- **Bar bawah** (`AgDock`, `ui/DockHills.tsx`, `agent-nav.css`): punggung bukit kertas selebar layar. Bukitnya naik di bawah menu yang aktif dan bergeser dengan pegas (pakai `springStep`, langkah tetap 1/60 detik). Semua nama menu selalu terlihat. **Jual** adalah matahari, satu-satunya tombol bulat, dan membuka kamera STNK. Jangan menambah menu keenam; sisanya di lembar Semua fitur.
- **Layar masuk dan daftar** (`components/agent/auth/`, `agent-auth.css`, kelas `.pa`): satu lembar putih di atas foto (§0.0.11, sebelumnya langit kertas). `PartnerViews` hanya tampilan; aturan masuk, kode, dan atur ulang tetap di `AuthGate` dan sama untuk semua aplikasi.
- **Akun yang diingat** (`partnerDevice.ts`): hanya nama depan dan email, tampil tersamar. Tidak pernah kata sandi, KTP, atau nomor HP. Terhapus lewat Ganti akun atau saat akun dihapus.
- **Mendaftar**: sejak v2.93.0 mengikuti §0.0.9. Tiap data ditanya satu kali. KTP hanya di perjanjian. Alamat hanya saat pencairan pertama (`AgentKycSheet`). Pesan salah muncul setelah kolomnya ditinggalkan, bukan selagi mengetik.
- **Lembar perjanjian** (`ready/OrderAgreementSheet.tsx`): ringkasan empat butir yang menyebut pasalnya, teks lengkap satu layar, dan **dua kotak centang terpisah** (perjanjian, S&K). Keduanya terkunci sampai teksnya dibaca ke akhir dan tidak pernah tercentang dari awal. Ringkasan harus ikut berubah bila pasal 2, 3, 4, atau 9 direvisi. Pencatatannya satu dengan gerbang di dalam aplikasi (`useAgreementConsent.ts`).
- **Pengenalan aplikasi** tidak terbuka sendiri: kartu "Kenali aplikasi" di Beranda sampai dibuka atau ditutup, dan selalu ada di Profil.

### 0.0.8 Game (v2.83.0, v2.85.0, v2.97.0)

Game ringan untuk waktu tunggu mitra (permintaan pemilik 24 Des 2026).

- **Satu ikon di menu Beranda** (permintaan pemilik 25 Des 2026). Ikon "Game" ada di deretan menu di bawah produk, dan membuka daftar semua game (`#game`, `game/GameHub.tsx`). Deretnya tetap empat ikon. Kartu `WaitCard` hanya di layar Order terkirim. Tidak di nav bar, tidak pernah muncul sendiri, tanpa titik merah atau notifikasi ajakan main.
- **Langsung dipahami.** Pemilik menolak game yang susah dimengerti (25 Des 2026). Tiap game harus jelas dalam beberapa detik dari layar pertama tanpa membaca aturan, dan bisa dimainkan sendiri. Game baru dicoba pemilik sebagai contoh dulu, baru digabung setelah ia setuju.
- Isinya: Kuis Puncak, Cari Beda, Tebak Kata, Tumpuk Balok, Catur, Tegel Jadul, Ular Kebun, Congklak. Tameng Jalan dilepas di v2.85.0; `#game-tameng` membuka daftar.
- Tiap game punya alamat sendiri (`#game-kuis`, `#game-catur`, …), dan tutupnya kembali ke daftar.
- **Pekerjaan lebih dulu.** Kabar yang masuk selalu tampil di atas dengan tombol Buka, dan menghentikan waktu di Cari Beda serta gerak balok di Tumpuk Balok. Membuka Pathy juga menghentikan waktu di Cari Beda. Meninggalkan aplikasi tidak pernah membuat kalah.
- **Alur fokus**: tanpa dock, tutup di bar atas, setinggi layar tanpa digulir, tombol jawaban di jangkauan ibu jari. Papan memakai sisa tinggi layar (`--agm-board`), bukan ukuran tetap. Game berwaktu selalu punya pilihan "Tanpa waktu".
- **Soal kuis harus benar** (`game/soalKuis.ts`). Tiap jawaban dicocokkan dengan halaman di `src` sebelum masuk; soal yang jawabannya cepat berubah (pejabat, harga, rekor musiman) tidak dipakai. Soal asuransi hanya istilah umum, bukan janji jaminan. Jangan memakai nama, logo, musik, atau tampilan acara kuis yang sudah ada.
- **Tebak Kata** (`game/kata.ts`, `kataDaftar.ts`): kata 3 sampai 10 huruf dengan tema yang terlihat. Kata harian mengikuti tanggal WIB sejak 25 Des 2026. Menambah atau menghapus kata mengocok ulang urutannya: tambahkan kata harian yang sudah lewat, termasuk hari rilis, ke `FIRST_DAYS`, supaya tebakan yang tersimpan tetap cocok. Kata yang bisa menyinggung orang tidak dipakai.
- **Level dan lencana** (`game/naik.ts`, permintaan pemilik 26 Des 2026). Tiap permainan memanggil `earn()` di akhir, dan hasilnya tampil lewat `RewardPanel`. Bintang hanya bertambah. Tidak bernilai uang, tidak bisa ditukar koin, tidak dikirim ke server, dan tidak dibandingkan dengan mitra lain. Hadiah yang bernilai uang butuh kata pemilik sendiri.
- **Lawan komputer** (`game/Tokoh.tsx`): Kura-kura, Kancil, Burung Hantu. Reaksinya selalu mengikuti kejadian di papan, singkat, ramah, dan tidak merendahkan pemain. Dipakai Catur dan Congklak lewat `useRival()`.
- **Waktu tiap langkah di Catur** (`game/MoveClock.tsx`): bawaannya 1 menit, bisa dimatikan. Habis berarti satu langkah dijalankan, bukan kalah. Berhenti saat ada kabar, lembar terbuka, Pathy dibuka, atau aplikasi ditinggalkan. Main lewat tautan tidak memakai waktu.
- **Cari Beda** (`game/beda.ts`): gambar disusun dari tempat dan benda secara acak, jadi tidak punya daftar yang bisa habis. Menambah tempat: satu entri di `SCENES`, satu `beda-latar-<id>.webp`, dan bendanya di `THINGS`. Uji memeriksa semua perbedaannya terlihat, bisa diketuk, dan gambarnya ada.
- **Game gaya lama** memakai nama, bentuk, papan, dan gambar SurePath sendiri. Jangan memakai nama, logo, musik, bentuk, atau tampilan game orang lain, termasuk di kode.
- **Kanvas di Tumpuk Balok**: tiap balok digambar sekali ke kanvas kecil lalu ditempel. Menggambar ulang bentuknya di tiap bingkai pernah menghentikan WebKit setelah sekitar 25 lantai.
- **Main antar mitra tanpa server.** Berdua di satu HP, atau bergantian lewat tautan WhatsApp (`game/link.ts`). Seluruh permainan ada di bagian `#` tautannya, jadi tidak sampai ke server. Isinya hanya langkah: tanpa nama, nomor, akun, atau teks bebas. Mitra sendiri yang memilih penerima dan menekan kirim. HP penerima memutar ulang permainannya dan menolak langkah tidak sah, riwayat yang berbeda, atau tambahan lebih dari satu giliran.
- **Tanpa nama.** Lawan tampil sebagai tokoh hewan, Rekan, atau warna bidaknya.
- **Tanpa hadiah uang.** Tidak ada koin, komisi, taruhan, atau peringkat antar mitra. Yang disimpan di HP hanya angka permainan, permainan yang belum selesai, dan tebakan kata, per akun, tanpa data klien. Catur: satu permainan lokal dan paling banyak lima dengan rekan.
- **Menambah game**: satu entri di `game/registry.ts`, satu layar di `game/AgentGame.tsx`, satu alamat di `agentRoutes.ts`, dan satu sampul di `public/art/game`. Kartu dan daftarnya tidak diubah. Kepala bukit, kabar, pilih lawan, dan panel kirim sudah ada di `game/shared.tsx`.
- Yang bergerak terus hanya transform, dan loop animasinya berhenti saat dijeda. Gambarnya di `public/art/game`: benda di bawah 20 KB, sampul di bawah 26 KB.

### 0.0.9 "Masuk dulu" (v2.93.0)

Pemilik memilih "Masuk dulu" pada 26 Desember 2026: mitra baru sampai di Beranda dulu, datanya diminta saat dipakai.

| Kapan | Yang diminta | Di mana |
|---|---|---|
| Mendaftar | Google, atau email, kata sandi, dan kode | `AgentOnboarding.tsx` |
| Penawaran pertama dikirim | Nama dan nomor WhatsApp | `ready/ContactSheet.tsx` |
| Order pertama | Perjanjian, KTP, dan nomor HP bila belum ada | `ready/OrderAgreementSheet.tsx` |
| Dompet pertama dibuka | PIN 6 angka | `AgentPinGate` dengan `onLater` |
| Pencairan pertama | Foto KTP, selfie, buku tabungan, alamat | `AgentKycSheet.tsx` |

- **Jangan menambah pertanyaan di pendaftaran.** Data baru diminta di layar yang memakainya.
- **Layar jualan memanggil `usePartnerReady()`**: `beforeOrder(run)` tepat sebelum order dibuat, `whatsAppLink` atau `askContact(run)` sebelum penawaran dikirim. Jangan memeriksa status mitra sendiri di layar. Server tetap penjaga setiap order.
- **Lembarnya selalu bisa ditunda** dan mengembalikan mitra ke tempat yang sama. Menutup lembar tidak mengirim atau mencatat apa pun. Tombol yang melanjutkan tanpa data menyebut akibatnya ("Kirim tanpa nomor").
- **Nama di profil bisa hanya tebakan** dari email atau Google, jadi nama penanda tangan perjanjian tidak pernah diisi dari sana.
- **S&K dan perjanjian** tidak dicatat saat mendaftar. Keduanya dicatat bersama, S&K lalu perjanjian, setelah teksnya dibaca sampai akhir.
- **Kartu "Lengkapi akun"** hanya di Beranda, Profil, dan layar yang masih terkunci. Tidak punya tombol hijau: ajakan utama Beranda tetap menghitung premi.

### 0.0.10 "Beranda yang hidup" (v2.98.0)

- **Kepala Beranda** (`AgHeroScene`): mobilnya diam, dunianya yang lewat. Empat lapisan `public/art/melaju/*` diulang dan digeser dengan transform saja. Selalu berhenti saat tidak terlihat dan saat gerak dikurangi. Tidak ada gerak tanpa henti lain di Beranda.
- **Gambar promosi** selalu foto asli berlisensi bebas, tanpa merek, pelat, atau wajah yang bisa dikenali, dan tidak dari aset gambar sendiri. Tulisan di atas foto selalu punya lembar gelap di belakangnya.
- **Poster** diambil acak dari daftar di `services/promoPoster.ts` dan bisa diganti mitra. Isinya hanya yang benar dijual aplikasi, tanpa harga, diskon, atau janji klaim.
- **Ujung halaman** (`.agb-end`): lembar putih dengan nama perusahaan dan penerbit polis, bersambung ke nav bar. Isi terakhir tidak boleh menyisakan ruang kosong.
- **Nav bar**: puncak bukit, ikon, dan warna tulisan berpindah dalam satu gerakan sekitar setengah detik.

### 0.0.11 "Jalan senja" (v2.102.0)

Pemilik meminta layar masuk yang interaktif, kreatif, dan modern dengan foto asli pada 31 Desember 2026.

- **Layar depan** (`AgentCover.tsx`, `agent-foto.css`, kelas `.pac`) tampil di semua HP yang dipegang tegak sebelum masuk: foto sepenuh layar, satu kalimat, dua tombol. HP baru mendahulukan "Daftar jadi mitra" dan bisa membuka tiga layar pengenalan (`AgentWelcome`) lewat "Cara kerjanya". HP yang pernah dipakai mendahulukan "Masuk". Mitra yang diingat disapa dengan nama depannya.
- **Langsung ke formulir** (`shouldShowCover()`): layar lebar, HP miring, tautan email, pesan galat masuk, pendaftaran yang menunggu kode, dan HP dengan sesi tersimpan.
- **Satu panggung** (`auth/PartnerStage.tsx`): fotonya dipasang sekali di belakang layar depan, masuk, daftar, dan kode. Pindah layar hanya menggerakkan kameranya. `cameraFor()` menjaga mobilnya utuh di antara baris logo dan tepi lembar, dan tepi fotonya tidak pernah tampak.
- **Lampunya bercerita**: cahaya hijau berjalan di pagar jalan sampai lampu mobil menyala (dibuka), berkedip dua kali (Masuk ditekan atau mobilnya disentuh), redup terang (menunggu server), hazard kuning (ditolak). Hiasan saja: alasannya selalu tertulis di lembarnya. Diam bila HP meminta gerak dikurangi.
- **Malam** memakai foto yang sama dengan lapisan hijau tua. Jangan menambah foto kedua hanya untuk jam.
- **Mengganti foto**: `STAGE_PHOTO` di `auth/stagePhoto.ts`, ukur ulang `PHOTO` di `PartnerStage.tsx` serta letak lampu dan pagar di `agent-foto.css`, hapus lambang dan pelat asli, di bawah 130 KB, dan catat lisensinya di `public/art/LICENSE.md`. Beri nama berkas baru, karena gambar disimpan browser setahun.
- **Aturan masuk tidak berubah**: `AuthGate` tetap satu untuk semua aplikasi. Log pendaftaran menghitung seperti sebelumnya: HP baru setelah memilih Masuk atau Daftar, yang lain saat dibuka.

### 0.0.12 "Panduan penunjuk" dan layar beli yang lebih lega (v2.107.0)

Permintaan pemilik 30 Desember 2026: layar beli mobil dirapikan, dan mitra yang baru pertama memakai diarahkan langsung di tombol yang sebenarnya, lalu penunjuknya pindah sendiri ke langkah berikutnya.

- **Panduan penunjuk** (`coach/AgCoach.tsx`, `coach/coachState.ts`, `agent-coach.css`): satu titik di Beranda (tombol "Mulai dari foto STNK") dan lima di alur beli: bingkai kamera STNK, tombol Pilih Asuransi, daftar asuransi, dokumen kendaraan (5 foto, atau BAST/BSTK bila mobil baru tanpa STNK), dan data pemegang polis. Satu kalimat per titik. Jangan menambah titik keenam di alur.
- **Penanda di elemen aslinya**: `data-coach="<id>"` untuk yang disorot, `data-coach-done="<id>"` untuk wilayah yang ikut menyelesaikannya (misalnya isian pemegang polis). Kalimatnya boleh diganti per keadaan lewat `data-coach-text`. Tombol yang belum bisa ditekan tidak disorot, jadi isian di atasnya tidak pernah tertutup.
- **Pindah sendiri**: titik selesai saat elemennya ditekan atau diisi, atau saat Oke dipilih. Titik berikutnya tampil begitu penandanya ada di layar. Panduan tidak pernah menekan, mengisi, atau membuat order.
- **Siapa yang melihat**: akun yang pernah tampil sebagai mitra baru di Beranda (`markCoachEligible`), sekali per akun di HP itu. Yang disimpan hanya daftar titik yang dilewati dan apakah dilewati, di `SP_AGENT_COACH_V1:<id akun>`. Bisa diulang lewat "Lihat panduan" di daftar langkah alur jual.
- **Tidak mengganggu**: lapisan di luar sorotan putih 55% tanpa kabur dan tidak menahan sentuhan; gelembung di atas atau di bawah elemennya, tidak pernah di atasnya, dan tidak tampil bila tidak ada tempat. Sembunyi saat papan ketik terbuka, saat ada lembar atau dialog, dan diam tanpa denyut bila gerak dikurangi. Kalimatnya diumumkan pembaca layar lewat `aria-live` tanpa merebut fokus, dan elemen yang disorot menunjuk ke kalimat itu dengan `aria-describedby`.
- **Langkah 1 lebih lega**: perluasan, bengkel resmi, TPL, dan kecelakaan diri pindah ke satu baris "Perlindungan tambahan" yang membuka lembar, lengkap dengan total bayar yang ikut berubah. Profil risiko underwriting tampil ringkas dengan semua nilainya tertulis, dan terbuka sendiri untuk mobil baru karena tanggal BSTK menentukan perlu foto atau tidak.

### 0.0.13 Pop-up bergaya iklan (v2.110.0)

- Hanya di Beranda yang sudah selesai dimuat, tanpa lembar, laci, atau panduan lain yang terbuka (`PemutarPopup` di `AgentPortal.tsx`, aturannya di `services/popupIklan.ts`).
- Paling banyak satu setiap aplikasi dibuka. Bila pop-up tampil, `AgentInstallNudge` menunggu pembukaan berikutnya; kartu pasang di Beranda tetap ada.
- Panduan penunjuk menunggu sampai kartunya tertutup, lalu melanjutkan sendiri.
- Ajakan main (v2.111.0): paling cepat 4 jam setelah aplikasi pertama dibuka atau setelah pop-up lain, dan sekali lagi seminggu kemudian hanya bila gamenya belum pernah dimainkan. Tombolnya ke menu Game.

### 0.0.14 Kartu premi di ringkasan penawaran (v2.110.1)

Pemilik 31 Desember 2026: kotak premi berwarna hitam tidak menarik. Penggantinya `ui/QuotePremiumCard.tsx`, gayanya di `agent-bukit.css` bagian 12.

- **Tidak ada kartu hitam atau abu pekat** di Apps Mitra, juga untuk angka. Angka utama tampil di langit hijau dengan bukit kertas, sekeluarga dengan kepala Beranda dan Dompet.
- **Satu angka besar per layar.** Premi dasar dan potongan diskon tampil sebagai baris di lembar putih, bukan sebagai huruf kecil di samping angkanya, dan hanya bila angkanya berbeda dari angka besar.
- **Kartunya tidak menghitung.** Angka dan batas diskon datang dari `AgentQuoteBuilder`. Ringkasan produk baru memakai kartu yang sama, dengan kolom tambahan lewat `children`.
- Layar beli kendaraan tetap memakai baris total di bilah bawah. Kartu ini tidak dipasang di sana supaya layar beli tidak ramai.

### 0.0.15 Lembar rincian premi (v2.113.0)

Pemilik 31 Desember 2026: rincian premi di kalkulator dan order polis dibuat elegan, detail, berlogo asuransi, satu layar utuh, dan bisa diunduh sebagai gambar. Komponennya `components/shared/premium/PremiumSlip.tsx`, isinya `services/premiumSlip.ts`.

- **Satu lembar, tiga pintu.** `PremiumSlipCard` untuk layar yang memang membahas premi (Hitung cepat, Kalkulator), `PremiumSlipPeek` untuk layar yang padat (langkah akhir order, rincian order), `PremiumSlipOpen` atau total di bilah bawah untuk layar yang angkanya sudah besar (Buat penawaran). Semuanya membuka lembar satu layar yang sama.
- **Setiap komponen satu baris.** Premi dasar, bengkel resmi, banjir, gempa, huru-hara, dan seterusnya tidak digabung. Persennya di samping namanya, bukan di baris kedua. Jumlah barisnya selalu sama dengan totalnya.
- **Muat satu layar.** Lembarnya dirapatkan, lalu diperkecil sampai 85%. Lebih kecil dari itu hurufnya sulit dibaca, jadi lembarnya digulir.
- **Tombol di bawah**, dekat ibu jari: tutup di kiri, unduh di tengah. Kepala lembar tidak ditutupi tombol.
- **Logo di kartu putih** 156 x 78 px yang bertumpu di tepi bukit, juga di mode gelap, supaya warna resminya tidak berubah. Tanpa logo: huruf depannya.
- **Gambarnya untuk dikirim ke nasabah**, jadi komisi, nama nasabah, pelat, dan nomor telepon tidak ada di sana.

## 0. Arah A "Hijau Hutan Premium" (v2.33.0)

Dipilih pemilik pada 16 Desember 2026 dari dua arah yang diajukan dalam audit UI Apps Mitra. Token tinggal di `src/styles/agent-terrace.css` §0 dengan awalan `--ag-*`; komponen memakai `--spc-*` yang dipetakan ke token ini di mode terang. Mode gelap belum diubah (tahap berikutnya).

### 0.1 Warna (14 token)

| Token | Nilai | Dipakai untuk |
|---|---|---|
| `--ag-brand-900` | `#0E3B22` | Pita kepala Beranda dan Profil, kartu gelap |
| `--ag-brand-700` | `#187038` | Tombol utama, tautan, tab aktif |
| `--ag-brand-500` | `#3E9A5C` | Grafik, ikon aktif |
| `--ag-brand-100` | `#E4F1E8` | Latar ubin ikon, pita layar selain Beranda |
| `--ag-leaf` | `#7DB843` | Aksen kecil dari logo (bukan teks) |
| `--ag-gold-700` | `#9A6A12` | Teks angka komisi dan koin, **hanya** di atas kartu putih (4.73:1) |
| `--ag-gold-500` | `#E0A23A` | Isian emas (tombol tarik dana, lencana); teks di atasnya ink-900 |
| `--ag-gold-100` | `#FCF1DC` | Latar lencana emas |
| `--ag-ink-900` | `#15201A` | Teks utama |
| `--ag-ink-600` | `#4B5A52` | Teks kedua |
| `--ag-ink-400` | `#5E6D65` | Teks kecil dan keterangan (5.45:1 di putih) |
| `--ag-line` | `#E5EAE6` | Garis dan batas |
| `--ag-canvas` | `#F7F8F6` | Kanvas aplikasi |
| `--ag-danger` | `#C93C3C` | Galat dan tindakan berisiko |

Aturan: tidak ada biru, tidak ada abu kebiruan untuk teks; semua teks lolos WCAG AA 4.5:1 di latarnya. Emas hanya untuk uang (komisi, koin, tarik dana), bukan dekorasi.

### 0.2 Huruf, jarak, sudut, bayangan

- Inter, dua bobot: 500 isi, 700 judul dan angka. Angka uang tabular (`ag-num`).
- Skala (ukuran/tinggi baris): 28/34 angka utama, 20/26 judul layar, 16/22 isi besar, 14/20 isi, 12/16 keterangan. Tidak ada teks di bawah 11 px, tidak ada label HURUF BESAR SEMUA.
- Jarak kelipatan 4 (`--ag-space-1` … `--ag-space-8`).
- Sudut: tombol 12, kartu 16, lembar dan kartu saldo 24.
- Dua tingkat bayangan hijau lembut: `--ag-shadow-1` (kartu), `--ag-shadow-2` (kartu saldo, lembar).

### 0.3 Aturan kunjungan pertama

- Sebelum masuk, formulir login tidak boleh tertutup: tidak ada lembar "Pasang aplikasi" yang menutupi layar dan tidak ada notifikasi "Pembaruan tersedia" (`auth.tsx`, `AppUpdateNotification.tsx`). Sejak v2.70.0 (permintaan owner 24 Des 2026) boleh ada satu kartu pasang kecil di bawah layar (`AgentInstallBanner`), hanya saat formulirnya terbuka, tidak di layar depan (§0.0.11): logo SurePath, satu tombol Pasang, bisa ditutup, tunda 7 hari per versi. Tombolnya menjalankan pemasangan asli atau membuka panduan bergambar.
- Setelah masuk, paling banyak satu gangguan per kunjungan. Kunjungan pertama setelah mendaftar tidak punya gangguan sama sekali: ajakan pasang (`AgentInstallNudge`) mulai sehari kemudian.
- Angka di Beranda hanya dari data nyata. Tidak ada angka perkiraan seperti "Estimasi GWP" (dihapus v2.33.0).

### 0.4 Tahap revamp

1. **Fondasi (v2.33.0):** token di atas, satu panduan gaya, perbaikan kunjungan pertama, hapus Estimasi GWP, foto hero di dalam kartu saldo.
2. **Wajah utama:** ikon dan ilustrasi baru, Beranda enam blok, dock "Jual", foto onboarding.
3. **Alur uang:** Jual, Dompet, Polis.
4. **Sisanya:** layar dan keadaan (kosong, galat, memuat) yang tersisa, mode gelap.

## 1. Prinsip

1. **Satu aksi dominan per layar.** Beranda: "Jual polis". Tidak ada dua tombol utama bersaing.
2. **Uang dan produk di atas lipatan.** Saldo/komisi dan rel produk harus terlihat tanpa menggulir di layar 390×844. Hero dekoratif berada di bawahnya, bukan di atasnya.
3. **Setiap kartu menjual.** Kartu produk menampilkan alasan bertindak (lencana komisi), bukan hanya nama.
4. **Hari ini dulu.** Hal yang butuh tindakan (draf penawaran, komisi menunggu bayar, perpanjangan jatuh tempo) muncul sebelum fitur umum.
5. **Tenang dan tepercaya.** Konteks OJK dan DOKU: tidak ada gaya stiker/starburst, tidak ada biru jenuh, tidak ada kepadatan ritel.

## 2. Persyaratan minimum (wajib lolos sebelum rilis)

| # | Persyaratan | Cara memeriksa |
|---|---|---|
| R1 | Di Beranda, saldo dan rel "Jual sekarang" terlihat penuh di 390×844 tanpa gulir | Screenshot Playwright |
| R2 | Kartu produk yang punya riwayat komisi menampilkan "Rata-rata Anda X%". Tanpa riwayat: **tidak ada lencana**. Tarif tidak boleh dikarang | Tinjau `ownRateByProduct` di `AgentHome.tsx` |
| R3 | Blok "Perlu ditindak hari ini" hanya tampil bila ada isi nyata; tiap baris membuka layar tujuan | Uji manual dengan draf/komisi PENDING |
| R4 | Bar bawah menutup penuh sampai tepi bawah layar; tidak ada isi yang terbaca di bawahnya | Screenshot setelah gulir |
| R5 | Asisten Pathy tidak menutupi nominal, tombol, atau lencana: peluncur melayang disembunyikan di Beranda (kartu Pathy sudah ada) dan menyingkir saat menggulir turun di layar lain | Gulir layar daftar |
| R6 | Angka uang memakai angka tabular (`ag-num`), bukan monospace | `grep "font-mono" components/agent` hanya boleh untuk kode/nomor dokumen |
| R7 | Satu sumber data untuk angka yang sama; tidak ada "0 polis" di sebelah daftar yang berisi | Bandingkan stat dan daftar |
| R8 | Palet Bersih (§0.0) di mode terang: kanvas `#F5F5F5`, kepala layar dan kartu putih, tanpa latar kehijauan; hijau hanya untuk aksi dan keadaan aktif; emas hanya untuk uang; tanpa biru. Nada kategori sun/clay/jade/plum (`--agt-*`) tetap untuk ubin ikon | `services/__tests__/agentBersih.test.tsx`; screenshot layar terang |
| R9 | Teks antarmuka Bahasa Indonesia; label tidak terpotong ("Perpanja…") | Tinjau di 360 px |
| R10 | Gerak menghormati `prefers-reduced-motion` dan `prefers-reduced-transparency` | Sudah ditangani di `agent-glass.css` |
| R11 | Rasa aplikasi: tidak bisa pinch/double-tap zoom di semua layar aplikasi, termasuk halaman masuk dan setelah navigasi SPA dari `/`, dan kolom isian minimal 16 px | `APP_PATHS` di `services/appViewport.ts`; uji `pathyService.test.ts` ("app viewport lock") dan `tests/agentApp.spec.ts` |
| R12 | Dock selalu menunjukkan posisi: bukit naik di bawah tab aktif + label tebal; layar dari menu atas menyalakan tab induknya (`DOCK_PARENT`) | Screenshot Klien/Klaim: Beranda menyala |
| R14 | Dock menyingkir saat gulir turun dan kembali utuh saat gulir naik; tidak menyingkir saat lembar menu atau pintasan terbuka (`useAutoHideNav`, v2.30.0) | `services/__tests__/navAutoHide.test.tsx` |
| R13 | Radius (§0.2): tombol 12 px, kartu 16 px, lembar dan kartu saldo 24 px, chip penuh. Tidak ada kotak bersudut tajam. Kartu lama 20 px dipindah bertahap di tahap 2–4 | Screenshot 12 layar |

## 3. Urutan Beranda (baku)

1. Kepala bukit (saldo dan sapaan) dengan bar atas: Pathy, notifikasi, akun
2. Baris aksi: Jual polis, Tarik, Riwayat, Klaim (mitra aktif saja)
3. Kartu "Jual polis pertama Anda" (mitra baru), atau langkah akun yang belum selesai
4. "Hari ini, N hal" (`AgentToday`): perpanjangan, draf, komisi menunggu
5. Pilihan Produk dan Menu cepat, lalu kartu "Sambil menunggu"
6. Angka bulan ini, Kinerja Anda, promo, Komisi terbaru (mitra aktif saja)

Layar baru mengikuti urutan ini: aksi dan uang dulu, edukasi belakangan.

## 4. Yang diadopsi dari Astro dan statusnya

| Pola | Status |
|---|---|
| Rel produk satu ketukan menuju penawaran | Ada; dinaikkan ke posisi 3 |
| Lencana komisi di kartu produk | Selesai (tarif riil milik mitra) |
| Blok "Hari ini" | Selesai (perpanjangan, draf, komisi menunggu dalam satu daftar, `AgentToday`, v2.76.0) |
| Asisten berlabel yang tidak menutupi konten | Selesai: Pathy di bar atas (v2.76.0) |
| Satu kolom cari di atas ("Cari klien, polis, plat") | **Belum**; kandidat PR berikutnya |
| Banner carousel kecil (target bulanan, tantangan tier) | **Belum**; kandidat PR berikutnya |

## 5. Yang sengaja tidak diadopsi

- Biru jenuh dan gaya stiker/starburst.
- Kepadatan ritel (banyak harga coret, kupon bertumpuk).
- Ilustrasi, ikon, dan aset merek Astro. Tidak boleh disalin.

## 6. Cara memperbarui standar ini

Ubah persyaratan hanya bersama bukti (screenshot atau uji). Tambahkan baris ke `docs/CHANGELOG.md` dan perbarui tabel R1–R10 di sini.
