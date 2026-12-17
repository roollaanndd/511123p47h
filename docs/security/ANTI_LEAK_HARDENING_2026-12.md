# Review anti-bocor & pengerasan keamanan — Desember 2026

Ditujukan menjawab permintaan: antisipasi hacking, eksploitasi, dan kebocoran
data. Dokumen ini mencatat apa yang sudah terpasang, apa yang baru ditambah,
dan apa yang menjadi tindakan pemilik (dashboard Supabase). Setiap temuan
di-grounding pada bukti: linter keamanan Supabase (17 Des 2026) dan pembacaan
kode, bukan dugaan.

Ringkasan: tidak ditemukan rahasia yang ter-commit, dan 45 tabel ber-RLS tanpa
policy berada dalam keadaan **aman** (tolak-semua untuk klien). Dua perbaikan
nyata di sisi batas percobaan dan pemantauan ditambahkan; sisanya adalah
tindakan setelan pemilik.

---

## 1. Yang SUDAH terpasang (tidak perlu dikerjakan ulang)

Audit menemukan kontrol berikut sudah hidup di repo, jadi tidak diduplikasi:

- **Pemindaian rahasia (secret scanning)** — `security-review.yml` menjalankan
  **Gitleaks** atas seluruh riwayat git pada tiap push/PR ke `main` dan
  terjadwal mingguan. Pindai pohon saat ini: tidak ada rahasia nyata
  ter-commit. `.env.development` hanya memuat URL proyek publik dan placeholder
  anon-key (bukan kunci asli); daftar `docs/SECURITY.md` yang cocok dengan pola
  rahasia hanyalah contoh perintah `git grep`, bukan rahasia.
- **SAST** — CodeQL (JavaScript/TypeScript) di workflow yang sama.
- **Audit dependensi** — `npm audit --omit=dev --audit-level=high` di workflow
  yang sama.
- **Batas permintaan reset/OTP (sisi aplikasi)** — `data-gateway` membatasi
  `request_password_reset` ke **10/jam per IP dan 3/jam per email**, dan
  `request_email_login_link` ke 10/jam per IP dan 5/jam per email
  (`actions/passwordReset.ts`), dengan lantai waktu respons 900 ms dan respons
  yang tidak membocorkan apakah email terdaftar.
- **Lapisan decoy/honeypot** — ada dan, sejak PR #553, tidak lagi menandai
  dirinya ke penyusup lewat header.
- **Jejak aktivitas** — tiap aksi terautentikasi tercatat di `sp_activity_log`
  dengan whitelist kunci aman (tanpa menyalin NIK/foto/kata sandi).

## 2. Yang DITAMBAH di PR ini

### 2.1 Batas percobaan verifikasi OTP/login (sisi GoTrue)

**Celah:** verifikasi kode reset (`services/emailCode.ts` →
`supabase.auth.verifyOtp`) dan login (`signInWithPassword`) berjalan **langsung
ke GoTrue**, bukan lewat `data-gateway`, sehingga batas penebakannya **tidak
bisa** disetel di kode aplikasi. Batas sisi klien `MAX_WRONG_EMAIL_CODES = 5`
hanya di layar dan mudah dilewati penyerang yang memanggil GoTrue langsung.
Kode 6 angka hanya punya 1 juta kemungkinan.

**Perbaikan:** workflow `supabase-auth-rate-limits.yml` menyetel batas
verifikasi/OTP di konfigurasi Supabase Auth — satu-satunya tempat celah ini
bisa ditutup. Pola sama dengan `supabase-auth-otp-length.yml`: dijalankan
manual, `apply=false` (bawaan) hanya membaca, dan hanya berubah setelah pemilik
menyetujui. Nilai usulan (per jam): verify 30, otp 30, token_refresh 150,
anonymous 30 — longgar untuk pengguna nyata, menutup penebakan massal.

> Tindakan pemilik: jalankan workflow dengan `apply=true` setelah meninjau
> nilai bacaan awal.

## 3. Temuan linter keamanan Supabase (17 Des 2026) + putusan

### 3.1 RLS aktif tanpa policy — 45 tabel — **INFO, aman, tidak diubah**

