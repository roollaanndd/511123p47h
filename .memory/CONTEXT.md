# SurePath Session Context
**Updated:** 2026-12-31 (panduan desain v4, dicocokkan dengan v2.104.1)

## Desain: satu sumber

- `docs/DESIGN_SYSTEM.md` v4 memuat semua permukaan. Baca §0 sampai §11, lalu bab yang disentuh. Keputusan pemilik ada di §11, dokumen lama di §28 adalah arsip.
- Setiap rilis yang mengubah tampilan memperbarui panduan itu di PR yang sama (§27). Yang belum disetujui pemilik ditulis sebagai *Usulan*.
- Layar masuk B2B, asuransi, dan Admin punya tempat isian di §21.2 sampai §21.4. PR yang menayangkannya mengisinya.
- Sejak v2.100.1: portal nasabah ditutup sementara (`docs/PORTAL_NASABAH.md`). v2.101.0: ajakan memasang di website. v2.102.0: layar masuk mitra dengan foto. v2.104.0: email sepuluh desain (`docs/EMAIL_DESIGN.md`).

## 1 Jan 2027 — v2.113.0 Rincian premi satu lembar

- Pemilik (31 Des): rincian premi elegan, detail, berlogo asuransi, satu layar utuh, bisa diunduh jadi gambar. Semua layar memakai `components/shared/premium/PremiumSlip.tsx` dengan isi dari `buildPremiumSlip` (`services/premiumSlip.ts`). Jangan membuat daftar komponen premi sendiri di layar baru (§0.0.15 standar Apps Mitra).
- Gambarnya (`services/premiumSlipImage.ts`) digambar terpisah dari CSS. Mengubah susunan lembar berarti mengubah keduanya.
- Nama nasabah, pelat, KTP, NPWP, nomor telepon, dan komisi tidak pernah masuk ke lembar atau gambarnya.
- Kalkulator website dan aplikasi memakai `services/ojkRates.ts`. Jangan menaruh tabel tarif lain di `src/`.

## 31 Des 2026 — v2.110.1 Kartu premi

- Pemilik: kotak premi hitam tidak menarik. Diganti `ui/QuotePremiumCard.tsx` (§0.0.14 standar Apps Mitra). Jangan memakai kartu hitam untuk angka di Apps Mitra.

## 30 Des 2026 — v2.100.0 Order, keputusan asuransi, dan perbaikan

- Pemilik (30 Des): order harus sampai ke Admin dan asuransi beserta dokumennya; asuransi wajib memberi alasan saat menolak; mitra memperbaiki lalu ordernya Pending; tiap tindakan asuransi hanya dikabarkan ke Admin SurePath dan pengajunya. Berlaku untuk semua asuransi.
- Aturan perbaikan hanya di `_shared/orderRevision.ts` (dipakai server dan semua layar). Kolom yang menentukan premi sengaja tidak ada di situ.
- Subjek setiap email pengajuan wajib menyebut nama tertanggung, pelat, dan nomor order: tandai templatnya `submission: true` di `_shared/emailCatalog.ts`. KTP dan NPWP tidak boleh masuk subjek.
- Siapa pun yang mengubah `status` atau `vehicle_details` order memakai `writeOrder`, bukan `update` langsung, supaya keputusan dan perbaikan tidak saling menimpa.
- `_shared/fileUploadSecurity.ts` tidak boleh mengimpor apa pun: pustaka gambar sebelumnya tidak pernah ikut terkirim ke server.
- Alasan penolakan, permintaan asuransi, dan jejak perbaikan tidak dikirim ke nasabah order mitra (`_shared/fieldFilter.ts`).

## 30 Des 2026 — v2.99.0 Log pendaftaran

- Pemilik (26 Des): "Buat lognya". Aplikasi menambah baris langsung ke `sp_signup_log` (tanpa gateway, karena orangnya belum masuk); Admin membaca lewat RPC `admin_signup_log`. Keduanya bisa dirilis tanpa deploy edge function.
- `noteSignup()` hanya menerima pilihan tetap. Langkah atau alasan baru harus ditambah di tiga tempat: `services/signupLog.ts`, CHECK di tabel (migrasi baru), dan kalimatnya di `services/logPendaftaran.ts`. Jangan pernah meneruskan pesan galat, email, atau isi formulir.
- Satu kunjungan = dari halaman masuk sampai Beranda, kodenya di HP (`sp_signup_visit`), berlaku tujuh hari. Hanya dicatat di myinsurepath.com dan aplikasi toko.

## 30 Des 2026 — v2.98.0 Beranda Apps Mitra

- Kepala Beranda (`AgHeroScene`): lapisan `public/art/melaju/*` satu petak 4,5 kali tingginya, diulang dan digeser CSS. Bila kecepatan jalan diubah, ubah juga putaran roda (`agb-putar`); ada ujinya.
- Poster: topik, foto, dan kalimat hanya di `services/promoPoster.ts`. Foto baru wajib tanpa merek, pelat, atau wajah, dan dicatat di `public/art/LICENSE.md`. Tanpa harga, diskon, atau janji klaim. Pemilik tidak mau gambar promosi dari aset buatan sendiri.
- Nav bar: angka naiknya ikon di `DockHills.tsx` harus sama dengan `[aria-current]` di `agent-nav.css`.
- Kontes mitra belum dibuat: hadiah dan aturannya belum ada.

## 26 Des 2026 — v2.97.0 Apps Mitra: game babak dua

- Pemilik (26 Des): Tebak Kata 3 sampai 10 huruf, ada level atau hadiah, Catur dengan waktu tiap langkah dan komputer yang bisa tertawa, game balok jatuh gaya lama, Cari Beda tanpa batas, lalu "Tambah Ular juga". "Kerjakan lalu push and merge to main" berlaku untuk babak ini.
- Level dan lencana saja; koin atau hadiah bernilai uang menunggu kata pemilik.
- Kunci HP baru: `surepath:agent-game:{naik,tegel,ular,congklak,catur-waktu}:<agentId>`. Kunci `kata` ditambah `level`, `seen`, `run`, `hints`; isi lama tetap terbaca.
- `FIRST_DAYS` di `game/kata.ts` memegang kata harian yang sudah dimainkan sebelum daftar kata berubah.
- Aturan `congklakAturan.ts`, `ularAturan.ts`, `caturAturan.ts` sengaja tidak memakai nama yang hanya beda huruf besar dari layarnya (Mac dan iOS).
- Gambarnya dari `scripts/art/game/tempat.py` (tempat dan benda Cari Beda) dan `tokoh.py` (tokoh, lencana, ubin, buah, papan, sampul).

