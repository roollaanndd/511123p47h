# Kepatuhan hukum dan keamanan SurePath (v2.45.0)

Dokumen ini memetakan 20 hal hukum dan 20 hal keamanan dari daftar periksa Roland (Desember 2026) ke kondisi SurePath, dengan bukti di kode. Status:

- **Selesai**: sudah ada di kode dan diuji.
- **Sebagian**: ada, tetapi masih butuh keputusan atau langkah di luar kode.
- **Belum**: belum ada.

> Teks hukum (Kebijakan Privasi, S&K, Refund, Keamanan, Cookie) di `src/pages/staticPagesContent.ts` adalah **draf**, ditulis mengacu UU No. 27/2022 tentang Pelindungan Data Pribadi (UU PDP) dan aturan OJK tentang pemasaran produk asuransi secara digital. Draf ini **belum ditinjau pengacara**. Minta konsultan hukum memeriksanya sebelum dianggap final.

## Keputusan yang masih ditunggu dari Roland

| # | Keputusan | Kenapa perlu |
|---|---|---|
| 1 | Terapkan migrasi `20261221_email_unsubscribes.sql` ke produksi | Tanpa tabel ini, kirim kampanye email **ditolak** (fail closed) supaya orang yang sudah berhenti langganan tidak dikirimi lagi. |
| 2 | Alamat kantor terdaftar dan NIB PT Ruang Proteksi Indonesia | Wajib dicantumkan di footer dan Kebijakan Privasi (identitas pengendali data). |
| 3 | Pastikan kotak surat `halo@myinsurepath.com` dan `security@myinsurepath.com` aktif | Semua halaman hukum kini mengarah ke dua alamat ini (alamat lama `@surepath.id` dihapus). |
| 4 | Aturan biaya setelah polis terbit | Draf Refund: sebelum polis terbit uang kembali penuh termasuk biaya; setelah terbit mengikuti polis insurer, biaya administrasi tidak dikembalikan. Cocokkan dengan kontrak insurer. |
| 5 | Batasi atau ganti kunci Firebase web lama | Pernah ter-commit di `firebase-applet-config.json` (commit 40ec308, dihapus d42d760). Kunci yang pernah masuk git dianggap bocor. Batasi di Google Cloud Console (HTTP referrer + API yang boleh) atau hapus proyeknya bila tidak dipakai. |
| 6 | `'unsafe-eval'` dan `'unsafe-inline'` di CSP | Masih dibutuhkan beberapa pustaka. Menghapusnya butuh uji menyeluruh; dicatat sebagai risiko yang diterima sementara. |
| 7 | Secret `EMAIL_UNSUBSCRIBE_SECRET` (opsional, ≥ 32 karakter) | Bila tidak diisi, server memakai turunan HMAC dari service role key. Mengisinya membuat tautan berhenti langganan tidak bergantung pada service role key. |
| 8 | Tinjauan pengacara untuk semua teks hukum | Lihat catatan di atas. |

## 20 hal hukum

