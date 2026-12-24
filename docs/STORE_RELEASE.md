# Rilis Google Play & App Store — Kesiapan dan Langkah Listing

Diperbarui 13 Des 2026 (dicek langsung terhadap repo di v2.24.0 dan aturan toko yang berlaku hari ini).
Menggantikan `docs/PLAY_STORE.md` (v2.5.12) yang sudah usang.

**Paket:** `com.myinsurepath.os` · **Arsitektur:** Capacitor 8 membungkus bundel web yang sama (`dist/`).
**Status singkat:** Android bisa dibuild di CI tapi belum layak submit; iOS belum punya proyek.

### Status per 24 Des 2026 (v2.72.0)

| Bagian | Status |
|---|---|
| Fase A: hapus akun mandiri, app khusus Nasabah/Mitra, login Google disembunyikan di app | Selesai (v2.28.0), file foto ikut terhapus (v2.30.2) |
| versionCode Android dari APP_VERSION | Selesai (PR #482) |
| Proyek iOS (`ios/`, Capacitor 8, Swift Package Manager) | Selesai (v2.72.0): khusus iPhone, potret, bundle `com.myinsurepath.os`, ikon 1024, splash, izin kamera/galeri berbahasa Indonesia, `PrivacyInfo.xcprivacy`, skema `com.myinsurepath.os://` |
| Versi iOS | `MARKETING_VERSION` = APP_VERSION, nomor build = versionCode Android, dijaga `scripts/sync-android-version.mjs` (`--check` di CI) |
| Build iOS di CI | `.github/workflows/ios-native-build.yml` (macos-26, Xcode 26), **tanpa tanda tangan** |
| Plugin native (`services/nativeBridge.ts`) | Selesai: unduhan (CSV, PDF, QR) lewat lembar bagikan sistem; tautan luar dan halaman bayar di browser dalam app; tombol back Android; deep link `com.myinsurepath.os://` dan `https://myinsurepath.com/`; splash; getar lewat mesin haptic sistem (iPhone sebelumnya tidak bergetar sama sekali); event `sp:native-resume` saat kembali ke app |
| Kamera | Lewat pemilih foto sistem dari `<input type="file">` (kamera atau galeri), izin sudah ada; plugin kamera khusus belum perlu |
| Notifikasi push | **Belum**: butuh proyek Firebase (`google-services.json`) dan kunci APNs dari akun Apple pemilik |
| Kunci biometrik PIN Mitra | **Belum** |
| Universal Links (iOS) / App Links (Android) untuk kembali dari pembayaran | **Belum**: butuh Team ID Apple (untuk `apple-app-site-association`) dan sidik jari kunci Play App Signing. Sementara: halaman bayar dibuka di browser dalam app; menutupnya memicu `sp:native-resume` |
| Tanda tangan iOS + upload TestFlight otomatis | **Belum**: butuh sertifikat distribusi, profil, dan App Store Connect API key di GitHub Secrets |

Label "App Privacy" di App Store Connect harus cocok dengan `ios/App/App/PrivacyInfo.xcprivacy` dan
kebijakan privasi: nama, email, telepon, alamat, foto, ID pengguna, riwayat pembelian, info keuangan
lain (rekening komisi Mitra), data lain (NIK/KTP), data crash (Sentry); semua untuk fungsi app, tanpa
pelacakan.

---

## 1. Hambatan, urut dari yang paling menentukan

| # | Hambatan | Toko | Dampak | Pemilik |
|---|---|---|---|---|
| 1 | **Tidak ada hapus akun mandiri** untuk Nasabah dan Mitra. Yang ada hanya hapus akun oleh admin. | Keduanya | Ditolak pasti (Apple 5.1.1(v); Play: wajib jalur di app **dan** halaman web). | Kode |
| 2 | **App membuka situs marketing** di `/`, dan semua portal (Admin, Operator, Insurer, Financing dengan angka demo) ikut di dalam APK. Belum ada fitur native sama sekali (hanya `@capacitor/core`). | App Store terutama | Risiko tinggi ditolak Apple 4.2 / 4.2.2 ("repackaged website", "marketing materials"). Layar demo Financing juga bisa dibaca sebagai fitur pinjaman tanpa izin. | Kode + keputusan produk |
| 3 | **Belum ada proyek iOS.** | App Store | TestFlight belum bisa. Butuh `@capacitor/ios`, Mac/runner macOS dengan Xcode 26 (wajib sejak 28 Apr 2026). | Kode + akun Apple |
| 4 | **Login Google** lewat Google Identity Services di WebView. | Keduanya | Google memblokir OAuth di WebView tertanam; di iOS, Apple 4.8 mewajibkan opsi login setara (mis. Sign in with Apple) bila Google dipakai. | Kode |
| 5 | **versionCode selalu 89** di setiap build CI (skrip sinkron hanya +1 dari file yang tidak pernah di-commit). | Play | Upload kedua ditolak. **Diperbaiki di PR ini**: versionCode diturunkan dari APP_VERSION (2.24.0 → 2024000). | Selesai |
| 6 | **Build rilis tidak ditandatangani**: log CI main 12 Des menulis "Release signing secrets are not configured". `public/.well-known/assetlinks.json` memuat satu sidik jari SHA-256 yang asalnya belum diketahui. | Play | AAB tak bisa diupload. Sidik jari App Links harus diganti dengan kunci Play App Signing. | Pemilik |
| 7 | **Kebijakan privasi** belum menyebut badan hukum dan alamat, daftar pemroses pihak ketiga (penyedia AI, pembayaran, Sentry, Supabase, Vercel, Resend), masa simpan data, dan cara hapus akun. Email kontak memakai `surepath.id`, bukan domain utama. Klaim "licensed"/"OJK-registered" perlu dasar yang bisa ditunjukkan. | Keduanya | Formulir Data safety / label privasi Apple harus cocok dengan kebijakan ini. | Pemilik + legal |
| 8 | **Kembali dari pembayaran**: Xendit mengarah ke `https://myinsurepath.com/payment/...` di browser luar; app tidak tahu pembayaran selesai. | Keduanya | Pengalaman buruk saat review; perlu App Links / Universal Links atau `@capacitor/browser` + polling status. | Kode |
| 9 | **Akun reviewer**: app berlogin wajib menyediakan akun uji yang berfungsi tanpa OTP/PIN manual yang tidak bisa diterima reviewer. | Keduanya | Tanpa itu, review berhenti. | Kode + pemilik |

Yang sudah siap: `targetSdk 36` (wajib untuk upload sejak 31 Agu 2026), `minSdk 24`, `compileSdk 36`,
AAB + minify di CI, `allowBackup=false`, cleartext mati, izin kamera/foto wajar, CORS edge function
sudah mengizinkan `https://localhost` (Android) dan `capacitor://localhost` (iOS), ikon Play 512×512
dan feature graphic 1024×500 di `public/`.

---

## 2. Rencana kerja kode (PR terpisah, berurutan)

**Fase A — syarat wajib kedua toko**
1. Hapus akun mandiri: tombol di Profil Nasabah dan Mitra → konfirmasi kode email → permintaan tercatat,
   akun langsung nonaktif, data pribadi dianonimkan setelah masa simpan yang diwajibkan regulasi; data polis
   dan transaksi disimpan sesuai kewajiban hukum dan disebut di kebijakan privasi. Halaman web publik
   `/hapus-akun` untuk pengguna yang sudah uninstall. Antrean di Admin. (Aplikasi keuangan boleh memakai
   langkah konfirmasi tambahan menurut panduan Apple; saldo komisi Mitra perlu aturan: dicairkan dulu.)
2. Pintu masuk native: di build Capacitor, `/` langsung ke pilihan Nasabah / Mitra lalu login. Admin,
   Operator, Insurer, B2B dan Financing tidak bisa dibuka dari build toko (tetap di web).
3. Login Google: sembunyikan di build native sampai ada login native, atau tambahkan Google native +
   Sign in with Apple.

**Fase B — terasa seperti app (syarat praktis Apple 4.2)**
4. Plugin native: `@capacitor/app` (tombol back, deep link), `@capacitor/camera` (foto STNK/survei/klaim),
   `@capacitor/push-notifications` (status polis, klaim, komisi), `@capacitor/share` + `filesystem`
   (simpan/bagikan PDF polis & penawaran), splash dan status bar, kunci biometrik untuk PIN Mitra.
5. App Links (Android) dan Universal Links (iOS) untuk kembali dari pembayaran dan tautan email.

**Fase C — iOS**
6. `npx cap add ios`, bundle ID `com.myinsurepath.os`, ikon 1024, `PrivacyInfo.xcprivacy`, izin kamera/foto
   berbahasa Indonesia, workflow GitHub Actions macOS (Xcode 26) yang mengupload ke TestFlight dengan
   App Store Connect API key (disimpan di GitHub Secrets oleh pemilik).

---

## 3. Langkah pemilik (tidak bisa dikerjakan dari kode)

1. **D-U-N-S Number** untuk PT Ruang Proteksi Indonesia (gratis, lewat Dun & Bradstreet; beberapa hari
   kerja). Dibutuhkan untuk akun organisasi di kedua toko.
2. **Akun Google Play Console tipe Organisasi** atas nama PT (biaya sekali USD 25, verifikasi identitas
   dan organisasi). Akun pribadi yang dibuat setelah 13 Nov 2023 wajib uji tertutup 12 penguji selama 14
   hari sebelum produksi; akun organisasi menghindari syarat itu.
3. **Apple Developer Program tipe Organisasi** atas nama PT (USD 99 per tahun). Aplikasi asuransi wajib
   gratis, patuh hukum di wilayah distribusi, dan tidak boleh memakai In-App Purchase (pembayaran premi
   lewat Xendit/DOKU tetap boleh).
4. **Keystore rilis** atau aktifkan **Play App Signing** dengan upload key; simpan sebagai secret
   `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
   Cadangkan di dua tempat terpisah. Lalu ganti sidik jari di `assetlinks.json` dengan sidik jari
   app signing key dari Play Console.
5. **Bukti legal** yang disiapkan untuk reviewer bila diminta: dasar kegiatan pemasaran asuransi (PKS
   dengan perusahaan asuransi rekanan dan izin/registrasi yang relevan), pendaftaran PSE Lingkup Privat
   di Komdigi, dan kebijakan privasi yang sesuai UU PDP.
6. **Isi kebijakan privasi** yang final (lihat hambatan #7) sebelum mengisi Data safety dan label Apple.

---

## 4. Langkah listing

### Google Play
1. Buat app di Play Console: nama "SurePath", bahasa default Indonesia, kategori **Finance**, gratis.
2. App content: kebijakan privasi (`https://myinsurepath.com/privacy`), **App access** (akun uji Nasabah
   dan Mitra + petunjuk), Ads (tidak ada iklan), rating konten (kuesioner IARC), target audiens 18+,
   **Data safety** (termasuk pertanyaan hapus akun dan tautan web hapus akun), **Financial features
   declaration** (pilih Insurance), Government apps: tidak.
