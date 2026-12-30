# SurePath — Keadaan Database (Live vs Repo)

> ⚠️ Dokumen ini mencatat fakta penting: **migrasi di repo TIDAK semuanya sudah diapply ke production**.
> Snapshot per 7 Juli 2026 (v1.23.0), project Supabase `uyjgeteelnswphyzkjwi` ("Myinsurepath").

## Polis manual (migrasi `20270101090000_offline_policies.sql`, **BELUM DITERAPKAN**)

Tiga tabel baru yang tertutup (`sp_offline_policies`, `sp_offline_policy_documents`, `sp_offline_policy_events`), bucket privat `offline-policy-docs`, dan fungsi `sp_offline_*` untuk service_role. Tabel lama hanya bertambah kolom: `sp_policy_orders.entry_source` dan `earnings_hold`, serta data pembayaran manual di `sp_payments`. Empat pemicu lama mendapat syarat tambahan supaya polis manual tidak terbaca sebagai order baru; untuk order aplikasi perilakunya sama. Rinciannya di `docs/POLIS_MANUAL.md`.

## Sidik berkas foto survei (v2.105.0, migrasi `20261230192737_sp_photo_hashes_survey_sha.sql`, **SUDAH DITERAPKAN 30 Des 2026**)

- Batasan `sp_photo_hashes.source_type` kini menerima `SURVEY_SHA` selain `CLAIM` dan `SURVEY`. Tidak ada kolom atau tabel baru.
- `verify-survey-photos` menyimpan 64 bit pertama SHA-256 tiap foto survei sebagai `SURVEY_SHA` dalam penulisan terpisah dari hash visual, dan tidak pernah membandingkannya dengan hash visual.
- Batal: hapus baris `SURVEY_SHA`, lalu kembalikan batasan ke `('CLAIM', 'SURVEY')` (langkahnya di berkas migrasi).

## Order baru bisa masuk lagi (v2.100.0, migrasi `20261230160614_policy_orders_accept_new_orders.sql`, **SUDAH DITERAPKAN 30 Des 2026**)

- `sp_policy_orders.vehicle_category` dan `vehicle_details` tidak lagi wajib (produk selain kendaraan tidak memilikinya).
- `sp_policy_orders.client_id` kini menunjuk ke `sp_users(id)`, sesuai yang diisi gateway; sebelumnya ke tabel lama `sp_clients`.
- Tidak ada kolom baru untuk perbaikan order: `vehicle_details.revisions`, `vehicle_details.insurer_request`, dan `vehicle_details.sppa_consent_history` hanya ditulis server. `insurer_decision` memakai `DECLINED` untuk penolakan.

## Log pendaftaran Apps Mitra (v2.99.0, migrasi `20261226130000_signup_log.sql`, **diterapkan ke produksi sebelum rilis v2.99.0**)

- `sp_signup_log`: satu baris per langkah daftar atau masuk (`visit` acak, `step`, `way`, `reason`, `device`, `app_version`, `user_id` dari sesi). Semua kolom dibatasi CHECK ke daftar tetap; tidak ada email, nomor HP, kata sandi, kode, NIK, atau IP.
- Hak akses: `anon` dan `authenticated` hanya INSERT enam kolom itu. Tidak ada SELECT, UPDATE, atau DELETE. Trigger `sp_signup_log_stamp` mengisi jam dan `user_id`, serta membatasi 120 baris per jam per alamat dan 600 untuk semuanya (hitungannya di `sp_rate_limits`, aksi `signup_log`).
- `admin_signup_log(p_days)`: satu-satunya jalan baca. Hanya MASTER_ADMIN dan ADMIN yang aktif; peran keuangan tidak.
- `prune_signup_log()` lewat pg_cron `signup-log-prune` setiap hari 18.20 UTC: menghapus catatan lewat 90 hari dan hitungan per alamat lewat 2 hari. Rollback ada di kepala migrasi.

## Akun Admin Asuransi dibatasi (v2.81.1, migrasi `20261225040000_insurance_admin_scope.sql`, **SUDAH DITERAPKAN 25 Des 2026**)

- `is_admin()` kini hanya `MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER, FINANCE_DIRECTOR`. `is_staff()` = itu ditambah OPERATOR.
- Delapan kebijakan yang menyebut `INSURANCE_ADMIN` langsung dipersempit (daftarnya, dan cara rollback, ada di kepala migrasi).
- Diuji sebagai enam peran di 58 tabel: peran lain tidak berubah.

