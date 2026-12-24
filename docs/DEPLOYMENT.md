# SurePath — Panduan Deployment

> Terakhir diperbarui: 24 Desember 2026.

## Ringkasan: 4 hal yang dideploy TERPISAH

| Komponen | Trigger | Otomatis? |
|---|---|---|
| Web (myinsurepath.com) | push/merge ke `main` di GitHub | ✅ otomatis via Vercel |
| Edge functions Supabase | push ke `main` yang menyentuh `supabase/functions/**` atau `supabase/config.toml` | Otomatis via GitHub Actions. **Gagal sejak 22 Des 2026** karena token Supabase tidak sah; lihat §2 |
| Migrasi database | tidak ada | MANUAL, lihat §3 |
| APK Android | build di Android Studio | ❌ MANUAL |

## 1. Web — Vercel

- Vercel team: `roollaanndds-projects` (`team_afNqJ8H0darvhUlxlzTjzrjm`)
- Project production: **myinsurepath** (`prj_PFPNq8TJgm2RMircwtaIVC3rQEzd`), branch `main`.
- Project kedua: **surepath** (`prj_MLYVdGeboOTxAO5s0Xf2cwLDGohu`) — repo sama.
- Setiap PR otomatis dapat preview URL (`*-roollaanndds-projects.vercel.app`).
- Env vars wajib di Vercel: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (+ `VITE_GSC_VERIFY`, dll).
- Konfigurasi headers/CSP & SPA rewrite: `vercel.json`. CSP `connect-src` sudah mengizinkan `*.supabase.co`.

```bash
npm run build      # vite build + esbuild server.ts
npm run lint       # tsc --noEmit (banyak error TS lama — vite tetap build)
```

## 2. Edge Functions — Supabase

Project ref: `uyjgeteelnswphyzkjwi`.

### Jalur deploy: workflow "Deploy Edge Functions"

`.github/workflows/deploy-edge-functions.yml` adalah jalur yang men-deploy produksi. Terakhir berhasil 18 Des 2026 (commit `abd6233`, v2.55.0). Sejak 22 Des setiap run gagal karena `SUPABASE_ACCESS_TOKEN` tidak sah (401), jadi server tertinggal dari web.

**Memulihkan (pemilik):**

1. Buat token baru di <https://supabase.com/dashboard/account/tokens>. Catat tanggal kedaluwarsanya.
2. Perbarui secret `SUPABASE_ACCESS_TOKEN` di GitHub (Settings > Secrets and variables > Actions). `SUPABASE_PROJECT_REF` = `uyjgeteelnswphyzkjwi`.
3. Pastikan migrasi yang dibutuhkan kode baru sudah ada di produksi (`docs/DATABASE_STATE.md`).
4. Actions > Deploy Edge Functions > Run workflow, cabang `main`, isian dikosongkan.

Run pertama sesudah pemulihan men-deploy **semua** fungsi yang dideklarasikan, karena versi live lama belum membawa cap rilis. Sesudah itu hanya yang berubah.

**Cara kerjanya** (`scripts/edge-release.mjs`):

| Langkah | Isi |
|---|---|
| Pilih fungsi | Hanya yang dideklarasikan di `supabase/config.toml`. Yang ditandai `#!undeclared` tidak pernah ikut, walau `_shared/` berubah. Pembandingnya commit yang sedang hidup, jadi deploy yang gagal otomatis disusulkan |
| Antrean | Satu deploy pada satu waktu, yang berjalan tidak dibatalkan |
| Cap rilis | `_shared/release.ts` ditulis saat deploy: hash isi semua fungsi + commit. Di repo nilainya selalu `dev` |
| Urutan | `data-gateway` paling akhir. Cap yang cocok berarti fungsi lain sudah berhasil lebih dulu |
| Uji asap | `GET` = 200 dengan cap yang benar, `POST` tanpa token = 401. Selain itu run merah |

Versi Supabase CLI dikunci di workflow. Naikkan lewat PR tersendiri.