3. Store listing: ikon 512×512, feature graphic 1024×500, minimal 2 screenshot ponsel (disarankan 4–8),
   deskripsi pendek ≤80 karakter dan panjang ≤4000 karakter (bahan di `docs/play-store-aso.md`).
4. Rilis: **Internal testing** (sampai 100 penguji, tersedia dalam hitungan menit) → **Closed testing**
   → **Production** bertahap 10–20% → 100%.

### App Store
1. App Store Connect: buat app, bundle ID `com.myinsurepath.os`, SKU, kategori Finance.
2. Upload build dari Xcode 26 / CI ke **TestFlight**: penguji internal (tim, tanpa review) lalu eksternal
   (perlu Beta App Review singkat).
3. Isi **App Privacy** (label nutrisi privasi), **age rating**, URL privasi dan support, screenshot
   iPhone 6,9". Proyek iOS dibatasi iPhone saja (`TARGETED_DEVICE_FAMILY = 1`), jadi screenshot iPad
   tidak wajib.
4. **App Review Information**: akun uji yang berfungsi, catatan bahwa SurePath memasarkan produk perusahaan
   asuransi berizin OJK, pembayaran premi lewat payment gateway (bukan barang digital), serta di mana letak
   hapus akun.
5. Submit for Review → rilis manual atau bertahap (phased release 7 hari).