| # | Hal | Status | Bukti / catatan |
|---|---|---|---|
| 1 | Privacy policy | Selesai (draf) | `/privacy`: pengendali data, data yang dikumpulkan, tujuan dan dasar hukum, pihak penerima (Supabase Singapura, Vercel, Cloudflare R2, DOKU/Xendit, Resend, Fonnte, Sentry, Google Analytics, penyedia AI), transfer ke luar negeri (Pasal 56), retensi, hak subjek data, pemberitahuan kebocoran 3 x 24 jam (Pasal 46), usia 17+. |
| 2 | Terms of service | Selesai (draf) | `/terms`: usia 17, SurePath bukan penanggung risiko, transparansi biaya, rujukan refund, pengaduan sampai LAPS SJK, hukum Indonesia. `TNC_VERSION` dicatat saat daftar. |
| 3 | Refund policy | Selesai (draf) | Halaman baru `/refund`, ada di footer, sitemap dan rute native. Lihat keputusan #4. |
| 4 | Cookie policy | Selesai | `/cookie`: hanya cookie penting dan Google Analytics dengan izin; tidak ada cookie iklan. |
| 5 | Cookie consent banner | Selesai | `components/shared/CookieConsentBanner.tsx`, `services/cookieConsent.ts`. Tombol Tolak dan Izinkan sama besar. Google Consent Mode v2: semua `ad_*` ditolak, `analytics_storage` ditolak sampai pengguna setuju. Skrip gtag **tidak dimuat** sebelum izin (`window.spLoadGtag` di 5 shell HTML). Menolak menghapus cookie `_ga`. Bisa diubah lewat "Pengaturan Cookie" di footer. |
| 6 | Check form consents | Selesai | Daftar nasabah (`AuthGate.tsx`) dan mitra (`AgentOnboarding.tsx`) wajib centang S&K + Privasi + usia 17. Server menyimpan `terms_version`, `privacy_version`, `age_confirmed`, `consented_at` (`signupEmail.ts`) hanya bila centang dikirim. |
| 7 | Collect only needed data | Sebagian | Data analitik tanpa email/telepon/nama (GA dan kini Sentry, `services/analytics.ts`). Query sensitif (token, kode) dihapus dari URL sebelum dikirim ke analitik. KTP hanya untuk mitra dan klaim. Tinjau ulang field formulir per produk secara berkala. |
| 8 | Audit third-party SDKs | Selesai | Daftar pemroses ada di Kebijakan Privasi. gtag hanya dimuat dengan izin; Vercel Web Analytics tanpa cookie; Sentry tanpa data kontak. |
| 9 | Remove dark patterns | Selesai | Banner cookie tanpa pilihan tersembunyi; centang persetujuan tidak dicentang otomatis; hapus akun mandiri di `/hapus-akun`; berhenti langganan satu tombol. |
| 10 | No hidden fees | Selesai | Rincian premi per baris (v2.27.0) termasuk biaya aplikasi dan kirim; S&K dan Refund menjelaskan biaya. |
| 11 | No fake reviews | Selesai | Klaim "12.000+ nasabah" dihapus. Tidak ada ulasan buatan di situs. |
| 12 | No unsupported claims | Selesai | Dihapus: "berijin OJK" (SurePath bukan insurer), "AES-256", "PBKDF2", "bug bounty", "ribuan rumah sakit", "AI medis 24 jam", "tidak ada masa tunggu", "10+ insurer", "harga terbaik". Uji `complianceV2310.test.ts` menjaga agar tidak kembali. |
| 13 | Add alt text | Selesai | Pemeriksaan semua `<img>` di `components/`, `src/`: semua punya `alt`. |
| 14 | Fix color contrast | Sebagian | Halaman baru memakai token teks `ds-ink`/`ds-ink2` di latar `ds-card`. Kontras belum diukur dengan alat (axe/Lighthouse) di CI. |
| 15 | Keyboard navigation | Sebagian | Banner cookie dan halaman baru memakai `<button>`/`<a>` asli. Belum ada uji keyboard menyeluruh untuk semua portal. |
| 16 | Business details | Sebagian | Nama badan hukum PT Ruang Proteksi Indonesia dan email kontak ada. Alamat dan NIB menunggu keputusan #2. |
| 17 | Age consent for kids | Selesai | Akun hanya 17+ (`MIN_ACCOUNT_AGE`), dikonfirmasi saat daftar, tertulis di S&K dan Privasi. Polis untuk anak dibeli oleh orang tua/wali. |
| 18 | Unsubscribe link | Selesai, menunggu migrasi | Tautan pribadi bertanda HMAC di setiap email kampanye + header `List-Unsubscribe`; halaman `/berhenti-langganan` (tidak memproses otomatis, harus tekan tombol); action publik `email_unsubscribe`; audiens kampanye mengecualikan alamat yang berhenti. Lihat keputusan #1. |
| 19 | License stock images | Sebagian | `public/hero-concept.html` (konsep tak terpakai) dihapus. Foto hero editorial (v2.30.x) perlu dicatat sumber dan lisensinya oleh tim konten. |
| 20 | Data deletion option | Selesai | `/hapus-akun` (v2.28.0) + penghapusan berkas foto/KTP/KYC (v2.30.2). Retensi 30 hari tertulis di Privasi. |

## 20 hal keamanan

