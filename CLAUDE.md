# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What This Is

SurePath (myinsurepath.com) is a full-stack insurtech platform for the Indonesian market: agents sell motor/car insurance, customers pay the premium (no payment gateway live yet), commissions are credited to agent wallets. **One React SPA serves 5 portal apps** (Customer `/custapp`, Agent `/agapps`, Operator `/operatorapp`, Insurer `/insurerapp`, Admin CMS `/admin`) plus the public marketing site, a B2B portal, and an Android APK (Capacitor wrapping the same web bundle). Routing is **hand-rolled on the History API**, not a router library: `currentPath` is seeded from `window.location.pathname`, `navigate()` calls `history.pushState`, and a `popstate` listener keeps them in sync (`App.tsx`). The pathname→screen mapping itself was split out of App.tsx into `src/app/routes/*` in v2.7.8 — `navigate()`/`rolePath()` still live in App.tsx, the render tree lives behind the dispatcher in `src/app/routes/index.tsx`. URLs are plain paths — `/admin`, `/agapps` — and `vercel.json` rewrites each portal prefix to its HTML shell so deep links resolve. Inside the Admin portal every menu has its own address (`/admin/<bagian>/<tab>`, built only by `components/admin/adminRoutes.ts`), and the B2B portal likewise (`/b2bapps/<menu>`, `components/b2b/b2bRoutes.ts`); never invent a subdomain per menu. Rules in `docs/DESIGN_SYSTEM.md` §15.

> **There is no router library.** Routing is the hand-rolled History API code described above, and nothing else. `index.tsx` used to wrap `<App />` in a `<HashRouter>` whose API no file ever touched — no `Route`, no `Link`, no hook — so `react-router-dom` shipped in the main entry chunk for nothing; it was removed in v2.6.14 and the package is gone from `package.json`. This file previously claimed URLs like `/#/admin`, which is wrong and fails silently: `/#/agapps` leaves `pathname` at `/`, misses every route branch, and lands on the `if (currentUser)` catch-all — rendering the **Customer** portal to an agent with no error at all. Verified end-to-end in `tests/agentApp.spec.ts`.

UI copy and most documentation are in **Bahasa Indonesia** — keep user-facing strings in Indonesian.

## Commands

```bash
npm run dev          # tsx server.ts — Express + Vite middleware + local AI gateway (port 3000)
npm run build        # vite build + esbuild-bundle server.ts → dist/
npm run lint         # tsc --noEmit && eslint . && vitest run  (full quality gate)
npm run lint:ts      # TypeScript only
npm run lint:es      # ESLint only
npm run test:unit    # vitest run (services/__tests__/**/*.test.ts, jsdom)
npm run test:watch   # vitest watch mode
npm run test:e2e     # playwright test — local by default (boots `npm run dev` on 127.0.0.1:3000)
```

Run a single unit test: `npx vitest run services/__tests__/wallet.test.ts` or filter by name with `npx vitest run -t "test name"`.

CI (`.github/workflows/ci.yml`): the guards (edge functions, migration names, database columns, design polish, email templates, app version), TypeScript, ESLint, unit tests and the build are all **blocking**. tsconfig and ESLint cover `components/ services/ src/ App.tsx`; `server.ts`, `supabase/functions/`, `scripts/` and `android/` are excluded from both.

Optional pre-commit hook: `ln -sf ../../scripts/pre-commit.sh .git/hooks/pre-commit`.

## Architecture

### The data-gateway pattern (most important thing to understand)

Sensitive tables (`sp_users`, `sp_policy_orders`, `sp_payments`, `sp_claims`, wallets, tokens, …) have **deny-all RLS**. The browser never queries them directly. All access goes through the `data-gateway` Supabase Edge Function:

```
client ──(POST {action, params} + Bearer token)──▶ /functions/v1/data-gateway ──(service_role)──▶ Postgres
```