## 26 Des 2026 — v2.96.0 Admin: Angka bisnis dan menu lainnya

- Halaman tanpa berkas di Admin memakai `components/shared/meja/Halaman.tsx`: `AngkaBisnis`, `PembayaranAdmin`, `KeamananAdmin`, `PengaturanAdmin` di `components/admin/meja/`. Hitungannya murni dan diuji (`services/angkaAdmin.ts`, `services/keamananAdmin.ts`).
- Menu yang isinya belum pindah dibungkus `.mj-form.mj-menu` (meja.css bagian 13) dan memakai `adminUI.tsx` serta `admin/shared/*` yang sudah bergaya kertas. Layar baru jangan menulis kartu, tabel, atau dialog sendiri.
- Kode database (peran, status, cara bayar, nama aksi) diterjemahkan hanya di `lib/namaAdmin.ts`.
- Menu `analytics` dan tombol Angka bisnis di Beranda membuka halaman yang sama. Pilihan menu per peran masih tersimpan di browser (`SP_ROLE_PERMISSIONS`), hanya peran yang diubah yang disimpan.

## 26 Des 2026 — v2.94.0 Dashboard Admin: Meja kerja

- Pemilik (25 Des): "Jika sdh selesai, lanjutkan ke admin dashboard". Tahap 1: rangka, Beranda, dan lima menu berkas (order, klaim, penarikan, perubahan polis, B2B). Menu lain masih isi lama di dalam rangka baru.
- `AdminPortal.tsx` hanya rangka, izin, alamat, dan notifikasi. Aturan giliran di `services/berkasAdmin.ts`, keputusan di `services/adminBerkas.ts`; keduanya diuji. Uang hanya dikirim bila server menjawab `APPROVED` dan masa tunggunya lewat.
- `PolicyOrdersAdmin` dan `EndorsementsAdminView` tidak dipasang lagi (`ClaimsAdminView` dan `WithdrawalsAdminView` sudah dihapus di v2.96.0). Filenya dibiarkan karena PR lain masih mengubahnya; hapus setelah PR itu selesai.
- Pemuatan berkala 10 menit, dan segera saat ada notifikasi baru: server menghitung pembacaan daftar nasabah per jam (`_shared/bulkReadWatch.ts`).

## 26 Des 2026 — v2.93.0 Apps Mitra "Masuk dulu"

- Pemilik memilih "Masuk dulu": daftar = Google atau email + kode, langsung ke Beranda. Sisanya diminta saat dipakai lewat `components/agent/ready/` (`usePartnerReady`). Tabelnya di AGENT_APP_STANDARD §0.0.9.
- Selama gateway produksi belum memakai aturan order v2.60.0, mitra yang datanya lengkap tetap menunggu operator sebelum order; lembarnya mengatakan itu.
- Zoom: "Semua harusnya tidak bs di zoom" (26 Des). Semua alamat aplikasi terkunci lewat `APP_PATHS` di `services/appViewport.ts`; situs publik tetap bisa.

## 26 Des 2026 — v2.90.0 Menu Klaim di Portal B2B

- Klaim armada memakai tabel `sp_claims` yang sama, ditandai `b2b_batch_id` dan `b2b_item_id`. Aturan, bentuk yang keluar ke klien, dan format tanya jawab di kronologi ada di `_shared/b2bClaim.ts` (dipakai server dan web). Jangan menambah pemeriksaan kedua di layar.
- Formulirnya `components/b2b/meja/LaporKlaim.tsx`, dipasang sekali di `B2BPortal` dan dibuka lewat `KonteksLapor`. Konteksnya `null` bila server belum mengenal klaim B2B (`getB2BClaims` mengembalikan `null`) atau di mode pantau, jadi tombolnya hilang sendiri.
- Foto dan kronologi klaim di kedua portal dari `components/shared/meja/Klaim.tsx`.

## 25 Des 2026 — v2.89.0 Unit armada untuk asuransi, formulir order

- `insurer_list_batch_units` dan `_shared/insurerBatchView.ts` mengatur kolom unit yang keluar ke asuransi; `insurer_list_b2b_submissions` membawa `quote` milik asuransi itu sendiri. Layar tetap jalan dengan server lama (`listInsurerBatchUnits` mengembalikan `null`).
- Formulir order B2B dan Direktori Bengkel diseragamkan lewat `.mj-form` (meja.css bagian 10), bukan dengan menulis ulang isinya.

## 25 Des 2026 — v2.88.0 Portal B2B dan Portal Asuransi: menu lainnya

- Pembayaran, Dokumen, Riwayat Aktivitas, Kalender Armada, Analitik, Profil, dan Bantuan disusun dari `components/shared/meja/Halaman.tsx` dan `Tanya.tsx`; barisnya membuka berkas lewat `onBerkas`. Uji: `mejaHalaman.test.tsx`. Yang tersisa di gaya lama: formulir Order Unit, Impor Massal, Pengajuan Lain, dan Direktori Bengkel (dipakai bersama Agent App).

## 25 Des 2026 — v2.87.0 Portal B2B dan Portal Asuransi: menu berkas

- Order, Pengajuan, Penawaran (B2B) dan Polis, Batch B2B, Penawaran B2B, Klaim (asuransi) memakai `Meja` dengan properti `menu` (`components/b2b/meja/MenuB2B.tsx`, `components/insurer/meja/MenuAsuransi.tsx`). Layar lamanya dihapus.

## 25 Des 2026 — v2.86.0 Portal B2B dan Portal Asuransi: Meja kerja

- Pemilik memilih "A. Meja kerja" (25 Des 13:20 WIB). Tahap 1: rangka, Beranda, alamat berkas, pencarian, notifikasi. Menu lama menyusul ke gaya yang sama.
- Aturan giliran dan batas terlambat (24 jam) hanya di `services/berkas.ts`; jangan menghitung "menunggu" di layar.
- Komponen bersama: `components/shared/meja/`, gaya `src/styles/meja.css`, aturan `docs/DESIGN_SYSTEM.md` §18.

## 25 Des 2026 — v2.85.0 Apps Mitra: empat game ringan, Tameng Jalan dilepas

