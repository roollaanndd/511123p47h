# Email @myinsurepath.com — gratis (Rp 0)

> **Keadaan 31 Desember 2026.** Resend sudah aktif: domainnya terverifikasi, dan dipakai untuk **mengirim** email aplikasi maupun **menerima** email di `halo@` dan alamat lain di domain ini. Bagian A tinggal catatan kalau harus menyiapkan ulang. Bagian B (Cloudflare Email Routing) **tidak dipakai**; menjalankannya mengganti MX dan menghentikan email masuk ke Resend. Email Auth dari Supabase dijelaskan di bagian C.

Dua bagian yang berbeda:

| Kebutuhan | Solusi | Biaya |
|---|---|---|
| Aplikasi **mengirim** email (kode login, OTP, reset PIN, notifikasi polis, laporan harian, email Supabase Auth) | **Resend** paket gratis | Rp 0 — 3.000 email/bulan, maks 100/hari |
| Tim **menerima** email di `halo@` dan alamat lain | **Resend**, kotak masuk di dasbornya (sejak Des 2026; dulu direncanakan lewat Cloudflare, lihat bagian B) | Rp 0, ikut kuota yang sama |

Semua edge function memakai `_shared/email.ts`, dan pengirim per alur
sudah diatur (`security@`, `policies@`, `notifications@`, `welcome@`, default `noreply@`).

## A. Mengirim dari aplikasi (Resend) — ±10 menit

1. Daftar di resend.com (gratis, tanpa kartu).
2. **API Keys → Create API key** (izin: Sending access). Salin kuncinya (`re_…`).
3. GitHub repo → **Settings → Secrets and variables → Actions**, tambahkan:
   - `RESEND_API_KEY` = kunci tadi
   - `CLOUDFLARE_API_TOKEN` = token Cloudflare dengan izin *Zone → DNS → Edit* untuk
     `myinsurepath.com` (opsional; tanpa ini record DNS ditambah manual)
   - `SUPABASE_ACCESS_TOKEN` (dari supabase.com/dashboard/account/tokens) dan
     `SUPABASE_PROJECT_REF` = `uyjgeteelnswphyzkjwi`
4. GitHub → **Actions → "Setup Resend domain + mailer" → Run workflow**
   (`add_dns=true`; `configure_auth_smtp=true` bila email login/daftar Supabase
   juga mau lewat Resend). Workflow menambah domain, menulis DKIM/SPF ke
   Cloudflare, menunggu verifikasi, lalu menyetel secret di Supabase.
5. GitHub → **Actions → "Sync email secrets to Supabase" → Run workflow**: menyalin
   `RESEND_API_KEY` ke secret edge function Supabase (dan Vault). Tanpa langkah
   ini kode di server belum punya kunci.

Resend memakai subdomain `send.myinsurepath.com` untuk bounce, jadi tidak bentrok
dengan MX Cloudflare Email Routing di domain utama.

Batas gratis: 100 email/hari. Bila suatu hari terlampaui, pengiriman berhenti
sampai besok (tidak ada tagihan otomatis). Naik ke Pro ($20/bulan) baru perlu
bila volume harian rutin di atas 100.

## B. Menerima & membalas (Cloudflare + Gmail), tidak dipakai

Pilihan awal, disimpan untuk rujukan. Email masuk sekarang diterima Resend.

1. Cloudflare → `myinsurepath.com` → **Email → Email Routing → Enable**. Cloudflare
   menambah record MX/SPF sendiri.
2. **Destination addresses**: tambahkan Gmail tujuan, klik link verifikasi.
3. **Routing rules**: buat alamat (`halo@`, `cs@`, `roland@`…) → kirim ke Gmail itu.
   Aktifkan *Catch-all* bila semua alamat lain juga mau diteruskan.
   Tambahkan juga `security@`, `policies@`, `notifications@` supaya balasan
   pengguna ke email aplikasi tidak hilang.
4. Membalas sebagai `halo@myinsurepath.com`: Gmail → Setelan → **Akun → Kirim email
   sebagai → Tambahkan alamat email lain**, SMTP `smtp.resend.com`, port 465,
   username `resend`, password = API key Resend (pakai kunci terpisah khusus Gmail).
   Balasan manual ikut terhitung di kuota 100/hari Resend.
   Alternatif tanpa Resend: SMTP `smtp.gmail.com` port 587 + App Password Google
   (butuh verifikasi 2 langkah), lalu tambahkan `include:_spf.google.com` ke SPF.

## Cek cepat

- Resend dashboard → Domains: status `Verified`.
- Admin → Insurer → pastikan `pic_email`/`admin_email` terisi, lalu coba
  "Masuk dengan email" di `/insurerapp`.
- Resend dashboard → Emails: kiriman terlihat dengan status `Delivered`.

## C. Email CRM & email Auth (v2.11.0)

Tampilan semua email dan cara menambah atau menggantinya: `docs/EMAIL_DESIGN.md`.

**Email aplikasi** (selamat datang, persetujuan polis, pembayaran, reset PIN,
kode insurer, pengingat, kampanye) dikelola di **Admin → AI & Pathy → Email CRM**.
Isi bawaan ada di `supabase/functions/_shared/emailCatalog.ts`; perubahan dari
dashboard disimpan di `sp_website_config` (`email_crm_config`). Riwayat dan kuota
memakai tabel `sp_email_log` (migrasi `20261211_email_crm.sql`, harus diterapkan
manual — lihat `docs/DATABASE_STATE.md`). Secret `RESEND_API_KEY` harus ada di
Supabase (Edge Functions → Secrets).

**Email Auth** (reset kata sandi, konfirmasi pendaftaran, magic link, ubah email,
undangan) dirender Supabase Auth, bukan Email CRM:
1. Supabase → Authentication → **SMTP Settings**: host `smtp.resend.com`, port 465,
   username `resend`, password = API key Resend, pengirim `security@myinsurepath.com`
   (atau jalankan workflow `setup-resend-domain.yml` dengan `configure_auth_smtp`).
2. Tempel isi `supabase/templates/email/*.html` ke **Authentication → Email
   Templates** (`node scripts/check-email-templates.mjs` mencetak nilainya). Berkasnya
   dibuat `scripts/build-email-templates.ts`, jangan diubah langsung.
Tanpa SMTP sendiri Supabase hanya mengirim ±2 email/jam dari alamat bawaan.

Batas Resend gratis (100/hari, 3.000/bulan) dihitung semua email, termasuk balasan
manual dan email masuk. Email CRM menahan email non-keamanan setelah batas harian
SurePath (bawaan 90) tercapai.
