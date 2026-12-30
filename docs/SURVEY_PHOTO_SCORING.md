# Penilaian Foto Survei (skor-foto-v1, pathy-photo-v1)

Status: tabel poin disetujui pemilik pada 13 Des 2026 (v2.26.0). v2.102.0 menambah peringkat A sampai E,
catatan kondisi awal kendaraan, baca antar foto untuk keempat sisi, dan duplikat berkas persis, tanpa
mengubah poin atau batas lulus.

Arahan pemilik (13 Des 2026): analisa foto survei harus akurat, terukur dan tidak berubah-ubah;
setiap nilai punya dasar; skor di bawah 80 ditolak; hasil tampil detail; Pathy ketat dan konsisten;
foto paling lama 5 hari sebelum diinput ke SurePath.

## 1. Cara kerja

1. **Klien** (wizard agen, wizard nasabah, B2B) membaca data berkas ASLI sebelum foto dikompres:
   nama berkas, format asli, tanggal ambil (EXIF), aplikasi pembuat (EXIF Software), perangkat,
   GPS, dan penanda AI di metadata (IPTC `trainedAlgorithmicMedia`, Midjourney, DALL-E,
   Stable Diffusion, Adobe Firefly, parameter Stable Diffusion). Kode: `services/photoExif.ts`,
   `services/surveyPhotoMeta.ts`.
2. Foto dikompres sekali (`prepareSurveyPhoto`, memo per berkas) sehingga byte yang dinilai saat
   pemeriksaan awal sama persis dengan byte yang diarsipkan.
3. **Pathy membaca, tidak menilai.** Edge function `verify-survey-photos` mengirim tiap foto ke model
   dengan panduan berversi (`pathyPhotoPrompt.ts`, suhu 0, jawaban JSON). Model hanya mengisi temuan
   berupa pilihan tetap: TIDAK / MUNGKIN / JELAS, RINGAN / SEDANG / BERAT, kelompok warna. MUNGKIN atau
   JELAS tanpa bukti tertulis otomatis diturunkan menjadi TIDAK. Model tidak diberi data STNK.
4. **Kode yang menilai.** `scoring.ts` mulai dari 100 dan memotong poin menurut tabel di bawah.
   Pembandingan plat, rangka, warna, merek, tanggal, GPS dan duplikat dilakukan kode, bukan model.
5. **Konsisten.** Hasil baca model di-cache per SHA-256 isi foto + versi panduan
   (`agent-docs/_pathy-cache/<versi>/`, objek penyimpanan privat, bukan tabel). Foto yang sama selalu
   memberi temuan yang sama, dan tabel yang sama selalu memberi skor yang sama. Waktu acuan adalah
   waktu foto diinput (bukan jam server saat dinilai ulang).

## 2. Rumus

- Skor = 100 + jumlah potongan, minimal 0.
- Satu temuan **Tolak** membuat skor 0, apa pun sisanya.
- Batas kelompok: total potongan kerusakan paling banyak 45 poin; potongan "tidak ada tanggal"
  paling banyak 20 poin.
- Satu bagian kerusakan dengan tingkat yang sama dihitung sekali walau terlihat di beberapa foto.
- Tanggal: satu potongan per foto, dari sumber mana pun yang pertama melanggar (data berkas,
  nama berkas seperti `IMG-20261210-WA0001.jpg`, atau cap tanggal tercetak di foto).
  Hitungan hari memakai hari kalender WIB.

## 3. Status

| Status | Syarat | Akibat |
|---|---|---|
| **Lolos** | Skor ≥ 80, tanpa temuan Tolak, semua foto terbaca | Pengajuan bisa lanjut |
| **Ditolak** | Ada temuan Tolak, atau skor < 80 | Wizard tidak bisa mengajukan; temuan `PHOTO_AI_REJECT` (DECLINE) di `uw_server` |
| **Belum dapat dinilai** | Skor sementara ≥ 80 tetapi sebagian foto belum terbaca AI (atau AI sedang tidak tersedia) | Dirujuk ke underwriter (`PHOTO_AI_REVIEW`, REFER), seperti v2.24 |