- Pemilik mencoba contohnya lalu menjawab "Tayangkan semua" (25 Des 13:34 WIB): Kuis Puncak, Cari Beda, Tebak Kata, Tumpuk Balok. Catur tetap.
- Tameng Jalan dihapus dari kode. `#game-tameng` tetap dikenal dan membuka daftar (`agentRoutes.ts`). Aturan "jawaban game = `PERILS`" ikut gugur.
- Kunci HP baru: `surepath:agent-game:{kuis,beda,kata,tumpuk}:<agentId>`.
- Gambarnya dari `scripts/art/game/ringan.py` dan `sampul_ringan.py`.

## 25 Des 2026 — v2.83.0 Apps Mitra: Catur dan ikon Game di Beranda

- Pemilik (25 Des 12:36 WIB): game yang ada susah dimengerti, hanya Catur yang cukup bagus. Juragan Jalur DIBATALKAN. Tameng Jalan tetap tayang sampai ada penggantinya. Empat game baru (kuis, cari beda, tebak kata, tumpuk balok) dibuat sebagai contoh dulu dan baru digabung setelah ia setuju.
- "Kelompokkan games jadi 1 menu icon di home": ikon Game di deretan menu Beranda, menggantikan kartu "Sambil menunggu" dan pintasan Klien di deret itu.
- `GAME_SCREENS` di `AgentPortal.tsx` dibaca dari `registry.ts`; tiap game punya alamat sendiri.
- Tautan giliran (`game/link.ts`, `#main-…`): seluruh permainan di bagian hash, tanpa nama dan tanpa server. Mengubah urutan langkah di `caturAturan.ts` membuat tautan dan simpanan lama tidak terbaca.
- `App.tsx` tidak memanggil `navigate()` setelah masuk bila hash-nya tautan giliran.
- Kunci HP baru: `surepath:agent-game:catur:<agentId>`.
- Cari lawan di aplikasi masih BELUM disetujui pemilik (butuh server dan tabel baru).

## 25 Des 2026 — v2.82.1 jarak poni Apps Mitra

- `html.sp-app-locked body` menambah `safe-area-inset-top` untuk semua portal. Apps Mitra (`.ag-app`) menghitungnya sendiri, jadi di sana `padding-top` body dinolkan (`styles.css`). Layar baru di Apps Mitra: pakai `env(safe-area-inset-top)` di layarnya, jangan mengandalkan body.
- Portal Nasabah dan Operator memakai pola yang sama (body dan `main`), belum diubah.

## 25 Des 2026 — v2.82.0 Apps Mitra: "Sambil menunggu" dan Tameng Jalan

- Pemilik memilih "Ketiganya" (25 Des 11:54 WIB): Tameng Jalan tayang dulu, Catur dan Juragan Jalur menyusul. Cari lawan di aplikasi butuh server dan tabel baru, dan BELUM disetujui pemilik.
- Game ada di `components/agent/game/`. Menambah game: satu entri di `registry.ts` dan satu layar di `AgentGame.tsx`.
- Jawaban Tameng Jalan harus sama dengan `PERILS` di `pathy-agent/serviceTools.ts`.
- Kunci HP baru: `surepath:agent-game:tameng:<agentId>` (angka saja).
- Layar game tidak lazy: impor chunk yang gagal memicu muat ulang penuh (`vite:preloadError`).
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.8.

## 25 Des 2026 — v2.81.1 akun Admin Asuransi (INSURANCE_ADMIN) dibatasi

- Owner memilih "Batasi aksesnya": akun tetap hidup, hanya bekerja di `/insurerapp`. Peran ini **bukan staf SurePath**: jangan masukkan lagi ke `is_admin()`, `ADMIN_ROLES`, atau menu Admin CMS.
- Basis data: `20261225040000_insurance_admin_scope.sql`. Server: `_shared/insurerAccount.ts`.
- PR #585 membawa tabel akses lengkap (`_shared/actionAccess.ts`) dengan keputusan yang sama. Saat menggabungkannya, hapus `insurerAccount.ts`.

## 25 Des 2026 — v2.81.0 Apps Mitra: layar masuk, daftar 3 langkah, nav bar

- Pemilik: "Ya, nav bar A" (25 Des 08:20 WIB), termasuk layar masuk dan daftar 3 langkah, langsung tayang untuk semua mitra.
- `AuthGate` masih satu gerbang untuk Nasabah, Mitra, dan halaman umum. Cabang Mitra (`isAgentPortal`) hanya mengganti tampilan ke `components/agent/auth/`.
- Langkah 3 dipilih di `App.tsx` (`showTc`, peran AGENT) SEBELUM pemeriksaan PIN; akun yang perjanjiannya sudah ada, tidak berlaku, atau tidak bisa diperiksa tetap memakai `TermsModal`. Gerbang di `AgentPortal` tetap ada untuk mitra lama.
- `accept_agreement` juga menandai `tc_accepted`, jadi S&K harus dicatat lebih dulu (`onAcceptTerms`), dan hanya sekali bila perjanjiannya dicoba ulang.
- Kunci HP baru: `sp_partner_account` (nama depan, email) dan `sp_partner_signup` (email, 60 menit).
- Tidak ada perubahan server. Bagian server v2.77.0 sampai v2.80.0 masih menunggu SUPABASE_ACCESS_TOKEN.
- Masih menunggu pemilik: izin OJK yang dipegang PT, revisi perjanjian bersama pengacara, syarat dan override tier.

## 25 Des 2026 — v2.80.0 Apps Mitra: ikon kertas, Promosi, alur beli lega, layar perjanjian

- `PaperIcon.tsx` (kelas `.agi`, bukan `.agp` milik `PaperScene`) + `src/styles/agent-icons.css`, diimpor terakhir di `AgentPortal`.
- Langkah alur fokus lewat `AgFocusBarState.steps`; `AgStepHeader` di dalam bar hanya menulis status untuk pembaca layar.
- Banner admin untuk mitra: `sp_website_config` kunci `promo_banner_agent`, diedit di Banner Promo, pilihan Apps Mitra. Kosong atau disembunyikan = memakai `promo_banner`.
- Teks perjanjian TIDAK berubah. Usulan teks baru menunggu pemilik dan pengacara. `AGREEMENT_DOC_VERSION` masih `v1.0-2026` sementara judulnya v2.0-2026.
- Prompt Pathy di `supabase/functions/pathy-agent*` ikut dibetulkan, berlaku setelah deploy edge function jalan lagi.
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.6.