**Alarm selisih versi:** `.github/workflows/edge-version-drift.yml` membandingkan cap di produksi dengan `main` sesudah setiap deploy dan tiap 3 jam. Merah berarti layar baru mungkin memanggil server lama; ringkasannya menyebut fungsi mana dan langkahnya. Tanpa secret. Alarm ini akan merah sampai deploy pertama berhasil.

Cek sendiri kapan saja:

```bash
node scripts/edge-release.mjs plan     # apa yang belum hidup
node scripts/edge-release.mjs drift    # keluar 1 bila berbeda
```

### Rollback edge function

1. Utama: `git revert` commit yang bermasalah di `main`. Workflow men-deploy ulang fungsi yang berubah.
2. Darurat, bila Actions tidak bisa dipakai: checkout commit yang baik, lalu
   `supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi`.
   Alarm akan merah sampai `main` dan produksi sama lagi.
3. Web: promosikan deployment Vercel sebelumnya.

Titik balik terakhir yang terbukti jalan: `abd6233`.

### Deploy manual

Hanya untuk darurat. Dari checkout `main` yang bersih:

```bash
node scripts/edge-release.mjs stamp    # tanpa ini alarm menganggapnya tanpa versi
supabase functions deploy <nama> --project-ref uyjgeteelnswphyzkjwi
git checkout supabase/functions/_shared/release.ts
```

Deploy `data-gateway` dengan cap hanya bila semua fungsi lain memang sudah sama dengan `main`. Jangan men-deploy dengan menempelkan isi bundel (lihat `docs/INCIDENT_2026-10-21_data-gateway.md`).

### Integrasi GitHub di dashboard Supabase

Jangan dipakai untuk deploy, dan matikan "Deploy to production". Integrasi itu juga menjalankan migrasi secara otomatis, sedangkan riwayat migrasi repo dan produksi belum cocok (`docs/DATABASE_STATE.md`, "Menyamakan riwayat migrasi").

`supabase/config.toml` sengaja minimal: `project_id` dan blok `[functions.*]` saja, supaya tidak ada setelan layanan produksi yang tertimpa. `verify_jwt` hanya diatur di sana.

### Daftar edge functions (per v1.23.0)

| Function | Trigger | Catatan |
|---|---|---|
| `data-gateway` | HTTP | Inti — semua akses tabel sensitif lewat sini |
| `create-xendit-invoice` | HTTP | Alamat lama yang masih dipanggil app versi sebelumnya. Menjawab 503 sampai gateway didaftarkan |
| `xendit-webhook` | HTTP (Xendit callback, `verify_jwt = false`) | Menjawab 503 sampai Xendit didaftarkan. Tidak mengkredit komisi |
| `xendit-disburse` | HTTP | Menjawab 503 sampai `PAYOUT_PROVIDER` dan registrinya diisi |
| `send-otp` / `verify-otp` | HTTP | OTP email login |
| `send-whatsapp` | HTTP | WhatsApp notification |
| `submit-policy-insurer` | HTTP | Submit polis ke insurer API |
| `ocr-scan` | HTTP | AI photo scoring |
| `stnk-ocr` | HTTP | OCR STNK |
| `notify-admin` | HTTP | Telegram alert |
| `ai-policy-review` | HTTP | AI underwriting |
| `ai-finance-review` | HTTP | AI financial health |
| `ai-proxy` | HTTP | Proxy AI vendor |
| `daily-report` | HTTP | Laporan harian |
| `send-insurer-email` | HTTP | Kirim review-link email ke insurer (v1.20.0) |
| `insurer-reminder-cron` | **Supabase Cron** | Pengingat insurer tiap 4 jam (v1.22.0) — lihat di bawah |

### `insurer-reminder-cron` — scheduled function (v1.22.0+)

Edge function ini tidak dipanggil HTTP manual, melainkan dijalankan otomatis oleh **Supabase Cron** (pg_cron extension) tiap 4 jam.

**Schedule (Unix cron format):**
```
0 */4 * * *
```
Artinya: menit 0, setiap 4 jam (00:00, 04:00, 08:00, 12:00, 16:00, 20:00 UTC).

