# SurePath - Changelog

## v2.115.0 - 2027-01-01

### Website pemasaran: tiga pintu dan tulisan yang sesuai dengan yang dikerjakan SurePath

- **Tiga pintu**: Beranda kini ditujukan ke perusahaan (bank, fintech, perusahaan pembiayaan, pemilik armada), mitra, dan perusahaan asuransi. Bagian untuk nasabah dihapus karena portal nasabah sedang ditutup. Menu atas: Home, Perusahaan, Mitra, Perusahaan Asuransi, Teknologi AI, Tentang.
- **Halaman baru `/perusahaan`**: premi tiap unit dari tarif OJK, impor armada dari Excel, foto STNK dibaca AI, pemeriksaan foto survei, Kalender Armada, klaim, dan cara mulai lewat WhatsApp atau email. Masuk sitemap dan prerender.
- **Tulisan diperiksa terhadap kode dan server**: klaim yang tidak berjalan dihapus (pembayaran online, rata-rata klaim, pelatihan online, prospek gratis, harga perjalanan, white-label), tarif OJK di blog disamakan dengan `services/ojkRates.ts`, halaman Mitra, Perusahaan Asuransi, Karir, Cara Kerja, Tentang, dan Teknologi AI ditulis ulang.
- **Sapaan "Anda"** di semua halaman pemasaran, sesuai panduan desain §26.
- **Keamanan dependensi**: `ws` naik ke 8.23.4 di `package-lock.json` karena ada peringatan keamanan baru untuk versi 8.23.1 (dipakai pustaka AI di server).
- **WhatsApp ikut saklar v2.108.1**: tombol di halaman `/perusahaan` dan ajakan konsultasi di Kontak memakai `surepathWhatsAppUrl()`; selama WhatsApp SurePath dimatikan, semuanya lewat email halo@.
- **Indeks**: lima produk "Segera hadir" dan halaman Karir tidak diindeks lagi; judul, deskripsi, `llms.txt`, dan isi `noscript` diperbarui.

### Website pemasaran: warna segar dan tulisan yang lebih ringkas

- **Tidak lagi putih polos** (permintaan pemilik): hero memakai langit hijau muda dengan cahaya kuning matahari, matahari kertas, daun kertas yang melayang pelan, dan tiga lapis bukit kertas di tepi bawah. Hijau hutan dari logo jadi pita penuh untuk "Cara beli" dan kartu ajakan terakhir, kuning muda untuk "Hitung premi", hijau daun muda untuk bagian Pathy dan bagian kedua di semua halaman. Footer kini hijau hutan dengan bukit di atasnya.
- **Bingkai video transparan**: gambar bingkai kertas digambar ulang tembus pandang di luar bingkai (berkas baru `bingkai-kertas-*.webp`, 26 sampai 45 KB): kertas bingkai, pohon, dan mobil tetap utuh, bayangannya hijau gelap tanpa pinggiran pucat. Video kini dipotong tepat di lubang bingkai dengan topeng `bingkai-lubang.png` (6 KB), jadi tidak keluar dari kertasnya di atas latar berwarna, dan kotaknya dipasang pas di lubang supaya isi video lebih banyak terlihat.
- **Kartu pilihan berwarna**: kartu tiga pintu punya warna lembut yang memudar pelan ke bawah, tanpa garis tegas yang memotong judul.
- **Semua halaman**: hero tiap halaman, Blog, dan Kalkulator ikut memakai latar langit dan daun. Komponen baru `PaperHills`, `PaperLeaves`, dan `PaperSun` di `src/pages/site/kertas.tsx`; daun berhenti bergerak saat gerak dikurangi, dan daun di sisi kiri disembunyikan di HP supaya tidak berada di belakang tulisan.
- **Tulisan diperiksa ulang**: halaman Teknologi AI dipangkas dari delapan kemampuan dan enam pengaman yang panjang menjadi lima kemampuan dan tiga pengaman dalam bahasa sehari-hari. Fitur untuk produk kesehatan yang belum dijual dan alat internal tidak lagi ditampilkan. Tahun berdiri yang tidak bisa dipastikan dihapus dari halaman Tentang, janji yang tidak ada di produk (laporan berkala, konsultasi tanpa target penjualan) diganti yang benar ada, salah ketik "berijin" diperbaiki.
- **Hanya tampilan dan tulisan**: login, pendaftaran, pembayaran, dan data tidak berubah. Tidak ada paket baru.

## v2.113.0 - 2027-01-01

### Rincian premi satu lembar, berlogo asuransi, bisa diunduh sebagai gambar

Permintaan pemilik 31 Des 2026: rincian premi di kalkulator dan order polis lebih elegan, detail, menampilkan logo asuransi yang dipilih, satu bagian dalam satu layar utuh, dan bisa diunduh menjadi gambar.

- **Satu lembar untuk semua layar** (`components/shared/premium/`): logo asuransi, kendaraan, harga pertanggungan, setiap komponen satu baris dengan persennya, biaya, diskon, lalu total. Dipakai di Hitung cepat, Kalkulator, Buat penawaran, langkah akhir order, rincian order, dan kalkulator website.
- **Satu layar utuh**: lembarnya dirapatkan lalu diperkecil paling banyak 15% sampai muat tanpa menggulir. Di HP yang sangat kecil lembarnya tetap bisa digulir, supaya hurufnya terbaca.
- **Unduh gambar**: PNG lebar 1080 piksel, dibuat di perangkat dari data yang sama. Di iPhone lewat lembar bagikan (Simpan Gambar), di Android dan laptop langsung terunduh. Tidak memuat nama nasabah, nomor polisi, KTP, NPWP, nomor telepon, atau komisi mitra.
- **Jumlahnya selalu cocok**: bila jumlah baris berbeda dari total yang ditagih, selisihnya ditulis sebagai baris sendiri.
- **Logo**: dari data asuransi, lalu logo resmi di `public/insurer-logos`, lalu huruf depannya. Tidak ada logo tebakan.
- **Kalkulator website** memakai hitungan tarif OJK yang sama dengan aplikasi (`services/ojkRates.ts`) beserta biaya polis dan materai. Sebelumnya tabelnya sendiri, jadi angkanya bisa berbeda dari aplikasi. Keterangan wilayahnya ikut disamakan.
- **Order lebih dari satu tahun**: premi tahun berikutnya tidak lagi tertulis sebagai tambahan usia mobil.
- Rumus premi, diskon, dan komisi tidak berubah. Tidak ada perubahan server, database, atau paket baru.
- **Uji**: `premiumSlip.test.tsx`, `agentQuickQuote.test.tsx`.

## v2.112.0 - 2027-01-01

### Operator bekerja di Admin, tanpa urusan uang

Pilihan pemilik 30 Des 2026: aplikasi Operator yang terpisah dilebur ke Admin.

- **Satu tempat kerja**: akun Operator masuk lewat `/admin` dan memakai Meja kerja yang sama dengan Admin, dengan lima menu: Beranda, Order polis, Klaim, Prospek kontak, dan Daftar mitra. Alamat lama `/operatorapp` diteruskan ke sana, jadi bookmark dan ikon di HP tetap jalan.
- **Order**: meninjau, menyetujui, menolak, dan mengirim ke asuransi. Penerbitan polis dikerjakan Admin; ordernya tampil sebagai "Menunggu Admin".
- **Klaim**: mencocokkan berkas, meminta dokumen, lalu meneruskan ke Admin untuk diputuskan.
- **Mitra**: daftar mitra dengan pencarian, pendaftaran, dan pemeriksaan tiga foto verifikasi (KTP, selfie, buku tabungan). Pemeriksaan foto ini sekarang juga ada di berkas mitra untuk Admin.
- **Uang**: pembayaran, penarikan, komisi, dan angka bisnis dikerjakan Admin dan Keuangan. Batasnya dijaga server (`_shared/operatorScope.ts`), bukan hanya menu.
- Menu Admin di luar izin sebuah akun tidak lagi digambar sekejap sebelum kembali ke Beranda.
- **Pemasangan**: web lebih dulu, lalu `data-gateway`, lalu migrasi `20261231090000`. Berkas aplikasi Operator yang lama dihapus di rilis terpisah setelah ini stabil.
- **Uji**: `operatorScope`, `operatorDiAdmin`, `appIsolation`, `portalNasabah`.

## v2.111.0 - 2026-12-31

### Pop-up ajakan main di Apps Mitra

Permintaan pemilik 31 Des 2026: pop-up bergaya iklan yang memberi tahu ada game yang bisa dimainkan, hanya di aplikasi.

- **Adegannya** satu taman kertas dari gambar game yang sudah ada: huruf "MAIN DULU" dibalik seperti Tebak Kata, balok ditumpuk, kuda catur mengambil bidak, ular makan mangga lalu kancil tertawa, dan ubin kedelapan menutup barisnya. Delapan ubin, delapan game. Tidak ada gambar baru yang diunduh selain 97 KB yang juga dipakai gamenya.
- **Tombolnya** "Buka Game" langsung ke menu Game. Menutup sendiri setelah 10 detik, dengan cara tutup yang sama seperti ucapan Tahun Baru.
- **Kapan tampil**: hanya di Beranda, paling cepat 4 jam setelah aplikasi pertama kali dibuka atau setelah pop-up lain. Sekali lagi seminggu kemudian hanya bila gamenya belum pernah dimainkan di HP itu, lalu tidak pernah lagi.
- Tidak menjanjikan hadiah. Tidak ada perubahan server atau database.
- `/agapps?popup=game` membukanya untuk dilihat.
- **Uji**: `popupIklan`, `popupIklanKartu`, `tests/popupIklan.spec.ts`.

## v2.110.1 - 2026-12-31

### Apps Mitra: kotak premi hitam di Buat penawaran diganti

Permintaan pemilik 31 Des 2026: kotak premi berwarna hitam di aplikasi tidak menarik, minta diganti.

- **Kartu premi** (`components/agent/ui/QuotePremiumCard.tsx`): angkanya besar di langit hijau, bukit kertas turun ke lembar putih yang memuat kolom diskon, lalu premi dasar dan potongannya begitu ada diskon. Tombol Cetak PDF dan Lanjut Beli Polis tetap terlihat tanpa menggulir di HP 390 x 844. Dipakai di ringkasan penawaran kendaraan dan produk lain (Perjalanan, PA, Gadget).
- **Kolom diskon lebih mudah dipakai**: tingginya 48 px, berlabel "Diskon untuk nasabah", batasnya tertulis di bawah label, dan isinya langsung terpilih saat diketuk. Sebelumnya mengetik 5 di depan angka 0 terbaca 50, lalu dipotong ke batas 25%. Hurufnya 17 px, jadi iPhone tidak memperbesar layar.
- **Keterangan 10 px** di kotak lama kini 13 px, dan persennya memakai koma.
- Hitungan premi, batas diskon, PDF, dan isi pesan tidak berubah. Tidak ada perubahan server atau database.
- **Uji**: `quotePremiumCard.test.tsx`.

## v2.110.0 - 2026-12-31

### Pop-up Tahun Baru di website dan Apps Mitra

Permintaan pemilik 31 Des 2026: pop-up bergaya iklan untuk ucapan Tahun Baru, bergerak, menutup sendiri setelah beberapa detik, dan bisa ditutup manual.

- **Adegannya**: malam terakhir 2026, mobil melaju di jalan, angka 6 berbalik menjadi 7, lalu tirai malam naik dan matahari terbit di atas "Selamat Tahun Baru 2027". Lapisan kertasnya sama dengan kartu ucapan yang sudah disetujui, 160 KB seluruhnya, dan baru diunduh setelah halamannya tenang.
- **Menutup**: sendiri setelah 12 detik dengan hitungan yang terlihat di tombol tutup, atau lebih dulu lewat tombol itu, area di luar kartu, atau Escape. Hitungannya berhenti selama kartunya disorot atau ditahan, dan seterusnya bila papan ketik dipakai.
- **Kapan tampil**: sekali di website dan sekali di Apps Mitra untuk tiap HP atau komputer, 31 Desember 2026 sampai 7 Januari 2027, lalu berhenti sendiri. Di Apps Mitra hanya di Beranda. Tidak pernah di layar masuk, PIN, beli, pembayaran, kontak, kalkulator, dan halaman hukum, dan tidak selagi ada lembar lain atau isian yang sedang diketik.
- **Satu pop-up sekali buka**: selama ucapannya tampil, lembar pasang aplikasi menunggu kunjungan berikutnya. Di website HP, tombol ucapannya langsung membuka pemasangan, dan bilah serta tombol Pasang tetap ada.
- `?popup=tahun-baru` di alamat website atau `/agapps` membuka ucapannya lagi untuk dilihat.
- Tidak ada perubahan server atau database. Yang disimpan hanya berapa kali sudah tampil, di perangkatnya.
- **Uji**: `popupIklan`, `popupIklanKartu`, `tests/popupIklan.spec.ts`.

## v2.108.1 - 2026-12-31

### WhatsApp SurePath dimatikan sementara, email halo@ jadi gantinya

- **Satu saklar** di `constants.ts`: `SUREPATH_WHATSAPP_ON` (sekarang `false`), `SUREPATH_WHATSAPP_PUBLIC`, dan `surepathWhatsAppUrl()`. Untuk menyalakan lagi cukup isi nomor resmi dan ubah saklarnya.
- **Website**: tombol WhatsApp melayang, kartu WhatsApp di Kontak, tombol "Beli/Daftar minat lewat WhatsApp" di halaman produk, kirim penawaran dari Kalkulator, dan tombol di layar portal nasabah ditutup kini disembunyikan atau diganti email. Ajakan WhatsApp di teks Pengaduan, Pembatalan, FAQ Tentang, deskripsi halaman Kontak, dan nomor di `llms.txt` dihapus.
- **Aplikasi**: tombol lapor klaim di Portal Perusahaan (sebelum portal klaim aktif) dan pilihan chat WhatsApp di Pathy kini lewat email dengan perusahaan dan maksudnya di subjek. Tombol WhatsApp mitra untuk berbagi penawaran, SPPA, polis, atau undangan ke nasabah tidak berubah.
- Tes baru `whatsappSurepathMati.test.ts`; tes portal nasabah dan menu Klaim mengikuti perilaku baru.

## v2.108.0 - 2026-12-31

### Jejak aktivitas: satu catatan untuk email, pengajuan, uang, akses, dan pengaturan

Permintaan pemilik 31 Des 2026: log yang lengkap, supaya setiap email, pengajuan, dan transaksi bisa dipertanggungjawabkan dan ditelusuri.

- **Satu jejak per order**: siapa mengajukan, memeriksa, menolak, memperbaiki, menerbitkan, membayar, dan email apa yang dikirim, berurutan dengan pelaku dan waktunya. Dicari dengan nomor order, nama mitra, asuransi, atau alamat email.
- **Kabar email sampai ke penerima**: dikirim, sampai, tertunda, atau ditolak, langsung dari Resend.
- **Hanya bisa ditambah**: tidak ada peran yang bisa mengubah atau menghapus catatannya. Setiap 10 menit disegel, setiap hari diperiksa ulang, dan sidiknya ikut di laporan harian.
- **Data yang dibuka dan diunduh** admin dan asuransi ikut tercatat, begitu juga permintaan yang ditolak.
- **Tanpa data rahasia**: kata sandi, kode, isi dokumen, serta nomor KTP, NPWP, dan rekening tidak pernah masuk jejak.
- **Admin > Jejak aktivitas** memakai layar baru. Dari berkas order ada tombol "Lihat jejak lengkap". Tampilan per pengguna tetap ada.
- **Jadwal server** memakai rahasia yang tinggal di Vault dan bisa diganti kapan saja.
- **Kabar ke nasabah lewat email**: tiga layar yang menyebut WhatsApp kini menyebut email, dan ringkasan harian WhatsApp menunggu sampai pengirimnya tersambung (`_shared/waReady.ts`).
- **Panduan** di `docs/JEJAK.md`. **Uji**: `jejak.test.ts`, `jejakBerkas.test.tsx`, `tests/adminJejak.spec.ts`.

## v2.107.0 - 2026-12-31

### Beli mobil: layar lebih lega dan panduan untuk mitra baru

Permintaan pemilik 30 Des 2026: rapikan layar beli mobil, dan arahkan mitra yang baru pertama memakai langsung di tombolnya, lalu penunjuknya pindah sendiri ke langkah berikutnya.

- **Panduan penunjuk**: satu titik di Beranda dan lima di alur beli (kamera STNK, Pilih Asuransi, daftar asuransi, dokumen kendaraan, data pemegang polis). Satu kalimat per titik, bisa dilewati, sekali per akun di HP itu, dan bisa diulang lewat "Lihat panduan" di daftar langkah. Tidak menutupi isian, sembunyi saat papan ketik atau lembar terbuka, tanpa gerak bila HP meminta gerak dikurangi, dan terbaca pembaca layar.
- **Langkah 1 lebih lega**: perluasan, bengkel resmi, TPL, dan kecelakaan diri kini satu baris "Perlindungan tambahan" yang membuka lembar dengan total bayar. Profil risiko underwriting ringkas, semua nilainya tetap tertulis, dan terbuka sendiri untuk mobil baru.
- **Diperbaiki**: memilih "Sudah, foto mobil wajib" pada mobil baru kini langsung menghitung ulang syarat asuransi, jadi kartu foto langsung wajib. Sebelumnya hasilnya baru berubah setelah isian lain diubah (server tetap memeriksa ulang saat order dikirim).
- Tidak ada perubahan server atau database. Yang disimpan panduan hanya daftar titik yang sudah dilewati, di HP.

## v2.106.2 - 2026-12-31

### Apps Mitra: gaya dasarnya termuat lagi saat dibuka langsung

- **Yang terlihat sebelumnya**: saat Apps Mitra dibuka dari ikonnya atau langsung di `/agapps`, beberapa tombol dan kolom cari bersudut siku, tombol Pathy di bilah atas kosong, dan label status kehilangan warnanya. Lewat situs tampilannya benar.
- **Penyebab**: `src/styles/sp-clear.css` (token `--spc-*`) hanya diimpor `index.tsx`, tidak oleh `src/entries/boot.tsx` yang dipakai halaman portal. Server pengembangan melayani `index.html` untuk semua alamat, jadi tidak terlihat di sana.
- **Perbaikan**: `boot.tsx` mengimpor berkas yang sama, dengan urutan yang sama.
- **Uji**: `entryStyles.test.ts` membandingkan gaya dasar `index.tsx` dan `boot.tsx`, dan memastikan semua pintu masuk portal lewat `boot.tsx`.

## v2.106.1 - 2026-12-31

### Statistik kunjungan menyimpan bentuk halaman saja

- Halaman dengan alamat pribadi (review, e-polis, SPPA, penawaran) dicatat sebagai `/review/:id` dan sejenisnya, sama seperti yang dikirim ke analitik sejak Desember. Isi setelah `?` dan `#` tidak ikut disimpan.
- Halaman biasa dan artikel blog tetap tercatat dengan alamat lengkapnya, jadi daftar halaman teratas di Admin tidak berubah.
- Paket `ws` naik ke 8.23.4 mengikuti pemeriksaan dependensi.
- **Uji**: `pageViewPrivacy`.

## v2.106.0 - 2026-12-31

### Layar masuk B2B, asuransi, dan admin: masing-masing punya layarnya sendiri

Permintaan pemilik 31 Des 2026 ("terapkan itu ke login yang lainnya, sesuaikan jika mengakses dari laptop, harus mempunyai login screen masing-masing"). Layar masuk mitra tetap seperti v2.102.0.

- **B2B, "Armada"** (`FleetArt.tsx`): foto udara lahan parkir sepenuh layar, formulirnya di petak yang kosong. Menyorot mobil menunjukkan nomor unitnya; menekannya menandai mobil itu dan mengirim gelombang hijau ke seluruh armada. Gelombang yang sama berjalan selama menunggu server, dan berkedip kuning bila ditolak.
- **Asuransi, "Meja kerja"** (`DeskArt.tsx`): berkas pengajuan di atas meja kayu, dan formulirnya selembar kertas di sampingnya. Empat centang tertulis saat dibuka. Cap DISETUJUI turun setelah kodenya diterima server, lingkaran kuning tergambar di kolom keputusan bila ditolak.
- **Admin, "Kabut pagi"** (`MistArt.tsx`): hutan berkabut dengan jam besar, seperti layar kunci komputer. Kabutnya menipis saat kolom diisi dan terbuka saat berhasil. Layarnya tidak menyebut isi portalnya.
- **Disusun untuk laptop dulu**: kolomnya utuh tanpa menggulir mulai 1280 x 600 sampai 1920 x 1080, lalu susunan sendiri untuk tablet dan HP.
- **Foto**: tiga foto berlisensi bebas (Unsplash), AVIF 13 sampai 199 KB menurut layarnya dan mulai diunduh bersama kode layarnya. Tanpa merek mobil. Asal dan perubahannya di `public/art/LICENSE.md`.
- **Diperbaiki**: tombol Google di layar admin hilang setelah membuka "Lupa kata sandi?" lalu kembali. Kode dari email di B2B dan admin diperiksa sendiri begitu lengkap, seperti di Apps Mitra. Huruf halaman admin kini dari server sendiri, bukan Google Fonts.
- **Tidak berubah**: cara masuk, pemeriksaan peran, batas percobaan, kode, server, dan database.
- **Uji**: `loginPortal.test.tsx`, `loginPagesUiAndSecurity`, `b2bLoginMotion`, `tests/portalLogin.spec.ts` (enam ukuran layar). Gerak berhenti bila perangkat meminta gerak dikurangi.

## v2.105.0 - 2026-12-31

### Beli mobil: STNK dulu, mobil baru cukup BAST, NPWP untuk perusahaan, foto dinilai lebih lengkap

- **STNK mengisi lebih banyak.** Nama pemilik di STNK kini mengisi nama pemegang polis bila masih kosong, dan pemilik berbadan usaha (PT, CV, koperasi, yayasan, Tbk) langsung memilih mode perusahaan.
- **Mobil baru tanpa STNK cukup BAST/BSTK.** Layar pertama punya pilihan "Mobil baru, belum ada STNK?". Plat boleh kosong, 5 foto mobil tidak perlu bila BAST/BSTK masih dalam batas asuransi (OONA: 7 hari kerja), dan kartu foto dilipat menjadi "Foto mobil tidak perlu".
- **Mobil baru yang sudah punya STNK tetap wajib 5 foto.** Aturan underwriting bersama (`hasStnk`) menjawab PHOTOS untuk kasus ini, di layar dan di server. Asuransi tanpa aturan non-survei (Astra, Tugu, Zurich saat ini) tetap meminta foto.
- **Nasabah perusahaan memakai NPWP.** Di data nasabah ada pilihan Perorangan / Perusahaan (PT/CV). Perusahaan mengisi NPWP 15 atau 16 digit dan foto NPWP, tanpa tanggal lahir dan pekerjaan. Server menerima NPWP sebagai pengganti NIK dan tidak menyimpan NPWP di kolom NIK. SPPA, ekspor, admin dan portal asuransi menampilkan NPWP. Pilihan ini hanya muncul bila server sudah mendukungnya (`get_order_capabilities`).
- **Penilaian foto.** Peringkat A sampai E dari skor (tanpa mengubah poin atau batas 80), daftar kondisi awal kendaraan (penyok, baret, lecet) untuk asuransi, baca antar foto kini mencakup sisi kiri, dan foto yang persis sama di order lain dicari dengan sidik SHA-256 sehingga tetap tertangkap walau hash visual gagal.
- **Berkas yang gagal diunggah terlihat.** Layar order terkirim menyebut berkas yang belum terunggah dan apa yang perlu dilakukan.
- Tidak ada tabel atau kolom database baru. NPWP disimpan sebagai dokumen OTHER dengan jenis NPWP.

## v2.104.1 - 2026-12-31

### Email: gambar kartu dimuat dari alamat produksi di Vercel

- Gambar desain email kini diambil dari situs yang sama lewat alamat produksinya di Vercel, supaya aplikasi email seperti Gmail bisa memuatnya. Tautan dan tombol tetap ke myinsurepath.com.

## v2.104.0 - 2026-12-31

### Email: satu desain kartu untuk tiap jenis kabar, isinya bisa diganti

Permintaan pemilik 31 Des 2026: semua email selain kartu ucapan tampil lebih estetik, berbeda menurut subjeknya, dan desainnya tersimpan untuk email berikutnya.

- **Sepuluh desain kertas berlapis**: polis, sambutan, pengajuan, perbaikan, pembayaran, pengingat, klaim, keamanan, kabar, dan laporan. Susunannya sama, ilustrasi dan warnanya berbeda.
- **Terpasang di semua email otomatis**, laporan harian, email pengajuan ke asuransi, dan enam surat bawaan Supabase Auth. Subjek, penerima, dan aturan kirimnya tidak berubah, dan tidak ada data baru di dalam email.
- **Desain dipilih sendiri** dari jenis emailnya. Kabar order ke Admin dan pengumuman mengikuti kata di subjeknya. Email baru yang belum didaftarkan juga selalu mendapat desain.
- **Admin, menu Email**: desain kartu bisa diganti per template dan per pengumuman, di samping teks yang sudah bisa diubah. Pratinjaunya langsung mengikuti.
- **Tetap terbaca** saat gambar diblokir: judul, rincian, kode, dan tombol semuanya teks. Tidak ada pelacak atau gambar dari luar domain SurePath. Penolakan dan kode keamanan memakai kartu yang tenang.
- **Tidak bisa menahan kiriman**: kalau kartunya gagal dirakit, isinya tetap terkirim sebagai email polos. Laporan harian dan email pengajuan ke asuransi kini juga membawa versi teks.
- **Laporan harian** memakai istilah sehari-hari di emailnya, misalnya "Nominal pembayaran tidak cocok".
- **Satu sumber**: surat Auth, template Resend untuk email manual, dan surat sekali kirim dibuat dari desain yang sama (`scripts/build-email-templates.ts`). Panduannya di `docs/EMAIL_DESIGN.md`.
- **Uji**: `emailDesigns.test.ts` (desain tiap email, kata di subjek, kontras, ukuran, gambar, escape), `adminEmailCrmView.test.tsx`, dan uji email yang sudah ada.

## v2.102.0 - 2026-12-31

### Apps Mitra: layar depan dan layar masuk baru dengan foto asli

Permintaan pemilik 31 Des 2026 ("tampilan login terlalu polos").

- **Layar depan** (`AgentCover.tsx`) di HP: foto mobil di jalan pegunungan saat senja sepenuh layar, satu kalimat, dan dua tombol. HP baru mendahulukan "Daftar jadi mitra"; tiga layar pengenalan pindah ke tombol "Cara kerjanya". HP yang pernah dipakai mendahulukan "Masuk", dan mitra yang diingat disapa dengan namanya.
- **Yang interaktif**: saat dibuka, cahaya hijau berjalan di pagar jalan sampai lampu mobilnya menyala. Menekan Masuk membuat lampunya berkedip, kameranya mendekat, dan formulirnya naik di atas foto yang sama. Foto bisa digeser dan mobilnya berkedip bila disentuh. Kata sandi ditolak menyalakan lampu hazard, di samping pesan yang sama seperti sebelumnya.
- **Satu foto untuk semua layar sebelum masuk** (`auth/PartnerStage.tsx`): masuk, daftar, lupa kata sandi, dan kode email. Malam hari fotonya menggelap. Laptop melihat fotonya sepenuh layar dengan kartu formulir di sampingnya.
- **Langsung ke formulir** seperti sebelumnya untuk tautan email, pesan galat, pendaftaran yang menunggu kode, HP miring, dan layar lebar.
- **Aset**: satu foto berlisensi bebas (Unsplash), 41 KB atau 107 KB menurut layarnya. Lambang mobil dihapus dan pelatnya bertulisan SUREPATH. Sumbernya di `public/art/LICENSE.md`.
- **Uji**: `agentLayarDepan`, `agentRevampFondasi`, `tests/agentScreens.spec.ts` (enam ukuran HP). Cara masuk, pendaftaran, pemeriksaan keamanan, persetujuan, log pendaftaran, server, dan database tidak berubah.

## v2.101.0 - 2026-12-30

### Website: memasang SurePath Apps dari HP jadi jelas sejak halaman pertama

Permintaan pemilik 30 Des 2026: calon mitra kesulitan menemukan cara memasang aplikasi dari website.

- **Lembar pasang terbuka sendiri** di HP: HP kertas berlapis yang miring mengikuti jari, ikon yang jatuh ke layar utama, dan pratinjau tiga layar asli aplikasinya saat ikon itu dibuka. Jalan keluarnya ("Lihat website dulu", silang, tarik ke bawah, atau sentuh latar) selalu terlihat. Muncul lagi setelah 1, 3, lalu 7 hari.
- **Selalu ada pintunya**: tombol Pasang di header dan bilah kecil di bawah layar, yang menyingkir saat halaman digulir ke bawah. Di halaman Mitra ada juga di samping tombol utama.
- **Panduan sesuai browsernya** (`services/ajakanPasang.ts`): satu tombol bila Chrome sudah siap, menu titik tiga Chrome bila belum, letak tombol Bagikan yang benar untuk Safari 26 dan versi lama, pindah ke Chrome dari browser di dalam aplikasi Android, dan salin tautan untuk iPhone. Bila Chrome siap selagi panduannya dibaca, panduan itu berubah menjadi satu tombol.
- **Batas dari browser**: situs tidak bisa memaksa pemasangan. Chrome baru menyerahkan pemasangan satu tombol setelah halaman disentuh dan dibuka sekitar 30 detik.
- **Diperbaiki**: tombol Pasang di menu website dulu tidak melakukan apa-apa di iPhone, browser di dalam aplikasi, dan Chrome yang belum siap. Website juga memasang aplikasi nasabah, bukan SurePath Mitra; sekarang manifestnya mengikuti halaman (`manifestSitus` di `services/pwaNavigation.ts`).
- **Alamat pendek** `myinsurepath.com/pasang` membuka website dengan lembar pasangnya.
- **Tidak terganggu**: tautan untuk klien (penawaran, SPPA, pembayaran, polis, review), portal, komputer, dan perayap mesin pencari. Pengunjung dari mesin pencari melihat isi halamannya dulu; lembarnya menyusul di halaman kedua. Halaman hukum tidak membuka lembar.
- **Ringan**: lembarnya potongan terpisah yang diunduh setelah halaman selesai dimuat, hanya transform dan opacity yang bergerak, dan semuanya diam bila HP meminta gerak dikurangi.
- **Uji**: `ajakanPasang.test.ts`, `pasangWeb.test.tsx`, `pwaNavigation.test.ts`, `pwaInstall.test.ts`, `tests/pasangWeb.spec.ts` (Android, iPhone, Instagram, lebar 320 sampai 412). Harga, komisi, alur order, server, dan database tidak berubah.

## v2.100.1 - 2026-12-31

### Portal nasabah ditutup sementara

Permintaan pemilik 30 Des 2026.

- **`/custapp`** menampilkan halaman singkat bahwa aplikasi nasabah ditutup sementara, dengan jalan menghubungi tim lewat WhatsApp atau email. Daftar, masuk, dan beli polis sebagai nasabah tidak ada di website, aplikasi yang sudah terpasang, maupun app toko.
- Tombol beli dan daftar minat di halaman produk website menuju tim di WhatsApp selama portal ditutup.
- **Tautan untuk klien tetap terbuka**: penawaran, persetujuan SPPA, pembayaran, e-polis, dan review asuransi tidak melewati portal ini.
- **Hapus akun tetap berfungsi**: nasabah masuk langsung di `/hapus-akun`, dan setelah masuk tetap di halaman itu.
- **Dibuka lagi dengan satu setelan** di `services/customerPortal.ts`. Daftar lengkapnya di `docs/PORTAL_NASABAH.md`.
- Kartu "Untuk nasabah" di Beranda website dulu menuju alamat yang tidak ada halamannya. Sekarang ke kalkulator premi, dan ke portal nasabah saat dibuka lagi.
- Portal mitra, B2B, operator, asuransi, dan admin tidak berubah. Harga, komisi, alur order, server, dan database tidak berubah.
- **Uji**: `portalNasabah.test.tsx` (58 uji, keadaan tertutup dan terbuka), `tests/e2e.spec.ts`.

## v2.100.0 - 2026-12-30

### Order mitra dari pengajuan sampai e-polis: tersimpan, bisa diperbaiki, dan semua pihak mendapat kabar

Permintaan pemilik 30 Des 2026.

- **Order tersimpan lagi**: `create_policy_order` mengirim semua kolom yang diminta database, dan tiga aturan tabel yang menolak isian benar sudah dilepas (`20261230160614_policy_orders_accept_new_orders.sql`). Bila penyimpanan gagal, mitra melihat bahwa sistemnya yang bermasalah, dan Admin langsung mendapat kabar beserta kode sebabnya.
- **Foto tersimpan lagi**: gambar disusun ulang di server tanpa pustaka luar (`_shared/fileUploadSecurity.ts`). Lokasi GPS, komentar, dan data tempelan dibuang; pikselnya tidak diubah.
- **Penolakan wajib beralasan**, dari asuransi maupun SurePath. Mitra membaca kalimat yang sama.
- **Asuransi bisa meminta** foto tambahan, foto ulang per sisi mobil, dokumen, atau menulis catatan lain. Kabarnya hanya sampai ke SurePath dan mitra pengajunya.
- **Mitra memperbaiki order yang sama** di Status Order: alasan dan foto yang diminta ada di atas, lalu foto, dokumen, data nasabah, atau nomor rangka bisa diganti dan ordernya dikirim ulang. Statusnya menjadi Pending sampai diputuskan lagi. Merek, tahun, nilai, wilayah, dan jaminan tidak bisa diubah karena menentukan premi. Paling banyak 10 kali kirim ulang.
- **Portal Asuransi**: order yang kembali ditandai "Sudah diperbaiki", dengan apa yang berubah dan foto barunya di atas. Batas 24 jam dihitung dari kiriman ulangnya.
- **Admin dan Operator** melihat giliran siapa sekarang dan riwayat perbaikannya.
- **SPPA**: bila isi yang sudah disetujui nasabah berubah, nasabah diminta menyetujui sekali lagi. Order yang sudah lunas tidak ditagih lagi, dan e-polis baru bisa terbit setelah persetujuan itu ada.
- **Tautan review di email asuransi** bisa menyetujui, meminta data, dan menolak. Setelah mitra memperbaiki ordernya, tautan lama tidak berlaku lagi.
- **Pengingat permintaan data** (48 jam) ditujukan ke pengaju ordernya: mitra, atau nasabah bila ia mengajukan sendiri.
- **Email**: pengajuan baru dan kiriman ulang ke Admin dan asuransi terkait; permintaan, persetujuan, polis terbit, dan penolakan ke mitra. Subjeknya selalu menyebut nama tertanggung, pelat, dan nomor order, juga bila Admin mengganti teks subjeknya. Nomor KTP dan NPWP tidak pernah masuk subjek. Email pengajuan tidak tertahan batas kirim harian.
- **Uji**: `orderRevision`, `submissionSubject`, `fileUploadSecurity`, `orderFix`, `agentOrderFix`, `operatorOrderRevision`, `insurerDecisionRequest`, `insuranceReviewPage`, `customerOrderSheet`, `orderTimeline`. Tarif, premi, komisi, dan tagihan tidak berubah.

## v2.99.0 - 2026-12-30

### Log pendaftaran: sampai langkah mana calon mitra mendaftar, dan kenapa ditolak

Permintaan pemilik 25 dan 26 Des 2026 ("Buatkan log", "Buat lognya").

- **Tab Log pendaftaran** di dashboard Admin, di samping Jejak aktivitas (`/admin/audit/pendaftaran`): berapa calon mitra yang membuka halaman masuk, memilih cara masuk, memverifikasi email, sampai di Beranda, lalu mengirim penawaran dan order pertama. Mitra yang sudah punya akun tidak ikut dihitung.
- **Kenapa ditolak**: kata sandi tidak cocok, memakai kata sandi padahal biasanya lewat Google, email belum diverifikasi, kode salah, terlalu sering mencoba, koneksi putus, atau Google gagal. Tiap kunjungan bisa dibuka untuk melihat langkahnya satu per satu.
- **Yang dicatat** hanya langkah, cara masuk, alasan, jenis perangkat, versi aplikasi, dan jam. Email, nomor HP, kata sandi, kode, dan NIK yang diketik tidak dikirim, dan tabelnya tidak punya kolom untuk itu. Orang yang belum masuk tampil sebagai kode acak.
- **Penyimpanan**: tabel `sp_signup_log` hanya bisa ditambah dari aplikasi, dengan batas per jam. Tidak ada yang bisa membacanya lewat API; Admin membaca lewat fungsi `admin_signup_log()` yang memeriksa perannya. Isinya dihapus otomatis setelah 90 hari.
- Mencatat tidak pernah menahan pendaftaran: hasilnya tidak ditunggu dan galatnya ditelan. Pratinjau, uji otomatis, dan bot tidak dicatat (`services/signupLog.ts`).
- **Uji**: `signupLog.test.ts`, `signupLogAlur.test.tsx`, `logPendaftaran.test.tsx`, `tests/adminLog.spec.ts` (HP dan layar lebar). Aturan masuk, pendaftaran, perjanjian, harga, dan komisi tidak berubah.

## v2.98.0 - 2026-12-30

### Apps Mitra: Beranda yang hidup, Promosi berfoto asli, dan nav bar yang meluncur

Permintaan pemilik 26 Des 2026.

- **Kepala Beranda melaju**: mobil kertas berjalan di jalannya. Rodanya berputar, garis jalan, pohon, rumah, dan bukit lewat dengan kecepatan berbeda, dan lampunya menyala di malam hari. Yang bergerak hanya transform. Berhenti sendiri saat kepala layar tidak terlihat, dan diam bila HP meminta gerak dikurangi. Dipakai juga di Order terkirim dan kerangka muat.
- **Jual polis pertama Anda**: kartunya hijau mengilap seperti kartu Foto STNK, dengan foto jalan asli, STNK yang sedang dibaca, dan tiga langkah sampai polisnya dikirim ke klien. STNK di gambar hanya garis, tanpa data siapa pun.
- **Promosi**: enam topik dengan foto asli: Musim hujan (perluasan banjir), Asuransi mobil, Siap mudik, Asuransi motor, Mobil baru (polis OONA sampai 3 tahun), dan Perpanjangan. Urutan, foto, dan kalimatnya diacak tiap kali Beranda dibuka.
- **Poster**: tiga susunan (foto penuh, foto di atas bukit kertas, foto berbingkai) dikali beberapa foto dan kalimat. Tombol "Ganti gaya" selalu memberi foto dan susunan yang berbeda dari yang tadi, dan mendahulukan yang belum pernah tampil. Lembar gelap di balik tulisan menyesuaikan terangnya foto, jadi tulisannya tetap terbaca. Tetap digambar di HP mitra, tanpa unggahan.
- **Ujung Beranda**: bukit kertas dengan nama perusahaan, hak cipta, dan keterangan penerbit polis, menyatu dengan nav bar. Ruang kosong 10,5rem di bawah isi terakhir dilepas.
- **Nav bar**: bukitnya meluncur dalam satu gerakan dan ikon yang dilewatinya ikut terangkat. Geraknya dikerjakan pengolah gambar HP, jadi tidak tersendat saat layar barunya disusun. Menekan menu lain di tengah jalan melanjutkan dari titik yang sama.
- **Aset**: 13 foto berlisensi bebas (Unsplash), sumbernya dicatat satu per satu di `public/art/LICENSE.md`. Pelat nomor, lambang mobil, dan papan iklan diburamkan. Lapisan jalan dibuat dengan `scripts/art/kertas/melaju.py`.
- **Uji**: `promoPoster`, `agentBukit`, `agentSinarKaca`, `agentTampilan280`. Harga, komisi, alur order, dan database tidak berubah.

## v2.97.0 - 2026-12-26

### Game Apps Mitra babak dua: level dan lencana, lawan yang bereaksi, dan tiga game baru

Permintaan pemilik 26 Des 2026.

- **Tebak Kata 3 sampai 10 huruf** (`game/kata.ts`, `kataDaftar.ts`): 1.760 kata bertema menggantikan daftar lima huruf yang lama. Temanya terlihat, dan huruf yang sudah pasti langsung duduk di tempatnya. Kata harian berganti panjang tiap hari; "Tantangan" memberi kata tanpa habis yang makin panjang tiap level. Kata harian 25 dan 26 Desember tidak berubah, jadi tebakan yang tersimpan tetap cocok.
- **Level dan lencana** (`game/naik.ts`, `Lencana.tsx`): tiap permainan memberi bintang, bintang menaikkan level tanpa batas, dan ada 22 lencana. Rekor lama dihitung sekali. Bukan uang atau koin, tidak bisa ditukar, dan hanya tersimpan di HP itu.
- **Catur**: tiap langkah punya waktu untuk putih dan hijau (1 menit, bisa 30 detik atau tanpa waktu). Waktu habis menjalankan satu langkah, bukan langsung kalah; dua kali habis tanpa sentuhan menjeda permainan. Komputer berpikir sekitar 2 sampai 6 detik menurut tingkatnya.
- **Lawan komputer punya wajah** (`game/Tokoh.tsx`): Kura-kura, Kancil, dan Burung Hantu tertawa, kaget, sedih, dan berkomentar menurut yang terjadi di papan, dengan huruf besar yang meloncat di saat seru. Bisa dicolek.
- **Cari Beda tidak pernah habis** (`game/beda.ts`): delapan tempat (sebelumnya tiga) dengan lebih dari 40 benda baru. Isi, letak, cahaya, dan arah gambarnya diacak tiap kali, dan perbedaannya naik dari 5 ke 7. Benda yang tertutup tidak pernah dijadikan perbedaan.
- **Tegel Jadul** (`game/tegel.ts`, `TegelJadul.tsx`): game balok jatuh gaya gimbot dengan papan, bentuk, nama, dan palu milik SurePath sendiri.
- **Ular Kebun** (`game/ularAturan.ts`, `UlarKebun.tsx`): ular kertas yang makan buah, pinggir kebunnya tembus, dan batunya bertambah tiap tingkat.
- **Congklak** (`game/congklakAturan.ts`, `Congklak.tsx`): tujuh lubang isi lima biji, lawan komputer tiga tingkat, bijinya bergerak satu per satu.
- Ketiga game baru melanjutkan permainan yang belum selesai, berhenti saat ada kabar pekerjaan, dan Tegel Jadul serta Ular Kebun bisa dimainkan tanpa waktu atau santai.
- **Uji**: `agentGameJadul.test.tsx` (baru), `agentGameRingan.test.tsx`, `agentGameBoard.test.tsx`, `agentGame.test.tsx`. Tidak ada perubahan server, database, harga, atau komisi, dan tidak ada data mitra di permainan.

## v2.96.0 - 2026-12-26

### Admin: Angka bisnis yang bisa ditelusuri, dan semua menu lain satu gaya dengan Meja kerja

- **Angka bisnis** menjadi satu halaman, menggantikan delapan dashboard peran dan halaman Analitik lama yang menghitung sendiri-sendiri. Premi terbit per bulan, perjalanan order, tagihan menurut jatuh tempo, polis yang segera habis, premi per produk, asuransi, dan mitra, serta uang keluar. Semua dihitung dari baris yang sama dengan Beranda (`services/angkaAdmin.ts`), memakai tanggal terbit, dan setiap barisnya membuka berkasnya. Bagian yang belum termuat disebut, tidak ditulis nol.
- **Pembayaran premi** ditulis ulang: yang menunggu dibayar di atas, angka di kepala menyaring, pencarian nama dan nomor order, dan setiap baris membuka order-nya. Gagal memuat tidak lagi terlihat sebagai "belum ada pembayaran".
- **Keamanan** hanya menampilkan yang dihitung server: siapa yang sedang aktif dan kapan orang terakhir aktif, dengan jalan ke Jejak aktivitas, Pengguna, dan Permintaan hapus akun. Hitungan yang hanya berasal dari browser sendiri dilepas.
- **Pengaturan**: salinan data yang dikunci kata sandi (daftar yang gagal dimuat kini disebut gagal) dan menu yang tampil untuk tiap peran, dikelompokkan seperti di rel. Katalog produk, saklar modul, dan ganti logo dilepas, karena ketiganya hanya berubah di browser yang dipakai dan tidak pernah sampai ke mitra atau nasabah.
- **Klien korporat**: tab Overview dilepas (isinya sudah ada di Beranda), statusnya memakai kata sehari-hari, dan Jejak order menjadi daftar per bulan dengan rinciannya di lembar.
- **Bahasa**: sekitar 1.200 teks di 30 layar Admin memakai bahasa Indonesia sehari-hari. Peran, status, cara bayar, jenis produk, dan nama aksi di Jejak aktivitas diterjemahkan di satu tempat (`lib/namaAdmin.ts`).
- **Gaya**: kartu angka, tabel, saringan, keadaan kosong, pesan gagal, dialog, dan panel samping yang dipakai menu lama memakai kertas Meja kerja yang sama. Halaman di belakang dialog hanya diburamkan, tidak digelapkan. Huruf paling kecil 13px.
- **Dialog** semua menu Admin dirender di atas halaman (`shared/LapisAdmin.tsx`): bilah atas dan daftar menu tidak lagi menutupi judul atau tombolnya. Tanda air pelacak ikut tampil di atas dialog.
- **Harga kendaraan** hanya menulis harga bila admin memilih "Ambil harga bawaan" dan menyetujuinya. Dulu daftar yang kosong atau gagal dimuat langsung diisi harga bawaan saat halamannya dibuka. Simpan, ubah, dan hapus yang gagal kini disebut gagal.
- **Dilepas**: `AnalyticsDashboard`, serta layar Klaim, Penarikan, Pembayaran, Keamanan, dan Pengaturan versi lama di `AdminViews.tsx`.
- **Uji**: `angkaAdmin.test.ts`, `keamananAdmin.test.ts`, `namaAdmin.test.ts`, `mejaAdminMenu.test.tsx`, `lapisDanHargaAdmin.test.tsx`. Tarif, harga yang tersimpan, komisi, tagihan, akseptasi, izin server, dan database tidak berubah.

## v2.94.0 - 2026-12-26

### Dashboard Admin memakai Meja kerja, tersambung dengan Portal B2B, Portal Asuransi, dan Agent App

- **Beranda Admin** menjadi satu meja: order polis, klaim, penarikan mitra, perubahan polis, naik tier, mitra baru, order armada, dan pengajuan korporat dalam satu daftar, diurutkan menurut giliran dan lamanya menunggu. Empat angka di kepala bisa dipilih untuk menyaring.
- **Keputusan di tempat**: setiap berkas punya panelnya sendiri (setujui, tolak dengan alasan, terbitkan polis dengan PDF, setujui penarikan per tahap, tugaskan asuransi, teruskan pengajuan, hubungi asuransi yang terlambat) dan tab data, dokumen, asuransi, serta riwayat.
- **Menu berkas**: Order polis, Klaim, Penarikan mitra, Perubahan polis, dan Klien korporat memakai daftar dan panel yang sama dengan Beranda, dengan pencarian dan saringan menurut pekerjaannya. Laporan order tetap bisa diunduh.
- **Rangka baru**: rel menu dengan nama sehari-hari dan grup yang bisa dilipat, menu bawah di HP, pencarian Ctrl K (berkas, menu, aksi), notifikasi yang membuka berkasnya langsung, dan lembar akun. Alamat halaman dan izin per peran tidak berubah; satu berkas punya alamat sendiri (`/admin?berkas=…`).
- **Angka bisnis**: dashboard grafik per peran pindah ke tombol "Angka bisnis" di Beranda, dan datanya baru dimuat saat dibuka. Peran tanpa pekerjaan berkas langsung melihat angkanya.
- **Keadaan**: bagian yang gagal dimuat disebut namanya dan yang lain tetap bisa dikerjakan. Data dimuat ulang begitu ada notifikasi baru, bukan setiap dua menit.
- **Penerbitan polis** dari Meja kerja dan layar lama memakai satu fungsi (`services/adminBerkas.ts`): bila server menolak, tidak ada komisi, koin, atau kabar yang tercatat.
- **Pindah aplikasi** (Master Admin) ada di lembar Akun dan pencarian. Tombol mengapungnya tidak lagi menutupi angka di kanan bawah layar Admin.
- **Menu lain** (mitra, pengguna, tarif, laporan, dan seterusnya) memakai satu judul dan satu kalimat penjelas di kepala halaman; judul kedua di dalamnya dilepas.
- **Dilepas**: tombol ganti logo di rel (hanya berubah di layar itu dan hilang saat dimuat ulang).
- **Uji**: `berkasAdmin.test.ts`, `adminBerkas.test.ts`, `menuAdmin.test.ts`, `mejaAdmin.test.tsx`. Harga, komisi, tagihan, tahap persetujuan, dan aturan akseptasi tidak berubah. Tidak ada perubahan database.

## v2.93.0 - 2026-12-26

### Apps Mitra "Masuk dulu", dan semua layar aplikasi tidak bisa di-zoom

Pilihan pemilik 26 Des 2026: mitra baru langsung sampai di Beranda, datanya diminta saat dipakai.

- **Daftar singkat**: Google, atau email dan kata sandi lalu kode dari email. Nama, WhatsApp, KTP, perjanjian, dan PIN tidak lagi ditanya saat mendaftar.
- **Verifikasi email jelas dari awal**: formulirnya mengatakan email harus diverifikasi dulu sebelum bisa masuk. Mitra yang masuk sebelum memverifikasi langsung mendapat kode baru dan layar untuk mengisinya, bukan pesan galat.
- **Akun Google tidak ditanya kata sandi**: HP yang mengingat akun Google menampilkan tombol Google dan kode email. Kata sandi yang ditolak diikuti dua jalan lain untuk masuk.
- **Diminta saat dipakai** (`components/agent/ready/`): nama dan nomor WhatsApp saat penawaran pertama dikirim (bisa dikirim tanpa nomor), perjanjian dan KTP dalam satu lembar tepat sebelum order pertama, PIN saat Dompet pertama dibuka. Selalu ada jalan kembali, dan penawarannya tidak hilang.
- **Layar Jual terbuka untuk mitra yang belum diverifikasi**: menghitung, menyimpan, dan mengirim penawaran. Order tetap ditahan di aplikasi dan di server; Dompet tetap terkunci sampai operator menyetujui.
- **Beranda mitra baru**: "Hitung premi pertama Anda" dan kartu "Lengkapi akun, 1 dari 3". Barisnya bisa diisi lebih awal.
- **Mitra lama tidak berubah**: PIN, perjanjian, dan ordernya seperti biasa. Layar penuh perjanjian hanya untuk mitra aktif yang harus menyetujui versi baru.
- **Penawaran** memuat nomor WhatsApp mitra bila sudah diisi.
- **Diperbaiki**: pendaftar Google kadang melihat layar pilihan peran yang lama karena dua bagian aplikasi membuat profil bersamaan (`services/signInProfile.ts`); sambutan tampil dua kali; Beranda berkedip saat keluar akun.
- **Tidak bisa di-zoom**: halaman masuk, pilihan aplikasi, Portal B2B, Portal Asuransi, dan aplikasi marketing kini terkunci seperti portal lain, dalam tab biasa sekalipun (`APP_PATHS` di `services/appViewport.ts`). Halaman situs publik tetap bisa di-zoom.
- Isi perjanjian, kalimat persetujuan, harga, komisi, server, dan basis data tidak berubah.
- **Dihapus**: `AgentSignupAgreement` (menjadi `ready/OrderAgreementSheet`), langkah Data diri di pendaftaran.
- **Uji**: `services/__tests__/masukDulu293.test.tsx`, serta alur mitra baru dan kunci zoom di `tests/agentApp.spec.ts` dan `tests/agentScreens.spec.ts`.

## v2.90.0 - 2026-12-26

### Menu Klaim di Portal B2B, tersambung ke Portal Asuransi

- **Lapor klaim**: klien memilih unit yang polisnya sudah terbit, mengisi kejadian, menambah foto, lalu memeriksa dan mengirimnya. Formulirnya bisa dibuka dari menu Klaim, dari order yang polisnya terbit, dan dari satu unit di daftarnya.
- **Pantau dan jawab**: klaim menjadi berkas seperti order dan pengajuan (tahap, giliran, alamat sendiri, pencarian, notifikasi). Permintaan dokumen dari asuransi dijawab di berkasnya, dan percakapannya tercatat berurutan di kedua portal.
- **Portal Asuransi**: klaim armada menampilkan pelat, kendaraan, dan perusahaannya, tanpa KTP, telepon, atau alamat. Jawaban klien memberi tanda "Jawaban baru".
- **Server**: aksi `b2b_claim_units`, `b2b_list_claims`, `b2b_submit_claim`, `b2b_answer_claim`, `b2b_claim_photos` (`actions/b2bClaims.ts`). Aturannya satu, dipakai formulir dan server: `_shared/b2bClaim.ts`. Sebelum server diperbarui, menunya mengarahkan ke WhatsApp dan tombol lapor tidak tampil.
- **Database**: `sp_claims.b2b_batch_id` dan `b2b_item_id`, dan order B2B menunjuk ke daftar asuransi (`20261226003500`, `20261226010000`).
- **Bantuan dan Riwayat Aktivitas** memuat klaim.
- **Uji**: `b2bClaim.test.ts`, `mejaKlaim.test.tsx`, dan tambahan di `berkas.test.ts`. Harga, komisi, tagihan, dan aturan akseptasi tidak berubah.

## v2.89.0 - 2026-12-25

### Portal Asuransi melihat unit armada, formulir order B2B ikut Meja kerja

- **Tab Unit di berkas armada (Portal Asuransi)**: data risiko tiap unit untuk menyusun polis induk, bisa dicari per pelat, nama, atau nomor rangka, dan bisa diunduh. Datanya dari aksi server baru `insurer_list_batch_units`; kolom yang keluar diatur di `_shared/insurerBatchView.ts`. Sebelum server diperbarui, layarnya mengatakan daftar unit belum tersedia.
- **Hasil penawaran**: asuransi melihat penawarannya sendiri diterima, tidak dipilih, atau masih menunggu, berikut nilainya. Penawaran asuransi lain tidak ditampilkan.
- **Kabar ke klien**: klien B2B mendapat notifikasi saat asuransi ditugaskan ke ordernya, dan notifikasinya membuka berkas itu.
- **Penawaran**: menolak satu penawaran tidak lagi menutup pengajuan selama masih ada penawaran lain yang menunggu.
- **Admin**: peringatan unit di luar aturan akseptasi tampil lagi saat menugaskan asuransi (kuerinya memuat kolom yang tidak ada).
- **Formulir**: Kalkulator, Order Unit, Impor Massal, Pengajuan Lain, dan Direktori Bengkel di Portal B2B memakai huruf, kertas, dan kolom isian Meja kerja. Isi dan langkahnya tidak berubah.
- **Uji**: `services/__tests__/insurerBatchView.test.ts` dan tambahan di `berkas.test.ts`. Harga, komisi, tagihan, dan aturan akseptasi tidak berubah.

## v2.88.0 - 2026-12-25

### Portal B2B dan Portal Asuransi: menu lainnya ikut Meja kerja

- **Setiap baris membuka berkasnya**: Pembayaran, Dokumen, Riwayat Aktivitas, Kalender Armada, dan Analitik di Portal B2B, serta Pembayaran di Portal Asuransi.
- **Pembayaran**: yang harus dibayar selalu di atas, sisanya per bulan. Di Portal Asuransi, armada B2B yang sudah dibayar klien ikut tampil dan ikut di laporan; sebelumnya hanya order satuan. Daftarnya diperbarui tiap 5 menit, sama dengan portalnya.
- **Kalender Armada**: satu daftar, dari perlindungan yang paling dekat berakhir, per bulan, bisa dicari per pelat.
- **Analitik**: memilih satu bulan di grafik menampilkan order bulan itu.
- **Profil**: formulir tidak tampil bila datanya gagal dimuat (sebelumnya formulir kosong bisa tersimpan menimpa isi), perubahan bisa dibatalkan, dan kartu asuransi langsung terlihat saat diisi.
- **Bantuan** ditulis ulang mengikuti layar dan aturan sekarang (polis mobil baru sampai 3 tahun, batas tunggu 24 jam), dengan tombol ke menunya.
- **Order Unit**: total premi tidak lagi menampilkan biaya admin saja sebelum harga kendaraan diisi. Jaminan ya atau tidak di penawaran ditulis "Termasuk" atau "Tidak termasuk".
- **Kode bersama**: `components/shared/meja/Halaman.tsx` dan `Tanya.tsx`. Hanya tampilan: harga, komisi, tagihan, aturan akseptasi, server, dan basis data tidak berubah.
- **Dihapus**: `InsurerHero`, serta `B2BKpi`, `B2BCountUp`, `B2BAvatar`, `B2BFilterTabs`, `B2BLoadErrorState` di `b2b/dashboard/ui.tsx`.
- **Uji**: `services/__tests__/mejaHalaman.test.tsx`.

## v2.87.0 - 2026-12-25

### Portal B2B dan Portal Asuransi: semua menu berkas memakai Meja kerja

- **Tujuh menu, satu cara kerja**: Order, Pengajuan, dan Penawaran di Portal B2B; Polis, Batch B2B, Penawaran B2B, dan Klaim di Portal Asuransi. Daftar di kiri, berkas di kanan, dengan panel aksi dan tab yang sama seperti di Beranda. Pekerjaan bisa selesai dari menu mana pun berkas itu dibuka.
- **Cari, saring, urutkan di setiap menu**: pencarian mengenali nomor, nama, pelat, polis, dan kode mitra; saringan menyebut pekerjaannya ("Harus dibayar", "Perlu e-polis") dengan jumlahnya, dan yang kosong tidak ditampilkan. Urutan menurut giliran, terbaru, atau nilai terbesar. Daftar panjang tampil 40 baris sekali muat.
- **Penawaran berdampingan**: dua penawaran atau lebih tampil dalam satu tabel (premi, masa berlaku, jaminan, syarat, PDF), dan yang paling hemat ditandai.
- **Daftar unit di berkas order**: cari pelat, saring unit yang bercatatan, buka rincian dan foto tiap unit, serta unduh Excel, CSV, dan lampiran polis PDF.
- **Alamat**: berkas yang dibuka dari menu tetap di menunya, `/b2bapps/<menu>?berkas=<id>` dan `/insurerapp?hal=<menu>&berkas=<id>`. Alamat lama tetap berlaku.
- **Laporan** dari menu Polis dan Order hanya memuat berkas yang sedang tersaring.
- Hanya tampilan: harga, komisi, tagihan, aturan akseptasi, server, dan basis data tidak berubah.
- **Dihapus**: `InsurerOrders`, `InsurerBulkBatches`, `InsurerB2BRequests`, `InsurerClaims`, `AgentCodeChip`, `B2BSubmissions`, `B2BQuotes`, `B2BBulkBatches`, `B2BTable`, `B2BSidePanel`, dan fungsi saring lamanya di `insurerOrderQueue.ts` dan `insurerClaims.ts`.
- **Uji**: `services/__tests__/mejaMenu.test.tsx`.

## v2.86.0 - 2026-12-25

### Portal B2B dan Portal Asuransi: Meja kerja

- **Beranda baru di kedua portal** (pilihan pemilik 25 Des 2026: "A. Meja kerja"). Daftar pekerjaan di kiri, berkas yang terbuka di kanan. Berkas dikelompokkan menjadi Giliran Anda, Menunggu pihak lain, dan Selesai. Empat angka di kepala bisa dipilih untuk menyaring daftar.
- **Pekerjaan selesai di tempat**: klien B2B membuat dan membayar tagihan, menerima penawaran, dan menjawab permintaan dokumen di berkasnya; asuransi memutuskan order, membuat penawaran, mengunggah polis, dan memutuskan klaim di berkasnya. Setiap keputusan yang tidak bisa ditarik melewati satu langkah kepastian, lalu ada kabar hasilnya dan tugas berikutnya.
- **Satu aturan giliran dan satu batas terlambat (24 jam)** di `services/berkas.ts`, dipakai Beranda, hitungan menu, notifikasi, dan pencarian. Sebelumnya Portal Asuransi punya dua batas (24 dan 72 jam) dan menghitung order yang sudah dibatalkan.
- **Setiap berkas punya alamat**: `/b2bapps/berkas/<id>` dan `/insurerapp?berkas=<id>`; menu Portal Asuransi memakai `?hal=<menu>`. Token masuk tetap dibuang dari alamat, sekarang tanpa menghilangkan tujuannya. Server tetap memeriksa kepemilikan berkas.
- **Pencarian seluruh portal** (Ctrl K atau "/"): berkas, unit kendaraan (B2B), menu, dan aksi. Notifikasi membuka berkasnya langsung dan punya tanda sudah dibaca.
- **Rangka yang sama**: menu samping di laptop, tab bawah di HP, ikon kertas berlapis, latar putih dan abu netral. Keadaan memuat, kosong, gagal, dan berkas yang tidak bisa dibuka punya layar dan tombolnya sendiri.
- **Kalimat diperbaiki**: layar Penawaran B2B di Portal Asuransi kini berbahasa Indonesia, dan pesan setelah keputusan menyebut pihak yang benar-benar menerima kabar.
- **Unggah dokumen B2B** melaporkan gagal bila catatannya tidak tersimpan; sebelumnya tampil berhasil.
- Hanya tampilan: harga, komisi, tagihan, aturan akseptasi, server, dan basis data tidak berubah.
- **Dihapus**: `B2BShell`, `B2BCommandPalette`, `InsurerWorkflowBoard`, `InsurerDecisionQueue`, `InsurerNotifications` (digantikan `components/shared/meja/`).
- **Uji**: `services/__tests__/berkas.test.ts`, `mejaKerja.test.tsx`, `b2bRoutes.test.ts`.

## v2.85.0 - 2026-12-25

### Apps Mitra: empat game ringan, Tameng Jalan dilepas

- **Empat game untuk satu orang** (contohnya dicoba pemilik, lalu "Tayangkan semua", 25 Des 2026). Semuanya jelas dari layar pertama dan tidak perlu membaca aturan:
  - **Kuis Puncak**: 12 soal pengetahuan umum, makin sulit sampai ke bendera. Tiga bantuan, dan jawaban salah yang ketiga mengakhiri permainan. 113 soal, tiap jawabannya dicocokkan dengan sumber; yang baru muncul tidak keluar lagi sampai setingkat itu habis.
  - **Cari Beda**: lima perbedaan di dua gambar. Gambarnya disusun di HP dari benda kertas, jadi selalu baru. Bisa dimainkan tanpa waktu.
  - **Tebak Kata**: satu kata lima huruf tiap hari, berganti tengah malam WIB, plus latihan. Hasilnya bisa dibagikan tanpa membocorkan katanya.
  - **Tumpuk Balok**: satu ketukan, setinggi mungkin.
- **Tameng Jalan dilepas** (pemilik: susah dimengerti). Layar, gambar, dan ujinya dihapus. Alamat lamanya `#game-tameng` membuka daftar game.
- **Daftar game** memakai ubin bergambar: Kuis Puncak, Cari Beda, Tebak Kata, Tumpuk Balok, Catur. Skor terbaik dan kata hari ini terlihat di ubinnya.
- **Tidak berubah**: tanpa server, tabel, hadiah, atau peringkat. Yang disimpan hanya angka permainan dan tebakan hari ini, di HP itu saja. Semua gambar dibuat sendiri.
- **Uji**: `services/__tests__/agentGameRingan.test.tsx`, `agentGame.test.tsx`, `agentGameBoard.test.tsx`.

## v2.84.0 - 2026-12-25

### Website pemasaran: kertas berlapis, video dalam bingkai, lebih ringan

- **Satu gaya dengan aplikasi** (permintaan pemilik): latar putih dan abu netral, hijau dari logo, bayangan tiga tingkat ala Apple, tombol dan kartu yang memantul saat ditekan. Token dan kelas di `src/styles/site-kertas.css`, komponen di `src/pages/site/kertas.tsx`.
- **Video tetap ada, kini dirapikan**: tidak lagi buram di balik teks, tetapi tampil di dalam bingkai kertas di hero. Poster tampil langsung; video baru dimuat setelah halaman siap, berhenti saat keluar layar, dan tidak dimuat saat gerak dikurangi, hemat data, atau jaringan 2G. HP mendapat berkas 480 px (126 sampai 244 KB), layar besar 720 px. Video lama 1,1 MB tidak lagi dimuat.
- **Hero baru di Beranda**, kalkulator premi pindah ke bagian "Hitung premi" di bawah langkah membeli. Urutan: hero, untuk siapa, cara beli, hitung premi, produk, Pathy, aplikasi, ajakan akhir.
- **Ikon dan gambar buatan sendiri**: 11 ikon produk kertas berlapis (`public/art/situs/`) dan bingkai video, dibuat dengan `scripts/art/kertas/situs.py` dan `ikon_webp.py`. Foto layar Apps Mitra tanpa data pribadi di halaman Mitra.
- **Semua halaman** memakai hero dan kartu yang sama: Produk, detail produk (kini di dalam tata letak situs, bukan halaman gelap tersendiri), Mitra, Cara kerja, Teknologi AI, Kemitraan, Karier, Blog, Tentang, Kontak, Kalkulator, dan halaman legal.
- **Pola yang terlalu umum dihapus**: label kapital berjarak dalam kapsul, judul dua warna, nomor besar samar dengan garis tepi berwarna, warna aksen berbeda per produk, dan popup WhatsApp yang menutupi isi. WhatsApp kini tombol bulat kecil yang muncul setelah menggulir.
- **Header dan footer baru**: header putih yang jadi kaca saat menggulir, menu HP dengan Pasang aplikasi; footer terang dengan daftar lipat di HP dan catatan OJK.
- **Lebih cepat**: layar sambutan 2,6 detik tidak lagi tampil untuk pengunjung website di browser (halaman yang diindeks mesin pencari); aplikasi yang dipasang dan halaman aplikasi tetap memakainya. HTML tiap halaman pemasaran kini memberi modulepreload untuk kode halamannya dan preload gambar bingkai (`scripts/prerender.mjs`), huruf disimpan sendiri (tidak lagi ke Google Fonts), video di-cache 30 hari (`vercel.json`). Diukur lokal di HP lambat tiruan (4G lambat, CPU 4x lebih lambat), rata-rata tiga kali: judul Beranda terlihat 6,4 detik jadi 3,9 detik, judul Asuransi Kendaraan 5,7 jadi 3,7 detik. Berat unduhan Beranda 2.336 KB jadi 1.021 KB, Mitra 1.495 KB jadi 675 KB, Kendaraan 1.174 KB jadi 894 KB. LCP Lighthouse belum turun karena elemen terbesar kini gambar bingkai yang tampil setelah bundle bersama selesai dijalankan; memecah bundle itu pekerjaan terpisah.
- **SEO dasar**: tag verifikasi Search Console tidak lagi terbit dengan isi mentah saat variabelnya kosong; tanggal `lastmod` di sitemap diperbarui. Judul, deskripsi, canonical, dan robots tiap halaman tetap sama.
- **PWA**: memasang dari website kini membuka aplikasi Nasabah (`start_url` `/custapp?source=pwa`), bukan halaman website.
- **Hanya tampilan**: login, pendaftaran, pembayaran, data yang dibaca, dan data yang dikirim tidak berubah. Tidak ada paket baru.
- **Uji**: `services/__tests__/websiteKertas.test.ts`.

## v2.83.0 - 2026-12-25

### Apps Mitra: Catur, dan satu ikon Game di Beranda

- **Ikon "Game"** di deretan menu Beranda membuka daftar semua game (permintaan pemilik 25 Des 2026). Ikon ini menggantikan kartu "Sambil menunggu" di Beranda dan menempati tempat pintasan Klien, yang tetap ada di angka bulan ini dan di Menu cepat.
- **Catur**: lawan komputer tiga tingkat, dihitung di HP dan jalan tanpa sinyal. Layarnya memberi tahu apa yang harus diketuk, ada tombol Petunjuk, Urungkan, dan penjelasan cara jalan tiap bidak. Mesinnya ditulis sendiri dan lolos uji perft baku.
- **Dengan rekan**: berdua di satu HP, atau bergantian lewat WhatsApp. Giliran dikirim sebagai tautan oleh mitra sendiri. Isinya hanya langkah, tanpa nama, dan tidak sampai ke server. HP penerima memeriksa ulang seluruh permainan sebelum menerimanya.
- Tautan giliran tetap terbuka setelah mitra masuk ke akunnya (`App.tsx`).
- Tanpa hadiah, tanpa peringkat, tanpa tabel atau server baru.
- **Uji**: `services/__tests__/agentGameBoard.test.tsx`, `agentGame.test.tsx`, `agentRoutes.test.ts`.

## v2.82.1 - 2026-12-25

### Apps Mitra: jarak atas di iPhone berponi

- **Celah kosong di bawah bar atas hilang** di aplikasi yang dipasang pada iPhone berponi. Jarak poni dulu dihitung dua kali, di `body` dan di layarnya sendiri, sehingga semua layar Apps Mitra turun sekitar 59 px.
- **Pilihan bagian tidak lagi menempel** dengan isi di bawahnya di Polis, Klaim, Perpanjangan, Endorsemen, Dompet, dan Peringkat (tambah 8 px, di semua HP).
- **Uji**: `tests/agentScreens.spec.ts` membandingkan jaraknya dengan dan tanpa poni.

## v2.82.0 - 2026-12-25

### Apps Mitra: game Tameng Jalan untuk waktu tunggu

- **Kartu "Sambil menunggu"** (permintaan pemilik 24 Des 2026, pilihan "Ketiganya" 25 Des): satu pintu di Beranda di atas Promosi, juga di bawah layar Order terkirim dan di Semua fitur. Tidak masuk nav bar dan tidak pernah terbuka sendiri.
- **Tameng Jalan**: bahaya datang dari depan, mitra memilih bagian polis yang menjaminnya sebelum sampai. 39 kasus, 6 kota, bisa dimainkan tanpa waktu. Yang luput selalu dijelaskan sebabnya. Jawabannya sama dengan tabel jaminan Pathy, dan ujinya gagal bila berbeda.
- **Pekerjaan lebih dulu**: kabar baru, Pathy, dan meninggalkan aplikasi menghentikan game. Posisinya tersimpan.
- **Tanpa server**: yang disimpan hanya angka skor dan posisi, di HP itu saja. Tanpa hadiah dan tanpa peringkat. Semua gambar dibuat sendiri.
- Game berikutnya ditambah lewat `components/agent/game/registry.ts`.
- **Uji**: `services/__tests__/agentGame.test.tsx`, `agentNavRapiPenuh.test.tsx`, `navPatterns.test.tsx`.

## v2.81.1 - 2026-12-25

### Akun Admin Asuransi bekerja di Portal Asuransi

- **Peran `INSURANCE_ADMIN` dipisahkan dari staf SurePath** (keputusan pemilik 25 Des 2026; aturan: asuransi hanya menerima kode agen). Akunnya tetap hidup.
- **Layar**: akun ini tidak punya menu Admin CMS. Bila masuk lewat `/admin`, dibawa ke Portal Asuransi (`/insurerapp`) dengan penjelasan dan emailnya terisi. Order, klaim, dan dokumen polis mereka tetap di portal itu, lewat token asuransi.
- **Basis data**: `20261225040000_insurance_admin_scope.sql`. **Server**: `_shared/insurerAccount.ts`, `_shared/auth.ts`, proxy WA CRM.
- Kodenya sama dengan bagian SEC-02 di PR #585, supaya keduanya bisa digabung tanpa beda perilaku.
- **Uji**: `services/__tests__/insurerAccountGate.test.ts`, `appIsolation.test.tsx`, `adminNavigation.test.ts`, `tests/insurerAccount.spec.ts`.

## v2.81.0 - 2026-12-25

### Apps Mitra: layar masuk baru, daftar 3 langkah, dan nav bar "Punggung bukit"

- **Nav bar baru** (pilihan pemilik): punggung bukit kertas yang naik di bawah menu aktif dan bergeser halus. Lima nama menu selalu terlihat, dan tombol tengah kini **Jual** dengan bentuk matahari (dulu "Buat"). Tombol Semua fitur muncul di atas bar saat layar digulir.
- **Layar masuk baru** dengan langit dan bukit kertas. Mitra yang pernah masuk di HP itu disapa dengan nama depannya dan cukup mengisi kata sandi. Yang disimpan di HP hanya nama depan dan email. Lupa kata sandi, kode email, dan kata sandi baru memakai tampilan yang sama.
- **Daftar 3 langkah**: Akun, Kode, Perjanjian. Kolom turun dari 13 menjadi 6: kata sandi diketik sekali, nomor KTP ditanya sekali, dan alamat ditanya saat pencairan komisi pertama. Kode email diperiksa sendiri begitu lengkap. Kalau HP menutup aplikasi saat kodenya diambil, pendaftarannya dilanjutkan dari langkah 2.
- **Langkah 3** menyatukan Perjanjian Kemitraan dan Syarat & Ketentuan Agen yang dulu dua layar: ringkasan empat butir dengan nomor pasalnya, lalu teks lengkap. Kedua kotak centang tetap terpisah, terkunci sampai teks dibaca ke akhir, dan dicatat terpisah di server.
- **Pengenalan aplikasi** tidak lagi terbuka sendiri setelah mendaftar. Ia menjadi kartu "Kenali aplikasi" di Beranda, dan selalu bisa dibuka dari Profil.
- **Tidak berubah**: isi perjanjian, S&K, dan kalimat persetujuan; aturan kata sandi, kode email, PIN 6 angka, izin, pembayaran, komisi, dan akses data. Mitra lama tidak diminta menyetujui ulang. Tidak ada migrasi, tidak ada perubahan server, dan tidak ada paket baru.
- **Uji**: `services/__tests__/agentMasuk281.test.tsx`, `agentSinarKaca.test.tsx`, `navAutoHide.test.tsx`, `agentWelcomeTour.test.tsx`, `tests/agentApp.spec.ts`.

## v2.80.0 - 2026-12-25

### Apps Mitra: ikon kertas, Promosi di Beranda, alur beli lebih lega, perjanjian yang nyaman dibaca

- **Ikon kertas berlapis** (`components/agent/ui/PaperIcon.tsx`): 44 ikon digambar sendiri, tiap ikon empat lembar berwarna. Lembarnya merenggang saat ditekan, dan tiap ikon punya gerak khas sekali saat disentuh. Dipakai di menu, daftar, Dompet, Klaim, Profil, dan alur beli. Gambar yang diunggah admin tetap didahulukan.
- **Kepala alur beli tinggal satu bar** (permintaan pemilik: terlalu ramai). Rel langkah dan judul kedua hilang; langkahnya satu garis tipis di tepi bar, dan nama semua langkah terbuka saat judulnya diketuk. Kartu total besar di Pilih asuransi menjadi satu kalimat.
- **Promosi di Beranda**, tepat setelah Menu: promosi dari admin, lalu poster siap bagikan (mobil, motor, perpanjangan) dengan nama dan kode mitra. Posternya dibuat di HP mitra, tidak ada yang diunggah. Nomor HP hanya tampil bila mitra menyalakannya.
- **Admin, Banner Promo** kini punya dua tempat tayang: Situs publik dan Apps Mitra.
- **Perjanjian Kemitraan dibaca satu layar penuh**, baru setelah sampai akhir muncul halaman persetujuan. Ada tombol Keluar bagi yang belum mau menyetujui. **Isi perjanjian, kalimat persetujuan, versi, dan data yang disimpan tidak berubah.** Syarat & Ketentuan Agen memakai ukuran huruf dan tombol yang sama.
- **Draf penawaran tersimpan di HP** selama 7 hari, bukan hanya selama aplikasi terbuka (`services/quoteDraft.ts`). Nama dan nomor nasabah tidak ikut disimpan, dan keluar akun menghapusnya. Draf kendaraan dilanjutkan dari pilihan asuransi.
- **Dibetulkan: kalimat soal OJK.** PDF penawaran Nasabah menulis PT Ruang Proteksi Indonesia "terdaftar dan diawasi OJK", slip penawaran menulis "Proteksi resmi terdaftar OJK", dan Pathy memperkenalkan SurePath sebagai pialang berizin. Kini semuanya menyebut perusahaan asuransi mitra sebagai penerbit polis yang berizin. Bagian Pathy di server baru berlaku setelah deploy edge function berjalan lagi.
- **Tidak berubah**: tarif, premi, komisi, diskon, masuk, PIN, izin, pembayaran, dan akses data. Tidak ada migrasi dan tidak ada paket baru.
- **Uji**: `services/__tests__/agentTampilan280.test.tsx`, `quoteDraft.test.ts`, `promoPoster.test.ts`, `agentTahap2.test.tsx`.

## v2.79.0 - 2026-12-25

### Apps Mitra: data kendaraan yang jujur, peringkat tersamar, angka yang sama di semua dashboard

- **Nilai kendaraan mengikuti tahun.** Jual polis dan Penawaran dulu memakai nilai mobil terbaru untuk semua tahun, sehingga Avanza 2019 dinilai Rp 212,9 juta, padahal Hitung cepat menulis Rp 123,5 juta. Kini ketiganya memakai aturan yang sama (`services/stnkVehicle.ts`).
- **Yang tidak terbaca di STNK tetap kosong.** Tahun yang tidak terbaca dulu terisi tahun ini, dan merek yang tidak terbaca terisi merek pertama di daftar. Kini kosong, disebut dengan jelas, dan premi baru muncul setelah lengkap. Isi manual pun tidak lagi mulai dari tahun ini.
- **Kartu data STNK** di atas formulir Jual polis dan Hitung cepat: plat lengkap, tahun, merek dan tipe seperti di STNK, pemilik, warna, rangka, dan mesin, semuanya terlihat sebelum memilih asuransi. Bila STNK hanya menulis nama umum seperti "AVANZA", mitra memilih sendiri dari tipe yang mirip.
- **Foto ulang mengganti semuanya.** Data dan foto survei kendaraan sebelumnya tidak tertinggal.
- **STNK motor yang difoto dari menu Mobil** dikenali dan dipindah ke Motor, begitu juga sebaliknya. Plat tanpa spasi ("B1234SPT") terbaca, dan merek motor tidak lagi dianggap salah. Aturan bacanya (`services/stnkFields.ts`) juga berlaku di portal Nasabah dan B2B.
- **Peringkat tersamar** (permintaan pemilik): nama, kode, tier, dan komisi mitra lain tidak tampil lagi. Posisi memakai nama gunung, jaraknya ditulis dengan kata, dan mitra hanya melihat angkanya sendiri. Aplikasi membuang data mitra lain begitu diterima, dan server tidak lagi mengirimnya. Admin tetap melihat papan lengkap.
- **Polis di Beranda dan Klien** dihitung dari order yang terbit, angka yang sama dengan syarat tier dan dashboard admin. Dulu selalu 0, karena tabel `sp_policies` tidak pernah diisi saat polis terbit. Pengingat perpanjangan di Beranda juga ikut hidup, langsung ke WhatsApp klien.
- **"Bulan ini" menurut WIB dan tanggal cair.** Komisi yang cair bulan ini dari polis bulan lalu kini ikut terhitung di Beranda dan Peringkat.
- **Dashboard admin**: "Mitra terbaik" hanya menghitung polis terbit (dulu order yang ditolak dan batal ikut), dan total komisi serta premi untuk tier tidak lagi memuat komisi yang dibatalkan.
- **Bagian server** (`data-gateway`: papan peringkat, tier, statistik admin) baru berlaku setelah deploy edge function berjalan lagi.
- **Tidak berubah**: tarif, komisi, diskon, syarat tier, persetujuan, masuk, PIN, dan izin. Tidak ada migrasi dan tidak ada paket baru.
- **Uji**: `services/__tests__/stnkVehicle.test.ts`, `agentFigures.test.ts`, `agentTahap2.test.tsx`, `agentTahap4.test.tsx`.

## v2.78.0 - 2026-12-25

### Apps Mitra: Peringkat dengan jarak yang jelas, Profil lebih ringkas

- **Peringkat menyebut jaraknya.** Dulu mitra di luar papan hanya membaca "Belum masuk 10 besar". Sekarang tertulis berapa rupiah lagi untuk menyamai peringkat di atasnya, atau untuk masuk 10 besar. Tiga teratas berdiri di puncak bukit kertas, dan komisi cair Anda bulan ini ada di lapisan di bawahnya.
- **Perjalanan tier** baru di Peringkat dan Profil: polis terbit dan premi yang sudah dicapai, berapa lagi yang kurang untuk tier berikutnya, dan koin serta override yang bertambah di sana. Angkanya dari server, syaratnya dari pengaturan Tier & Promo di admin.
- **Profil lebih ringkas.** Kartu Kinerja yang mengulang Beranda dan dua baris Penghasilan yang membuka layar yang sama dihapus. Angka komisi, polis, dan klien tetap ada di Beranda dan Dompet.
- **Mode gelap pindah ke Profil**, bagian Tampilan & sentuhan, bersama getar. Tidak lagi ada di menu akun.
- **Dibetulkan: lencana Mitra Bintang** tampil satu lapis, sama dengan tier awal, karena urutan tier di admin mulai dari 0. Kini dua lapis, dan tier di atasnya tiga lapis.
- **Tidak berubah**: aturan peringkat, syarat dan persetujuan tier, target bulanan, masuk, PIN, izin, dan akses data. Tidak ada perubahan server dan tidak ada paket baru.
- **Uji**: `services/__tests__/agentTahap4.test.tsx`, `tests/agentScreens.spec.ts`.

## v2.77.0 - 2026-12-25

### Apps Mitra: Dompet satu layar, klaim dengan giliran siapa, layar kosong yang jujur

- **Komisi dan Tarik dana jadi satu Dompet.** Dulu dua layar dengan saldo yang sama. Sekarang yang siap ditarik ada di atas dengan satu tombol, lalu tiga lapisan bukit: menunggu klien membayar, sedang dicairkan, dan total komisi masuk. Dua yang pertama bisa diketuk untuk membuka daftarnya.
- **Riwayat per hari** dengan kata sehari-hari ("Komisi masuk", "Dana kembali"). Daftar komisi bisa disaring yang menunggu, dibayar, atau per produk. Unduh CSV tetap ada.
- **Penarikan menunjukkan sampai mana**: diajukan, disetujui, ditransfer, cair. Bila ditolak atau gagal, alasannya tampil dan disebutkan bila dananya sudah kembali ke saldo.
- **Rekening, Koin, dan Simulator** pindah ke tiga ubin kecil; isinya di lembar dari bawah. Nomor rekening selalu disamarkan.
- **Saat sinyal putus**, saldo terakhir tetap terlihat dengan jamnya, dan Tarik dana dikunci sampai saldo terbaca lagi. Angka itu hanya disimpan di memori selama aplikasi terbuka, tidak pernah di HP.
- **Klaim menunjukkan giliran siapa**: Anda, tim klaim, asuransi, atau selesai. Klaim yang menunggu mitra ada paling atas dengan tombol untuk menghubungi pendamping SurePath. Rinciannya memuat perjalanan klaim, dokumen yang biasanya diminta, dan kabar siap kirim ke nasabah lewat WhatsApp.
- **Dibetulkan: catatan pemeriksa klaim tidak pernah tampil** di Apps Mitra, jadi permintaan dokumen dan alasan penolakan tidak terlihat. Kini tampil di kartu dan rincian klaim.
- **Dibetulkan: gagal muat terlihat seperti "belum ada data"** di order, klaim, klien, perpanjangan, endorsemen, peringkat, jaringan, dan notifikasi. Kini tertulis belum bisa dimuat, dengan tombol coba lagi.
- **Polis**: judul bergambar yang mengulang bar atas dihapus, jadi daftar order terlihat di layar pertama.
- **Layar kosong** punya tiga gambar kertas baru (klaim, klien, peringkat), satu kalimat apa yang akan muncul, dan paling banyak satu tombol. Alat cari dan saring baru tampil setelah ada isinya.
- **Tidak berubah**: isi, biaya, batas, syarat, dan persetujuan penarikan; masuk, PIN, izin, dan akses data. Tidak ada perubahan server dan tidak ada paket baru.
- **Uji**: `services/__tests__/agentTahap3.test.tsx`, `tests/agentScreens.spec.ts`.

## v2.76.0 - 2026-12-25

### Apps Mitra: jual polis dari kamera, Beranda dua wajah, Pathy di bar atas

- **Tombol Pathy pindah ke bar atas** di samping notifikasi. Tombol mengambang yang menutupi "Unduh CSV", foto KTP, dan kartu lain dihapus. Tema gelap tetap ada di menu akun.
- **Beranda mitra baru** menampilkan satu langkah: selesaikan akun, lalu "Jual polis pertama Anda" mulai dari foto STNK. Angka nol, grafik kosong, dan promo menunggu sampai ada polis atau komisi. Daftar langkah akun jadi ringkas dengan satu tombol; daftar lengkapnya satu ketukan lagi.
- **Beranda mitra aktif** punya "Hari ini, N hal": polis yang akan berakhir (tawarkan lewat WhatsApp), kutipan yang belum selesai, dan komisi yang menunggu, dalam satu daftar.
- **Jual polis dibuka dengan kartu Foto STNK** yang mengilap, sama dengan Hitung cepat. Setelah terbaca, formulir sudah terisi dan tinggal diperiksa. Yang tidak memegang STNK bisa langsung mengisi sendiri.
- **Satu judul dan satu tombol kembali** di semua langkah jual; sebelumnya ada sampai tiga. Rel lima langkah berlabel, dan langkah yang sudah lewat bisa dibuka lagi.
- **Pilih asuransi lebih ringkas**: harga yang sama ditulis sekali di atas, baris hanya memuat yang membedakan, rincian terbuka di baris yang dipilih. Pilihan urut hanya muncul bila nilainya berbeda.
- **Dibetulkan: total di daftar asuransi** menghitung biaya polis dan meterai dua kali, sehingga lebih tinggi dari total di bilah bawah dan dari yang ditagih. Kini keduanya sama, termasuk biaya aplikasi. Total yang ditagih tidak berubah.
- **Layar "Order terkirim"** punya satu tombol utama untuk mengirim tautan pembayaran ke nasabah, tiga langkah berikutnya, dan komisi yang tercatat.
- **Bila order gagal terkirim**, data tetap ada dan bisa diperiksa lalu dikirim lagi. Sebelumnya mitra harus mengulang dari awal.
- **"Sembunyikan komisi"** kini juga menyembunyikan komisi, koin, dan diskon di daftar asuransi dan ringkasan, supaya layar aman diperlihatkan ke nasabah.
- **Tidak berubah**: masuk, PIN, izin, pendaftaran, perjanjian, pembayaran, pernyataan persetujuan SPPA, dan data yang dikirim. Tidak ada paket baru.
- **Uji**: `services/__tests__/agentTahap2.test.tsx`, alur beli mobil di `tests/carBuyJourney.spec.ts`.

## v2.75.0 - 2026-12-24

### Apps Mitra: Beranda, Dompet, dan Profil "Bukit bertingkat", satu rasa sentuh di semua layar

- **Kepala layar hijau tua kembali, kini dari kertas berlapis** (permintaan pemilik), satu set dengan ilustrasi pengenalan. Beranda memakai bukit dengan matahari atau bulan sesuai jam yang sama dengan sapaannya. Dompet dan Komisi memakai lapisan bukit yang masing-masing memuat satu angka. Profil memakai jendela perisai yang lapisannya bertambah dari satu sampai tiga mengikuti tier.
- **Hierarki**: satu angka utama per layar, satu tombol hijau penuh per layar, lalu angka pendukung, daftar, dan yang perlu ditindak. Ruang kosong setinggi baris pilihan di atas Beranda dihapus. Emas hanya untuk uang yang menunggu dan level Mitra.
- **Satu set bayangan tiga tingkat, garis, dan warna teks** (`--agk-*` di `src/styles/agent-bukit.css`), netral dan lebar. Kartu tidak lagi memakai blur, jadi menggulir lebih ringan di HP kelas menengah.
- **Respons tekan** 90 ms saat ditekan dan memantul halus saat dilepas, sama di tombol, kartu, baris daftar, dan ubin. Pilihan bagian memakai kontrol bersegmen dengan penanda yang bergeser. Pindah layar tidak lagi mengubah ukuran layar.
- **Kerangka muat** Beranda, Dompet, Komisi, dan Profil berbentuk sama dengan layar aslinya, jadi tidak ada yang melompat saat data tiba. Kilaunya hanya memakai `transform`.
- **Kartu Foto STNK di Hitung cepat kembali hijau mengilap** (permintaan pemilik), dengan bingkai daun terang yang seluruhnya bisa diketuk untuk membuka kamera. Teks di dalam bingkai kini gelap dan terbaca.
- **Memuat daftar** order, klien, klaim, dan peringkat memakai kerangka baris yang sama, bukan pemutar atau kotak polos. Teks peringatan dan galat di lencana terang kini minimal 4,5:1.
- **Bilah status HP** ikut warna langit selama kepala layar terlihat (perangkat yang mendukung `theme-color`).
- **Gambar**: 8 berkas di `public/art/bukit/`, 95 KB seluruhnya, paling banyak 4 dimuat per kunjungan. Dibuat sendiri dengan `scripts/art/kertas/bukit.py`.
- **Dirapikan**: sekitar 470 baris CSS lama kepala layar dihapus; nama produk dan nama panjang memakai dua baris, tidak terpotong; saldo di atas satu miliar mengecil otomatis supaya tetap satu baris.
- **Hanya tampilan**: masuk, PIN, izin, pembayaran, penarikan, data yang dibaca, dan data yang dikirim tidak berubah. Tidak ada paket baru.
- **Uji**: `services/__tests__/agentBukit.test.tsx` (kontras WCAG semua langit, lapisan, dan kartu Foto STNK, saldo nol dan sangat besar, kerangka muat, gerak dikurangi).

## v2.74.0 - 2026-12-24

### Apps Mitra: layar pengenalan bergambar kertas berlapis

- **Sambutan sebelum masuk** (`AgentWelcome`): tiga layar yang digeser untuk HP yang belum pernah dipakai mitra (jual dari HP, foto STNK, komisi per polis). Tombol Daftar jadi mitra dan Masuk selalu terlihat; "Coba hitung premi dulu" hanya di web. Yang pernah masuk, datang dari tautan email, atau membuka di layar lebar langsung ke formulir seperti sebelumnya.
- **Ilustrasi kertas berlapis buatan sendiri**, arah yang dipilih pemilik: enam adegan di `public/art/kertas/` dalam dua ukuran, dipilih browser sesuai layar. Garis hijaunya menyambung antar layar, dan tanah kertasnya diteruskan ke balik panel sehingga tidak ada celah di ukuran HP mana pun.
- **Tur setelah masuk** memakai set gambar yang sama. Mitra yang sudah melihat sambutan tidak mengulang dua langkah pertama. Lima gambar `onb-*.svg` lama dihapus.
- **Hanya tampilan**: formulir masuk, pendaftaran, perjanjian, dan data yang dikirim tidak berubah.
- **Uji**: `services/__tests__/agentWelcome.test.tsx`, foto layar di `tests/agentScreens.spec.ts`.

## v2.73.0 - 2026-12-24

### Apps Mitra: latar bersih putih dan abu, sheet terang yang blur (Tahap 1)

- **Latar bersih di semua layar** (permintaan pemilik): nuansa kehijauan di kepala layar, Beranda, kartu saldo, kartu brankas, kartu kepala layar, Profil, dan Hitung cepat diganti putih dan abu netral (`src/styles/agent-clean.css`, dimuat paling akhir). Hijau SurePath tinggal di tombol, tab aktif, ikon, dan satu Garis Jalur; emas hanya untuk uang yang menunggu. Semua teks minimal 4,5:1. Mode gelap tidak berubah.
- **Sheet, laci, dan dialog tidak lagi menggelapkan layar**: di Apps Mitra latar di belakangnya tetap terang dan hanya kabur 10 px (kelas `.sp-scrim` di `styles.css`). Perangkat tanpa `backdrop-filter` atau dengan pengurangan transparansi mendapat latar abu terang yang solid. Portal lain tidak berubah.
- **Sheet selalu di atas dock dan kepala layar**: `AgBottomSheet`, perpanjang polis, laci notifikasi, ganti kata sandi, dan hapus akun dirender lewat `OverlayPortal`. Bilah bawah alur beli (premi dan tombol lanjut) kini benar-benar menempel di bawah layar.
- **Layar pembuka, PIN, tur, kartu pasang, dan laci notifikasi** ikut terang. Bilah status HP kini putih.
- **Huruf disimpan sendiri** (`public/fonts`, Inter, Sora, JetBrains Mono, lisensi OFL): Apps Mitra tidak lagi menunggu server Google Fonts dan tetap rapi saat luring. Poster video situs tidak lagi ikut diunduh di Apps Mitra.
- **Dirapikan**: tombol Pathy tidak menutupi unggah foto di alur beli, label premi dan komisi tidak lagi patah di bilah bawah, nama tab aktif tidak tertindih pilnya, pilihan urutan asuransi tidak patah baris, status dan nama produk di Dompet dan Klien berbahasa Indonesia, sapaan selalu "Anda".
- **Teks yang sulit dibaca**: petunjuk dan tautan "Tanpa STNK" di kartu Hitung cepat kini gelap di atas kartu terang, baris peringkat pertama tetap gelap saat itu Anda sendiri, dan tombol "Tahan untuk tarik dana" tidak lagi mengulang kata tahan.
- **Hanya tampilan**: tanpa perubahan harga, rumus, validasi, data yang dikirim, database, atau edge function.
- **Uji**: `services/__tests__/agentBersih.test.tsx`, foto layar baru di `tests/agentScreens.spec.ts`.

## v2.72.0 - 2026-12-24

### App iPhone (proyek iOS) dan fitur native untuk app toko

- **Proyek iOS baru** `ios/` (Capacitor 8, Swift Package Manager): khusus iPhone, layar potret, bundle `com.myinsurepath.os`, nama SurePath, ikon 1024 dan splash dari logo, izin kamera dan galeri berbahasa Indonesia, skema `com.myinsurepath.os://` untuk login dan kembali dari pembayaran, `ITSAppUsesNonExemptEncryption = false`, dan manifes privasi `PrivacyInfo.xcprivacy` (tanpa pelacakan).
- **Versi iOS ikut APP_VERSION**: `scripts/sync-android-version.mjs` kini juga menyetel `MARKETING_VERSION` dan nomor build iOS (sama dengan versionCode Android); `--check` gagal bila melenceng. Skrip baru `npm run build:ios`.
- **Build iOS di CI**: workflow `iOS native build` (macos-26, Xcode 26) membangun app iPhone tanpa tanda tangan dan memeriksa bundle ID, versi, manifes privasi dan aset web. Tanda tangan dan TestFlight menunggu akun Apple Developer pemilik.
- **Plugin native** (`@capacitor/app`, `browser`, `filesystem`, `share`, `haptics`, `splash-screen`) lewat satu modul `services/nativeBridge.ts`, tanpa mengubah layar satu per satu:
  - Unduhan CSV, PDF penawaran, perjanjian Mitra dan QR referral di app membuka lembar bagikan sistem (simpan ke File, WhatsApp, email). Sebelumnya WebView mengabaikan unduhan tanpa pesan.
  - Tautan ke situs lain dan halaman pembayaran dibuka di browser dalam app; WhatsApp, telepon dan email dibuka di app sistemnya.
  - Tombol back Android mundur di riwayat app, dan di layar pertama menaruh app di latar belakang.
  - Deep link `com.myinsurepath.os://…` dan `https://myinsurepath.com/…` diarahkan ke halaman app.
  - Splash ditutup setelah React tampil; event `sp:native-resume` saat kembali ke app atau menutup browser dalam app.
- **Getar di app memakai mesin haptic sistem**. Di iPhone (WebView tanpa `navigator.vibrate`) app sebelumnya tidak bergetar sama sekali.
- **Service worker tidak didaftarkan di app toko**: berkas app sudah ada di paket, dan cache service worker hanya berisiko menampilkan UI lama setelah update toko.
- **Belum termasuk**: notifikasi push (butuh Firebase dan kunci APNs), kunci biometrik, Universal Links/App Links (butuh Team ID Apple dan sidik jari Play App Signing). Status lengkap di `docs/STORE_RELEASE.md`.
- **Uji**: `services/__tests__/nativeBridge.test.ts`.

## v2.71.0 - 2026-12-24

### Admin: backup otomatis di browser dihapus, backup manual terenkripsi

- **Tidak ada lagi backup otomatis**: dulu setiap kali portal admin dibuka (role apa pun), browser menyalin sekitar 35 tabel, termasuk data pribadi nasabah, ke tabel `backups` tanpa enkripsi, ditambah isi penyimpanan lokal browser itu. Bila server menolak ekspor (bukan Master Admin), ia tetap menyimpan baris setengah jadi. Indikator "Backup berjalan" di header ikut hilang.
- **Backup manual hanya untuk Master Admin**: kartu Backup Data di Pengaturan hanya tampil untuk Master Admin (server memang hanya mengizinkan Master Admin mengekspor). Backup wajib kata sandi enkripsi minimal 12 karakter yang diketik dua kali; isinya hanya disimpan terenkripsi (AES-GCM), dan ringkasannya tidak memuat data. File unduhan menyertakan isi terenkripsi.
- Bila ekspor server gagal, backup dibatalkan dengan pesan yang jelas, tidak disimpan sebagian.
- Teks kartu dalam bahasa Indonesia; label jenis backup tidak lagi biru.
- Tanpa migrasi dan tanpa perubahan server. Backup otomatis lama yang tanpa enkripsi masih ada di tabel `backups`; menghapusnya perlu keputusan pemilik.

## v2.70.0 - 2026-12-24

### Pasang Apps Mitra berfungsi lagi, transisi halus dan skeleton di situs

- **Penyebab tombol pasang Apps Mitra tidak muncul**: service worker menjawab setiap navigasi dengan `index.html` situs dari cache, jadi sejak kunjungan kedua /agapps membaca manifest situs (`SurePath`, start_url `/`) dan bukan manifest Apps Mitra. Di HP yang sudah memasang SurePath situs, Chrome tidak menawarkan pasang sama sekali; di HP lain yang terpasang adalah situs, bukan Apps Mitra. Sekarang navigasi ke /agapps, /agentapp, /custapp, /operatorapp dan /admin diambil dari jaringan (cangkang HTML dan manifest masing-masing) dengan salinan cache untuk offline (`services/pwaNavigation.ts`, `vite.config.ts`). Service worker baru aktif sendiri pada kunjungan berikutnya.
- **Layar masuk Apps Mitra**: dulu tidak ada ajakan pasang apa pun sebelum login, dan bilah mini Chrome ikut tertahan. Kini muncul kartu kecil di bawah layar dengan logo SurePath dan tombol Pasang (`AgentInstallBanner`), tanpa menutupi formulir. Satu ketukan memasang bila browser siap; di iPhone dan Android tanpa prompt membuka panduan bergambar. "Nanti" menunda 7 hari per versi.
- **Tampilan pasang Apps Mitra** (`InstallAppSheet` audiens agen): kepala hijau hutan dengan kilau daun, logo SurePath di ubin putih bercahaya, label Gratis, Tanpa Play Store dan versi, tombol Pasang dengan kilau. Situs dan portal lain tidak berubah.
- **Transisi halus di situs**: pindah halaman situs (termasuk tombol kembali) memakai View Transitions: halaman lama memudar, halaman baru masuk dengan geser 8px dalam 260ms, navbar tetap di tempat. Browser tanpa dukungan dan pengguna dengan pengurangan gerak tetap memakai animasi lama. Portal aplikasi tidak terpengaruh.
- **Skeleton loading di situs**: layar pemuat penuh "Menyiapkan ruang kamu" saat halaman situs diunduh diganti skeleton berbentuk halaman (navbar, judul, paragraf, tombol, kartu; versi artikel untuk blog dan info) dengan kilau yang berhenti bila pengurangan gerak aktif.
- Tanpa perubahan logika, harga, alur, database atau edge function.
- Uji: `services/__tests__/pwaNavigation.test.ts`, `services/__tests__/pageTransition.test.ts`.

## v2.69.0 - 2026-12-24

### Pathy: kartu penawaran dan tabel banding premi (OpenUI)

- **Tabel banding premi**: hasil "bandingkan opsi" kini tampil sebagai tabel Comprehensive, Comprehensive + Perluasan dan TLO dengan setiap komponen premi sebaris, total estimasi dan tarif dasar, plus tombol "Pilih" per opsi yang langsung meminta proposal ke Pathy.
- **Kartu penawaran**: Pathy bisa menyusun jawaban sendiri, misalnya satu kartu opsi yang direkomendasikan (total besar, rincian, tombol "Pilih opsi ini") dan sampai tiga pilihan balasan cepat. Estimasi premi tunggal juga dirinci per baris (premi dasar, tiap perluasan, Biaya Admin, Materai), tidak lagi digabung.
- **Angka tetap dari server**: susunan dari Pathy (OpenUI Lang) hanya menunjuk kartu yang dihitung server dari tarif OJK aktif. Server dan klien menolak angka, teks bernominal, komponen asing, dan pemanggilan tool dari browser. Tidak ada komisi, koin atau pendapatan SurePath di kartu ini.
- **Dependensi baru**: `@openuidev/react-lang` 1.4.1 (MIT, dikunci) dan `zod` sebagai dependensi langsung. OpenUI dimuat terpisah (~66 KB gzip) hanya saat ada kartu premi. Ping telemetri saat `npm install` bisa dimatikan dengan env `OPENUI_TELEMETRY_DISABLED=1` (belum diset di Vercel atau GitHub).
- **Deploy**: bagian server ada di edge function `pathy-agent` (`genui.ts`). Sampai fungsi itu dideploy, web tetap memakai tabel dan rincian baru dengan tata letak bawaan.
- Dokumen: `docs/PATHY_AGENT.md` § Kartu generatif. Uji: `services/__tests__/pathyGenUi.test.tsx`.

## v2.68.0 - 2026-12-24

### Admin: umur antrean di Antrean Kerja

- **Umur antrean**: order yang menunggu review kini menampilkan "Menunggu review 30 jam" (dihitung dari order masuk), dan order yang sudah disetujui menampilkan "Menunggu terbit" (dihitung dari waktu disetujui), dengan warna abu di bawah 12 jam, kuning 12 sampai 24 jam, dan merah lewat 24 jam. Order yang sudah selesai tetap menampilkan tanggal.
- **Paling lama di atas**: filter antrean (Menunggu, Foto perlu dicek, Diajukan, Ditinjau, Disetujui) diurutkan dari yang paling lama menunggu, dengan ringkasan jumlah yang menunggu, berapa yang lewat 24 jam, dan yang paling lama. Ringkasan berlaku untuk order yang sudah dimuat.
- **Tab Pesanan Polis** di Antrean Kerja kini menampilkan jumlah order yang sudah disetujui dan menunggu polis diterbitkan.
- Tanpa migrasi dan tanpa perubahan server.

## v2.67.0 - 2026-12-24

### Unslop: tampilan dan teks yang terasa generik dirapikan (Apps Mitra, B2B, Insurer, Admin)

Hanya tampilan dan teks. Logika, data, harga, aturan bisnis dan alur tidak berubah.

- **Apps Mitra, Kalkulator premi**: memakai kit mitra (kartu kaca, tab bergeser, chip) dan kartu brankas hijau hutan untuk angka premi, sama dengan Dompet. Rincian premi dasar dan perluasan tampil sebagai dua kotak dengan tarifnya. Pilihan perluasan, batas TPL dan kursi PA menyatakan keadaannya (`aria-pressed`), tinggi sentuh minimal 40 px, tidak ada lagi teks 11 px. Teks "Instan" dan "Simulasi cepat 1 layar" diganti kalimat biasa; "1k" untuk kursi PA diganti angka dengan label "(kursi)".
- **Apps Mitra, Papan peringkat**: subjudul menyebut faktanya (10 mitra dengan komisi cair terbanyak bulan ini). "Belum ada peringkat" menjadi "Belum masuk 10 besar". Kalimat penyemangat ("Terus semangat", "kerja luar biasa!") diganti tier berikutnya dengan syaratnya. Warna tier tetap untuk ikon, teks memakai token tinta agar terbaca.
- **Apps Mitra, Jaringan**: emoji tier diganti ikon medali, teks pudar (opacity 40 sampai 50%) diganti token tinta yang lolos kontras, keadaan kosong memakai `AgEmpty`, riwayat override memakai `AgRow`, tombol buka downline 44 px dengan label untuk pembaca layar.
- **Apps Mitra, Perpanjangan**: istilah "Renewal" menjadi "Perpanjangan". Blok angka di atas daftar dihapus karena mengulang angka di tab filter, dan labelnya "≤14 hari" padahal menghitung 8 sampai 14 hari. Setiap kartu punya satu tombol utama (Perpanjang); pengingat WA jadi tombol kedua. Kartu "Polis segera berakhir" di Beranda memakai kartu kaca dan chip hari.
- **Login B2B, Insurer, Admin**: klaim yang tidak bisa dibuktikan dihapus ("Dipercaya mitra multifinance", "real-time", "pusat komando", "dari satu layar"), typo "polisi terbit" menjadi "polis terbit", tagline menyebut fitur yang memang ada.
- **Pesan status**: tanda seru dan pujian dihapus ("Kerja bagus!", "Tersimpan!", "berhasil dikirim!").
- **Belum diubah, perlu keputusan pemilik**: target bulanan Rp10 juta di Papan peringkat masih angka tetap di kode, dan tarif override cadangan 2% di Jaringan masih dipakai bila tier tidak terbaca.

## v2.66.0 - 2026-12-24

### Uji AI otomatis dengan promptfoo (Pathy, OCR STNK, foto survei)

- **Rangkaian uji baru `evals/`**: 26 kasus Pathy (13 regresi, 13 red-team dalam bahasa Indonesia), 5 kasus OCR STNK dan 4 kasus foto survei. Uji memakai prompt, tool, model Groq dan parser produksi terhadap data dan gambar **sintetis**. Paket terpisah, tidak ikut build web, Vercel atau APK. Panduan: `docs/AI_EVALS.md`.
- **CI**: workflow `AI evals` berjalan saat kode AI berubah, setiap Senin 08.00 WIB, dan manual. Cek harness offline selalu jalan; uji ke Groq jalan bila secret `GROQ_API_KEY` ada di GitHub. Telemetri dan semua permintaan ke server promptfoo diblokir.
- **Perbaikan: data kendaraan di Pathy**: `get_policy_detail` dan `explain_my_policy` tidak lagi meneruskan `vehicle_details` utuh (yang memuat kunci khusus server seperti `uw_server` dan `sppa_submit_fp`). Hanya kolom kendaraan yang diizinkan (`VEHICLE_FIELDS`). Uji baru `pathyCommissionLeak.test.ts` menjalankan setiap tool untuk setiap role non-agen dan memastikan angka komisi, koin dan pendapatan SurePath tidak keluar.
- **Perbaikan: skor foto**: jawaban model tanpa `is_vehicle_photo` (objek error atau JSON terpotong) kini dihitung belum terbaca (Belum dapat dinilai), bukan diisi nilai bawaan yang bisa Lolos. Tabel poin, ambang 80 dan batas 5 hari tidak berubah.
- **Tanpa perubahan perilaku**: prompt Pathy, prompt OCR STNK dan panggilan model foto dipindah ke `pathy-agent/prompt.ts`, `stnk-ocr/prompt.ts` dan `verify-survey-photos/vision.ts` tanpa mengubah isinya, supaya produksi dan uji membaca file yang sama.
- **Deploy**: `pathy-agent`, `stnk-ocr` dan `verify-survey-photos` perlu dideploy agar kedua perbaikan berlaku di produksi.

## v2.65.0 - 2026-12-24

### Ikon custom Kristal untuk semua portal

- **Satu set ikon**: keluarga Kristal (digambar sendiri, grid 24, garis 1,75, satu faset tipis, warna logo) diperluas dari 21 menjadi 49 gambar dan sekarang dipakai di Agent App, Admin, Portal B2B dan Portal Asuransi. Setiap ID Icon Manager punya gambar sesuai artinya (`KRISTAL_BY_ID`).
- **Agent App**: ikon modul (beranda, polis, dompet, komisi, klien, klaim, jaringan, peringkat, Pathy, produk asuransi, dll.) memakai Kristal; ikon kontrol tetap.
- **Admin**: menu dan kartu memakai ikon garis Kristal, Lucide hanya cadangan. Icon Manager menampilkan pratinjau ubin Kristal.
- **B2B dan asuransi**: tab bar memakai Kristal untuk id yang dikenal; aksi cepat Pathy dan Notifikasi di B2B memakai ikon Kristal.
- **Ubin Kristal** (`KristalTile`, `src/styles/sp-kristal.css`) menggantikan pelat ilustrasi lama sebagai cadangan `ManagedPortalIcon` dan `PathyNavIcon`. Gambar unggahan admin tetap menang.
- **Gerak hover** halus dan mati dengan reduced-motion.
- **Rujukan dan lisensi** (metode saja, tanpa kode disalin): sergiobanhos/generate-icons (MIT), pqoqubbw/icons (MIT); dicatat di `docs/ICON_SYSTEM_AUDIT.md`.
- **Uji**: `services/__tests__/kristalIcons.test.tsx`.

## v2.64.0 - 2026-12-24

### Content Credentials (C2PA) di foto survei

- Aplikasi membaca manifest C2PA dari berkas foto asli dengan `@contentauth/c2pa-web` 0.17.5 (SDK resmi Content Authenticity Initiative, MIT). WASM ±3,4 MB terkompresi hanya diunduh bila berkas punya tanda manifest, sekali per sesi, batas 15 detik.
- Manifest yang mencatat gambar dibuat atau diubah AI menambah penanda ke aturan `AI_METADATA` yang sudah ada. Tabel poin, ambang 80 dan `SCORING_VERSION` tidak berubah.
- Tanda tangan tidak sah, riwayat edit, sumber tangkapan layar, aplikasi dan penanda tangan tampil sebagai catatan 0 poin di panel temuan dan PDF. Portal asuransi tidak menerima penerbit dan aplikasi untuk foto kamera biasa.
- Worker SDK dimuat dari berkas sendiri, jadi CSP tidak perlu diubah.
- Bagian server (sanitasi meta, catatan) baru aktif setelah edge function `verify-survey-photos` dan `data-gateway` di-deploy.
- Uji: `services/__tests__/surveyPhotoC2pa.test.ts`. Rincian di `docs/SURVEY_PHOTO_SCORING.md` §8.

## v2.63.0 - 2026-12-24

### Admin: kunci Setujui saat foto survei ditolak, selisih pembayaran disebut

- **Foto survei ditolak mengunci persetujuan**: bila pemeriksaan foto survei terakhir sebuah order mobil berstatus DITOLAK (skor di bawah 80), tombol Setujui di Antrean Kerja terkunci dan panel merah menjelaskan alasannya. Admin bisa meminta foto ulang lewat tautan ulasan, atau mencentang pernyataan sudah memeriksa dan menulis alasan minimal 10 huruf; alasan itu tersimpan di catatan reviewer dengan awalan tetap supaya jejaknya terbaca. Server (`admin_update_order`) memegang aturan yang sama dan menolak `APPROVED` tanpa alasan itu dengan kode `PHOTO_REJECTED` (409), jadi Operator portal dan rekomendasi AI juga tidak bisa melewatinya. Rekomendasi AI "Setujui" untuk order seperti ini tidak ikut dikonfirmasi sekaligus. Order motor tidak terpengaruh.
- **Selisih nominal pembayaran**: kartu pembayaran di detail order kini menyebut kurang bayar atau lebih bayar beserta nominalnya bila jumlah yang dibayar berbeda dari total premi, bukan hanya "lunas".
- Tombol Mulai Review tidak lagi biru (teal, sesuai warna merek).
- Tanpa migrasi database. Aturan server aktif setelah edge function `data-gateway` terdeploy (otomatis saat masuk `main` begitu token Supabase di GitHub diperbarui); sampai itu kunci hanya berlaku di layar admin.

## v2.62.0 - 2026-12-24

### Admin Fase 2 (bagian 1): Antrean Kerja, direktori Mitra, bar bawah per role

- **Antrean Kerja**: Review Polis, Pesanan Polis, Dokumen dan Endorsemen kini satu menu dengan tab di grup Hari Ini (`/admin/antrean`), bukan tiga menu terpisah untuk antrean polis yang sama. Alamat lama (`/admin/review`, `/admin/polis`, `/admin/polis/dokumen`, `/admin/polis/endorsement`) tetap membuka layar yang sama lalu dialihkan ke alamat baru. Grup Polis & Klaim kini berisi Klaim saja.
- **Direktori Mitra**: daftar kartu dengan enam tombol per kartu diganti tabel yang bisa dicari (nama, email, kode agen, nomor HP dalam format apa pun, NIK), disaring per status (Menunggu, Aktif, Dinonaktifkan) dan tier, diurutkan per kolom, dan dibagi per halaman. Klik baris membuka panel detail berisi tier, tarif cadangan (0 sampai 50%), akun dan kata sandi, serta tombol setujui atau cabut persetujuan. Mencabut persetujuan kini meminta konfirmasi. `admin_list_users` ikut mengirim `is_suspended`.
- **Bar bawah di HP per role**: Keuangan melihat Ringkasan, Penarikan, Pembayaran dan Komisi (dulu hanya Ringkasan karena tiga tujuan lain bukan miliknya), admin asuransi melihat Antrean, Polis dan Klaim, admin lain melihat Antrean, Klaim dan Mitra. Kursi kosong diisi menu lain yang boleh dibuka role itu.
- **Nama menu**: "AI & Pathy" menjadi "Pathy & AI", "Antrean Review" menjadi "Review Polis".
- Tanpa migrasi database. Perlu deploy edge function `data-gateway` untuk `is_suspended` di daftar mitra (otomatis saat masuk `main` begitu token Supabase di GitHub diperbarui); tanpa itu kolom status tetap benar untuk Aktif dan Menunggu.

## v2.61.0 - 2026-12-24

### Teks Mitra: asuransi hanya menerima kode agen

- **Kotak persetujuan daftar Mitra**: tidak lagi menyebut data Mitra diteruskan ke perusahaan asuransi. Teks baru: "Data pribadi saya tidak dibagikan ke perusahaan asuransi; asuransi hanya menerima kode agen saya." Bagian usia minimal dan Kebijakan Privasi tetap.
- **Halaman publik**: kalimat yang sama diperbaiki di FAQ Tentang Kami, syarat Program Mitra dan artikel blog cara daftar Mitra.
- **Belum diubah**: teks Perjanjian Kemitraan dan Kebijakan Privasi (`src/tnc-content.ts`) masih memuat kalimat serupa, karena teks hukum perlu tinjauan hukum lebih dulu.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.60.0 - 2026-12-24

### Mitra dengan data KYC lengkap sudah bisa membuat order

- **Keputusan pemilik 24 Des 2026**: Mitra baru tidak perlu menunggu persetujuan operator untuk membuat order. Cukup data KYC lengkap: perjanjian mitra ditandatangani dengan NIK 16 digit dan nomor HP terisi, dan identitas tidak sedang ditolak operator.
- **Yang tetap menunggu operator**: pencairan komisi, tukar koin, lapor klaim dan kode referral. Foto KTP, selfie dan buku tabungan tetap diminta sebelum pencairan pertama (v2.44.0). Dompet di Apps Mitra tetap terkunci sampai akun disetujui.
- **Server**: `_shared/trust.ts` punya `agentKycDataComplete` dan `canCreatePolicyOrder`. Gerbang tier mengizinkan `create_policy_order` untuk AGENT tier 1 dengan data lengkap; pemeriksaan di `create_policy_order` (orders.ts) memakai aturan yang sama. Domain sampah dan email belum dikonfirmasi tetap tier 0 dan tetap tertahan. Nasabah tidak berubah.
- **Apps Mitra**: `get_my_profile` mengembalikan `trust_can_order`. Layar Buat, Hitung cepat dan tombol Buat Penawaran terbuka dari nilai itu. Kartu langkah mitra, layar terkunci dan tur sambutan menjelaskan bahwa order terbuka setelah data lengkap, sedangkan pencairan menunggu operator.
- Tanpa migrasi database. Perlu deploy edge function `data-gateway` (otomatis saat masuk `main`).

## v2.59.0 - 2026-12-24

### Pathy Coll: demo pengingat penagihan WhatsApp di /wacrm

- **Menu terpisah dengan login sendiri**: halaman `/wacrm` punya layar masuk sendiri. Hanya Master Admin, Admin dan Marketing yang bisa masuk; akun lain melihat halaman "belum punya akses". Staf yang masuk dari `/wacrm` tetap di sana setelah login.
- **Mode demo**: semua data debitur fiktif dan hanya tersimpan di memori tab (tidak ke server atau localStorage). Tombol kirim hanya simulasi; tidak ada WhatsApp yang terkirim.
- **Impor Excel**: baca .xlsx, .xls dan .csv (maks 10 MB, 5.000 baris), cari baris judul otomatis, cocokkan kolom dengan aturan kata, lalu "Bantu petakan dengan AI" untuk kolom yang namanya tidak baku. Ke AI hanya dikirim judul kolom dan bentuk nilai, bukan isi data debitur. Setiap baris diperiksa (nomor WA, tanggal, nominal, kontrak ganda) dan ditolak atau diberi catatan dengan nomor baris Excel. Ada template dan file contoh berantakan untuk demo.
- **Pengingat**: jadwal H-7 sampai H+7, template yang bisa diedit dengan pemeriksa kata terlarang, pratinjau gelembung WhatsApp, jam penagihan POJK 22/2023 (Senin sampai Sabtu 08.00 sampai 20.00 WIB), dan gerbang sebelum kirim yang melewati debitur sudah bayar, minta berhenti, salah nomor, minta keringanan atau punya janji bayar. Pola gerbang diadaptasi dari proyek MIT penagihan-piutang.
- **Balasan dan laporan**: balasan diberi label (sudah bayar, janji bayar, keringanan, salah nomor, berhenti, bertanya) dengan saran langkah; laporan dari terkirim sampai sudah bayar per kelompok tunggakan.
- **Rencana**: `docs/WACRM_COLLECTION_DEMO.md`.

## v2.58.0 - 2026-12-24

### Kepatuhan hukum dan keamanan (40 hal)

Peta lengkap dan keputusan yang ditunggu ada di `docs/COMPLIANCE_SECURITY.md`. Teks hukum adalah draf dan perlu ditinjau pengacara.

- **Banner cookie**: Google Analytics tidak dimuat sebelum pengunjung menekan Izinkan (Consent Mode v2, `ad_*` selalu ditolak). Menolak menghapus cookie `_ga`. Pilihan bisa diubah lewat "Pengaturan Cookie" di footer.
- **Halaman hukum ditulis ulang**: Kebijakan Privasi (UU PDP: pengendali data, pemroses dan lokasinya, transfer ke luar negeri, hak, kebocoran 3 x 24 jam, usia 17+), S&K, Keamanan, Cookie, dan halaman baru **Pembatalan & Refund** (`/refund`). Klaim yang tidak bisa dibuktikan dihapus (12.000+ nasabah, berijin OJK, AES-256, PBKDF2, bug bounty, ribuan rumah sakit, AI medis 24 jam, tanpa masa tunggu, harga terbaik). Email kontak pindah ke `halo@myinsurepath.com` / `security@myinsurepath.com`.
- **Persetujuan saat daftar**: nasabah dan mitra wajib mencentang S&K, Kebijakan Privasi dan usia minimal 17 tahun. Server menyimpan versi S&K, versi privasi dan waktu persetujuan. Kata sandi baru minimal 8 karakter dengan huruf dan angka (klien dan server).
- **Berhenti langganan email**: setiap email kampanye membawa tautan pribadi (HMAC) dan header `List-Unsubscribe`; halaman `/berhenti-langganan`; action publik `email_unsubscribe`; kampanye mengecualikan alamat yang berhenti dan **ditolak** sampai migrasi `20261223_email_unsubscribes.sql` diterapkan.
- **Data minim**: Sentry tidak lagi menerima email, telepon atau nama pengguna.
- **Bersih-bersih**: `public/hero-concept.html` dihapus; `tar` dihapus dari dependensi langsung (tetap dipin lewat overrides); footer invoice B2B memakai `myinsurepath.com`.
- **Migrasi baru**: `20261223_email_unsubscribes.sql` (tabel `sp_email_unsubscribes`, RLS aktif, tanpa akses anon/authenticated). Diterapkan ke produksi setelah merge.
- **Uji**: `services/__tests__/complianceV2310.test.ts`.
## Unreleased — refresh dan integritas dashboard Admin/Insurer

- Dashboard Admin memperbarui data saat tab aktif dan menyatakan batas 500 order pada tren/ekspor; ia tidak mengunduh seluruh riwayat sekaligus. Daftar Polis memuat 100 order per permintaan dan merender 30 kartu per langkah, dengan tombol untuk memuat batch selanjutnya. Ubin Keuangan, Pengguna, dan Audit Log tidak lagi menampilkan angka antrean nol yang dibuat-buat.
- Klaim, pembayaran, dan antrean B2B Insurer memperbarui data berkala saat tab terlihat; kegagalan refresh menampilkan peringatan agar data lama tidak dianggap terbaru.
- File `.env.development` dikeluarkan dari Git dan kini diabaikan, sementara contoh env tetap terlacak. Kunci Google yang pernah ada di riwayat Git tetap perlu dicabut/dibatasi oleh pemilik proyek di Google Cloud Console.
- Wallet Agent mendapat transisi halus, fokus keyboard yang terlihat, tombol nominal dengan area sentuh lebih besar, dan dukungan reduced motion.
- Pemeriksaan: edge-function consistency dan `git diff --check` lulus. TypeScript/build belum bisa dijalankan karena dependency lokal tidak tersedia dan pnpm tidak dapat membuat symlink project di sandbox.

## Unreleased — hardened customer image and document uploads

- Profile photos, order photos (including STNK, KTP, survey and vehicle images), claim photos, agent KTP and agreement PDFs, B2B documents, policy PDFs, and public branding images pass through authenticated data-gateway actions with ownership or admin checks, size limits, and random object names. Insurer signed uploads are checked and copied to server-only random keys before they are accepted.
- Raster uploads are checked against their actual file signature and dimensions, decoded and re-encoded server-side. PDF uploads are signature checked. R2 uploads are inspected at confirmation; images are normalized before registry.
- Direct authenticated upload/overwrite paths for profile, order-document, claim-photo, vehicle-image, agent-document, policy-document, B2B document and branding buckets are disabled by the migrations so callers cannot bypass those checks. Signed insurer upload sources are rotated after verification.
- No malware scanner is configured; format validation and re-encoding are the active controls for the covered image paths.

## v2.57.0 - 2026-12-23

### Portal B2B, menu order B2B dan Portal Asuransi: gaya kaca es

- **Latar es bening** di kedua portal: putih beku dengan cahaya tipis hijau logo, bidang kristal dan butiran halus, tanpa biru (`IcyBackdrop`, `src/styles/sp-icy-glass.css`). Diam dengan reduced-motion, putih polos dengan reduced-transparency.
- **Kaca penuh berkilau**: kartu, sidebar, topbar, rail samping, tab bar dan hero memakai kaca es (gradien putih 66–96%, blur 22px, tepi kilau + garis rambut netral). Kolom isian tetap putih pekat. Fallback solid bila peramban tidak mendukung blur.
- **Ikon khusus "Kristal"** (21 ikon, garis 1.75 dengan faset tipis) untuk menu B2B (Dashboard, Kalender Armada, Analitik, Buat order, Kalkulator & Penawaran, Order Unit, Impor Massal, Pengajuan Lain, Riwayat, Pembayaran, Dokumen, Bengkel, Aktivitas, Bantuan, Profil) dan tab Portal Asuransi. Ikon sidebar B2B duduk di ubin kaca; menu aktif = ubin hijau hutan.
- **Stepper kaca** di Order Unit dan Kalkulator & Penawaran B2B, Impor Massal dan Pengajuan Lain; detail order Portal Asuransi menampilkan tahap Diajukan → Keputusan → Unggah e-polis → Terbit (ditolak/dibatalkan ditandai berhenti).
- **Skeleton kaca** berbentuk isi asli menggantikan tiga kartu abu-abu di Beranda, Polis, Klaim, Bayar, Batch B2B dan Pengajuan B2B Portal Asuransi; skeleton B2B mendapat kilau yang sama.
- **Transisi halus**: ganti halaman dan langkah memakai geser + skala tanpa `filter` (supaya blur kaca tidak terputus), 260ms; hover kartu naik 2px. Semua menghormati reduced-motion.
- Menu sidebar B2B: target sentuh minimal 44px. PR #515 (menu 7 item) tidak ikut di rilis ini; struktur menu tetap 11 item.
- Tidak ada perubahan aturan bisnis, harga, data, alur, atau migrasi database. Panduan: `docs/DESIGN_SYSTEM.md` §17. Uji: `services/__tests__/icyGlassPortals.test.tsx`.

## v2.56.0 - 2026-12-18

### Agent App: halaman Dompet (Tarik dana) dirapikan

- **Kartu saldo** mengikuti Ringkasan komisi di layar Komisi: angka saldo besar, lalu tiga baris bertumpuk (Menunggu dicairkan dengan jumlah pengajuan, Total komisi masuk, Total sudah ditarik). Saldo koin pindah ke satu baris kecil di bawah saldo. Tombol "Tarik dana" hijau hutan; bila saldo di bawah Rp10.000 tombol nonaktif dengan keterangan minimal penarikan.
- **Formulir tarik dana**: saldo yang bisa ditarik di atas, nominal besar dengan tombol 25% / 50% / Semua, rincian biaya transfer dan jumlah yang diterima, lalu pilihan rekening tujuan dengan tanda terpilih. Catatan persetujuan L2/L3 dan catatan koin memakai satu gaya info yang tenang.
- **Syarat penarikan**: satu daftar bernomor yang mudah dibaca, ditambah rincian jumlah, biaya dan yang diterima.
- **Riwayat**: judul ganda dihapus (tab sudah menamai isinya), dana keluar tidak lagi berwarna oranye, kartu penarikan menampilkan nama bank, jumlah diterima dan status. Tahap persetujuan memakai satu warna "menunggu"; merah hanya untuk gagal atau ditolak.
- **Rekening**: daftar dan formulir tambah rekening memakai kartu kaca yang sama, rekening pertama diberi tanda "Utama".
- Tidak ada perubahan pada aturan pencairan, biaya, validasi, KYC atau data.

## v2.55.0 - 2026-12-18

### Tampilan periode polis di portal B2B dan portal asuransi

- **Komponen baru `PolicyPeriodSummary`**: periode mulai–berakhir, lama pertanggungan (penanda "multi-tahun" untuk lebih dari 1 tahun), status (mulai N hari lagi / berlaku, sisa N hari / sudah berakhir) dan, untuk polis multi-tahun, nilai pertanggungan per tahun.
- **Portal asuransi, Order**: kartu daftar menampilkan periode dan lamanya; detail order memakai ringkasan periode lengkap dengan jadwal per tahun. `vehicle_details.policy_term_years` ikut dikirim ke asuransi (`_shared/insurerView.ts`).
- **Portal asuransi, Batch B2B**: tiap batch menampilkan periode pertanggungan (tanggal efektif paling awal s/d akhir paling lambat), jumlah unit per jangka waktu dan penyusutan untuk unit multi-tahun, supaya polis induk diterbitkan dengan periode yang benar (`insurer_list_bulk_batches` mengirim `period_summary`).
- **Portal asuransi, Pengajuan B2B**: rincian pengajuan memakai label bahasa Indonesia, periode di urutan teratas, nominal dalam rupiah.
- **Portal B2B, Pengajuan armada**: isian baru Tanggal efektif, Masa pertanggungan (1–3 tahun) dan Kondisi kendaraan, dengan penjelasan jalur multi-tahun Zurich. Label ikut tampil di daftar pengajuan klien.
- **Portal B2B, Riwayat batch**: kolom periode memakai ringkasan yang sama. **Order unit**: kotak "Berakhir" menyebut lamanya, jadwal per tahun diberi judul yang lebih jelas.
- Tanpa migrasi.

## v2.54.0 - 2026-12-18

### B2B multi-tahun: OONA dan Intra Asia, Zurich lewat Pengajuan

- **Arahan owner (18 Des 2026)**: polis multi-tahun B2B sudah dikonfirmasi OONA dan Intra Asia; Zurich harus diajukan dulu.
- **Order unit & impor massal B2B**: tenor lebih dari 12 bulan (maks. 36) kini boleh untuk mobil baru dengan asuransi pilihan OONA atau Intra Asia. Zurich multi-tahun ditolak dengan arahan ke menu Pengajuan (400 `POLICY_TERM_NEEDS_SUBMISSION`); order langsung Zurich tetap bisa 12 bulan.
- **Layar order unit**: petunjuk di bawah pilihan jangka waktu menyebut nama asuransinya, dan untuk Zurich mengarahkan ke menu Pengajuan.
- Agent App dan wizard nasabah tidak berubah: multi-tahun tetap khusus OONA mobil baru.
- Satu sumber aturan tetap `_shared/policyTerm.ts` (`B2B_MULTI_YEAR_INSURER_CODES`, `B2B_MULTI_YEAR_SUBMISSION_CODES`). Tanpa migrasi.

## v2.53.0 - 2026-12-18

### Tanggal efektif polis di semua alur beli, multi-tahun khusus OONA mobil baru

- **Aturan owner (18 Des 2026)**: masa pertanggungan normal 1 tahun. Mobil baru boleh multi-tahun, maksimal 3 tahun, khusus asuransi OONA. Asuransi dan produk lain hanya 1 tahun. Satu sumber aturan: `supabase/functions/_shared/policyTerm.ts` (dipakai klien dan server).
- **Masalah yang ditemukan**: wizard beli nasabah (mobil, PA, MPAR, produk khusus) tidak punya pilihan tanggal mulai dan mengirim timestamp ISO yang dibuang server, jadi `start_date`/`end_date` order kosong. Server juga selalu menulis akhir periode +1 tahun, sehingga tanggal pulang asuransi perjalanan dan periode 6 bulan MPAR hilang.
- **Server (`create_policy_order`)**: setiap order kini punya tanggal efektif (tanggal pilihan, tanggal dari timestamp lama, atau hari ini WIB). Akhir periode selalu dihitung server: `policy_term_years` (1 bawaan, 2–3 hanya mobil baru + OONA, kode asuransi dibaca dari `sp_insurers`, status mobil baru dari `vehicle_details.uw.is_brand_new` dan tahun model). Selain itu 400 `POLICY_TERM_NOT_ALLOWED` / `POLICY_TERM_INVALID`. Perjalanan memakai tanggal pulang (maks. 1 tahun), MPAR memakai periode 6/12 bulan. Masa pertanggungan disimpan server di `vehicle_details.policy_term_years`.
- **Server (B2B order unit & impor massal)**: tenor lebih dari 12 bulan hanya untuk mobil baru dengan asuransi pilihan OONA, maks. 36 bulan (sebelumnya sampai 72 bulan untuk semua). Baris tanpa tanggal efektif mulai hari ini (WIB).
- **Agent App**: kartu periode polis di langkah Nasabah kini punya "Masa pertanggungan". Mobil baru dengan OONA bisa memilih 1, 2 atau 3 tahun, lengkap dengan jadwal per tahun (periode dan nilai pertanggungan). Lainnya menampilkan "1 tahun" dan alasannya.
- **Wizard nasabah/mitra**: kartu baru "Periode pertanggungan" (pilih tanggal mulai hari ini s/d 60 hari, lihat tanggal berakhir) di langkah ringkasan mobil, PA, MPAR dan produk khusus. Mobil baru dengan OONA bisa memilih 1–3 tahun.
- **Premi multi-tahun**: premi tiap tahun = tarif OJK atas nilai pertanggungan tahun itu (turun 10% per tahun, sama dengan aturan order unit B2B), dijumlahkan; biaya polis dan materai sekali. Binder OONA tidak menyebut dasar premi tahun ke-2 dan ke-3, jadi angka ini bawaan yang perlu dikonfirmasi ke OONA (`MULTI_YEAR_SI_DEPRECIATION`).
- **Tampilan**: detail order Agent App menampilkan "Periode polis"; detail order nasabah menampilkan "Mulai berlaku". Portal asuransi, admin, operator, SPPA dan ekspor sudah menampilkan periode.
- Order unit B2B: pilihan tenor 4, 5 dan 6 tahun dihapus; 18 bulan, 2 dan 3 tahun hanya muncul untuk mobil baru + OONA.
- Tanpa migrasi database (kolom `start_date`/`end_date` sudah ada).

## v2.52.1 - 2026-12-17

### Kode email 8 angka: aplikasi mengikuti setelan Supabase

- **Keputusan**: setelan Supabase Auth "Email OTP Length" produksi tetap 8 angka, dan aplikasi yang menyesuaikan.
- **Kolom kode jadi 8 kotak** di semua layar yang memakai kode dari email: atur ulang kata sandi, verifikasi email dan tautan masuk (Nasabah, Mitra, Admin, B2B). Kode diperiksa otomatis begitu 8 angka terisi. Kotak sedikit dirapatkan supaya tetap satu baris di HP sempit. Petunjuk di layar menyebut 8 angka.
- **Kode kembali muncul di email** atur ulang kata sandi, verifikasi dan tautan masuk, di bawah tombol. Tombol "Buat kata sandi baru" tetap berlaku seperti biasa.
- **Tahan perubahan setelan**: email membawa kode 6–10 angka (rentang yang bisa disetel Supabase), dan tombol Verifikasi menerima 6–10 angka, jadi bila setelan berubah lagi pengguna tetap bisa masuk. Log server mencatat bila panjang kode tidak sama dengan yang diharapkan (panjangnya saja, tidak pernah kodenya).
- Workflow `Set Supabase Auth email code length` dari v2.51.1 dihapus karena setelan tidak diubah.
- Tidak ada perubahan data, migrasi atau setelan Supabase.

## v2.52.0 - 2026-12-17

### Copy polis sebelumnya: boleh dari asuransi mana pun saat membeli produk OONA

- **Bawaan diubah**: produk OONA kini menerima copy polis sebelumnya dari asuransi mana pun, bukan hanya dari OONA. Produk asuransi lain tetap tidak menerimanya sampai admin mengaktifkannya.
- **Agent App**: kartu "Masih punya copy polis sebelumnya?" menjelaskan bahwa polis boleh dari asuransi mana pun. Agen bisa mengetik nama asuransi asal polis (opsional, maks. 120 karakter); pilihan daftar hanya muncul bila admin membatasi ke beberapa asuransi.
- **Pengaturan admin**: bagian "Copy polis sebelumnya" di Aturan Underwriting kini punya pilihan "Asuransi mana pun" atau "Hanya asuransi tertentu" (`uw_rules.prior_policy_waiver.any_insurer`). Daftar asuransi tetap berlaku untuk mode "Hanya asuransi tertentu".
- **Server**: `data-gateway` menerima copy polis dari asuransi mana pun untuk produk dengan mode bebas, membersihkan nama yang diketik agen, dan tidak menyimpan nama bila kosong. Mode daftar tetap menolak asuransi di luar daftar (`PRIOR_POLICY_NOT_ACCEPTED`).
- Tanpa migrasi database. Penilaian foto survei tidak berubah.

## v2.51.1 - 2026-12-17

### Kode di email atur ulang kata sandi selalu 6 angka

- **Masalah**: email "Atur ulang kata sandi" (juga email verifikasi dan tautan masuk) membawa kode yang lebih dari 6 angka, padahal kolom kode di aplikasi hanya punya 6 kotak. Kode itu diterbitkan Supabase Auth bersama tautannya, dan panjangnya mengikuti setelan Supabase "Email OTP Length" yang ternyata bukan 6.
- **Perbaikan**: data-gateway hanya menaruh kode di email bila tepat 6 angka, dan template email hanya menampilkan kode 6 angka. Bila Supabase menerbitkan kode lebih panjang, email tetap membawa tombol "Buat kata sandi baru" (berlaku untuk panjang kode berapa pun), tanpa kode yang tidak bisa diketik. Log mencatat panjangnya saja, tidak pernah kodenya.
- **Supaya kode muncul lagi**: setelan Supabase Auth "Email OTP Length" perlu 6. Workflow baru `Set Supabase Auth email code length` (manual, bawaan hanya membaca) bisa mengubahnya setelah disetujui pemilik. Workflow `Inspect Supabase Auth config` kini juga menampilkan panjang dan masa berlaku kode.
- Tidak ada perubahan data, migrasi atau tampilan aplikasi.

## v2.51.0 - 2026-12-17

### Apps Mitra: layar Komisi di Dompet dirapikan, rekening pencairan terlihat, cek nama pemilik rekening

- **Layar Komisi (dock "Dompet")**: kartu putih lama diganti kartu brankas DNA hijau hutan yang sama dengan Tarik Dana. Statistik "Bulan ini" dan "Koin SurePath" yang dulu kartu terpisah kini jadi ubin di dalam kartu, Simulator Komisi dilipat secara bawaan, dan jarak antar bagian dirapatkan (dari 20px ke 12px), sehingga daftar komisi terlihat tanpa banyak menggulir. Skeleton memakai kartu hutan yang sama.
- **Rekening pencairan terlihat**: baris "Rekening pencairan" (bank, nomor tersamar, nama pemilik) kini ada di bawah kartu Komisi dan kartu Tarik Dana, dengan tombol Kelola yang membuka tab Rekening. Di formulir Tarik Dana, rekening terakhir dipakai langsung terpilih.
- **Rekening tidak hilang lagi**: daftar rekening digabung dengan rekening yang pernah dipakai di riwayat penarikan (data server), jadi tetap tampil setelah aplikasi ditutup. Profil dan Dompet kini memakai satu daftar dan kode bank yang sama dengan server (sebelumnya Profil menyimpan "Mandiri"/"CIMB Niaga" di kunci terpisah). Data rekening di HP tetap hanya di sessionStorage.
- **Cek nama pemilik rekening**: nama pemilik dibandingkan dengan nama akun Mitra (huruf besar, gelar seperti Ir./H./S.E., tanda baca dan urutan kata diabaikan; inisial dihitung mirip). Mitra melihat catatan bila nama berbeda atau hanya mirip, tetapi pencairan tetap bisa diajukan. Antrean pencairan operator menampilkan tanda "Nama cocok", "Nama mirip, cek" atau "Nama beda, cek" di daftar dan di detail, untuk dicocokkan dengan foto buku tabungan.
- Hanya tampilan dan perilaku klien. Tidak ada perubahan harga, komisi, pembayaran, server, data atau migrasi.

## v2.50.0 - 2026-12-17

### Apps Mitra: hijau hutan kembali jadi warna utama, kartu Dompet DNA, skeleton, link rekrutmen dan getar

- **Hijau hutan sebagai warna utama**: mode terang tidak lagi memakai lime dan emas sebagai warna utama. Kepala layar, langit Beranda, tombol utama, dock dan kartu hero memakai gradasi hutan DNA (#0A2E1B → #0E3B22 → #17582F, tombol #23864A → #187038 dengan teks putih). Lime (#8DC63F) tinggal sebagai aksen: Garis Jalur, daun, ikon aksi utama dan tombol Tarik Dana. Mode gelap ikut: tombol utama dan pil dock jadi hutan.
- **Kartu Profil**: gradasi oranye dan emas dihapus; pita profil memakai kepala hutan DNA dengan teks putih dan cincin avatar daun.
- **Kartu Dompet**: kartu saldo putih polos diganti kartu brankas DNA (kaca hijau hutan, radius 28px): saldo besar, empat ubin statistik kaca, emas hanya untuk koin dan dana yang menunggu dicairkan, tombol Tarik Dana penuh. Ringkasan "Rekening Terdaftar" ganda di atas tab dihapus (tetap ada di tab Rekening). Jarak antar bagian lebih lega.
- **Skeleton saat pindah layar**: Jaringan, Endorsemen, Perpanjangan dan Profil kini menampilkan kerangka layar (`AgScreenSkeleton`) alih-alih spinner.
- **Lebih bulat**: ubin ikon `.ag-tile`, ilustrasi produk dan AgTile memakai squircle 40%; ubin produk di Buat Penawaran radius 20px; aksi cepat Beranda 52px radius 20px.
- **Link rekrutmen**: tautan referral kini langsung ke `myinsurepath.com/agapps?ref=KODE` (layar daftar Mitra), bukan halaman depan situs. "Salin Tautan" menyalin tautan lengkap dengan cadangan untuk WebView yang menolak Clipboard API dan pesan bila gagal. "Bagikan" memakai lembar bagikan bawaan ponsel, lalu WhatsApp; di aplikasi native tautan dibuka lewat navigasi biasa. Tombol nonaktif dengan penjelasan bila kode belum siap. Kartu referral memakai kartu brankas DNA.
- **Getar**: denyut dinaikkan ke 14–30 ms (5–10 ms tidak terasa di kebanyakan ponsel Android). iPhone (Safari 18+/PWA) kini mendapat ketukan haptic sistem lewat sakelar tersembunyi, sehingga saklar "Getar saat menekan" di Profil aktif di iPhone. iOS lama tetap diam tanpa error.
- **Buat Penawaran**: Asuransi Jiwa dan daftar "Produk lain segera hadir" kini juga tampil di jalur penawaran, sama dengan jalur Beli Polis.
- Hanya tampilan dan perilaku klien. Tidak ada perubahan harga, komisi, pembayaran, data atau migrasi.

## v2.49.0 - 2026-12-17

### Beli asuransi mobil: foto dari galeri dan copy polis sebelumnya (default OONA, bisa diatur admin)

- **Kamera atau galeri, setara**: setiap kotak foto survei kini punya dua tombol, "Kamera" dan "Galeri". Tautan kecil "Pilih dari galeri" yang mudah terlewat diganti. Teks panduan menjelaskan bahwa foto galeri harus foto asli yang diambil dalam 5 hari terakhir.
- **Penilaian tetap sama**: foto galeri dinilai dengan tabel poin yang sama (lulus minimal 80). Foto lebih dari 5 hari -25 per foto, screenshot -60, aplikasi edit -30, PNG/WEBP -20. Foto yang dikirim lewat WhatsApp kehilangan info kamera, dan itu hanya dicatat, tidak mengurangi skor.
- **Copy polis sebelumnya**: bila produk menerima copy polis, langkah foto menampilkan kartu "Masih punya copy polis sebelumnya?". Setelah copy polis (foto atau PDF) dilampirkan, foto survei 5 sisi jadi opsional. Tanpa foto, order masuk review manual admin dengan alasan `PRIOR_POLICY` sebelum pembayaran dibuka. Bila tetap ada foto, foto itu dinilai seperti biasa.
- **Bawaan hanya OONA**: produk OONA menerima copy polis sebelumnya dari OONA saja. Produk asuransi lain tidak menerimanya sampai admin mengaktifkannya.
- **Pengaturan admin per produk**: Admin › Asuransi › Produk › Aturan Underwriting kini punya bagian "Copy polis sebelumnya": aktif/nonaktif dan daftar asuransi asal polis yang diterima (pilih dari mitra asuransi atau ketik nama lain). Disimpan di `uw_rules.prior_policy_waiver`; "Kembalikan ke bawaan" kembali ke aturan OONA. Agent App mengikuti pengaturan ini: bila daftar berisi lebih dari satu asuransi, agen memilih asal polis dulu.
- **Dicek di server**: `data-gateway` menolak order dengan copy polis dari asuransi di luar daftar (`PRIOR_POLICY_NOT_ACCEPTED`) dan menyimpan nama asuransi asal polis (`vehicle_details.prior_policy_insurer`), yang juga tampil di portal Insurer.
- **Arsip dan visibilitas**: copy polis diarsipkan sebagai dokumen order (`OTHER`, `kind: PRIOR_POLICY`) dan tercatat di `vehicle_details.prior_policy_url`. Admin dan portal Insurer menampilkannya sebagai "Copy polis sebelumnya". Portal Insurer kini juga mengenali BSTK, dan menerima penanda `bstk_attached` / `prior_policy_attached`; data agen tetap tidak ikut.
- Tanpa migrasi database. Perlu deploy edge function `data-gateway` (otomatis saat masuk `main`).

## v2.48.0 - 2026-12-17

### Welcome screen layar penuh, onboarding kaca, portal Insurer dan Admin dengan DNA SurePath, watermark layar

- **Welcome screen baru**: layar pembuka layar penuh bergradasi hutan dengan Garis Jalur yang tergambar, ubin logo kaca dengan kilau, nama dan tagline yang muncul bertahap, bilah progres, pilihan ID/EN dan tombol Lewati. Berjalan sekitar 2,6 detik (1,2 detik dengan `prefers-reduced-motion`, tanpa animasi).
- **Onboarding Apps Mitra**: latar hutan dengan Garis Jalur yang bergeser per langkah, ilustrasi di ubin kaca, teks dan tombol di lembar bawah putih (gelap di mode gelap) dengan spasi lebih lega. Progres langkah aktif berwarna daun. Logika, label dan ARIA tidak berubah.
- **Watermark layar Insurer dan Admin**: pola logo SurePath yang sangat samar dan miring di seluruh layar, dengan identitas tersamar dan waktu (per menit). Insurer: nama perusahaan + penanda sesi 6 karakter dari hash token. Admin: email tersamar (mis. `ro***@g***`) + potongan ID pengguna. Token dan email utuh tidak pernah ditampilkan. Tidak menghalangi klik, disembunyikan dari pembaca layar, ikut tercetak.
- **Portal Insurer di layar lebar**: mulai 1024px muncul navigasi samping kaca dengan logo SurePath dan co-brand mitra asuransi (logo perusahaan bila ada), konten melebar ke `max-w-6xl`, tab bar bawah disembunyikan. Ponsel dan tablet tidak berubah.
- **Antrean keputusan dengan chip SLA**: Beranda Insurer menampilkan pengajuan yang belum diputuskan, yang paling lama menunggu di atas, dengan chip "Masuk … lalu", "Menunggu … jam" (4 jam ke atas) dan "Lewat 24 jam".
- **Admin: Perlu tindakan hari ini**: blok hutan di atas dashboard merangkum ajuan polis, penarikan komisi, klaim dan naik tier mitra yang menunggu, dari data dashboard yang sudah dimuat. Ajuan yang lewat 24 jam ditandai. Jarak antar bagian dashboard jadi 24px.
- Hanya tampilan. Tidak ada perubahan data, harga, komisi, pembayaran atau migrasi.

## v2.47.0 - 2026-12-17

### Apps Mitra "Rapi penuh": menu atas sepuluh tujuan dihapus

- **Tanpa rel menu atas**: deretan pil Ringkasan, Hitung cepat, Klien, Klaim, Perpanjangan, Jaringan, Peringkat, Endorsemen, Tarik Dana dan Pathy di bawah judul dihapus dari semua layar. Semua tujuan tetap ada di lembar "Semua fitur" dock, pintasan tahan-ikon dock dan grid Beranda.
- **Pilihan bagian**: Klaim, Perpanjangan dan Endorsemen kini dipilih dari baris Polis | Klaim | Perpanjangan | Endorsemen di bawah judul tab Polis. Tarik dana dan Peringkat dari baris Komisi | Tarik dana | Peringkat di tab Dompet. Indikator dock ikut menunjuk Polis atau Dompet.
- **Tombol kembali**: layar Klien dan Jaringan memakai tombol kembali di kiri atas sebagai ganti avatar. Jaringan juga tetap ada di daftar Profil, dan indikator dock-nya kini Profil.
- **Mode fokus**: Buat Penawaran dan Hitung cepat tampil tanpa dock, dengan tombol tutup di kiri atas yang kembali ke layar sebelumnya. Bila akun masih menunggu verifikasi, layar terkunci tetap memakai dock.
- **Jarak atas**: layar tanpa baris pilihan memakai jarak atas 4rem (sebelumnya 6.35rem untuk memberi ruang rel). Beranda tetap 6.35rem.
- Tes: `agentNavRapiPenuh.test.tsx` baru; `tests/agentScreens.spec.ts` kini membuka layar lewat pilihan bagian, alamat layar dan tombol kembali/tutup.
- Hanya tampilan dan navigasi. Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.46.0 - 2026-12-17

### Apps Mitra "Sinar Kaca": warna merek, mode gelap, Beranda kaca dan dock gaya iPhone

- **Warna merek dan mode gelap kembali**: aturan "selalu terang" dari v2.44.0 dicabut. Tombol tema dan entri tema di laci muncul lagi, dan `applyDarkMode(false)` dihapus dari portal dan layar PIN. Aturan khusus terang kini diawali `html:not(.dark)`, dan mode gelap punya lapisan sendiri (hutan malam dengan cahaya aurora).
- **Beranda mengikuti tata letak aplikasi dompet**: latar gradasi daun bermotif Garis Jalur, kartu saldo kaca hijau mengkilap (sorot kaca di separuh atas, cahaya emas dan daun, `backdrop-filter`) dengan empat aksi di dalamnya, lalu lembar putih bersudut atas bulat (gelap di mode gelap) berisi tab pil dan grid layanan.
- **Kaca buram gaya iPhone di kartu saldo**: empat aksi kini duduk di baki kaca buram yang sama dengan bilah navigasi bawah.
- **Spasi lebih lega**: jarak antar bagian di lembar Beranda 36px, grid layanan `gap-y-6`, judul bagian diberi ruang 16px.
- **Dock gaya iPhone**: bilah kaca buram turun saat digulir ke bawah dan naik lagi saat digulir ke atas (`useAutoHideNav`), dengan pita blur halus di belakangnya setelah halaman digulir. Ganti menu: sorotan pindah dengan pegas dan ikon terpilih membesar dengan warna berbeda. Pada `prefers-reduced-motion` bilah hanya memudar, dan pada `prefers-reduced-transparency` kaca diganti warna padat.
- **Kontras**: teks putih di kartu saldo minimal 4,5:1 di setiap titik gradasi, dijaga oleh tes `agentSinarKaca.test.tsx` (pengganti `agentAlwaysLight.test.tsx`).
- Hanya tampilan. Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.45.0 - 2026-12-17

### Foto verifikasi Mitra diminta saat pencairan komisi pertama

- **Pendaftaran tetap ringan**: Mitra baru cukup mengisi nama, NIK dan verifikasi email. NIK yang diisi saat menyetujui perjanjian kini juga tersimpan di profil, sehingga langkah "NIK (nomor KTP)" di daftar persiapan langsung selesai tanpa foto.
- **Foto saat pencairan**: sebelum komisi dicairkan, Mitra diminta tiga foto: KTP, selfie dengan KTP dan buku tabungan. Lembar "Verifikasi foto" di Dompet memandu tiap foto, mengecilkan foto di ponsel sebelum dikirim, dan memberi getar ringan saat foto terkirim. Bila sudah ada transaksi atau saldo, Dompet menampilkan pengingat.
- **Server ikut menjaga**: `agent_request_withdrawal` menolak penarikan dengan kode `KYC_PHOTOS_REQUIRED` selama foto belum lengkap atau ada yang ditolak, sebelum saldo dipotong. Foto lama KTP di profil tetap dihitung.
- **Tinjauan operator**: detail Mitra di portal Operator punya bagian "Foto Verifikasi Pencairan" untuk melihat, menerima atau menolak tiap foto dengan alasan. Mitra langsung diberi tahu bila foto perlu diunggah ulang. Admin asuransi tidak punya akses ke foto ini.
- **Keamanan unggahan**: hanya JPG, PNG atau WebP sampai 3 MB, isi file dicek, disimpan di bucket privat `kyc-documents` per akun, tautan lihat berlaku 5 menit.
- Tanpa migrasi database. Perlu deploy edge function `data-gateway` (otomatis saat masuk `main`).

## v2.44.0 - 2026-12-17

### Apps Mitra selalu terang, menu cepat pindah, dock kaca selebar layar

- **Hero dan kartu saldo dipisah**: kartu saldo tidak lagi menumpuk di atas pita hijau tua. Pita kepala kini hijau muda lembut di belakang baris atas, dan kartu saldo berdiri sendiri sebagai kartu putih.
- **Tanpa warna gelap**: Apps Mitra selalu memakai tema terang. Mode gelap dimatikan dan tombol temanya dihapus (pilihan tersimpan tidak dihapus). Tombol utama, pil aktif dan tombol Jual memakai hijau daun dengan teks hijau tua. Lapisan baru `src/styles/agent-light.css` juga menerangkan kelas gelap lama (hijau tua, slate, hitam, latar redup) di layar Mitra, termasuk kartu hero, pita Profil dan tirai lembar.
- **Gerbang PIN terang**: ikon kunci, ikon berhasil dan tombol kirim memakai hijau daun dengan teks gelap, dan gerbang PIN ikut mematikan mode gelap.
- **Menu cepat pindah**: rel pil di atas kepala Beranda dihapus. Pintasannya ada di tab "Menu cepat" tepat di bawah kartu saldo, bersama tab Jual. Layar lain tetap punya rel menunya.
- **Dock bawah baru**: dock tidak lagi bersembunyi saat menggulir. Di posisi atas ia mengambang sebagai pil kaca. Begitu layar digulir, ia melebar selebar layar menjadi bilah kaca buram berkilau (blur, garis kilau tipis di atas), lalu kembali ke pil saat kembali ke atas. Ada cadangan untuk pengaturan kurangi gerak dan kurangi transparansi.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.43.0 - 2026-12-17

### Menu Klaim di portal Insurer dan antrean pengajuan yang lebih rapi

- **Klaim**: Admin Insurer kini melihat klaim nasabah atas polisnya, lengkap dengan kronologi, lokasi, nilai estimasi, polis terkait dan foto. Asuransi bisa meninjau atau meminta dokumen, menyetujui dengan nilai klaim, atau menolak dengan alasan. Nasabah, Mitra pengaju dan Admin SurePath langsung diberi tahu. Pembayaran klaim tetap diproses tim keuangan SurePath.
- **Data agen tetap tertutup**: klaim hanya membawa kode agen. Foto klaim disalin ke folder netral sebelum ditautkan, sehingga ID pengunggah tidak ikut terlihat. Skor AI internal tidak dikirim ke asuransi.
- **Antrean pengajuan**: saringan Mitra atau Langsung, urutan terbaru, terlama atau premi terbesar, pencarian nomor polis dan kode agen, tampil 20 per kali, label lama menunggu (ditandai bila lewat 24 jam), dan templat alasan untuk Minta Info dan Tolak.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.42.0 - 2026-12-17

### Admin dashboard fase 1: tidak ada lagi "sukses" palsu, penarikan sesuai tahap, komisi sekali bayar

- **AI Admin**: rekomendasi AI tidak lagi menyetujui atau menolak polis sendiri. Sakelar lama diganti "Sorot rekomendasi": order dengan keyakinan di atas ambang hanya ditandai, lalu admin menekan "Tinjau & konfirmasi" (satu per satu atau sekaligus) dengan konfirmasi. Catatan reviewer diberi awalan "[Rekomendasi AI, dikonfirmasi admin]". Pesan berhasil hanya muncul bila server menerima perubahan.
- **Penarikan komisi**: tombol Setujui memakai status yang dikembalikan server. Bila masih ada tahap persetujuan (L2/L3), layar menyebut tahap berikutnya dan tidak memanggil Xendit. Bila semua tahap selesai, dana dikirim ke Xendit hanya setelah jadwal 24 jam lewat; sebelumnya tombol "Cairkan" terkunci bertuliskan "Terjadwal". Filter baru: Menunggu, Siap Cair, Terjadwal, Perlu Cek (PROCESSING), Gagal, Cair, Ditolak, masing-masing dengan jumlah. Baris PROCESSING dan FAILED diberi keterangan tindak lanjut. Label "Biaya Doku" menjadi "Biaya Xendit".
- **Dasbor Finance**: antrean penarikan memakai data nyata `admin_list_withdrawals` (status PENDING*). Tombol Setujui/Tolak di dasbor diganti "Tinjau" yang membuka menu Penarikan, supaya persetujuan selalu lewat alur bertahap. Aksi cepat membuka tab yang benar.
- **Nonaktifkan akun**: tombol aktif/nonaktif pengguna kini benar-benar menyimpan `sp_users.is_suspended` dan memblokir login (ban di Supabase Auth) lewat aksi baru `admin_set_user_suspended`. Gateway menolak semua aksi non-publik dari akun yang dinonaktifkan (`ACCOUNT_SUSPENDED`). Menonaktifkan meminta konfirmasi.
- **Tarif komisi mitra**: disimpan lewat aksi baru `admin_set_commission_rate` (MASTER_ADMIN, ADMIN, FINANCE_MANAGER; batas 0–50%; hanya untuk akun AGENT; tercatat di log aktivitas). Sebelumnya layar menampilkan tarif baru walau server menolak.
- **Komisi tidak bisa dikredit dua kali**: tombol "Bayar" di Buku Komisi dan webhook pembayaran Xendit sama-sama memeriksa buku dompet (`sp_wallet_transactions`, referensi order atau id komisi) sebelum mengkredit. Kasus lama: order diterbitkan, admin menekan "Bayar", lalu pembayaran nasabah masuk dan webhook mengkredit lagi. Di produksi belum ada kejadian ganda (dicek 17 Des 2026).
- **Pesan sukses palsu lainnya**: ubah peran, akses aplikasi, status klaim, status order (setujui, tolak, terbitkan), tier default dan status kode promo kini memeriksa jawaban server. Bila status ISSUED ditolak, baris komisi, koin, notifikasi mitra dan kiriman ke penanggung tidak dijalankan.
- **Kirim WhatsApp**: `send-whatsapp` hanya bisa dipanggil MASTER_ADMIN, ADMIN dan OPERATOR (sebelumnya juga keuangan dan admin asuransi) dan dibatasi 60 pesan per staf per jam.
- **Teks pembayaran**: subjudul menu Pembayaran menjadi "Pembayaran premi via Xendit".
- Tanpa migrasi database. Perlu deploy edge function `data-gateway`, `xendit-webhook` dan `send-whatsapp` (otomatis saat masuk `main`).

## v2.41.0 - 2026-12-16

### Getar ringan di setiap menu Apps Mitra dan lembar PIN yang lebih rapi

- **Getar saat menekan**: setiap tombol, tab, menu dan pilihan di Apps Mitra kini bergetar ringan sekali (pilihan seperti tab dan saklar memakai getar yang lebih halus). Satu pendengar untuk seluruh portal (`useTapHaptics`), jadi menu baru otomatis ikut. Tombol yang sudah bergetar sendiri (tombol utama, papan angka PIN, tab) tidak bergetar dua kali. Elemen dinonaktifkan dan kolom ketik tidak bergetar.
- **Bisa dimatikan**: Profil › Keamanan & Bantuan › Getar saat menekan. Di perangkat tanpa getar (iPhone/Safari) barisnya memberi tahu bahwa getar tidak didukung, dan aplikasi tetap berjalan seperti biasa.
- **Lembar PIN baru**: tanpa kartu bertumpuk; baris atas berisi status kunci dan tombol Keluar, kepala menyapa Mitra dengan nama depan dan inisial, kolom digit di tengah dan papan angka di zona jempol bawah. Langkah buat PIN dan reset PIN menulis "Langkah 1 dari 2/3". Saat terlalu banyak PIN salah, papan angka diganti panel hitung mundur dan tombol "Reset PIN lewat email". Ukuran tombol angka mengecil sedikit di layar pendek supaya tidak perlu menggulir. Hormati pengaturan kurangi gerak.
- Logika PIN tidak berubah: batas 5 kali salah dan kunci 15 menit tetap dijaga server, PIN tetap hanya di memori lalu dikirim ke data-gateway.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.40.1 - 2026-12-16

### Website marketing: wording yang menyesatkan diperbaiki

- **Posisi SurePath**: situs kini menyebut SurePath sebagai platform teknologi untuk membeli asuransi, bukan perusahaan asuransi dan bukan pialang. Polis diterbitkan oleh perusahaan asuransi mitra yang berizin dan diawasi OJK. Kalimat seperti "Mitra Berlisensi" dan "OJK-registered and fully compliant" diganti.
- **Schema SEO**: node `InsuranceAgency` dan `FinancialService` dihapus dari JSON-LD; tersisa `Organization` (dengan deskripsi bukan perusahaan asuransi/pialang) dan `WebSite`.
- **Angka yang belum bisa dibuktikan dihapus**: 500+ bengkel, 3.000+ rumah sakit cashless, 18+/10+ insurer, 12.000+ mitra, komisi hingga 15%/25%, klaim 24 jam/4 jam, dan sejenisnya.
- **Produk belum punya mitra jadi "Segera Hadir"**: Perjalanan, Kecelakaan Diri, Barang & Gadget, dan Kesehatan di halaman produk menampilkan Segera Hadir, tombol Daftar Minat dan catatan bahwa produk belum dapat dibeli. Harga mulai dan janji fitur (USD 100rb, pengganti gadget, cashless, dll.) dihapus. Asuransi kendaraan tetap bisa dibeli.
- **Janji layanan disesuaikan**: "polis < 60 menit", "tanpa survey ulang", WELCOME10, Xendit/PCI-DSS dan pelatihan AAJI/AAUI dihapus. Teks Pathy dan penilaian foto survei mengikuti cara kerja sebenarnya.
- `llms.txt`, meta/OG, noscript dan FAQ beranda ikut diperbarui. Tes e2e judul halaman disesuaikan.
- Belum diubah, perlu pendapat legal: istilah "berlisensi"/"perantara" dan BMAI di Syarat & Ketentuan.
- Tidak ada perubahan harga, pembayaran, data atau backend.

## v2.40.0 - 2026-12-16

### Produk "Segera hadir" baru dan kriteria siap jual di admin
- Tujuh produk baru tampil sebagai "Segera hadir" di Apps Mitra (Beli Polis Langsung) dan di halaman produk aplikasi nasabah: Asuransi Rumah, Toko & Usaha, Properti Komersial, Kargo, Hewan Peliharaan, Kesehatan, dan Proteksi Siber. Kartunya hanya informasi: tidak bisa diklik, tanpa harga, tanpa tanggal rilis.
- Admin › Konsol Operasi › Siaran & Kendali › Status Produk non-kendaraan kini punya enam kriteria siap jual per produk: kerja sama dengan perusahaan asuransi, laporan/persetujuan OJK, tarif-komisi-underwriting tertulis, polis standar/RIPLAY/syarat ketentuan, alur klaim, dan uji alur beli sampai pembayaran. Progres tampil per produk.
- "Dijual" baru bisa dipilih bila produk punya alur beli dan keenam kriteria dicentang. Aturan yang sama dijaga saat menyimpan dan saat aplikasi membaca, jadi baris konfigurasi yang diubah manual tidak bisa membuka produk yang belum siap. Mencabut satu centang mengembalikan produk ke "Segera hadir".
- Produk dikelompokkan "Sudah ada alur beli" (Perjalanan, Kecelakaan Diri, Gadget, Jiwa) dan "Belum ada alur beli" (tujuh produk baru). Ada peringatan bahwa isi kolom ini terbaca publik, jadi nama mitra yang belum diumumkan dan tarif tidak boleh ditulis di sana.
- Aplikasi nasabah berhenti mempromosikan asuransi perjalanan selama produk itu "Segera hadir": kartu "Pilihan Untukmu", saran Pathy, dan saran "Tambah proteksi bagasi" disembunyikan, dan subjudul "Beli Proteksi" hanya menyebut produk yang dijual.
- Tanpa migrasi database dan tanpa perubahan harga, komisi, atau pembayaran.

## v2.39.0 - 2026-12-16

### Beli asuransi mobil dari awal sampai e-polis, Hitung cepat, foto 5 sisi, persetujuan SPPA

- **Alur beli lengkap**: data kendaraan, data dan KYC tertanggung (NIK, tanggal lahir, alamat), pilihan jaminan dan asuransi yang aktif di Admin, pernyataan tertanggung, bayar premi dan pengiriman polis dalam satu alur tanpa langkah berulang. Asuransi yang ditambah Admin otomatis muncul di Apps Mitra.
- **Hitung cepat**: menu baru di Apps Mitra. Pindai STNK, cocokkan ke data kendaraan, pilih jaminan, bandingkan kartu asuransi (premi dan koin), simpan penawaran dan lanjutkan ke pembelian kapan saja.
- **Foto kendaraan 5 sisi**: depan, kiri, kanan, belakang dan interior dengan panduan per sisi. Analisa AI dan forensik foto deterministik (foto yang sama selalu mendapat skor yang sama), aturan penilaian tertulis, deteksi foto hasil edit atau buatan AI, dan catatan bahwa hasil AI bisa keliru. Laporan bisa dicetak oleh Admin dan Insurer.
- **SPPA dan syarat pembelian**: nasabah membaca dan menyetujui SPPA serta syarat dan ketentuan (draf, menunggu tinjauan hukum) di halaman `/sppa/<token>` sebelum tagihan dibuat. Pembuatan invoice Xendit ditolak tanpa persetujuan yang sah atau bila isi SPPA berubah sesudah disetujui.
- **SPPA, Excel dan CSV**: Admin SurePath dan Admin Insurer bisa mencetak SPPA dan mengekspor order.
- **E-polis**: polis yang diunggah Insurer langsung diterima Mitra yang menginput dan Admin. Mitra bisa mengirimnya lewat WhatsApp atau link khusus `/polis/<token>` yang hanya membuka polis tersebut.
- **Status realtime**: linimasa status polis dengan langkah dan log yang diperbarui langsung.
- **Kontak nasabah bukan kontak Mitra**: di alur beli Mitra, telepon, email atau NIK nasabah yang sama dengan milik Mitra ditolak dengan pesan yang jelas (`CLIENT_CONTACT_IS_AGENT`). Order lama yang terlanjur menyimpan kontak Mitra sebagai kontak nasabah dikosongkan saat dibaca Insurer.
- **Filter Insurer diperluas**: filter bersama `_shared/insurerView.ts` kini juga membawa data tertanggung, pernyataan, bukti persetujuan SPPA (tanpa jejak perangkat) dan temuan per foto (tanpa path, GPS dan metadata mentah), karena semua itu bagian dari SPPA. Data Mitra tetap hanya `agent_code`.
- **Bug**: order baru tidak lagi gagal karena kolom `agent_code` yang tidak ada di tabel order.

### Portal Insurer: unggah logo dan simpan profil kembali jalan

- **Penyebab**: portal Insurer memanggil gateway tanpa JWT (token sesi insurer dikirim di params). Aksi `insurer_logo_request_upload_url` dan `insurer_update_profile` tidak terdaftar di `PUBLIC_ACTIONS`, sehingga gateway menolak dengan 401 "missing bearer token" sebelum aksi berjalan. Unggah logo dan tombol simpan profil selalu gagal; bucket `insurer-logos` di produksi masih kosong.
- **Perbaikan**: kedua aksi masuk `PUBLIC_ACTIONS` (tetap memvalidasi token insurer dan rate limit sendiri). Uji baru memastikan setiap aksi yang dipanggil portal Insurer terdaftar.
- **Foto besar**: foto kamera ponsel (3–6 MB) kini diperkecil di perangkat (sisi terpanjang 1024 px, WebP) sebelum diunggah, tidak lagi ditolak batas 2 MB.
- **Keamanan**: SVG tidak lagi diterima untuk logo (bucket publik, SVG bisa membawa skrip). `logo_url` wajib berada di penyimpanan Supabase SurePath sendiri, bukan sembarang domain dengan path `/insurer-logos/`. Migrasi `20261219_insurer_logos_mime.sql` membatasi jenis file bucket (belum diterapkan).
- **Harga kendaraan admin**: klien tidak lagi membaca `sp_vehicle_overrides` sebelum login (selalu 401) dan memuat ulang begitu mitra login, sehingga harga dari CMS langsung dipakai tanpa menunggu aplikasi difokuskan ulang.

## v2.38.1 - 2026-12-16

### Produk non-kendaraan "Segera hadir" secara bawaan, Asuransi Jiwa tanpa data karangan

- **Bawaan "Segera hadir"**: Asuransi Perjalanan, Kecelakaan Diri, Gadget/MPAR dan Jiwa kini tampil "Segera hadir" (catatan: Mitra asuransi sedang disiapkan) sampai admin membukanya di Status Produk non-kendaraan. Jika pengaturan gagal dimuat, produk tetap "Segera hadir". Mobil dan motor tidak berubah.
- **Asuransi Jiwa jujur**: nama Prudential dihapus dan premi perkiraan buatan sendiri (tarif, pengali produk, biaya rider) tidak lagi dihitung atau ditampilkan. Wizard menjelaskan bahwa premi ditetapkan mitra asuransi setelah underwriting; pengajuan baru menyimpan `indicative_premium` kosong. Admin menampilkan "set by insurer after underwriting" untuk pengajuan tanpa premi.
- **Migrasi klaim sudah diterapkan**: `20261219_claims_policy_fk_orders.sql` diterapkan ke produksi pada 2026-12-16 atas persetujuan Roland. `sp_claims.policy_id` kini merujuk `sp_policy_orders` (tabel klaim kosong, tidak ada data berubah).
- Tidak ada perubahan harga, komisi atau pembayaran.

## v2.38.0 - 2026-12-16

### Langkah mitra baru sampai akun aktif
- Mitra yang menunggu verifikasi kini melihat daftar langkah: email, perjanjian, nomor HP, foto KTP, foto profil (opsional), lalu tinjauan operator, lengkap dengan progres dan tombol ke langkah berikutnya.
- KTP yang ditolak operator tampil dengan alasannya supaya mitra tahu apa yang perlu diunggah ulang.
- Saat operator memverifikasi, mitra yang tadinya menunggu melihat layar "akun aktif" sekali: kode agen dengan tombol salin, tautan ajakan, dan dua langkah pertama. Mitra lama tidak melihatnya. Animasi mengikuti pengaturan kurangi gerak.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.37.0 - 2026-12-16

### Kode agen di beranda Insurer, data nasabah di Travel, PA dan MPAR

- **Chip kode agen**: daftar order terbaru di beranda Insurer dan antrean kerja menampilkan kode agen (misalnya SP-20810), atau "Langsung" untuk order yang dibeli nasabah sendiri. Tidak ada nama atau kontak agen.
- **Cari dan ekspor kode agen**: pencarian di beranda Insurer kini juga mencocokkan kode agen, dan ekspor Excel/CSV punya kolom Kode Agen.
- **Data nasabah diisi Mitra**: saat Mitra menjual Travel, PA atau MPAR, form data nasabah mulai kosong (dulu terisi data Mitra sendiri). Nama dan nomor HP nasabah wajib diisi sebelum lanjut; email dan NIK boleh kosong. Kontak Mitra tidak lagi dipakai sebagai cadangan data nasabah di order.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.36.0 - 2026-12-16

### Apps Mitra: Lapor Klaim dirombak, status "Segera hadir" untuk produk non-kendaraan

- **Lapor Klaim jadi 4 langkah** (Polis, Kejadian, Foto, Kirim) dengan penanda langkah. Daftar polis kini dari polis yang benar-benar terbit (`sp_policy_orders` status ISSUED, lewat gateway). Dulu daftar ini membaca tabel lama `sp_policies`, jadi polis nasabah yang asli tidak pernah muncul. Bisa dicari lewat nama, nomor polis atau pelat.
- **Kejadian**: jenis kejadian sesuai produk (mobil/motor, perjalanan, kecelakaan diri, gadget), tanggal wajib di dalam masa polis dan tidak di masa depan, jam opsional (masuk ke baris pertama kronologi), lokasi, kronologi minimal 30 karakter dengan penghitung, perkiraan kerugian dalam format Rupiah.
- **Foto bukti kendaraan**: 5 slot terpandu (kerusakan dekat, kerusakan jauh, pelat, lokasi, tambahan), diambil dari kamera. Foto wajib diperiksa forensik AI sebelum klaim dikirim; hasil menampilkan status, skor keaslian /100, tingkat kerusakan, perkiraan biaya dan tanda yang ditemukan, dengan catatan bahwa hasil AI bisa keliru. Menghapus foto membatalkan hasil pemeriksaan.
- **Daftar dan detail klaim**: ringkasan Diproses, Disetujui, Dibayar; filter Dibayar ditambahkan; teks waktu berbahasa Indonesia; detail menampilkan linimasa, langkah berikutnya, foto, hasil AI dan catatan tim klaim. Warna biru dan teks kecil dihapus sesuai standar Apps Mitra. Status muat, kosong dan gagal punya tombol coba lagi.
- **Status "Segera hadir"**: admin bisa menandai Asuransi Perjalanan, Kecelakaan Diri, Gadget/MPAR dan Jiwa sebagai "Segera hadir" di Admin › Konsol Operasi › Siaran & Kendali Platform › Status Produk non-kendaraan, dengan catatan singkat opsional. Produk yang ditandai menampilkan label "Segera hadir" di Apps Mitra dan tidak bisa dibeli dari Apps Mitra maupun aplikasi nasabah. Mobil dan motor tidak diatur di sini. Bawaan: semua tetap dijual sampai admin mengubahnya. Disimpan di `sp_website_config` (tanpa migrasi).
- **Migrasi belum diterapkan**: `20261219_claims_policy_fk_orders.sql` memindahkan foreign key `sp_claims.policy_id` dari `sp_policies` ke `sp_policy_orders`. Tanpa migrasi ini klaim yang ditautkan ke polis asli ditolak database. Diterapkan ke produksi hanya setelah persetujuan Roland.
- Tidak ada perubahan harga, komisi atau pembayaran.

## v2.35.0 - 2026-12-16

### Insurer hanya melihat kode agen

- **Kode agen saja**: order yang dikirim ke portal Insurer, link review, API mitra dan adaptor REST kini membawa `agent_code` dan sumber order (MITRA atau LANGSUNG). ID agen, nama, telepon, email, komisi, koin, diskon dan premi bersih tidak lagi ikut terkirim.
- **Kolom eksplisit**: link review Insurer tidak lagi membaca semua kolom order. Satu filter bersama (`_shared/insurerView.ts`) dipakai dasbor, review, unggah polis, API mitra dan adaptor REST.
- **Data mentah disaring**: detail kendaraan hanya berisi identitas kendaraan, data underwriting dan ringkasan verifikasi foto (tanpa jejak foto mentah). Metadata dokumen hanya menyisakan slot; GPS dan EXIF tidak dikirim. Email pembayar dihapus dari daftar pembayaran Insurer.
- **Kontak agen tidak tercatat sebagai nasabah**: saat Mitra membuat order untuk orang lain, telepon, email atau KTP yang sama dengan milik Mitra dikosongkan dari data nasabah, supaya tidak terkirim ke Insurer sebagai kontak nasabah.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.34.0 - 2026-12-16

### DNA "Jalur Perlindungan" (tahap 3): ikon berlisensi dan portal Insurer, B2B, Admin

- **Ikon duotone berlisensi**: glyph perisai kini memakai path Phosphor Icons (gaya duotone, lisensi MIT) yang diwarnai DNA: garis hijau hutan, lapisan daun atau emas. 27 ikon, dibuat ulang lewat `scripts/art/build-sp-glyphs.mjs` tanpa paket runtime baru. Lisensi di `public/art/licenses/phosphor-icons-MIT.txt` dan `public/art/LICENSE.md`. Ikon yang diunggah admin lewat Icon Manager tetap menggantikan glyph bawaan.
- **Inti DNA bersama**: token, ubin perisai dan Garis Jalur pindah ke `components/shared/dna/` dan `src/styles/sp-dna-core.css`, dipakai Apps Mitra dan portal lain. Impor lama dari `components/agent/ui/SpGlyph` tetap jalan.
- **Insurer**: kepala setiap tab jadi pita hutan dengan Garis Jalur; daftar, chip dan isi tetap di badan terang di bawahnya. Aksi cepat Beranda jadi ubin perisai (Review Polis, Batch B2B, Korporat B2B, Klaim Aktif, Pembayaran) dengan angka antrean. Total premi memakai Sora, cincin progres hijau daun.
- **B2B**: kepala Beranda korporat jadi pita hutan; "Order Unit" tombol daun utama, Impor Massal, Unduh Laporan dan Lainnya bergaya kaca. Menu tarik-turun tidak lagi terpotong.
- **Admin**: kepala Beranda jadi pita hutan di mode terang dan gelap (dulu kartu putih di mode terang), angka premi Sora, grafik tren hijau daun. Deretan aksi cepat jadi ubin perisai. Navigasi samping tetap ikon garis.
- Tidak ada perubahan harga, komisi, pembayaran atau data.

## v2.33.0 - 2026-12-16

### Apps Mitra: fondasi revamp Arah A "Hijau Hutan Premium"

- **Token warna dan huruf baru**: 14 token `--ag-*` (hutan, emas untuk uang, tinta hijau tua) di `agent-terrace.css` §0. Mode terang memetakan `--spc-*` ke token ini: kanvas `#F7F8F6`, pita Beranda dan Profil hijau hutan `#0E3B22` dengan cahaya emas (dulu grafit), pita layar lain hijau muda, teks keterangan `#5E6D65` (5.45:1, dulu `#737373`/abu terang). Kartu saldo sudut 24 dengan bayangan hijau lembut. Mode gelap belum diubah.
- **Satu panduan gaya**: `docs/design/AGENT_APP_STANDARD.md` §0 kini satu-satunya panduan Apps Mitra. `AGENT_VISUAL_REFRESH.md` dan bagian Apps Mitra di `LIVING_TERRACE.md` diarsipkan.
- **Kunjungan pertama bersih**: layar login `/agapps` tidak lagi tertutup lembar "Pasang aplikasi" (ajakan pasang mitra tetap muncul setelah login, perjanjian dan tur). Notifikasi "Pembaruan aplikasi tersedia" tidak lagi muncul pada kunjungan pertama, saat service worker baru mengambil alih halaman.
- **Tanpa HURUF BESAR SEMUA** di lembar pasang aplikasi dan notifikasi pembaruan; teks 9–10 px dinaikkan ke 11–12 px.
- **Beranda**: ubin "Estimasi GWP" (komisi bulan ini × 8, angka tebakan) diganti "Komisi menunggu" dari data nyata (`pendingCommission`), ikut disembunyikan saat saldo disembunyikan. Judul bagian jadi "Kinerja Anda".
- Tidak ada perubahan harga, komisi, pembayaran atau data.

### Apps Mitra: DNA "Jalur Perlindungan" (tahap 2)

- **Set ikon perisai SurePath** (`components/agent/ui/SpGlyph.tsx`): 24 glyph bergaris 1.8 di ubin perisai, paling banyak tiga warna (hutan, daun, emas). Ikon yang diunggah admin tetap menggantikan glyph bawaan.
- **Kepala Beranda hijau hutan** dengan Garis Jalur daun yang tergambar sekali (1.4 detik) dan kartu saldo kaca berisi chip "Mitra aktif", komisi bulan ini dan empat aksi: Jual polis (utama, hijau daun), Tarik, Komisi, Bagikan. Foto hero Beranda Mitra dilepas; foto di portal B2B dan Insurer tetap.
- **Satu kartu bertab Produk dan Layanan** menggantikan rel produk, pintasan bulat dan bagian "Fitur mitra". Klaim kini di tab Layanan.
- **Kartu tindakan berikutnya** bernada emas lembut.
- **Tombol Jual di tengah dock** berbentuk perisai logo, menggantikan maskot. Pathy tetap di kartu asisten Beranda.
- Gaya di `src/styles/agent-dna.css`, dengan mode gelap, reduced-motion dan reduced-transparency.

## v2.30.2 - 2026-12-14

### Apps Mitra: ikon, gerak dan alamat layar

- **Ikon Jalur baru**: koin (Komisi) dan medali (Peringkat, tingkat di Profil). Set ikon emas lama `AgentIcons.tsx` dihapus; semua ikon mitra kini satu keluarga `AgIcon` dengan garis 1.75 sesuai panduan.
- **Emoji diganti ikon**: medali peringkat 1 sampai 3 (emas, perak, perunggu) dan lencana tingkat di Peringkat dan Profil.
- **Gerak**: daftar Komisi, Klien, Klaim, Jaringan, Endorsemen dan Peringkat muncul berurutan; angka utama Komisi dan Peringkat menghitung naik; cincin target Peringkat terisi saat dibuka. `transition-all` diganti `transition` di 22 tempat. Dengan reduced-motion, layar dan daftar hanya memudar.
- **Mode gelap**: jalur cincin target Peringkat tidak lagi abu terang di latar gelap.
- **Alamat layar**: setiap layar punya alamat (`/agapps#klien`, `#komisi`, `#profil`, dst.). Tombol kembali browser dan Android kini kembali ke layar sebelumnya, bukan menutup aplikasi, dan muat ulang tetap di layar yang sama. Rute hosting dan login tidak berubah.
- **Uji**: foto layar semua layar mitra di HP dan desktop (`tests/agentScreens.spec.ts`), uji alamat layar dan tombol kembali, dan `agentRoutes.test.ts`.
- **Keamanan**: foto dan dokumen privat (`SecureDocImage`, `SecureDocLink`) kini hanya menampilkan atau membuka alamat https, blob dari asal yang sama, atau data gambar raster (`services/safeDocUrl.ts`). Tautan `javascript:` dan `data:text/html` ditolak.

### Hapus akun: foto dan dokumen pribadi ikut terhapus

- **Berkasnya kini benar-benar dihapus**: sejak v2.28.0 persetujuan hapus akun baru mengosongkan tautan foto; berkasnya masih tersimpan, padahal halaman `/hapus-akun` menjanjikan foto dan dokumen ikut dihapus. Sekarang saat admin menyetujui, server menghapus foto profil, foto KTP mitra dan dokumen KYC milik akun itu dari penyimpanan (Supabase Storage dan Cloudflare R2), lalu baru menganonimkan profilnya.
- **Aman diulang**: bila penghapusan berkas gagal, akun belum diproses, admin melihat pesan "Foto dan dokumen pengguna belum bisa dihapus" dan bisa mencoba lagi.
- Hanya folder milik akun itu yang disentuh. Dokumen order, polis dan klaim tetap disimpan sebagai catatan transaksi.
- Tidak ada tabel atau kolom database baru.

## v2.30.1 - 2026-12-13

### Audit B2B Apps: kebocoran data ditutup dan portal dirapikan

**Keamanan**
- **WA CRM dicabut dari portal B2B.** Menu, palet perintah dan pintasan mobile dihapus, dan `wacrm-proxy` menolak akun B2B_CLIENT. Sebelumnya setiap klien korporat bisa membaca kotak masuk, kontak dan percakapan WhatsApp SurePath serta mengirim pesan atau broadcast atas nama SurePath, karena proxy memakai satu API key bersama. Staf asuransi yang ditautkan juga ditolak.
- **Staf perusahaan asuransi tidak lagi melihat data B2B semua klien.** INSURANCE_ADMIN yang ditautkan ke insurer (`app_metadata.insurer_id`) tidak lagi dianggap admin di aksi B2B (daftar dan detail batch berisi KTP, telepon dan alamat nasabah, berkas sumber, log aktivitas, penugasan, penerbitan, tagihan). Staf SurePath tidak berubah.
- **Insurer hanya menerima tautan dokumen milik pengajuannya.** Jalur dokumen dari baris yang ditulis klien diperiksa sebelum ditandatangani server.
- **Biaya Xendit tidak dikirim ke klien** di riwayat pembayaran B2B.
- **Tagihan massal**: akun klien lama (sp_users.id beda dari auth id) kini dikenali sebagai pemilik batch.
- Unggahan dokumen pengajuan dan berkas sumber tidak lagi menimpa berkas yang ada (`upsert: false`).
- Migrasi baru `20261218_b2b_access_hardening.sql` (**belum diterapkan, perlu persetujuan**): menghapus kebijakan storage yang membolehkan semua akun login menulis ke folder klien B2B mana pun, mengecualikan staf asuransi yang ditautkan dari kebijakan admin B2B, mewajibkan dokumen klien berada di folder pengajuannya, dan mengunci berkas sumber impor massal.

**Fungsi dan tampilan portal B2B**
- PDF sebelum tagihan ada kini berjudul **Penawaran** (bukan Invoice) dan tidak memuat rekening transfer.
- Galat memuat pembayaran, dokumen, log aktivitas dan kalender armada tidak lagi tampil sebagai daftar kosong; ada pesan dan tombol "Coba lagi".
- Pengajuan tidak berkedip setiap 30 detik; pembaruan berjalan diam-diam.
- Meninggalkan wizard order unit yang sudah diisi meminta konfirmasi.
- Tautan dokumen polis dibuat saat dibuka (sebelumnya mati setelah 5 menit).
- Kalender armada hanya menghitung data akun B2B ini, bukan order ritel.
- Analitik: "Premi lunas tahun ini" benar-benar dihitung tahun berjalan.
- Batch INVOICED tanpa tautan bayar menampilkan keterangan dan tombol muat ulang; tombol batal di dialog pembatalan berbunyi "Jangan batalkan".
- Notifikasi yang tipenya belum dikenal membuka halaman yang sesuai.
- Status, label dan pesan galat berbahasa Indonesia; warna biru diganti jade; teks minimal 11px; tanpa emoji; format rupiah seragam; EmptyState di daftar kosong; label formulir profil tertaut ke isiannya; baris tabel punya fokus keyboard yang terlihat.
- Membuka dokumen polis kini tercatat di log aktivitas ("bulk_batch_viewed").

## v2.30.0 - 2026-12-13

### Navigasi bawah: kaca, menyingkir saat menggulir, indikator yang bergeser

- **Menyingkir saat menggulir turun, kembali saat menggulir naik**: di layar HP dan tablet (di bawah 1024 px) navigasi bawah meluncur keluar layar setelah jari menggulir turun sekitar 28 px, dan kembali begitu menggulir naik sedikit, saat sampai di ujung halaman, atau saat pindah menu. Berlaku sama di Nasabah, Operator, Insurer, Marketing, Mitra (`/agapps`) dan B2B lewat satu hook bersama `useAutoHideNav`.
- **Tidak mengganggu isian dan aksesibilitas**: navigasi tidak menyingkir ketika kolom isian mendapat fokus dan halaman bergulir sendiri, tidak menyingkir saat lembar menu atau pintasan terbuka, dan langsung muncul lagi bila tab dijangkau dengan keyboard. Dengan `prefers-reduced-motion` hanya memudar, tanpa meluncur. Jarak aman bawah (notch) ikut dihitung.
- **Indikator menu yang bergeser**: di portal Nasabah, Operator, Insurer dan Marketing, kapsul hijau tint dengan garis hijau di atasnya kini bergeser halus ke menu yang dipilih (sebelumnya langsung berpindah), dan ikon memantul kecil saat dipilih. Mitra dan B2B sudah memakai pil bergeser; kini Mitra kembali sebagai pil ringkas saat menggulir naik di tengah halaman, dan penuh lagi di puncak.
- Gaya: `.nav-autohide` di `styles.css` memakai properti `translate` sehingga tidak bentrok dengan `transform` push drawer.
## v2.29.0 - 2026-12-14

### Komisi, koin dan diskon agen dihitung dari premi saja

- **Dasar hitung baru = premi pokok + perluasan.** Biaya polis, materai, biaya aplikasi dan ongkos kirim tidak lagi ikut dihitung untuk komisi agen, koin SurePath, dan batas diskon agen. Sebelumnya server menghitung dari total tagihan termasuk biaya-biaya itu. Keputusan pemilik: "Premi saja".
- **Satu sumber**: `premiumBase()` di `supabase/functions/_shared/agentEarnings.ts`, dipakai `create_policy_order`, wizard agen (ringkasan dan daftar pilihan asuransi) dan Quick Quote. Angka di layar agen sama dengan yang dicatat server.
- **Dampak**: komisi dan koin agen turun sebesar tarif × biaya (contoh OONA: 25% × Rp55.000 = Rp13.750 per polis). Diskon agen dihitung dari premi saja, jadi pada diskon yang sama tagihan nasabah sedikit lebih tinggi. Biaya tidak pernah didiskon.
- Pendapatan SurePath di Keuangan sudah memakai premi pokok + perluasan, jadi kini searah. Order lama tidak dihitung ulang.
- Tidak ada tabel atau kolom database baru.

## v2.28.3 - 2026-12-13

### E-polis terbit: bisa diunduh semua akun, notifikasi membuka ordernya

- **E-polis bisa diunduh agen dan nasabah yang id akunnya berbeda dari id login**: izin folder polis hanya mencocokkan id login, padahal 18 dari 59 akun punya id profil yang berbeda, sehingga tombol "Unduh Polis" gagal untuk mereka. Unduhan e-polis kini lewat server, yang memeriksa kedua id terhadap agen dan nasabah di order itu (admin tetap boleh). Bila server tidak menjawab, aplikasi mencoba tanda tangan langsung seperti sebelumnya.
- **Ketuk notifikasi "Polis Diterbitkan" langsung membuka order-nya**: agen masuk ke Polis dengan detail order terbuka, nasabah ke Riwayat dengan detail order terbuka, dan datanya diambil ulang supaya status Terbit dan tombol e-polis sudah muncul. Berlaku untuk polis yang diunggah Insurer, diterbitkan admin, maupun perubahan status order oleh admin.

## v2.28.2 - 2026-12-13

### Audit portal Insurer: unggah polis, dokumen, pembaruan otomatis, tampilan

- **Unggah e-polis kini berhasil**: sebelumnya selalu ditolak karena portal Insurer tidak punya sesi Supabase, sedangkan folder polis hanya boleh diisi admin. Sekarang server memberi tautan unggah khusus untuk satu file di folder nomor order (seperti alur master polis B2B). Hanya PDF, hanya order milik insurer itu yang sudah APPROVED/ISSUED, dan server menolak tautan polis yang bukan dari folder order tersebut.
- **Dokumen pelengkap (STNK, foto survei, laporan audit) tampil lagi**: aksi daftarnya belum terdaftar sebagai aksi token Insurer, jadi selalu gagal dan layar menulis "belum ada dokumen". Kini terdaftar, dan bila gagal dimuat tampil pesan jelas dengan tombol "Coba lagi".
- **Tombol "Polis PDF" bisa dibuka**: tautan polis di bucket privat ditukar jadi tautan bertanda tangan 5 menit oleh server.
- **Pembaruan otomatis yang benar-benar jalan**: Realtime tidak pernah sampai ke Insurer (tanpa sesi, tabel menolak akses langsung). Portal kini memeriksa lewat gateway tiap 5 menit selama tab terbuka dan saat tab dibuka kembali, memuat ulang tab aktif hanya bila ada perubahan, dan memunculkan notifikasi pengajuan baru serta penugasan B2B.
- **Konsisten dengan desain SurePath**: warna abu slate/gray di semua layar Insurer diganti `neutral-*`, border gelap hex diganti token, dan teks notifikasi B2B menunjuk tab yang benar ("tab Polis, lalu Corporate B2B").

## v2.28.1 - 2026-12-13

### Audit keamanan dan fungsi menyeluruh

- **Celah identitas Pathy ditutup**: akun dengan email yang belum dikonfirmasi tidak bisa lagi dipetakan ke profil SurePath orang lain lewat email yang sama (`pathy-agent`, `pathy-agent-proxy`).
- **Rekening pembayaran di penawaran**: nomor rekening pada quotation kini selalu rekening resmi PT. Ruang Proteksi Indonesia, apa pun yang dikirim klien (cegah penawaran dengan rekening palsu).
- **Komisi**: admin tidak bisa lagi membuat komisi berstatus "Lunas" yang langsung masuk dompet tanpa pembayaran nasabah; komisi baru wajib terkait order milik agen tersebut.
- **Kode promo**: kuota pemakaian kini benar-benar dihitung (dulu tak terbatas) dan diklaim atomik.
- **Tukar koin**: hanya agen, dan saldo dicek serta dikurangi atomik sehingga koin tidak bisa ditukar dua kali.
- **Webhook pembayaran DOKU**: jumlah bayar kosong atau tidak valid tidak lagi dianggap lunas.
- **API mitra asuransi**: keputusan dan penerbitan polis hanya dari status yang sah (tidak bisa membalik polis yang sudah terbit).
- **Lainnya**: perbandingan secret cron waktu-konstan; escape HTML di notifikasi Telegram; subjek dan tautan email ke insurer dibersihkan; AI review keuangan hanya untuk peran keuangan; pesan error database tidak lagi bocor ke klien; Google Analytics tidak lagi menerima email pengguna atau token di URL.
- **Perbaikan fungsi**: admin Mitra B2B (blokir/aktifkan/hapus) selalu 404 kini jalan; tolak dan cairkan penarikan menampilkan error bila gagal (dulu tampil sukses) dan persetujuan meminta konfirmasi; tombol "Bayar Nanti" tidak bisa diklik dua kali; notifikasi renewal agen membuka layar polis (dulu kosong); teks error login Google tertukar bahasa.
- **Database**: migrasi `20261217_audit_atomic_promo_coins.sql` (RPC `claim_promo_code`, `release_promo_code`, `redeem_agent_coins`; hapus policy insert klaim langsung dari klien).
- **Perlu deploy edge function**: `data-gateway`, `pathy-agent`, `pathy-agent-proxy`, `quotations-gateway`, `doku-webhook`, `insurer-partner-api`, `daily-report`, `insurer-reminder-cron`, `notify-admin`, `ai-finance-review`, `send-insurer-email`.

## v2.28.0 - 2026-12-14

### Siap toko aplikasi, Fase A: hapus akun dan isi app toko

- **Hapus akun dari dalam app**: di Profil Nasabah dan Profil Mitra ada "Hapus akun". Pengguna mengetik HAPUS untuk konfirmasi, boleh menulis alasan, lalu akun langsung nonaktif dan keluar. Halaman publik `/hapus-akun` menjelaskan caranya, data yang dihapus dan disimpan, serta tenggat 30 hari (syarat Google Play dan App Store).
- **Admin › Pengguna & Akses › Hapus Akun**: antrean permintaan dengan tenggat, saldo dan penarikan mitra. Setujui menganonimkan nama, kontak, NIK, alamat, foto dan dokumen lalu menghapus akun login; catatan polis, klaim, pembayaran dan komisi tetap ada tanpa data pengenal. Mitra yang masih punya saldo komisi atau penarikan berjalan tidak bisa disetujui sampai uangnya selesai. Tolak wajib beralasan dan mengaktifkan akun kembali.
- **App Android/iOS hanya berisi Nasabah dan Mitra**: dibuka langsung ke pilihan Nasabah atau Mitra (bukan website marketing). Admin, Operator, Marketing, B2B, Insurer dan Financing tetap di web; akun tim yang masuk lewat app diminta memakai versi web. Pembayaran, tautan penawaran QR dan halaman legal tetap terbuka.
- **Login Google disembunyikan di app** (Google memblokir login di WebView); email + kata sandi dan kode email tetap ada. Tautan Portal B2B di layar login juga disembunyikan di app.
- Migrasi baru `20261217_account_deletion_requests.sql` (kolom `sp_users.deletion_requested_at` + tabel `sp_account_deletion_requests`). Harus diterapkan sebelum atau bersamaan dengan rilis ini.

## v2.27.0 - 2026-12-14

### Rincian premi transparan dan total bayar sama dengan tagihan

- **Rincian premi per baris** di wizard agen, wizard nasabah (layar dan PDF penawaran), detail pesanan nasabah, Admin › Order Polis dan Penawaran Agen. Premi dasar, tambahan usia mobil, bengkel resmi, banjir, gempa, huru-hara, terorisme, TPL, kecelakaan diri, biaya polis, materai, biaya aplikasi, ongkos kirim dan diskon tampil terpisah dengan dasar hitungnya. Order lama dipecah ulang dari data tersimpan; bila hasilnya tidak cocok, ditampilkan baris "Penyesuaian hitungan sistem" agar total tetap sama.
- **Total di layar sama dengan tagihan.** Wizard agen sebelumnya menampilkan Rp26.000 biaya tambahan dan tidak memotong diskon, sementara tagihan tidak memuat biaya aplikasi. Wizard nasabah menampilkan biaya aplikasi dan ongkos kirim tetapi tidak mengirimnya. Kini biaya yang tampil ikut dikirim ke `create_policy_order`, dan diskon memotong total di layar.
- **Diskon dan komisi**: drawer agen menjelaskan "Diskon maksimal X%, sama dengan komisi produk ini. Setiap diskon yang Anda berikan mengurangi komisi Anda." Rumus server tidak berubah.
- **Bahasa lebih manusiawi**: "ketuk" dan "klik" diganti "pilih", "buka" atau "lihat" di aplikasi agen, nasabah, B2B, Pathy, panduan pasang aplikasi, admin dan operator. Layar verifikasi email dan portal asuransi tidak diubah.
- Tidak ada tabel atau kolom database baru.

## v2.26.0 - 2026-12-14

### Skor foto survei yang ketat dan tidak berubah-ubah

- **Skor 0 sampai 100 dari tabel poin tetap**, dihitung kode di server. Pathy hanya melaporkan temuan per foto (temperature 0, prompt berversi `pathy-photo-v1`); kode yang memotong poin (`skor-foto-v1`). Foto yang sama selalu mendapat skor yang sama.
- **Di bawah 80 ditolak otomatis**, dan beberapa temuan langsung ditolak: foto sudah dipakai di order atau klaim lain, plat atau nomor rangka beda dengan STNK, kendaraan jelas beda, penanda gambar AI di metadata. Setiap potongan ditampilkan dengan alasan dan poinnya.
- **Yang diperiksa**: foto diedit (software edit, tanda olahan), gambar buatan AI, foto dari layar atau tangkapan layar, foto unduhan, beda lokasi (GPS antar-foto lebih dari 1 km), beda mobil (plat, rangka, warna, merek), kerusakan dan baret, tidak ada tanggal, dan **umur foto**: lebih dari 5 hari sebelum diunggah (dari EXIF, kode tanggal di nama berkas seperti `IMG_20261201`, atau cap tanggal di foto) dipotong 25 poin.
- **Wizard agen, nasabah dan B2B**: order dengan foto yang ditolak tidak bisa diajukan sampai fotonya diganti dan dinilai ulang. Ini membalik aturan v2.24.0 ("AI tidak pernah menolak"), sesuai permintaan pemilik. Celah lama ditutup: lanjut tanpa penilaian, mengganti foto setelah lolos, dan mengajukan order B2B dengan foto ditolak.
- **Admin › Order Polis**: panel "Penilaian Foto Survei" dengan rincian skor, potongan dan bacaan per foto; lencana "Foto lolos · 92" / "Foto ditolak · 70"; filter "Foto Ditolak / Belum Dinilai".
- Dokumen aturan: `docs/SURVEY_PHOTO_SCORING.md`. Tidak ada tabel atau kolom database baru.

## v2.25.1 - 2026-12-14

### Animasi layar PIN dan kode 6 digit

- **Digit muncul halus**: angka atau titik PIN "meletup" kecil ke dalam kotak, kotak yang terisi sedikit terangkat, dan kursor berpindah dengan lembut.
- **Keypad terasa ditekan**: tombol mengecil dengan efek pegas, riak hijau muncul dari titik jari, dan HP bergetar ringan (angka = getar pendek, hapus = lebih halus). Getar tetap bisa dimatikan lewat pengaturan getar yang sudah ada; iPhone di browser tidak mendukung getar.
- **Saat memeriksa**: kotak bergelombang pelan selagi PIN atau kode dicek server.
- **Saat benar**: kotak berubah hijau berurutan, memantul dan berkilau; ikon perisai berganti centang beranimasi dengan getar sukses, lalu portal terbuka.
- **Transisi langkah**: pindah antara Buat PIN, Ulangi PIN, Lupa PIN dan kode reset kini bergeser halus, titik langkah memanjang lembut.
- Berlaku di layar PIN agen, kode 6 digit "Cek email", dan login Insurer. Semua animasi dimatikan bila pengguna memilih "kurangi gerakan". Tidak ada perubahan server atau database.

## v2.25.0 - 2026-12-14

### Layar PIN dan kode 6 digit, reset kata sandi, pengiriman email

- **Layar PIN agen dirombak**: 6 kotak besar dengan keypad angka, langsung diperiksa begitu digit ke-6 diisi (tanpa tombol lagi). PIN salah memunculkan "PIN salah. Sisa N percobaan.", kotak bergetar lalu kosong lagi. Setelah 5 kali salah, portal terkunci 15 menit dengan hitung mundur dan tombol "Reset PIN lewat email". PIN yang terlalu mudah ditebak (mis. 123456) ditolak saat membuat PIN.
- **Kode 6 digit di layar "Cek email" dan login Insurer** memakai kotak yang sama dan langsung diverifikasi saat lengkap. Kode email salah menampilkan sisa percobaan; setelah 5 kali salah, kolom dikunci sampai pengguna kirim ulang email.
- **Reset kata sandi**: tautan unik per akun membuka form "Kata sandi baru" yang menampilkan email akun, kolom ulangi kata sandi, dan daftar syarat (minimal 8 karakter, huruf dan angka, keduanya sama). Setelah disimpan, perangkat lain dikeluarkan dari akun dan pengguna langsung masuk ke aplikasinya sesuai role. Tautan kedaluwarsa atau sudah dipakai kini menampilkan pesan jelas dan form minta tautan baru, bukan layar kosong.
- **Perbaikan bug**: satu PIN atau kode reset yang salah bisa terhitung dua kali karena gateway mengulang permintaan 401; kini hanya sesi kedaluwarsa yang diulang. Sisa percobaan dan waktu kunci dari server kini sampai ke layar.
- Semua email aplikasi (21 jenis) tetap lewat Resend dari `data-gateway`; tidak ada perubahan database.

## v2.24.0 - 2026-12-14

### Verifikasi AI untuk foto survei mobil

- **Cek otomatis setiap foto survei** setelah agen mengunggahnya: sudut wajib ada, foto cukup tajam, terang, dan tidak terpotong; plat dan nomor rangka di foto dicocokkan dengan data STNK; kerusakan yang terlihat dicatat.
- **Tanda kecurangan**: foto yang sama sudah dipakai di order lain, foto dari layar atau tangkapan layar, tanggal pengambilan (EXIF) jauh dari tanggal order, dan jejak software edit. EXIF dibaca di HP sebelum foto dikompres.
- **Hasil per foto dan keseluruhan**: "Lolos" atau "Perlu dicek underwriter", lengkap dengan alasannya. AI tidak pernah menolak nasabah; temuan menjadi rujukan underwriting (`PHOTO_AI_REVIEW`, REFER) dan notifikasi admin.
- **Admin › Order Polis**: panel "Verifikasi AI Foto Survei" di detail order (foto, alasan, plat dan rangka STNK vs foto, kerusakan, duplikat, tanggal dan perangkat), tombol ulangi verifikasi, lencana di daftar, dan filter "Foto Perlu Dicek".
- **Wizard agen**: hasil "Ditolak" dari analisa Pathy kini "Perlu Dicek Underwriter", dan agen tetap bisa mengajukan order untuk persetujuan.
- Foto tetap privat (signed URL 5 menit). Tidak ada tabel atau kolom database baru; hasil disimpan di `vehicle_details.photo_verification`.

## v2.23.2 - 2026-12-14

### Pathy digambar ulang

- **Maskot Pathy baru**: perisai lembut dengan bahu bulat (sebelumnya perisai bersudut tajam), wajah di panel terang dengan mata gelap berkilau, tunas dua daun, tanda centang kecil di perut dan kaki kecil. Wajah kini tetap terbaca di 32px.
- **Lima pose konsisten** (lambai, berpikir, rayakan, cari, ups): badan, wajah dasar, lengan dan tebal garis sama; hanya tangan, ekspresi dan properti yang berubah. Tangan di pose berpikir dan cari kini menyambung ke badan, kaca pembesar tidak lagi menutupi wajah.
- Hero Nasabah ikut memakai Pathy baru. Hanya warna brand, karya orisinal (`scripts/art/build-brand-art.mjs`). Tidak ada perubahan kode aplikasi atau database.

## v2.23.1 - 2026-12-14

### Agen › Beli polis roda 4: harga dulu, data administrasi belakangan

- **Langkah 1 hanya berisi data yang menentukan harga**: merek, model, tahun, profil underwriting, provinsi, uang pertanggungan, jaminan dan perluasan. Plat, nomor rangka, nomor mesin dan warna pindah ke langkah 3 ("STNK & Foto"), jadi agen bisa melihat premi dan memilih asuransi tanpa mengisi data STNK lebih dulu.
- **Kartu estimasi premi** di akhir langkah 1: angka besar, jenis jaminan, tarif OJK dan zona, dan petunjuk data yang masih kurang. Angkanya sama dengan bilah bawah; rumus premi, komisi, diskon, koin dan underwriting tidak berubah.
- **Hirarki dan jarak**: seksi bernomor (Kendaraan, Wilayah dan nilai, Jaminan) dengan judul 17/24, label 13/18, kolom setinggi 48 px, jarak antar-seksi 24 px, warna `neutral-*`.
- **Langkah 3 wajib identitas lengkap** sebelum lanjut; analisa Pathy AI (yang mencocokkan warna dan plat) menunggu identitas lengkap. Pindai STNK di langkah 3 hanya mengisi plat, rangka, mesin dan warna, tidak mengubah harga; bila merek di STNK atau zona plat berbeda dari langkah 1, agen diberi peringatan.
- Tes Playwright `tests/carBuyJourney.spec.ts` memotret alur di lebar ponsel (390 px); CI mengunggahnya sebagai artefak `car-buy-journey-screens`.

## v2.23.0 - 2026-12-14

### Alamat halaman per menu Admin dan B2B, menu samping dirapikan

- **Setiap menu Admin punya alamat sendiri** di domain yang sama, bukan subdomain: `/admin/<bagian>` untuk tab pertama dan `/admin/<bagian>/<tab>` untuk tab lain, mis. `/admin/keuangan`, `/admin/komisi/kredit-manual`, `/admin/asuransi/rate-ojk`. Dashboard tetap `/admin`. Peta alamat ada di `components/admin/adminRoutes.ts`.
- **Bisa disimpan dan dibagikan**: menu samping, tab bagian dan menu bawah HP kini tautan `<a href>` sungguhan, jadi Ctrl/Cmd+klik membuka tab baru. Tombol kembali dan maju browser berpindah menu. Judul tab browser mengikuti menu yang dibuka.
- **Tautan bertahan saat login**: membuka `/admin/keuangan` saat belum masuk menampilkan login Admin, lalu kembali ke halaman itu, tidak ke `/admin`. Hal yang sama untuk `/b2bapps/<menu>`.
- **Alamat lama dialihkan**: `/admin/<id_lama>` (mis. `/admin/commission_ledger`) diganti ke alamat baru tanpa menambah riwayat. Menu yang tidak boleh dibuka role kembali ke `/admin`.
- **Menu samping Admin dirapikan**: 6 grup diurutkan menurut seberapa sering dipakai (Hari Ini, Polis & Klaim, Keuangan, Mitra & Pengguna, Katalog & Harga, Platform), 19 bagian. Bagian baru **Komunikasi** menyatukan WA CRM dan Email CRM. Label lebih jelas: Analitik, Pembayaran Premi, Buku Komisi, Pengajuan B2B, Laporan Keuangan, Klien B2B, Bengkel Rekanan, Asisten AI Admin/Keuangan. Hak akses per role tidak berubah.
- **Portal B2B**: setiap menu punya alamat `/b2bapps/<menu>` (mis. `/b2bapps/fleet`, `/b2bapps/payments`), kembali dan maju berfungsi.
- `vercel.json` dan `server.ts` kini menyajikan `admin.html` untuk `/admin/*`, sebelumnya jatuh ke shell publik. Isi layar Keuangan dan konfigurasi asuransi tidak diubah. Tidak ada perubahan database.

## v2.22.2 - 2026-12-12

### Aturan komisi, diskon, dan koin sama untuk semua asuransi

- **Admin › Asuransi**: batas diskon produk tidak bisa melebihi komisinya (slider dan gateway `admin_save_insurer_product`), dengan tombol untuk menyamakan diskon dengan komisi. Tarif koin per produk selalu disimpan 0.
- **Order tanpa produk per asuransi** (mis. motor) memakai tarif Admin › Konfigurasi Produk, bukan tarif 10% di profil agen. Tarif profil agen kini berlabel "Cadangan" dan hanya dipakai untuk produk yang belum punya tarif (mis. PA, perjalanan).
- Data tarif lama belum diubah: migrasi `20261216_discount_cap_equals_commission.sql` menyamakan batas diskon semua produk dengan komisinya (maks. 25%) dan menunggu persetujuan.

## v2.22.1 - 2026-12-14

### Komisi dipotong diskon, koin hanya dari tier, pendapatan SurePath hanya untuk admin

- **Komisi agen** kini tarif komisi produk × total premi dikurangi semua diskon ke nasabah (diskon agen dan kode promo), minimal 0. Sebelumnya tarif 10% di profil agen menimpa tarif produk (mis. ZAI/Tugu/OONA 25%) dan diskon kode promo tidak memotong komisi.
- **Koin SurePath** hanya dari tarif koin tier agen (Admin › Tier & Promo), % dari total premi. Tarif koin per produk dihapus dari Admin › Asuransi dan Konfigurasi Produk; bonus koin tier di webhook pembayaran dihapus agar tidak dobel.
- **Hanya role AGENT** yang mendapat komisi dan koin. Upload polis memakai angka yang dikunci saat order, tidak menghitung ulang.
- **Idempoten**: `award_coins` dan `admin_create_commission` tidak mencatat dua kali untuk order yang sama; webhook Xendit/DOKU memperbarui baris komisi yang ada; `admin_update_commission` hanya mengkredit dompet sekali.
- **Pendapatan SurePath** (komisi OJK, pendapatan tambahan) diatur di tab baru Admin › Asuransi › Pendapatan SurePath (MASTER_ADMIN/ADMIN). Keuangan › Pendapatan Asuransi kini hanya menampilkan tarif dan laporan.
- **Nasabah yang membeli sendiri** tidak lagi mendapat komisi atau koin: webhook Xendit/DOKU dan `award_coins` kini memeriksa role penjual harus AGENT.
- **Tarif komisi dan koin produk tidak lagi terbaca publik**: aplikasi membaca produk lewat aksi gateway baru (`list_purchasable_insurer_products`, `get_product_config`, `admin_list_insurer_products`, `admin_list_product_configs`) yang membuang kolom tarif untuk bukan agen/admin. Migrasi `20261215_lock_product_commission_terms.sql` (mencabut akses kolom di database) belum diterapkan; tunggu persetujuan dan terapkan setelah kode ini live.
- Order lama tidak diubah.
## v2.22.0 - 2026-12-14

### Email verifikasi membawa kode 6 digit, layar "Cek email" baru

- **Tautan + kode dalam satu email.** Email verifikasi pendaftaran (`signup-verify`), tautan masuk (`login-magic-link`), dan atur ulang kata sandi (`password-reset`) kini menampilkan kode cadangan di bawah tombol. Kode diambil dari `email_otp` hasil `auth.admin.generateLink` yang sama dengan tautan, jadi keduanya sekali pakai, masa berlakunya sama (setelan Supabase Auth "Email OTP Expiration"), dan memakai salah satu menghabiskan yang lain. Kode tidak pernah dikembalikan ke pemanggil publik.
- **Layar "Cek email" dengan kolom kode** (`components/shared/EmailCodeEntry.tsx`, `services/emailCode.ts`): kolom kode (keyboard angka, isi otomatis dari SMS/email di perangkat yang mendukung), tombol kirim ulang dengan jeda 60 detik, dan tombol ganti email. Dipakai di pendaftaran Nasabah dan Mitra, tautan masuk email, serta lupa kata sandi di AuthGate, Admin Portal, dan B2B. Kode atur ulang membawa ke form kata sandi baru, tidak langsung masuk.
- Batas kirim ulang tetap dijaga server per email dan per IP; percobaan kode dibatasi GoTrue per IP. Pesan galat tidak membocorkan apakah email terdaftar.
- Undangan akun (Mitra, B2B, staf) tetap hanya tautan. Bila dibuka di perangkat lain, penerima memakai "Lupa kata sandi?" yang kini punya kode.
- Edge function `data-gateway` perlu di-deploy (otomatis saat merge ke main). Tidak ada migration.

## v2.21.0 - 2026-12-14

### Panduan desain dan polish di semua apps

- **Panduan desain** di `docs/DESIGN_SYSTEM.md` §12 (22 aturan polish, pemetaan warna, daftar cek sebelum PR) dan §13 (maskot Pathy, ilustrasi, aset, lisensi). `CLAUDE.md`, `AGENTS.md` dan `design.md` menunjuk ke sana.
- **Penjaga `scripts/check-design-polish.mjs`** masuk `npm run lint`: biru di hex nol, kelas lama (biru, abu, teks di bawah 11px, `vh`, `toLocaleString` tanpa format, bayangan berat, emoji) tidak boleh bertambah dari `scripts/design-polish-baseline.json`, meta HTML wajib lengkap.
- **Warna**: tanpa biru (biru/sky/cyan jadi jade, indigo/violet jadi plum), abu jadi netral tanpa rona, hijau emerald jadi hijau logo (skala `forest`). Bayangan lebih lembut, tinggi layar pakai `svh`, cincin fokus seragam. Logo asuransi tetap warna aslinya.
- **Maskot Pathy** 5 pose (`public/art/mascot/`), ilustrasi portal (`public/art/brand/`), komponen `Mascot` dan `EmptyState` bermaskot. Semua SVG buatan sendiri; asal aset tercatat di `public/art/LICENSE.md`.
- **Perbaikan**: daftar order agen tidak lagi crash saat status order belum dikenal; notifikasi versi baru tidak lagi menutupi tombol WhatsApp (di HP tampil di atas, di desktop di kiri bawah); `AgentPartnerCard` yang tidak terpakai dihapus.
- **Mikro interaksi tombol** (`DESIGN_SYSTEM.md` §14): semua tombol di semua apps kini punya transisi 180ms, efek tekan 0.97 yang tidak dobel dengan skala lama, kursor nonaktif/memuat, `aria-busy` pada `<Button loading>`, dan mati saat pengguna memilih gerak dikurangi.
- **Keamanan API** (aturan tetap baru di `docs/SECURITY_POLICY.md` §0): hash/salt PIN dan kredensial API insurer tidak lagi ikut detail agen dan ekspor backup; komisi dan koin agen tidak lagi terlihat nasabah di daftar ordernya; `save_quotation` hanya memakai email yang sudah dikonfirmasi; pesan error DB tidak lagi dikirim mentah; nama dan telepon dari form publik di-escape sebelum masuk Telegram admin. `.gitignore` kini menutup `.env.*`, kunci, keystore dan file kredensial.
- **Repo**: hasil build Android lama (termasuk 3 PDF internal) dan favicon tak terpakai dikeluarkan dari repo. Masih ada di riwayat git.

## v2.20.0 - 2026-12-14

### Angka OONA, pencatatan pendapatan per asuransi, underwriting di semua app

- **OONA**: komisi agen 25% dan maks. diskon 25% (diskon dipotong dari komisi agen: "komisi = diskon"), biaya polis Rp 45.000 + materai Rp 10.000 = Rp 55.000, koin dasar 10 per Rp 1.000 premi (bawaan Admin) ditambah bonus tier agen saat pembayaran. Menggantikan placeholder v2.19.0.
- **Satu aturan biaya polis & materai** (`services/insurerFees.ts`): biaya yang diisi di produk asuransi MENGGANTIKAN biaya admin & materai tarif OJK, tidak ditambahkan. Sama di wizard agen, Quick Quote, wizard Nasabah, dan `create_policy_order`. Sebelumnya Quick Quote menjumlah keduanya dan wizard agen mengabaikan biaya produk.
- **Diskon agen tanpa kode promo** kini diterima server untuk role AGENT, dibatasi `min(max_discount_rate produk, komisi agen)`; komisi tersimpan = komisi − diskon. Sebelumnya server membuang diskon ini.
- **Keuangan › Pendapatan Asuransi** (role finance): tarif komisi OJK dan pendapatan tambahan per asuransi, bisa diubah dengan tanggal berlaku; laporan per polis dengan total, penanda order yang belum tercatat + tombol catat, dan ekspor CSV. Tabel baru `sp_insurer_finance_terms` dan `sp_policy_revenue` (migration `20261214_insurer_finance_revenue.sql`, RLS tanpa akses klien). Nominal dikunci saat order dibuat, jadi perubahan tarif tidak mengubah laporan lama. Dasar perhitungan: premi dasar + perluasan (termasuk loading), sebelum diskon, tanpa biaya. OONA 25% + 25%.
- **Quick Quote agen**: semua asuransi aktif dinilai dengan aturan underwriting yang sama; yang ditolak menampilkan alasan dan tidak bisa dicetak/disimpan; loading usia masuk premi dan PDF (baris terpisah).
- **Wizard Nasabah dan perpanjangan polis** memakai aturan underwriting, loading usia, dan biaya produk yang sama.
- **B2B**: order unit menilai unit mobil terhadap asuransi pilihan (peringatan + blokir bila ditolak); `b2b_bulk_create_batch` menolak batch dengan unit yang ditolak asuransi pilihan (`UW_DECLINED`, per baris); `admin_b2b_bulk_assign_insurer` mengembalikan jumlah dan alasan unit yang ditolak (tidak memblokir) ke Admin dan Operator.
- Migration `20261213` dan `20261214` sudah diterapkan di produksi (13 Des 2026). Edge function `data-gateway` perlu di-deploy (otomatis saat merge ke main).

## v2.19.0 - 2026-12-13

### Beli asuransi mobil: aturan underwriting per asuransi, OONA, tampilan baru

- **Semua rekanan aktif tampil** di langkah Pilih Asuransi (`listPurchasableInsurerProducts`). Dulu asuransi yang melewati batas usia disembunyikan dan agen hanya melihat "X tidak ditampilkan". Kini tiap kartu menunjukkan status "Memenuhi syarat", "Perlu review underwriter", atau "Tidak memenuhi syarat" beserta alasannya; yang ditolak tidak bisa dipilih.
- **Aturan underwriting dari data, bukan kode**: kolom baru `sp_insurer_products.uw_rules` (jsonb, migration `20261213_oona_underwriting_rules.sql`). Engine tunggal `supabase/functions/_shared/underwriting.ts` dipakai wizard dan `create_policy_order`, jadi produk yang ditolak tidak bisa diajukan lewat gateway (`UW_DECLINED`). Isi: batas harga pertanggungan, batas usia per kelas kendaraan, loading usia, merek/penggunaan/leasing yang dikecualikan, mobil sport, EV, BSTK mobil baru (tanpa survei), minimal foto, kursi PA, risiko sendiri, klausula, pengecualian, syarat penerimaan.
- **Admin → Asuransi → Produk**: editor "Aturan Underwriting & T&C" dengan tombol "Isi dari binder OONA".
- **OONA Insurance** (PT Asuransi Bina Dana Arta Tbk) ditambahkan lewat migration dengan produk Comprehensive (maks. 12 tahun, loading 5% per tahun mulai tahun ke-6) dan TLO (maks. 15 tahun) dari binder. Komisi, maks. diskon, dan rate koin masih placeholder (10% / 5% / 5%) karena tidak ada di binder.
- **Wizard**: kartu "Profil risiko kendaraan" (kelas, penggunaan, mobil baru + tanggal BSTK, EV, sport, leasing) menggantikan pilihan Penggunaan untuk mobil. Loading usia masuk ke premi dasar di ringkasan, order, dan invoice. Mobil baru dalam batas BSTK boleh lanjut tanpa foto dan masuk review manual; hasil "Perlu review" juga masuk review manual sebelum pembayaran.
- Kartu asuransi baru (kaca, radius 20px, animasi masuk bertahap, tetap menghormati reduced motion), panel risiko sendiri & pengecualian per asuransi, S&K polis di ringkasan.
- **Akurasi dijaga**: penggunaan "Sosial & keagamaan" tetap ada (disimpan sebagai `usage: SOCIAL` seperti sebelumnya); rating dan tanda Rekomendasi tetap tampil di kartu; rincian biaya memisahkan premi dasar tarif OJK dan loading usia sehingga setiap baris menjumlah ke Total Premi.
- Perlu: apply migration, deploy edge function `data-gateway`.
## v2.18.7 - 2026-12-13

### Kesiapan produksi untuk 5.000 pengguna: audit keamanan dan uang

- **Pengambilalihan akun lewat email ditutup.** `ensure_profile` mencari profil lama dengan `ilike`, sehingga `_` dan `%` di email bertindak sebagai wildcard (contoh `john_doe@…` cocok dengan `john.doe@…`) dan akun baru bisa mewarisi profil serta peran orang lain. Kini pencarian tepat, dan hanya untuk email yang sudah dikonfirmasi. Fallback email di gateway dan `_shared/auth.ts` juga mensyaratkan email terkonfirmasi.
- **PIN tidak lagi bocor.** `pin_hash`/`pin_salt` dibuang dari jawaban `ensure_profile`, `update_profile`, `admin_get_user`, `admin_update_user`.
- **Hak admin dipertegas.** ADMIN tidak bisa lagi menurunkan atau mengubah MASTER_ADMIN; hanya MASTER_ADMIN yang memberi peran ADMIN/MASTER_ADMIN; tidak ada yang mengubah perannya sendiri. Klaim `PAID` khusus peran keuangan. Persetujuan tier tanpa `requires_approval` khusus admin inti.
- **Penarikan dana palsu tidak bisa dicairkan.** Sebelum dicairkan (DOKU/Xendit) dan sebelum saldo dikembalikan saat ditolak, penarikan harus punya tepat satu debit dompet yang cocok. Kegagalan pengembalian saldo kini terlihat, tidak diam.
- **Batas laju per-IP tidak bisa diakali** dengan header `X-Forwarded-For` palsu (`_shared/identity.ts#clientIpFromHeaders`).
- Migrasi `20261213_production_readiness_rls_money.sql` (RLS penarikan & B2B, `reverse_withdrawal` lebih ketat, RPC uang khusus service_role, `prune_rate_limits`) **belum diterapkan**; menunggu persetujuan.
- Edge function `data-gateway`, `doku-disburse`, `xendit-disburse`, `quotations-gateway`, `send-otp` perlu di-deploy.
- Tes baru: `services/__tests__/productionReadiness5000.test.ts` (19).

## v2.18.6 - 2026-12-13

### Email verifikasi & undangan lewat Resend; login Admin Perusahaan Asuransi; rapikan Insurer App

- **Email verifikasi pendaftar kini terkirim.** Pendaftaran Nasabah (AuthGate) dan Mitra (AgentOnboarding) tidak lagi memakai `supabase.auth.signUp` / `auth.resend`, yang mengirim lewat SMTP bawaan Supabase Auth tanpa SMTP kustom (surat tidak sampai). Aksi publik baru `register_with_email` dan `resend_signup_verification` membuat tautan dengan `auth.admin.generateLink` lalu mengirim template katalog baru `signup-verify` lewat Resend (`welcome@myinsurepath.com`). Respons selalu `{sent:true}`; email yang sudah terdaftar menerima tautan masuk, bukan pesan "sudah terdaftar" di layar.
- **Email undangan akun dari Admin CMS kini terkirim** (Mitra, Klien B2B, staf internal, `admin_invite_user`). `inviteUserByEmail` diganti `auth.admin.createUser` terkonfirmasi + template baru `account-invite` (tautan buat kata sandi) lewat Resend. Respons memuat `invite_email`.
- **Admin Perusahaan Asuransi bisa masuk Insurer App.** Wizard Tambah Pengguna kini meminta "Perusahaan Asuransi" (pilihan, bukan teks bebas yang dulu dibuang) dan menautkan akun lewat `app_metadata.insurer_id`. Aksi baru `admin_link_insurance_admin` + menu "Tautkan ke asuransi" di Manajemen Pengguna untuk akun yang sudah ada. `insurer_request_login_code` / `insurer_verify_login_code` menerima akun INSURANCE_ADMIN aktif yang tertaut, selain email PIC/admin insurer.
- **Login Insurer App**: petunjuk yang jelas bila kode tidak datang, dan formulir "Belum punya akses?" yang masuk ke antrean prospek operator (`submit_contact_lead`, sumber `/insurerapp`).
- **Insurer App**: sisa warna biru/cyan/sky diganti token merek (lime/forest), latar gelap navy diganti token `ds-card`, latar hero putih tanpa rona hijau.
- Edge function `data-gateway` perlu di-deploy.

## v2.18.4 - 2026-12-11

### Apps Mitra: tampilan Buat Penawaran dikembalikan, teks pilihan terbaca; pintasan Insurer App

- **Buat Penawaran (Apps Mitra)** kembali ke ukuran v2.17.0 atas permintaan pemilik: perubahan v2.17.1 (huruf input/label lebih besar, padding lebih lebar) membuat judul dan pilihan terpotong. Tab dipendekkan jadi "Kalkulator / Penawaran / Beli Polis" agar tidak terpotong.
- **Tujuan Pembayaran di PDF**: label pilihan boleh dua baris, tidak lagi "Rek. SurePa…".
- **Teks putih tak terbaca saat memilih**: halaman kini menyetel `color-scheme` sesuai tema, dan `<option>` diberi warna eksplisit. Sebelumnya daftar pilihan bawaan peramban digambar terang sementara teksnya putih dari tema gelap.
- **Admin CMS**: Master Admin punya tombol "Buka Insurer App" di sidebar. Pilih perusahaan asuransi, dashboard Insurer App terbuka di tab baru (memakai `admin_generate_insurer_token` yang sudah ada, akses 7 hari, tercatat di notifikasi admin).

## v2.18.3 - 2026-12-11

### Login & email admin perusahaan asuransi, reset kata sandi lewat Resend

- **Email reset kata sandi kini lewat Resend** (`security@myinsurepath.com`, template katalog `password-reset`). Dulu memakai SMTP bawaan Supabase Auth (`resetPasswordForEmail` / `/auth/v1/recover`) yang tidak mengirimkan surat dengan andal. Aksi publik baru `request_password_reset` (selalu menjawab `{sent:true}`, tanpa membocorkan email terdaftar; batas 10/jam per IP, 3/jam per email). Dipakai AuthGate, login B2B, dan login admin.
- **Admin perusahaan asuransi selalu menerima email sambutan** (`welcome-insurance-admin`, "Mitra perusahaan asuransi"), termasuk saat dibuat dengan kata sandi manual. Isinya tautan atur kata sandi milik sendiri; kata sandi manual tidak pernah ditulis ke email. Wizard menampilkan status kirimnya.
- **Login admin**: tautan "Lupa kata sandi?" baru, dan akun dengan kata sandi yang disetel admin (`must_change_password`) kini wajib menggantinya sebelum masuk (sebelumnya halaman ini melewatkan bendera itu).
- **Manajemen Pengguna**: menu "Kirim reset kata sandi" (ADMIN/MASTER_ADMIN) dan "Kata sandi sementara" (MASTER_ADMIN) untuk INSURANCE_ADMIN, OPERATOR, dan FINANCE*. `admin_send_mitra_reset` / `admin_set_mitra_temp_password` menerima peran itu; ADMIN/MASTER_ADMIN tetap ditolak.
- Edge function `data-gateway` perlu di-deploy.

## v2.18.1 - 2026-12-11

### B2B: pil status huruf biasa

- **Pil status B2B** (`B2BPill`) kini sentence case dengan tracking normal, tidak lagi huruf kapital ber-tracking lebar. Warna per status tidak berubah. Berlaku di Dashboard, Pengajuan, Penawaran, Batch, Pembayaran, Dokumen, Kalender Armada, Riwayat Aktivitas, WA CRM, Profil, dan Pemilih Asuransi.
- Label yang masih Title Case dirapikan ("Menunggu keputusan", "Ada penawaran", "Polis terbit", dst.). Kode status yang belum punya terjemahan ditampilkan lewat `humanizeStatus` ("AWAITING_PAYMENT" → "Awaiting payment"), bukan enum mentah.
- WA CRM: status percakapan dan broadcast kini berlabel Indonesia (Terbuka, Menunggu, Selesai; Terkirim, Gagal, ...), termasuk tombol filter.
- Tiga pil satu-kali di luar `B2BPill` (lencana Master Admin di Profil, "Unggulan" di Pemilih Asuransi, putusan AI survei di Order Unit) ikut diseragamkan.

## v2.18.0 - 2026-12-10

### Apps Mitra: ajakan pasang aplikasi di HP (wajib-lunak)

- **Kebijakan**: pemasangan untuk mitra terdaftar dibuat *wajib-lunak*, bukan gerbang keras. Di iOS, aplikasi dari Safari punya penyimpanan sendiri sehingga tab Safari tidak pernah tahu aplikasinya sudah terpasang; gerbang keras akan mengunci mitra yang sudah patuh. Kepatuhan diukur dari `sp_users.app_downloaded_at` (sudah ada sejak v2.9.16).
- **Lembar otomatis** (`components/agent/AgentInstallNudge.tsx`): muncul setelah perjanjian dan onboarding selesai, lalu diulang 1 → 3 → 7 hari sampai terpasang. Diam di desktop, di aplikasi terpasang, dan bila server mencatat akun ini sudah memasang.
- **Kartu Beranda** "Pasang Apps Mitra di HP": tetap tampil di ponsel sampai terpasang; satu ketukan di Android bila Chrome menyerahkan prompt, selain itu panduan bergambar.
- **Panduan bergambar** (`components/shared/InstallArt.tsx`, `InstallAppSheet audience="agent"`; situs dan portal lain tetap daftar ringkas lama): satu langkah per layar dengan ilustrasi SVG bagian layar yang diketuk. iOS mengenali Safari 26 (Bagikan pindah ke menu ⋯, sakelar "Buka sebagai Apl Web") dan versi lama; Android memakai menu ⋮ → "Instal aplikasi"; browser dalam aplikasi diarahkan "Buka di browser". Mitra iOS diingatkan untuk masuk sekali lagi di aplikasinya.
- **Perbaikan**: ajakan pasang generik di `/agapps` dimatikan; ajakan mitra baru muncul setelah perjanjian dan tur pengenalan, dan tur yang sudah menawarkan pasang dihitung sebagai ajakan pertama (`InstallPrompt offerInstall={false}`).
- Logika keputusan murni di `services/agentInstall.ts`, diuji di `services/__tests__/agentInstall.test.ts`.

## v2.17.1 - 2026-12-10

### Apps Mitra terasa seperti aplikasi HP: tanpa zoom, profil seragam, indikator dock, radius dan spacing

- **Tidak bisa di-zoom lagi**: kunci viewport sebelumnya hanya aktif bila dokumennya `agent.html`. Mitra yang masuk lewat `/` atau `/login` lalu dibawa ke `/agapps` lewat navigasi SPA tetap berada di `index.html`, jadi pinch dan ketuk ganda masih memperbesar layar. `AgentPortal` kini memegang kunci sendiri selama terpasang (`claimPortalViewportLock()` di `services/appViewport.ts`, dihitung per pemegang). Ditambah `touch-action: pan-x pan-y` di `.ag-app` dan semua kolom isian minimal 16 px (iOS tidak memperbesar saat fokus).
- **Profil seragam**: kartu identitas membulat seperti kartu kepala layar lain; satu kartu "Kinerja" menggantikan strip angka, kartu mitra gelap, dan grid "Performa" yang mengulang angka yang sama; tanpa biru; satu gaya judul bagian dan baris; dokumen yang belum lengkap (KTP, foto, rekening) dikumpulkan di "Status Dokumen"; tombol Keluar jadi baris tenang. Status "Rekening Bank" kini membaca rekening yang tersimpan (dulu selalu "Belum").
- **Indikator dock**: tab aktif = pil tint di belakang ikon + label hutan tebal (dulu kapsul hijau penuh yang terbaca seperti tombol). Layar dari menu atas (Klien, Klaim, Perpanjangan, Jaringan, Peringkat, Endorsemen, Tarik Dana) menyalakan tab induknya (`aria-current="true"`).
- **Radius dan spacing**: semua kartu 20 px, kolom dan tombol 12 px, chip penuh; gutter layar 16 px di semua layar; label huruf kapital ber-tracking lebar dihapus; teks 9-10 px dinaikkan ke 11 px; uang memakai `ag-num`; sisa biru di catatan admin (Polis, Klaim) jadi hijau.

## v2.17.0 - 2026-12-10

### Apps Mitra: pengenalan baru untuk mitra baru

- **Tur sendiri untuk mitra** (`components/agent/AgentWelcomeTour.tsx`), tampil sekali setelah perjanjian disetujui: Sambutan (dengan nama mitra) → Yang bisa dilakukan (penawaran tarif OJK, komisi per polis, pengingat perpanjangan) → Pasang di HP → Langkah pertama. Menggantikan empat slide AGENT di `OnboardingFlow` (nasabah, operator, insurer tidak berubah).
- **Langkah "Pasang di HP"** memakai `services/pwaInstall.ts`: satu ketukan bila browser menyediakan prompt, lembar panduan (`InstallAppSheet`) di iPhone/menu browser. Dilewati otomatis di APK, PWA terpasang, dan browser yang tidak bisa memasang. "Nanti saja" menunda semua tawaran pemasangan 7 hari.
- **Langkah pertama berujung aksi**: "Buat penawaran" langsung membuka pembuat penawaran. Akun yang masih diverifikasi diarahkan ke "Tambah klien" / status di Profil, bukan ke layar Buat yang terkunci.
- **Tanpa langkah izin notifikasi** dengan sengaja: aplikasi belum punya web push, jadi izin OS tidak akan dipakai.
- **5 ilustrasi baru** `public/art/agent/onb-*.svg` dari generator yang sama (`scripts/art/build-agent-art.mjs`), digambar untuk pita hutan. Terang dan gelap; tata letak menyesuaikan layar pendek dan teks besar (isi menggulir, tombol tetap terlihat).
- Kunci selesai tetap `SP_ONBOARDED_AGENT`; pengingat pemasangan pasca-login menunggu kunci ini supaya mitra tidak ditanya dua kali.
## v2.16.0 - 2026-12-10

### Dashboard B2B & Admin: pita hutan, ubin bernada, tabel sejajar

- **Perbaikan tabel**: di semua `B2BTable` dan `.adm-table` (Admin Operasional, Konsol Operasi, InsurerAdmin) isi baris tidak lagi bergeser satu kolom ke kanan dari judulnya. Penyebabnya garis hover `tr::before`, yang dijadikan sel anonim oleh Chromium; garis kini digambar di sel pertama.
- **B2B Dashboard**: ilustrasi besar + kartu sapaan diganti satu pita hutan (sapaan, nama perusahaan, 4 alur kerja), sehingga tagihan, penawaran, dan KPI terlihat tanpa gulir. Strip "Perlu Tindakan" kini 1 kolom di ponsel.
- **KPI B2B** (Dashboard & Analitik): ubin ikon bernada, angka sans tabular tanpa terpotong (dulu "Rp 298.420.0…"). Tombol B2B memakai huruf biasa.
- **Tanpa indigo di B2B**: kelas dan hex indigo diganti hijau SurePath; palet grafik Analitik = forest/leaf/jade/sun.
- **Admin Ringkasan**: premi diterbitkan di pita hutan dengan sparkline; enam metrik punya ubin bernada dan metrik yang butuh tindakan diberi latar warna. Admin tetap terang-saja.
- Lapisan gaya baru `src/styles/dash-terrace.css`. Audit, angka sebelum/sesudah, dan sisa pekerjaan: `docs/design/DASHBOARD_VISUAL_REFRESH.md`.

## v2.15.0 - 2026-12-10

### Apps Mitra: latar berwarna, ilustrasi, ubin per kategori

- **Ilustrasi sendiri**: 19 SVG datar di `public/art/agent/`, dibangun dari satu generator (`scripts/art/build-agent-art.mjs`) dan dipasang lewat `AgArt` (`components/agent/ui/art.tsx`). Produk (mobil, motor, perjalanan, kecelakaan diri, gadget, jiwa), kepala tiap layar, dan keadaan kosong. Gambar unggahan admin di Icon Manager tetap menggantikan ilustrasi produk.
- **Latar**: kanvas `#F5F5F3`, pita hutan bertekstur kontur di Beranda dan Profil, pita muda bernada berbeda di setiap layar lain (`src/styles/agent-terrace.css`). R8 di `AGENT_APP_STANDARD.md` diperbarui.
- **Nada kategori** forest/leaf/sun/clay/jade/plum dipakai sama di ubin, kartu kepala (`AgentHero`), kartu produk, dan pita layar.
- **Beranda**: kartu produk berilustrasi, pintasan bundar berwarna, kartu krem "Cara kerja komisi" menggantikan hero lama + tombol terpisah. Tips Pathy tanpa angka statistik yang tidak bersumber.
- **Perbaikan**: nominal simulator komisi tidak lagi terpecah baris; rel produk tidak lagi menempel tepi layar; kartu langkah `StepFlowShell` kini gelap di mode gelap; em dash dihapus dari teks antarmuka.
- Rincian audit, inventaris aset, dan rencana fase 2: `docs/design/AGENT_VISUAL_REFRESH.md`.

## v2.14.0 - 2026-12-10

### Standar desain Apps Mitra + perbaikan Beranda

- **`docs/design/AGENT_APP_STANDARD.md`**: persyaratan minimum R1–R10 dan urutan baku Beranda, hasil perbandingan jujur dengan Astro (pola diambil, warna dan aset tidak).
- **Beranda**: saldo lalu rel "Jual sekarang" kini di atas lipatan; hero ilustrasi dipindah ke bawah. Kartu produk menampilkan "Rata-rata Anda X%" dari riwayat komisi mitra sendiri (tanpa riwayat, tanpa lencana; tarif tidak dikarang).
- **Blok baru "Perlu ditindak hari ini"**: draf penawaran tersimpan dan komisi yang menunggu pembayaran klien. Hanya tampil bila ada isi.
- **Dock**: scrim di belakang pil dock; teks tidak lagi terbaca di celah bawahnya.
- **Pathy**: peluncur melayang disembunyikan di Beranda (kartu Pathy sudah ada) dan menyingkir saat menggulir turun di layar lain, agar tidak menutupi nominal.
- **Angka**: nominal komisi memakai angka tabular, bukan monospace.
- **Kode mati**: hapus 20 file yang tidak diimpor di mana pun (landing lama, `superapp/*` kecuali Backdrop, `CustomIcons`, `IconRenderer`, `SurePathIcon`, `AgentBuyMarketplace`, `StepPreSummary1`, `ProductAIExplainer`, `src/routes/splash.tsx`, `src/admin/permissions.ts`). Dibuktikan dengan pencarian impor dan `tsc`.

## v2.13.1 - 2026-12-10

- Hapus workflow `deploy-cloudflare-pages.yml`: selalu dilewati tetapi tampil hijau, sehingga menyesatkan. Produksi tetap di Vercel.
- Tambah `scripts/idor-probe.mjs` dan `docs/INTEGRATIONS_SETUP.md` (PR #450).

## v2.13.0 - 2026-12-10

### Tampilan lebih hidup: Agent, B2B, Insurer + kit gerak + unggah R2

- **Filosofi visual "Living Terrace"** (`docs/design/LIVING_TERRACE.md`) dan tiga
  ilustrasi hero hijau logo (`public/art/{agent,b2b,insurer}-hero.svg` + `@2x.png`),
  dipasang lewat `components/shared/HeroArt.tsx` di beranda Agent, dashboard B2B,
  dan dashboard Insurer. Gerak berhenti bila pengguna meminta animasi dikurangi.
- **Kit gerak** `components/ui/motion`: `Spinner`, `AnimatedCheck`, `useShake`,
  `HeartPop`, `HoldToFill`, `SlideToConfirm`, `GrowToScreen`, `AnimatedIcon`.
  Semuanya mematuhi `prefers-reduced-motion`, bisa dipakai lewat keyboard, dan
  memakai warna hijau logo lewat `--sp-forest`/`--sp-leaf` (tanpa biru).
- **Dipakai di alur nyata:** Insurer setujui = geser untuk konfirmasi, tolak =
  tahan untuk menolak; penarikan dana agen = tahan untuk menarik; login B2B
  bergetar saat gagal; HeartPop pada tip Pathy; panduan komisi tumbuh dari
  tombolnya (GrowToScreen).
- **Login B2B tidak lagi indigo**: seluruh aksen dipindah ke hijau logo.
- **Klien unggah R2** (`services/r2Upload.ts`): presign → PUT langsung → konfirmasi.
  KTP agen memakai R2 bila aktif dan otomatis jatuh ke Supabase Storage bila
  belum dikonfigurasi. Rujukan tersimpan sebagai `r2:<key>` dan dibuka lewat
  `resolveDocumentUrl`. **R2 baru aktif setelah** secret `R2_ACCOUNT_ID`,
  `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` dipasang dan bucket
  privat + CORS dibuat di Cloudflare. Unggahan lain (order, klaim) belum dipindah.

## v2.12.0 - 2026-12-10

### Alur Insurer end-to-end: approval, e-polis, sinkron ke semua portal

- **Email otomatis ke PIC asuransi** begitu nasabah membayar (webhook Xendit dan
  DOKU). Sebelumnya hanya admin yang bisa mengirim manual. Penerima = PIC
  penanggung yang dipilih pada order. Idempotent dengan pengiriman manual admin.
- **Email baru "Pengajuan baru: an. <nasabah> butuh approval"**: ilustrasi header
  (`public/email/hero-approval.png`, hijau SurePath, tanpa gradient), tabel
  ringkasan, tombol review langsung, dan tautan masuk ke Portal Insurer.
  Pengingat 24/72/120 jam memakai subjek yang sama gayanya.
- **Email "Polis terbit"** memakai ilustrasi `hero-policy.png`.
- **Insurer tidak lagi menerima data agen**: halaman review dan hasil unggah
  e-polis disaring (`agent_id`, `client_id`, komisi, dll.); prompt InsurerAI dan
  UI Portal Insurer tidak memuat nama/kode agen.
- **Beranda Portal Insurer dibangun ulang**: papan 4 tahap (menunggu keputusan,
  menunggu info nasabah, perlu unggah e-polis, polis terbit), antrean "perlu
  keputusan" dan "perlu unggah e-polis" dengan umur dan SLA (24 jam kuning,
  72 jam merah).
- **Sinkron lintas portal**: keputusan insurer (setuju/tolak) dan unggah e-polis
  kini juga mengirim email ke nasabah (template `policy-approved`,
  `order-rejected`, `policy-issued`) dan ke agen (`agent-order-update`), selain
  notifikasi in-app dan WhatsApp yang sudah ada.
- **Nasabah dapat mengunduh e-polis** langsung dari detail pesanan.

### Deploy
- Edge function (`data-gateway`, `xendit-webhook`, `doku-webhook`,
  `insurer-reminder-cron`) auto-deploy saat merge. Tidak ada migrasi baru.
  Migrasi `20261211_email_crm.sql` (v2.11.0) masih perlu diterapkan agar
  riwayat dan kuota email terisi.

## v2.11.0 - 2026-12-11

### Email CRM (Resend) di Admin dashboard

- **Menu baru Admin → AI & Pathy → Email CRM** (admin inti saja). Empat tab:
  Ringkasan (kuota kirim hari ini, jeda darurat, batas harian), Template
  (ubah isi, pratinjau langsung, email uji, nyalakan/matikan, kembalikan ke
  bawaan), Kampanye (pengumuman ke segmen dengan konfirmasi dan batas kuota),
  Riwayat (terkirim/gagal/ditahan).
- **16 template Bahasa Indonesia** (hangat tapi profesional, satu pesan utama per
  email): selamat datang nasabah/mitra, mitra terverifikasi, reset PIN, kode
  masuk insurer, pengajuan menunggu persetujuan, pengingat insurer, pembayaran
  diterima (nasabah & agen), pengajuan disetujui, polis terbit, pengajuan belum
  dapat disetujui, perubahan status order (agen), pencairan komisi, pengingat
  perpanjangan, dan kampanye. Katalog: `supabase/functions/_shared/emailCatalog.ts`.
- **Email baru yang sebelumnya tidak ada:** tanda terima pembayaran (Xendit & DOKU),
  polis disetujui/terbit/ditolak ke nasabah, status order ke agen, pencairan
  komisi, verifikasi mitra, pengingat perpanjangan polis.
- **Pengirim lama dipindah ke katalog:** selamat datang, reset PIN agen, kode
  masuk insurer, review insurer, pengingat insurer. Kode keamanan (reset PIN,
  kode insurer) terkunci: selalu terkirim, tidak bisa dimatikan.
- **Merek email:** hijau hutan `#187038` (sebelumnya zamrud `#059669`) di layout
  bersama dan 6 template Supabase Auth; salam penutup "Tim SurePath" default.
- **Pengaman:** teks admin di-escape (hanya `**tebal**`), subjek bebas CR/LF,
  tombol wajib https (kampanye: myinsurepath.com), penerima kampanye dihitung
  server dari segmen, kuota harian (bawaan 90 dari batas gratis Resend 100),
  tombol jeda, Idempotency-Key per email.
- **Database:** tabel baru `sp_email_log` (migrasi `20261211_email_crm.sql`,
  deny-all RLS). Pengaturan template disimpan di `sp_website_config`
  (`email_crm_config`), tanpa migrasi. Bila tabel belum ada, email tetap
  terkirim; hanya riwayat/kuota yang belum tercatat.
- **Perlu deploy:** edge function `data-gateway`, `xendit-webhook`, `doku-webhook`,
  `insurer-reminder-cron`, `renewal-reminder-cron` (otomatis lewat workflow saat
  merge ke `main`) + terapkan migrasi.
- **Belum ada** tautan berhenti berlangganan: kampanye dibatasi untuk pengumuman
  layanan kepada pemegang akun.
- **Email Auth** (reset kata sandi, konfirmasi daftar) dirender Supabase Auth;
  agar memakai template baru dan terkirim lewat Resend, SMTP Auth harus
  menunjuk ke Resend (lihat `docs/EMAIL_SETUP.md`).

## v2.10.3 - 2026-12-10

### Admin CMS dirapikan + login desktop kembali hijau

- **Admin CMS:** sidebar putih dengan ikon garis satu warna (Lucide) menggantikan
  ikon ilustrasi berwarna; item aktif = tint hijau muda + teks hijau hutan.
  Header lebih ringkas (pencarian, status sinkron, notifikasi); chip email,
  tombol shortcut dan badge "BACKUP SELESAI" kapital dihapus/diredam.
  Label ALL-CAPS berjarak lebar dan font-black dijinakkan di seluruh area admin
  (`src/styles/admin-v4.css`). Kartu abu besar jadi kartu putih bergaris.
- **Command Center:** header kedua (logo "SP", badge peran, Keluar, chip nama)
  dihapus; hero jadi kartu putih dengan grafik hijau hutan; enam metrik dalam
  satu strip; pengalih workspace jadi kontrol segmen berlabel Indonesia.
- **Ikon:** `IconStyleProvider` (`components/shared/iconStyle.tsx`) — di admin
  `ModuleIcon`/`PathyNavIcon` merender ikon garis; Agent/Customer tetap ilustrasi;
  halaman Icon Manager tetap menampilkan ilustrasi.
- **Login desktop:** panel kiri kembali ke gradien hijau hutan logo (sebelumnya
  charcoal gelap); tombol Kembali tidak lagi menimpa panel.
- **Bug:** Pesanan Polis crash ("reading 'color'") bila ada status yang tidak
  dikenal — sekarang tampil sebagai label netral. Tombol pindah-aplikasi master
  admin tidak lagi menutupi akun di sidebar.
- **Docs:** `docs/EMAIL_SETUP.md` — email @myinsurepath.com gratis (Resend +
  Cloudflare Email Routing).

## v2.10.2 - 2026-12-10

### Login mobile satu halaman + login Insurer lewat email

- **Login mobile (Admin, Operator, Insurer, Agent, Customer):** satu layar
  tanpa scroll di 390×844, latar putih, logo, judul, form. Eyebrow, badge sesi,
  subjudul dan footer generik dihapus di mobile (tetap ada di desktop). Tombol
  hijau hutan #187038, teks kalimat biasa. Efek klik: ripple dari titik sentuh
  + tekan 0,97, mati bila `prefers-reduced-motion`.
- **Tombol Google** hanya tampil bila Google Sign-In sudah dikonfigurasi (tidak
  ada lagi pesan "belum dikonfigurasi" di layar login).
- **Insurer masuk dengan email terdaftar:** email kantor → kode 6 digit ke email
  → masuk. Token undangan lama tetap jalan (link `?token=` atau "Punya link
  undangan?", sekarang menerima link utuh). Gateway: `insurer_request_login_code`,
  `insurer_verify_login_code`; tabel baru `sp_insurer_login_codes`.
- **Audit keamanan:** token akses insurer tidak lagi disimpan sebagai teks biasa
  (hanya hash; migrasi mengosongkan kolom `token`), tidak lagi dikirim di notifikasi
  admin, dan tidak lagi ditampilkan di daftar token. `limit` daftar token dibatasi
  1–500. Panggilan gateway insurer punya timeout 15 dtk.

## v2.10.1 - 2026-12-10

### Admin, Operator, Insurer & website — SurePath Clear + perbaikan UX

- **Portal Admin/Operator/Insurer:** lapisan baru `src/styles/portal-clear.css`
  (dimuat setelah portal-modernization.css). Kanvas putih murni tanpa gradien
  hijau/mint, garis dan bayangan netral, teks charcoal, hijau logo (#187038)
  hanya untuk aksi. Sidebar admin putih dengan item aktif hijau hutan; hero
  admin dan kartu "Perlu keputusan" jadi kartu putih. Font Inter.
- **Website:** hijau neon `hsl(119 99% 46%)` diganti hijau daun logo `#8DC63F`
  di hero, nav, Blog, Kalkulator Premi, splash, dan layar error. Scrim hero
  dipertebal supaya teks putih dan nav terbaca di atas video terang.
- **Bug:** kartu admin menampilkan "RpNaN" saat stat kosong
  (`formatIDRCompact` kini aman untuk nilai non-angka); portal Insurer crash
  total bila respons dasbor kekurangan field (`normalizeInsurerDashboard`);
  email di header admin tidak lagi dikapitalkan; label sinkron "8d/5m" kini
  "8 detik/5 menit lalu" (dulu terbaca 8 hari/5 bulan); `${GREEN}22` di Blog
  dan Kalkulator menghasilkan CSS tidak valid — kini hex.

**SEO PageSpeed 45:** penyebabnya bukan kode. Cloudflare di depan
myinsurepath.com menyajikan halaman verifikasi (403, `noindex,nofollow`,
meta refresh) ke Lighthouse dan ke pengunjung. Perlu diubah di dashboard
Cloudflare.

## v2.10.0 - 2026-12-10

### SurePath Clear — design system v3 (Agent app + Pathy)

Arahan owner: logo tetap, aplikasi tidak biru, latar putih tanpa nuansa
hijau, warna diambil dari logo. Spesifikasi: `docs/DESIGN_SYSTEM.md`,
token: `src/styles/sp-clear.css`, Tailwind `brand-*` (50–900, berbasis
variabel CSS). Desain v1 diarsipkan di `docs/DESIGN_SYSTEM_v1_2026-06.md`.

- **Warna:** hijau hutan `#187038` (tombol utama, aksen), hijau daun `#7DB843`
  (sorotan), charcoal netral; kanvas putih; tint hijau hanya di elemen kecil.
- **Agent app:** kanopi OVO, aurora, ubin multi-warna, dan shimmer dihapus.
  Beranda baru: kartu saldo + komisi, empat pintasan bundar, kartu Pathy,
  rel produk, dua ubin kinerja, kisi fitur monokrom. Dock pill kaca dengan
  kapsul aktif hijau. 27 layar dalam diselaraskan ke brand/netral/status.
  Font Agent app kini Inter saja.
- **Pathy:** orb "Leaf" (hijau logo) menggantikan maskot di header/launcher;
  layar pembuka **PathyInsights**: briefing/ringkasan dari data sendiri (3
  angka, "Perlu perhatian" dengan aksi sekali ketuk, 4 kartu aksi) sehingga
  tidak perlu mengetik untuk mulai. Jawaban Pathy tanpa gelembung, composer
  pill kaca, chip cepat muncul setelah percakapan dimulai. Briefing harian
  dan cek perpanjangan nasabah pindah dari pesan chat ke PathyInsights.
- **Polling:** notifikasi agen/B2B dan daftar B2B tidak lagi polling saat tab
  di latar belakang; menyusul saat tab tampil lagi.
- B2B: ubin "Radar perpanjangan" di Kalender Armada keluar dari indigo.

## v2.9.32 - 2026-12-09

### Sepuluh pola navigasi seluler — Agent app & B2B app (<lg)

Shared primitives di `components/shared/nav/` (`gestures.ts`, `hooks.ts`,
`components.tsx`) + `src/styles/nav-patterns.css`, dipakai oleh dock agen
(`components/agent/ui/shell.tsx`) dan tab bar B2B baru
(`components/b2b/dashboard/mobileNav.tsx`). Desktop B2B tetap memakai sidebar.

1. **Mengecil saat scroll** — rail atas agen terlipat, dock/tab bar jadi pil ikon; topbar B2B 64→52px (hanya <lg).
2. **Pil mengambang** — dock agen dan tab bar B2B (Dashboard · Riwayat · Buat · Bayar · Lainnya).
3. **Tumbuh jadi menu** — geser ke atas / tombol "Semua fitur" / "Lainnya" membuka semua tujuan.
4. **Geser antar tab** — Beranda ⇄ Polis ⇄ Dompet ⇄ Profil; Dashboard ⇄ Riwayat ⇄ Bayar.
5. **Ikon beranimasi** saat aktif.
6. **Pencarian di bawah** sheet menu (B2B juga ke palet ⌘K).
7. **Drawer push-over** — menu akun agen, navigasi B2B.
8. **Tahan untuk pintasan** — tahan / klik kanan / ↑ / Shift+F10.
9. **Judul runtuh** — judul agen mengecil; judul topbar B2B muncul setelah h1 halaman lewat.
10. **Geser kembali di mana saja** pada layar turunan.

**Pengaman:** swipe hanya sentuh/pena, tidak pernah dimulai di input,
dialog, area scroll horizontal, atau saat modal (`aria-modal`) terbuka;
layar berisi form dikecualikan (agen: Buat, Tarik Dana, Profil; B2B: alur
pembuatan, Profil, WA CRM). Sheet menu memindahkan & mengunci fokus.
Tes: `services/__tests__/navPatterns.test.tsx` (23).

### Juga dirilis sejak v2.9.30 (PR #438–#441)

- B2B: pemilihan perusahaan asuransi di wizard pengajuan; draft server-side mengikuti suntingan pengguna.
- Kartu profil glassmorphism menggantikan avatar gradien.
- Indigo dipensiunkan dari B2B Portal, dashboard, dan agent app — kembali ke hijau SurePath.

## v2.9.30 - 2026-11-21

### Stop leaking `error.message` to the browser — 201 call sites

Backlog item dari audit keamanan: 111+ tempat di data-gateway yang
mengembalikan `error.message` mentah dari Supabase/PostgREST/thrown
Error ke klien. Pesan Postgres membocorkan nama tabel ("relation
'sp_policy_orders' does not exist"), nama constraint ("duplicate key
value violates unique constraint 'uq_sp_users_email'"), nama kolom,
dan potongan SQL — berguna untuk penyerang yang memetakan skema, tak
berguna bagi pengguna sah.

**Modul baru** `supabase/functions/_shared/errorMap.ts`:
- `safeError(err, defaultStatus?)` — map any thrown value / Supabase
  error → `{ body: { error, code }, status }`.
- Postgres SQLSTATE mapping: `23505` → `CONFLICT`+409,
  `23503/23502/23514` → `VALIDATION_FAILED`+400, `42xxx` →
  `INTERNAL_ERROR`+500 (syntax/permission adalah bug kita),
  `PGRST116` → `NOT_FOUND`+404, `53xxx` → `UPSTREAM_ERROR`+502.
- `scrub()` menghapus pola Postgres paling umum: nama `sp_*`, string
  "relation X does not exist", "duplicate key value", "null value in
  column X", "violates foreign key constraint", "violates check
  constraint".
- Pesan > 220 char otomatis diganti "Terjadi kesalahan pada server."
  (biasanya SQL lengkap + hint + detail — tidak ada manusia yang mau
  membacanya).

**Response shape baru** di setiap action:
```json
{ "error": "<pesan aman pendek>", "code": "VALIDATION_FAILED" }
```

Field `code` adalah mesin-readable stabil. Klien UI bisa `switch`
di-atasnya untuk memutuskan tone (destructive vs recoverable) tanpa
mem-parse pesan `error` yang bisa berubah.

**Migrasi** via `scripts/apply-error-codes.mjs`:
- 20 file action tersentuh
- 178 call site pola `return json({ error: error.message }, N)` diganti
- 23 call site pola `return err(error.message, N)` diganti
- 20 import `safeError` ditambahkan
- Script idempoten; aman dijalankan ulang

**Backward compatibility**:
- `GatewayResponse.code?: string` ditambah di `services/db.ts` (optional)
- Klien existing yang hanya baca `response.error` tetap bekerja
- Field baru hanya menambah, tidak mengubah struktur yang ada

**Server-side logs** tetap mencatat raw `err.message` via
`recordActivity` di `index.ts` dengan `request_id` — dukungan teknis
dapat menelusuri penyebab asli dari error chip pengguna.

### Butuh deploy edge function

```
supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
```

Atau: workflow `.github/workflows/deploy-edge-functions.yml` otomatis
deploy setelah merge ke main (secrets sudah ter-set per v2.9.29 run).

## v2.9.29 - 2026-11-21

### Audit keamanan 27-item + file upload guard

Audit lengkap 27-item (SECURITY-PROMPT.md) selesai; laporan penuh ada di
`docs/SECURITY.md`. Ringkasan: **20 dari 27 item sudah terpenuhi**
sebelum audit ini (data-gateway + deny-all RLS + trust gates + CSP + HSTS
+ parameterized queries + server-side price recompute). Lima gap ditutup
atau didokumentasikan di PR ini.

**Fix konkret — upload guard** (`#18 Upload limits`)
- Modul baru `services/uploadGuard.ts` dengan `validateUpload(file, rule)`
  dan preset `UPLOAD_RULES` (`avatar` 2 MB, `ktp` 5 MB, `claimPhoto` 8 MB,
  `siteLogo` 1 MB, `policyDocument` 10 MB, `bulkImportExcel` 15 MB).
- Dipakai di `components/agent/AgentProfile.tsx` untuk `handleAvatarChange`
  + `handleKtpChange`. `components/ClaimManager.tsx` sudah punya guard
  12 MB inline — dibiarkan.
- Mencegah unggahan 50 MB (default Supabase Storage) membanjiri bucket
  dari path yang `accept="image/*"` tidak proteksi.

**Dokumentasi — `docs/SECURITY.md`**
- Tabel 27 item dengan citation file:line untuk setiap klaim.
- Catatan jujur: `'unsafe-inline'` + `'unsafe-eval'` pada CSP script-src
  menurunkan XSS defense; migrasi ke nonce-based CSP adalah PR terpisah.
- Catatan jujur: `npm audit` punya 3 moderate advisory di transitif
  `workbox-build → glob@9` (`GHSA-3g3m-2fjr-6pw4`); fix memerlukan
  breaking upgrade `vite-plugin-pwa` — bukan scope PR ini.

### Tindakan user yang tidak bisa dari PR

- Repo masih publik (`.memory/CONTEXT.md` backlog). Keputusan owner.
- Rotasi kunci Supabase/Xendit/Resend (hygiene tahunan). Audit `Vault`.
- `npm audit fix --force` untuk upgrade `vite-plugin-pwa` yang breaking.

## v2.9.28 - 2026-11-21

### Google sign-in — alur disederhanakan (Proposal #1 + #2)

Audit alur login/daftar Google sebelumnya menemukan dua gesekan utama:
pop-up One Tap yang bisa cooldown diam-diam, dan form role+HP pasca-OAuth
yang memutus janji "sekali klik masuk". Dua perbaikan di PR ini.

**Proposal #2 — hapus One Tap, pakai tombol Google resmi inline**
- `services/googleAuth.ts` mendapat API baru `initializeGoogleButton(container, handlers, options)`:
  loads GIS script → inisialisasi dengan nonce → `google.accounts.id.renderButton`
  langsung di container kita. Tanpa `prompt()`, tanpa overlay fallback.
- `components/AuthGate.tsx` dan `components/admin/AdminLogin.tsx` sekarang
  merender tombol Google resmi via `<div ref>` + `useEffect`. Replika SVG
  4-warna + handler onClick + handler `handleGoogleSignIn` yang memanggil
  `signInWithGoogleIdToken()` semuanya dihapus.
- Hasil UX: pengguna klik tombol **langsung** → GIS membuka pemilih akun
  Google → callback → Supabase session. Tidak ada cooldown "tombol mati"
  pada klik kedua.
- `signInWithGoogleIdToken()` lama dipertahankan di service untuk jalur
  mobile Capacitor legacy yang mungkin butuh prompt. Tidak ada pemanggil
  di kode web.

**Proposal #1 — role picker lebih lembut**
- `components/AuthGate.tsx`: `intendedRoleOf()` sekarang mempertimbangkan
  prop `intendedRole` (berasal dari URL `/custapp`/`/agapps`) sebagai
  fallback saat `user.user_metadata.role` kosong. Dulu pengguna Google
  yang masuk via `/custapp` selalu diminta memilih role pasca-OAuth
  karena Google tidak membawa `role` di user_metadata — sekarang URL
  dihormati dan role picker dilewati.
- `components/RoleSelectionScreen.tsx`: nomor HP sekarang **opsional**.
  Google OAuth sudah memverifikasi email, dan layar klaim/beli polis
  yang benar-benar butuh HP akan memintanya saat itu juga. Label field
  diperjelas: "Nomor HP (opsional — bisa ditambahkan nanti)". Field
  perusahaan untuk B2B tetap wajib.

### Blast radius

- `services/googleAuth.ts` — tambah `initializeGoogleButton`, pertahankan
  `signInWithGoogleIdToken` untuk kompatibilitas. +97 LOC.
- `components/AuthGate.tsx` — ganti SVG onClick ke `<div ref>` + effect;
  `intendedRoleOf` + URL fallback; hapus handler mati. Net ~-10 LOC.
- `components/admin/AdminLogin.tsx` — pola sama. Net ~-20 LOC.
- `components/RoleSelectionScreen.tsx` — HP opsional, 1 label berubah.

**Tidak butuh deploy edge function.** Pure client; handler OAuth Supabase
tidak disentuh.

### Catatan trade-off yang jujur

- Tombol resmi Google adalah iframe GIS — kita kehilangan kontrol penuh
  hover/press state yang sebelumnya dikendalikan via Tailwind. Lebarnya
  dibatasi [200..400]px dan tinggi "large" ≈ 40px. Container kita
  memberinya `h-12` + flex center sehingga sejajar dengan tombol submit.
- Branding: tombol resmi mengikuti pedoman Google secara ketat (bebas
  review audit). Trade-off visual harmony vs reliability — kami pilih
  reliability.
- One Tap kebagusan "magic login" untuk returning Google users hilang.
  Mitigasi: Supabase session cookie tetap persist, jadi returning user
  sudah signed-in dan tidak melihat halaman login sama sekali.

## v2.9.27 - 2026-11-21

### Gateway B2B — perbaikan dari audit production-readiness

Audit backend-design pada tiga aksi gateway baru/perubahan di PR #407
menemukan tiga risiko sebelum deploy. Semua diperbaiki di aksi yang sama:

**Fix #1 — `b2b_my_payments` paginasi eksplisit**
- Sebelumnya `.limit(500)` keras tanpa `offset`. Klien dengan >500
  pembayaran kehilangan baris lama secara diam-diam.
- Sekarang `limit` dijepit `[1..200]` (default 100), `offset ≥ 0`. Klien
  mendeteksi halaman terakhir via `rows.length < limit` (pola yang sama
  dengan `b2b_my_activity_log`).
- Service wrapper `getMyB2BPayments({ limit, offset })` di
  `services/b2bBulk.ts` diekspos dengan optional args; signature lama
  masih kompatibel karena kedua param optional.
- UI `B2BPayments.tsx` menambahkan tombol "Muat lebih lama" di akhir daftar,
  default fetch 100 baris per halaman, tombol muat ulang reset ke halaman 0.

**Fix #2 — chunk Promise.all signed-URL ≤ 25 paralel**
- `b2b_bulk_list_batches` dengan `include_master_policy_url=true`
  sebelumnya memicu satu panggilan Supabase Storage `createSignedUrl` per
  batch dalam satu `Promise.all` — fan-out tak terbatas.
- Klien dengan ratusan batch ISSUED membuka ratusan koneksi Storage dari
  satu request edge function, menguras budget koneksi fungsi.
- Sekarang dieksekusi dalam gelombang 25 paralel: ratusan baris tetap
  cepat (latensi ~ latensi satu panggilan), tetapi tidak meledakkan pool.

**Fix #3 — cap IN-list di `b2b_my_payments` ke 500 terbaru**
- `.or('batch_id.in.(uuid,uuid,…)')` pada klien dengan ribuan batch bisa
  melewati batas panjang URL PostgREST (~8 KB), menghasilkan HTTP 414
  atau respon terpotong secara diam-diam.
- UUID aman secara injeksi (hanya hex + dash), tetapi panjang total URL
  tidak. Owner-lookup sekarang `ORDER BY created_at DESC LIMIT 500` baik
  untuk `sp_b2b_batches` maupun `sp_policy_orders`.
- Indeks yang dipakai: `idx_sp_b2b_batches_client` (`client_id`,
  `created_at DESC`) sudah ada; `idx_sp_policy_orders_client` ada untuk
  WHERE, ORDER BY melakukan sort di memory pada max 500 baris — biaya
  dapat diabaikan.

### Blast radius

- `supabase/functions/data-gateway/actions/b2bBulk.ts` — fix #1, #2, #3.
- `services/b2bBulk.ts` — ekspos `limit`/`offset` pada `getMyB2BPayments`.
- `components/b2b/B2BPayments.tsx` — paginasi UI.
- **Tidak ada perubahan skema.** Backward-compatible: pemanggil `b2b_my_payments`
  tanpa `limit` masih mendapat default 100 (bukan 500 — penurunan silent,
  tapi menghindari truncation diam adalah tujuan utama).

### ⚠️ Butuh deploy edge function

Perubahan di `supabase/functions/` tidak otomatis masuk produksi:
```
supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
```

Catatan versi: v2.9.26 adalah polish tombol Google admin login (PR #408,
belum di-merge). Nomor 2.9.27 di PR ini dipilih agar tidak bertabrakan
dengan penomoran PR tersebut. Setelah kedua PR merge, versi final di
`main` akan 2.9.27 (karena 2.9.27 > 2.9.26 dan `src/version.ts` pakai
nilai paling akhir).
## v2.9.26 - 2026-11-20

### Admin login — Google sign-in disamakan dengan pola AuthGate

Audit cross-portal menemukan hanya dua layar yang punya login Google:
`components/AuthGate.tsx` (customer + agent) dan
`components/admin/AdminLogin.tsx`. B2B pakai email/password; operator
masuk via admin; insurer pakai bearer token (bukan Supabase Auth).

AuthGate adalah yang lebih baik di enam dimensi. Admin diselaraskan ke
pola yang sama:

- **Logo Google resmi 4-warna** (SVG inline) menggantikan huruf "G" yang
  melanggar pedoman identitas Google — teks substitusi tidak boleh
  dipakai untuk tombol OAuth Google yang menghadap pengguna.
- **Tinggi tombol tetap `h-12`** (48px) untuk target sentuh yang
  konsisten dan selaras dengan tombol submit utama.
- **Sudut `rounded-2xl`** (kontinu) menggantikan `rounded-xl` — selaras
  dengan tombol submit utama yang juga di-bump ke `rounded-2xl`.
- **Umpan balik tekan `active:scale-[0.98]`** menggantikan tanpa umpan
  balik apa-apa — sama dengan pola AuthGate.
- **Transisi border saat hover** ke `emerald-500/30` — juga pola AuthGate.
- **Label separator diperjelas** dari "ATAU" generik menjadi
  "ATAU LANJUTKAN DENGAN" — orientasi bagi pengguna admin.

Tombol primary submit dibump `py-3.5` → `h-12` + `rounded-xl` →
`rounded-2xl` agar kedua tombol satu bentuk visual. Warna gradient
hijau→oranye admin dipertahankan — itu identitas CMS admin.

**Blast radius**: hanya `components/admin/AdminLogin.tsx`. Tidak ada
perubahan handler Google OAuth itu sendiri — `handleGoogleLogin`,
`signInWithGoogleIdToken`, dan jalur validasi role tetap sama persis.
Hanya styling tombol yang berubah.

## v2.9.25 - 2026-11-20

### Portal B2B — fitur baru dari roadmap (#5 & #2)

**Roadmap #5 — B2BAnalytics** (`components/b2b/B2BAnalytics.tsx`)
- Layar baru "Analitik" di sidebar portal B2B grup "Pantau".
- Semua perhitungan client-side dari props `submissions`/`quotes`/`bulkBatches`
  yang sudah dimuat `B2BPortal.loadData()` — tidak menambah gateway call baru.
- 4 KPI: Premi Lunas YTD, Open Exposure, Rata-rata per Batch, Pertumbuhan MoM.
- 12-month premium trend chart — SVG inline bar chart dengan gradient
  indigo, tanpa chart library.
- 3 breakdown panel: Bauran Produk, Penanggung Teratas, Status Batch —
  horizontal bar reusable dengan tone semantik.
- Portfolio summary footer: Total unit, Semua pengajuan, Semua batch,
  Penawaran aktif.
- Berfungsi identik untuk klien dan Master Admin (master melihat agregat
  semua klien).

**Roadmap #2 — B2BDocuments** (`components/b2b/B2BDocuments.tsx`)
- Layar baru "Dokumen" di sidebar portal B2B grup "Pantau".
- Pusat dokumen resmi klien: polis induk batch massal yang sudah terbit,
  masing-masing dengan tombol unduh langsung (signed URL 5 menit dari
  bucket privat `b2b-documents`).
- Search + filter "Hanya yang terbit" default aktif.
- Tiap kartu: nomor batch (mono), status chip, company name, item count,
  total amount, lalu panel polis induk (nomor polis + insurer + tanggal
  terbit + tombol Download).
- Deteksi URL legacy (format `http://`) → ditampilkan chip "Lama" dengan
  tooltip minta ke SurePath.

**Gateway (opt-in extension):**
- `b2b_bulk_list_batches` menerima parameter baru `include_master_policy_url`.
  Default behavior tidak berubah (backward-compatible). Bila `true`, server
  menandatangani `master_policy_document_url` di bucket privat untuk setiap
  batch ISSUED dan mengembalikannya sebagai `master_policy_signed_url`.
  Menghindari N+1 panggilan dari layar Dokumen.

**Service helper:**
- `getMyB2BBatchesWithDocuments()` di `services/b2bBulk.ts` memanggil
  gateway dengan flag di atas. Type: `SpB2BBatchWithSignedUrl`.

**⚠️ Butuh deploy edge function** (sama seperti v2.9.23 + v2.9.24).

### Progress roadmap

Sudah dibangun: **#3** (Payment history), **#5** (Analytics), **#2**
(Documents center), **#10** (Audit log mandiri).

Belum: **#1** Klaim, **#4** Team/PIC (perlu schema), **#6** Notification prefs
(perlu schema), **#7** Endorsement (perlu schema), **#8** COI generator
(perlu PDF lib), **#9** Pengingat perpanjangan (perlu FCM cron).

## v2.9.24 - 2026-11-20

### Portal B2B — fitur baru dari roadmap (#3 & #10)

**Roadmap #10 — Audit Log mandiri klien B2B** (`B2BAuditLog.tsx`)
- Layar baru pada sidebar portal B2B grup "Pantau": "Riwayat Aktivitas".
- Klien B2B melihat seluruh aktivitas akunnya (impor massal, invoice, bayar,
  polis induk terbit, unduhan file sumber) dengan stempel waktu dan aktor.
- Aktor di-mask: `B2B_CLIENT → "Anda"`, `ADMIN/MASTER_ADMIN → "Tim SurePath"`,
  `INSURER → "Asuransi"` — melindungi privasi operator internal.
- Paginasi 50 baris per load, maksimum 200 per request gateway.
- Tone chip per aktor (info/accent/warn/neutral) + ikon kontekstual per aksi.

**Roadmap #3 — Riwayat Pembayaran B2B** (`B2BPayments.tsx`)
- Layar baru pada sidebar portal B2B grup "Pantau": "Pembayaran".
- Satu pintu untuk semua invoice: batch massal (`sp_payments.batch_id`) dan
  polis individual (`sp_payments.order_id`). Pill `Batch`/`Polis` memisahkan.
- KPI strip: Total Lunas, Menunggu, Jumlah Transaksi, Bulan Ini.
- Filter: Semua / Lunas / Menunggu / Lainnya.
- Aksi per baris: "Bayar sekarang" (jalur Xendit) bila PENDING, "Lihat
  invoice" selalu bila `invoice_url` ada.
- Data diperkaya server-side dengan `_title` + `_subtitle` untuk judul yang
  dapat dibaca manusia tanpa N+1 request klien.

**Gateway actions baru** (`supabase/functions/data-gateway/actions/b2bBulk.ts`):
- `b2b_my_activity_log` — role-gated B2B_CLIENT, filter `client_id` otomatis
  dari JWT, maks 200 baris per halaman, terbaru dulu.
- `b2b_my_payments` — role-gated B2B_CLIENT, JOIN implisit dengan
  `sp_b2b_batches` dan `sp_policy_orders` milik caller, maks 500 entri.

**⚠️ Butuh deploy edge function** (sama seperti v2.9.23):
```
supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
```

### Catatan deploy

Data-gateway v2.9.23 (perbaikan simpan profil B2B) **masih belum di-deploy
di produksi**. Deploy edge function manual di pihak user (bukan via sesi ini)
karena payload 1.8 MB (sebagian besar `data/workshopPartners.ts` ~1.1 MB)
melebihi batas tool-call inline MCP. Dua opsi:
- **A (direkomendasikan)**: Aktifkan auto-deploy workflow
  (`.github/workflows/deploy-edge-functions.yml`) dengan menambah dua
  repo secret di GitHub: `SUPABASE_ACCESS_TOKEN` dan
  `SUPABASE_PROJECT_REF=uyjgeteelnswphyzkjwi`. Setelah itu push ke `main`
  otomatis deploy.
- **B**: Deploy manual dari laptop:
  `supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi`.

## v2.9.23 - 2026-11-20

### Perbaikan: profil B2B tidak tersimpan

- **Akar masalah**: `services/users.ts` → `updateB2BProfile` menulis langsung
  ke `sp_users` dari browser. Tabel ini bermode **deny-all RLS** (dilindungi
  data-gateway), sehingga setiap `UPDATE` ditolak tanpa UI yang jelas.
  Toast error memang muncul, tetapi pesan "gagal, coba lagi" membuat user
  mengira ini masalah koneksi — padahal arsitekturnya memang tidak
  memperbolehkan jalur itu.
- **Perbaikan**:
  - `services/users.ts` — `updateB2BProfile` sekarang memanggil aksi
    gateway `update_my_profile` (identitas caller diverifikasi server-side
    dari JWT). `clientId` tidak lagi diperlukan tetapi parameter dipertahankan
    untuk kompatibilitas pemanggil lama.
  - `supabase/functions/data-gateway/actions/users.ts`:
    - `update_my_profile` SAFE list diperluas: `company_name`,
      `company_reg_no`, `company_industry` — khusus role `B2B_CLIENT`
      (agen individual tidak dapat memasukkan field ini).
    - `get_user_profile` SELECT list diperluas: `address`,
      `company_name`, `company_reg_no`, `company_industry`,
      `profile_photo_url` — supaya form B2B melihat data tersimpan.
- **⚠️ Butuh deploy edge function** — perubahan di `supabase/functions/`
  tidak otomatis masuk produksi:
  ```
  supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
  ```

### Admin dashboard — tab Overview B2B baru

- Tab default B2B Admin sekarang **Overview**, bukan langsung daftar
  submissions. Layout strategic:
  - **KPI strip** 6 kartu: Perlu Review, Open Quotes, Await Payment,
    Await Issuance, Life Pending, Premi YTD. Semua mengklik → deep-link
    ke tab terkait.
  - **Baris statistik sekunder** 4 kartu: Klien Korporat (unique with
    activity), Unit Armada (total batch item_count), Submission Diterima,
    Asuransi Aktif.
  - **Action-required panel** amber, hanya muncul bila ada
    `needsAttention > 0` — dipecah per kategori dengan tombol deep-link.
  - **Quick navigation** 5 shortcut (Pengguna, Submissions, Bulk,
    Life, Aktivitas).
- Dibangun dari data yang sudah dimuat `load()` di `B2BAdminView` — tidak
  menambah panggilan jaringan baru. Memakai primitif `AdminKpiCard`
  dari `components/admin/adminUI.tsx`.
- Tab sekarang: **Overview** · B2B Submissions · Bulk Batches · Life
  Applications · Pengguna Korporat · Aktivitas.

### Peta jalan portal B2B — fitur yang disarankan ditambahkan

Agar portal B2B lengkap end-to-end, berikutnya dipertimbangkan (PR
terpisah, tidak masuk rilis ini):

1. **Klaim** — klien B2B tidak dapat mengajukan/memantau klaim via portal.
   Tabel `sp_claims` sudah ada; butuh UI B2B + aksi gateway baru.
2. **Pusat dokumen** — semua polis, polis induk, sertifikat COI dalam
   satu tampilan terfilter + unduh. Konsolidasi akses `sp_documents`.
3. **Riwayat pembayaran & tanda terima** — statement bulanan, unduh
   kuitansi per invoice. Data sudah ada di `sp_payments`.
4. **Manajemen tim/PIC** — beberapa PIC di bawah satu akun B2B dengan
   peran (viewer/operator/approver). Saat ini satu akun = satu PIC.
5. **Analitik belanja** — tren premi bulanan, loss ratio, perbandingan
   penanggung. Chart line + kartu ringkasan.
6. **Preferensi notifikasi** — kontrol email/SMS per jenis kejadian.
7. **Endorsement request** — tambah/hapus unit, ubah coverage pada polis
   aktif. Pasangan dari `sp_endorsements` admin yang sudah ada.
8. **Request COI on-demand** — sertifikat asuransi untuk vendor/klien
   akhir, PDF generator. Butuh template + aksi gateway.
9. **Notifikasi perpanjangan** — pengingat otomatis N hari sebelum habis
   (sudah ada mesin retensi; perlu kanal push via FCM yang sudah
   terpasang untuk agen).
10. **Audit log mandiri** — klien B2B melihat aktivitas akunnya sendiri
    (`sp_b2b_activity_log` sudah ada, dipakai admin — perlu view klien).

## v2.9.22 - 2026-11-20

### Portal B2B — anti-slop + migrasi B2BFleetCalendar ke kit B2B

- **B2BDashboard hero** dibersihkan: pola SVG kontur topografi (data-URL ~1KB)
  dan satu radial blur slate dihapus. Tersisa pearl gradient teduh + satu
  radial indigo halus di kanan-atas — menegaskan aksen brand B2B tanpa visual
  noise. Tidak mengubah layout, props, atau dark mode.
- **B2BFleetCalendar** dimigrasi penuh ke `b2b/dashboard/ui.tsx`:
  - 3 kartu KPI tangan → `B2BKpi` (tabular-nums otomatis, count-up, ikon,
    tone semantik `success`/`warn`/`spark`)
  - Kartu CSV export, loading, empty state → `B2BGlass`
  - Tombol CSV → `B2BButton variant="primary" icon={Download}`
  - Badge tier → `B2BPill` dengan tone peta `HEALTHY→success`, `SOON/CRITICAL→warn`,
    `EXPIRED→danger` (hilangkan warna inline tier)
  - Nomor polis pakai JetBrains Mono inline + `b2b-stagger` animasi
  - 19 pemakaian `ds-*` → 0

### Status admin + B2B secara keseluruhan

- Admin CMS (`components/admin/adminUI.tsx`) sudah pakai sistem token
  `ds-*` yang konsisten dengan `AdminKpiCard`, `AdminStatusBadge`,
  `AdminEmptyState`, `AdminErrorBanner`, `AdminPageHeader`, `AdminSectionCard`
  — tidak butuh Kaca Pagi (bukan aplikasi mobile konsumen).
- Portal B2B (`components/b2b/dashboard/ui.tsx`) sudah pakai kit B2B
  mandiri (indigo-primary, glass, Sora). Setelah PR ini hanya
  `B2BUnitOrder.tsx` (wizard panjang) dan `B2BBulkImport.tsx` yang masih
  banyak `ds-*` — ditinggalkan ke PR terpisah karena blast radius besar.

## v2.9.21 - 2026-11-20

### Desain ulang layar dalam portal agen — Kaca Pagi kit

- **AgentWallet**, **AgentCommission**, **AgentProfile** dimigrasi penuh ke
  sistem desain Kaca Pagi (`src/styles/agent-glass.css` + `components/agent/ui/kit.tsx`).
- Semua nilai uang menggunakan `fontVariantNumeric: 'tabular-nums'` agar
  kolom angka sejajar.
- Dekorasi anti-slop dihapus: `AgentArtKeyframes`, `SpotWallet` (ilustrasi
  bundaran dekoratif), dan gradien radial blob di hero komisi.
- Tab bar tiap layar diganti pill berbasis `var(--ag-surface2)` / `var(--ag-green)`.
- Baris navigasi profil menggunakan pola `ag-row ag-press` + `ag-tile` + `AgIcon`.
- Status dokumen dan status tarik dana menggunakan `AgChip` dengan tone semantik
  (`green` / `spark` / `danger` / `mute`).
- Semua state kosong menggunakan `AgEmpty` dari kit (bukan `AgentEmpty` dari AgentArt).

## v2.9.20 - 2026-11-19

### Perbaikan approval mitra tidak tersimpan

- Tombol Approve/Revoke di **Manajemen Mitra** memanggil `admin_verify_agent`
  (jalur diaudit), bukan lagi `admin_update_user` dengan field `verified`.
  Gateway sengaja membuang `verified` dari `admin_update_user` sejak v1.44.0,
  sehingga setiap persetujuan ditolak senyap dan mitra kembali ke
  "Pending Approval" setelah daftar dimuat ulang.
- UI tidak lagi mengubah status secara optimistis saat aksi gagal: muncul
  notifikasi error lalu daftar dimuat ulang dari gateway. Saat berhasil, daftar
  juga dimuat ulang agar `trust_score` dan `allowed_apps` ikut segar.
- Tidak ada perubahan edge function, migrasi, RLS, atau kontrak API publik.
  Perbaikan ini hanya menyentuh pemanggil gateway di frontend.

## v2.9.19 - 2026-11-19

### Direktori bengkel rekanan di CMS admin dan portal B2B

- Menu "Direktori Bengkel" baru di CMS admin (grup Mitra) dan "Direktori
  Bengkel" di sidebar portal B2B. Keduanya memakai satu komponen dan satu aksi
  gateway yang sama.
- Data 1.982 bengkel berasal dari lima lampiran resmi: ZURICH (497), OONA
  (692), Intra Asia (108), MAG Authorized (353), MAG Umum (332). MAG Authorized
  dan MAG Umum sengaja tetap dua kumpulan terpisah; ZURICH sheet AG/Truck
  masuk kategori "Lainnya".
- Tabel bisa difilter per asuransi dan kategori (Authorized/Umum/Lainnya),
  dicari, serta diurutkan berdasarkan kota, provinsi, brand, kategori, nama,
  dan asuransi. Jumlah pada chip kategori dihitung per asuransi yang dipilih.
- Dataset hidup sebagai modul statis di `data-gateway/data/workshopPartners.ts`,
  BUKAN aset bundle frontend dan BUKAN tabel/RLS baru. Akses hanya lewat aksi
  `list_workshop_partners` dengan allowlist peran eksplisit
  (MASTER_ADMIN/ADMIN/INSURANCE_ADMIN/B2B_CLIENT), validasi parameter, dan rate
  limit. `caller.isAdmin` tidak dipakai sebagai gerbang.
- Perubahan edge function: wajib deploy ulang `data-gateway` dan verifikasi
  status `ACTIVE` + health check setelah merge.

## v2.9.18 - 2026-11-19

### Satu pintu email (Resend) + jalur berkas Cloudflare R2

- Lima pemanggil `api.resend.com` yang tersebar (`send-insurer-email`,
  `daily-report`, `insurer-reminder-cron`, `agent_pin` reset, link review
  insurer) kini memakai `supabase/functions/_shared/email.ts`. Kontraknya:
  timeout 10 detik, `Idempotency-Key`, `escapeHtml`, `EmailError` dengan status
  asli, dan log yang tidak pernah memuat penerima/subjek/isi. Detail body
  Resend juga tidak lagi dicatat karena pada error validasi ia bisa memuat
  alamat penerima.
- `send-insurer-email` tidak lagi mengembalikan teks error penyedia ke klien
  (502 generik). Pengirim bisa diatur lewat `RESEND_FROM` tanpa ubah kode.
- Berkas dan gambar bisa disimpan ke Cloudflare R2 lewat tiga aksi gateway:
  `r2_upload_url` (izin PUT 15 menit), `r2_confirm_upload` (registrasi ke
  `sp_documents` dengan `bucket = 'r2'`), dan `r2_download_url` (izin GET 5
  menit). Byte tidak melewati edge function.
- Kunci objek dibuat server (`policy_order|claim|agent/<id>/<DOC>/<uuid>.<ext>`),
  sehingga tidak ada traversal dan tidak ada penimpaan. Otorisasi per entitas,
  allowlist MIME, batas 10 MB, dan rate limit per pengguna.
- Unduhan dipaksa `response-content-disposition: attachment` yang ikut
  ditandatangani, jadi berkas HTML/SVG yang diselundupkan tidak pernah dirender
  inline di domain penyimpanan. Setiap unduhan dicatat ke
  `sp_insurer_activity_log.details` beserta `key` objek.
- Tanda tangan SigV4 diverifikasi silang dengan botocore 1.44.6 dan dikunci
  sebagai known-answer test (`services/__tests__/emailR2Integration.test.ts`).
- Identitas pengirim dipisah per alur: `security@` untuk reset PIN,
  `policies@` untuk review/reminder insurer, `notifications@` untuk digest
  admin, `noreply@` sebagai fallback. Semua bisa ditimpa lewat
  `RESEND_FROM_<ALUR>` atau `RESEND_FROM` tanpa mengubah kode.
- Enam template email Auth Supabase (konfirmasi, reset kata sandi, login OTP,
  perubahan email, undangan, verifikasi ulang) kini hidup di
  `supabase/templates/email/`. Hijau `#059669`, tanpa gradient, tanpa gambar
  eksternal, tabel + inline CSS, lebar 560 px. Variabel wajib
  (`{{ .ConfirmationURL }}`, `{{ .Token }}`) dijaga
  `scripts/check-email-templates.mjs` yang ikut berjalan di `npm run lint`.
- Workflow **Apply email templates (Supabase Auth)** menerapkan template satu per
  satu lewat Management API. Default `dry_run=true`; menerapkan ke produksi
  menuntut `dry_run=false` **dan** `confirm_production=APPLY`. SMTP dan Site URL
  tidak disentuh.
- Pratinjau keenam template: `surepath-proposals/email-preview.html`.
- Semua email transaksional kini memakai satu tata letak
  (`supabase/functions/_shared/emailLayout.ts`): kartu putih 560 px, hijau
  `#059669`, tanpa gradient/gambar/script. Empat gaya lama (header hijau tua,
  ungu, tanpa header, tanpa kartu) hilang; review insurer, reminder, digest
  admin, dan reset PIN ikut memakainya.
- **Welcome email** baru: aksi `send_welcome_email`, dipanggil sekali setelah
  login berhasil untuk `CUSTOMER`/`AGENT`. Idempoten lewat
  `sp_activity_log` (baris `OK` memblokir kiriman berikutnya) plus
  `Idempotency-Key` Resend; kegagalan tercatat `ERROR` sehingga dicoba lagi di
  login berikutnya. Tanpa migrasi baru.

- Workflow baru **Setup Resend domain + mailer** (dispatch-only): membuat domain
  di Resend, menulis DKIM/SPF ke Cloudflare bila token punya izin DNS,
  memverifikasi, lalu menyetel `RESEND_FROM`. SMTP Supabase Auth hanya disentuh
  bila `configure_auth_smtp=true`, karena kesalahan di sana memblokir email
  login pengguna baru.

- **Yang belum aktif:** UI masih memakai Supabase Storage; R2 baru hidup setelah
  `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
  dipasang dan bucket privat + CORS disiapkan. Tanpa itu ketiga aksi menjawab
  503. `data-gateway` perlu dideploy ulang (health naik ke `1.32.0`) agar
  perubahan `agentPin`/`orders` dan aksi R2 berlaku.

## v2.9.17 - 2026-11-19

### Kelola pengguna korporat B2B dari dashboard admin

- Tab "Pengguna Korporat" kini punya Edit, Nonaktifkan/Aktifkan, dan Hapus
  permanen. Edit mencakup nama PIC, telepon, nama perusahaan, NIB/no. registrasi,
  industri, NPWP, alamat perusahaan, dan NIK KTP PIC.
- Email login, role, dan `verified` sengaja tetap terkunci. Keduanya bukan field
  profil: mengubahnya lewat panel ini membuka jalur privilege escalation.
- Role check eksplisit di gateway: ADMIN/MASTER_ADMIN untuk edit & status;
  MASTER_ADMIN saja untuk hard delete. `caller.isAdmin` tidak dipakai.
- Field KYC baru (`company_npwp`, `company_address`, `pic_ktp`) disimpan juga
  saat create lewat wizard. Detail KYC hanya dikirim lewat `admin_get_b2b_user`,
  tidak ikut daftar. Audit menyimpan nama field saja, bukan nilai KTP/NPWP.
- `b2b_deactivated_at` menggantikan `is_suspended` yang tidak ada di produksi.
  Dispatcher gateway memblokir semua aksi akun B2B yang dinonaktifkan.
- `b2b_profile_version` dipakai optimistic lock untuk edit/status. Hard delete
  wajib ketik email dan ditolak bila masih ada batch (FK `ON DELETE CASCADE`
  bisa menghanguskan seluruh item polis + pembayaran).
- Migrasi `20261119000000_b2b_user_management.sql` **sudah diapply ke produksi
  19 Nov 2026** (6 kolom + perluasan guard self-update). `data-gateway`
  dideploy ulang dan terverifikasi aktif (versi fungsi 45) setelah merge
  PR #405 / commit `7681e719`.

## v2.9.16 - 2026-11-19

### PIN agen 6 digit + kunci otomatis setelah idle 30 menit

- Portal agen kini memakai PIN 6 digit. Agen yang belum punya PIN wajib
  membuatnya sekali saat membuka portal; setelah itu PIN diminta lagi setiap
  kali sesi idle 30 menit, termasuk saat aplikasi ditutup/di-refresh dalam
  keadaan idle.
- Cap waktu aktivitas dan status kunci disimpan per akun di localStorage.
  Keduanya hanya pengalaman pengguna — keputusan keamanan tetap di server.
- PIN di-hash di `data-gateway` memakai PBKDF2-HMAC-SHA256 210.000 iterasi,
  salt acak 16 byte (sama seperti kata sandi). Klien mengirim PIN mentah
  hanya ke gateway; hash/salt tidak pernah dikembalikan oleh `get_my_profile`
  dan tidak bisa diubah lewat PostgREST.
- Lima PIN salah mengunci verifikasi 15 menit. Rate limit memakai tabel
  `sp_rate_limits` (DB-backed), dan jejak aktivitas hanya mencatat nama aksi
  serta status — tanpa PIN, kode OTP, atau hash.
- Lupa PIN: kode reset 6 digit dikirim ke email akun via Resend, berlaku
  10 menit, maksimal 5 percobaan, sekali pakai. Kode juga disimpan sebagai hash.
- Aksi tersedia lewat gateway: `set_pin`, `verify_pin`, `request_pin_reset`,
  `reset_pin`, dan `mark_app_downloaded` (penanda PWA terpasang, sekali/akun).
- RLS deny-all dan service-role gateway dipertahankan. Migrasi
  `20261119130000_agent_pin_idle.sql`; deploy ulang `data-gateway` wajib.

## v2.9.15 - 2026-11-19

### B2B: picker insurer & kartu paket claymorphism, dikustomisasi admin

- Picker insurer dan kartu paket tidak lagi memakai kaca/gradasi hijau.
  Keduanya jadi clay tile netral dengan rim terang, bayangan offset + blur,
  dan state terpilih yang **tertekan** (bukan menyala).
- Arah kursor atau focus keyboard ke salah satu insurer menaikkan tile ~6 px,
  memperterang pinggiran aksen, dan membuka ribbon detail berisi poin yang
  ditulis admin. Di perangkat tanpa hover, detail selalu terlihat.
- Admin dashboard kini mengatur per insurer: warna aksen, ikon, urutan tampil,
  sampai 5 poin detail hover, dan flag unggulan. Paket B2B mendapat warna
  aksen, ikon, dan flag rekomendasi. Urutan mengikuti `sort_order`, bukan nama.
- Semua field baru lewat `data-gateway` (validasi hex/ikon/bullet); RLS
  deny-all dan service-role tetap dipertahankan. `sp_insurers` tidak dibuka
  untuk update langsung — upload logo pun kini melewati gateway.
- Migrasi `20261119120000_b2b_clay_customization.sql`; deploy ulang
  `data-gateway` wajib karena aksi gateway berubah.

## v2.9.14 - 2026-11-18

### B2B: sesi kedaluwarsa tidak lagi membuat dashboard/batch ikut merah

- `callGateway` kini mencoba refresh sesi sekali bila gateway menolak dengan
  401/`invalid token`, lalu mengulang aksi. Retry hanya terjadi setelah gateway
  menolak lebih awal, jadi tidak ada efek samping ganda untuk aksi tulis.
- Banner "Sebagian data dashboard belum dapat dimuat" kini menampilkan detail
  error singkat supaya klien bisa melaporkan akar masalah tanpa membuka console.
- Workflow diagnostik sementara `ops-debug-b2b.yml` dihapus setelah selesai.

## v2.9.13 - 2026-11-18

### PDF B2B identik dengan agent, scan STNK, dan lampiran sesuai kondisi unit

Tiga permintaan owner atas order unit B2B:

**PDF B2B = PDF agent**

- Generator A4 terpisah `services/b2bProposalPdf.ts` DIHAPUS. `B2BUnitOrder`
  kini memetakan order ke `QuotationSlipData` lewat `fromB2BUnitOrder`
  (`services/b2bUnitOrder.ts`) lalu memanggil `publishAndDownloadQuotation(...,
  { sourceApp: 'B2B' })`. Hasilnya US Letter 4 halaman, kop/QR e-quotation,
  dan alur `deliverPdf()` WebView-safe **sama persis** dengan aplikasi agent.
- Tombol unduh berganti label "PDF Penawaran"; QR tetap mengarah ke
  `https://myinsurepath.com/q/{code}` dan snapshot tersimpan dengan source B2B.

**Scan STNK auto-fill**

- Kartu **Pindai STNK** memakai edge function `stnk-ocr` yang sama dengan agent.
- Hasil yang terbaca mengisi merk, tipe, tahun, plat, wilayah, zona, no. mesin,
  no. rangka/VIN, dan warna — termasuk harga pasar referensi. Foto STNK ikut
  tersimpan sebagai lampiran.
- OCR gagal/`ERROR` tidak mengklaim sukses: pesan jujur dan semua field tetap
  bisa diisi manual.

**Lampiran mengikuti kondisi & copy polis yang masih berlaku**

- PILIH **Baru** → cukup BSTK **atau** faktur kendaraan (PDF/JPG/PNG); foto
  tidak diwajibkan. Pilih **Bekas** → minimal 3 foto (depan, belakang, rangka/
  samping); alat berat dikecualikan.
- Copy polis bersifat opsional, hanya boleh dilampirkan bila tanggal berlakunya
  ≥ hari pengajuan. Field `vehicle_condition` dan `policy_copy_expiry` disimpan
  di `sp_b2b_batch_items` (migrasi `20261118110000_b2b_unit_condition_policy.sql`)
  dan divalidasi ulang oleh gateway (server tetap authoritative).
- Detail batch B2B menampilkan kondisi unit, tautan lampiran, dan tanggal
  berlaku copy polis.
- 4 unit test baru di `services/__tests__/b2bUnitOrder.test.ts`.

## v2.9.12 - 2026-11-18

### B2B bulk: file sumber terlacak & bisa diunduh ulang admin + log aktivitas khusus B2B

Hasil audit alur impor massal armada B2B yang menemukan celah provenance:
file asli klien diunggah ke bucket privat `b2b-documents` tapi PATH-nya tidak
pernah disimpan — file sukses jadi yatim yang tak pernah bisa ditemukan lagi,
upload gagal hilang tanpa jejak, dan admin tidak punya cara apa pun untuk
melihat atau mengunduh file sumber.

**Provenance file sumber**

- Migrasi `20261118090000_b2b_bulk_audit.sql` (WAJIB dijalankan owner via
  Supabase CLI): kolom `source_file_path/source_file_size/source_file_mime`
  di `sp_b2b_batches`.
- `uploadB2BBulkSourceFile` kini mengembalikan PATH server + ukuran/MIME
  (bukan lagi `getPublicUrl()` yang pasti 404 di bucket privat).
- Wizard impor (`B2BBulkImport`): upload file DITUNGGU sebelum batch dibuat;
  upload gagal → pengajuan tidak terkirim dengan pesan jujur (dulu
  fire-and-forget `.catch(() => {})`).
- Admin dashboard (`B2BAdminView` → tab Bulk Batches): nama + ukuran file
  sumber tampil di setiap card, tombol **Unduh file sumber** meminta signed
  URL 300 detik via aksi gateway baru `admin_b2b_bulk_source_url` (aksi ini
  diaudit). Batch lama tanpa path ditandai "file tidak terlacak" — jujur,
  bukan link kosong.

**Log aktivitas khusus B2B**

- Tabel baru `sp_b2b_activity_log` (deny-all RLS, tulis via service-role
  gateway, baca via aksi admin baru `admin_b2b_activity_log`) — menjawab
  "klien X melakukan apa, kapan, pada batch mana, senilai berapa", tanpa PII.
- Helper `_shared/b2bActivityLog.ts` (`logB2BActivity`, fire-and-forget).
  Titik tulis: pengajuan batch, detail dibuka, invoice dibuat, pembayaran
  diterima (webhook Xendit), invoice kadaluarsa, insurer ditugaskan, polis
  induk diterbitkan, polis diunggah insurer, file sumber diunduh admin.
- Tab admin baru **Aktivitas**: pencarian, badge aktor (klien/admin/insurer/
  sistem), nomor batch, IP, detail JSON, load-more.
- Pertahanan berlapis: trigger audit DB di `sp_b2b_batches` (UPDATE/DELETE →
  `sp_audit_log`, pola 20260714) — perubahan status/polis/nominal terlihat
  apa pun yang menulisnya.

**Template Excel resmi**

- Tombol baru di wizard: **Unduh template Excel resmi**
  (`Template_Impor_Massal_SurePath.xlsx`). Header kolom memakai label PERSIS
  milik parser (`FIELD_LABELS`), jadi auto-map menemukan semuanya 1:1 tanpa
  pemetaan manual; berisi 2 baris contoh.

**Kerja rumah**

- 12 unit test baru (`b2bBulkProvenance.test.ts`, `b2bBulkTemplate.test.ts`).
- Desain flow pengajuan polis B2B + output artifacts selain Excel:
  `docs/B2B_SUBMISSION_FLOW.md`.

## v2.9.11 - 2026-11-18

### Google sign-in kini smooth setelah popup ditutup + sinkronisasi e2e login

**Perbaikan Google sign-in (`services/googleAuth.ts`)** — laporan owner:
popup One Tap yang ditutup pengguna tidak muncul lagi saat klik sign-in
berikutnya.

- **Root cause**: One Tap `prompt()` punya cooldown peramban/FedCM. Setelah
  pengguna menutup popup, panggilan `prompt()` berikutnya di-skip diam-diam
  (skipped moment, mis. `auto_cancel`) — dan kode lama menolak login dengan
  pesan menyesatkan "popup diblokir". Klik kedua memang tidak akan pernah
  menampilkan popup sampai cooldown habis.
- **Fix**: saat prompt di-skip/tidak tampil (bukan user_cancel yang baru saja
  terjadi), tampilkan overlay dialog berisi **tombol Google resmi** via
  `renderButton` (theme outline, shape pill, "Lanjutkan dengan Google",
  locale id). Klik tombol resmi tidak kena cooldown, selalu membuka pemilih
  akun, dan credential-nya masuk lewat callback `initialize` yang sama →
  `supabase.auth.signInWithIdToken` dengan nonce yang sama.
- **Pesan error jujur per-reason**: `user_cancel` → "dibatalkan" (tanpa
  memaksa modal lagi); renderButton tidak tersedia (klien GIS lama) → pesan
  jelas; watchdog 5 menit mencegah spinner menggantung selamanya.
- Overlay bisa ditutup dengan Esc / klik backdrop / tombol Batal; ditutup
  otomatis saat sesi berhasil.
- 6 unit test baru (`services/__tests__/googleAuth.test.ts`) meminat kontrak:
  cooldown → tombol resmi muncul, nonce raw↔hash konsisten, Esc → batal,
  user_cancel → tanpa overlay, alur One Tap normal tak berubah, GIS lama
  tanpa renderButton → pesan jelas.

**Sinkronisasi e2e login (`tests/e2e.spec.ts`)** — memperbaiki
`browser-smoke-tests` yang merah di main:

- `/login` kini app chooser "Pilih aplikasi untuk masuk" (efek rework
  install role-specific apps); form login pindah ke `/custapp`, `/agapps`,
  `/operatorapp`, `/admin`.
- Test "login page renders form fields" & "mobile login controls…" diarahkan
  ke `/custapp`; test baru memverifikasi chooser (`/login`) dengan heading
  "Pilih aplikasi untuk masuk" dan link Nasabah.

**Penutupan drift versi**: `versionName` gradle tertinggal di 2.9.6 dan
`versionCode` 84 padahal `src/version.ts` sudah 2.9.10 — kini keduanya
konsisten: **2.9.11 / versionCode 85**.

---

## v2.9.10 - 2026-11-16

### B2B — Welcome card & KPI cards redesign (tanpa warna hijau)

Menghapus warna hijau dari welcome card B2B dan mengganti background cards
dengan sesuatu yang lebih kreatif dan eye-pleasant.

- **Hero welcome card**: Dua blur circle (emerald + indigo) diganti dengan
  pearl gradient (slate-50→white→slate-100) + pola kontur topografi SVG tipis
  (garis melengkung faint slate, mirip premium B2B SaaS seperti Stripe/Linear)
  + dua radial slate lembut tanpa warna.
- **B2BAmbient blobs**: Green blob `rgba(5,150,105,0.12)` → neutral slate
  `rgba(148,163,184,0.08)`; indigo blob dilembutkan.
- **KPI cards**: Tambah accent stripe 2px di atas tiap kartu sesuai tone-nya
  (slate/indigo/amber/emerald/orange), memberi identitas visual per metrik
  tanpa menambah background warna.

---

## v2.9.9 - 2026-11-16

### Latar belakang app — putih bersih tanpa gradasi warna

Semua portal sekarang memiliki latar belakang putih murni. Gradient dan blob
warna di belakang layar dihapus sepenuhnya.

- **Agent portal**: Aurora (3 blob radial animasi hijau/oranye) dinonaktifkan.
- **Customer, Operator, Insurer, AppSelector**: `.sp-ambient` emerald radial
  wash dihapus — background kini `transparent` di atas kanvas putih `#FFFFFF`.
- Struktur HTML node `.ag-aurora` dan `.sp-ambient` tetap ada untuk kemudahan
  restore, hanya CSS yang diubah.

---

## v2.9.8 - 2026-11-15

### Pathy — redesign ke white glassmorphism (AI assistant, bukan CS)

Permintaan owner: Pathy direfresh dengan tema terupdate — clean white modern
glassmorphism, watermark logo SurePath di latar putih, kombinasi hijau SurePath
dengan oranye, simple dan user-friendly, dan kesan **AI assistant**, bukan
customer service.

**Launcher (FAB)**
- Dari ring emerald solid ke kaca putih dengan dua halo blur (emerald di
  kiri-atas, oranye di kanan-bawah) — identitas SurePath dua warna.
- Dot status pulsa gradasi emerald→orange, bukan hijau polos.

**Panel**
- Latar panel: dua radial blur (emerald atas-kiri, oranye bawah-kanan) di atas
  gradient putih halus.
- Watermark logo SurePath di tengah area pesan (opacity 4.5%, pointer-events
  none) — identitas visual tanpa mengganggu baca.

**Header**
- Dari `bg-gradient-to-br from-emerald-500 to-emerald-600` putih-teks →
  kaca putih 85% + backdrop-blur-xl, nama **Pathy** memakai `bg-clip-text`
  emerald→orange + chip kecil "AI" oranye di sampingnya.
- Status "AI Assistant SurePath · siap membantu" menegaskan posisi asisten.
  Titik status: emerald (idle), orange (thinking), rose (listening).
- Tombol header: `voice loop` emerald solid saat aktif, `tts` oranye solid
  saat aktif, `close` slate netral.

**Disclaimer bar**
- Dari banner kuning galak ke strip putih 60% dengan teks slate dan label
  "AI assistant" oranye di depan — info, bukan peringatan.

**Bubble & card**
- Bubble user: gradient diagonal emerald→orange SurePath, bukan solid
  emerald flat. Bubble bot: putih 90% + backdrop-blur-sm + border tipis.
- `CardShell` dapat accent bar 0.5px emerald→orange di atas; isi bg putih
  92% + backdrop-blur-sm, shadow emerald tipis. Kartu `greet` taps
  diselang-seling emerald/orange.

**Composer & quick taps**
- Input bar: putih solid di atas bar kaca, fokus ring emerald.
- Tombol upload: emerald soft. Tombol kamera: oranye soft. Pembeda yang
  jelas tanpa ikon tambahan.
- Tombol kirim: gradient emerald→orange bulat.
- Quick taps bergantian emerald/orange soft; WhatsApp tetap emerald solid
  supaya langsung dikenali.

**Micro-copy**
- Greeting menyebut "AI asisten SurePath" (bukan sekadar "asisten"), dan
  kalimat follow-up card tap: "Ketik bebas atau pilih di atas — Pathy akan
  bantu langkah demi langkah" (mengganti "Satu ketukan = satu aksi nyata").

### Catatan deploy
- Tidak ada perubahan migrasi/edge function — murni frontend.

## v2.9.7 - 2026-11-14

### B2B — pilihan perusahaan asuransi, hero glassmorphism

- **Pilihan insurer di order unit** (`B2BUnitOrder`). Kartu kaca grid 1/2/3
  kolom menampilkan setiap insurer aktif (nama + kode + logo + deskripsi
  singkat). Dipilih optional; server memverifikasi ulang via gateway baru
  `list_active_insurers`, dan bila valid tersimpan sebagai catatan batch
  (`notes`) sehingga admin melihatnya saat meng-assign. Premi tetap pakai
  tarif OJK — pilihan ini tidak menggeser angka.
- **Hero dashboard B2B** diganti ke glassmorphism: panel kaca di atas dua
  lingkaran blur emerald/indigo + dot grid; nama perusahaan solid ink dengan
  "Selamat datang kembali" kecil di atasnya, chip status hijau yang berdenyut.
  Menggantikan gradasi tri-warna indigo→emerald→orange yang dirasa "AI slop".

### Admin — Edit profil & hapus pengguna, menu per baris

- Kolom "Aksi" di `UserManagementView` sekarang memuat satu tombol toggle
  aktif/nonaktif plus menu titik-tiga dengan **Edit profil**, **Lihat
  detail**, dan **Hapus pengguna**. Menu glass panel menutup saat klik di
  luar / Escape.
- `EditUserProfileModal` — edit nama, telepon, alamat. Mengaitkan ke
  wrapper baru `adminUpdateUserProfile`.
- `ConfirmDeleteUserModal` — konfirmasi ketik ulang email, hanya aktif
  bila `callerRole ∈ {MASTER_ADMIN, ADMIN}`.
- Gateway action baru `admin_delete_user` (admin-only). Menolak self-delete
  dan menolak non-MASTER_ADMIN menghapus MASTER_ADMIN; menghapus baris
  `sp_users` + akun auth, jejak transaksi tetap terikat ke `id`.
- Wrapper service baru: `adminUpdateUserProfile`, `adminDeleteUser`.

### Modal — backdrop glassmorphism

- `SmoothModal` (AddUserWizard) — latar `rgba(15,23,42,0.42)` diganti
  gradient slate→emerald→indigo tipis dengan `backdrop-filter: blur(16px)
  saturate(140%)`. Panel kini semi-transparan putih 95%. Menghilangkan
  kesan "layar hitam pekat" saat menambah user/mitra.
- `DialogShell` (Edit/Delete) memakai treatment yang sama agar konsisten.

### Catatan deploy

- Migrasi: tidak ada perubahan skema (menumpang kolom `notes` yang sudah
  ada di `sp_b2b_batches`).
- Edge function: deploy `data-gateway` untuk `admin_delete_user` dan
  `list_active_insurers`, serta `preferred_insurer_id` di
  `b2b_bulk_create_batch`.

## v2.9.6 - 2026-11-14

### Admin dashboard — animated menu + page transitions + skeleton

Pola yang sama dengan portal B2B (v2.9.5) sekarang diterapkan di admin dashboard.

**Animasi menu (`AdminSectionNavButton`)**
- `motion.layoutId` "admin-nav-pill" + "admin-nav-bar" — pil highlight hijau dan garis aksen kiri meluncur mulus antar section saat active berganti (spring 460/36).
- Ikon berputar + micro-scale saat aktif (−4°→0°, 1→1.04).
- Hover translateX 2px (full) / scale 1.05 (rail), tap scale 0.97.
- Badge amber berdenyut (scale 1 → 1.08) setiap 2 detik saat angka > 0.
- `prefers-reduced-motion` dihormati.

**Transisi halaman (`AdminPageTransition`)**
- `AnimatePresence mode="wait"` + motion.div keyed on `activeTab`: fade + translateY + 4px blur → 0, durasi 260ms, kurva (0.2, 0.8, 0.2, 1). Menggantikan CSS `sp-page-enter` lama agar konsisten dengan B2B.

**Loading skeleton animated (`AdminPageSkeleton`)**
- 4 varian: `dashboard` (hero + KPI + two list cards), `list` (header + filter + table), `form` (judul + 5 field + action), `chart` (judul + KPI + chart area + legend).
- Map `ADMIN_VIEW_SKELETON_VARIANT` memilih varian dari `activeTab` (ex: analytics → chart, policy_orders → list, settings → form).
- `AdminViewLoader` diganti dari spinner (`Loader2` saja) ke skeleton sesuai bentuk konten — tidak ada layout shift, perceived latency lebih kecil.

## v2.9.5 - 2026-11-14

### B2B — rearrange menu + animated page transitions + loading skeletons

Permintaan owner: re-arrange menu B2B lebih user-friendly, loading skeleton animated untuk setiap perpindahan halaman, menu animations lebih interaktif.

**Nav rearranged (`components/b2b/B2BPortal.tsx`)**
- Dari 6 item (Dashboard, Fleet, Requests (parent), Quotes, Create (parent), Profile) → 5 item yang dikelompokkan dengan section label:
  - **Ikhtisar**: Dashboard
  - **Aksi**: **Buat Order** (CTA utama oranye dengan titik berdenyut) — Unit / Impor Massal / Pengajuan Lain
  - **Pantau**: **Riwayat** (merged Requests + Quotes) + Kalender Armada
  - **Akun**: Profil
- "Create" dibuat menonjol sebagai primary action; "Requests + Quotes" digabung ke "Riwayat" karena dua-duanya adalah monitor list.

**Animasi menu (`components/b2b/dashboard/ui.tsx` → `B2BNavButton`)**
- `motion.layoutId` "b2b-nav-pill" + "b2b-nav-bar" — pil highlight dan bar aksen kiri meluncur mulus antar item aktif (spring 460/36).
- Ikon berputar lembut saat aktif (−6°→0°), hover translateX 2px.
- Badge berdenyut (scale 1 → 1.08) setiap 2 detik.
- Child panel expand dengan animasi height-auto spring + staggered slide-in per child.
- Primary CTA ("Buat Order") punya aksen oranye dan titik berdenyut 1.6s loop.

**Transisi halaman (`B2BPortal` → `PageTransition`)**
- AnimatePresence mode="wait" + motion.div keyed on activeId: fade + translateY + 4px blur → 0 blur, durasi 280ms dengan kurva (0.2, 0.8, 0.2, 1). Layar lama keluar dulu sebelum baru masuk.
- Reduced-motion dihormati — pergantian langsung tanpa animasi.

**Loading skeleton animated (`B2BPageSkeleton`)**
- Komponen baru dengan 4 varian: `dashboard` (hero + KPI strip + two list cards), `list` (header + filter bar + tabel), `form` (judul + inputs + total panel), `calendar` (grid 35-cell).
- Setiap `Suspense fallback` di B2BPortal diganti dari text "Memuat…" ke skeleton yang menyerupai bentuk konten yang akan muncul (prevents layout shift & feels faster).
- Dipakai juga oleh `.b2b-stagger` sehingga section masuk bergantian — bukan flash serentak.

## v2.9.4 - 2026-11-14

### B2B Phase 3 — Admin dashboard polish + data sync audit

- **Gateway `b2b_bulk_get_batch`** sekarang mengembalikan `plans: Record<planId, {name, code, loading_rate}>` untuk menampilkan nama paket di admin tanpa query tambahan.
- **Admin `B2BAdminView`**:
  - Nama paket (mis. "Premium") ditampilkan di kolom Perluasan/Paket, bukan hanya kata generik "Paket".
  - Warna chip paket sesuai loading: amber untuk positif, emerald untuk negatif, indigo netral.
  - **Search bar global** untuk tab B2B / Bulk / Life — cari di nomor batch, perusahaan, insurer, polis, PIC, atau kode produk. Ikon kaca pembesar + tombol ✕ untuk clear.
- Perluasan, paket, foto, nilai pertanggungan, premium — semuanya mengalir end-to-end dari order unit klien B2B → gateway (validasi + recompute) → admin batch detail (chip + thumbnail foto + nama paket).

## v2.9.3 - 2026-11-14

### B2B Phase 2 — UX friendliness pass

- **Mini stepper progress** di header `B2BUnitOrder`: lima chip (Pertanggungan, Kendaraan, Nasabah, Paket, Foto) berubah hijau saat selesai, dengan garis penghubung. Membantu klien tahu posisi dan berapa langkah lagi.
- **Sticky bottom action bar** — total premi + tombol Unduh Proposal + Kirim Order selalu terlihat di pojok bawah layar. Pengguna tak perlu gulir balik ke atas untuk melihat total atau turun ke bawah untuk submit.
- **Util `.no-scrollbar`** untuk stepper horizontal yang bisa di-swipe tanpa scrollbar visual.

## v2.9.2 - 2026-11-14

### B2B Phase 1 — Kartu paket dengan plus/minus + CMS admin

Permintaan owner: tampilkan plus dan minus pada kartu masing-masing asuransi dengan desain modern & kreatif, dikontrol admin.

**Database**
- Migrasi `20261114120000_b2b_plans_pros_cons.sql`: kolom `pros jsonb` + `cons jsonb` di `sp_b2b_plans`, benih plus/minus untuk Basic/Standard/Premium (diisi kalau kosong).

**Gateway**
- `list_active_b2b_plans` & `admin_save_b2b_plan` sekarang membaca & menerima `pros`/`cons` (maks 12 item, 160 karakter per item).

**Admin dashboard (`components/admin/B2BPlansAdmin.tsx`)**
- Dua textarea bersebelahan: **Kelebihan** (hijau) dan **Kekurangan** (merah), satu item per baris. Bantu admin menuliskan trade-off jujur.

**Portal B2B (`components/b2b/B2BUnitOrder.tsx`)**
- Pemilihan paket pakai `PlanCard` baru: tier card dengan bar gradient atas, aksen per paket (indigo / orange / violet / emerald), badge **Rekomendasi** oranye untuk tier tengah, dan dua kolom plus-minus di bawah sehingga klien melihat trade-off sebelum memilih.
- Kartu kini `data-pressable` → animated click & hover lift ikut rule `.sp-b2b-root`.

## v2.9.1 - 2026-11-14

### B2B UX polish + website layering fix (follow-up owner)

Permintaan tambahan owner pada hari yang sama:
- **B2B animated click** — rule `.sp-b2b-root :active { transform: scale(.96); filter: brightness(.97); }` di `src/styles/portal-modernization.css` sekarang mencakup `button`, `a`, `[role=button]`, `.cursor-pointer`, `[data-pressable]` + hover-lift 1px, mengikuti pegas agent. `-webkit-tap-highlight-color: transparent` dan dimatikan lewat `prefers-reduced-motion`.
- **Proposal B2B redesign (`services/b2bProposalPdf.ts`)** — PDF A4 1-halaman dengan wordmark Sure(Path) + titik oranye, watermark diagonal "SUREPATH · B2B" 8% opasitas, bar aksen oranye per bagian, kartu paket emerald, pita Total Premi oranye kontras, catatan verifikasi + disclaimer OJK. Palet mengikuti "Kaca Pagi" (emerald #059669 + orange #ea580c). `B2BUnitOrder` sekarang memakai PDF ini, bukan Excel, sejalan dengan agent app (`services/quotationSlipPdf.ts`).
- **Homepage stats (`src/pages/HomePage.tsx`)** — section `InteractiveStats` (5 Produk / 24/7 / 60 detik / 100%) dulunya `background: transparent` → video promo bocor di antara hero dark dan section WHY. Diganti gradient full-cover: dark hero → WHY panel (dark mode) atau cream opaque (light mode), sehingga menyatu.
- **Produk Info page (`src/pages/ProductInfoPage.tsx`)** — wrapper `rgba(6,9,18,0.86)` pada div `min-h-screen` memperlihatkan 14% video terang + bisa tak menutup viewport saat zoom-out. Dipindah ke overlay `fixed inset-0 zIndex: -1` yang selalu mengunci viewport, body & html forced `#06090c` sebagai fallback. Tidak ada lagi pita terang di tepi layar.

### B2B — perluasan, foto kendaraan, paket admin, proposal, aksen warna

Permintaan owner (13 Nov) untuk portal B2B: tambah pilihan perluasan sesuai
formula agent/admin, implementasikan koneksi admin dashboard, perbaiki error
"company name" saat order Comprehensive, tambah paket asuransi yang
dikendalikan dari admin, tombol unduh proposal, aksen warna lebih hidup, dan
submit foto kendaraan seperti agent app.

**Order Unit B2B (`components/b2b/B2BUnitOrder.tsx`)**
- **Perluasan pertanggungan**: Banjir, Gempa Bumi, Huru-hara (SRCC), Terorisme &
  Sabotase, Bengkel Resmi/ATPM (Comprehensive saja), PA Pengemudi, PA Penumpang
  (0–7 kursi), TPL progresif (Rp 10/25/50/100 jt). Rate acuan OJK IV.B, bisa
  di-override dari rate set admin.
- **Paket asuransi** — klien pilih dari daftar `sp_b2b_plans` aktif
  (Basic/Standard/Premium di-benih default). `loading_rate` paket diterapkan
  server-side pada premi setelah diskon.
- **Foto kendaraan wajib** — minimal 3 slot (depan, belakang, nomor rangka,
  samping kiri/kanan, STNK). Unggah ke bucket `b2b-documents` di bawah
  `clientId/vehicle-photos/`, URL ditandatangan 60 hari, disematkan ke item.
- **Unduh proposal** — tombol Excel sebelum submit, memakai
  `services/b2bBulkQuoteExcel.ts` dan mencantumkan rate, perluasan, paket.
- **Perbaikan `company_name` error**: server fallback ke `sp_users.name` →
  `'Klien B2B'` saat kosong (tidak lagi menolak order).

**Rating engine (`services/b2bFleetRating.ts` + Deno mirror)**
- `FleetAddOns`, `FleetAddonRates`, `DEFAULT_FLEET_ADDON_RATES`, `TPL_OPTIONS`,
  `calcFleetAddonPremium()`.
- `BulkRateConfig.addonRates?` (opsional, rate set lama fallback ke default).
- `BulkPremiumInput.addons`, `.planLoadingRate`; `BulkPremiumResult.addonPremium`,
  `.addonsDetail`, `.planLoading`; `calcBulkTotals` menjumlahkan keduanya.
- Impor massal tanpa addons tetap byte-for-byte identik dengan v2.9.0
  (parity test lulus — 31/31).

**Admin dashboard**
- Menu baru **Katalog & Harga → Paket B2B** (`b2b_plans`), CRUD penuh
  (`components/admin/B2BPlansAdmin.tsx`): kode, nama, deskripsi, loading rate,
  manfaat, urutan, aktif/nonaktif. Hapus otomatis jatuh ke nonaktif bila sudah
  dipakai di order.
- **Detail batch** menampilkan kolom **Perluasan / Paket** (chip banjir/gempa/
  SRCC/…, loading rupiah paket) dan **Foto** (thumbnail dengan hover zoom,
  klik membuka signed URL).

**Portal B2B**
- Hero dashboard pakai gradient tri-warna (indigo → emerald → oranye) dengan
  dua blob sinar, titik pulse oranye, tombol primary CTA menjadi gradient.
- Tone baru `spark` untuk `B2BPill` dan `B2BKpi` (oranye) — dipakai saat ada
  aksi yang perlu perhatian.

**Backend / DB**
- Migrasi `20261113120000_b2b_plans_addons_photos.sql`: tabel `sp_b2b_plans`
  (deny-all RLS, benih 3 paket), kolom baru di `sp_b2b_batch_items`:
  `addons jsonb`, `addon_premium`, `plan_id`, `plan_loading`, `vehicle_photos`.
- Gateway actions baru: `list_active_b2b_plans`, `admin_list_b2b_plans`,
  `admin_save_b2b_plan`, `admin_delete_b2b_plan`.
- `b2bBulk.ts` gateway: validasi addons (seats 0–7, TPL int), resolve plan dari
  id ke loading_rate, URL foto wajib `https://`, persist semua field baru.

**Catatan**
- Edge functions (`data-gateway`) dan migrasi database **harus di-deploy** agar
  perubahan ini berfungsi di produksi. Workflow GitHub Actions
  `deploy-edge-functions.yml` menanganinya saat merge ke `main`.
- Perilaku lama (impor massal Excel) tidak berubah; parity test memastikan
  premi identik bila addons/plan tidak dikirim.

## v2.9.0 - 2026-11-13

### Apps Mitra: perombakan tampilan total — "Kaca Pagi"

Permintaan owner (12 Nov): apps mitra menjadi super app modern — glassmorphism,
ikon buatan sendiri, header dan top menu baru, desain promo, klik beranimasi,
transisi layar halus — dengan tema putih bersih, hijau, dan sedikit oranye.

Bahasa desainnya satu gagasan: kanvas **putih bersih**, cahaya **hijau** yang
mekar dari atas, panel **kaca buram** yang mengambang, dan **satu aksen oranye**
yang hanya dipakai untuk "titik tujuan" (membuat penawaran, promo, penanda
belum dibaca). Panduan lengkap: `docs/AGENT_UI_KIT.md`.

**Kerangka baru (di semua layar)**
- **Bar kaca atas** — avatar, sapaan (Beranda) atau judul layar, tema, bel
  dengan lencana oranye. Menguat saat digulir.
- **Top menu** — rel pil yang meluncur: Ringkasan, Klien, Klaim, Perpanjangan,
  Jaringan, Peringkat, Endorsemen, Tarik Dana, Pathy. Tujuan yang dulu hanya
  bisa dicapai lewat ubin Beranda kini satu ketukan dari layar mana pun.
- **Dock** — lima tujuan yang sama; pil hijau meluncur ke tab aktif, dan
  **Buat** menjadi tombol oranye di tengah.
- **Transisi layar berarah** (masuk dari kanan/kiri sesuai urutan layar),
  tekanan berpegas pada semua elemen yang bisa ditekan, kerangka muat berbentuk
  konten. Semuanya mati di bawah `prefers-reduced-motion`.

**Ikon "Jalur"** — keluarga ±55 ikon gambar sendiri (grid 24, garis 1,75
membulat). Tiap ikon punya tepat satu penanda oranye: titik tujuannya. Unggahan
Icon Manager admin tetap menang atas ikon bawaan.

**Beranda** dibangun ulang: kartu saldo hijau tua berkaca dengan garis jalur
yang menggambar dirinya menuju titik oranye, tiga aksi dompet dan tiga angka
bulan ini; rel "Jual sekarang"; kartu promo; delapan fitur mitra; kinerja
dengan cincin konversi; tip Pathy; perpanjangan; komisi terbaru. Tidak ada
tujuan atau angka yang hilang dari beranda lama.

**Promo** — kartu berbentuk tiket terang: label oranye, judul, satu baris isi,
tombol oranye; adegan vektor di potongan kanan dengan garis sobek. Jalur data
CMS, autoplay, geser, dan tutup tidak berubah.

**Layar dalam** (Polis, Komisi, Dompet, Profil, Klien, Klaim, Perpanjangan,
Jaringan, Peringkat, Endorsemen, Buat Penawaran) diselaraskan lewat satu lapisan
gaya di bawah `.ag-app` — logika layar tidak disentuh:
- kartu utama tiap layar menjadi hijau tua berkaca yang sama dengan Beranda;
- label HURUF BESAR ber-tracking lebar → huruf kalimat; angka monospace → Sora;
  tidak ada teks di bawah 11px;
- pil filter: kaca saat diam, hijau saat aktif; kolom isian 46px berkaca;
- permukaan biru-hitam lama (kartu referral, baris juara) → hijau tua.

**Perbaikan yang ikut ketemu**
- Profil: dua tombol bawah melebar 40px keluar layar di 390px (`w-full` +
  `mx-5`) — geser horizontal lama, kini hilang.
- Klien: tombol "+" mengambang tertimpa dock dan Pathy → tombol "Tambah klien"
  di baris jumlah; pil status kini "Prospek / Aktif / Tidak aktif".
- Tip Pathy: "3A-" (mojibake) → "3×".

**Yang sengaja tidak diubah**
- Logika, alur data, panggilan gateway, validasi, dan teks hukum di semua layar.
- Portal lain: semua gaya baru hidup di bawah `.ag-app`; `PortalHeader`,
  `PortalTabBar`, dan `SuperAppHeader` bersama tidak disentuh.
- Struktur dalam pembuat penawaran dan wizard underwriting (hanya ikut
  lapisan gaya); kartu partner bertema tier di Profil; gerbang perjanjian dan
  onboarding (dirender di luar root apps).

**Uji.** `tests/agentApp.spec.ts` 6/6 lulus (navigasi lima tab, tab Buat,
gerbang S&K, onboarding, Pathy, kutipan STNK). Guard desain lulus
(`agentPremiumPolish`, `portalDarkGuard`, `moduleIconIds`, `agentHomeStnkDisc`).
Ke-12 layar dipotret di 390×844 dengan backend tiruan, terang dan gelap: 0 error
konsol, tanpa geser horizontal. Path browser di `tests/agentApp.spec.ts`
diperbarui ke tautan stabil container.

## v2.8.24 - 2026-11-12

### B2B: impor Excel yang benar-benar membaca file, Comprehensive, dan pilihan merk/tipe

Tiga laporan owner (12 Nov) dari portal B2B, semuanya direproduksi dulu lalu
diperbaiki.

**1. "Menu upload data Excel tidak bisa membaca data sama sekali."**
Penyebab: pembaca selalu menganggap **baris pertama** file sebagai judul kolom.
Ekspor multifinance hampir selalu punya judul laporan, periode, dan baris
kosong di atasnya — akibatnya tidak satu kolom pun dikenali, daftar pemetaan
manual berisi potongan judul laporan, dan tombol lanjut terkunci. Nama kolom
yang sedikit berbeda dari file mitra pilot ("Nama Konsumen", "Merek", "Nopol",
"Nilai Pertanggungan") juga tidak dikenali.

- Baris judul kolom dicari otomatis di 40 baris pertama (baris dengan kolom
  terkenali terbanyak), di sheet yang paling cocok — bukan sekadar sheet
  terpanjang.
- Kamus nama kolom diperluas (±3× lipat) dan dicocokkan per kata: "OTR" tidak
  lagi cocok dengan "KONTRAK", "NAMA CABANG" tidak lagi dianggap nama nasabah,
  dan satu kolom tidak bisa dipakai dua field.
- Hanya **nama nasabah** dan **nilai pertanggungan** yang wajib (OTR boleh
  mewakili nilai pertanggungan). Tenor kosong → 12 bulan, jenis barang kosong →
  Mobil (bisa diubah per baris), OTR kosong → baris ditandai. Setiap bawaan yang
  dipakai diberitahukan di layar.
- Angka `150,000,000`, `Rp 150.000.000`, `1.234.567,89` terbaca benar; baris
  TOTAL/tanda tangan di kaki tabel dibuang; tenor dalam tahun dikonversi; CSV
  dengan BOM, titik koma, atau tab terbaca.
- Layar pemetaan kini menampilkan sheet dan baris tempat judul kolom ditemukan
  serta **pratinjau tiga baris pertama sebagaimana terbaca**.

Tiga celah lain yang membuat unggahan B2B bisa "diam saja" tanpa pesan — ketemu
saat menelusuri log produksi 12 Nov (pengajuan Fleet tersimpan pukul 07.30 UTC
tanpa satu dokumen pun, dan bucket `b2b-documents` kosong total):

- **Memilih file yang sama dua kali tidak memicu apa pun.** `<input type=file>`
  tidak mengirim `change` untuk file yang sama; setelah "Kembali" lalu memilih
  file itu lagi, layar diam. Nilai input kini dikosongkan setiap kali dibaca
  (Impor Massal dan dokumen Pengajuan Baru).
- **Unggah dokumen di "Pengajuan Baru" gagal tanpa pesan.** Kegagalan apa pun
  hanya masuk `console.error`; tombol kembali ke "Unggah". Sekarang alasan
  kegagalannya tampil di bawah dokumen itu.
- **Excel/CSV dengan tipe MIME kosong ditolak penyimpanan.** Bucket hanya
  menerima daftar MIME tertentu, sedangkan di sebagian perangkat `file.type`
  untuk .xlsx/.xls/.csv kosong atau `application/octet-stream`. Tipe kini
  ditentukan dari ekstensi (`prepareB2BDocument`), batas 10 MB dan jenis file
  diperiksa sebelum mengunggah, dan atribut `accept` memuat tipe MIME supaya
  pemilih file ponsel tidak menampilkan Excel sebagai tidak bisa dipilih.

Catatan dari file mitra pilot yang pernah diunggah owner
(`DATA_PT_MMF_TLO_audit_lengkap_dikoreksi.xlsx`): file itu terbaca di produksi
lama maupun kode baru, tetapi pembaca lama menghitung **254** baris — satu baris
kaki tabel ikut dianggap nasabah dan ditagih biaya admin Rp 25.000. Pembaca baru
membaca tepat **253** nasabah (total Rp 20.650.092, sebelumnya Rp 20.675.092).

**2. "Order polis satuan tidak ada yang Comprehensive."**
Order Unit kini punya pilihan **Comprehensive** atau **TLO** untuk mobil dan
motor (bawaan Comprehensive). Tarif Comprehensive = batas bawah SEOJK No.
6/SEOJK.05/2017 Lampiran IV Tabel IV.A: mobil penumpang per kategori OTR dan
zona, pickup/truk 2,42% / 2,39% / 2,23%, motor 3,18%. Alat berat tetap TLO
(tidak ada tarif comprehensive OJK). Diskon, biaya admin, multi-tahun, dan
tanggal efektif berlaku sama. Server menghitung ulang dan menolak Comprehensive
untuk alat berat. **Impor massal tetap TLO.**

**3. "Tidak muncul pilihan merk dan tipe mobil seperti di database."**
Merk dan tipe sekarang dipilih dari database kendaraan yang sama dengan apps
mitra (38 merk mobil, 5 merk motor; harga kelolaan admin tetap menang). Memilih
merk, tipe, dan tahun menampilkan harga pasar referensi berikut rentang ±5% dan
mengisikannya ke OTR dan nilai pertanggungan — keduanya tetap bisa disunting,
dan angka yang sudah diketik pengguna tidak ditimpa. Tipe pickup/truk otomatis
ditandai bodi komersial. Kendaraan yang tidak ada di daftar bisa diketik manual
("Lainnya").

Jenis pertanggungan tampil di detail batch klien, panel detail admin, dan kolom
Catatan quotation Excel.

**Tidak ada perubahan database** — `sp_b2b_batch_items.coverage_type` sudah
ada sejak awal (sebelumnya selalu diisi `'TLO'`).

**Deploy.** `data-gateway` harus ter-deploy (workflow Deploy Edge Functions)
agar Comprehensive dihitung server; gateway lama mengabaikan field `coverage`
dan menghitung TLO.

**Uji.** 11 tes baru pembaca Excel, 4 tes persiapan unggah dokumen, 9 tes tarif Comprehensive (termasuk
paritas browser/Deno untuk semua kelas × zona × kategori). Diuji di browser:
empat file contoh (standar, judul di atas header, nama kolom lain, uang sebagai
teks) terbaca dengan total identik; Order Unit dicoba mobil/motor/alat berat/
manual di desktop dan mobile. Belum diuji: submit sungguhan ke gateway produksi
dan invoice Xendit.

## v2.8.23 - 2026-11-12

### Order Unit B2B: tanggal efektif, multi-tahun sampai 6 tahun, dan pilihan diskon

Permintaan owner (8 Nov): klien B2B bisa mengorder kendaraan dengan tanggal
efektif pertanggungan, polis multi-tahun sampai 6 tahun dengan nilai kendaraan
menyusut 10% per tahun (lengkap dengan penjelasannya), dan diskon maksimum 25%
yang bisa dipilih tertera di polis atau tidak. Semuanya masuk ke layar **Order
Unit** yang sudah ada (menu Buat) — bukan wizard kedua — sehingga tetap memakai
satu jalur yang sudah teruji: batch 1 item → recompute server → invoice Xendit
per batch → polis induk.

- **Tanggal efektif** — pilih hari ini sampai 60 hari ke depan; tanggal
  berakhir dihitung otomatis (tanggal yang sama N bulan kemudian). Server
  memvalidasi ulang rentangnya.
- **Jangka waktu** — 6 bln, 1 thn, 18 bln, lalu 2–6 thn. Sebelumnya pemilih
  tenor untuk mobil penumpang **tidak tampil sama sekali di layar desktop**
  (hanya dirender dengan `sm:hidden`); kini satu baris tombol untuk semua kelas.
- **Multi-tahun (> 12 bulan)** — nilai pertanggungan tahun ke-n = TSI ×
  0,9^(n−1). Rate dikunci dari tahun pertama, biaya admin dikenakan sekali,
  seluruh premi dibayar di muka. Layar menampilkan penjelasan dan jadwal per
  tahun (periode, nilai pertanggungan, premi gross). Contoh pickup Zona 1
  Rp 100 jt, 6 tahun: TSI 100 → 90 → 81 → 72,9 → 65,61 → 59,049 jt; premi gross
  Rp 4.123.319.
- **Diskon** — klien boleh menurunkan diskon dari plafon rate set aktif (25%
  motor/mobil, 15% alat berat); tidak pernah bisa menaikkannya. Centang "Diskon
  tertera di polis" menentukan apakah polis mencetak rincian diskon atau hanya
  premi gross. Tagihan tetap dipotong diskon di kedua pilihan.
- **Impor massal tidak berubah.** Penyusutan hanya berlaku bila item
  memintanya; baris spreadsheet tetap `nilai × rate × tenor/12` sehingga tetap
  cocok dengan metodologi audit mitra.

**Disiplin uang.** Klien hanya mengirim pilihan (tanggal, YA/TIDAK multi-tahun,
besar diskon, YA/TIDAK tertera). Besar penyusutan (10%) dan plafon diskon
ditentukan server; `calcBulkPremium` di `services/b2bFleetRating.ts` dan
mirror Deno-nya diubah identik dan diuji paritas.

**Yang melihat datanya.** Detail batch klien (kolom Periode), panel detail
batch admin (periode, lencana "TSI susut 10%/thn" dengan jadwal di tooltip,
lencana "diskon tidak tertera di polis"), dan kolom Catatan di quotation Excel.

**Login demo B2B.** Tombol "Masuk sebagai Demo" di halaman login B2B, tampil
hanya bila `VITE_B2B_DEMO_EMAIL` (dan `VITE_B2B_DEMO_PASSWORD`) diisi saat
build. Belum aktif di produksi sampai kedua variabel dan akun demonya dibuat.

**Database** (keduanya sudah diterapkan ke produksi 12 Nov):

- `20261112120000_b2b_unit_order_multiyear.sql` — `sp_b2b_batch_items` +
  `coverage_start_date`, `coverage_end_date`, `depreciation_rate`,
  `premium_schedule`, `discount_shown_on_policy`.
- `20261112121000_drop_unused_policy_order_multiyear_columns.sql` — menghapus
  empat kolom `sp_policy_orders` dari `20261108120000` (untuk wizard terpisah
  yang tidak jadi dipakai; seluruh baris masih bernilai default).

**Deploy.** `data-gateway` harus ter-deploy (workflow Deploy Edge Functions)
agar penyusutan, diskon pilihan, dan tanggal efektif dihitung dan disimpan; sampai
itu terjadi gateway lama mengabaikan field baru dan menghitung tanpa
penyusutan.

**Uji.** 11 tes baru di `b2bFleetRating.test.ts` (paritas browser/Deno,
jadwal 6 tahun, 18 bulan, plafon diskon, tanggal). Alur bayar sampai invoice
Xendit belum diuji end-to-end.

## v2.8.22 - 2026-11-12

### Aset brand: OG banner & feature graphic Play Store (dibuat dengan PhotoCraft)

Craft aset promosi memakai **PhotoCraft v0.22.0** (editor open-source
storytold/photocraft, mode headless CLI) yang diinstall portabel; komposisi
disusun manual per-layer di atas logo asli `public/logo.png` — tidak ada aset
eksternal yang masuk ke bundle app, jadi sistem ikon SVG in-code (termasuk
"Aureate Emerald" v2.8.11) dan guard test `onboardingIllustrations` tidak
tersentuh.

- **`public/og-banner.png` (baru, 1200×630)** — social card sungguhan untuk
  `og:image`/`twitter:image`. Sebelumnya kedua meta menunjuk logo polos yang
  dideklarasikan 1200×630 (tidak cocok). Desain: latar gelap #0a0f0a + glow
  radial emerald, logo perisai, wordmark "Sure" (putih) + "Path" (#22c55e),
  tagline "Asuransi Digital Indonesia" letterspaced, domain myinsurepath.com,
  garis aksen mengapit tagline. `index.html` + 4 entry HTML per-route
  (admin/agent/customer/operator) + `defaultOgImage` di `src/seo/seo.ts`
  diarahkan ke `https://myinsurepath.com/og-banner.png` — kini deklarasi
  `og:image:width/height` 1200×630 benar-benar sesuai filenya.
- **`public/play-store-feature-graphic.png` (redesign, 1024×500)** — file
  lama 11 KB berisi kanvas nyaris kosong. Komposisi baru: logo kiri + blok teks
  kanan dengan palet yang sama.
- **Ikon PWA/launcher/favicon tidak diubah** — sudah konsisten diturunkan
  dari logo dan guard ikon in-bundle mengharuskan vektor in-code; melukis ulang
  ikon raster justru berisiko merusak konsistensi.

Tidak ada logika aplikasi yang berubah. Penomoran v2.8.22 (versionCode 75)
menutup drift versi (version.ts 2.8.19 / gradle 2.8.17-74 di main).

## v2.8.20 - 2026-11-11

### Hardening alur penawaran B2B + notifikasi pengajuan baru (audit follow-up)

Hasil audit fitur B2B (order satuan & penawaran) 11 Nov 2026 — yang hilang,
kurang, dan tidak aman kini ditutup:

1. **Sirkuit keputusan penawaran (P0)** — tombol Terima/Tolak di portal B2B
   dulu menulis satu kolom langsung dari peramban (`updateB2BQuoteStatus`):
   admin tidak diberi kabar apa pun dan status pengajuan induk selamanya
   tampak QUOTED. Kini lewat aksi gateway baru **`b2b_decide_quote`**
   (actions/b2bBulk.ts): hanya `B2B_CLIENT` pemilik penawaran yang boleh
   memutuskan (MASTER_ADMIN mode pantau ditolak di server, bukan hanya
   disembunyikan di UI), hanya status `PENDING` yang bisa diputus (keputusan
   ganda ditolak 409), status pengajuan disinkronkan ke
   ACCEPTED/REJECTED, dan notifikasi `B2B_QUOTE_DECIDED` masuk ke admin
   lengkap dengan nama perusahaan, penanggung, dan nilai premi.
2. **Notifikasi pengajuan baru (P0)** — wizard "Pengajuan Baru" dulu insert
   langsung tanpa kabar; admin baru tahu kalau kebetulan membuka tab. Trigger
   `trg_b2b_submission_notify` (AFTER INSERT, SECURITY DEFINER — pola
   `notify_new_withdrawal`) kini menulis `B2B_SUBMISSION_NEW` untuk setiap
   jalur insert.
3. **RLS tiga tabel B2B diganti set deterministik** — policy lama dibuat
   out-of-band (dashboard) dan tidak terdokumentasi. Migrasi
   `20261111140000_b2b_quotes_submissions_hardening.sql` me-replace seluruh
   policy `sp_b2b_quotes` / `sp_b2b_submissions` / `sp_b2b_documents`:
   klien hanya SELECT (+INSERT pengajuan miliknya), admin hanya SELECT,
   penulisan lain hanya service_role via gateway. Helper
   `sp_b2b_own_client_id()` (auth.uid() ATAU email persis — akun legacy, tanpa
   pattern-match) dan `sp_b2b_is_admin()` (7 role, cermin `ADMIN_ROLES`).
4. **Trigger integritas pengajuan** — `trg_b2b_submission_integrity`
   (BEFORE INSERT) memaksa `status='SUBMITTED'`, memvalidasi `product_type`,
   dan mengosongkan `admin_notes`, sehingga status pengajuan tidak bisa
   dipalsukan lewat insert langsung.
5. **FIX bug skema `admin_create_b2b_quote`** — aksi lama membaca
   `insurer_id`/`premium` padahal UI mengirim `insurer_name`/`premium_amount`/
   `valid_until`/`terms`: setiap penawaran tersimpan dengan penanggung kosong
   dan premi Rp 0. Aksi kini menerima bentuk kanonik SpB2BQuote, mengambil
   `client_id` dari baris pengajuan (bukan params), menvalidasi isian, dan
   menyeragamkan status pengajuan ke QUOTED di server; kolom yang tidak ada di
   skema live dilempar progresif (toleran drift).
6. **Detail unit batch untuk admin (P2)** — kartu batch di tab Bulk Batches
   dulu hanya agregat; kini ada panel "Detail Unit" yang memanggil
   `b2b_bulk_get_batch` (aksi sudah ada, UI belum pernah memakainya):
   tabel per baris (nasabah, unit, plat, zona, TSI, premi total, flag,
   status item) + status faktur terakhir.
7. **Migrasi + verifikasi** — `supabase/migrations/20261111140000_*.sql`
   idempotent (guard `to_regclass` untuk tabel out-of-band); skrip
   apply-and-verify `scripts/apply_migration_20261111140000.py` (env `SBP`);
   keadaan dicatat di `docs/DATABASE_STATE.md`. Aksi gateway terdeploy otomatis
   via integrasi Supabase-GitHub setelah push.

Catatan deploy: migrasi WAJIB diapply sebelum (atau bersamaan dengan) deploy
aksi `b2b_decide_quote` — tanpa RLS baru tombol Terima/Tolak masih berfungsi,
tanpa aksi gateway tombol menjadi gagal (fail-closed, bukan fail-open).

## v2.8.19 - 2026-11-11

### Mesin premi armada disesuaikan arahan owner (formula eksak)

Araahan owner untuk flow bulk B2B (motor + mobil, tenor 3/6/12/18 bulan):

1. **Premi = nilai pencairan × rate × (tenor/12)** — rate OJK acuan 12 bulan,
   pro-rata tenor. Engine sudah seperti ini; kini dikunci test formula-eksak
   untuk tenor 3, 6, 12, dan 18 bulan.
2. **Rate = OJK batas bawah per wilayah** — sudah benar (band `MIN`, tabel
   lantai per zona); test kini menyamakan `rate` engine langsung dengan tabel
   lantai OJK (motor via `getBaseRateByBand`, mobil via `CAR_TLO_MIN` per
   kategori OTR × zona).
3. **Discount 25% dari premi** — sudah benar untuk motor & mobil.
4. **Biaya admin flat Rp 25.000** — DEVIASI DIPERBAIKI: default
   `adminFeeCar` 45.000 → **25.000** (motor memang 25.000; alat berat tetap
   65.000 per kesepakatan block business, bisa diubah via rate set admin).
5. **Total = premi − disc + biaya admin** — sudah benar.
6. **Tanpa lantai premi minimum** — DEVIASI DIPERBAIKI: default
   `minPremiumGross` 50.000 → **0** (premi kecil kini mengikuti formula penuh;
   lantai 50rb milik metodologi mitra pilot masih bisa diaktifkan lewat rate
   set admin — mekanisme + test reproduksinya dipertahankan).

Diterapkan identik di engine browser (`services/b2bFleetRating.ts`) dan mirror
Deno (`supabase/functions/_shared/b2bFleetRating.ts` — paritas tetap diuji),
plus form default Rate Set Armada admin. Angka audit referensi PT MMF pada
test di-update ke default baru (contoh row 1: premi 45.000, disc 11.250,
admin 25.000, total **58.750**; dengan lantai mitra: 62.500). Contoh hitung
terverifikasi kode: motor Z2 25jt tenor 12 → premi 450.000, disc 112.500,
admin 25.000, total **362.500**; tenor 3 → premi 112.500, total **109.375**.

Catatan deployment: kalau ada baris rate set aktif di `sp_b2b_fleet_rate_sets`,
nilai di baris itu yang berlaku — periksa `adminFeeCar` = 25.000 dan
`minPremiumGross` = 0 agar sesuai arahan, atau nonaktifkan barisnya.

## v2.8.18 - 2026-11-11

### Quotation Excel B2B + Pathy fleet parity

Eksekusi flow mitra B2B: unggah Excel berisi ratusan motor/mobil → premi,
diskon, dan total premi terisi per baris sesuai zona & cover TLO → file
Excel quotation kembali ke klien.

**Quotation Excel (file keluar).** Builder baru `services/b2bBulkQuoteExcel.ts`
(SheetJS): sheet *Quotation* — data unit + kolom `Rate (%)`, `Premi Gross`,
`Diskon (%)`, `Diskon (Rp)`, `Premi Setelah Diskon`, `Biaya Admin`, `Total
Premi`, `Catatan` + baris TOTAL; sheet *Ringkasan* — total batch dan breakdown
per kelas unit. Dua pintu unduh: tombol **Unduh Quotation (Excel)** di layar
Tinjau Premi (B2BBulkImport, angka preview engine) dan tombol **Quotation
(Excel)** di detail setiap batch (B2BBulkBatches, semua status; angka apa adanya
dari `sp_b2b_batch_items` — recompute otoritatif server). Disiplin uang
dipertahankan: builder murni format, satu-satunya penjumlahan lewat
`calcBulkTotals` agar identik dengan cara server menjumlahkan.

**Pathy fleet parity.** Tool `analyze_bulk_pricing` kini mendeteksi census
armada (kolom pembiayaan/tenor) otomatis dan menilai setiap baris dengan
`calcBulkPremium` — mesin yang sama dengan impor resmi: zona dari plat/wilayah,
rate per kelas unit, pro-rata tenor, diskon, biaya admin, lantai premi minimum,
dan **rate set admin yang aktif** (`sp_b2b_fleet_rate_sets`, loader replika
`loadActiveBulkRateConfig`). Angka Pathy, angka layar Tinjau Premi, dan angka
server kini satu sumber. Parser angka baru mengerti format uang id-ID
(`Rp 120.000.000`, `1.250.000,5`) — sebelumnya format ribuan titik membuat
baris gagal dinilai. Mode polis per-unit (tarif OJK standar) tetap untuk file
non-fleet. Kartu `bulk_analysis` kini dirender di chat: total premi gross,
diskon, setelah diskon, biaya admin, total ditagihkan + sampel per baris +
baris gagal.

**Uji.** `b2bBulkQuoteExcel.test.ts`: rantai penuh engine → workbook → dibaca
ulang (total sheet ≡ `calcBulkTotals` engine, adapter batch item snake_case,
flag engine masuk kolom Catatan).

## v2.8.17 - 2026-11-11

### Perbaikan tipe: guard rate limit v2.8.16 lolos deno check

CI `edge-function-types` menangkap TS18047 (`caller.spUser` possibly null)
pada dua guard rate limit yang ditambahkan v2.8.16 — check lokal (`tsc`,
`check-edge-functions.mjs`) tidak memeriksa file Deno, jadi ini lolos di
lokal. Perbaikan: `spUser` di-narrow eksplisit sebelum dipakai sebagai
identifier bucket — admin tanpa profil pengguna kini ditolak 403 (semantik
benar: admin selalu punya profil), bukan error tipe. Tanpa perubahan
perilaku lain; Deploy Edge Functions untuk v2.8.16 sendiri sudah sukses,
jadi guard rate limit sudah live sejak v2.8.16.

## v2.8.16 - 2026-11-11

### Hardening keamanan — rate limit penerbitan kredensial + disposisi audit dependensi

Eksekusi roadmap owner poin #18, dengan temuan yang jujur.

**Rate limit penerbitan kredensial.** Dua aksi gateway yang menerbitkan
kredensial — `admin_create_mitra` dan `admin_create_b2b_user` (set sandi
sementara / sandi manual) — kini dibatasi **10 pembuatan akun per admin per
jam** melalui rate limiter DB bersama (bucket per jam, gagal-tertutup).
Sebelumnya hanya terlindungi pagar IP global 60/menit; sebuah sesi admin
yang bocor kini tidak bisa menyalin akun massal. Alur OTP/password login
sendiri tidak melewati gateway (langsung GoTrue Supabase yang punya
rate limit sendiri) — tidak digandakan.

**Disposisi 2 alert Dependabot (moderate & low): keduanya dev-only dan
belum ada versi perbaikan upstream.** `deepmerge` (prototype poisoning,
GHSA-gcqx-w48m-w2h4) hanya dipakai jalur build (vite-plugin-pwa →
workbox-build); `minimatch` (DoS glob) hanya oleh eslint/rimraf/glob.
Tidak ada jalur runtime produksi untuk keduanya, dan advisory keduanya
belum punya versi fixed — `npm audit fix`/update tidak menyelesaikan
(17 sisa adalah rantai @typescript-eslint yang butuh major bump breaking;
bukan dieksekusi di pass hardening ini demi tidak menstabilkan toolchain).
Status: risiko diterima & tercatat; otomatis tertutup begitu upstream
merilis fix. 16 moderate lain identik (dev-only, tanpa jalur runtime).

**Supabase Preview merah di CI bukan regresi** — sudah merah sejak minimal
v2.8.10; check itu milik integrasi GitHub Supabase (Dashboard), bukan
workflow repo — perlu dikonfigurasi/diputuskan di dashboard Supabase
(konek integrasi atau matikan). Semua check milik repo (deploy produksi,
unit-tests, quality, CodeQL, audit runtime, Android, edge-function-types)
hijau di semua rilis hari ini. Audit RLS tabel baru dikonfirmasi: RLS
aktif + policy deny-direct pada sp_b2b_batches & sp_b2b_batch_items
(sejak v2.8.8).

## v2.8.15 - 2026-11-11

### B2B kalender armada — unit mana jatuh tempo kapan, ekspor CSV untuk keuangan

Eksekusi roadmap owner poin #12 (lanjutan alami order unit & bulk yang sudah
ada di v2.8.8). Tab baru **"Kalender Armada"** di Portal B2B: seluruh polis
unit milik klien (gateway `get_my_orders` mencakup pemilik agent_id ATAU
client_id — klien B2B termasuk) mengalir ke antrean mesin retensi v2.8.12,
lalu dikelompokkan per bulan jatuh tempo dengan chip urgensi berwarna
(Kedaluwarsa / Segera / Dekat / Sehat). KPI baris atas: unit terlindungi,
tempo ≤30 hari, kedaluwarsa. Tombol **CSV** mengunduh jadwal perpanjangan
(nomor polis, produk, tanggal, tier, sisa hari) untuk kalender keuangan —
deterministik dan aman-kutip (`fleetCsv`, diuji).

Batasan yang diakui terbuka di layar: unit di dalam batch massal baru muncul
setelah diterbitkan sebagai polis individual — penautan batch_item→
policy_order adalah migration lanjutan, bukan di-fake di sini. Tidak ada
perubahan API/DB/permission.

## v2.8.14 - 2026-11-11

### Dari log menjadi keputusan — kualitas layanan di dashboard admin + jam SLA di antrean operator

Eksekusi roadmap owner poin #9/#10: jejak aktivitas (v2.8.9) kini diagregasi
menjadi metrik yang bisa ditindaklanjuti, dan antrean operator diberi jam.

**Dashboard admin (`AdminDashboard`)** mendapat strip "Kualitas Layanan"
dari data yang sudah dimuat — tanpa query baru, tanpa permission baru:
rata-rata TAT klaim yang dibayar (diajukan→dibayar), klaim tertua yang masih
menunggu (dengan chip SLA 24 jam), jumlah polis berisiko perpanjangan
(≤7 hari/kedaluwarsa — menghitung ulang antrean dari mesin retensi v2.8.12,
bukan implementasi kedua), dan konversi pesanan→diterbitkan 7 hari. Definisi
jujur: skema tidak menyimpan timestamp per tahap, jadi TAT adalah
created_at→updated_at klaim yang selesai, dan jendela kosong menampilkan "—",
bukan 0% palsu (`services/adminMetrics.ts`, modul murni).

**Jam SLA operator (`SlaTimer`).** Setiap baris klaim di antrean Operator
App yang menunggu (SUBMITTED/UNDER_REVIEW) kini membawa chip
"umur / target 24 jam", dan setiap order yang menunggu keputusan membawa
chip 48 jam — emerald = aman, amber = paruh kedua anggaran, rose = jebol.
Warna adalah informasi: operator memprioritaskan berdasarkan angka, bukan
dengan mengingat kapan tiap baris masuk.

**Guard** (`adminMetrics.test.tsx`): definisi TAT/umur per status, rata-rata
hanya baris selesai, ambang SLA (≤½ OK, ≤target WARN, >target BREACH), chip
tiga warna, GWP/konversi berjendela 7 hari (null bila jendela kosong), dan
risiko perpanjangan menunggangi antrean retensi.

## v2.8.13 - 2026-11-11

### Alat agen #2 — QR referral yang bisa di-scan + simulator komisi berbasis riwayat sendiri

Eksekusi roadmap owner poin #5/#6/#7. Catatan: **proposal generator sudah
ada** dan tidak ditulis ulang — `AgentQuoteBuilder` + `quotationSlipPdf`
sudah menghasilkan slip penawaran eksekutif 4 halaman (jsPDF, QR e-quotation
`/q/{code}`, kartu agen, rincian premi, instruksi pembayaran).

**QR referral deep-link (`AgentNetwork`).** Kartu kode referral kini
menampilkan QR dari tautan kanonik yang sama dengan tombol WhatsApp
(`https://myinsurepath.com?ref=KODE`), digenerate lokal paket `qrcode` tanpa
panggilan backend, warna emerald brand, plus tombol **Simpan QR** (unduh PNG
untuk dicetak/stand di lapangan). Prospek scan → site publik memarkir
`?ref=` ke `SUREPATH_REF` → role selection mengikatnya saat pendaftaran —
rantai attribution yang sebelumnya bocor karena refcode harus diketik manual
kini bisa sepenuhnya scan.

**Simulator komisi (`AgentCommission` + `services/commissionSimulator.ts`).**
"Kalau saya tutup 5 polis sebulan, saya dapat apa" — dua input (polis/bulan,
rata-rata premi) dan dua output (komisi bulanan/tahunan), dihitung pada
**rate campuran milik agen sendiri** dari riwayat komisi nyata
(Σcommission/Σpremi atas baris PAID+PENDING; CANCELLED tidak ikut; fallback
rate standar 10% bila riwayat belum terukur). Modul murni: input sampah
ter-clamp (0–500 polis, rate 0–100%), tidak pernah NaN/Infinity.

**Guard** (`commissionSimulator.test.ts`): rate campuran hanya dari baris
ber-langsung, null bila tanpa premi, matematika ter-clamp. Tidak ada
perubahan API/DB/permission.

## v2.8.12 - 2026-11-11

### Lingkar retensi #1 — mesin perpanjangan satu-tap + timeline klaim yang terlihat bergerak

Eksekusi roadmap owner poin #1 dan #2: renewal adalah pendapatan termurah di
asuransi, dan klaim yang transparan adalah yang direkomendasikan orang.

**Mesin perpanjangan (`services/renewalEngine.ts`).** Logika murni: antrean
dari polis ISSUED yang benar-benar punya `end_date`, diurutkan paling genting
dulu (Kedaluwarsa → ≤7 hari "Segera perpanjang" → ≤30 hari "Jatuh tempo
dekat" → sehat), dedupe per nomor polis, toleran tanggal rusak (hasilnya
degradasi ke "tanpa banner", bukan crash). Home Customer App kini punya kartu
Perpanjangan: countdown, label urgensi berwarna, jumlah polis lain yang
mendekati jatuh tempo, dan tombol **Perpanjang** yang memarkir snapshot
kendaraan dari order lama lewat `services/renewalHandoff.ts` (kontrak
validasi, meniru claimHandoff) lalu membuka wizard mobil — wizard mengonsumsi
snapshot sekali di mount, langkah Data Mobil terisi otomatis (brand, model,
tahun, plat, usage, region, provinsi, kondisi), dengan banner "Perpanjangan
polis ORD-… — data kendaraan sudah dimuat". Nasabah tidak lagi memulai dari
nol hanya untuk memperpanjang.

**Timeline klaim (`components/shared/ClaimTimeline.tsx`).** Stepper
Diajukan → Diverifikasi → Disetujui → Dibayar pada setiap baris "Klaim Saya"
— status berjalan berdenyut, REJECTED mendapat chip terminal merah, CLOSED
(row historis) dirender rantai penuh, tanggal Diajukan/Diperbarui ditampilkan
apa adanya (skema hanya menyimpan created_at/updated_at — timeline jujur pada
yang diketahui, tidak mengarang timestamp per tahap). Varian compact untuk
baris daftar, full untuk detail.

**Guard** (`services/__tests__/retention.test.tsx`): batas tier (0/7/8/30/31),
zona waktu kalender (tier berganti di tengah malam, bukan tengah sesi),
kebersihan antrean, validasi prefill (payload rusak tidak pernah sampai ke
wizard), dan keadaan timeline (UNDER_REVIEW=2 langkah, PAID/CLOSED=4,
REJECTED berchip). Tidak ada perubahan API/permission; antarmuka wizard tidak
berubah bagi alur beli baru (tanpa prefill, state awal identik).

## v2.8.11 - 2026-11-11

### Sistem ikon global "Aureate Emerald" — ilustrasi premium, custom, bukan AI slop

Permintaan owner: ikon global dibuat premium, SVG ilustratif custom, dan tidak
berkesan "AI slop".

**Arahan seni baru, satu bahasa untuk seluruh app.** Set fallback baru
`SurePathPremiumIcon` menggantikan set lama "flat playful" (yang memakai wajah
kartun ber-mata-senyum dan mobil mainan) di ketiga titik pemakaian:
`PathyNavIcon`, `ManagedPortalIcon`, dan pratinjau `PortalIconManager`. Aturan
sistemnya tegas dan dikunci test: canvas 48×48 dengan plate gradient emerald
bergeometri identik (rx 13), glyph putih presisi stroke 1.9, bentuk pendukung
mint, dan TEPAT satu aksen emas champagne per ikon — tanpa wajah, tanpa
warna di luar palet sistem. 22 seni (protection, home, wallet, car, document,
payment, bell, people, travel, health, settings, help, bank, library, review,
tier, palette, network, renewal, chart, box, spark) memakai rantai regex yang
sama dengan set lama, jadi semua id navigasi/upload lama tetap bermakna sama.
Gradient memakai `useId()` unik per instance — ikon yang sama dirender
puluhan kali per layar dan id SVG duplikat adalah HTML tidak valid.

**Role selection kini ber-artwork premium.** Tiga kartu tipe akun (Nasabah,
Mitra, Klien Korporat) pada `RoleSelectionScreen` berganti dari SVG generik
berwarna biru/neon-hijau/ungu (bukan warna brand) ke `RoleScene` — adegan
64-canvas dalam bahasa visual yang sama: person+shield, briefcase+growth,
corporate tower+network node. Banner referral di layar yang sama ganti emoji
🔗 menjadi ikon link SVG dan berpindah dari biru ke emerald brand; emoji 👋
pada sapaan `AppSelector` dihapus. Semua ikon tetap murni vektor (tidak ada
raster/efek 3D), dan ikon upload admin (Icon Manager) tetap menimpa fallback
— urutan prioritas tidak berubah.

**Guard design-system baru** (`premiumIcons.test.tsx`): setiap key seni
harus render SVG nyata; semua hex di dalam palet sistem (palet kartun lama
dilarang); id gradient unik antar-instance; routing id→makna ter-pin per
keluarga; ketiga konsumen wajib melewati set premium; tiga `RoleScene`
harus saling berbeda.

## v2.8.21 - 2026-11-11

### App nasabah muncul lagi untuk agen setelah app ditutup dan dibuka ulang

Laporan owner: "sy coba sebagai user agen, setelah sy tutup appsnya dan masuk
lg, saya masuk app nasabah. terjadi lagi" — dan UI itu masih bisa di-zoom.

**Akar masalah: satu akar, dua gejala.** Cold start shell Android/PWA memboot
di '/' (Capacitor membuka index.html, bukan path portal terakhir). Isolation
guard v2.7.57 hanya menjaga territory portal (/custapp, /agapps, /admin, …);
'/' bukan territory mana pun, sehingga catch-all penutup (CustomerRoutes —
sengaja TANPA role guard, "what `if (currentUser)` rendered") merender UI app
nasabah untuk agen. Dokumen yang dirender adalah index.html (situs publik,
tanpa `data-sp-app`), bukan entry portal — jadi lock zoom v2.8.10 pun tidak
aktif di atasnya: agen melihat "app nasabah yang bisa di-zoom". Fix v2.8.9
menutup URL territory; '/' lolos dari keduanya.

**Kini guard memantulkan '/' juga.** User yang sudah masuk (kecuali admin —
CMS-nya memang catch-all di semua pathname) yang membuka '/' atau '/index.html'
dipantulkan ke portal miliknya (resolvePortalPath) sebelum modul portal mana
pun mengklaim: agen → /agapps, customer → /custapp, B2B → /b2bapps, multi-app
→ /select-app. Halaman publik (/q, /review, /payment) dan halaman marketing
tetap bebas untuk semua role. Delapan unit test guard baru mengunci perilaku
ini, termasuk regresi v2.8.9 (agen di /custapp).

**Hardening zoom native.** `android.zoomEnabled: false` kini disematkan
eksplisit di capacitor.config.ts DAN salinan generated Android
(android/app/src/main/assets/capacitor.config.json — build CI native tidak
menjalankan `cap sync`, jadi salinan itu yang dibaca APK). appViewport juga
memeriksa ulang shell saat `load` + 300 ms: injeksi bridge Capacitor yang
tiba setelah evaluasi modul tidak lagi bisa meninggalkan WebView bisa
di-zoom; `apply()` no-op bila kondisi sudah aktif, jadi situs publik di tab
browser tetap zoomable demi WCAG 1.4.4 (keputusan v2.8.10 tidak berubah).

Tidak ada perubahan API, auth, bisnis logika, atau skema DB; APP_VERSION tidak
di-bump agar sesi ter-simpan tidak dipaksa logout.

## v2.8.10 - 2026-11-11

### Portal app terkunci seperti aplikasi native — tidak bisa di-zoom, full screen

Komplain owner: "di apps mobile semua bisa di zoom, jadi aneh — harusnya
bertindak just as an app yang tidak bisa di zoom in/out dan clearly on full
screen mode."

**Akar masalah.** Lock viewport yang sudah ada (`services/appViewport.ts`)
hanya aktif saat halaman benar-benar berjalan sebagai installed PWA
(`display-mode: standalone` dst.) atau build Capacitor; di tab browser biasa
keempat portal sengaja dibiarkan zoomable demi WCAG 1.4.4 (keputusan lama).
Owner membuka portal di tab browser, jadi pinch-zoom dan double-tap zoom tetap
hidup dan halaman terasa seperti website, bukan app.

**Kini portal app selalu terkunci (admin, agent, customer, operator).** Keempat
entry memakai `<html data-sp-app>` — deklarasi di HTML, bukan di JS — sehingga
lock tidak bergantung cara halaman dibuka: tab browser, PWA ter-install, atau
WebView Android semuanya menerima viewport
`maximum-scale=1.0, user-scalable=no, viewport-fit=cover`, class
`sp-app-locked`, pemblokiran gesture iOS (`gesturestart/change/end`), dan blok
ctrl/⌘+scroll. CSS `sp-app-locked` naik dari `touch-action: manipulation` ke
`touch-action: pan-x pan-y` — pinch kini ditolak di level CSS pula
(touch-action diselesaikan sebagai intersection rantai ancestor, descendant
tidak bisa menyalakan ulang zoom; double-tap zoom juga tidak termasuk gesture
yang diizinkan) — plus padding `env(safe-area-inset-top/left/right)` agar
konten tidak terbenam status bar/notch (iOS black-translucent, Android
edge-to-edge) tanpa menghitung inset bawah dua kali (itu tetap di
`.sp-modern-app`). Rubber band/pull-to-refresh tetap mati. Situs publik
(index.html) sengaja tetap zoomable — di situlah WCAG 1.4.4 paling relevan dan
pengunjung tidak punya app chrome; kebutuhan teks lebih besar di dalam portal
dilayani OS (display size / zoom aksesibilitas). Wrapper Android (Capacitor)
sudah non-zoomable secara default (`zoomableWebView=false`) — tidak diubah.
Tidak ada perubahan API, auth, bisnis logika, atau permission.

Untuk pengalaman penuh "app", pasang portal dari browser (Install / Add to
Home Screen) — portal terbuka tanpa chrome browser (standalone; iOS
black-translucent status bar).

## v2.8.9 - 2026-11-11

### Jejak aktivitas yang menjawab "apa yang dikerjakan" + agen terkunci di app agen + referral sinkron database

Tiga perbaikan atas komplain owner (11 Nov 2026).

**Log admin sekarang jelas (komplain: hanya "Get My Notifications" tanpa
detail).** Aksi polling notifikasi yang dinyalakan timer tiap portal terbuka
(30–60 detik sekali, ratusan baris per jam per perangkat) tidak ditulis lagi
ke jejak — kebisingannya menenggelamkan aksi bermakna, termasuk kolom "Paling
Sering" di ringkasan. Setiap baris jejak kini membawa kolom `detail`: ringkasan
apa yang dikerjakan (nomor order, email target, status, jumlah), dibangun
dispatcher gateway HANYA dari whitelist kunci aman — stance privasi tidak
berubah, NIK/foto/kata sandi tetap tidak pernah disalin. Kolom Target juga
kini mengenali seluruh kunci pengenal umum (dulu hanya 5, mayoritas baris
kosong). CMS (Jejak Aktivitas → rinci) menampilkan kolom Detail menggantikan
kolom Parameter yang dulu hanya berisi nama kunci. Migration menambah kolom
`sp_activity_log.detail`.

**Agen tidak bisa lagi berpindah ke app nasabah (komplain: kadang masih
terjadi).** Satu-satunya jalan agen masuk app nasabah adalah `allowed_apps`
yang mengandung 'CUSTOMER' — array basi dari backfill lama atau hibah manual:
itu yang membuat kartu "Customer App" muncul di selector, guard mengizinkan
/custapp, dan (terburuk) `hasAppAccess` menolak agen di /agapps sehingga
catch-all CustomerPortal justru merender di URL milik agen. Kini
`effectiveAppsFor`/`hasAppAccess`/guard memakai satu aturan role-authoritative
dari routeHelpers: agen hanya berada di app agen, hibah 'CUSTOMER' diabaikan
di semua titik; selector memakai daftar yang sama (entri raw-role nama lama
tidak lagi menjadi kartu hantu). Di server, migration membersihkan 'CUSTOMER'
dari allowed_apps baris AGENT dan trigger `sync_allowed_apps_with_role`
diperluas menegakkannya permanen — admin_update_user tidak bisa
mengintroduksi ulang drift.

**Referral tidak lagi gugup (komplain: kode upline di app tidak sinkron
dengan database, downline tidak masuk).** Tiga akar masalah ditutup:
(1) lookup upline memakai `.or().maybeSingle()` — satu kode dicocokkan lebih
dari satu baris (agent_code 4 digit berbenturan) dan lookup gagal SENYAP;
kini kandidat diambil semua dan pemenang dipilih deterministik
(`pickUplineMatch`: referral_code → agent_code → terlama), termasuk di
pembuatan mitra oleh admin; (2) benturan kode dicegah — data lama didedupe
migration, unique index dipasang pada agent_code & referral_code, dan
pembangkit kode baru memverifikasi keunikan sebelum insert (format tetap
persis, pembangkit kriptografis dari codes.ts); (3) app agen kini membaca
kode rujukan langsung dari database (`referral_code` kanonik, dibackfill
dari agent_code) alih-alih memakai salinan sesi yang bisa basi atau fallback
lokal yang difabrikasi — kode yang dibagikan pasti sama dengan yang
dicocokkan server, dan pencocokan juga case-insensitive.

Deploy: edge function `data-gateway` berubah (detail, noise-skip, referral,
kode unik) dan migration harus diterapkan — keduanya berjalan otomatis lewat
integrasi Supabase-GitHub saat merge ke main.

## v2.8.8 - 2026-11-11

### Order unit B2B (mobil & alat berat) + kata sandi manual permanen + watermark & proteksi layar admin

Tiga permintaan owner (11 Nov 2026): order kendaraan satuan dari portal B2B
memakai rate/skema yang ada, kata sandi manual B2B yang tidak dipaksa reset,
serta penguatan dashboard admin (klik animation, watermark logo, anti-print).

**Order Unit di portal B2B — mobil, motor, dan alat berat**

- Layar baru "Buat → Order Unit" (`B2BUnitOrder`): pilih kelas kendaraan
  (Mobil / Motor / Alat Berat), isi unit (merk, tipe, tahun), plat & wilayah
  untuk deteksi zona (override manual tersedia), TSI, tenor, dan data
  nasabah/kontrak — lalu submit satu order tanpa spreadsheet.
- Preview premi live memakai mesin rating yang sama dengan impor massal
  (`buildLineItem`/`calcBulkPremium`) dan flag yang sama (zona tak terdeteksi,
  OTR kosong, dsb.). Server tetap menghitung ulang otoritatif lewat
  `b2b_bulk_create_batch` — order satuan = batch 1 item, jadi invoice Xendit
  per batch, status DRAFT→…→ISSUED, dan penerbitan polis induk semuanya
  berjalan di jalur yang sudah teruji tanpa aksi gateway baru.
- Rate alat berat (0.85%), rate pickup/truk per zona, diskon standar/heavy,
  biaya admin per kelas (25rb/45rb/65rb), dan minimum premi semuanya tetap
  satu sumber: `sp_b2b_fleet_rate_sets`, dapat diubah kapan pun admin lewat
  CMS → Katalog & Harga → Rate Fleet B2B (versi + aktivasi). Kartu skema aktif
  ditampilkan di form supaya klien melihat dasar harganya.
- Master Admin tetap mode pantau: tidak bisa membuat order (konsisten dengan
  Pengajuan Baru/Impor Massal).

**Kata sandi manual B2B berlaku permanen**

- `admin_create_b2b_user` (mode password) tidak lagi menyetel
  `must_change_password` — pengguna korporat langsung login dengan sandi yang
  di-set MASTER_ADMIN, tanpa email reset. Parameter `require_change: true`
  tersedia bila perilaku lama dibutuhkan.
- `admin_set_mitra_temp_password` kini menerima target `B2B_CLIENT` (default
  tanpa wajib ganti, selaras di atas) + parameter kata sandi kustom opsional;
  layar Pengguna Korporat mendapat tombol "Setel Sandi" per pengguna — sandi
  baru juga berlaku permanen dan tampil sekali di banner kuning.
- Teks wizard/banner (AddUserWizard, B2BAdminView) disesuaikan; AGENT dan user
  internal mempertahankan perilaku wajib ganti. 9 test baru di
  `mitraAccounts.test.ts` mengunci kontrak ini (30 test modul, semua lulus).
- Catatan deploy: perubahan ada di edge function `data-gateway` — perlu
  deploy Supabase seperti biasa.

**Dashboard admin: klik animation, watermark, anti-printscreen**

- Klik animation global: elemen interaktif mengecil halus (scale 0.97) saat
  ditekan, di admin (`sp-admin-root`) dan portal B2B (`sp-b2b-root`),
  hormat `prefers-reduced-motion` (portal-modernization.css §5b).
- Watermark logo SurePath di dashboard admin: fixed, transparan (~5%),
  non-interaktif, di atas konten di bawah modal — mengikuti logo kustom yang
  diunggah admin di Pengaturan.
- Anti-printscreen/anti-print (deteren level UX, bukan keamanan absolut —
  catatan anti-inspect lama di index.html tetap jadi pegangan): PrintScreen
  menampilkan shield + menimpa clipboard; Ctrl/Cmd+P diblokir; `@media print`
  menyembunyikan seluruh root admin dan menggantinya dengan satu baris
  penjelasan.

## v2.8.7 - 2026-11-11

### Status satu bahasa lintas app: lib/statusMeta jadi sumber tunggal + badge berbentuk (ikon)

Port sisa kerja branch desain v3 (v2.7.20, tertinggal dari rebuild
v2.7.35–v2.8.6) yang masih relevan di atas main v2.8.6. Audit menunjukkan
konsolidasi status lama hanya menjangkau 3 file (adminUI, AdminViews,
OperatorOrders); lima render site lain masih membawa salinan warna sendiri
untuk status yang sama.

**Badge status kini satu sumber di semua app**

- `AgentOrderStatus` (Mitra), `PolicyOrdersAdmin` (Admin), `InsurerOrders`
  (list + sheet) dan `InsurerDashboard` (status pill) tidak lagi memetakan
  warna/label sendiri — semuanya membaca `lib/statusMeta`. Untuk ISSUED,
  Mitra sebelumnya menampilkan "Polis Terbit" hijau ds-green sementara
  Admin/Operator "Polis Aktif" emerald; kini sama.
- `AdminStatusBadge` merender ikon bentuk dari statusMeta (aria-hidden):
  status tetap terbaca bagi pengguna buta warna dan ketika dua status
  berbagi keluarga warna.

**Perbaikan pada peta itu sendiri**

- Bug v2.8.6: ORDER `SUBMITTED` dan `UNDER_REVIEW` punya badgeClass persis
  sama (amber) — dua status berbeda tak terbedakan. UNDER_REVIEW kini biru,
  selaras dengan peta klaim.
- `ISSUED` dan `PAID` sedikit lebih pekat agar tidak identik dengan
  `APPROVED`; ikon tiap status dibuat unik per peta (Clock/Eye/CheckCircle/
  FileText/XCircle/Ban/AlertCircle/BadgeCheck).
- `CLAIM_STATUS_META` menambah `CLOSED` (ada di union `SpClaim['status']`,
  sebelumnya hanya dipetakan lokal di AgentClaims).
- Test baru `services/__tests__/statusMeta.test.ts`: peta menutup semua
  union dbTypes (gagal kompilasi jika union bertambah), badgeClass valid,
  tidak ada dua status dengan warna/ikon identik, fallback aman.

**Drift versi ditutup total**

- `package.json` tertinggal di "2.7.17" padahal app sudah 2.8.6 — kini ikut
  disinkronkan. `scripts/sync-android-version.mjs` menjaga ketiga sumber
  (src/version.ts, build.gradle, package.json); mode `--check` gagal jika
  salah satu melenceng.

## v2.8.6 - 2026-11-11

### B2B: login korporat premium + portal yang jujur soal kegagalan data

Port dari PR #371 yang ditutup (branch lama berbasis v2.7.55 tertinggal dari
desain ulang v2.8.3–v2.8.5) — dua bagian yang masih relevan dipindahkan ke
branch baru dari main v2.8.5.

**Login B2B premium (split desktop + transisi wipe)**

- Layout split di desktop: panel brand hijau bertema buku besar (motif garis
  ledger, tiga nilai produk: pengajuan satuan & impor armada, penawaran & PDF,
  status transparan) di kiri; kartu kaca tetap di kanan — di mobile layout lama
  dipertahankan.
- Saat login berhasil: panel hijau **menyapu layar dari kiri ke kanan**
  ("Selamat datang kembali" + progress bar) sebelum portal termuat di
  bawahnya — terbaca sebagai login menyerahkan kendali ke portal. Semua
  animasi hormat `prefers-reduced-motion`.
- Logika autentifikasi tidak disentuh: pengecualian MASTER_ADMIN (mode pantau
  v2.8.1), paksa ganti sandi `must_change_password` via email reset, dan
  penolakan role lain tetap persis perilaku main.

**Portal B2B — gagal muat tidak lagi menyamar jadi "kosong"**

- `getB2BSubmissions`, `getAllB2BSubmissions`, `getB2BQuotes`,
  `getAllB2BQuotes` (services/website.ts) dan `getB2BBulkBatches`
  (services/b2bBulk.ts) kini **melempar error** alih-alih menelan jadi `[]`.
  Array kosong terbaca "belum ada data" dan menyembunyikan kegagalan dari
  klien; try/catch yang sudah ada di B2BSubmissions ternyata tidak pernah
  terpicu karena itu.
- **B2BPortal** menangkap kegagalan → **B2BDashboard** menampilkan banner
  amber "Sebagian data dashboard belum dapat dimuat" + tombol **Coba lagi**
  (angka KPI bisa jadi tidak lengkap — jujur soal itu).
- **B2BQuotes** dan **B2BBulkBatches** (keduanya memuat data sendiri) dapat
  try/catch + panel error dengan Coba lagi, menyamai pola yang sudah ada di
  B2BSubmissions. B2BAdminView sudah aman (catch-nya sendiri).

Verifikasi: eslint file terubah 0 error (warning deps pre-existing); vitest
`services/__tests__/` penuh — 51 file lolos, 3 gagal = pre-existing lokal
(theme/pwaInstall/onboardingIllustrations), bukan regresi. Versi `2.8.6`,
Android `versionCode 63`.

## v2.8.5 - 2026-11-07

### Admin: Unified AddUserWizard + KYC Matrix + Animated Charts (PR #1 dari 2)

**Masalah user yang ditangani**: "Untuk penambahan mitra dan penambahan user,
jika di klik tambah tampilannya jelek dan ga bs bikin pass manual. Perbaiki
dan sesuaikan kyc yg dibutuhkan untuk masing2 roles atau mitra.. lalu untuk
b2b jg sesuaikan."

**3 modal lama dengan 3 visual language berbeda** (AddMitraModal, AddInternalUserModal,
UsersSection inline di B2B) → **satu AddUserWizard** 5-step yang mendispatch
ke action backend yang tepat berdasarkan role.

#### Database foundation
- **Migration `20261107120000_kyc_docs_column_and_bucket.sql`**:
  - `ALTER TABLE sp_users ADD COLUMN kyc_docs jsonb DEFAULT '{}'`
  - Bucket privat `kyc-documents` (10MB cap, JPG/PNG/WebP/PDF)
  - RLS policy `service_role only` untuk SELECT/INSERT/UPDATE/DELETE
    (admin baca via signed URL yang gateway buat setelah role check)
- **Gateway actions baru** di `mitraAccounts.ts`:
  - `admin_upload_kyc_file`: base64 upload (max 3MB raw), validasi MIME +
    doc_type whitelist, merge entry ke sp_users.kyc_docs
  - `admin_get_kyc_doc_url`: signed URL 5-menit untuk baca dokumen

#### Primitives (components/admin/wizard/ui.tsx, 440 lines)
- `SmoothModal` — scale + slide enter, backdrop blur fade, esc/body-scroll-lock
- `StepIndicator` — pill progress (click-back ke step done, no skip forward)
- `FileUploadField` — click + drag-drop, preview thumbnail, inline progress,
  size/MIME validation, clear button
- `PasswordField` — animated strength meter (ease-out color-mix), visibility
  toggle, "Generate kuat" button, copy clipboard
- `RoleCard` — big visual picker dengan portal label + perms preview,
  check-pop animation on select
- `WizardButton` — ripple pada press, hover lift+shadow
- CSS keyframes: backdrop-in, panel-in/out, step-forward/back, pulse,
  pop-check, ripple. All respect `prefers-reduced-motion`.

#### KYC Matrix (components/admin/wizard/kycMatrix.ts, 325 lines)
Per-role identitas fields + document requirements:

| Role | Required Fields | Required Docs |
|---|---|---|
| Mitra | nama, email, phone, KTP, alamat, bank+rekening, nama rek, NPWP | KTP, NPWP |
| Admin/Master | nama, email, phone, NIP, department | KTP |
| Finance L1/L2/L3 | nama, email, phone, NIP, dept, approval_limit | KTP |
| Operator | nama, email, phone, NIP, assigned_insurer | KTP |
| Insurance Admin | nama, email, phone, NIP, assigned_insurer | KTP, surat penunjukan insurer |
| B2B Client | pic_name/email/phone/KTP, company_name, NIB, NPWP perusahaan, industri, alamat | NPWP perusahaan, NIB/SIUP, KTP PIC |

ROLE_META mendefinisikan: action backend, caller role yang diizinkan,
icon, accent color, portal path, canSetManualPassword flag.

#### AddUserWizard (580 lines)
5-step unified flow:
1. **Role** — visual card grid, filtered berdasarkan callerRole
2. **Identitas** — fields dinamis dari FIELD_MATRIX[role]
3. **Dokumen KYC** — files dari DOC_MATRIX[role], FileUploadField per-doc
4. **Akses** — invite vs manual password (dengan PasswordField strength meter)
5. **Review** — summary dengan edit-back per section + "Buat"

Submit flow: create user via createMitra/createInternalUser/adminCreateB2BUser
→ get user_id → upload each file via uploadKycFile sequential. Partial
upload failures dilaporkan via onCreated docErrors (user tetap dibuat).

#### Replaced
- `AddMitraModal` di `AgentManagementView` (deleted ~170 lines)
- `AddInternalUserModal` di `UserManagementView` (deleted ~210 lines)
- Inline form di B2B `UsersSection` (deleted ~120 lines)

Semua tiga jalur sekarang memanggil `AddUserWizard` dengan `defaultRole`
berbeda (AGENT / ADMIN|FINANCE / B2B_CLIENT). Operator tetap bisa ganti
role di step 0 jika berubah pikiran.

#### Charts animated theme
`AdminDashboard` Financial Intelligence section:
- Custom `AdmChartTooltip` (card brand-consistent dengan left accent stripe,
  fade-up animation, tabular numerals) menggantikan recharts default
- AreaChart: `animationDuration=900` ease-out, activeDot dengan white ring,
  cursor dashed 3-3 tipis
- PieChart: `animationBegin=120` (slight stagger), center label total
  pesanan + "Pesanan" caption, hover slices via custom tooltip
- `strokeWidth=2.5` consistent brand green #076653

#### Service wrapper
`services/kyc.ts`: `uploadKycFile` (base64 encode + gateway call), 3MB cap
client-side validation, MIME allowlist, file→base64 chunked untuk avoid
stack overflow pada file besar. `getKycDocSignedUrl` untuk preview.

### Deploy steps (manual — tidak otomatis di Vercel merge)
1. Apply DB migration: `supabase db push` atau via Supabase MCP (session ini
   timeout di approval prompt, jadi user perlu run manual atau approve via
   Supabase dashboard)
2. Deploy edge function: `supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi`

### Verifikasi
- tsc 0 error
- eslint 2 warning (pola existing)
- vitest 639/639 pass (termasuk `adminDesignFloor` 11px + light-surface guards)
- vite build sukses

### Follow-up PR #2 (dashboards marketing/sales/business enhance)
Scope terpisah sesuai pilihan "Full dalam 2 PR terpisah". PR #2 akan handle:
- MarketingDashboard: funnel viz, handler leaderboard sparkline, B2B pipeline Kanban
- SalesDashboard (new): combined view agents + B2B, top performers, revenue breakdown
- BusinessSupportDashboard: SLA metrics, ticket queue priority sort

## v2.8.4 — 2026-11-07

### Admin Dashboard: evolution pass (polish + context + intelligence)

Admin dashboard di-upgrade **di tempat** — bukan redesign ulang. Struktur
existing (hero editorial, 2 attention cards, 4 KPI, financial charts,
pesanan terbaru, mitra terbaik, aktivitas feed, calendar jatuh tempo,
tugas saya) semua dipertahankan. Yang berubah: polish, context, dan
beberapa fitur baru untuk operator sehari-hari.

**Primitives baru** (`components/admin/dashboard/ui.tsx`):
- `AdminCountUp` — smooth 0→value tween (ease-out-quart 800ms), reduced-
  motion honored.
- `AdminSkeleton` + variants (Hero/KpiRow/Table) — shimmer indigo-tinted
  yang mirror shape yang diganti.
- `AdminPill` + `AdminAgePill` — tone semantic, age-smart (fresh < 2h
  neutral, 2-6h accent, 6-24h warn, >24h danger).
- `AdminLiveDot` — pulsing status dot (emerald segar, amber stale > 30s).
- `AdminRangeToggle` — pill-group yang mengganti `<select>` hero.
- `AdminToastProvider` + `useAdminToast()` — top-right stack, aria-live.
- `AdminCommandPalette` — standalone (tidak dipakai di shell karena
  existing palette sudah ada; disediakan untuk konsumsi future).
- `AdminFocusBar` — sticky single-row urgent alert, dismissible per
  session.
- `AdminSidePanel` — right-slide drawer dengan Esc + backdrop close.
- `AdminSparkline` — pure SVG, 7-hari inline untuk KPI cards.

**Hero section** (`AdminDashboard.tsx`):
- Greeting kontekstual shift-aware: pagi menyebut antrean semalam, siang
  menyebut ajuan + penarikan besar, sore ringkas rangkum hari.
- `AdminCountUp` pada angka premi (0 → Rp X dalam 800ms).
- `AdminLiveDot` pulsing di sebelah "diperbarui" (amber jika > 30 detik).
- `AdminRangeToggle` 30h/90h/1th pill group ganti `<select>` native.
- Skeleton hero + 2 KPI row saat initial boot load (bukan blank).

**Focus bar sticky**: muncul di atas hero kalau ada > 0 approval menumpuk
> 24 jam. Dismissible per-session. Tombol "Buka antrean" langsung ke
`approvals` view.

**KPI cards sekunder**: inline sparkline 7-hari untuk metric yang punya
per-day data (orders, claims, withdrawals). Mitra Aktif tetap tanpa
sparkline (tidak meaningful day-over-day).

**Pesanan Terbaru table**:
- Row hover accent gradient stripe (indigo→lime, 3px, 220ms ease).
- Overdue badge auto (`AdminAgePill` warn/danger) di row dengan status
  SUBMITTED/UNDER_REVIEW yang menunggu > 24 jam.

**Tugas Saya queue**:
- Smart sort: `age × 0.6 + amount × 0.4` — Rp 10jt yang 2 jam lagi
  berada di atas Rp 500K yang 5 jam.
- `AdminAgePill` tone-mapped per hours waited.
- Inline chevron button (bukan hanya baris yang clickable).

**Calendar jatuh tempo**: tiap hari dengan polis jatuh tempo kini
clickable. Side panel kanan menampilkan daftar polis berakhir hari itu
(nama nasabah, nomor polis, premi, status).

**Shell integration**: `AdminPortal` sekarang dibungkus `AdminToastProvider`
sehingga view mana pun bisa panggil `useAdminToast()` untuk feedback
sukses/error/info tanpa alert/inline bar.

**A11y**:
- `prefers-reduced-motion` honored semua animation (countup, skeleton,
  stagger, ripple).
- Skeleton `role="status"`, toast `aria-live="polite"`, palette/panel
  `role="dialog"`.
- Range toggle `role="radiogroup"` dengan `role="radio"` + `aria-checked`.
- Focus bar `role="alert"`.

**Data flow tidak berubah**: `buildDashboardModel()` + semua props sama.
Primitives tambahan tidak melakukan fetch baru; sparkline derive dari
array orders/claims/withdrawals yang sudah di-fetch oleh AdminPortal
(zero new gateway calls).

Verifikasi: tsc 0 error, eslint 2 warning (pola existing dependencies),
vitest 639/639 pass (termasuk `adminDesignFloor` yang guard typography
floor 11px), vite build sukses, screenshot dashboard + palette confirmed.

## v2.8.3 — 2026-11-06

### B2B Portal: full dashboard refresh (glassmorphism, Mercury tables)

Portal B2B (`/b2bapps`) diubah total dari shell mobile-first consumer app
ke dashboard enterprise desktop-first. User korporat (multifinance, admin
perusahaan) buka portal dari laptop — layout lama dengan `max-w-lg`
column di tengah + bottom tab bar HP terasa "apps" bukan "dashboard".

**Shell baru** (`components/b2b/dashboard/ui.tsx` — satu file design system):
- Sidebar kiri 240px dengan glass transparan indigo (`rgba(255,255,255,0.78)` +
  backdrop-blur 24px), drawer dari kiri di <lg. Grouped nav dengan sub-items
  (Pengajuan→Satuan/Massal, Buat→Pengajuan Baru/Impor Massal), active state
  gradient indigo, badge count real-time untuk Pengajuan+Penawaran.
- Topbar 64px dengan breadcrumb path (Portal B2B › Section › Subsection),
  Pathy CTA (tombol emerald gradient ganti FAB floating 56px lama),
  bell/theme/mobile menu button.
- Ambient background: dot grid indigo + dua drifting radial blobs
  (emerald + indigo) — lanjutan dari B2BLogin yang baru.
- Primitives shared: `B2BGlass`, `B2BKpi`, `B2BPill`, `B2BTable`,
  `B2BSidePanel`, `B2BSectionHeader`, `B2BSearchInput`, `B2BButton`.

**Dashboard home** (`B2BDashboard.tsx`, replace `B2BHome.tsx`):
- Hero line dengan company name (gradient indigo→emerald text), role
  indicator, quick-action buttons (Pengajuan Baru / Impor Massal).
- KPI strip 4 kartu flat glass: Menunggu Review, Penawaran Aktif, Polis
  Terbit, Unit Armada — mono JetBrains numerals, icon ring indigo, tone
  semantic (warn/accent/success/default).
- 2-column grid: Pengajuan Terbaru table (2/3) + Open Quotes callout
  panel + Pathy quick-launch panel (1/3).
- Bulk batches full-width table row saat ada batch.

**List screens** (`B2BSubmissions`, `B2BQuotes`, `B2BBulkBatches`):
- Mercury-style data tables (hairline divider, hover indigo-50 highlight,
  click row → side panel detail).
- Status pill tone-mapped (warn/info/accent/success/danger).
- Search input + filter chips scoped per-panel.
- Detail panel kanan (`B2BSidePanel`) dengan Esc + backdrop close, 480px
  width di desktop, full-width di mobile.
- B2BBulkBatches detail view: totals grid 4-kolom (Gross/Diskon/Admin/Total),
  action buttons inline di header, items table full-width.

**Create flows** (`B2BNewSubmission`, `B2BBulkImport`):
- Container diperlebar dari `max-w-lg` ke `max-w-4xl`/`max-w-5xl` + glass
  card wrapper. Internal step logic + form validation unchanged.

**Profile** (`B2BProfile`):
- 2-column layout: form 2/3 kiri, identity card 1/3 kanan.
- Avatar emerald gradient, pill "B2B Client", contact rows (mail/phone/industry).
- Master-admin monitor view: single identity card + scope explanation.

**Pathy launcher** pindah dari FAB bottom-right ke tombol di topbar +
quick-launch panel di dashboard home — hemat viewport, konsisten dengan
pola dashboard enterprise.

### Polish pass — animated micro-interactions + nice-to-haves

- **Skeleton loading** (`B2BSkeleton`, `B2BTableSkeleton`, `B2BKpiSkeleton`):
  shimmering indigo-tinted placeholders yang match shape elemen nyata,
  bukan grey slug generik. Dipakai saat initial dashboard fetch dan di
  semua table list screens.
- **CountUp animation**: KPI numerals animate 0→value dengan ease-out-quart
  700ms saat pertama kali render. Respect prefers-reduced-motion.
- **Toast system** (`B2BToastProvider` + `useB2BToast()` hook): top-right
  stack, max 3 pesan, auto-dismiss 3.5s, slide-in dari atas dengan fade.
  Wired ke save profile, accept/reject quote, create invoice.
- **Ripple effect**: tombol primary/danger/success tunjukin pointer-origin
  ripple on press; subtle lift (`-translate-y-0.5`) + shadow on hover.
- **Row hover accent**: stripe gradient indigo→emerald glide dari kiri
  pada table row hover (3px). Lift tanpa biaya layout shift.
- **Stagger animation**: KPI cards dan table rows muncul dengan stagger
  40-240ms (`b2b-stagger` class + nth-child delays).
- **Command palette ⌘K / Ctrl+K**: hidden power feature untuk quick-jump
  ke nav section. Search, arrow-key nav, Enter pilih, Esc close. Hint
  tombol visible di topbar (`⌘K` kbd) untuk discoverability.
- **Enhanced side panel**: TLS slide-in dari kanan (`b2b-slide-in-right`
  keyframe), background blur-2px backdrop, Esc close.
- **Sleek font tuning**: `font-feature-settings: "ss01","cv11","cv09","liga"`
  di `.sp-b2b-root` scope + tabular-nums + lnum untuk `.b2b-numerals`
  class. Antialiased, legibility rendering.
- **Scoped thin scrollbars** (`.b2b-scroll`) Firefox + WebKit, tipis
  dengan tint indigo-18%.
- **A11y**: `prefers-reduced-motion` honored untuk semua animation.
  Skeleton punya `role="status"` + `aria-busy="true"`. Toast punya
  `aria-live="polite"`. Command palette `role="dialog"`.

Data fetching, gateway calls, auth, Supabase service, dan PWA tidak
berubah — hanya chrome + layout. `B2BLogin` (glassmorphism indigo yang
baru dirilis v2.8.2) tetap. B2BHome.tsx dihapus.

Verifikasi: tsc 0 error, eslint 5 warning (pola existing), vitest 639/639
pass, vite build sukses, screenshot desktop (dashboard/submissions/quotes/
profile) + mobile drawer confirmed.

## v2.8.2 — 2026-11-06

### Insurer Portal: redesign Dashboard + Login (hybrid "Brand hero + Mercury data")

Dua layar paling impactful dari Insurer Portal di-redesign dengan arahan
yang dipilih owner setelah review dua opsi di figcraft: **hero branded
emerald (Option B) + KPI/list enterprise Mercury-style (Option A)**.

- **Shared `InsurerHero`** component baru (`components/insurer/InsurerHero.tsx`):
  gradient emerald-900→700 dengan concentric rings dekoratif, pulsing
  status dot, ExtraBold insurer name, chip row (`InsurerHeroChip` helper).
  Reusable di tab lain yang butuh "command center" feel.
- **Dashboard** (`InsurerDashboard.tsx`): hero branded di atas, KPI 2x2
  flat white dengan mono JetBrains numerals + status dot semantik, Total
  Premi sebagai dark-navy block (#0F172A) dengan mono white, recent orders
  sebagai divider-separated rows (bukan card individual lagi) dengan mono
  order# dan semantic pill — data-forward, cepat scan.
- **Login** (`InsurerLogin.tsx`): split-screen di desktop (branded panel
  kiri dengan feature bullets + white card login kanan), compact branded
  header di mobile. Gradient emerald button, mono input, enter-to-submit,
  Kembali + Insurer Session chips konsisten. Mengganti palette ungu-oranye
  yang lama ke emerald-only agar sejalan dengan brand SurePath.

Data fetching, handlers, dan auth flow TIDAK berubah — hanya presentasi.
Verifikasi: tsc 0 error, eslint bersih, vite build sukses, screenshot
mobile+desktop confirmed.

**Follow-up v2.7.60** (akan menyusul di PR terpisah): Orders, Claims,
Payments, Profile, BulkBatches, Notifications — menerapkan pola Mercury
list yang sama agar seluruh portal konsisten dengan arahan baru.

## v2.7.58 — 2026-11-05

### Tambah user password manual + Kredit manual komisi/koin (four-eyes) + UX modal

Tiga direktif owner digabung dalam satu rilis — semua di Admin CMS:

**A. Admin Dashboard: tambah pengguna internal dengan kata sandi manual.**
Sebelum ini modal "Tambah Admin Baru" hanya punya mode email-undangan;
pola mode `password` yang sudah ada untuk Mitra & B2B tidak tersedia untuk
ADMIN/FINANCE/OPERATOR/INSURANCE_ADMIN. Ditambahkan aksi gateway baru
`admin_create_internal_user` (dua mode `invite` + `password`, mode password
MASTER_ADMIN only) dan modal `AddInternalUserModal` yang mencerminkan pola
AddMitraModal: role picker dengan matriks eskalasi (MASTER_ADMIN/ADMIN
hanya bisa dibuat MASTER_ADMIN), input sandi dengan kebijakan min 10 + 3
dari 4 kelas karakter, serta `CredentialModal` sekali-tampil (sandi tidak
disimpan di mana pun). Label tombol pemicu di menu Kelola Akun berubah dari
"Tambah Admin" menjadi "Tambah Pengguna".

**B. Finance: Kredit manual komisi & koin (four-eyes approval).** Untuk
polis yang ditutup mitra di luar aplikasi (telepon, kunjungan, mitra
institusi). Alurnya:
- DB: tabel baru `sp_manual_commission_requests` dengan deny-all RLS,
  CHECK constraint four-eyes (`decided_by <> requested_by`) dan status
  terbatas `PENDING → APPROVED → APPLIED` atau `PENDING → REJECTED`.
- Gateway: 3 aksi baru di `manualCommission.ts`
  - `finance_request_manual_commission` (FINANCE_ROLES — tidak termasuk
    OPERATOR, konsisten dengan gerbang wallet)
  - `admin_list_manual_commission_requests` (FINANCE_ROLES + MASTER_ADMIN)
  - `master_decide_manual_commission` (MASTER_ADMIN only; approve memanggil
    `credit_agent_wallet` RPC + `sp_coin_ledger` + `increment_coins_balance`,
    lalu pindah ke APPLIED dan menyimpan `applied_wallet_tx_id` sebagai
    audit link; reject wajib alasan min 5 karakter)
- UI: dua view baru di grup Keuangan → Komisi
  - **Kredit Manual** (`manual_credit`, Finance/Admin/MASTER_ADMIN): form
    pengajuan dengan agent picker (search), nominal IDR + koin, nomor
    polis referensi, alasan wajib (min 10 karakter), plus tabel
    permintaan milik caller dengan status real-time.
  - **Approval Kredit Manual** (`credit_approvals`, MASTER_ADMIN only):
    antrean PENDING + tab riwayat. Tombol Setujui/Tolak dimatikan untuk
    permintaan yang diajukan caller sendiri (four-eyes UX).
- Notifikasi: MASTER_ADMIN menerima lonceng CMS + Telegram tiap request
  baru; requester & mitra diberi tahu saat disetujui/ditolak.
- 18 test baru (`services/__tests__/manualCommission.test.ts`): gerbang
  peran, validasi, four-eyes anti-self-approve, dan jalur approve
  memanggil RPC yang benar.

**C. UX modal — fix "lembaran hitam".** Owner menyebut modal yang terbuka
dari CMS punya backdrop terlalu gelap dan ukuran tidak user-friendly.
Dibuat wrapper terpadu `components/admin/shared/AdminModal.tsx`:
- Backdrop standar `bg-slate-900/40 dark:bg-slate-950/55 backdrop-blur-[3px]`
  (lebih lembut dari `bg-black/80` lama), dengan tone `prominent` untuk
  modal yang memang perlu menarik perhatian (CredentialModal).
- Ukuran konsisten `sm|md|lg|xl|2xl`, `max-h-[92dvh]`, scroll contained
  (tidak "menjepit" header/footer saat konten panjang).
- Sticky footer, Escape close, klik backdrop close, `aria-modal`.
- Diterapkan ke: `CredentialModal`, `AddInternalUserModal` baru,
  `ManualCommissionRequest/ApprovalView`, `DecisionDialog`. Juga memperbaiki
  backdrop `bg-black/80` di `BulkImportModal` dan `ProductConfigAdmin`.
- Nav: dua leaf baru (`manual_credit`, `credit_approvals`) wiring ke
  AdminPortal + ADMIN_MENU_ITEMS; pinned count naik 31 → 33.

Verifikasi: `tsc --noEmit` 0 error, eslint bersih, vitest **639 lulus**
(sebelumnya 620 + 19 tes baru), vite build sukses. Migration
`20261106150000_manual_commission_requests` sudah diterapkan ke production.

## v2.7.55 — 2026-11-05

### Portal Mitra: ikon Beranda, STNK setara Nasabah, rentang harga, diskon di step 4, handoff pembelian & approval manual

Enam direktif pemilik untuk alur kerja mitra — semuanya frontend, tanpa
perubahan skema atau edge function.

- **Ikon Beranda "Klien" & "Profil" tidak lagi kembar.** Kedua tile dulu jatuh
  ke ilustrasi generik "people" yang sama. Kini masing-masing punya gambar
  Brand sendiri di `SurePathBrandIcon`: `SpClientsIcon` (dua orang terhubung
  benang lime + badge hati oranye) dan `SpProfileIcon` (kartu ID miring +
  lencana verifikasi oranye) — tetap satu sistem ikon, tanpa gaya per-ikon.
- **Pintu masuk STNK Mitra memakai UI & layanan yang sama dengan Nasabah.**
  `STNKAutoExtract` (pipeline stub: hanya mengirim 100 karakter pertama
  dataURL lalu mengarang nilai pasar) dihapus bersama stub
  `extractSTNKAndRecommend` di aiGateway. Diganti `StnkCaptureCard` +
  `StnkOcrNotice` dari `StnkScanCard` dan layanan `extractStnkOcr` yang asli;
  hasilnya mengisi form kendaraan otomatis.
- **Rentang harga rekomendasi muncul** di step data kendaraan — ±5% dari
  `getMarketValueForYear`/`getMarketValueForMotoYear`, rumus yang sama dengan
  yang dilihat nasabah, untuk mobil maupun motor.
- **Diskon muncul dan dihitung di step 4.** Input pindah dari atas step 2 ke
  kartu ringkasan (`quote_summary` kendaraan dan `summary` produk lain),
  lengkap dengan rincian premi dasar → diskon −Rp → premi akhir. Catatan batas
  15% dipertahankan; `quote_data` tetap mengirim `discount_rate`,
  `discount_amount`, `base_premium`.
- **Handoff ke Pembelian tidak menanyakan ulang data.** "Lanjut ke Pembelian"
  kini membawa hasil pindai STNK (plat, rangka, mesin, warna) selain data
  kendaraan & nasabah yang sudah dibawa `initialQuote`. Kartu pindai STNK di
  wizard underwriting menyingkir jadi chip "Data kendaraan sudah terisi dari
  Penawaran" dengan opsi pindai ulang — mitra hanya melengkapi yang belum ada.
- **Foto yang gagal dianalisa AI bukan lagi jalan buntu.** Sebelumnya step foto
  menuntut hasil AI (`aiResult !== null`) sehingga mitra terblokir saat analisa
  gagal atau foto kurang dari 3. Kini order tetap bisa diajukan: panel amber
  "Perlu Persetujuan Manual Admin", order ditandai
  `ai_manual_review: PHOTO_ANALYSIS_UNAVAILABLE` di `vehicle_details`, masuk
  antrean `SUBMITTED` yang sudah ditangani `PolicyOrdersAdmin`, tombol bayar
  tetap tertutup sampai disetujui, dan notifikasi menjelaskan alasannya.

Guard: `services/__tests__/agentHomeStnkDisc.test.ts` (12 asersi, ditulis
merah lebih dulu).

## v2.7.54 — 2026-11-05

### Link Portal B2B di menu website

- **`/b2bapps` punya login screen sejak v2.7.53 tapi tidak ada link ke
  sana di mana pun di situs** — sama seperti `/agapps`/`/insurerapp`/
  `/operatorapp`, hanya bisa diakses kalau tahu URL-nya langsung. Untuk
  B2B ini masalah nyata: calon pengguna (mitra multifinance) tidak akan
  pernah menemukan portalnya sendiri. Ditambahkan link "Portal B2B" di
  tiga titik di `SiteLayout.tsx` (situs marketing publik), menyamai pola
  link "Admin" yang sudah ada: tombol navbar desktop, tombol menu mobile,
  dan entri kolom footer "Perusahaan" ("Portal Mitra B2B") + ikon di
  bilah bawah footer. Semua mengarah ke `/b2bapps`.

## v2.7.53 — 2026-11-05

### Login khusus portal B2B + dashboard menampilkan batch fleet

- **Portal B2B sebelumnya tidak punya layar login sendiri.** Mengunjungi
  `/b2bapps` dalam keadaan logout jatuh ke beranda marketing umum — tidak
  ada form login sama sekali (`/custapp`/`/agapps` sudah punya ini,
  `/b2bapps` tidak pernah ditambahkan). Dibuat `B2BLogin.tsx`: layar
  glassmorphism khusus, animasi masuk satu kali (blur → fokus + naik,
  staggered), identitas warna indigo yang sengaja berbeda dari oranye
  Insurer — B2B di sini berarti institusi/multifinance, bukan ritel. Email +
  kata sandi saja (akun B2B disediakan admin, tidak ada pendaftaran
  mandiri), plus alur lupa kata sandi.
- **FIX**: `rolePath()` (App.tsx) tidak pernah punya cabang untuk
  `B2B_CLIENT` — selalu jatuh ke `/custapp`. Tidak pernah benar-benar rusak
  (penjaga `B2BRoutes` di `src/app/routes/b2b.tsx` mengklaim path apa pun
  untuk B2B_CLIENT yang sudah login), tapi bilah URL menampilkan portal yang
  salah. Diperbaiki di sumbernya.
- **Dashboard B2B (`B2BHome.tsx`) sekarang menampilkan batch fleet massal** —
  sebelumnya statistik dan aktivitas terbaru hanya menghitung pengajuan
  satuan (`sp_b2b_submissions`), sehingga mitra yang memakai impor massal
  (fitur andalan sesi sebelumnya) melihat dashboard kosong selamanya.
  Ditambahkan: tombol kedua "Impor Massal Fleet", ringkasan batch menunggu
  bayar + total unit, dan daftar batch terbaru.

## v2.7.52 — 2026-11-05

### Kontrol admin untuk fleet B2B, Syarat & Ketentuan, dan koneksi dashboard insurer

Lanjutan v2.7.51 — menutup gap yang ditemukan saat menyambungkan fitur bulk
import B2B ke dashboard admin dan insurer.

- **Rate fleet B2B kini bisa diedit admin** (`sp_b2b_fleet_rate_sets`, menu
  CMS baru "Rate Fleet B2B") — pickup/truk, alat berat, dua tarif diskon,
  tiga biaya admin, dan premi minimum, yang sebelumnya konstanta hardcoded di
  `services/b2bFleetRating.ts`. Pola versi-aktif yang sama dengan
  `sp_ojk_rate_sets`/`OjkRateAdmin.tsx`. Rate TLO mobil penumpang & motor
  **tidak** diduplikasi ke tabel baru ini — keduanya sudah reaktif terhadap
  rate set OJK aktif (`CAR_TLO_MIN`/`MOTO_TLO_MIN` adalah binding `let` yang
  ditimpa `applyOjkRateSet()`), jadi menu Rate OJK yang sudah ada tetap satu
  sumber kebenarannya.
- **Syarat & Ketentuan kini punya editor bervensi** (`sp_tnc_documents`, menu
  CMS baru "Syarat & Ketentuan"). Sebelumnya `accept_agreement` memakai
  `doc_version` hardcoded `'v1.0-2026'` — tidak ada tempat mengedit isinya
  sama sekali. Sekarang admin menulis draft, dan "Terbitkan" (aksi terpisah
  dari simpan) mengaktifkan versi itu untuk mitra baru.
- **Admin bisa menugaskan insurer ke batch bulk** (`admin_b2b_bulk_assign_insurer`)
  sebelum batch lunas — sebelumnya `insurer_id` hanya terisi di langkah
  terakhir (`admin_b2b_bulk_issue`), jadi dashboard insurer tidak punya apa
  pun untuk dikueri.
- **Dashboard insurer kini menampilkan batch B2B** — tab "Polis" punya saklar
  Individual/Batch B2B (bukan tab ke-6; `PortalTabBar` sudah penuh di 5).
  Insurer melihat batch PAID yang ditugaskan ke mereka dan mengunggah polis
  induk sendiri (`insurer_upload_bulk_master_policy`), sama seperti
  `insurer_upload_policy` pada order retail.
- **FIX keamanan**: `b2b-documents` adalah bucket **privat**, tapi
  `admin_b2b_bulk_issue`/`uploadB2BBulkMasterPolicy` (dibangun di v2.7.51)
  menyimpan hasil `getPublicUrl()` — yang 404 di bucket privat. Diperbaiki:
  kolom `master_policy_document_url` sekarang menyimpan storage PATH, setiap
  pembaca (admin/insurer/klien) me-resolve-nya ke signed URL lewat gateway.
  Upload sisi insurer (tanpa sesi Supabase — hanya token) memakai signed
  upload URL dari service_role (`insurer_bulk_request_upload_url`), bukan
  upload klien langsung yang tidak mungkin lolos RLS folder-pemilik
  `b2b-documents` tanpa `auth.uid()`.
- **FIX CI**: `xlsx` (dipasang di v2.7.51) punya advisory HIGH severity
  (prototype pollution + ReDoS) tanpa fix di registry npm — SheetJS berhenti
  mempublikasikan versi terbaru ke npm, perbaikannya hanya ada di tarball CDN
  mereka sendiri. `package.json` sekarang memakai
  `https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz` — API identik, 0
  advisory. Juga: `create-b2b-bulk-invoice` belum dideklarasikan di
  `supabase/config.toml` (lolos dari `check-edge-functions.mjs`).

## v2.7.51 — 2026-11-04

### B2B Bulk Fleet TLO Import — upload → premi → invoice → polis massal

Pilot: Mutiara Finance (PT MMF). Sebelumnya `/b2bapps` hanya punya satu jalur
pengajuan manual per perusahaan dan "Terima Penawaran" adalah jalan buntu —
tidak ada invoice, pembayaran, atau penerbitan polis sama sekali. Multifinance
mengirim spreadsheet berisi ratusan kendaraan yang dibiayai (satu baris per
nasabah) yang semuanya perlu TLO sekaligus; fitur ini membangun jalur itu dari
upload file sampai polis induk + lampiran kendaraan.

- **Mesin rating baru** (`services/b2bFleetRating.ts`, mirror Deno di
  `supabase/functions/_shared/b2bFleetRating.ts`, paritas diuji) —
  mereproduksi metodologi audit manual mitra pilot: zona dari prefix plat
  (fallback nama wilayah), klasifikasi motor/mobil/alat berat, deteksi
  pickup/mobil-barang dari nama model (menangkap kasus nyata "Suzuki GC 415 T"
  yang di audit manual awalnya salah dirate sebagai mobil penumpang), rate TLO
  OJK batas bawah (motor & mobil penumpang memakai tabel yang sama dengan
  `services/ojkRates.ts`; pickup/truk & alat berat adalah rate block-business
  terpisah), premi gross minimum Rp50.000, diskon 25%/15%, biaya admin
  25rb/45rb/65rb, pro-rata tenor. Diuji end-to-end terhadap 253 baris file
  referensi mitra — hasil rekonsiliasi dalam toleransi 2% dari TOTAL TAGIHAN
  resminya (lihat catatan pembulatan di `b2bFleetRating.ts`).
- **Parser file** (`services/b2bBulkParser.ts`) — baca .xlsx/.xls/.csv,
  pemetaan kolom otomatis (fuzzy) ke 18 field kanonik, bisa dipetakan ulang
  manual. Memakai `xlsx` (SheetJS), bukan `exceljs` — ExcelJS gagal membaca
  file referensi mitra sendiri (komentar sel VML legacy memicu bug reconcile
  di ExcelJS); parsing hanya berjalan di browser klien sendiri atas file yang
  mereka pilih sendiri, tidak pernah server-side.
- **Tabel baru** `sp_b2b_batches` + `sp_b2b_batch_items` (deny-all RLS,
  gateway/service-role saja — pola yang sama dengan `sp_policy_orders`, bukan
  pola RLS-terbatas-klien milik `sp_b2b_submissions`, karena ini membawa PII +
  uang dalam skala besar). Kolom baru `sp_payments.batch_id` (nullable,
  aditif) supaya satu invoice bisa melunasi satu batch, bukan satu order.
- **Aksi gateway baru** (`actions/b2bBulk.ts`): `b2b_bulk_create_batch`
  menghitung ulang setiap premi server-side dari input kategorikal yang
  dikirim klien (zona/jenis kendaraan/pickup — hal yang bisa dikoreksi
  manusia di grid review) — angka uang tidak pernah dipercaya dari klien.
  Plus `b2b_bulk_list_batches`, `b2b_bulk_get_batch`, `admin_b2b_bulk_issue`.
  `b2b_bulk_create_batch` masuk `ACTION_MIN_TIER` (perlu akun terverifikasi),
  sejajar dengan `create_policy_order`.
- **Edge function baru** `create-b2b-bulk-invoice` (pola sama dengan
  `create-xendit-invoice`, untuk batch bukan order) + `xendit-webhook`
  diperluas: pembayaran batch PAID memindahkan status batch & item
  (PENDING→READY), amount-mismatch diperlakukan sama hati-hatinya dengan jalur
  order yang sudah ada.
- **UI klien B2B**: tab "Buat" dan "Ajuan" masing-masing punya saklar
  satuan/massal. Impor massal = upload → pemetaan kolom → grid review
  (premi terhitung ulang live, baris bermasalah ditandai, zona/jenis
  kendaraan bisa dikoreksi manual) → submit batch → buat invoice Xendit →
  bayar. Setelah polis induk terbit: unduh dokumen polis asli dari
  penanggung + lampiran daftar kendaraan (PDF jadwal per-nasabah,
  `generateB2BBulkSchedulePDF`).
- **UI admin**: sub-tab baru "Bulk Batches" di `B2BAdminView` — admin
  mengunggah dokumen polis induk asli (bukan dibuat otomatis — polis
  sungguhan selalu berasal dari penanggung, pola yang sama dengan
  `insurer_upload_policy` pada order retail) + nomor polis, menandai batch
  ISSUED.
- **Belum dikerjakan** (lihat backlog): tahap persetujuan/underwriting
  operator sebelum invoice (saat ini klien bisa langsung membuat invoice
  begitu batch SUBMITTED — cocok untuk kerja sama rate-tetap yang sudah
  disepakati, tapi tidak ada gate manusia sebelum uang ditagihkan); sertifikat
  per-nasabah individual (saat ini hanya satu lampiran gabungan); notifikasi
  WhatsApp untuk event batch (order retail punya ini, batch belum).

## v2.7.50 — 2026-11-04

Hapus field `band` dari `TierPalette` — field itu tidak pernah dibaca kode
produksi setelah Beranda Mitra dibangun ulang sebagai super app (v2.7.39). Tes
yang menjaganya (`agentHomeHero.test.tsx`) ikut dicopot.
