# SurePath — Data Gateway (Edge Function)

> Referensi `supabase/functions/data-gateway/index.ts`. Versi deploy saat ini: **v11** (15 Juni 2026).

## Konsep

Browser/APK TIDAK boleh menyentuh tabel sensitif dengan anon key. Semua lewat:

```
klien ──(POST + Bearer <JWT user>)──▶ /functions/v1/data-gateway ──(service_role)──▶ Postgres
```

- Body: `{ "action": "<nama>", "params": { ... } }` → respons `{ data }` atau `{ error }`.
- Klien JS: `callGateway(action, params)` di `services/supabaseService.ts` (otomatis melampirkan access token sesi).
- `verify_jwt: true` di level platform; di dalam fungsi JWT diverifikasi lagi via `auth.getUser()`.
- Identitas caller di-resolve dari `sp_users` dengan `id.eq(authId) OR email.eq(email)`.

## CORS

Origin yang diizinkan:
- `https://myinsurepath.com`, `https://www.myinsurepath.com`
- `https://*.vercel.app` (preview)
- `http(s)://localhost[:port]` — dev server **dan WebView Capacitor Android**
- `capacitor://localhost` — iOS custom scheme

## Daftar Action

### Self-service (semua user login)
| Action | Fungsi |
|---|---|
| `ensure_profile` | Ambil profil sendiri; buat dari identitas JWT + metadata jika belum ada (role hanya CUSTOMER/AGENT; agent mulai unverified) |
| `get_my_profile` | Profil sendiri + `trust_tier`/`trust_grandfathered`/`trust_reasons`/`trust_can_order` (v2.60.0: Mitra dengan data KYC lengkap boleh order sebelum disetujui) (404 jika belum ada) |
| `get_user_profile` | Profil by id (self, atau admin untuk siapa pun) |
| `update_my_profile` | Update field aman (name, phone, address, foto, KTP doc) |
| `list_my_clients` | Klien milik agent sendiri |
| `get_agent_stats` | Komisi/klien/polis agent sendiri |
| `get_leaderboard` | Top 10 agent bulan ini. v2.28.1: hanya AGENT dan admin (403 untuk peran lain) |
| `redeem_coins` | Tukar koin. v2.28.1: hanya AGENT; cek saldo + catat ledger + kurangi `coins_balance` atomik lewat RPC `redeem_agent_coins` (kunci baris agen), 400 bila saldo kurang |
| `create_policy_order` | Buat order — `agent_id` SELALU di-set dari caller, tidak pernah dari klien . v2.19.0: untuk mobil dengan `insurer_id`, aturan `sp_insurer_products.uw_rules` dievaluasi ulang di server dari `vehicle_details.uw`; DECLINE → 400 `UW_DECLINED`, selain itu hasilnya disimpan di `vehicle_details.uw_server` (nilai `uw_server` dari klien dibuang). v2.20.0: `policy_cost`/`stamp_duty` produk menggantikan biaya admin & materai; diskon agen tanpa kode promo diterima (maks. `min(max_discount_rate, komisi)`) dan dipotong dari komisi; snapshot pendapatan dicatat ke `sp_policy_revenue`. v2.53.0: `start_date` selalu terisi (pilihan klien, tanggal dari timestamp, atau hari ini WIB) dan `end_date` dihitung server dari `policy_term_years` (1 bawaan; 2–3 hanya mobil baru + OONA, lainnya 400 `POLICY_TERM_NOT_ALLOWED`); TRAVEL memakai tanggal pulang (maks. 1 tahun), MPAR periode 6/12 bulan. Lihat `_shared/policyTerm.ts`. |
| `get_my_orders` / `get_my_claims` / `get_my_payments` | Data customer sendiri (scoped client_id / user_id / order milik sendiri) |
| `resubmit_order` (v2.100.0, `actions/orderRevision.ts`) | Mitra pengaju memperbaiki order yang ditolak (`REJECTED`) atau diminta melengkapi (`UNDER_REVIEW` + `REQUEST_INFO`), lalu mengirimnya ulang. `{ order_id, changes, note }`; `changes` hanya kolom di `_shared/orderRevision.ts` (data nasabah, pelat dengan huruf depan yang sama, nomor rangka, nomor mesin, warna). Foto dan dokumen diunggah lebih dulu lewat `orders_attach_documents`; sudut foto yang diminta wajib ada (400 `PHOTOS_MISSING`). Keputusan lama dikosongkan, jejaknya di `vehicle_details.revisions` (hanya ditulis server, paling banyak 10). Status menjadi `SUBMITTED` bila belum dibayar setelah ditolak, selain itu `UNDER_REVIEW`. Tautan review yang masih terbuka ditutup. Mengembalikan `{ order, sppa_needed }`. `orders_attach_documents` milik mitra ditutup setelah order diputuskan (409 `ORDER_DECIDED`). |
| `cancel_my_order` | Batalkan order sendiri (status SUBMITTED/UNDER_REVIEW); kepemilikan diverifikasi server-side via `client_id` |
| `list_active_insurers` (v2.9.7) | Daftar insurer aktif untuk UI klien/mitra (id/code/name/description/logo_url saja — tanpa PIC/API config). Dipakai `B2BUnitOrder` untuk pilihan asuransi batch. |

### Keputusan asuransi dan kabarnya (v2.100.0 — `actions/orderDecision.ts`)