## Temuan 16 Des 2026 (v2.34.1) — **MENUNGGU APPLY**

- `20261114120000_b2b_plans_pros_cons.sql` **belum diterapkan** di produksi: kolom `sp_b2b_plans.pros`/`cons` tidak ada, sehingga `list_active_b2b_plans` (daftar paket di Portal B2B) gagal 400 → gateway 500.
- `20261219_insurer_logos_mime.sql`: bucket `insurer-logos` di produksi tanpa `allowed_mime_types` (NULL), file apa pun bisa tersimpan publik. Migrasi membatasi ke PNG/JPG/WebP, 2 MB. Bucket belum berisi objek (unggah logo insurer selalu gagal sebelum v2.34.1).
- `sp_vehicle_overrides` sengaja tidak bisa dibaca anon (RLS + tanpa grant). Klien sejak v2.34.1 tidak lagi query tanpa sesi.

## Hapus akun mandiri (v2.28.0, migrasi `20261217_account_deletion_requests.sql`, diterapkan ke produksi 2026-12-13)

- Kolom baru `sp_users.deletion_requested_at` (`timestamptz`, null). Terisi = akun nonaktif. Trigger `trg_guard_sp_users_deletion_state` menolak perubahan kolom ini dari klien (policy `sp_users_self_update`); hanya service role (data-gateway) dan admin yang boleh.
- Tabel baru `sp_account_deletion_requests`: satu baris per permintaan (`status` PENDING / COMPLETED / REJECTED, `source` APP / WEB, `reason`, `admin_note` ≤500). Satu PENDING per pengguna (unique index parsial). RLS aktif tanpa policy klien; hanya lewat data-gateway. Tidak menyimpan nama atau email.
- Diterapkan 2026-12-13 sebelum merge PR-nya (edge function ikut ter-deploy saat merge dan butuh tabel ini). Rollback ada di kepala file migrasi.
- File yang diunggah (foto KTP, foto profil) di storage belum ikut dihapus: anonimisasi hanya mengosongkan URL-nya. Lanjutan berikutnya.

## Pendapatan per asuransi untuk finance (v2.20.0, migrasi `20261213_oona_underwriting_rules.sql` + `20261214_insurer_finance_revenue.sql`, **SUDAH DITERAPKAN 13 Des 2026**)

- `sp_insurer_finance_terms`: tarif komisi OJK dan pendapatan tambahan per asuransi (`product_type` `ALL` atau jenis produk), berlaku mulai `effective_from`. Unik per (insurer_id, product_type, effective_from). RLS aktif tanpa policy klien; dibaca/ditulis hanya lewat data-gateway (role finance). Seed: OONA `ALL` 25% + 25%, berlaku 13 Des 2026.
- `sp_policy_revenue`: satu snapshot per order (`order_id` unik), dikunci saat order dibuat atau dicatat ulang (`source` ORDER_CREATED / BACKFILL): dasar premi, tarif dan nominal komisi OJK, pendapatan tambahan, diskon agen, komisi agen. Insert-only; RLS tanpa policy klien.
- `20261213` juga mengisi angka OONA: komisi 25%, maks. diskon 25%, koin 0,10, materai 10.000, biaya polis 45.000.
## Kesiapan produksi (v2.18.7, migrasi `20261213_production_readiness_rls_money.sql`, **SUDAH DITERAPKAN 2026-12-12**)

- Menutup jalur uang palsu lewat REST: policy `wd_agent_insert` (`sp_withdrawals`),
  `b2b_quote_client_upd` (`sp_b2b_quotes`), `b2b_sub_client_ins` (`sp_b2b_submissions`)
  dihapus. `b2b_doc_client_all` (`sp_b2b_documents`) diganti `b2b_doc_client_sel`
  + `b2b_doc_client_ins` (klien tetap bisa unggah dan lihat dokumennya, tidak bisa
  ubah/hapus). Semua penulisan lain sudah lewat gateway (service_role).
- `reverse_withdrawal` mengunci baris dompet dan menolak bila tidak ada tepat satu
  debit `WITHDRAWAL_DEBIT` yang cocok (agen + nominal) atau sudah pernah dibalik.