## 25 Des 2026 — v2.79.0 Apps Mitra: data kendaraan, peringkat tersamar, angka seragam

- Pemilik bertanya apakah data kendaraan muncul sebelum pilih asuransi. Muncul, tetapi nilainya keliru: Jual polis dan Penawaran memakai `getMarketValue` tanpa tahun, tahun kosong menjadi tahun ini, dan merek kosong menjadi merek pertama. Sekarang semua lewat `services/stnkFields.ts` dan `services/stnkVehicle.ts`. Kelima order produksi saat itu CANCELLED atau REJECTED, jadi tidak ada polis yang terdampak.
- Pemilik minta nama dan pencapaian mitra lain disamarkan di Peringkat. Aplikasi hanya menerima `PartnerBoard`; server mengosongkan baris mitra lain (`buildBoard`). Admin melihat papan lengkap.
- `sp_policies` hanya berisi data contoh. Polis = `sp_policy_orders` berstatus ISSUED. Jangan menghitung polis dari `sp_policies`.
- Bulan memakai WIB, komisi dihitung pada `paid_at`. Aturannya di `_shared/agentFigures.ts`.
- Bagian `data-gateway` menunggu deploy (rahasia GitHub SUPABASE_ACCESS_TOKEN tidak berlaku sejak 22 Des).
- Belum diputuskan pemilik: override L1 tier Mitra Bintang 0%, lebih rendah dari Standard 2%; Mitra Bintang dan Elite belum punya syarat.

## 25 Des 2026 — v2.78.0 Apps Mitra Tahap 4 (bagian tanpa akun luar)

- `AgentLeaderboard.tsx` ditulis ulang di atas `BukitHero`; hitungannya di `lib/peringkat.ts` (`climbOf`, `tierNeeds`, `tierGains`, `tierPath`), tanpa DOM.
- `TierJourney.tsx` membaca `getMyTierProgress(true)`; dipakai Peringkat (lengkap) dan Profil (`compact`).
- `tierLayers`: urutan tier dari admin mulai dari 0. Tier awal 1 lapis, tier pertama di atasnya 2, selebihnya 3.
- Profil tidak lagi memuat Kinerja, kartu tier lama, dan Penghasilan. Saklar mode gelap pindah dari laci akun ke Profil; pemilik keadaannya tetap `useDarkMode` di `AgentPortal`.
- Belum, menunggu pemilik: notifikasi (Firebase, Apple Developer), masuk dengan sidik jari atau wajah (aplikasi versi toko), latihan produk (naskah tim produk), pendaftaran 3 langkah dan ringkasan perjanjian (pengacara), menyimpan draf setelah aplikasi ditutup.
- `MONTHLY_TARGET` Rp 10 juta masih angka tetap di kode; PR #582 (target per agen) belum digabung.
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.4.

## 25 Des 2026 — v2.77.0 Apps Mitra Tahap 3 dari 4

- `AgentCommission.tsx` dihapus. Rute `commission` = Dompet (`AgentWalletView`), rute `wallet` = formulir Tarik dana (`AgentWithdraw`), keduanya di `AgentWallet.tsx` dan membaca `dompet/useDompet.ts`. Alamat `#komisi` dan `#tarik-dana` tetap.
- Kata dan hitungan Dompet di `lib/dompet.ts`, giliran klaim di `lib/agentClaimFlow.ts` (`claimTurn`, `claimNote`, `claimJourney`); keduanya tanpa DOM.
- `getAgentClaims`, `getAgentOrders`, `getAgentEndorsements`, `getExpiringOrders`, `getLeaderboard`, `getAgentDownlineTree`, `getOverrideTransactions` punya parameter `strict`. Tanpa itu perilakunya tetap (galat menjadi daftar kosong), dipakai portal lain.
- Temuan: Apps Mitra dulu tidak pernah menampilkan `adjuster_notes`, jadi permintaan dokumen dan alasan tolak tidak terlihat mitra.
- Tidak ada perubahan server, migrasi, atau izin. `ClaimTimeline` kini hanya dipakai portal nasabah.
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.3.

## 25 Des 2026 — v2.76.0 Apps Mitra Tahap 2 dari 4

- Alur jual: `VehicleUnderwritingWizard` dibuka di tampilan pindai (`entryView 'scan'`), dilewati bila data datang dari penawaran. Judul dan tombol kembali naik ke bar atas lewat `ui/focusBar.tsx`; di luar portal `AgStepHeader` menggambarnya sendiri.
- `StepFlowShell` dipakai bersama portal B2B. Prop `header` dan `footerHint` hanya dipakai Apps Mitra; tanpa itu tampilannya tidak berubah.
- `RenewalAlerts` diganti `AgentToday`. Peluncur Pathy yang mengambang selalu disembunyikan di `AgentPortal` (`hideLauncher`), pembukanya `AgTopBar.onPathy`.
- Total di `InsurerChoiceList` = `applyInsurerFees(...).total + AGENT_APPLICATION_FEE`. `breakdown.total` sudah memuat biaya bawaan, jadi jangan ditambah biaya asuransi lagi.
- Sengaja belum: pendaftaran 3 langkah dan ringkasan perjanjian (perlu persetujuan pemilik dan pengacara), menyimpan draf setelah aplikasi ditutup.
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.2.

## 24 Des 2026 — v2.75.0 Apps Mitra "Bukit bertingkat"

- Pemilik: Beranda dan Profil v2.73.0 kalah dari versi lama. Kepala hijau tua kembali dengan gaya kertas berlapis: `components/agent/ui/BukitHero.tsx`, gambar `public/art/bukit/` dari `scripts/art/kertas/bukit.py`.
- `src/styles/agent-bukit.css` kini impor CSS terakhir di `AgentPortal.tsx` (setelah `agent-clean.css`). Bayangan, garis, tekan, dan kerangka muat hanya diatur di sana lewat `--agk-*`.
- Layar berkepala bukit: `HERO_SCREENS` di `AgentPortal.tsx`. `data-hero` di `.ag-app` dipasang oleh `BukitHero` sendiri, jadi layar yang gagal muat tetap memakai bar biasa.
- Aturan lengkap: `docs/design/AGENT_APP_STANDARD.md` §0.0.1.

## 24 Des 2026 — v2.74.0 pengenalan Apps Mitra, kertas berlapis