`insurer_submit_decision_authed` (portal) dan `submit_insurer_decision` (tautan review) memakai satu jalur. `notes` wajib (minimal 5 huruf) untuk `DECLINED` dan `REQUEST_INFO`, selain itu 400 `REASON_REQUIRED`. `REQUEST_INFO` boleh membawa `request: { kind, slots }` dengan `kind` `EXTRA_PHOTO`, `RETAKE_PHOTO`, `DOCUMENT`, atau `NOTE`; disimpan di `vehicle_details.insurer_request`. Admin yang menolak lewat `admin_update_order` juga wajib memberi alasan. Setiap keputusan hanya dikabarkan ke Admin SurePath dan mitra pengajunya; nasabah order mitra dikabari saat disetujui dan saat polis terbit. Tautan review sekali pakai: `sp_review_tokens.insurer_action` menyimpan `APPROVED` atau `REJECTED`, sedangkan `REQUEST_INFO` ditandai `actioned_at` tanpa isi kolom itu; gateway mengembalikannya sebagai `DECLINED` dan `REQUEST_INFO`. `admin_update_order` menolak perubahan ke `REJECTED` untuk order `ISSUED` atau `CANCELLED` (409 `ORDER_CLOSED`).

Semua perubahan status dan `vehicle_details` order lewat `writeOrder` (`actions/orderWrite.ts`): tulisan hanya berlaku bila barisnya belum berubah sejak dibaca, dan diulang bila sudah. Email order dikirim dari `_shared/emailNotify.ts`; penerimanya dari `_shared/orderParties.ts` (PIC, email admin, dan akun Admin Asuransi yang terhubung ke asuransi itu saja).

### Hapus akun mandiri (v2.28.0 — `actions/accountDeletion.ts`)

Syarat toko aplikasi: nasabah dan mitra bisa menghapus akun dari dalam app, dan dari halaman web `/hapus-akun`.

| Action | Siapa | Fungsi |
|---|---|---|
| `request_account_deletion` | pengguna sendiri, hanya CUSTOMER / AGENT | `confirm` harus `HAPUS`; `reason` (opsional, ≤500), `source` APP/WEB. Membuat satu baris PENDING di `sp_account_deletion_requests` (idempoten), mengisi `sp_users.deletion_requested_at`, dan memblokir login akun auth. Peran lain → 403 `ACCOUNT_DELETION_NOT_SELF_SERVICE`. Rate limit 5/jam. |
| `admin_list_deletion_requests` | admin inti (MASTER_ADMIN / ADMIN) | `status` PENDING / COMPLETED / REJECTED. Menyertakan nama/email/telepon, saldo dompet dan jumlah penarikan terbuka (untuk mitra). |
| `admin_process_deletion_request` | admin inti | `decision` APPROVE / REJECT, `note` wajib untuk REJECT. APPROVE: mitra dengan saldo > 0 (409 `ACCOUNT_DELETION_WALLET_BALANCE`) atau penarikan terbuka (409 `ACCOUNT_DELETION_OPEN_WITHDRAWAL`) ditolak; selain itu berkas pribadi dihapus lebih dulu (v2.30.2, `actions/accountFilePurge.ts`: folder `{userId}/` di bucket `agent-profiles`, `agent-docs`, `kyc-documents`, plus objek R2 dan baris `sp_documents` untuk entitas `agent` milik pengguna), lalu kolom pengenal di `sp_users` dianonimkan dan akun auth dihapus. Bila penghapusan berkas gagal → 502 `ACCOUNT_DELETION_FILES_FAILED`, tidak ada yang diubah, permintaan tetap PENDING dan aman diulang. Dokumen order, polis dan klaim tidak dihapus (catatan transaksi). Baris `sp_users` TIDAK dihapus (dompet, penarikan, polis, klaim dan komisi mengacu ke id-nya). REJECT: blokir login dicabut, `deletion_requested_at` dikosongkan. |

Gerbang di `index.ts`: pengguna dengan `deletion_requested_at` terisi ditolak untuk semua action non-publik (403 `ACCOUNT_DELETION_PENDING`). Gerbang ini baru bekerja setelah migrasi `20261217_account_deletion_requests.sql` diterapkan.

### Persetujuan SPPA nasabah (`actions/sppa.ts`, belum dideploy)

SPPA (Surat Permintaan Penutupan Asuransi) dari wizard agen wajib disetujui nasabah sendiri sebelum invoice Xendit dibuat. Penjelasan lengkap: `docs/SPPA.md`. Persetujuan disimpan di `vehicle_details.sppa_consent` (jsonb, tanpa migrasi) dan hanya ditulis server; `create_policy_order` membuang `sppa_consent`, `sppa_agent_attestation`, `sppa_submit_fp` dari input klien.

| Action | Siapa | Fungsi |
|---|---|---|
| `create_sppa_link` | agen pemilik order (`caller.ownerIds`) atau admin | Order SPPA (ada `vehicle_details.declarations`), belum dihapus, status SUBMITTED / UNDER_REVIEW / APPROVED. Mengembalikan `{url, expires_at, consent_method}`; URL `/sppa/<token>`, token HMAC label `sppa-link-v1`, berlaku 7 hari. |
| `get_public_sppa` | publik (token) | 404 `INVALID` / 410 `EXPIRED`. Isi SPPA baca-saja dengan NIK, HP, email tersamar; `content_hash`, `terms_version`, ringkasan persetujuan, `payment_state` (OPEN / PAID / WAITING_REVIEW / CLOSED), nama depan dan HP agen. |
| `confirm_public_sppa` | publik (token) | Wajib `terms_version` = versi berlaku (409 `TERMS_OUTDATED`), `content_hash` = hash server (409 `SPPA_CONTENT_CHANGED`), keempat persetujuan bernilai `true` (400 `CONSENT_INCOMPLETE`), `typed_name` sama dengan nama pemegang polis (400 `NAME_MISMATCH`). Mencatat waktu, metode `CUSTOMER_LINK`, sidik IP/UA (HMAC, 32 hex), tanda perangkat sama dengan saat agen mengajukan; memberi notifikasi agen; lalu membuat atau memakai ulang invoice Xendit bila order SUBMITTED. Idempoten bila persetujuan dengan hash sama sudah ada. Batas 20/jam/order. |
| `record_sppa_agent_attestation` | hanya agen order itu | Cadangan "nasabah bayar di HP agen": tiga atestasi bernilai `true`, `terms_version` berlaku. Disimpan sebagai `AGENT_ATTESTED` dengan kode agen (bukan data pribadi agen). Tidak menimpa persetujuan nasabah yang masih cocok. Batas 30/jam/agen. |