- `request_withdrawal_deduct` / `reverse_withdrawal`: `EXECUTE` dicabut dari
  `PUBLIC`, `anon`, `authenticated`; hanya `service_role`. Klien tidak memanggil `.rpc(`.
- Fungsi baru `prune_rate_limits(interval)` (service_role saja, belum dijadwalkan).
- Diuji pada Postgres 16 lokal dengan skema tiruan (debit/balik sah, balik ganda,
  balik palsu, insert langsung, panggilan RPC dari klien). Rollback ada di kepala file.
- Diterapkan 2026-12-12 sekitar 19:38 UTC atas persetujuan pemilik, setelah edge
  function versi v2.18.7 ter-deploy otomatis oleh workflow "Deploy Edge Functions"
  saat merge ke `main`.
- Verifikasi produksi setelah diterapkan: hanya policy baru yang tersisa di empat
  tabel; `authenticated` tidak punya `EXECUTE` pada kedua RPC uang; simulasi sebagai
  `authenticated` (dalam transaksi yang dibatalkan) ditolak saat INSERT ke
  `sp_withdrawals` dan saat memanggil `reverse_withdrawal` (42501); `reverse_withdrawal`
  tanpa debit yang cocok ditolak. Tidak ada galat Postgres atau Vercel sesudahnya.

## Direktori bengkel rekanan (v2.9.19) — **TIDAK ADA MIGRASI DB**

- Fitur ini **tidak menambah tabel, kolom, fungsi, atau kebijakan RLS baru**.
  Dataset 1.982 baris tinggal sebagai modul statis di
  `supabase/functions/data-gateway/data/workshopPartners.ts` dan hanya dibaca
  oleh aksi `list_workshop_partners`, yang digerbang allowlist peran di server.
- Konsekuensi: tidak ada `sp_*` baru untuk dicantumkan di tabel RLS bawah, dan
  tidak ada urutan apply/rollback migrasi. Satu-satunya langkah rilis yang
  menyentuh runtime adalah **deploy ulang `data-gateway` setelah merge**, lalu
  verifikasi status fungsi `ACTIVE`, versi fungsi, dan health check produksi.
- Jangan menganggap direktori sudah hidup di produksi hanya karena CI hijau atau
  bundle frontend sudah memuat menu — keduanya tidak membuktikan edge function
  produksi menjalankan kode baru.

## Email CRM (v2.11.0, migrasi `20261211_email_crm.sql`, **SUDAH DITERAPKAN 11 Des 2026**)

- Tabel baru `sp_email_log` (riwayat kirim Resend; RLS aktif, tanpa policy = deny-all,
  hak anon/authenticated dicabut). Tanpa tabel ini email tetap terkirim; hanya
  riwayat dan penghitung kuota harian yang kosong.
- Diterapkan lewat Supabase MCP `apply_migration` (11 Des 2026). Rollback:
  `DROP TABLE public.sp_email_log;`.

## Jadwal pg_cron email (diperbaiki 11 Des 2026)

| Job | Jadwal (UTC) | Auth ke function |
|---|---|---|
| `daily-report` | `0 0 * * *` (07:00 WIB) | `Authorization: Bearer <CRON_SECRET>` |
| `insurer-reminder-cron` | `0 */4 * * *` | header `x-cron-secret` |
| `renewal-reminder-cron` | `0 1 * * *` (08:00 WIB), **baru** | header `x-cron-secret` |

- Sebelumnya `daily-report` hanya mengirim `x-supabase-cron: 1`, sehingga function
  selalu membalas 401 dan laporan harian (email/WA) tidak pernah terkirim.
- `renewal-reminder-cron` sudah di-deploy tetapi belum punya job sampai 11 Des 2026.
- Ketiganya memakai nilai `CRON_SECRET` yang sama dengan secret edge function, dan
  `timeout_milliseconds := 30000` (bawaan pg_net 5 detik terlalu pendek).
- Notifikasi admin dari trigger `notify_admin_telegram` hanya mengirim email bila
  `sp_bot_config.admin_email` diisi (masih kosong per 11 Des 2026).

## Kelola pengguna B2B (v2.9.17, migrasi `20261119000000`, **SUDAH DITERAPKAN 19 Nov 2026**)

- `20261119000000_b2b_user_management.sql` menambah `company_npwp`,
  `company_address`, `pic_ktp`, `b2b_deactivated_at`, `b2b_deactivated_by`, dan
  `b2b_profile_version` (default 1) ke `sp_users`. Semua kolom idempotent dan
  nullable kecuali `b2b_profile_version`.