Sejak v2.66.0, jawaban model yang tidak memuat `is_vehicle_photo` (objek error, JSON terpotong) dihitung sebagai foto **belum terbaca**, bukan diisi nilai bawaan "foto kendaraan, tanpa tanda". Sebelumnya jawaban seperti itu bisa membuat foto yang tidak pernah benar-benar dibaca menjadi Lolos. Ditemukan oleh `evals/photo` (promptfoo); uji di `surveyPhotoScoring.test.ts`.

## 4. Tabel poin

| Kelompok | Kode | Temuan | Dihitung | Poin |
|---|---|---|---|---|
| Tolak langsung | `DUP_OTHER_VEHICLE` | Foto sama dengan foto kendaraan lain (plat berbeda) yang pernah diunggah ke SurePath | per foto | **Tolak** (skor 0) |
| Tolak langsung | `DUP_CLAIM` | Foto sama dengan foto klaim di SurePath | per foto | **Tolak** (skor 0) |
| Tolak langsung | `PLATE_MISMATCH` | Plat nomor di foto berbeda dengan STNK | per pengajuan | **Tolak** (skor 0) |
| Tolak langsung | `CHASSIS_MISMATCH` | Nomor rangka di foto berbeda dengan STNK | per pengajuan | **Tolak** (skor 0) |
| Tolak langsung | `DIFFERENT_VEHICLE_CLEAR` | Foto jelas memperlihatkan kendaraan yang berbeda | per pengajuan | **Tolak** (skor 0) |
| Tolak langsung | `AI_METADATA` | Data berkas menandai gambar dibuat atau diubah AI | per foto | **Tolak** (skor 0) |
| Slot dan kualitas | `SLOT_MISSING` | Foto wajib tidak ada | per slot | −20 |
| Slot dan kualitas | `WRONG_PHOTO` | Bukan foto kendaraan atau sudut tidak sesuai slot | per foto | −20 |
| Slot dan kualitas | `UNUSABLE_CLEAR` | Foto tidak layak (buram, gelap, terpotong): jelas | per foto | −10 |
| Slot dan kualitas | `UNUSABLE_POSSIBLE` | Foto kurang layak (buram, gelap, terpotong): mungkin | per foto | −3 |
| Identitas kendaraan | `PLATE_NEAR` | Plat terbaca beda satu karakter dengan STNK | per pengajuan | −10 |
| Identitas kendaraan | `PLATE_UNREADABLE` | Plat tidak terbaca di foto depan maupun belakang | per pengajuan | −15 |
| Identitas kendaraan | `CHASSIS_UNREADABLE` | Nomor rangka tidak terbaca di foto nomor rangka | per pengajuan | −5 |
| Identitas kendaraan | `COLOR_MISMATCH` | Warna bodi di foto berbeda dengan STNK | per pengajuan | −40 |
| Identitas kendaraan | `MAKE_MISMATCH` | Merek di foto berbeda dengan STNK | per pengajuan | −40 |
| Identitas kendaraan | `DIFFERENT_VEHICLE_POSSIBLE` | Foto mungkin memperlihatkan kendaraan yang berbeda | per pengajuan | −30 |
| Kerusakan | `DAMAGE_LIGHT` | Kerusakan ringan (baret, lecet, penyok kecil) | per kerusakan | −2 |
| Kerusakan | `DAMAGE_MEDIUM` | Kerusakan sedang (penyok jelas, retak) | per kerusakan | −5 |
| Kerusakan | `DAMAGE_HEAVY` | Kerusakan berat (panel rusak parah, kaca pecah, bagian hilang) | per kerusakan | −15 |
| Edit | `EDIT_SOFTWARE` | Data berkas mencatat aplikasi edit foto | per foto | −30 |
| Edit | `EDITED_CLEAR` | Tanda foto diedit: jelas | per foto | −40 |
| Edit | `EDITED_POSSIBLE` | Tanda foto diedit: mungkin | per foto | −15 |
| Gambar AI | `AI_IMAGE_CLEAR` | Tanda gambar buatan AI: jelas | per foto | −60 |
| Gambar AI | `AI_IMAGE_POSSIBLE` | Tanda gambar buatan AI: mungkin | per foto | −25 |
| Sumber foto | `SCREEN_CLEAR` | Foto dari layar atau tangkapan layar: jelas | per foto | −60 |
| Sumber foto | `SCREEN_POSSIBLE` | Foto dari layar atau tangkapan layar: mungkin | per foto | −25 |
| Sumber foto | `SCREENSHOT_NAME` | Nama berkas menunjukkan tangkapan layar | per foto | −60 |
| Sumber foto | `DOWNLOADED_CLEAR` | Foto unduhan internet (watermark, brosur): jelas | per foto | −60 |
| Sumber foto | `DOWNLOADED_POSSIBLE` | Foto unduhan internet: mungkin | per foto | −25 |
| Sumber foto | `NON_CAMERA_FORMAT` | Format berkas asli bukan foto kamera (PNG, WEBP, GIF) | per foto | −20 |
| Tanggal | `PHOTO_TOO_OLD` | Tanggal foto lebih dari 5 hari sebelum diinput (data berkas, nama berkas, atau cap tanggal) | per foto | −25 |
| Tanggal | `PHOTO_FUTURE_DATE` | Tanggal foto lebih dari 1 hari sesudah diinput | per foto | −25 |
| Tanggal | `NO_TIMESTAMP` | Tidak ada tanggal foto sama sekali (data berkas, nama berkas, cap tanggal) | per foto | −5 |
| Lokasi | `GPS_SPREAD` | Lokasi GPS antar foto berjauhan lebih dari 1 km | per pengajuan | −30 |
| Lokasi | `LOCATION_CLEAR` | Latar antar foto jelas berbeda lokasi atau waktu | per pengajuan | −20 |
| Lokasi | `LOCATION_POSSIBLE` | Latar antar foto mungkin berbeda lokasi atau waktu | per pengajuan | −10 |
| Duplikat | `DUP_IN_SET` | Foto yang sama dipakai untuk dua slot | per foto | −30 |
| Duplikat | `DUP_SAME_VEHICLE` | Foto sama dengan foto kendaraan yang sama di order lain (dicatat saja) | per foto | 0 (catatan) |