Batas per-IP untuk dua action publik: 60/jam (`sppa-link-ip:<ip>`).

`create-xendit-invoice` (logika bersama `_shared/xenditOrderInvoice.ts`) kini menolak order SPPA tanpa persetujuan: 409 `SPPA_CONSENT_REQUIRED`, atau 409 `SPPA_CONTENT_CHANGED` bila isi SPPA berubah setelah disetujui. Order tanpa `declarations` (pembelian mandiri nasabah, produk lain) tidak berubah.

### B2B single-submission (v2.9.31 — `actions/misc.ts`)
| Action | Fungsi |
|---|---|
| `b2b_create_submission` | B2B_CLIENT (atau admin) submit pengajuan tunggal (FLEET_MV / BONDING / GROUP_HEALTH). `client_id` dipaksa = pemanggil terverifikasi, `status` dipaksa = `SUBMITTED`. `submission_data` adalah JSONB bebas untuk field produk + `preferred_insurer_ids`. Rate-limit 20/jam/klien. Validasi: product_type di whitelist, company_name ≤ 240 chars, submission_data ≤ 64 KiB, preferred_insurer_ids = array UUID (maks 5) yang harus merujuk ke baris `sp_insurers.is_active=true`. Mengganti insert langsung dari browser di `services/website.ts:createB2BSubmission` (audit 2026-12-09). |
| `b2b_update_draft_submission` | Patch draft milik sendiri selama `status === 'SUBMITTED'` (mendukung backtrack wizard). Admin bypass ownership check untuk recovery. Begitu status pindah ke `REVIEWING`/`QUOTED`/`ACCEPTED`/`REJECTED` → 409. Field patch: `company_name`, `pic_name`, `pic_phone`, `pic_email`, `submission_data` (validasi preferred_insurer_ids sama dengan di atas). |

### B2B Bulk Fleet TLO (v2.7.51 — `actions/b2bBulk.ts`)
| Action | Fungsi |
|---|---|
| `b2b_bulk_create_batch` | B2B_CLIENT (atau admin) submit baris hasil review; **premi dihitung ulang server-side** dari `services/b2bFleetRating.ts` (mirror Deno) — angka uang tidak pernah dipercaya dari klien, hanya input kategorikal (zona/jenis kendaraan/pickup). Masuk `ACTION_MIN_TIER` (akun harus terverifikasi). **v2.8.23 (order unit):** item boleh membawa `coverageStartDate` (YYYY-MM-DD, hari ini s/d +60 hari), `multiYearDepreciation` (true → TSI menyusut 10%/tahun untuk tenor > 12 bln, maks. 72 bln; besarnya ditentukan server), `discountRate` (dijepit ke 0..diskon rate set aktif — klien hanya bisa menurunkan), dan `discountShownOnPolicy`. **v2.8.24:** `coverage` (`'TLO'` bawaan | `'COMPREHENSIVE'`; Comprehensive ditolak untuk alat berat) — tarif batas bawah OJK Tabel IV.A, disimpan ke `coverage_type`. Field lain disimpan ke `coverage_start_date`/`coverage_end_date`/`depreciation_rate`/`premium_schedule`/`discount_shown_on_policy` |
| `b2b_bulk_list_batches` | Batch milik klien sendiri; admin + `params.all` lihat semua |
| `b2b_bulk_get_batch` | Header + items + ringkasan payment terakhir (untuk link invoice) — kepemilikan diverifikasi via `client_id` |
| `admin_b2b_bulk_issue` | Admin unggah polis induk asli (nomor + URL dokumen di bucket `b2b-documents`) untuk batch PAID → set ISSUED, tandai semua item ISSUED |
| `admin_b2b_bulk_list_batches` | Semua batch, admin only |

Invoice-nya sendiri dibuat oleh edge function terpisah **`create-b2b-bulk-invoice`** (bukan data-gateway) — pola yang sama dengan `create-xendit-invoice` untuk `sp_policy_orders`, tapi untuk `sp_b2b_batches`. `xendit-webhook` menangani `sp_payments.batch_id` secara paralel dengan `order_id`.

### E-Quotation (v1.51.0 — runtime kanonik: edge function `quotations-gateway`)
| Action | Fungsi |
|---|---|
| `save_quotation` (authed) | Snapshot quotation saat PDF digenerate; set `link_expires_at = now()+14 hari` (refresh tiap regenerate). v2.28.1: rekening pembayaran di payload dipaksa ke rekening resmi SurePath (atau placeholder DOKU) untuk semua peran selain admin keuangan |
| `get_public_quotation` (public) | Muat halaman `/q/{code}`; status jadi `EXPIRED` bila `valid_until` ATAU `link_expires_at` lewat |
| `confirm_public_quotation` (public) | Konfirmasi intent nasabah; 410 bila link kedaluwarsa |

> Client (`services/quotationService.ts`) memanggil **`quotations-gateway` DULU** untuk 3 action ini — data-gateway hanya fallback jaringan, karena bundle data-gateway production dideploy manual dan bisa tertinggal. Jaga `data-gateway/actions/quotations.ts` tetap sinkron dengan `quotations-gateway/index.ts`.

### Profil Insurer mandiri (`actions/insurers.ts`)

Publik (ada di `PUBLIC_ACTIONS` sejak v2.34.1; sebelumnya tidak terdaftar sehingga selalu 401). Portal Insurer tidak membawa JWT: `token` sesi insurer dikirim di params dan divalidasi lewat `sp_insurer_auth_tokens`.

| Action | Keterangan |
|---|---|
| `insurer_logo_request_upload_url` | `{token, file_name}` → `{path, token}` signed upload ke bucket publik `insurer-logos`. Hanya PNG/JPG/WebP (SVG ditolak). Limit 30/jam/insurer. |
| `insurer_update_profile` | `{token, description?, highlight_bullets?, pic_name?, pic_email?, pic_phone?, logo_url?}`. `logo_url` wajib https di host Supabase proyek ini dengan path `/storage/v1/object/public/insurer-logos/`. Limit 40/jam/insurer. |