- Guard `guard_sp_users_sensitive_self_updates()` diperluas ke field KYC/status
  baru. Tanpa migrasi ini, gateway akan mengirim kolom yang belum ada dan
  seluruh aksi edit B2B gagal.
- Urutan rilis sudah dijalankan: apply migrasi → deploy ulang `data-gateway`
  → verifikasi produksi. Versi fungsi `data-gateway` 45 aktif; health check
  dan bundle frontend produksi terverifikasi mengandung action dan UI baru.
  Rollback DDL ada di header file migrasi (menghapus data KYC).

## Order Unit B2B multi-tahun (v2.8.23, migrasi `20261112120000` + `20261112121000`, **SUDAH DITERAPKAN 12 Nov 2026**)

- `20261112120000_b2b_unit_order_multiyear.sql` menambah lima kolom ke
  `sp_b2b_batch_items`: `coverage_start_date`, `coverage_end_date` (date, boleh
  NULL), `depreciation_rate` (numeric(5,4), default 0, CHECK 0..0.5),
  `premium_schedule` (jsonb, default `[]`), `discount_shown_on_policy`
  (boolean, default true). Semua aditif; baris impor massal memakai default.
- `20261112121000_drop_unused_policy_order_multiyear_columns.sql` menghapus
  `duration_years`, `premium_schedule`, `b2b_discount_rate`,
  `b2b_discount_shown_on_policy` dari `sp_policy_orders`. Keempatnya ditambah
  oleh `20261108120000_b2b_motor_multiyear_duration.sql` (diterapkan 8 Nov)
  untuk wizard order terpisah yang tidak pernah sampai ke main; saat dihapus
  seluruh 5 baris `sp_policy_orders` masih bernilai default. Kedua file tetap
  ada di repo supaya riwayat migrasi repo sama dengan produksi.

## B2B quotes/submissions/documents — hardening + notifikasi (v2.8.20, migrasi `20261111140000`, **MENUNGGU APPLY**)

Audit 11 Nov 2026 menemukan: (1) keputusan penawaran B2B ditulis langsung dari
peramban tanpa verifikasi, (2) pengajuan B2B baru tidak pernah memberi
notifikasi ke admin, (3) policy lama tiga tabel B2B dibuat out-of-band
(dashboard) dan tidak terdokumentasi di repo. Migrasi
`20261111140000_b2b_quotes_submissions_hardening.sql` mengganti seluruh policy
ketiga tabel dengan set deterministik. **Belum diapply** — jalankan
`SBP=<token> python3 /home/z/my-project/scripts/apply_migration_20261111140000.py`.

| Tabel | Policy set baru | Aturan |
|---|---|---|
| `sp_b2b_quotes` | `client_sel`, `admin_sel` | Klien: SELECT miliknya via `sp_b2b_own_client_id()` (auth.uid() atau email persis — tanpa pattern match). Admin (7 role, cermin `ADMIN_ROLES` gateway): SELECT. **Tidak ada INSERT/UPDATE/DELETE langsung** — penulisan hanya via gateway service_role (`admin_create_b2b_quote`, `b2b_decide_quote`) |
| `sp_b2b_submissions` | `client_sel`, `client_ins`, `admin_sel` | Klien: SELECT + INSERT miliknya (WITH CHECK ownership). Admin: SELECT. Update status hanya via gateway |
| `sp_b2b_documents` | `client_sel`, `client_ins`, `admin_sel` | Ownership via pengajuan induk; tabel dibuat out-of-band — migrasi melewatkannya bila belum ada |

Fungsi helper baru (SECURITY DEFINER, execute dibatasi `authenticated`):
`sp_b2b_own_client_id()`, `sp_b2b_is_admin()` (7 role, cermin `ADMIN_ROLES`).

Trigger baru pada `sp_b2b_submissions`:
- `trg_b2b_submission_integrity` (BEFORE INSERT): paksa `status='SUBMITTED'`,
  validasi `product_type`, kosongkan `admin_notes` — status tidak bisa
  dipalsukan lewat insert langsung.
- `trg_b2b_submission_notify` (AFTER INSERT, SECURITY DEFINER): notifikasi
  `B2B_SUBMISSION_NEW` ke `sp_admin_notifications` — pola sama dengan
  `notify_new_withdrawal` / `notify_paid_payment` di bawah.

