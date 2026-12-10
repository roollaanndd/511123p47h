# Email @myinsurepath.com — gratis (Rp 0)

Dua bagian yang berbeda:

| Kebutuhan | Solusi | Biaya |
|---|---|---|
| Aplikasi **mengirim** email (kode login, OTP, reset PIN, notifikasi polis, laporan harian, email Supabase Auth) | **Resend** paket gratis | Rp 0 — 3.000 email/bulan, maks 100/hari |
| Tim **menerima** email di `halo@`, `cs@`, `roland@`… dan **membalas** sebagai alamat itu | **Cloudflare Email Routing** → Gmail, lalu Gmail "Kirim email sebagai" | Rp 0 |

Kode sudah siap: semua edge function memakai `_shared/email.ts`, pengirim per alur
sudah diatur (`security@`, `policies@`, `notifications@`, `welcome@`, default `noreply@`).
Yang belum ada hanya kunci API Resend dan verifikasi domain.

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

## B. Menerima & membalas (Cloudflare + Gmail)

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