### Login Insurer lewat email (v2.10.2 — `actions/insurerLogin.ts`)

Publik (ada di `PUBLIC_ACTIONS`), kena limit IP `insurer_*` 60/jam plus limit per email.

| Action | Keterangan |
|---|---|
| `insurer_request_login_code` | `{email}`. Bila email = `pic_email`/`admin_email` insurer aktif, atau (sejak v2.18.6) email akun INSURANCE_ADMIN aktif yang tertaut lewat `app_metadata.insurer_id`, kirim kode 6 digit (berlaku 10 menit) ke email itu. Kode disimpan sebagai `sha256(salt:code)` di `sp_insurer_login_codes`, kode lama untuk email yang sama dibatalkan. Respons **selalu** `{sent:true}` dengan waktu minimum 1,2 dtk, jadi tidak membocorkan email mana yang terdaftar. Limit 5 permintaan/jam/email. |
| `insurer_verify_login_code` | `{email, code}`. Maks 5 percobaan per kode, lalu kode terkunci. Kode dipakai secara atomik (`consumed_at is null`). Cek ulang insurer masih aktif dan email masih terdaftar, lalu terbitkan sesi 7 hari di `sp_insurer_auth_tokens` (hanya `token_hash`). Respons `{token, insurer_name, expires_at}`. Limit 20/jam/email. |

Syarat jalan di produksi: migrasi `20261210_insurer_email_login.sql` sudah diterapkan, `RESEND_KEY` ada di secret gateway, dan `pic_email`/`admin_email` insurer terisi.

### Email CRM (v2.11.0 — `actions/emailCrm.ts`, admin inti saja: MASTER_ADMIN/ADMIN)

| Action | Params → hasil |
|---|---|
| `admin_email_overview` | — → katalog template (digabung override), statistik 30 hari, kuota hari ini, segmen. |
| `admin_email_save_template` | `{key, override}` — teks dan/atau `enabled` (diabaikan untuk template terkunci). Disimpan di `sp_website_config['email_crm_config']`. |
| `admin_email_reset_template` | `{key}` — kembali ke teks bawaan (status aktif dipertahankan). |
| `admin_email_set_global` | `{paused?, dailyCap?}` — jeda semua email non-keamanan; batas harian 1–3000. |
| `admin_email_preview` | `{key, override?}` → `{subject, html, text}` (data contoh). |
| `admin_email_send_test` | `{key, to?, override?}` — kirim draf ke alamat (bawaan: email admin), awalan `[Uji]`. Limit 10/jam. |
| `admin_email_log` | `{status?, template_key?, campaign?, before?, limit?}` dari `sp_email_log`. |
| `admin_email_audiences` | — → jumlah penerima per segmen + sisa kuota hari ini. |
| `admin_email_send_campaign` | `{segment, name, subject, heading, intro, body[], ctaLabel?, ctaUrl?, note?, dryRun? , confirm, offset?}`. Penerima dihitung server; ditolak seluruhnya bila melebihi sisa kuota; dikirim per batch 20 (klien mengulang dengan `nextOffset`). `ctaUrl` wajib https myinsurepath.com. |

Sejak v2.58.0: email yang ada di `sp_email_unsubscribes` dikeluarkan dari semua segmen. `admin_email_audiences` mengembalikan `unsubscribeReady`; `admin_email_send_campaign` ditolak 409 bila daftar berhenti langganan belum bisa dibaca (migrasi `20261223_email_unsubscribes.sql` belum diterapkan) atau secret tautan tidak ada. Setiap email kampanye membawa tautan `unsub_url` pribadi dan header `List-Unsubscribe`.

### Berhenti langganan email (v2.58.0 — `actions/emailUnsubscribe.ts`)

Publik (ada di `PUBLIC_ACTIONS`), limit IP 20/jam.

| Action | Keterangan |
|---|---|
| `email_unsubscribe` | `{token}` dari tautan `/berhenti-langganan?t=…`. Token = email base64url + HMAC-SHA256 (`_shared/unsubscribe.ts`, secret `EMAIL_UNSUBSCRIBE_SECRET` atau turunan service role). Token sah → email dicatat di `sp_email_unsubscribes` (source `LINK`, idempoten). Respons `{done:true, email}` dengan email disamarkan (`b***@domain`). Token salah → 400. Email polis, tagihan dan klaim tetap dikirim. |

### Jejak aktivitas (v2.108.0 — `actions/trail.ts`, admin inti saja: MASTER_ADMIN/ADMIN)

| Action | Params | Hasil |
|---|---|---|
| `admin_trail` | `{ q?, focus_type?, focus_id?, kind?, before? }` | `{ rows, more, focus, choices, summary }`. `q` mencari nomor order, nama mitra, asuransi, atau email; hasil tunggal langsung menjadi `focus`. `focus_type`: `order`, `b2b`, `mitra`, `asuransi`, `email`, `pengguna`. 60 baris per halaman, `before` = id baris terakhir. Lihat [JEJAK.md](JEJAK.md). |

`admin_activity_log` dan `admin_activity_summary` mengikuti aturan peran yang sama.

### Admin-only (role di ADMIN_ROLES)
`admin_list_users`, `admin_get_user`, `admin_update_user`,
`admin_delete_user` (v2.9.7 — MASTER_ADMIN/ADMIN saja; menolak self-delete dan
non-master menghapus MASTER_ADMIN; menghapus `sp_users` + akun auth),
`admin_register_agent`,
`admin_invite_user` (khusus MASTER_ADMIN), `admin_list_clients`, `admin_list_claims`,
`admin_update_claim`, `admin_list_policies`, `admin_list_orders`, `admin_update_order`
(+INSURER), `admin_list_payments`, `admin_list_withdrawals`, `admin_approve_withdrawal`
(3 level: ≥10jt→L2, ≥25jt→L3), `admin_reject_withdrawal` (reversal wallet via RPC),
`award_coins`, `admin_stats`, `admin_transaksi_overview`, `admin_financial_reports`,
`admin_financial_detail`, `admin_analytics_data`, `admin_list_commissions`,
`admin_update_commission`, `admin_list_notifications`, `admin_mark_notification_read`,
`admin_create_notification`, `admin_security_stats`, `admin_traffic_stats`.