---

## 5. Build lokal

```bash
npm run build:android            # sinkron versi → vite build → cap sync
cd android && gradle bundleBaseRelease
```

Keluaran: `android/app/build/outputs/bundle/baseRelease/app-base-release.aab`.
CI (`.github/workflows/android-native-build.yml`) membuat AAB yang sama di setiap push ke `main`; tanpa
secret signing hasilnya tidak bertanda tangan dan tidak bisa diupload.

versionCode tidak perlu diubah manual: `scripts/sync-android-version.mjs` menghitungnya dari
`APP_VERSION` (`major×1.000.000 + minor×1.000 + patch`), jadi setiap versi baru otomatis lebih besar.

### iOS (butuh Mac dengan Xcode 26)

```bash
npm run build:ios                # sinkron versi → vite build → cap sync ios
open ios/App/App.xcodeproj       # pilih tim pengembang, lalu Product › Archive
```

Proyek memakai Swift Package Manager (tanpa CocoaPods): `ios/App/CapApp-SPM/Package.swift` ditulis ulang
oleh `cap sync ios` dari plugin di `package.json`, jadi jangan diedit manual. Setelah menambah plugin
Capacitor, jalankan `npx cap sync` dan commit perubahan di `ios/` dan `android/`.

CI (`.github/workflows/ios-native-build.yml`) membangun app untuk iPhone tanpa tanda tangan di setiap PR
yang menyentuh UI atau `ios/`, lalu memeriksa bundle ID, versi, manifes privasi dan aset web di dalam app.
Tanda tangan dan upload TestFlight ditambahkan setelah pemilik punya akun Apple Developer organisasi dan
menyimpan sertifikat distribusi, profil, serta App Store Connect API key di GitHub Secrets.

Ikon iOS (`ios/App/App/Assets.xcassets/AppIcon.appiconset`) saat ini diperbesar dari ikon Play 512 px.
Untuk ketajaman terbaik di App Store, ganti dengan ekspor 1024×1024 dari file desain asli (PNG tanpa
transparansi).