Contoh: satu baret ringan (−2) dan satu foto tanpa tanggal (−5) = 93, **lolos**.
Satu foto berumur 7 hari (−25) = 75, **ditolak**. Foto diedit "mungkin" (−15) dan lokasi "mungkin"
berbeda (−10) = 75, **ditolak**.

## 4a. Peringkat dan kondisi awal (v2.102.0, `peringkat-foto-v1`)

Peringkat hanya membaca skor dan status yang sudah dihitung dari tabel di atas. Ia tidak mengubah poin,
batas lulus 80, atau keputusan, jadi foto yang sama selalu mendapat peringkat yang sama. Kode:
`ratingFor()` dan `RATING_BANDS` di `supabase/functions/_shared/surveyPhotoRules.ts`.

| Peringkat | Arti | Skor |
|---|---|---|
| A | Sangat baik, lolos tanpa temuan berarti | 95–100 |
| B | Baik, lolos dengan catatan kecil (lecet ringan, tanpa cap tanggal) | 88–94 |
| C | Cukup, lolos di batas bawah; underwriter sebaiknya melihat catatannya | 80–87 |
| D | Ditolak otomatis | di bawah 80 |
| E | Ditolak langsung (temuan tolak: plat/rangka beda, kendaraan beda, foto dipakai ulang, penanda AI) | 0 |

Foto yang belum dapat dinilai tidak mendapat peringkat.

**Kondisi awal kendaraan.** Setiap potongan kerusakan (baret, lecet, penyok, retak, kaca pecah) juga
dicatat sebagai daftar kondisi awal (`damage_notes`: sisi, tingkat, keterangan) dan ditampilkan ke mitra,
admin dan asuransi. Binder OONA mengecualikan kerusakan yang sudah ada sebelum polis; daftar ini bukti
kondisinya saat survei.

**Cakupan baca antar foto.** Model menerima paling banyak 3 gambar sekali baca. Baca pertama tetap
depan, belakang, kanan (kunci cache lama tidak berubah). Bila foto kiri ada, baca kedua memakai kiri,
depan, belakang, lalu temuan terberat dari kedua baca yang dipakai. Jadi lokasi dan kendaraan di keempat
sisi ikut dibandingkan.

**Duplikat berkas persis.** Selain hash visual, sidik 64 bit dari SHA-256 tiap foto disimpan
(`sp_photo_hashes`, jenis `SURVEY_SHA`) dan dicari di order lain. Pemeriksaan ini tidak memakai pustaka
gambar, jadi tetap berjalan bila hash visual gagal dibuat di server. Berkas yang persis sama di order
kendaraan lain ditolak langsung (`DUP_OTHER_VEHICLE`); berkas yang sudah diubah (dipotong, diputar,
dikompres ulang) hanya tertangkap oleh hash visual.