Aksi gateway pendamping (deploy edge functions via GitHub Actions):
- `b2b_decide_quote` (actions/b2bBulk.ts) — hanya `B2B_CLIENT` pemilik, hanya
  status `PENDING`, sinkron status pengajuan, notifikasi `B2B_QUOTE_DECIDED`.
- `admin_create_b2b_quote` (actions/misc.ts) — **diperbaiki**: dulu menulis
  `insurer_id`/`premium` (kolom yang tidak dikirim UI → penawaran tersimpan
  penanggung kosong, premi Rp 0); kini menerima bentuk kanonik SpB2BQuote
  (`insurer_name`, `premium_amount`, `valid_until`, `terms`), `client_id`
  diambil dari baris pengajuan, toleran drift skema kolom.

## Rekaman Pathy — `sp_pathy_messages` (diapply 15 September 2026, v2.5.17)

Tabel rekaman percakapan Pathy. **Diapply langsung ke produksi** lewat MCP.

Tidak seperti tabel sensitif lain yang deny-all dan hanya lewat gateway, tabel ini
sengaja punya RLS yang mengizinkan akses langsung dari browser — karena
`pathy-agent` belum bisa di-deploy, dan lewat gateway berarti fitur ini tidak ada.

| Policy | Perintah | Aturan |
|---|---|---|
| `pathy insert own` | INSERT | `auth.uid() is not null` |
| `pathy select own` | SELECT | `user_id = auth.uid()` |
| `pathy select admin` | SELECT | `is_admin()` |

**Tidak ada policy UPDATE/DELETE** — append-only untuk semua peran.

Identitas tidak dipercayakan pada klien: trigger `sp_pathy_messages_stamp`
menimpa `user_id`, `user_email`, dan `source` dari JWT sebelum baris tersimpan,
serta memotong `content` di 8000 karakter. `EXECUTE` pada fungsi triggernya
dicabut dari `anon`/`authenticated` supaya tidak bisa dipanggil sebagai RPC.

Diverifikasi di produksi dengan menyamar sebagai dua pengguna (lalu di-rollback):
pemalsuan `user_id` ditolak, pemalsuan `source=AGENT` ditolak, dan pengguna B
melihat 0 baris milik A.

## `sp_activity_log` — ADA tapi MATI (per 15 September 2026)

Tabel ada sejak v2.5.14, tapi **0 baris dan tanpa satu pun RLS policy** (deny-all).
Penulisnya duduk di dispatcher `data-gateway` yang belum ter-deploy, dan
pembacanya (`admin_activity_log`) juga action gateway yang belum ada. Jadi menu
Jejak Aktivitas di CMS akan tetap kosong sampai gateway naik — itu bukan bug.

## Notifikasi admin real-time (diperbarui 8 September 2026)

Pendaftaran nasabah & agen memberi kabar ke Telegram **langsung dari database** —
tidak lewat edge function. Trigger `trg_notify_new_user` di `sp_users` memanggil
`notify_admin_telegram()`, yang mem-`POST` ke Telegram Bot API lewat `pg_net`.
Terukur ~40 ms dari INSERT sampai pesan terkirim.

| Tabel | Trigger | Fungsi | Status |
|---|---|---|---|
| `sp_users` | `trg_notify_new_user` | `notify_admin_telegram()` | aktif — nasabah & agen |
| `sp_policy_orders` | `trg_notify_new_order` | `notify_admin_telegram()` | **diperbaiki 8 Sep 2026** — sebelumnya menempel di `sp_policies` (tabel lama) sehingga tidak pernah bunyi |
| `sp_claims` | `trg_notify_new_claim` | `notify_admin_telegram()` | aktif |
| `sp_payments` | `trg_notify_paid_payment` | `notify_paid_payment()` | aktif — ⚠️ masih tanpa penangan error |
| `sp_withdrawals` | `trg_notify_new_withdrawal` | `notify_new_withdrawal()` | aktif — ⚠️ masih tanpa penangan error |

**Konfigurasi** ada di tabel `sp_bot_config` (bukan env edge function):