- Pemilik memilih arah A "Kertas berlapis" dari tiga arah. Set 6 adegan di `public/art/kertas/`, dibuat dengan `scripts/art/kertas/kertas.py` (Blender), dipasang lewat `components/agent/ui/PaperScene.tsx`.
- Sebelum masuk, HP melihat layar depan berfoto (`AgentCover`, v2.102.0), lalu formulirnya di atas foto yang sama. `AgentWelcome` dibuka dari sana lewat "Cara kerjanya", hanya di HP yang belum pernah dipakai mitra (`welcomeState.ts`, kunci `SP_AGENT_WELCOME_SEEN`). Tur setelah masuk (`AgentWelcomeTour`) melewati dua langkah pertama bagi yang sudah melihatnya.

## 24 Des 2026 — v2.73.0 Apps Mitra bersih (Tahap 1 dari 4)

- Pemilik menyetujui proposal UI/UX Apps Mitra, dengan dua tambahan: latar kehijauan jadi putih dan abu, dan layar di balik sheet tetap terang, hanya kabur. Aturan: `docs/design/AGENT_APP_STANDARD.md` §0.0.
- `src/styles/agent-clean.css` dimuat setelah semua lapisan lama, dan hanya `agent-bukit.css` (v2.75.0) yang boleh setelahnya. Kelas `sp-scrim` hanya aktif bila ada `.ag-app` atau `html[data-sp-agent]` (agent.html).
- PR #585 (perbaikan menyeluruh) menyentuh berkas yang sama. Saat digabung: nomor versinya naik ke berikutnya, dan urutan `agent-clean.css` lalu `agent-bukit.css` tetap di akhir. `OverlayPortal`, kit, shell, dan sebagian CSS di sini sudah sama dengan versi #585.
- Tahap 2 sampai 4 ada di halaman proposal. Bagian yang mengubah pendaftaran atau perjanjian Mitra perlu persetujuan pemilik dulu.

## 24 Des 2026 — v2.71.0 backup admin manual terenkripsi

- `services/backupService.ts`: `performBackup(passphrase)` wajib >= 12 karakter, tanpa IndexedDB, tanpa jalur cadangan query langsung; isi hanya di `encrypted_data`. `shouldAutoBackup`/`getLastBackupTime` dihapus.
- AdminPortal tidak menjalankan backup; BackupView hanya untuk MASTER_ADMIN.
- Baris backup lama (AUTO) dengan `payload.data` tanpa enkripsi masih di DB: tunggu keputusan Roland sebelum dihapus.

## 24 Des 2026 — v2.68.0 umur antrean admin

- `services/queueAge.ts`: `waitingSince` (SUBMITTED/UNDER_REVIEW dari created_at, APPROVED dari reviewed_at), `queueAge` (12 jam kuning, 24 jam merah), `sortOldestWaitingFirst`, `summarizeQueue`. Dipakai di daftar PolicyOrdersAdmin.
- Badge tab `policy_orders` = `ordersByStatus.APPROVED` dari admin_stats.

## 24 Des 2026 — v2.63.0 kunci foto survei di persetujuan admin

- `services/approvalGuards.ts` (klien) dan `supabase/functions/_shared/photoGuard.ts` (server) memakai awalan alasan yang sama `PHOTO_OVERRIDE_PREFIX`; ubah keduanya bersamaan (ada tes yang memeriksa).
- `admin_update_order` menolak APPROVED bila `vehicle_details.photo_verification.status === 'DITOLAK'` (bukan motor) tanpa catatan beralasan, kode PHOTO_REJECTED 409.
- `paymentDifference(payment, total_premium)` dipakai di kartu pembayaran OrderDetailModal.

## 24 Des 2026 — v2.62.0 admin Fase 2 bagian 1

- Nav admin: section `queue` "Antrean Kerja" (approvals, policy_orders, documents, endorsements) di grup today; grup policies tinggal claims. Alias alamat lama di `adminRoutes.ts` (LEGACY_PATH_ALIASES).
- Mitra: `components/admin/agentDirectory.ts` (filter murni) + AgentManagementView pakai DataTable/FilterBar/DetailDrawer.
- Bar bawah HP: `bottomNavFor(role, allowed)` di navigation.ts.
- Status usulan per temuan ada di artifact "Usulan admin dashboard SurePath".

## 24 Des 2026 — v2.60.0 Mitra boleh order dengan data KYC

- Keputusan pemilik: Mitra tier 1 (belum disetujui operator) boleh `create_policy_order` bila `tc_accepted`, NIK 16 digit, HP terisi, identitas tidak REJECTED. Aturan di `_shared/trust.ts` (`agentKycDataComplete`, `canCreatePolicyOrder`, `AGENT_KYC_DATA_ACTIONS`) dan dicek ulang di orders.ts.
- Tetap tier 2: tarik dana, tukar koin, klaim, referral. Dompet tetap terkunci di Apps Mitra. Klien membaca `trust_can_order` dari `get_my_profile`.

## 23 Des 2026 — v2.57.0 kaca es (Portal B2B & Portal Asuransi)

- Owner minta portal B2B, menu order B2B dan portal asuransi "full glass glossy" dengan latar es transparan blur. Aturan di `docs/DESIGN_SYSTEM.md` §17; token di `src/styles/sp-icy-glass.css`; komponen `components/shared/glass/` (IcyBackdrop, GlassIconTile, GlassStepper, GlassSkeleton*, ikon Kristal `Gi*`).
- Cakupan hanya kelas `sp-icy-glass` di akar B2BPortal dan InsurerPortal. `StepFlowShell appearance="glass"` hanya dipakai B2BUnitOrder; agent tetap 'default'.
- Jangan animasikan `filter` di wadah kaca: memutus `backdrop-filter` anak.
- PR #515 (menu B2B 7 item) belum di-merge; bila dilanjutkan perlu rebase ke ikon Kristal di `B2BPortal.tsx`/`dashboard/ui.tsx`.

## 17 Des 2026 — v2.42.0 admin dashboard fase 1