`admin_update_order` (v2.63.0): status `APPROVED` ditolak dengan kode
`PHOTO_REJECTED` (409) bila `vehicle_details.photo_verification.status` order
non-motor adalah `DITOLAK`, kecuali `reviewer_notes` diawali
`[Foto survei ditolak, tetap disetujui dengan alasan]` dan diikuti alasan minimal
10 huruf (`_shared/photoGuard.ts`).

### Status akun dan tarif komisi (v2.42.0 — `actions/admin.ts`)
| Action | Role | Keterangan |
|---|---|---|
| `admin_set_user_suspended` | Admin inti (isCoreAdmin) | `{ user_id, suspended: boolean }`. Menyimpan `sp_users.is_suspended` dan memasang atau mencabut ban di Supabase Auth. Mengikuti `checkUserUpdateAuthority`. Rate limit 30/jam. Gateway menolak aksi non-publik dari akun yang `is_suspended = true` dengan kode `ACCOUNT_SUSPENDED` (403). |
| `admin_set_commission_rate` | MASTER_ADMIN, ADMIN, FINANCE_MANAGER | `{ agent_id, rate }`, rate 0–0,5, dibulatkan 4 desimal. Target harus `role = 'AGENT'`. Nilai lama dan baru dicatat di log aktivitas. |

`admin_update_commission` (status PAID) tidak mengkredit dompet bila buku dompet
sudah punya `COMMISSION_CREDIT` untuk id komisi atau order-nya, dan menjawab
`already_credited: true`. Webhook Xendit memakai pemeriksaan yang sama.

### Direktori bengkel rekanan (v2.9.19 — `actions/workshopPartners.ts`)

| Action | Fungsi |
|---|---|
| `list_workshop_partners` | Baca 1.982 bengkel dari lima lampiran resmi (ZURICH 497, OONA 692, Intra Asia 108, MAG 685 — MAG Authorized 353 dan MAG Umum 332 tetap terpisah). Params: `insurer?`, `categoryGroup?`, `search?`, `sortBy?`, `sortDir?`, `limit?`, `offset?`. Respons: `rows`, `total`, `facets`, `categoryCounts`, `query`, `page`. |

- Allowlist peran **eksplisit**: `MASTER_ADMIN`, `ADMIN`, `INSURANCE_ADMIN`,
  `B2B_CLIENT`. `caller.isAdmin` sengaja tidak dipakai (karena `OPERATOR`/`FINANCE*`
  juga bernilai isAdmin di dispatcher). Peran lain `403`; parameter di luar
  allowlist `400`; kuota habis `429`. Tidak masuk `ACTION_MIN_TIER` karena ini
  aksi baca, bukan transaksi.
- Dataset adalah modul statis di `data-gateway/data/workshopPartners.ts`,
  dibaca langsung oleh aksi ini. **Bukan** tabel PostgREST/RLS baru dan **bukan**
  aset statis di bundle frontend — klien tidak bisa mengambil daftar kontak ini
  tanpa melewati gerbang gateway. Regenerasi data wajib lewat
  `generate_workshop_module.py` dari lampiran, bukan sunting baris per baris.
- Sorting kategori memakai urutan `authorized` → `umum` → `other` (bukan
  alfabet). `facets` global untuk tab asuransi; `categoryCounts` dihitung per
  asuransi yang dipilih sebelum filter kategori diterapkan.
- Setiap perubahan `supabase/functions/**` wajib di-deploy ulang dan diverifikasi
  (`ACTIVE` + health check) setelah merge.

### Akun mitra (v2.7.7 — `actions/mitraAccounts.ts`)

Otorisasi **per-kapabilitas**, sengaja BUKAN `caller.isAdmin`. `ADMIN_ROLES`
memuat `OPERATOR`, `FINANCE*`, dan `INSURANCE_ADMIN`; membuat akun mitra dan
menyentuh kredensialnya bukan pekerjaan mereka.

- `CAN_MANAGE_MITRA_ACCOUNT` = `MASTER_ADMIN`, `ADMIN`
- `CAN_SET_MITRA_PASSWORD` = `MASTER_ADMIN`