## 5. Panduan Pathy

Teks lengkap ada di `supabase/functions/verify-survey-photos/pathyPhotoPrompt.ts` (konstanta
`GUIDELINE`). Ringkasnya:

- Peran: surveyor kendaraan dan auditor forensik foto. Tidak memberi nilai, tidak memutuskan, tidak menebak.
- JELAS = terlihat nyata dan bisa ditunjuk. MUNGKIN = tanda cukup kuat tapi bisa dijelaskan lain.
  TIDAK = tidak ada tanda atau ragu. Ragu selalu TIDAK. Setiap MUNGKIN/JELAS wajib ada bukti.
- Ciri edit, ciri gambar AI, ciri foto layar dan ciri foto unduhan ditulis eksplisit.
- Kerusakan hanya yang jelas terlihat, satu bagian satu baris, dengan definisi RINGAN/SEDANG/BERAT.
- Plat dan rangka hanya ditulis bila semua karakter terbaca; warna dari daftar tetap; merek hanya
  bila emblem terlihat; tanggal hanya bila tercetak di foto.
- Pemeriksaan kedua membandingkan foto luar sekaligus: kendaraan sama atau tidak, lokasi dan waktu
  sama atau tidak.

Pembacaan model diuji otomatis dengan gambar sintetis di `evals/photo` (lihat `docs/AI_EVALS.md`). Panggilan model ada di `verify-survey-photos/vision.ts` (suhu 0, seed 42, JSON), dipakai fungsi dan uji yang sama.

## 5a. Laporan, catatan AI, dan siapa melihat apa (v2.36)

Permintaan pemilik 16 Des 2026: hasil analisa 5 sisi (depan, kiri, kanan, belakang, interior)
tampil lengkap dengan rincian skor, dilampirkan ke asuransi dan admin, bisa dicetak, dan diberi
catatan bahwa hasil dicek AI sehingga bisa keliru.

- **Satu sumber aturan.** Tabel poin, batas lulus, batas kelompok dan versi aturan kini ada di
  `supabase/functions/_shared/surveyPhotoRules.ts`. `scoring.ts` mengimpor dan mengekspor ulang
  tabel yang sama (nilainya tidak berubah). Panel "Aturan penilaian" di aplikasi dan bagian aturan
  di laporan PDF dibangun dari tabel ini, jadi yang dibaca agen, admin dan asuransi selalu sama
  dengan yang dipakai server.
