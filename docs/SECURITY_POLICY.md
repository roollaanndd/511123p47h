# SurePath — Security Policy

**Version:** 1.1  
**Date:** June 2026  
**Classification:** Internal

---

## 0. Aturan tetap untuk setiap perubahan (sejak v2.21.0, 14 Des 2026)

Berlaku untuk setiap fitur, perbaikan dan review, di semua apps (Nasabah, Agen, Operator, Insurer, Admin, B2B, situs). Ini aturan pemilik produk. Bila ragu, pilih yang lebih ketat.

1. **Cek kepemilikan data di server (IDOR/BOLA).** Setiap action yang membaca, mengubah atau menghapus baris berdasarkan id dari klien wajib memastikan baris itu milik pemanggil (`caller.ownerIds`) atau pemanggil punya peran yang tepat. Login saja tidak cukup. Mengganti order 123 jadi 124 tidak boleh membuka data orang lain. Gateway memakai service role, jadi RLS tidak melindungi di sini.
2. **Saring kolom, keluar dan masuk.** Respons hanya berisi kolom yang dibutuhkan peran itu: jangan kembalikan `select('*')` mentah ke non-admin, jangan pernah kirim hash/salt PIN, token, kunci API atau NIK orang lain (pakai `stripUserSecrets`, `stripAgentEarnings`, `redactBackupRows` di `_shared/`). Penulisan ke DB memakai daftar kolom yang diizinkan (allowlist); klien tidak boleh bisa menyetel `role`, `is_admin`, `verified`, komisi, koin, saldo dompet atau status dengan menambah kunci di params.
3. **Batasi laju dan kunci sementara.** Action publik dan yang mirip login (OTP, PIN, reset sandi, login insurer, penawaran publik, email daftar) wajib lewat `checkRateLimit`; percobaan PIN/OTP yang gagal berulang mengunci sementara (PIN: 5 kali, 15 menit). Action baru yang bisa disalahgunakan berulang ikut dibatasi.
4. **Token sesi.** Target jangka panjang: token di cookie `HttpOnly; Secure; SameSite`. Hari ini aplikasi adalah SPA tanpa server sendiri, jadi sesi Supabase ada di localStorage (bawaan `services/db.ts`) dan token portal insurer di sessionStorage. Karena itu pertahanan terhadap XSS wajib dijaga: CSP ketat di `vercel.json` tanpa skrip inline baru, tidak ada `dangerouslySetInnerHTML` tanpa sanitasi, tidak ada token di URL yang tersimpan, aksi uang tetap butuh PIN. Jangan menambah token atau rahasia lain ke localStorage.
5. **Tidak ada salah konfigurasi.** Build produksi membuang `console.log/debug/info` (`vite.config`), tanpa sourcemap (`check-dist-clean`). Error ke klien selalu lewat `safeError` (kode + pesan umum), bukan pesan DB atau stack trace. CORS memakai allowlist, tidak pernah `*` untuk fungsi berhak istimewa. Mode debug, akun demo dan bypass hanya lewat env dan mati di produksi.
6. **Rahasia tidak pernah masuk kode atau repo.** Semua kunci hanya di env Vercel atau secrets Supabase. File rahasia wajib tercakup `.gitignore` (`.env*` kecuali contoh, keystore, `*.pem`, `*.p12`, service account JSON). Sebelum push: `gitleaks` atau grep kunci di diff. Kunci yang pernah ter-commit, walau sudah dihapus, dianggap bocor: cabut dan ganti di penyedia lalu catat di sini; menghapus file saja tidak cukup.
7. **Bukti, bukan klaim.** Setiap perbaikan keamanan disertai tes (jalur tanpa login, peran salah, milik orang lain, input rusak) dan dicatat di `docs/CHANGELOG.md`.

### Kunci yang perlu dicabut pemilik