- Owner menyetujui rekomendasi audit admin. Fase 1: AI Admin wajib konfirmasi manusia, penarikan mengikuti status server dan jadwal 24 jam, dasbor Finance tanpa tombol setujui langsung, nonaktifkan akun nyata (`is_suspended` + ban Auth), tarif komisi lewat gateway, komisi dikredit sekali (cek `sp_wallet_transactions`).
- `callGateway` tidak melempar galat: selalu periksa `{ error }`. Itu sumber pesan "sukses" palsu.
- Belum dikerjakan (butuh keputusan atau migrasi): matriks hak akses peran masih di localStorage `SP_ROLE_PERMISSIONS`, teks perjanjian mitra masih dari `agreementContent.ts` bukan CMS, pencairan terjadwal otomatis (cron), membuka order untuk mitra yang belum terverifikasi (gerbang `_shared/trust.ts`).

## 14 Des 2026 — v2.23.0 alamat halaman per menu

- Owner setuju "pakai alamat halaman" (bukan subdomain). Admin: `/admin/<bagian>/<tab>` dari `components/admin/adminRoutes.ts`; B2B: `/b2bapps/<menu>` dari `components/b2b/b2bRoutes.ts`. Aturan di `docs/DESIGN_SYSTEM.md` §15.
- `admin.html` di-boot dengan `initialRoute='/admin'`, jadi `AdminPortal` membaca `window.location.pathname` sendiri, bukan `currentPath` App.
- Login menjaga tautan dalam di dua tempat: `src/app/routes/admin.tsx` (AdminLogin) dan `handleAuthSuccess` di `App.tsx`.
- Menu admin baru: 6 grup, 19 bagian (Komunikasi = WA CRM + Email CRM). Role per menu tidak berubah.
- Apps HP (agen, nasabah, operator, insurer) memakai tab bawah dan tidak diubah.

## 14 Des 2026 — v2.21.0 panduan desain dan polish

- Acuan UI: `docs/DESIGN_SYSTEM.md` §12–§13. Penjaga `npm run check:design`; baseline di `scripts/design-polish-baseline.json` hanya boleh turun (`--update` setelah membersihkan).
- Tailwind: blue/sky/cyan → jade, indigo/violet → plum, slate/gray/zinc → neutral, emerald → forest (hijau logo). Kode baru pakai token ds atau neutral/forest/jade langsung.
- Maskot: `components/ui/Mascot.tsx`, `EmptyState` (prop `mascot`), SVG di `public/art/mascot/`, generator `scripts/art/build-brand-art.mjs`.
- Sisa: teks di bawah 11px, emoji di UI, kelas abu lama (baseline 3.173 setelah v2.20.0), kunci GCP lama di riwayat git perlu dibatasi pemilik.

## 13 Des 2026 — v2.19.0 underwriting per asuransi + OONA

- Engine tunggal `supabase/functions/_shared/underwriting.ts` (diimpor frontend tanpa `.ts`, Deno dengan `.ts`). Tes: `services/__tests__/underwriting.test.ts` (ada tes paritas preset ↔ migration; ubah preset = ubah migration).
- `sp_insurer_products.uw_rules` jsonb; migration `20261213_oona_underwriting_rules.sql` menambah OONA. Komisi/diskon/koin OONA masih placeholder menunggu angka dari owner.
- Wizard: `components/agent/purchase/` (UnderwritingProfileCard, InsurerChoiceList), `services/purchaseEligibility.ts`. Admin: `components/admin/UnderwritingRulesEditor.tsx`.
- Tafsiran binder: loading 5% per tahun mulai usia 6 (kumulatif). Bisa diubah jadi flat di admin.
- Logo OONA belum ada: situs resminya tidak terjangkau dari lingkungan kerja; unggah lewat Admin → Asuransi.

## 10 Des 2026 — v2.17.1 Apps Mitra rasa aplikasi HP

- Zoom: kunci viewport dulu hanya dari `<html data-sp-app>` (agent.html). Login di `/` lalu pushState ke `/agapps` = index.html = masih bisa di-zoom. Kini `AgentPortal` memanggil `claimPortalViewportLock()` (sejak v2.93.0 juga menurut alamat, `APP_PATHS`).
- Profil dirombak (satu kartu Kinerja, Status Dokumen menggabungkan KTP/foto/rekening). `AgentPartnerCard.tsx` kini tidak dipakai (kandidat hapus).
- Dock: pil tint di belakang ikon; `DOCK_PARENT` + prop `indicatorId` di `AgDock`.
- Onboarding bergambar dan ajakan pasang aplikasi ada di PR #458/#459 (thread lain), bukan di PR ini (#460).

## 10 Des 2026 — v2.16.0 dashboard B2B & Admin