- Client side: `callGateway(action, params)` and `callPublicGateway(...)` in `services/db.ts` (attaches the session JWT, 15s timeout).
- Server side: `supabase/functions/data-gateway/index.ts` is a thin dispatcher (CORS, auth, rate limiting) that routes to domain modules in `data-gateway/actions/*.ts`. Shared helpers live in `supabase/functions/_shared/`.
- Authorization is per-action: every action must be listed with its roles in `_shared/actionAccess.ts`, and unknown actions are refused. `ADMIN_ROLES` includes `OPERATOR`, but `FINANCE_ROLES` deliberately excludes it (operators must not touch money). Unauthenticated actions must be in the `PUBLIC_ACTIONS` allowlist.
- Server-side trust rule: fields like `agent_id`/`client_id` are always set from the verified caller, never from client params.
- Rate limits: 60 req/hr per IP, 600 req/hr per insurer token per action → HTTP 429.

Only non-sensitive tables (`sp_page_views`, `sp_quotes`, `sp_website_config`, …) are queried directly with the anon key.

### Three auth models

1. **Supabase Auth (JWT)** — Customer, Agent, Admin, Operator. Role resolved from `sp_users.role`; `sp_users.allowed_apps` (text[]) with >1 entry routes the user to `/select-app` after login (see `rolePath()` in `App.tsx`, handed to `src/app/routes/*` as `resolvePortalPath`).
2. **Bearer tokens** — Insurer app (`/insurerapp`), tokens in `sp_insurer_auth_tokens`, no Supabase Auth.
3. **Single-use review tokens** — `/review/:uuid` page, tokens in `sp_review_tokens` (7-day expiry).

### Frontend layout

- `App.tsx` — session handling and the global pre-emptive states (splash, OAuth loading, pending role selection, entry screen, T&C) plus the tested `rolePath()`. The pathname → screen mapping lives behind `src/app/routes/index.tsx` (the AppRoutes dispatcher) and its per-concern modules (`auth.tsx`, `admin.tsx`, `operator.tsx`, `marketing.tsx`, `agent.tsx`, `b2b.tsx`, `customer.tsx`, `public.tsx`, plus `standalone.tsx`/`insurer.tsx`), which preserve the original gate order exactly — the invariant list sits in the comment block at the top of `index.tsx`. Every portal and public page is lazy-loaded in those route modules (split in v2.7.8). Session persists in `localStorage` key `SUREPATH_SESSION`. `AppRouteProps` (in `src/app/routeHelpers.ts`) is the contract App.tsx hands the dispatcher; `routeHelpers.rolePath` there is deliberately NOT wired — `rolePath` from App.tsx, passed as `resolvePortalPath`, is the only routing authority.
- `components/<portal>/` — `admin/`, `agent/`, `customer/`, `operator/`, `insurer/`, `b2b/`, plus `shared/`, `ui/`, `landing/`, `public/`. Portal entry points are `<Portal>Portal.tsx` (e.g. `components/admin/AdminPortal.tsx`).
- `src/pages/` — public marketing site pages; `src/version.ts` — app version; `src/i18n.ts` — translations.
- `services/supabaseService.ts` is a **barrel re-export**; the real code is split into domain files (`users.ts`, `orders.ts`, `wallet.ts`, `claims.ts`, `insurers.ts`, `website.ts`, …). Importing from the barrel is the established convention.
- Root `db.ts` is a Dexie (IndexedDB) local database used for local/demo data; `types.ts` and `constants.ts` hold shared enums (e.g. `UserRole`) and rate tables.
- Path alias: `@/` → repo root.

### Money paths are server-side only

Wallet balances are mutated exclusively via SECURITY DEFINER SQL functions (`credit_agent_wallet`, `request_withdrawal_deduct`, `reverse_withdrawal`); `sp_wallet_transactions` is append-only. Withdrawal approval is tiered: <10jt L1, ≥10jt +L2, ≥25jt +L3. No payment gateway is live yet (`docs/PAYMENT_READINESS.md`): every switch is server-side and off. All money in goes through `applyVerifiedPayment` (`_shared/payments/apply.ts`), which only sets `payment_status='PAID'`; the production DB trigger `sp_orders_payment_lifecycle` settles commission, overrides and coins once when an order is ISSUED and PAID. Never credit commission from app code, it would pay twice. Don't add client-side writes to any of these tables.

### Komisi agen, koin, dan pendapatan SurePath (aturan tetap, v2.22.1)