| Kunci | Lokasi di riwayat git | Tindakan |
|---|---|---|
| Google API key proyek GCP `gen-lang-client-0798657387` | `firebase-applet-config.json` (commit 40ec308e, Apr 2026) dan bundle Android lama (commit c13b4e36) | Batasi atau ganti di Google Cloud Console, APIs & Services, Credentials. Repo publik, jadi anggap sudah diketahui orang. |

Kunci anon Supabase di riwayat memang publik dan dilindungi RLS, tidak perlu diganti.

---

## 1. Authentication & Authorization

### 1.1 Customer / Agent Login
- Google Identity Services issues the credential directly; Supabase verifies it with `signInWithIdToken` using a per-attempt nonce before creating the Supabase session
- Email OTP (passwordless) as fallback — `shouldCreateUser: false` (no enumeration)
- Session persisted by supabase-js in `localStorage` (default client in `services/db.ts`); wallet-sensitive operations re-validate JWT and require the agent PIN. See §0 rule 4.

### 1.2 Admin Login
- Separate `AdminLogin` route — blocked from viewing main app login even when an agent is already authenticated
- Admin routes (`/admin`, `/admin/*`) only accessible to roles: `MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER, FINANCE_DIRECTOR`. `INSURANCE_ADMIN` bukan staf SurePath: dialihkan ke `/insurerapp` (v2.81.1)
- `VITE_ADMIN_KEY` demo bypass: env-only, never committed to source, set manually in Vercel Dashboard

### 1.3 Insurer Portal
- Magic-link auth: 24h expiring token, single-use (`used_at` set on first validation)
- Token stored in `sp_insurer_auth_tokens` table with RLS (`service_role` only for insert/read)
- Portal loads via `?token=` URL parameter — never stored in localStorage

### 1.4 Data B2B lintas klien (sejak v2.30.1)
- `isAdmin` di data-gateway tidak lagi memuat INSURANCE_ADMIN (v2.81.1, `_shared/insurerAccount.ts`). Staf perusahaan asuransi yang ditautkan (`app_metadata.insurer_id`) **bukan** staf B2B: aksi B2B lintas klien memakai `isB2BStaff()` di `supabase/functions/_shared/b2bAccess.ts`, dan kebijakan RLS/storage B2B memakai `NOT public.jwt_insurer_linked()`.
- Jalur dokumen pengajuan yang ditandatangani server untuk insurer wajib `<client_id>/<submission_id>/…` (`isSubmissionDocumentPath`).
- Proxy WA CRM (`wacrm-proxy`) memakai satu API key bersama, jadi hanya tim SurePath yang boleh; klien B2B dan staf asuransi ditolak.
- Berkas sumber impor massal (`<uid>/bulk-source/…`) tidak bisa ditimpa atau dihapus pemiliknya.

---

## 2. Database Security (Supabase)

### 2.1 Row-Level Security (RLS)
- All tables have RLS enabled
- Customers: can only read/write their own rows (`auth.uid() = user_id`)
- Agents: can read their own clients, policies, commissions, orders
- Admins: service_role bypass for management operations
- `sp_wallet_transactions`: append-only — no UPDATE or DELETE policies exist at any role

### 2.2 Financial Operations
- Wallet balance mutations: handled exclusively by `SECURITY DEFINER` SQL functions called via `supabase.rpc()` — no direct UPDATE allowed
- `credit_agent_wallet(agent_id, amount, description)` — only callable by service_role
- `request_withdrawal_deduct(agent_id, amount)` — atomically checks balance before deducting
- Override commissions: triggered server-side in `xendit-webhook` edge function, not client-initiated

### 2.3 Secrets Management
- `SUPABASE_SERVICE_ROLE_KEY` — never in source code or client bundle; only used inside edge functions via `Deno.env.get()`
- `XENDIT_API_KEY` — Supabase Vault only; fetched at runtime in `create-xendit-invoice` and `xendit-disburse`
- `XENDIT_WEBHOOK_TOKEN` — Supabase Vault; xendit-webhook returns 500 if missing (fail-closed)
- `RESEND_API_KEY` — Supabase Edge Function secrets
- `VITE_ADMIN_KEY` — Vercel Environment Variables only
- `SUPABASE_ANON_KEY` — intentionally public (designed for client-side use, all data access gated by RLS)