| Key | Kanal | Isi | Kredensial yang dibutuhkan |
|---|---|---|---|
| `telegram_bot_token` + `telegram_chat_id` | Telegram | token bot `@Surepath_bot` + chat tujuan (angka; negatif untuk grup) | — (sudah di tabel ini) |
| `whatsapp_admin_number` | WhatsApp (Fonnte) | nomor tujuan, format `62…` | `FONNTE_TOKEN` **di Vault** |
| `admin_email` | Email (Resend) | alamat penerima | `RESEND_API_KEY` **di Vault** |
| `webhook_url` | Slack / Discord | URL incoming webhook | — (URL-nya sendiri kredensialnya) |

Slot kosong = kanal mati. Nilai-nilainya **tidak boleh masuk repo**; isi langsung
ke `sp_bot_config`, yang ber-RLS `USING (false)` sehingga tidak terbaca anon
maupun authenticated (hanya service_role dan trigger `SECURITY DEFINER`).

⚠️ **Batas penting:** trigger database hanya bisa membaca **Vault** lewat
`get_app_secret()`, dan **tidak bisa** membaca env edge function. Per 8 Sep 2026
Vault berisi `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `APP_URL`, `OPENROUTER_KEY`,
`XENDIT_SECRET_KEY`, `XENDIT_WEBHOOK_TOKEN` — `FONNTE_TOKEN` dan
`RESEND_API_KEY` hanya ada di env edge function, jadi kanal WhatsApp dan Email
baru menyala setelah token-nya juga ditambahkan ke Vault.

⚠️ **Kenapa hardening itu perlu:** versi lama `notify_admin_telegram()` berjalan
`AFTER INSERT` tanpa penangan error dan melakukan `chat_id::bigint`. Satu nilai
salah ketik di `sp_bot_config` akan membuat **setiap pendaftaran baru gagal**,
bukan sekadar menghilangkan notifikasinya. Sejak `20260908_harden_admin_notifications.sql`
seluruh badan fungsi dibungkus `EXCEPTION` dan cast dijaga regex — sudah diuji
dengan config sengaja dirusak: pendaftaran tetap berhasil.

`notify_paid_payment()` dan `notify_new_withdrawal()` **masih memakai pola lama**
dan keduanya ada di jalur uang. Layak di-hardening dengan pola yang sama.

Definisi lama setiap objek yang diubah disimpan di tabel `sp_db_object_backup`.

---

## Tabel inti (prefix `sp_`)

| Tabel | Isi | Akses dari klien |
|---|---|---|
| `sp_users` | Profil semua role (customer/agent/admin/b2b) | Masih ada policy terbuka `sp_users_open` (lihat catatan RLS) — target: gateway only |
| `sp_clients` | Klien milik agent | policy `sp_clients_open` masih aktif |
| `sp_policy_orders` | Order polis | **deny-all** → hanya gateway |
| `sp_payments` | Pembayaran (Xendit) | **deny-all** → hanya gateway |
| `sp_claims` | Klaim | **deny-all** → hanya gateway |
| `sp_commissions` | Komisi agent | policy terbuka masih aktif |
| `sp_coin_ledger` | Ledger koin reward | policy terbuka masih aktif |
| `sp_user_sessions` | Heartbeat sesi | policy "allow all" masih aktif |
| `sp_page_views` | Analytics halaman | anon insert + auth select (tapi lihat catatan grants!) |
| `sp_quotes`, `sp_product_configs`, `sp_website_config` | Quote publik, harga, CMS landing | publik/terbuka |
| `sp_withdrawals`, `sp_wallet_transactions` | Penarikan & wallet agent | via gateway / RPC |
| `sp_user_documents` | Hasil ekstraksi dokumen yang ditunjukkan ke Pathy (**field saja, tanpa gambar**) | **deny-all** → hanya `pathy-agent` (service_role). Diapply ke production 9 Sep 2026 |

## Tabel + kolom baru (v1.18.0 → v1.23.0)

Ditambahkan oleh rangkaian rilis Operator App + Insurer App + rate limiting. Semua sudah diapply ke production (cek `supabase/migrations/20260707_*.sql`).

### Tabel baru

| Tabel | Versi | Isi | Akses |
|---|---|---|---|
| `sp_agent_agreements` | v1.15.0 | Bukti e-sign perjanjian keagenan (nomor surat, KTP, accepted_at, user-agent) | RLS: agent insert+read miliknya, admin read all, **tidak ada UPDATE/DELETE policy** (immutable) |
| `sp_insurer_activity_log` | v1.23.0 | Audit trail aksi insurer (login, decision, payment, policy upload) — append-only | **deny-all** → hanya service_role insert via gateway; admin read via `admin_list_insurer_activity` |
| `sp_insurer_api_configs` | v1.23.0 | Config integrasi API per-insurer (endpoint, key, headers, updated_by) | **deny-all** → hanya gateway; admin edit via `admin_get_insurer_api_config` / `admin_save_insurer_api_config` |
| `sp_insurer_auth_tokens` | v1.21.0 | Bearer token untuk login Insurer app (token hash, insurer_id, expires_at, last_used_at, revoked_at) | **deny-all** → hanya gateway; admin manage via `admin_list_insurer_tokens` / `admin_generate_insurer_token` / `admin_revoke_insurer_token` |
| `sp_insurer_login_codes` | v2.10.2 | Kode login email insurer sekali pakai (hash+salt, 10 menit, maks 5 percobaan) | **deny-all** → hanya gateway (`insurer_request_login_code` / `insurer_verify_login_code`) |
| `sp_rate_limits` | v1.23.0 | Counter rate-limit per key (`ip:<addr>` / `insurer:<token_id>`), window 1 jam, hit_count + window_start | **deny-all** → hanya service_role via `increment_rate_limit()` RPC |
| `sp_review_tokens` | v1.20.0 | UUID token untuk halaman `/review/:uuid` (7-day expiry, submitted_at, reminder_count, last_reminded_at) | **deny-all** → gateway-only; admin manage via `admin_list_review_tokens` / `admin_send_insurer_review_link` |

### Kolom baru pada tabel existing

| Tabel | Kolom | Versi | Catatan |
|---|---|---|---|
| `sp_users` | `allowed_apps` (`text[]`) | v1.19.0 | Array nama app yang boleh dimasuki user; >1 entry → user mendarat di `/select-app`. Default `{customer}` / `{agent}` / `{admin}` sesuai role |
| `sp_users` | `is_suspended` (`boolean default false`) | v1.18.0 | Operator bisa suspend/unsuspend user; v1.18.1 hotfix menambahkan kolom ini ke production |
| `sp_users` | `is_verified` (`boolean default false`) | v1.18.0 | Agen harus diverifikasi operator sebelum bisa jual; operator approve via `admin_verify_agent` |
| `sp_policy_orders` | `insurer_decision` (`text`) | v1.22.0 | `APPROVED` / `REJECTED` / `REQUEST_INFO` dari insurer |
| `sp_policy_orders` | `insurer_decision_notes` (`text`) | v1.22.0 | Catatan insurer saat decision |
| `sp_policy_orders` | `insurer_decision_at` (`timestamptz`) | v1.22.0 | Waktu decision insurer |
| `sp_policy_orders` | `insurer_review_token_id` (`uuid` FK → `sp_review_tokens`) | v1.22.0 | Link ke review token yang dipakai untuk decision ini |
| `sp_policy_orders` | `delivery_method` (`text default 'DIGITAL'`) | v2.7.41 | Metode pengiriman polis: `DIGITAL`, `POS_STANDARD`, `POS_OVERNIGHT`. Diapply ke prod 1 Nov 2026 |
| `sp_policy_orders` | `delivery_region` (`text default null`) | v2.7.41 | Wilayah pengiriman: `JABODETABEK` / luar — hanya untuk non-DIGITAL. Diapply ke prod 1 Nov 2026 |
| `sp_policy_orders` | `delivery_fee` (`integer default 0`) | v2.7.41 | Biaya kirim dalam Rupiah (0 untuk DIGITAL, 10k–25k sesuai metode+wilayah). Diapply ke prod 1 Nov 2026 |
| `sp_review_tokens` | `reminder_count` (`int default 0`) | v1.22.0 | Counter email pengingat yang sudah dikirim |
| `sp_review_tokens` | `last_reminded_at` (`timestamptz`) | v1.22.0 | Timestamp email pengingat terakhir (anti-spam, 24h cooldown) |
| `sp_insurers` | `pic_email` (`text`) | v1.21.1 | Email PIC insurer — penerima default review-link + reminder |
| `sp_insurer_products` | `uw_rules` (`jsonb`, check `version = 1`) | v2.19.0 | Aturan underwriting & T&C per produk (lihat `supabase/functions/_shared/underwriting.ts`). **Belum diapply ke prod**: migration `20261213_oona_underwriting_rules.sql` juga menambah OONA + 2 produk mobil |

## Status RLS live (per 15 Juni 2026)

- **17 scoped policies** applied via migration `rls_clear_policies_and_demo_passwords` (11 Juni 2026).
- `is_admin()` SECURITY DEFINER helper — dipakai di policy yang gate admin-only rows.
- `sp_policy_orders`, `sp_payments`, `sp_claims` → deny-all, hanya lewat data-gateway service_role.
- `sp_agent_wallets`, `sp_wallet_transactions` → hanya via `credit_agent_wallet()` + `request_withdrawal_deduct()` SECURITY DEFINER RPC.
- ~~`sp_users_open` / `sp_clients_open` / `sp_commissions_open`~~ → sudah diganti policy scoped.
- `sp_user_sessions` → allow all (intentional, untuk heartbeat sesi).
- Error `permission denied for table sp_page_views` → belum diperbaiki, analytics anonim mungkin tidak tercatat.

## Hal yang dimiliki aplikasi LAIN di project yang sama

- Tabel `public.profiles` + trigger `on_auth_user_created` → `handle_new_user()` di
  `auth.users` (mengisi `profiles` setiap signup — milik app lain, JANGAN dihapus
  sembarangan; kalau rusak, semua signup gagal dengan "Database error saving new user").
- Edge functions `generate-daily-renungan`, `backup-daily`, `admin-auth`, `push-notify`,
  `signup-member` (sumber di repo `roollaanndd/yppkbd`).
- Tabel YPPK: `site_settings`, `yppk_admin_users`, `admin_sessions`, `admin_audit_logs`,
  `backups`, `prayer_requests`, `donations`, `member_donations`, `member_notifications`,
  `push_subscriptions`, `dg_src_tmp`; bucket storage `media`; cron job `generate-daily-renungan`
  dan `backup-daily`; fungsi `yppk_*`.
- Aplikasi itu adalah **YPPK** (yppkbd.org). Rencananya dipindah ke project Supabase sendiri;
  sampai itu terjadi, jangan ubah atau hapus objek di atas dari repo SurePath.

## Linkage auth.users ↔ sp_users

- Aturan baru: `sp_users.id = auth.users.id` (dibuat `ensure_profile`).
- Pengecualian lama (link via email, id beda — JANGAN diubah karena FK):
  - `angkouw84@gmail.com` → sp_users id `033f1b20-...` (MASTER_ADMIN)
  - `angkouw777@gmail.com` → sp_users id `69c6670c-...` (AGENT)
- Backfill 10 Juni 2026: dibuatkan profil CUSTOMER untuk `testaja@gmail.com`,
  `angkouw888@gmail.com`, `ngetes@tes.com`, `amifebrina24@gmail.com`.

## RPC / fungsi penting
- `increment_coins_balance` (EXECUTE dicabut dari anon/authenticated — hanya service_role)
- `reverse_withdrawal` (reversal saat penarikan ditolak)
- `handle_new_user` (trigger milik app lain)

### RPC baru (v1.18.0 → v1.23.0)

| RPC | Versi | Kegunaan |
|---|---|---|
| `increment_rate_limit(p_key text, p_window_seconds int)` | v1.23.0 | SECURITY DEFINER — atomic increment hit_count di `sp_rate_limits`, reset kalau window lewat, return `(hit_count, window_start)`. Gateway memanggil ini sebelum action dijalankan |
| `is_operator()` | v1.18.0 | SECURITY DEFINER — return `true` jika `auth.uid()` punya role `OPERATOR`. Search_path hardened, EXECUTE revoked dari anon |
| `is_staff()` | v1.18.0 | SECURITY DEFINER — return `true` jika role di (`MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER, FINANCE_DIRECTOR, OPERATOR`; tanpa INSURANCE_ADMIN sejak v2.81.1) |
| `notify_new_withdrawal(p_withdrawal_id uuid)` | v1.20.0 | Trigger → insert row baru di `sp_admin_notifications` saat withdrawal request dibuat, supaya operator dapat notifikasi realtime |
| `notify_paid_payment(p_payment_id uuid)` | v1.20.0 | Trigger → insert row baru di `sp_admin_notifications` saat payment PAID, supaya operator + agent dapat notifikasi realtime |