- Dasar hitung komisi, koin dan diskon agen = premi saja (premi pokok termasuk loading UW + perluasan), lewat `premiumBase()`. Biaya polis, materai, biaya aplikasi dan ongkos kirim tidak pernah ikut (v2.29.0).
- Komisi agen = tarif komisi produk asuransi × dasar premi, dikurangi SEMUA diskon ke nasabah (diskon agen maupun kode promo), minimal 0. Satu sumber: `supabase/functions/_shared/agentEarnings.ts`, dipakai `create_policy_order`. `sp_users.commission_rate` hanya dipakai bila produk tidak ditemukan.
- Koin SurePath = tarif koin tier agen (`sp_agent_tiers.coin_bonus_rate`, Admin › Tier & Promo) × dasar premi / Rp1.000. Tidak ada tarif koin per produk dan tidak ada bonus koin lain; koin diberikan sekali saat polis terbit dan premi lunas, oleh trigger `sp_orders_payment_lifecycle`, bersama komisi dan override. `award_coins` menolak semua permintaan; koin di luar order hanya lewat Kredit Manual.
- Aturan ini sama untuk SEMUA asuransi, tanpa pengecualian per asuransi. Batas diskon produk ≤ tarif komisinya (maks. 25%). Urutan sumber tarif: produk per asuransi → Konfigurasi Produk → tarif cadangan profil agen (hanya produk tanpa tarif, mis. PA).
- Komisi dan koin hanya untuk role AGENT. Nasabah, B2B, dan admin mendapat 0.
- Pendapatan SurePath dari asuransi (komisi OJK, pendapatan tambahan) diatur hanya di Admin › Asuransi › Pendapatan SurePath (MASTER_ADMIN/ADMIN) dan dibaca hanya di Admin › Keuangan. Jangan pernah mengirim angka ini ke app agen, mitra, B2B, nasabah, atau portal asuransi.
- Tarif komisi dan koin produk (`base_commission_rate`, `coin_rate`) dibaca lewat aksi gateway di `actions/insurers.ts`, bukan `supabase.from('sp_insurer_products'|'sp_product_configs').select('*')` di klien. Kolom itu hanya untuk agen pemilik dan admin.

### Skor foto survei (aturan tetap, v2.26.0) — lihat `docs/SURVEY_PHOTO_SCORING.md`

- **Skor dihitung kode, bukan AI.** Model (Pathy, prompt berversi `pathy-photo-v1` di `verify-survey-photos/pathyPhotoPrompt.ts`, temperature 0, JSON) hanya melaporkan temuan per foto: plat/rangka/warna/merek yang terbaca, tingkat edit/AI/layar/unduhan (TIDAK/MUNGKIN/JELAS, wajib dengan bukti), kerusakan. Skor 100 dikurangi poin dari tabel tetap `RULES` di `verify-survey-photos/scoring.ts` (`skor-foto-v1`). Hasil model di-cache per SHA-256 + versi prompt, jadi foto yang sama selalu dapat skor yang sama.
- **Status**: temuan tolak langsung (duplikat order lain/klaim, plat/rangka beda, kendaraan jelas beda, penanda AI di metadata) atau skor < 80 = **DITOLAK** (`PHOTO_AI_REJECT`, DECLINE). Foto tidak terbaca = **BELUM DAPAT DINILAI** (`PHOTO_AI_REVIEW`, REFER). Selain itu **LOLOS**. Acuan waktu = saat unggah; foto lebih dari 5 hari (EXIF, nama berkas, atau cap tanggal di foto) dipotong poin.
- **Wizard agen, nasabah dan B2B tidak bisa mengajukan order DITOLAK**; agen harus mengganti foto dan menilai ulang. Hanya kegagalan teknis penilaian atau BELUM DAPAT DINILAI yang dirujuk ke admin. Order tanpa penilaian sama sekali tidak bisa lanjut (kecuali mobil baru BSTK tanpa survei).
- **Mengubah tabel poin, ambang 80 atau batas 5 hari butuh persetujuan pemilik**, menaikkan `SCORING_VERSION`, memperbarui dokumen dan uji `services/__tests__/surveyPhotoScoring.test.ts` (uji memastikan dokumen memuat setiap kode dan poinnya). Mengubah teks prompt wajib menaikkan `PROMPT_VERSION`.
- Hasil disimpan server di `vehicle_details.photo_verification` (jsonb, tanpa tabel atau kolom baru). Klien tidak boleh menulisnya: `create_policy_order` membuangnya, lampiran foto baru menghapusnya, perpanjangan membuangnya.
- Foto tetap privat (signed URL 5 menit, admin lewat `SecureDocImage`). Non-admin hanya menerima status, skor dan potongan, bukan foto orang lain. Batas 20 panggilan per jam per pengguna. Tidak ada deteksi yang 100%: metadata bisa dihapus (mis. WhatsApp) atau dipalsukan, dan deteksi AI/edit bersifat probabilistik; batasan ini ditulis di dokumen.