**Secret cron tidak boleh ditulis langsung di perintah cron.** Isi `cron.job` dan log `cron.job_run_details` menyimpan perintahnya apa adanya. Simpan di Vault dan baca saat berjalan:

```sql
-- Sekali: simpan lewat SQL editor. Jangan commit atau tempel nilainya di chat.
select vault.create_secret('<nilai acak>', 'CRON_SECRET', 'Dipakai jadwal pg_cron');

select cron.schedule(
  'insurer-reminder-cron',
  '0 */4 * * *',
  $$
  select net.http_post(
    url := 'https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/insurer-reminder-cron',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'CRON_SECRET')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
```

Nilai yang sama harus ada di secret edge function `CRON_SECRET` (Project Settings > Edge Functions). `renewal-reminder-cron` memakai header yang sama; `daily-report` memakai `Authorization: Bearer <CRON_SECRET>`.

Ketiga jadwal yang sekarang hidup masih menyimpan nilainya langsung di perintah, jadi anggap nilai itu sudah bocor ke log: ganti ketiga jadwal ke pola di atas, lalu rotasi nilainya di Vault dan di secret edge function pada saat yang sama. Fungsi hanya menerima satu nilai, jadi lakukan di luar jam jadwal (00:00, 01:00 dan kelipatan 4 jam UTC).

**Cek jadwal aktif** (SQL editor): `select jobname, schedule, active from cron.job;`

Function mengirim email pengingat hanya ke review token yang: belum dipakai, belum expired, dan `last_reminded_at` lebih dari 24 jam lalu (anti-spam). Counter `reminder_count` dinaikkan tiap email terkirim.

## 3. Migrasi Database

- File di `supabase/migrations/`. Terapkan **manual dan satu per satu**, dengan persetujuan pemilik, sesudah membaca `DATABASE_STATE.md`.
- **Jangan jalankan `supabase db push` atau `supabase migration repair`** sebelum riwayat disamakan. Repo dan produksi tidak cocok, dan perbaikan yang salah menjalankan ulang 105 berkas SQL lama ke produksi.
- Berkas baru wajib bernama `YYYYMMDDHHMMSS_nama.sql` (14 digit, versi unik). CI menolak selain itu (`scripts/check-migrations.mjs`). Berkas lama jangan diganti nama atau dipindah.

## 4. APK Android (Capacitor)

```bash
npm run build
npx cap sync android
# buka android/ di Android Studio → Build → Generate Signed APK/AAB
```

- `capacitor.config.ts`: appId `com.myinsurepath.os`, webDir `dist` (bundle lokal, BUKAN load dari server).
- Konsekuensi: perubahan frontend butuh rilis APK baru.
- Workflow `Android native build` di `main` gagal bila secret `VITE_SUPABASE_URL` atau `VITE_SUPABASE_ANON_KEY` kosong. Di PR tanpa secret, app hanya diuji kompilasinya dan APK/AAB tidak diunggah.
- Origin WebView = `https://localhost` → sudah diizinkan di CORS data-gateway (v4).
- OAuth redirect native: `com.myinsurepath.os://auth-callback`.

## 5. Service worker (PWA) dan cache

- Pra-cache = daftar izin di `scripts/pwa-precache.mjs`: cangkang situs, beranda, manifest dan ikon. Portal dan halaman lain disimpan saat dibuka. App toko tidak memakai service worker.
- `npm run build` gagal bila `index.html` tidak ada di pra-cache atau ukurannya di luar 600 KiB sampai 2 MiB (`scripts/check-pwa-build.mjs`).
- Rilis baru tidak memuat ulang halaman yang sedang dipakai; pengguna melihat pemberitahuan dengan tombol "Muat ulang".
- Layar yang gagal dimuat (`vite:preloadError`) ditangani `services/pwaOffline.ts`. App bertanya ke server apakah cangkangnya sudah berganti. Bila ya, service worker baru dipasang, aset lama dibuang, dan halaman dimuat ulang sekali. Bila server tidak menjawab atau rilisnya sama, tidak ada yang disentuh. Kode app tidak pernah mencabut service worker, jadi jaringan yang putus tidak menghapus salinan offline.
- Berkas `/assets/*` (nama ber-hash) di-cache setahun. Gambar lain di `public/` di-cache 1 hari. Browser yang menyimpan gambar sebelum aturan ini tetap memakai salinan lamanya sampai setahun, jadi untuk gambar yang harus segera berganti, pakai nama berkas baru.