Lanjutan v2.15.0 (PR #453, sudah di-merge). Owner: "continue with b2b dashboard and admin dashboard".

- **Lapisan** `src/styles/dash-terrace.css` (diimpor B2BPortal + AdminPortal): `.dt-band` pita hutan,
  `.dt-tile` + `.dt-tone-*`, `.dt-glow`, `.dt-num`.
- **Bug tabel**: `tr::before` membuat sel anonim di Chromium → isi bergeser 1 kolom. Diperbaiki di
  `components/b2b/dashboard/ui.tsx` dan `components/admin/dashboard/ui.tsx` (`td:first-child::before`).
  Jangan pakai pseudo-elemen pada `<tr>`.
- B2BDashboard: HeroArt + kartu sapaan → satu `.dt-band`. B2BKpi bernada (nada `jade` baru).
  Indigo dihapus dari `components/b2b/`.
- CommandDashboard (MASTER_ADMIN "Ringkasan") hero → `.dt-band`, metrik bernada. Admin tetap terang-saja.
- **Backlog**: dua bar tab bertumpuk di admin (perlu keputusan navigasi); workspace admin lain masih
  putih polos; "Pertumbuhan MoM −100%" B2B menyesatkan saat bulan berjalan kosong.
  Detail: `docs/design/DASHBOARD_VISUAL_REFRESH.md`.

## 10 Des 2026 — v2.15.0 penyegaran visual Apps Mitra ("Terrace")

Permintaan owner: tampilan lebih kaya, premium, hierarki jelas, latar tidak polos
(pola Gojek/DANA), mulai dari ilustrasi dan aset; fokus seluruh layar Apps Mitra.

- **Aset**: 19 SVG di `public/art/agent/` dari `scripts/art/build-agent-art.mjs`
  (jalankan ulang setelah mengubah gambar). Komponen `AgArt` (`components/agent/ui/art.tsx`)
  menerima `managedId` sehingga unggahan Icon Manager admin tetap menang.
- **Latar & nada**: `src/styles/agent-terrace.css` (diimpor terakhir di AgentPortal).
  Kanvas `#F5F5F3`, pita hutan di Beranda/Profil, pita muda bernada per layar.
  Keputusan lama "latar tetap putih" sengaja diganti; R8 di `AGENT_APP_STANDARD.md` diperbarui.
- **Komponen**: `AgTile` terima `tone`/`solid`, `AgRow` terima `tone`, `AgEmpty` terima `art`;
  `AgentHero` kini kartu bernada (`forest|night|jade|plum|sun|clay`).
- Dokumen lead: `docs/design/AGENT_VISUAL_REFRESH.md` (audit, inventaris aset, fase 2).
- **Backlog**: "Estimasi GWP" = komisi×8 (angka karangan, perlu keputusan owner);
  `AgentOrderStatus` crash pada status tak dikenal; 18 pemakaian `bg-ds-card2/NN` tidak
  dihasilkan Tailwind (mode gelap jadi putih); aset fase 2 (onboarding, lencana tier, notifikasi).
- Lingkungan cloud: `cdn.sheetjs.com` diblokir proxy, jadi `xlsx` tidak bisa dipasang;
  10 uji Excel B2B gagal hanya karena itu.


## 23 Nov 2026 — Perjanjian Mitra muncul di admin & diulang setelah ditandatangani

Dua keluhan owner, satu akar: `get_my_agreement` hanya bisa menjawab "ada" /
"tidak ada". Admin (yang memang tidak punya rekaman) dan mitra yang
pengecekannya gagal sama-sama menerima `data: null`, lalu `AgentPortal`
menampilkan gerbang Perjanjian Kemitraan kepada keduanya.

- **Cakupan peran**: `get_my_agreement` (actions/users.ts) kini mengembalikan
  `required`. Untuk peran selain `AGENT` → `{ data: null, required: false }`,
  jadi admin/operator yang membuka app mitra (mode pantau) tidak diminta
  menandatangani kontrak mitra.
- **Tidak diulang**: jawaban membawa `active_version` (dari `sp_tnc_documents`)
  dan error sungguhan bila query gagal. `getMyAgreementStatus()` di
  `services/agreements.ts` memisahkan tiga keadaan: tidak berlaku, sudah/belum
  menandatangani, dan gagal-mengetahui. AgentPortal hanya menahan aplikasi bila
  server **memastikan** belum ada rekaman untuk versi aktif; error jaringan
  tidak lagi disamakan dengan "belum tanda tangan".
- Versi tetap dihitung dari dokumen T&C aktif (`getActiveTncVersion`), jadi
  menerbitkan versi baru memang mewajibkan tanda tangan ulang — sesuai
  permintaan "kecuali ada pembaruan".
- Tes: `services/__tests__/agreementGate.test.ts` (8 tes).

## 23 Nov 2026 — Pathy error AUTH: akar & jejak yang akhirnya tercatat

Keluhan owner: Pathy sering gagal, pesan yang muncul "Sesi kamu sudah berakhir".
Penyebab langsung: respons 401 dari `pathy-agent-proxy`/`pathy-agent`. Yang tidak
terlihat sebelumnya adalah **mengapa** — kegagalan hanya ditulis ke console, dan
kalau JWT ditolak platform Supabase fungsi edge tidak pernah dijalankan sama
sekali, sehingga tidak ada log server yang bisa dibaca.

Yang dikerjakan:
- **Klien** (`services/website.ts`): sesi kosong/tinggal <60 detik dicoba
  `refreshSession()` sekali sebelum menyimpulkan AUTH; setiap kegagalan
  (AUTH 401, RATE_LIMIT 429, UNAVAILABLE 5xx, TIMEOUT/NETWORK, fallback gagal)
  dicatat ke `sp_pathy_errors` lewat **klien anon tanpa sesi** — klien ber-sesi
  akan ditolak PGRST301 justru saat JWT kedaluwarsa, kasus yang ingin dicatat.
- **Server**: `_shared/pathyErrors.ts` (tidak pernah melempar) dipakai
  `pathy-agent` (RATE_LIMIT, NOT_CONFIGURED, UPSTREAM_ERROR + status OpenRouter,
  EMPTY_REPLY, TOOL_LOOP_LIMIT, INTERNAL), `pathy-agent-proxy` (RATE_LIMIT,
  UPSTREAM_ERROR, TIMEOUT/INTERNAL) dan `ai-proxy` (NOT_CONFIGURED,
  UPSTREAM_ERROR, INTERNAL). Sink cadangan `sp_activity_log` (action
  `PATHY_ERROR`) dipakai bila migrasi belum diterapkan, jadi jejak tetap ada
  semenjak deploy.
- **Migrasi** `20261123100000_pathy_error_log.sql` — tabel `sp_pathy_errors`:
  INSERT anon hanya `source='client'`, SELECT hanya `is_admin()`, tanpa isi
  percakapan (hanya kode/status/detail galat ≤ 500 karakter). **Harus
  diterapkan manual** (repo ini tidak punya workflow `supabase db push`).
- Cara membaca: `select created_at, source, code, http_status, detail from
  sp_pathy_errors order by created_at desc limit 50;` — atau filter
  `action = 'PATHY_ERROR'` di Jejak Aktivitas bila migrasi belum jalan.

## 23 Nov 2026 — produk & pilihan asuransi di admin tidak tersimpan

Dua keluhan owner, dua akar berbeda, keduanya soal jalur tulis:

- **Produk & Tier → Produk (Konfigurasi Produk & Komisi).** `sp_product_configs`
  hanya punya policy SELECT untuk anon/authenticated
  (`20260603_tighten_tier3_rls`). UI menulis langsung ke tabel, jadi UPDATE
  mengenai 0 baris TANPA error — kartu menampilkan "Tersimpan" lalu nilai kembali
  ke default — dan INSERT ditolak RLS (pesan lama "Kode mungkin sudah
  digunakan" menyesatkan). Perbaikan: aksi gateway baru
  `admin_save_product_config` (guard `isCoreAdmin`, service_role) dan UI memakai
  `callGateway`, memakai baris balikan server, serta menampilkan error.
- **Asuransi & Rate → Perusahaan Asuransi → Lihat Produk.** `ProductFormData`
  tidak memuat `insurer_id`, sehingga `admin_save_insurer_product` selalu 400
  "insurer_id required" saat Edit; UI mengabaikan error, menutup modal, lalu
  memuat ulang data lama. Tambah/Hapus juga menelan error gateway dan tetap
  memberi toast sukses. Perbaikan: UI mengirim `insurer_id`, gateway menurunkannya
  dari baris yang diedit bila tidak dikirim, `notes` ikut disimpan,
  `max_vehicle_age_years = 0` (tanpa batas) tidak lagi dibuang, dan toast sukses
  hanya muncul saat gateway tidak mengembalikan error. Error DB tetap lewat
  `safeError()` sesuai konvensi v2.9.30.
- Tes: `services/__tests__/adminProductCrud.test.ts` (8 tes, pola sumber seperti
  `gatewayRbac.test.ts`).
- Deploy: edge function ikut auto-deploy saat merge ke `main`; UI menyusul lewat
  Vercel. Health data-gateway dinaikkan ke 1.33.1 sebagai penanda deploy.

## Terakhir dikerjakan (20 Nov 2026) — v2.9.26

**Admin Google sign-in disamakan dengan AuthGate.** Audit lintas portal:
hanya `AuthGate.tsx` (customer + agent) dan `admin/AdminLogin.tsx` yang
punya tombol Google. B2B pakai email/password; operator via admin;
insurer via bearer token. AuthGate adalah yang terbaik dari enam
dimensi — admin diselaraskan ke pola yang sama:
- Logo Google resmi 4-warna (bukan huruf "G" yang melanggar pedoman
  identitas Google)
- `h-12` tetap, `rounded-2xl` kontinu
- `active:scale-[0.98]` umpan balik tekan
- Transisi border hover ke `emerald-500/30`
- Separator diperjelas: "ATAU" → "ATAU LANJUTKAN DENGAN"

Tombol submit utama juga di-bump agar satu bentuk visual dengan
tombol Google. Handler OAuth tidak disentuh.

## PR terakhir yang landed (sebelum v2.9.26)

**PR #407** di-merge ke `main` sebagai `408da1c` (20 Nov 2026).
Rangkuman v2.9.21 → v2.9.25:

### v2.9.21 — Agent inner-screen Kaca Pagi
- `AgentWallet`, `AgentCommission`, `AgentProfile` dimigrasi penuh ke
  `components/agent/ui/kit.tsx` (`AgGlass`, `AgChip`, `AgEmpty`, `AgRow`).
- Anti-slop: `AgentArtKeyframes`, `SpotWallet`, radial blob dihapus.
- Semua nilai uang pakai `fontVariantNumeric: 'tabular-nums'`.

### v2.9.22 — B2B anti-slop + FleetCalendar
- `B2BDashboard` hero: SVG kontur topografi + satu radial blur dihapus.
- `B2BFleetCalendar` dimigrasi ke kit B2B (`B2BKpi`, `B2BGlass`, `B2BPill`).

### v2.9.23 — Fix simpan profil B2B + Admin Overview
- **Bug lama**: `updateB2BProfile` menulis langsung ke `sp_users` (deny-all RLS).
  **Fix**: rute ke `callGateway('update_my_profile')`.
- Gateway `update_my_profile` SAFE list diperluas: `company_name`,
  `company_reg_no`, `company_industry` — khusus role `B2B_CLIENT`.
- Gateway `get_user_profile` SELECT list diperluas: `address`, `company_*`,
  `profile_photo_url`.
- **Admin B2B tab default = Overview** (bukan daftar submissions). 6 KPI
  deep-linkable + 4 stat sekunder + action-required amber panel + 5 shortcut.

### v2.9.24 — Audit Log + Payment History (roadmap #3 + #10)
- `components/b2b/B2BAuditLog.tsx` — riwayat aktivitas klien dengan aktor
  masking (`ADMIN/MASTER_ADMIN` → "Tim SurePath"). Paginasi 50/load.
- `components/b2b/B2BPayments.tsx` — satu pintu invoice batch + polis;
  KPI; filter All/Paid/Pending/Other; aksi Bayar Sekarang + Lihat Invoice.
- Gateway: `b2b_my_activity_log`, `b2b_my_payments`.

### v2.9.25 — Analytics + Documents (roadmap #2 + #5)
- `components/b2b/B2BAnalytics.tsx` — pure client-side; 4 KPI, 12-month
  premium bar chart (inline SVG), 3 breakdown.
- `components/b2b/B2BDocuments.tsx` — polis induk dengan signed URL 5 menit.
- Gateway additive: `b2b_bulk_list_batches` dapat `include_master_policy_url`.

## ⚠️ Deploy edge function masih diperlukan

Dari PR #407, aksi gateway baru/diubah **masih belum di deploy ke produksi**:
- `update_my_profile` (SAFE list B2B)
- `get_user_profile` (SELECT list diperluas)
- `b2b_my_activity_log` (baru)
- `b2b_my_payments` (baru)
- `b2b_bulk_list_batches` (flag `include_master_policy_url`)

Deploy:
```
supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
```

Atau aktifkan auto-deploy workflow dengan menambah repo secret
`SUPABASE_ACCESS_TOKEN` + `SUPABASE_PROJECT_REF=uyjgeteelnswphyzkjwi` di
GitHub Settings → Secrets and variables → Actions.

v2.9.26 **tidak butuh deploy edge function** — perubahan hanya styling
tombol di `components/admin/AdminLogin.tsx`.

## Peta jalan portal B2B

Sudah dibangun (4 dari 10):
- ✅ **#2** Documents Center (v2.9.25)
- ✅ **#3** Payment History (v2.9.24)
- ✅ **#5** Analytics (v2.9.25)
- ✅ **#10** Audit Log mandiri (v2.9.24)

Belum, membutuhkan schema atau dependency baru:
- **#1** Klaim portal B2B (gateway + UI)
- **#4** Manajemen Tim/PIC (`sp_b2b_members` table + invite flow)
- **#6** Preferensi Notifikasi (`sp_user_notif_prefs` table)
- **#7** Endorsement Request (schema + approval workflow)
- **#8** COI on-demand (PDF library)
- **#9** Pengingat perpanjangan (FCM cron + schema)

## Backlog lama (masih berlaku)

- **Email domain Resend** — `myinsurepath.com` belum punya record Resend
  (`resend._domainkey` NXDOMAIN per 19 Nov 2026).
- **133 pesan error mentah** — `error.message` masih bocor di 133 tempat.
- **Repo GitHub masih publik** — pertimbangkan private.
- **Berkas R2 code siap tetapi UI belum pakai** — upload klien masih ke
  Supabase Storage.