### SPPA disetujui nasabah sebelum bayar (aturan tetap) — lihat `docs/SPPA.md`

- SPPA (Surat Permintaan Penutupan Asuransi) adalah permintaan **nasabah** kepada penanggung. Agen boleh mengisi wizard, tetapi order wizard (yang membawa `vehicle_details.declarations`) hanya bisa ditagih setelah nasabah menyetujui sendiri di `/sppa/<token>` (`confirm_public_sppa`), atau agen menyimpan atestasi terpisah (`record_sppa_agent_attestation`, hanya kode agen). Tagihan dibuat lewat `createOrReuseBill` di `_shared/payments/bills.ts`, dengan aturan `payable.ts` (409 `SPPA_CONSENT_REQUIRED` / `SPPA_CONTENT_CHANGED`). Jangan membuat jalur invoice lain yang melewati gerbang ini.
- Persetujuan disimpan server di `vehicle_details.sppa_consent` (jsonb). Klien tidak boleh menulis `sppa_consent`, `sppa_agent_attestation`, `sppa_submit_fp`: `create_policy_order` membuangnya, perpanjangan membuangnya.
- Teks S&K pembelian hanya di `supabase/functions/_shared/purchaseTerms.ts`. Mengubah teks wajib menaikkan `PURCHASE_TERMS_VERSION` dan memperbarui `docs/SYARAT_KETENTUAN_PEMBELIAN.md` (uji `sppaConsent.test.ts` membandingkannya). Teks masih DRAF sampai ditinjau konsultan hukum.

### Rincian premi dan total bayar (aturan tetap, v2.27.0)

- Rincian premi tidak dikelompokkan. Setiap komponen tampil sebagai baris sendiri dengan dasar hitungnya: premi dasar (tarif OJK × harga kendaraan), tambahan usia mobil, bengkel resmi, banjir & angin topan, gempa bumi & tsunami, huru-hara (SRCC), terorisme, TPL, kecelakaan diri pengemudi dan penumpang, biaya polis, bea materai, biaya layanan aplikasi, ongkos kirim polis cetak, lalu diskon. Satu sumber: `services/premiumLines.ts` (`buildPremiumLines` untuk hitungan baru, `buildStoredOrderLines` untuk order tersimpan), ditampilkan lewat `components/shared/PremiumLinesList.tsx`. Jangan membuat label gabungan seperti "Add-on & Admin" atau "Biaya Admin + Materai + Aplikasi".
- Total di layar harus sama dengan tagihan. `create_policy_order` menghitung ulang total = premi dasar + perluasan + biaya polis + materai + `application_fee` + `delivery_fee` − diskon, jadi setiap biaya yang ditampilkan wajib dikirim di payload order, dan diskon wajib ikut mengurangi total di layar.
- Diskon maksimal sama untuk semua asuransi: sebesar tarif komisi produk, paling tinggi 25% untuk roda 4 (OJK). Setiap rupiah diskon mengurangi komisi agen. Layar menyebutnya dengan kalimat itu.

### Tanggal efektif dan masa pertanggungan (aturan tetap, v2.53.0)