| # | Hal | Status | Bukti / catatan |
|---|---|---|---|
| 1 | Hide API keys | Selesai | Kunci server hanya di Supabase secrets/Vercel env. Klien hanya memegang kunci publik (anon/publishable). |
| 2 | Check env variables | Selesai | `.env` dan `.env.*` ada di `.gitignore` (kecuali `.env.example`, `.env.*.example`, `.env.development` yang hanya berisi placeholder). |
| 3 | Protect admin routes | Selesai | Semua aksi admin di data-gateway dicek peran di server (`ADMIN_ROLES`, insurer tertaut tidak dianggap admin). |
| 4 | Proper authentication | Selesai | Supabase Auth (bcrypt). Kata sandi baru minimal 8 karakter dengan huruf dan angka, dicek di klien dan server (`signupPasswordProblem`). Belum ada MFA untuk admin: disarankan sebagai langkah berikut. |
| 5 | Check user access | Selesai | Gateway memeriksa kepemilikan setiap id dari klien; RLS deny-all di tabel inti. |
| 6 | Sanitize forms | Selesai | Data daftar disaring `sanitizeSignupData`; galat lewat `safeError`. |
| 7 | Protect against XSS | Selesai | React escaping; `dangerouslySetInnerHTML` hanya untuk CSS statis dan JSON-LD yang di-escape; dokumen privat menolak `javascript:`/`data:text/html` (v2.30.2). |
| 8 | Rate limiting | Selesai | `checkRateLimit` per IP dan per email di aksi publik, termasuk `email_unsubscribe` (20/jam). |
| 9 | Secure API endpoints | Selesai | Satu gateway dengan daftar `PUBLIC_ACTIONS` eksplisit; sisanya wajib JWT. |
| 10 | CORS | Selesai | `_shared/cors.ts`: domain produksi, preview Vercel milik tim saja, localhost/Capacitor. |
| 11 | Security headers | Selesai | `vercel.json`: HSTS preload, CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP, CORP. Lihat keputusan #6. |
| 12 | Turn off debug mode | Selesai | Build produksi: `sourcemap: false`, `drop_console` untuk log/debug/info, `drop_debugger`. |
| 13 | Update dependencies | Sebagian | `npm audit`: 3 moderat (glob lewat workbox-build/vite-plugin-pwa), hanya saat build. Risiko diterima sampai paket induk merilis perbaikan. |
| 14 | Remove unused packages | Selesai | `tar` dihapus dari dependensi langsung (tetap dipin lewat `overrides` karena dipakai `@capacitor/cli`). |
| 15 | Check for exposed files | Selesai | `public/hero-concept.html` dihapus. Tidak ada `.env`, kunci, atau backup di `public/`. |
| 16 | Secure database | Selesai | RLS aktif; tabel baru `sp_email_unsubscribes` RLS aktif dan `REVOKE ALL` dari anon/authenticated. |
| 17 | Hash passwords properly | Selesai | Supabase Auth (bcrypt). Kode login insurer disimpan sebagai `sha256(salt:code)`. |
| 18 | Check git for leaked secrets | Sebagian | Hanya satu kunci nyata pernah ter-commit: Firebase web apiKey. Lihat keputusan #5. |
| 19 | Full security audit | Selesai | Audit v2.28.1 (Desember 2026) + daftar ini. Sejak v2.40.x ada Dependabot, `SECURITY.md` dan `/.well-known/security.txt` (kontak security@myinsurepath.com). |
| 20 | Make no mistakes | Berjalan | Uji `services/__tests__/complianceV2310.test.ts` menjaga klaim, banner, consent, token berhenti langganan dan rute agar tidak mundur. |

## Cara kerja berhenti langganan

1. Admin mengirim kampanye dari Email CRM. Server menolak (409) bila tabel `sp_email_unsubscribes` belum bisa dibaca.
2. Setiap penerima mendapat tautan `https://myinsurepath.com/berhenti-langganan?t=<token>`. Token = email (base64url) + HMAC-SHA256, jadi tidak bisa ditebak atau diubah ke email lain.
3. Halaman tidak memproses otomatis (pemindai tautan email tidak ikut membatalkan langganan). Penerima menekan "Berhenti berlangganan".
4. Action `email_unsubscribe` mencatat email itu. Kampanye berikutnya mengecualikannya.
5. Email transaksi (polis, tagihan, klaim, keamanan akun) tetap dikirim.