---

## 3. Edge Function Security

### 3.1 Webhook Security (xendit-webhook)
- Validates `x-callback-token` header against Vault token
- Returns `500` if token unconfigured (fail-closed — no bypass when secret missing)
- Returns `401` on token mismatch
- No unauthenticated paths into payment processing

### 3.2 AI Proxy (ai-proxy)
- All LLM API keys server-side only — not in browser bundle
- Client sends Supabase anon JWT; function validates and proxies to OpenRouter
- No API keys exposed in Vite build output

### 3.3 SSRF Prevention (submit-policy-insurer)
- `isAllowedEndpoint()` whitelist check: only HTTPS endpoints outside RFC-1918 / loopback ranges allowed
- Blocks `169.254.x.x`, `10.x.x.x`, `172.16.x.x`, `192.168.x.x`, `127.x.x.x`, `::1`

### 3.4 OCR Scan (ocr-scan)
- Input size limit: `image_base64.length > 5MB` → `413 Payload Too Large`
- `doc_type` validated against enum (`KTP`, `STNK`) before processing

### 3.5 Email Injection Prevention (send-insurer-email)
- All user-controlled string interpolations HTML-escaped (`&`, `<`, `>`, `"`, `'`)
- Prevents XSS in email clients

---

## 4. File Upload Security

### 4.1 Extension Whitelist
- Vehicle images: `jpg`, `jpeg`, `png`, `webp`, `heic`
- Policy documents: `pdf` only
- Logo/section images: `jpg`, `jpeg`, `png`, `webp`, `heic`
- Extensions outside whitelist replaced with safe default — no rejection of form, but malicious extension cannot be stored

### 4.2 Storage Buckets
- `vehicle-images` — customer-write, insurer-read, admin-read
- `policy-documents` — insurer-write, customer-read (own), admin-read
- `website-assets` — admin-write only

---

## 5. Android App Security

- `com.myinsurepath.os://` deep link scheme registered in `AndroidManifest.xml` for OAuth callback
- No sensitive data stored in SharedPreferences or local Android storage
- Capacitor bridge follows Capacitor security guidelines — no `allowAllOrigins` in `CapacitorConfig`

---

## 6. Data Privacy (UU PDP / GDPR-equivalent)

- Customer PII (name, KTP, phone, vehicle plate) stored only in Supabase with RLS
- Vehicle photos stored in private Supabase bucket with signed URLs
- Email addresses never logged to console in production
- Right to deletion: admin can delete customer record via admin portal (cascade deletes orders via FK)

---

## 7. Incident Response

### 7.1 Credential Compromise
1. Rotate compromised key immediately in Supabase/Vercel/Xendit dashboard
2. Review audit logs for anomalous calls in the 24h prior to discovery
3. Notify affected users if PII was accessed
4. Post-mortem within 48h

### 7.2 Payment Fraud
1. Disable `xendit-webhook` edge function immediately via Supabase dashboard
2. Freeze pending withdrawals via admin portal
3. Contact Xendit support with transaction IDs

### 7.3 Unauthorized Admin Access
1. Revoke all active Supabase sessions for affected account
2. Rotate `VITE_ADMIN_KEY`
3. Review `sp_admin_notifications` audit trail

---

## 8. Known Limitations & Roadmap

| Issue | Severity | Target |
|-------|----------|--------|
| OTP endpoint has no rate limiting | MEDIUM | Phase 1 |
| Admin accounts have no MFA | MEDIUM | Phase 1 |
| No centralised audit log table | MEDIUM | Phase 1 |
| Bank code validation on withdrawal | LOW | Phase 1 |
| Insurer token race condition (atomic mark-used) | MEDIUM | Phase 2 |
| CORS wildcard on browser-facing edge functions | LOW | Phase 2 |
| Structured logging (vs console.log) | LOW | Phase 2 |