- Setiap pembelian wajib punya tanggal efektif (mulai hari ini s/d 60 hari ke depan) dan tanggal berakhir yang dihitung server. Satu sumber aturan: `supabase/functions/_shared/policyTerm.ts`, dipakai wizard agen, wizard nasabah, B2B dan `create_policy_order` / `b2b_bulk_create_batch`.
- Masa pertanggungan normal 1 tahun. Mobil baru boleh multi-tahun maks. 3 tahun KHUSUS OONA (aturan owner 18 Des 2026). Asuransi dan produk lain hanya 1 tahun; tenor B2B maks. 12 bulan kecuali mobil baru + OONA atau Intra Asia (maks. 36 bulan, v2.54.0); Zurich multi-tahun B2B harus lewat menu Pengajuan dulu (`POLICY_TERM_NEEDS_SUBMISSION`). Server menolak selebihnya (`POLICY_TERM_NOT_ALLOWED`).
- Premi multi-tahun = jumlah premi OJK tiap tahun atas nilai pertanggungan yang turun `MULTI_YEAR_SI_DEPRECIATION` (10%) per tahun; biaya polis dan materai sekali. Mengubah aturan ini butuh persetujuan owner.

### Bahasa di aplikasi

- Tulis seperti orang berbicara. Pakai "pilih", "buka" atau "lihat", bukan "ketuk" atau "klik". Hindari istilah teknis di layar nasabah dan agen; jelaskan angka dengan dasar hitungnya.

### Uji AI dengan promptfoo (v2.66.0) — lihat `docs/AI_EVALS.md`

- `evals/` adalah paket terpisah (package.json sendiri; tidak ikut build web, Vercel atau APK). Ia menjalankan prompt, tool dan model produksi Pathy, OCR STNK dan foto survei terhadap data **sintetis**. Jangan pernah menaruh data KTP/STNK/foto nasabah asli di `evals/`.
- Prompt produksi tinggal di file yang dibaca keduanya: `pathy-agent/prompt.ts`, `stnk-ocr/prompt.ts`, `verify-survey-photos/pathyPhotoPrompt.ts` + `vision.ts`. Jangan menyalin teks prompt ke `evals/`.
- Mengubah prompt, tool Pathy atau model: jalankan `npm --prefix evals run eval` (butuh `GROQ_API_KEY`), atau biarkan workflow `AI evals` berjalan di PR. Tanpa secret itu, CI hanya menjalankan cek harness offline.
- promptfoo dijalankan lewat `evals/scripts/promptfoo.mjs`, yang mematikan telemetri, berbagi hasil, dan generator serangan jarak jauh, dan memblokir semua permintaan ke server promptfoo. Jangan memanggil `npx promptfoo` langsung.

### server.ts (local dev only)

`npm run dev` runs an Express server with Vite middleware plus a local "AI Gateway" (caching, PII-leak/hallucination validation layers) for the AI agents (ClaimSense, etc.). Its `/api/ai-gateway` route exists **only in dev** — `vercel.json` excludes `api/` from the SPA rewrite and there is no `api/` directory, so in production that path is always a 404; `services/aiGateway.ts` therefore only tries it when `import.meta.env.DEV`. In production the equivalent lives in the `ai-proxy` edge function. It is excluded from tsconfig/ESLint.

**Pathy** does not go through either of those: it runs on its own `pathy-agent` edge function — a tool-calling assistant that reads the caller's own policies/claims/quotes, prices motor premiums off the active OJK rate set, and can save a draft quote. See `docs/PATHY_AGENT.md`. Its rate tables in `supabase/functions/_shared/ojk.ts` mirror `services/ojkRates.ts`; change one and you must change the other (`services/__tests__/pathy.test.ts` asserts parity). Since v2.69.0 Pathy can also lay out its premium cards with an OpenUI Lang program (`components/shared/pathy/genui/`, server gate `pathy-agent/genui.ts`): components take card ids, never numbers, and the prompt's component signatures must match the client library (`pathyGenUi.test.tsx`).

## Deployment (three independent surfaces)

