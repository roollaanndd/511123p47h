# Integrasi: Cloudflare, GitHub, Resend (status & langkah)

Diperiksa 2026-12-10. Tandai langkah setelah dikerjakan.

## Status terverifikasi
| Layanan | Status | Bukti |
|---|---|---|
| Web produksi | **Vercel** (bukan Cloudflare Pages) | deployment `main` READY pada commit v2.13.0 |
| Workflow "Deploy SurePath to Cloudflare Pages" | **Dihapus di v2.13.1** (dulu selalu dilewati, job hijau palsu) | anotasi: secret `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` belum ada |
| Resend domain myinsurepath.com | Verified, kirim & terima aktif | API Resend |
| Resend untuk email aplikasi | Edge secret `RESEND_API_KEY` ada | inspeksi Supabase |
| Resend untuk email Auth (login/reset) | **Belum**: Supabase Auth masih SMTP bawaan | `custom_smtp_configured=false` |
| Cloudflare R2 | **Belum diaktifkan** di akun | API: error 10042 |

## 1. Resend → Supabase Auth (email login/reset lewat domain sendiri)
Pilih satu:
- **Manual (tercepat):** Supabase → Authentication → SMTP Settings → aktifkan Custom SMTP:
  host `smtp.resend.com`, port `465`, username `resend`, password = API key Resend
  (buat key khusus "supabase-auth" dengan izin *Sending access*), pengirim
  `noreply@myinsurepath.com`, nama `SurePath`.
- **Otomatis:** tambah GitHub secret `RESEND_API_KEY` (Settings → Secrets → Actions), lalu
  jalankan workflow *Setup Resend domain + mailer* dengan `add_dns=false`,
  `configure_auth_smtp=true`.
Setelah itu: coba "Lupa kata sandi" ke email uji dan pastikan masuk dari `noreply@myinsurepath.com`.
Rate limit email Auth ada di Supabase → Authentication → Rate Limits; naikkan setelah SMTP kustom aktif.

## 2. Cloudflare
- **R2 (unggah file):** dashboard Cloudflare → R2 → *Purchase/Enable* (butuh metode bayar;
  free tier 10 GB). Buat bucket **privat** `surepath-docs`. CORS bucket:
  `AllowedOrigins` = `https://myinsurepath.com`, `https://www.myinsurepath.com`;
  `AllowedMethods` = `PUT`; `AllowedHeaders` = `Content-Type`; `MaxAgeSeconds` = 3600.
  Buat R2 API token (Object Read & Write, terbatas ke bucket itu). Isi Supabase → Edge
  Functions → Secrets: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
  Uji: unggah KTP di profil agen; baris baru muncul di `sp_documents` dengan `bucket='r2'`.
- **Pages:** workflow `deploy-cloudflare-pages.yml` sudah dihapus (v2.13.1); produksi di Vercel.
  Bila kelak butuh cadangan di Cloudflare Pages, tambahkan lagi workflow beserta 4 secret
  (`CLOUDFLARE_API_TOKEN` izin *Pages: Edit*, `CLOUDFLARE_ACCOUNT_ID`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
- **DNS:** untuk menulis record Resend otomatis, token butuh izin *Zone → DNS → Edit*.

## 3. GitHub
- Secret yang dipakai workflow: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_PROJECT_REF`,
  `RESEND_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SENTRY_DSN`,
  serta (bila Pages dipakai) `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.
- Lindungi `main`: Settings → Branches → require PR + status check `quality-check`,
  `unit-tests`, `edge-function-types`; larang force-push.
- Aktifkan Dependabot alerts dan Secret scanning push protection.

## 4. Uji akses dua akun
`node scripts/idor-probe.mjs` (lihat header skrip). Pakai dua akun uji, sebaiknya di staging.
Hanya membaca; keluar kode 1 bila ada celah.