| Action | Peran | Keterangan |
|---|---|---|
| `admin_create_mitra` | ADMIN, MASTER_ADMIN | Buat pengguna auth **dan** profil `sp_users` dengan id yang sama. `mode: 'invite'` (bawaan) mengirim email undangan (sejak v2.18.6 lewat Resend, template `account-invite`, bukan `inviteUserByEmail`); `mode: 'temp'` (MASTER_ADMIN saja) mengembalikan kata sandi sementara. Role dipaksa `AGENT`; nilai bawaan sama dengan cabang AGENT di `ensure_profile`. Gagal menulis profil → pengguna auth dihapus kembali. |
| `admin_create_internal_user` (v2.7.58) | ADMIN, MASTER_ADMIN | Buat pengguna internal (ADMIN/FINANCE/FINANCE_MANAGER/FINANCE_DIRECTOR/OPERATOR/INSURANCE_ADMIN/MASTER_ADMIN). Dua mode seperti `admin_create_mitra`: `invite` dan `password` (MASTER_ADMIN only, kata sandi dikembalikan sekali). Role MASTER_ADMIN/ADMIN hanya bisa dibuat oleh MASTER_ADMIN (anti-privilege-escalation). `verified = true` otomatis. Sejak v2.18.3 INSURANCE_ADMIN selalu menerima email sambutan `welcome-insurance-admin` lewat Resend (tautan atur kata sandi; kata sandi manual tidak pernah ikut), dan respons memuat `welcome_email` (`sent`/`failed`/`no_auth_user`/`unavailable`/`not_applicable`). Sejak v2.18.6 INSURANCE_ADMIN menerima `insurer_id` (ditautkan lewat `app_metadata`, Insurer App menerima email akun ini) dan peran lain di mode `invite` menerima `account-invite`. |
| `admin_send_mitra_reset` | ADMIN, MASTER_ADMIN | Sejak v2.18.3: buat SATU tautan pemulihan (`auth.admin.generateLink`, `redirectTo …?reset=1`) dan kirim lewat Resend (template `password-reset`); `/auth/v1/recover` hanya jalur cadangan. MASTER_ADMIN juga menerima `recovery_link` yang sama. Target: `AGENT` atau INSURANCE_ADMIN/OPERATOR/FINANCE/FINANCE_MANAGER/FINANCE_DIRECTOR (bukan ADMIN/MASTER_ADMIN). 409 `NO_AUTH_USER` bila tidak ada akun login; 502 bila email gagal (non-MASTER_ADMIN). |
| `request_email_login_link` | **publik** | `{ email }` → selalu `{ sent: true }` (min. 900 ms). Membuat magic-link lewat `auth.admin.generateLink` lalu mengirimnya lewat Resend (`login-magic-link`); tautan tidak pernah dikembalikan ke pemanggil. Batas 10/jam per IP, 5/jam per email. v2.18.5. v2.22.0: email juga membawa kode cadangan (`kode`, token yang sama, sekali pakai). |
| `request_password_reset` | **publik** | `{ email }` → selalu `{ sent: true }` (min. 900 ms) tanpa membocorkan apakah email terdaftar. Tautan dikirim lewat Resend (`password-reset`), tidak pernah dikembalikan. Batas 10/jam per IP, 3/jam per hash email. v2.18.3. v2.22.0: email juga membawa kode cadangan (`kode`, token yang sama, sekali pakai). |
| `register_with_email` | **publik** | `{ email, password, data }` → selalu `{ sent: true }` (min. 900 ms). Membuat akun lewat `auth.admin.generateLink({type:'signup'})` dan mengirim `signup-verify` lewat Resend; email yang sudah terkonfirmasi menerima `login-magic-link`. `data` dibatasi: peran hanya CUSTOMER/AGENT, kolom name/phone/ktp/address/referral_code dipotong. Batas 10/jam per IP, 3/jam per hash email. v2.18.6. v2.22.0: email membawa kode cadangan (`kode`) untuk `verifyOtp` type `signup`. |
| `resend_signup_verification` | **publik** | `{ email, role? }` → selalu `{ sent: true }`. `generateLink` signup TANPA kata sandi, jadi hanya akun yang menunggu verifikasi yang menerima surat (tidak membuat akun). v2.18.6. v2.22.0: email membawa kode cadangan (`kode`) untuk `verifyOtp` type `signup`. |
| `admin_link_insurance_admin` | ADMIN, MASTER_ADMIN | `{ user_id, insurer_id \| null }` — tautkan akun INSURANCE_ADMIN ke insurer (`app_metadata.insurer_id`, juga `sp_users.company_name`) supaya bisa masuk Insurer App dengan kode email. `null` melepas tautan. v2.18.6. |
| `admin_set_mitra_temp_password` | MASTER_ADMIN | Setel kata sandi sementara, dikembalikan **sekali** di respons. Menyetel `user_metadata.must_change_password`, yang memaksa layar ganti sandi di login berikutnya. Target harus `role = 'AGENT'`. |

### Kredit manual komisi & koin — four-eyes (v2.7.58)

Untuk polis yang ditutup mitra di luar aplikasi. Semua kredit manual WAJIB
melewati approval MASTER_ADMIN sebelum menyentuh wallet. Lihat
`supabase/functions/data-gateway/actions/manualCommission.ts`.

| Action | Peran | Keterangan |
|---|---|---|
| `finance_request_manual_commission` | MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER, FINANCE_DIRECTOR | Buat baris PENDING di `sp_manual_commission_requests`. Validasi: target = AGENT, min salah satu dari komisi/koin > 0, alasan 10–1000 karakter, batas kewajaran 100jt / 1jt koin. Notifikasi MASTER_ADMIN via `sp_admin_notifications` + Telegram. |
| `admin_list_manual_commission_requests` | MASTER_ADMIN, ADMIN, FINANCE* | List request dengan filter `scope: 'all' \| 'pending' \| 'mine'` + `status`. Proyeksi mencakup join agent/requester/decider. |
| `master_decide_manual_commission` | MASTER_ADMIN | Approve atau reject. **Four-eyes**: `caller.id === requested_by` ditolak (CHECK di DB + gate di handler). Approve menandai APPROVED dulu (optimistic concurrency `.eq('status', 'PENDING')`), lalu memanggil `credit_agent_wallet` RPC + `sp_coin_ledger.insert` + `increment_coins_balance` RPC, lalu menandai APPLIED dengan `applied_wallet_tx_id`. Kegagalan di langkah kredit meninggalkan status APPROVED (bukan APPLIED) sebagai jejak audit; tidak ada retry otomatis. |

**Tidak ada aksi "lihat kata sandi", dan tidak akan ada.** Supabase Auth
menyimpan bcrypt hash; tidak ada jalan dari hash ke teks aslinya. Satu-satunya
cara memenuhinya adalah menyimpan salinan teks terang setiap kata sandi mitra,
yang menjadikan satu kebocoran basis data sebagai kebocoran seluruh kredensial.
`admin_set_mitra_temp_password` adalah penggantinya: secara operasional setara
("saya bisa menolong mitra yang terkunci") tanpa menyimpan apa pun yang bisa
dibaca. Kata sandinya tidak pernah masuk tabel mana pun — `sp_activity_log`
sendiri hanya menyimpan **nama** kunci parameter, bukan nilainya
(`recordActivity` di `index.ts`).