| Surface | How |
|---|---|
| Web | merge to `main` → Vercel auto-deploys (config + CSP headers in `vercel.json`) |
| Edge functions | merge to `main` → `deploy-edge-functions.yml` deploys the functions declared in `supabase/config.toml` that differ from the live commit. It needs a valid `SUPABASE_ACCESS_TOKEN` secret; check the run, a failed one leaves old code live. Vercel does NOT deploy these. |
| DB schema | migrations in `supabase/migrations/` — **not all are applied to production**; check `docs/DATABASE_STATE.md` before assuming live schema matches the repo |
| Android APK | `npm run build && npx cap sync android`, then build in Android Studio |

Changing anything under `supabase/functions/` does nothing in production until that workflow run succeeds. Apply the migrations a release needs before merging it (`docs/DEPLOYMENT.md`).

## Conventions

- **Version bumps**: `src/version.ts` (`APP_VERSION`) is the source of truth and drives the PWA update toast; add a matching entry at the top of `docs/CHANGELOG.md`. `package.json` version and older docs lag behind — don't trust them for the current version. The `1.x` series ended at v1.57.0; numbering continues from **2.1.0** (owner's decision, 2026-09-07).
- **UI and visual design (all apps)**: `docs/DESIGN_SYSTEM.md` is the reference. Owner rules (12 Dec 2026): logo stays unchanged, no blue anywhere (info = jade), white canvas with neutral greys, colours from the logo, friendly mascot Pathy. §12 lists the 22 polish rules, §13 the mascot, illustrations and asset licences, §14 the button micro-interactions (global layer at the end of `styles.css`; use `<Button loading>` for busy states). `npm run lint` runs `scripts/check-design-polish.mjs`: blue hex values are blocked and older debt (old colour class names, emoji, text under 11px, raw `100vh`, heavy black shadows) may only shrink; lower `scripts/design-polish-baseline.json` with `--update` after paying debt down. Empty states use `EmptyState` from `components/ui`; money uses `formatIDR`.
- **Agent portal UI**: minimum requirements and the Beranda order live in `docs/design/AGENT_APP_STANDARD.md` — read it before changing `components/agent/` screens.
- **Docs live in `docs/`** — root-level `DATA_GATEWAY.md`, `DATABASE_STATE.md`, `DEPLOYMENT.md`, `HANDOVER.md` are stubs pointing there. Key references: `docs/ARCHITECTURE.md`, `docs/DATA_GATEWAY.md` (gateway action list), `docs/DATABASE_STATE.md` (live vs repo schema), `docs/AUTH_FLOW.md`. Update the relevant doc when changing what it describes.
- **`.memory/CONTEXT.md`** is printed by the SessionStart hook as session context — refresh it after significant sessions (current state, what was done, backlog).
- New gateway actions: add to the right `actions/*.ts` domain module, enforce role checks there, document in `docs/DATA_GATEWAY.md`, add its roles to `_shared/actionAccess.ts`, and remember to deploy.
- **Database columns**: `scripts/check-db-columns.mjs` (in `npm run lint` and CI) compares every `.from('sp_x')` read, write and filter with `supabase/schema/production-columns.json`. PostgREST rejects the whole request over one wrong name, and mocked tests do not notice. A new column needs a migration plus an entry in `supabase/schema/pending-columns.json`; refresh the snapshot after applying it (`docs/DATABASE_STATE.md`). Gateway tests should use `services/__tests__/helpers/fakeDb.ts`, which enforces the same snapshot.
- Supabase project ref: `uyjgeteelnswphyzkjwi`. The same project hosts another app's objects (`public.profiles`, `handle_new_user` trigger, `generate-daily-renungan`/`backup-daily` functions) — do not drop them; breaking the trigger breaks all signups.
- **Security rules (all changes)**: `docs/SECURITY_POLICY.md` §0 is the owner's standing rule set: check ownership of every id from the client (the gateway runs as service role, RLS does not help), filter response fields (`_shared/fieldFilter.ts`, `stripUserSecrets`) and only write allowlisted input fields, rate-limit and lock out login-like actions, never add tokens to localStorage, errors via `safeError`, secrets only in env/Supabase secrets and covered by `.gitignore`. A key that was ever committed counts as leaked: the owner rotates it.
- Secrets: client env is only `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` / optional `VITE_SENTRY_DSN`; Xendit and AI keys live in Supabase Vault/function secrets, never in code.