## Checklist rilis fitur yang menyentuh gateway

1. Terapkan migrasi DB lebih dulu bila kode baru membutuhkannya. Migrasi yang mengunci RLS justru sesudah gateway hidup.
2. Merge PR ke `main`. Web dan edge function terbit sendiri-sendiri; server harus tetap melayani web versi sebelumnya.
3. Pastikan run "Deploy Edge Functions" dan "Edge version drift" hijau.
4. Bangun ulang app toko bila perubahan layar penting untuk pengguna HP.
5. Uji daftar dan masuk sebagai nasabah dan agen, di web dan app.

## `data-gateway` dan shim `dg_src_tmp` (21 Okt 2026)

Shim darurat yang memuat kode gateway dari database **sudah tidak dipakai**: audit 24 Des 2026 mendapati fungsi live adalah deploy biasa dengan 85 berkas sumber. Objek databasenya masih ada. Hapus hanya sesudah deploy normal terbukti pulih:

1. Pastikan sumber live tidak memuat `dg_bundle_tmp`.
2. Cabut `EXECUTE` pada `public.dg_bundle_tmp()`, amati 7 hari termasuk cold start.
3. Hapus fungsi itu, tabel `public.dg_src_tmp`, lalu domain `"application/javascript"`.

Latar belakang: `docs/INCIDENT_2026-10-21_data-gateway.md`.

## Urutan rilis v2.73.0 (24 Des 2026)

1. Pemilik membuat token Supabase baru dan mengisi secret GitHub `SUPABASE_ACCESS_TOKEN`. Token lama ditolak sejak 22 Des, jadi edge function di produksi masih versi 18 Des.
2. Backup database, lalu terapkan migrasi satu per satu dan cek hasilnya: `20261224093000`, `20261224120000`, `20261224150000`, `20261224160000` (kredit manual komisi; tanpa ini persetujuannya dijawab 503), lalu `20261224170000` (menyamarkan token di jalur halaman lama; sesudah `20261224093000`, jalankan saat sepi).
3. **Jangan menyetujui penarikan dari langkah ini sampai langkah 4 selesai.** `xendit-disburse` lama di produksi tidak punya sakelar dan bisa mentransfer uang sampai tertimpa. Merge PR ke `main`. Web ter-deploy lewat Vercel dan edge function lewat workflow. Deploy pertama mengirim semua fungsi yang tertinggal. **Langkah 1 wajib beres dulu:** S&K pembelian kini `2026-12-draft-2`, dan server lama (`draft-1`) menolak persetujuan SPPA dari web baru dengan `TERMS_OUTDATED`. Bila edge function gagal ter-deploy, nasabah tidak bisa menyetujui SPPA. Persetujuan lama tetap sah untuk penagihan, tetapi bila tautannya dibuka lagi halaman meminta persetujuan baru.
4. Periksa: nasabah bisa menyetujui satu SPPA uji; workflow hijau dan ringkasannya memuat `create-xendit-invoice`, `xendit-webhook`, `xendit-disburse`; `curl -X POST https://uyjgeteelnswphyzkjwi.supabase.co/functions/v1/xendit-webhook -d '{}'` menjawab 503 (versi lama menjawab 401 atau 500); lalu `select sp_payment_readiness();` menjawab `settlement_trigger: true`, satu order uji, satu penarikan uji dengan PIN, satu impor B2B kecil.
5. Perbarui `supabase/schema/production-columns.json` dan kosongkan `pending-columns.json` (cara: `docs/DATABASE_STATE.md`).

App Android lama belum mengirim PIN, jadi tarik dana dari app itu ditolak sampai app diperbarui; web tidak terpengaruh. Masalah di web diperbaiki dengan rilis baru, bukan mundur ke versi lama: peramban yang sudah memakai service worker baru menyimpan versi terakhirnya.