- **Catatan AI.** Kalimat tetap `SURVEY_AI_DISCLAIMER` ("... dibuat otomatis dengan bantuan AI
  (Pathy) dan bisa saja keliru ...") tampil di setiap rincian skor dan di halaman pertama serta
  kaki setiap halaman PDF. Keputusan akhir ada pada underwriter asuransi.
- **Temuan per foto** (`components/shared/SurveyPhotoFindings.tsx`): potongan dengan kode aturan,
  tanda forensik visual beserta buktinya, yang terbaca AI, data berkas, duplikat, sidik SHA-256,
  dan catatan forensik **0 poin** dari `_shared/surveyPhotoForensics.ts` (misalnya data kamera,
  tanggal EXIF atau GPS tidak ada). Catatan 0 poin tidak mengubah skor.
- **Laporan PDF** (`services/surveyReportPdf.ts`, `buildSurveyVerificationReportModel` dan
  `buildSurveyVerificationPdf`): ringkasan order (hanya kode agen), status, skor dan batas 80,
  rincian potongan, pemeriksaan antar foto, temuan per foto dengan SHA-256 lengkap dan gambar kecil
  bila bisa dimuat, rumus dan tabel aturan, versi aturan dan panduan, serta catatan AI. Admin
  (Antrean Review) dan portal asuransi punya tombol unduh dan cetak.
- **Asuransi tidak menerima data agen.** `toInsurerOrder` (`_shared/insurerView.ts`) kini juga
  meredaksi `vehicle_details.photo_verification`: tanpa path, nama berkas asli, model perangkat,
  koordinat GPS, dan pengisi penilaian; yang tersisa hanya ada atau tidaknya data itu. Meta dokumen
  survei di `insurer_list_order_documents` diredaksi dengan cara yang sama.
- **Pemeriksaan awal** (wizard agen) kini mengembalikan rincian per foto dan bacaan antar foto,
  sehingga agen melihat temuan yang sama sebelum order dibuat.

## 6. Mengubah aturan

- Mengubah teks panduan atau skema jawaban **wajib** menaikkan `PROMPT_VERSION`.
- Mengubah tabel poin, batas, atau rumus **wajib** menaikkan `SCORING_VERSION` dan memperbarui
  tabel di dokumen ini (tes `surveyPhotoScoring.test.ts` memastikan setiap kode ada di sini).
- Perubahan tabel perlu persetujuan pemilik.

## 7. Batasan yang harus diketahui

- **Tidak ada sistem yang mendeteksi 100% kecurangan.** Penilaian ini memperkecil celah dan membuat
  setiap keputusan bisa dijelaskan, tetapi tidak menjamin nol kecurangan.
- Data berkas dikirim oleh perangkat pengguna. Data itu hanya bisa **menambah** potongan, tidak pernah
  menaikkan skor. Orang yang curang bisa menghapusnya (WhatsApp, misalnya, menghapus EXIF dan GPS),
  sehingga foto tanpa data berkas hanya terkena potongan kecil "tidak ada tanggal".
- Deteksi gambar AI dan foto diedit oleh model bersifat perkiraan. Gambar AI yang sangat rapi bisa
  lolos, dan foto asli dengan cahaya aneh bisa terbaca "mungkin". Karena itu temuan "mungkin" diberi
  poin kecil dan hanya temuan yang terbukti (metadata AI, plat/rangka beda, duplikat) yang langsung menolak.
- Risiko tolak keliru: foto yang diambil lebih dari 5 hari sebelum diinput selalu ditolak, walaupun
  asli. Agen perlu memotret ulang.
- Penanda C2PA saja tidak dianggap tanda AI, karena kamera dan ponsel modern juga menulisnya.

## 8. Content Credentials (C2PA), v2.62.0

- Saat agen memilih foto, aplikasi membaca manifest C2PA dari **berkas asli** (sebelum kompresi, yang
  membuang manifest) dengan SDK resmi `@contentauth/c2pa-web` (Content Authenticity Initiative, MIT).
  Kode: `services/c2paReader.ts`, ringkasan murni di `supabase/functions/_shared/surveyPhotoC2pa.ts`.
- SDK berjalan di web worker dengan WebAssembly ±9,3 MB (±3,4 MB terkompresi). WASM hanya diunduh bila
  berkas punya tanda manifest (kotak JUMBF `jumb` dan label `c2pa`), sekali per sesi, dengan batas waktu
  15 detik. Kebanyakan foto HP tidak punya manifest, jadi tidak ada unduhan.
- **Masuk ke skor hanya lewat aturan `AI_METADATA` yang sudah ada** (tabel poin tidak berubah): bila
  salah satu manifest di berkas (termasuk manifest bahan) mencatat sumber digital IPTC
  `trainedAlgorithmicMedia` atau `compositeWithTrainedAlgorithmicMedia`, penanda
  "C2PA: gambar dibuat AI" atau "C2PA: gambar diubah dengan AI" (dengan nama penanda tangan, mis.
  OpenAI) ditambahkan ke penanda AI. Itu istilah yang sama yang sudah dicari di teks berkas. Artinya foto
  yang dihapus objeknya dengan AI di HP (mis. Galaxy AI) juga ditolak, sama seperti aturan sebelumnya.
- Sinyal lain hanya **catatan 0 poin** di panel temuan dan PDF, sampai pemilik menyetujui aturan sendiri:
  tanda tangan tidak sah (berkas berubah setelah ditandatangani), riwayat edit (diedit, dipotong, bagian
  dihapus, warna diubah, dll.), sumber tangkapan layar atau gambar buatan perangkat lunak, nama aplikasi,
  penerbit tanda tangan, dan manifest yang gagal dibaca.
- Manifest foto kamera yang sah **tidak menambah poin**. Tidak adanya manifest tidak membuktikan foto asli.
- Portal asuransi tidak menerima nama penerbit tanda tangan dan nama aplikasi untuk foto kamera biasa,
  karena bisa menunjukkan merek perangkat agen.