Ketiganya tercatat otomatis di `sp_activity_log` lewat dispatcher; dua aksi
kata sandi juga menulis `sp_admin_notifications` supaya terlihat di lonceng
admin tanpa harus menggali log.

`admin_register_agent` yang lama **hanya** menulis baris `sp_users` tanpa
pengguna auth, jadi mitranya tampil di CMS tapi tidak pernah bisa masuk. Ia
dibiarkan apa adanya untuk pemanggil lama; untuk mitra baru pakai
`admin_create_mitra`.

### Polis manual (`actions/offlinePolicies.ts`)

Polis yang ditutup di luar aplikasi, dicatat sebagai satu order terbit. Alur dan aturannya: `docs/POLIS_MANUAL.md`. Migrasi `20270101090000_offline_policies.sql` harus dipasang sebelum fungsi ini dideploy.

| Action | Siapa | Isi |
|---|---|---|
| `admin_list_offline_policies`, `admin_get_offline_policy` | MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER, FINANCE_DIRECTOR | Daftar dan satu catatan lengkap; `can` berisi langkah yang boleh diambil pemanggil |
| `admin_quote_offline_policy` | sama | Hitung total premi, komisi, dan koin tanpa menyimpan |
| `admin_save_offline_policy` | sama | Simpan isian. `request_key` untuk catatan baru, `id` + `version` untuk perubahan |
| `admin_submit_offline_policy` | sama | Ajukan ke orang kedua |
| `admin_decide_offline_policy` | MASTER_ADMIN, FINANCE_MANAGER, FINANCE_DIRECTOR | `APPROVE`, `RETURN`, atau `REJECT`. Tarif di luar menu Produk hanya MASTER_ADMIN dan FINANCE_DIRECTOR |
| `admin_add_offline_payment`, `admin_decide_offline_payment` | peran pencatat | Premi yang dibayar beserta buktinya, lalu dipastikan orang lain |
| `admin_release_offline_commission` | peran pencatat, bukan yang mengajukan | Komisi dari asuransi sudah masuk, komisi mitra yang ditahan cair |
| `admin_request_cancel_offline_policy`, `admin_decide_cancel_offline_policy` | pencatat, lalu penyetuju | Pembatalan yang membalik komisi dan koin |
| `admin_add_offline_note` | peran pencatat | Kabar di linimasa, bisa dibuka untuk mitra |
| `agent_list_offline_policies`, `agent_get_offline_policy` | AGENT, miliknya sendiri | Hanya membaca. Tanpa draf, catatan yang ditolak, catatan internal, nama staf, bukti bayar, atau komisi SurePath |
| `admin_close_offline_policy` | peran pencatat | Tutup draf yang belum diajukan. Alasan wajib |
| `offline_policy_upload`, `offline_policy_read` | peran pencatat | Unggah (isi berkas diperiksa, paling besar 10 MB), dan Pathy membaca foto polis |
| `offline_policy_document_url` | pencatat; AGENT untuk berkas polisnya sendiri | Tautan 5 menit |

`commission_amount`, `coin_reward`, `total_premium`, status, dan pelaku yang dikirim browser diabaikan.

### Pendapatan per asuransi untuk finance (v2.20.0 — `actions/financeRevenue.ts`)

Aksi baca untuk MASTER_ADMIN, ADMIN, FINANCE, FINANCE_MANAGER,
FINANCE_DIRECTOR (`caller.isFinanceAdmin`); mengubah tarif hanya MASTER_ADMIN
dan ADMIN (`caller.isCoreAdmin`, v2.22.1), dari Admin › Asuransi. Angka ini tidak pernah dikirim ke
app agen, nasabah, atau B2B.

| Action | Keterangan |
|---|---|
| `admin_list_insurer_finance_terms` | `{ insurers, terms }` dari `sp_insurer_finance_terms`. |
| `admin_upsert_insurer_finance_terms` | `insurer_id`, `product_type` (bawaan `ALL`), `ojk_commission_pct` dan `additional_income_pct` (0–100), `effective_from` (bawaan hari ini WIB), `notes`. Upsert per (asuransi, jenis produk, tanggal berlaku); tercatat `FINANCE_TERMS_UPDATED`. |
| `admin_policy_revenue_report` | `from`, `to` (YYYY-MM-DD WIB, maks. 366 hari), `insurer_id` opsional. Order + snapshot `sp_policy_revenue` (null bila belum tercatat), maks. 5.000 baris (`truncated`). |
| `admin_capture_policy_revenue` | `order_ids` (1–500). Mencatat order yang belum punya snapshot dengan tarif yang berlaku pada tanggal order (`source = BACKFILL`); tidak menimpa catatan yang ada. |

`create_policy_order` mencatat snapshot (`source = ORDER_CREATED`) setelah
order tersimpan; kegagalan mencatat hanya di-log dan tidak menggagalkan order.

### Produk asuransi dan tarif komisi (v2.22.1 — `actions/insurers.ts`)

Tarif komisi dasar dan tarif koin per produk (`base_commission_rate`,
`coin_rate` di `sp_insurer_products` dan `sp_product_configs`) tidak dibaca
langsung dari tabel oleh aplikasi. Kolom itu dibuang dari jawaban kecuali
pemanggil ber-role AGENT (butuh tarif komisinya sendiri) atau admin inti/finance.
`max_discount_rate` tetap terbaca karena dipakai sebagai batas diskon di wizard.

| Action | Keterangan |
|---|---|
| `list_purchasable_insurer_products` | Login wajib. `vehicle_type`, `coverage_type`. Produk aktif dari asuransi aktif; tarif komisi/koin dibuang untuk bukan agen. |
| `get_product_config` | `product_code`. `null` untuk bukan agen/admin. |
| `admin_list_insurer_products` | `insurer_id` opsional. Admin inti atau finance. |
| `admin_list_product_configs` | Admin inti atau finance. |

Migrasi `20261215_lock_product_commission_terms.sql` mencabut SELECT kolom tarif
dari `anon`/`authenticated`. Terapkan hanya setelah kode v2.22.1 live.