Termasuk tabel sensitif (`sp_user_documents`, `sp_api_keys`,
`sp_insurer_auth_tokens`, `sp_insurer_login_codes`, seluruh `sp_financing_*`,
`sp_policy_revenue`, dst). RLS aktif tanpa policy = **tolak-semua** bagi peran
`anon`/`authenticated` PostgREST. Karena seluruh akses tabel ini lewat
`data-gateway` memakai `service_role` (yang melewati RLS), keadaan ini justru
**gagal-aman**: tidak ada jalur baca langsung dari klien.

> **Jangan** "memperbaiki" ini dengan menambah policy permisif — itu akan
> MEMBUKA tabel yang sekarang tertutup. Status dipertahankan apa adanya.

### 3.2 Fungsi SECURITY DEFINER dapat dieksekusi `authenticated` — 4 fungsi — **WARN, risiko rendah, diterima**

`can_access_order_documents(text)`, `is_admin()`, `is_operator()`, `is_staff()`
dapat dipanggil peran `authenticated` lewat `/rest/v1/rpc/...`.

Putusan: **diterima, tidak di-revoke.** Alasan, terverifikasi dari migrasi:
- Keempatnya **dipakai di dalam policy RLS/Storage** yang berjalan sebagai
  `authenticated` (mis. policy upload `order-documents`, policy tulis
  admin/staff pada `insurer-logos`, `ojk_rate_sets`, `promo_codes`, bucket
  `media`, dll). Men-`REVOKE EXECUTE ... FROM authenticated` akan **mematahkan
  policy-policy itu** → unggah dokumen nasabah/agen dan tulis admin gagal.
  Ini outage yang diciptakan sendiri.
- Nilai kembaliannya **hanya tentang pemanggil sendiri**: `is_admin()`
  mengembalikan apakah *Anda* admin; `can_access_order_documents(no)` apakah
  *Anda* boleh mengakses order *Anda*. Tidak ada data orang lain yang bocor.

Karena itu remediasi bawaan linter (revoke / ubah ke SECURITY INVOKER) **tidak
cocok** untuk arsitektur ini dan sengaja tidak diterapkan.
Rujukan: <https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable>

### 3.3 Ekstensi di schema public — `pg_net` — **WARN, prioritas rendah**

`pg_net` terpasang di schema `public`. Memindahkannya bisa memutus pemakaian
internal; ditunda dan dicatat, bukan diubah dalam PR ini.
Rujukan: <https://supabase.com/docs/guides/database/database-linter?lint=0014_extension_in_public>

### 3.4 Proteksi kata sandi bocor nonaktif — **WARN, tindakan pemilik**

Supabase Auth bisa menolak kata sandi yang ada di HaveIBeenPwned. Saat ini
nonaktif. Aktifkan di Dashboard → Authentication → Password security. (Sudah
tercatat sebagai salah satu prasyarat sebelum Decepticon dijalankan.)
Rujukan: <https://supabase.com/docs/guides/auth/password-security>

## 4. Review akses Storage

- Bucket `order-documents`: **tanpa policy SELECT untuk klien**; unduhan hanya
  lewat signed URL yang diterbitkan `data-gateway` setelah validasi akses.
  Unggah dibatasi policy INSERT/UPDATE via `can_access_order_documents` (lihat
  3.2). Aman.
- Bucket admin (`insurer-logos`, `media`): tulis dibatasi `is_admin()`. Aman.
- Tindakan pemilik yang masih terbuka (dari tugas penghapusan akun): hapus file
  KTP/foto profil di storage saat permintaan hapus disetujui.

## 5. Tindakan pemilik (dashboard Supabase) — ringkas

1. Jalankan `supabase-auth-rate-limits.yml` dengan `apply=true` (§2.1).
2. Jalankan `supabase-auth-otp-length.yml` dengan `apply=true` → kode email 6
   angka (celah yang Roland laporkan).
3. Aktifkan proteksi kata sandi bocor (§3.4).
4. Prasyarat sebelum Decepticon: repo `511123p47h` dijadikan privat; upgrade
   Supabase berbayar (backup/PITR).

## 6. Belum dikerjakan (PR berikutnya)

- Alert ekspor/baca massal: deteksi penarikan data besar oleh satu pemanggil,
  kirim peringatan (Telegram/email). `sp_activity_log` + `sendTelegram` sudah
  tersedia sebagai fondasi.
- Watchdog akses tak sah: deteksi + penahanan reversibel (alert, rate-limit,
  cabut sesi, kunci akun, step-up) hanya pada sinyal berkeyakinan tinggi yang
  tidak bisa dipicu pengguna nyata (honeytoken/decoy/canary).