### Marketing/Sales CRM (v2.6.0 — role `MARKETING`)

Otorisasi di `actions/marketing.ts`. Seorang `MARKETING` hanya melihat agen di
**subtree**-nya (`handler_id` = dirinya, atau handler yang `marketing_parent_id`-nya
dirinya). Batas itu dihitung dari peran yang sudah diverifikasi, **bukan** dari
params — aturan yang sama dengan `agent_id`/`client_id` di modul lain.

`MARKETING` **tidak** ada di `ADMIN_ROLES` maupun `FINANCE_ROLES`.

| Action | Peran | Keterangan |
|---|---|---|
| `marketing_dashboard_summary` | MARKETING, ADMIN | Pipeline per tahap + jumlah mandek >14 hari, follow-up telat, agen tanpa handler |
| `marketing_list_agents` | MARKETING, ADMIN | Agen di subtree + `stage`, `pernah_produksi`, hari sejak order/aktivitas |
| `marketing_agent_detail` | MARKETING, ADMIN | Satu agen + aktivitas + riwayat handler + order. Batas kepemilikan ditegakkan dari `handler_id` baris itu sendiri |
| `marketing_log_activity` | MARKETING | Catat follow-up. `marketing_id` diambil dari pemanggil, bukan params |
| `marketing_list_activities` | MARKETING, ADMIN | `hanya_telat: true` → antrean janji lewat tanggal |
| `marketing_list_unassigned` | MARKETING, ADMIN | Agen tanpa handler, diurutkan umur |
| `marketing_assign_agent` | **ADMIN saja** | Tugaskan/lepas handler. Riwayat ditulis trigger `sp_users_handler_change`, bukan aksi ini |
| `admin_marketing_overview` | ADMIN | Satu baris per marketing: jumlah agen, agen produktif |
| `get_my_handler` | semua user login | Agen membaca pendampingnya sendiri; hanya nama, telepon, foto |

Kolom **angka produksi** (premi, komisi, status bayar) sengaja belum disajikan:
`sp_payments` 0 baris, `sp_commissions` 0 dari 13 tertaut order, `policy_number`
0 dari 5 terisi (21 Okt 2026). Lihat `docs/MARKETING_CRM_PLAN.md` Fase 0.

## Kode galat kesiapan produksi (v2.18.7)

| Kode | Dari | Arti |
|---|---|---|
| `EMAIL_NOT_CONFIRMED` (409) | `ensure_profile` | Profil lama dengan email ini ada, tetapi email login belum dikonfirmasi. Profil tidak diambil alih. Pencarian email kini tepat (`eq`), bukan `ilike`. |
| `LEDGER_MISMATCH` (409) | `doku-disburse`, `xendit-disburse` | Penarikan tidak punya tepat satu debit dompet yang cocok, atau sudah dibalik. Tidak dicairkan. |
| `REVERSAL_FAILED` (500) | `admin_reject_withdrawal` | Status REJECTED tercatat tetapi pengembalian saldo gagal; cek manual. |

v2.28.1 (audit 13 Des 2026): `create_policy_order` mengklaim kuota kode promo secara atomik lewat RPC `claim_promo_code` sebelum insert (400 "Kuota kode promo sudah habis"), dan melepasnya lagi (`release_promo_code`) bila insert gagal; dulu `used_count` tidak pernah bertambah. `admin_create_commission` tidak lagi menerima status `PAID` (komisi langsung lunas lewat Komisi Manual dengan persetujuan Master Admin), wajib `order_id` milik agen tersebut, dan agen harus ber-peran AGENT. `admin_*_b2b_user` kini membaca kolom `role` (dulu selalu 404).

Perubahan perilaku lain: `admin_update_user` hanya MASTER_ADMIN yang boleh mengubah akun ADMIN/MASTER_ADMIN atau memberi peran itu, dan tak seorang pun mengubah perannya sendiri. `admin_update_claim` status `PAID` khusus peran keuangan. `admin_approve_tier_request` untuk tier tanpa `requires_approval` khusus admin inti. `admin_reject_withdrawal` mengembalikan saldo hanya bila buku besar cocok (`reversed:false, ledger_issue` bila tidak). `pin_hash`/`pin_salt` tidak pernah dikirim ke klien. Batas laju per-IP memakai `cf-connecting-ip` / `x-real-ip`, bukan hop pertama `x-forwarded-for` yang bisa dipalsukan.

## Cara Deploy (PENTING — tidak otomatis!)

Edge function TIDAK ikut auto-deploy Vercel. Setelah mengubah `supabase/functions/data-gateway/index.ts`:

```bash
supabase functions deploy data-gateway --project-ref uyjgeteelnswphyzkjwi
```

atau lewat Supabase Dashboard → Edge Functions → data-gateway → paste & deploy.

## Riwayat versi deploy
- v3 (awal Juni 2026): set action awal.
- v4 (10 Juni 2026): + `ensure_profile`, + CORS `https://localhost` & `capacitor://localhost`.
- v8 (13 Juni 2026): + `admin_transaksi_overview`, `admin_financial_detail`, `admin_analytics_data`, `admin_list_commissions`, `admin_update_commission`, `admin_security_stats`, `admin_traffic_stats`.
- v11 (15 Juni 2026): + `cancel_my_order` (customer self-service order cancellation, ownership enforced server-side).


### Penyaringan data agen untuk Insurer (v2.12.0)
`get_insurer_review` dan `insurer_upload_policy` mengembalikan order tanpa kolom
`agent_id`, `agent_*`, `client_id`, `commission_*`, `coin_reward`, `reviewer_id`
(`stripAgentFields` di `actions/insurers.ts`). `get_insurer_dashboard` memilih
kolom secara eksplisit tanpa data agen. Keputusan insurer dan unggah e-polis
memicu `dispatchOrderOutcomeEmails` (nasabah + agen) dari `_shared/emailNotify.ts`.
