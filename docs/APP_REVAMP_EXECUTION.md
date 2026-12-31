# SurePath App Revamp — Execution Brief & Master Prompt

> **Arsip, 31 Desember 2026.** Disimpan sebagai sejarah keputusan, jangan dipakai untuk pekerjaan baru. Yang berlaku: [`docs/DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) untuk desainnya, dan [`docs/CHANGELOG.md`](CHANGELOG.md) untuk riwayat rilisnya.

**Status:** IN PROGRESS — specification and implementation record
**Owner approval:** User-approved direction from prior SurePath UI/UX revamp discussions; portal scope widened to four portals on 2026-10-23 at the owner's request
**Last updated:** 2026-10-23
**Related specification:** [DESIGN_SYSTEM.md](./DESIGN_SYSTEM.md)
**Source-level audit:** [UI_UX_AUDIT_2026-10-13.md](./UI_UX_AUDIT_2026-10-13.md)
**Shared CSS pass:** [CROSS_PORTAL_VISUAL_MODERNIZATION.md](./CROSS_PORTAL_VISUAL_MODERNIZATION.md)

> **Important status note:** This document is the source of truth for the approved target and execution tracking. A design proposal, CSS foundation, preview deployment, or a successful HTTP response does **not** mean the full revamp is complete. Work merged so far on Agent Home, Wallet, CRM and Commission is incremental polish; it does not satisfy the complete redesign described here.

---

## 0. Portal scope

The revamp covers **four portals**, as recorded by the owner: Customer (*Nasabah*), Agent (*Mitra*), Operator, and the Admin CMS dashboard.

| Portal | Route | In scope | Notes |
|---|---|---|---|
| Customer (*Nasabah*) | `/custapp` | ✅ Yes | Mobile-first; the primary consumer surface |
| Agent (*Mitra*) | `/agapps` | ✅ Yes | Mobile-first; 40% of agents are mobile-only |
| Operator | `/operatorapp` | ✅ Yes | Work-queue surface; already fully card-based |
| Admin CMS | `/admin` | ✅ Yes | **Desktop-first**, data-dense, with a mobile drawer fallback |
| Insurer | `/insurerapp` | ⛔ Not in this programme | Inherits the shared foundation (S1–S4) only |
| B2B | `/b2bapp` | ⛔ Not in this programme | Inherits the shared foundation (S1–S4) only |
| Public marketing site | `/` | ⛔ Explicitly excluded | Unchanged; see the cross-portal CSS doc |

**Insurer and B2B are deliberately out of scope** for screen-level redesign, but they consume the same shared primitives, so foundation work (S1–S4) must not regress them. Any shared-primitive change is verified against all six portals.

**Mobile-first is not universal.** Customer, Agent and Operator are mobile-first. The Admin CMS is a desktop-first data tool — its target is legibility and density at desktop widths with a usable mobile drawer, not a phone-shaped dashboard. Do not force phone layout idioms onto the CMS.

---

## 1. Approved product and visual direction

Build a visibly new, cohesive SurePath app experience—not a cosmetic CSS-only pass.

- **Brand:** SurePath; retain approved logo and app icon assets. Do not replace them with generic symbols.
- **Visual language:** premium, modern, calm, enterprise-ready insurtech.
- **Palette:** dark forest green, emerald, restrained lime gradient; neutral white/soft-gray surfaces. Orange may only be used as a restrained secondary accent where it already belongs in the current design system.
- **Typography:** clear hierarchy using the existing supported font stack (Sora/Inter or equivalent already bundled). Avoid inconsistent weights and tiny labels.
- **Surfaces:** intentional spacing, consistent radius, clear card hierarchy, subtle shadows and restrained glass effects. Avoid excessive gradients, excessive glassmorphism, clutter, and decorative effects that reduce readability.
- **Navigation:** predictable, thumb-friendly mobile navigation with clear active state and no scroll-jump or unexpected return-to-top behavior.
- **Motion:** purposeful short transitions, meaningful loading/success feedback, tasteful animation only where it improves comprehension. Respect `prefers-reduced-motion`.
- **Responsive behavior:** design mobile-first for Customer, Agent and Operator, then tablet/desktop. The Admin CMS is designed desktop-first and verified down to mobile. No clipped cards, horizontal overflow, overlapping fixed navigation, or inaccessible forms on narrow phones.
- **Accessibility:** visible focus, semantic labels, readable contrast, keyboard access, and minimum 44×44px touch targets.
- **Operational surfaces (Operator, Admin):** work comes before decoration. Queue state, ownership, age/SLA, exceptions and reconciliation differences outrank vanity metrics. Destructive and financial actions require confirmation and carry audit context.

## 2. Master prompt for implementation

Use this prompt as the standing instruction for every implementation session and coding agent:

> You are the senior product designer and frontend engineer responsible for completing the approved SurePath App Revamp in the `roollaanndd/surepath` repository.
>
> Read `docs/DESIGN_SYSTEM.md` and `docs/APP_REVAMP_EXECUTION.md` before changing code. Audit the actual current implementation and compare it against the approved target. Implement the revamp screen-by-screen in real components; do not stop after adding global CSS, class names, a proposal, screenshots, or a checklist.
>
> Deliver a coherent, visibly upgraded product experience across the Customer App, Agent App, Operator portal and Admin CMS: home/dashboard, onboarding/auth where in scope, navigation, quote/purchase flows, client CRM, policies, claims, commissions/wallet, performance, work queues, verification and approval screens, configuration surfaces, notifications, profile, and relevant empty/loading/error states. Reuse shared components and approved brand assets. Make responsive behavior and interactions intentional. Customer, Agent and Operator are mobile-first; the Admin CMS is desktop-first with a verified mobile fallback.
>
> Preserve all existing business behavior: Supabase authentication and authorization, database schema/RLS, API contracts, premium and commission calculations, OJK rating rules, policy/claim/wallet/withdrawal transaction semantics, tiered withdrawal approval, payment flows, route behavior, and role permissions. Do not fake data or replace real functionality with static mockups. If a required behavior is broken or ambiguous, document it and isolate the fix rather than silently changing business rules.
>
> Shared primitives are consumed by all six portals, including Insurer and B2B which are out of scope for redesign. Any change to a shared primitive must be verified not to regress them.
>
> Work in small reviewable branches/PRs. For each screen, inspect the existing component and data flow first, implement the actual screen, run available lint/type/build/tests, inspect the Vercel preview, and test responsive layouts and key interactions. Fix failures before merge. Merge only when preview/build checks pass and the diff is safe. Verify the resulting production deployment and domain after merge.
>
> Maintain this execution document as work progresses. Update the screen checklist and log each PR, commit, deployment URL/status, tests run, known limitations, and verification evidence. Never mark an item complete based only on code being committed or a deployment returning HTTP 200. Never claim end-to-end or on-device PWA validation unless it was actually performed.
>
> **Definition of done:** the screen visibly matches the target direction, works at narrow/mobile and desktop widths, preserves its real data and business behavior, passes relevant checks, has a successful preview, is merged/deployed where approved, and has recorded verification evidence.

## 3. Screen-by-screen acceptance checklist

Mark an item **DONE** only after implementation and verification—not when it is merely planned or styled in a shared stylesheet.

### Shared foundation

- [ ] **S1 — Brand and design tokens:** verify actual logo/icon assets, color tokens, typography, spacing, surfaces, shadows, focus states, dark mode, and reduced motion. *(Partial, v2.6.10: dark mode now has a single owner, `components/shared/theme.ts`, and `components/ui/**` is hex-free and locked by an ESLint rule. The remaining ~1.008 hardcoded hex values outside that directory, the typography floor and the radius scale are open.)*
- [ ] **S2 — Shared UI primitives:** consistent buttons, inputs, badges, cards, skeletons, empty/error states, dialogs/bottom sheets, and status feedback. `components/ui/EmptyState.tsx` exists but is still unused — adopt it or remove it. *(Partial, v2.6.10: the duplicate `Button` and the unused `GlassCard` in `components/shared/UI.tsx` are gone, so `components/ui/` is the only primitive layer with a `Button`. Adoption across the 827 raw `<button>` elements has not started.)*
- [x] **S3a — Scroll position on in-portal navigation:** switching views returns the surface to the top in all six portals, honoring `prefers-reduced-motion`. Shared primitive `components/shared/scrollReset.ts`; 5 unit tests; shipped v2.6.9. *(See execution log 2026-10-23.)*
- [ ] **S3b — Remaining navigation behavior:** active states, safe-area padding, no content hidden behind fixed navigation, correct browser back/forward behavior, and no scroll reset during polling/realtime re-renders (the Admin sidebar case was fixed in PR #243 — the content area and the other portals still need the same check).
- [ ] **S4 — Responsive and accessibility pass:** narrow phone (320–380px), standard phone, tablet/desktop; keyboard focus, contrast, touch targets, reduced motion.

### Customer App (*Nasabah*)

- [ ] **C1 — Authentication/onboarding:** polished login/register/onboarding, clear validation and loading/error feedback; preserve auth behavior.
- [ ] **C2 — Home/dashboard:** clear protection/status summary, prioritized actions, policies/activity, purposeful visual hierarchy and animation.
- [ ] **C3 — Insurance product discovery:** coherent product cards, icons, coverage explanation, premium/eligibility clarity.
- [ ] **C4 — Quote/purchase wizard:** consistent stepper, form UX, review/confirmation, payment handoff and error recovery; calculations unchanged.
- [ ] **C5 — Policy wallet and details:** readable policy status, coverage, documents, renewal actions and transaction history.
- [ ] **C6 — Claims:** submit, upload, timeline/status, details and empty/error states; existing claim semantics preserved.
- [ ] **C7 — Protection score / activity:** modern, understandable score visualization and history; no misleading data or decorative generic people icons.
- [ ] **C8 — Profile, notifications and settings:** consistent screen structure, unread states and accessible controls.

### Agent App (*Mitra*)

- [ ] **A1 — Home/dashboard:** actionable KPI hierarchy, quick actions, recent clients/commissions, charts only where backed by real data.
- [ ] **A2 — Quote builder:** polished client/product/vehicle steps, validation, premium breakdown, review and sharing/purchase handoff.
- [ ] **A3 — Client CRM:** search/filter, client list/detail, add/edit/delete confirmation, policy association and clear empty/loading/error states.
- [ ] **A4 — Commission:** earned/pending/paid breakdown, trends and product filters with correct existing calculations. Show pending, approved and available-to-withdraw separately; never present unsettled amounts as withdrawable. "Total Withdrawn" is currently hardcoded to 0 and must be wired to real wallet data.
- [ ] **A5 — Wallet/withdrawal:** available balance, withdrawal history, bank account, confirmation/error states and approval semantics preserved.
- [ ] **A6 — Policies and order status:** clear status progression, details and next actions.
- [ ] **A7 — Claims:** understandable submission and status tracking, with existing data flow intact.
- [ ] **A8 — Performance/leaderboard:** legible charts and rank context based on actual values.
- [ ] **A9 — Notifications:** category filters, unread indicator, mark-read behavior and useful empty states.
- [ ] **A10 — Profile/network/renewals/endorsements:** consistent layout and working navigation/actions across these secondary screens.

### Operator portal

Nine components, ~2,600 lines, `components/operator/`. The portal is already **fully card-based (zero `<table>` elements)**, so it degrades well on narrow screens; the work here is hierarchy, queue clarity and state feedback rather than responsive rescue.

- [ ] **O1 — Sign-in (`OperatorLogin.tsx`):** polished sign-in with readable validation and loading/error feedback; authentication behavior unchanged.
- [ ] **O2 — Dashboard / work queue (`OperatorDashboard.tsx`):** one actionable queue with clear status, owner, age and next step ahead of any summary metric.
- [ ] **O3 — Orders queue (`OperatorOrders.tsx`, 594 lines — the largest surface):** status progression, filters/search usable on mobile, unsaved notes preserved when changing views, document previews minimized to what the task requires.
- [ ] **O4 — Claims (`OperatorClaims.tsx`):** triage clarity, decision vs. document-issuance states kept visually distinct, notes required where the workflow requires them.
- [ ] **O5 — Agent verification (`OperatorAgents.tsx`):** verification state, required documents, approve/reject with confirmation and audit context; PII minimized.
- [ ] **O6 — Withdrawals (`OperatorWithdrawals.tsx`):** money path — tiered approval semantics (<10jt L1, ≥10jt +L2, ≥25jt +L3) preserved exactly; approval actions visually distinct and confirmed.
- [ ] **O7 — Notifications and profile (`OperatorNotifications.tsx`, `OperatorProfile.tsx`):** unread state, useful empty states, consistent secondary-screen layout.

### Admin CMS dashboard

Twenty-six components, ~14,000 lines, `components/admin/`. **Desktop-first.** Tables are already wrapped for horizontal scrolling in most views (19 `<table>` vs 21 `overflow-x-auto`); verify the remainder rather than assuming.

- [ ] **D1 — Shell and navigation (`AdminPortal.tsx`):** sidebar grouping and active state, header, mobile drawer, and scroll behavior. Sidebar scroll preservation during polling landed in PR #243; content-area scroll reset on navigation landed in v2.6.9. Remaining: role-gated menu grouping and drawer behavior at narrow widths.
- [ ] **D2 — Dashboard KPIs:** the KPI row, Transaksi Overview and Online Users cards — readable hierarchy, honest empty/`—` states, and drill-through that lands on the right view.
- [ ] **D3 — Operational queues (`OpsConsoleView.tsx`):** aging/SLA, exceptions and ownership ahead of vanity metrics.
- [ ] **D4 — Finance (`FinancialAdmin.tsx`, payments, commission ledger, withdrawals):** reconciliation differences and payment/withdrawal exceptions surfaced first; tiered withdrawal approval and `FINANCE_ROLES` boundaries unchanged; audit context on every financial adjustment.
- [ ] **D5 — Users and agents (`AdminViews.tsx`, 9 tables):** list density, search/filter, agent agreement state, and confirmation on destructive actions.
- [ ] **D6 — Analytics (`AnalyticsDashboard`):** legible charts with honest denominators — Claims Ratio stays `N/A` until a validated premium denominator exists. Also a performance item: this view is a ~395 kB chunk (113 kB gzipped).
- [ ] **D7 — Configuration surfaces (`OjkRateAdmin`, `VehiclePricelistAdmin`, `InsurerAdmin`, `TierPromoConfigAdmin`, `WebsiteEditorAdmin`, `PortalIconManager`):** consistent form/table patterns, validation, and save/error feedback. Rate and pricelist edits change money — confirmation and audit trail required.
- [ ] **D8 — Oversight surfaces (`SecurityDashboard`, `ActivityLogView`, `PathyTranscriptsView`, `B2BAdminView`):** load-failure and retry states (the security dashboard gained these in v2.6.6 — the rest need the same treatment), readable log density, and PII minimization in transcripts.

## 4. Engineering and safety guardrails

1. **No CSS-only completion.** Each checklist item requires component-level implementation where needed.
2. **No regression to business logic.** Keep visual changes isolated; if behavior changes are necessary, separate them into a reviewed change with explicit tests.
3. **No fake completion evidence.** A READY deployment proves deployment readiness, not that all screens or user journeys work.
4. **No broad global selectors without scope.** Prefer component-root classes and shared tokens; avoid regressions across Customer, Agent, Operator, Insurer, B2B and Admin portals.
5. **No hidden scroll bugs.** Check long pages, sticky headers, menus, modals, bottom sheets, and scroll position after state updates/navigation. Navigation *should* return to top; polling and realtime re-renders *must not* move the user.
6. **No generic icon substitutions.** Reuse approved SurePath iconography/assets; create consistent custom assets where necessary.
7. **No merge without checks.** Preview/build and available CI must pass; inspect the diff and check for conflicts first.
8. **PWA/device validation is separate.** Test install/update behavior on a real supported device before claiming the installed app is updated. A browser deployment alone is not proof.
9. **Hiding a menu item is not a security boundary.** Role-gated navigation is a usability affordance; server-side authorization in the data-gateway remains authoritative. Never move an authorization decision into the client as part of a visual change.
10. **Shared primitives are cross-portal.** A change under `components/shared/`, `components/ui/` or `src/styles/` touches Insurer and B2B too, which are out of redesign scope — verify them before merging.

## 5. Current implementation record (2026-10-23)

This record intentionally distinguishes incremental work from the full target.

| Item | Current evidence | Status |
|---|---|---|
| Design-system target | Existing `docs/DESIGN_SYSTEM.md` contains the broad UI/UX specification and roadmap for Customer and Agent only; Operator and Admin have no screen-level spec yet | SPEC PARTIAL — Operator/Admin spec is this document's §3 |
| Shared Agent visual foundation | PR #248 merged; scoped premium styling added | PARTIAL |
| Agent Home | PR #249 merged; root/section classes and home-specific responsive polish | PARTIAL — not a complete dashboard redesign |
| Agent Wallet | PR #250 merged as commit `ef6242827dfa82d18eea7b162e726b4d2dd75bf8`; production deployment ID `dpl_5S85RVCn3LpQUeS5Z8WEvWcmEkfF` observed READY with `myinsurepath.com` alias | DEPLOYED — limited visual polish only |
| Agent CRM + Commission | PR #251 merged 2026-10-23 as squash commit `32989632997cb919f5986781c4551a4cb7c2f738`; all 9 checks passed on head `0a188ff`. Diff was 2 class-name additions plus 38 CSS lines | MERGED — limited visual polish only, not an A3/A4 redesign |
| Cross-portal scroll reset (S3a) | `components/shared/scrollReset.ts` + 6 portal call sites; 5 unit tests; v2.6.9 | **DONE** — see execution log |
| Customer App full redesign | No completion evidence recorded in this workstream | NOT VERIFIED / NOT COMPLETE |
| Agent Quote Builder, policies/order status, claims, performance, notifications, profile, network, renewals, endorsements | Full component-level revamp and end-to-end verification not yet recorded | NOT VERIFIED / NOT COMPLETE |
| Operator portal redesign | Source-level audit done (card-based, 0 tables, error handling present in 7/9 files). No redesign work started | NOT STARTED |
| Admin CMS redesign | Source-level audit done. Reliability fixes landed in v2.6.5/v2.6.6 (analytics accuracy, security dashboard load errors) and PR #243 (sidebar scroll). No redesign work started | NOT STARTED |
| Admin scroll-to-top issue | **Root-caused and split in two.** (a) Sidebar scroll resetting during polling: an inline `ref` callback was recreated every render, so React detached and re-attached it and re-applied `scrollTop` — fixed in PR #243 via `useCallback`. (b) Content area never returning to top on navigation: fixed in v2.6.9. Neither was resolved by Agent styling | FIXED IN CODE — browser confirmation of the owner's original report still outstanding |
| PWA installed-app update on physical device | No on-device test evidence recorded | NOT VERIFIED |

**PR references**
- [PR #248 — Agent visual foundation](https://github.com/roollaanndd/surepath/pull/248)
- [PR #249 — Agent Home polish](https://github.com/roollaanndd/surepath/pull/249)
- [PR #250 — Agent Wallet polish](https://github.com/roollaanndd/surepath/pull/250)
- [PR #251 — Agent CRM and Commission polish](https://github.com/roollaanndd/surepath/pull/251)

## 6. Execution log

Append a new entry after each meaningful implementation/verification milestone.

### 2026-11-11 (v2.8.6) — B2B: login premium + portal jujur soal kegagalan data

- **Latar:** PR #371 (akun B2B buatan admin, sandi manual, UX portal, login
  premium — branch berbasis v2.7.55) tidak bisa di-merge: main maju ke
  v2.8.5 lewat 9 commit lain, fitur akun/sandi manual sudah masuk lewat jalur
  berbeda (`admin_create_b2b_user`, `AddUserWizard`) dan portal B2B sudah
  didesain ulang total (v2.8.3, B2BHome diganti B2BDashboard). PR ditutup
  sebagai draft; dua bagian yang masih relevan di-port ke branch baru dari
  main (keputusan pemilik).
- **Login premium:** split desktop — panel brand hijau bertema buku besar
  (motif garis ledger + tiga nilai produk) di kiri, kartu kaca di kanan; saat
  sukses panel hijau menyapu layar kiri→kanan ("Selamat datang kembali" +
  progress bar) sebelum portal termuat di bawahnya. Hormat
  prefers-reduced-motion. Logika auth main dipertahankan utuh termasuk
  pengecualian MASTER_ADMIN mode pantau (v2.8.1).
- **Kejujuran error:** lima layanan B2B (`getB2BSubmissions`,
  `getAllB2BSubmissions`, `getB2BQuotes`, `getAllB2BQuotes`,
  `getB2BBulkBatches`) melempar alih-alih menelan jadi `[]`; B2BPortal +
  B2BDashboard dapat banner amber + Coba lagi; B2BQuotes & B2BBulkBatches
  dapat try/catch + panel error (menyamai pola B2BSubmissions yang sudah ada;
  catch-nya dulu tidak pernah terpicu karena layanan menelan). B2BAdminView
  sudah punya catch sendiri — aman.
- **Uji:** eslint file terubah 0 error; vitest `services/__tests__/` penuh —
  51 file lolos, 3 gagal = pre-existing (theme/pwaInstall/
  onboardingIllustrations), bukan regresi. Versi 2.8.6, versionCode 63.

### 2026-11-05 (v2.7.55) — Portal Mitra: ikon Beranda, STNK setara Nasabah, rentang harga, diskon step 4, handoff & approval manual

- **Direktif pemilik (6 poin):** ikon "Klien"/"Profil" diperbagus; UI AI STNK
  extract disamakan dengan app nasabah (upload → AI extract → isi step
  berikutnya); rentang harga mobil rekomendasi muncul; kolom diskon muncul &
  dihitung di step 4; data STNK/nasabah/kendaraan mengalir ke Pembelian tanpa
  diisi ulang; foto yang gagal dianalisa AI masuk approval manual admin dengan
  notifikasi.
- **Fakta riset yang mengikat:** tile `clients`/`profile` tanpa gambar Brand
  jatuh ke art generik "people" yang sama (PathyNavIcon → fallback); agent
  memakai `STNKAutoExtract` + `extractSTNKAndRecommend` yang ternyata stub —
  hanya mengirim 100 karakter pertama dataURL dan mengarang harga, sementara
  nasabah memakai `StnkScanCard` + `extractStnkOcr` sungguhan; nasabah
  menampilkan rentang pasar ±5% (`StepVehicle` line 42-47) yang tidak ada di
  agent; input diskon dulu di atas step 2; wizard underwriting sudah menerima
  `initialQuote` tapi plat/rangka/mesin/warna tidak ikut; `canProceedStep5`
  menuntut `aiResult !== null` sehingga analisa gagal = mitra terblokir, dan
  antrean approval manual admin (`PolicyOrdersAdmin`, status SUBMITTED) sudah
  ada namun tidak terjangkau dari kasus itu.
- **Ikon:** `SpClientsIcon` + `SpProfileIcon` digambar sendiri (palet brand
  lime/oranye/hijau) dan didaftarkan di `BRAND_ICON_BY_ID` — bukan ikon
  eksternal, demi sistem ikon unified.
- **STNK:** stub dihapus total (komponen + fungsi + tipe + import
  `VEHICLE_CATEGORIES`; `INSURERS` tetap dipakai). Agent kini memakai
  `StnkCaptureCard`/`StnkOcrNotice` + `extractStnkOcr`, brand/model dicocokkan
  ke database kendaraan, harga dari `getMarketValueForYear`/`...ForMotoYear`.
- **Handoff & approval manual:** `initialQuote` dibawa plate/chassis/engine/
  color; kartu STNK wizard jadi chip "sudah terisi dari Penawaran" + pindai
  ulang; `aiUnavailable` (foto ≥1, tanpa hasil AI) membuka jalur "Lanjut
  (Persetujuan Manual)" dengan marker `PHOTO_ANALYSIS_UNAVAILABLE` di
  `vehicle_details`, gate pembayaran memakai `needsManualReview`, notifikasi
  menyebut alasan persetujuan manual.
- **Uji:** `agentHomeStnkDisc.test.ts` merah dulu (5/7 gagal) → hijau 12/12
  setelah implementasi; eslint file terubah 0 error (2 warning pre-existing).

### 2026-11-04 (v2.7.49) — Pathy Gelombang 1: mood, suara hands-free, kartu kaya

- **Direktif pemilik:** "lets enhance pathy capabilities, make her more rich".
  Riset penuh menghasilkan 8 celah dalam 3 gelombang; pemilik menyetujui
  **Gelombang 1** (wujud + suara + kartu — semua client-side, tanpa deploy
  edge). Gelombang 2 (memori jangka panjang + upgrade model) dan Gelombang 3
  (vision, proaktif, analitik transkrip) menunggu giliran.
- **Fakta riset yang mengikat:** PathyFace sudah ada (bob/wave/blink); TTS
  sudah membacakan jawaban saat toggle aktif; dikte punya dua mode (tap &
  hold); `pathy-agent` TIDAK bisa melihat gambar (desain sengaja) — jadi
  "wujud" berarti ekspresi, bukan maskot baru, dan "suara" berarti loop
  percakapan, bukan TTS baru.
- **Mood:** `PathyMood = idle|listening|thinking|speaking`; animasi via kelas
  di stylesheet ter-inject (bukan inline) supaya `prefers-reduced-motion`
  bisa mematikan; status header ikut berubah teks.
- **Loop suara:** `speakAnswer(text, lang, onEnd?)` dengan token generasi —
  utterance lama yang di-cancel tidak boleh memicu `onEnd`. Mic dibuka ulang
  450ms setelah jawaban (atau setelah TTS selesai); gagal/tangkapan senyap =
  loop mati dengan pesan, bukan mic yang berputar terus.
- **Kartu:** tracker tahap klaim hanya untuk jalur linier; REJECTED/CLOSED
  sengaja tanpa bar progres (bar progres akan membohongi).
- **Uji:** `pathyWave1.test.ts` merah dulu (10 assertion) → hijau; vitest
  penuh 551 pass; 32 gagal di 3 file terverifikasi pre-existing di
  origin/main via stash (bukan regresi rilis ini). eslint file terubah bersih.

### 2026-11-04 (v2.7.48) — Motion premium agent + Profil Saya selaras + kanvas bergambar + fix regresi dark

- **Direktif pemilik:** "buatkan clicking animation, smooth motion transition
  and other to make the apps feels premium. fix the my profile ui on the
  agent app to be align with the current app theme. and also add some
  illustrative on the agent app background so its not plain."
- **Regresi ditemukan lebih dulu:** riset awal menemukan v2.7.47 menghapus
  blok koreksi dark-mode shared + dark twin agent (korban surgery admin-a
  yang sama dengan skin operator). Dipulihkan; guard `portalDarkGuard.test.ts`
  mengunci keluarga rule lintas-portal di level sumber.
- **Motion:** press feedback seragam agent-scoped (scale .97, 90ms turun /
  200ms pegas), stagger shared di grid Profil; reduced-motion aman. Sengaja
  TIDAK global ke 6 portal — menunggu verifikasi visual per portal.
- **Profil Saya:** hero navy `#0B1120` → band hijau korporat + adegan
  `SuperAppBackdrop` (komponen yang sama dengan Beranda, ikut jam); chip
  amber/rose mentah → token `ds-*-lt` yang punya dark twin.
- **Kanvas:** tile Topography re-tint (emerald 4% light, putih 3% dark) di
  atas ambient mint, attachment fixed.
- **Uji:** guard baru 2 file (portalDarkGuard, agentPremiumPolish) — merah
  dulu 8 assertion, hijau setelah implementasi; vitest fokus 42/42; eslint
  file terubah bersih (1 warning pre-existing di AgentPortal:218).

### 2026-11-04 (v2.7.47) — Konvergensi CSS admin-a + wiring class + skin operator dipulihkan

- **Melanjutkan WIP parkir** di `redesign/uiux-all-apps` (surgery
  `portal-modernization.css` 1950 → ~1100 baris): lima pass override admin
  2026-10 digulung jadi satu blok `sp-admin-root` mengikuti mockup admin-a.
- **Audit rule-level** (bukan cuma class-level) menemukan kebocoran yang
  luput: kanvas ambient gabungan agent+operator dan 32 rule skin operator
  ikut terhapus. Dipulihkan verbatim dari main; 6 class mati + duplikat
  utility Tailwind sengaja tidak dikembalikan (orphan check post-op bersih).
- **Wiring:** section admin-a menarget `.sp-admin-root` yang belum pernah
  dirender komponen — ditambahkan ke root AdminPortal + kedua aside sidebar
  (`sp-admin-sidebar`) + tombol logout sidebar (`sp-admin-logout`); 4
  penambahan className, nol perubahan perilaku.
- **Uji:** vitest fokus 85/85 (adminThemeMode, roleEntries, emptyStatePalette,
  brandIconPalette), eslint `AdminPortal.tsx` bersih; verifikasi statis brace
  273/273, darkHints 32, orphan check nol class kustom hidup.

### 2026-10-30 (v2.7.17) — Admin light-first theme (design.md §4 execution)

- **Direktif pemilik:** "kerjakan yg bisa dan baik untuk dikerjakan… rencanakan
  dan eksekusikan dengan baik". Scope riset penuh → eksekusi terbatas:
  **tema admin** (bagian §4 yang belum dieksekusi), bukan redesign penuh
  (layout & komponen admin sudah converge ke mockup via pass #317–#328).
- **Core:** `components/admin/themeMode.ts` dihapus; AdminPortal light-only
  (paksa light saat CMS terpasang, pulihkan `sp_dark_mode` saat keluar, tak
  pernah menulis key shared); kontrol tema dihapus dari header, command
  palette, Pengaturan, WorkspaceShell dan 7 workspace dashboard.
- **CSS:** semua admin dark twins dibedah dari `portal-modernization.css`
  (8 spot, termasuk blok `redesign v2 — dark twin` & `premium refresh` twin);
  scan post-op = 0 selector dark-activated admin; twin agent/operator
  dipertahankan sesuai tabel permukaan §4.
- **Uji:** `adminThemeMode.test.ts` diganti guard anti-drift light-only
  (spesifikasi sah berganti — bukan pengecilan); tsc ✓, eslint ✓ (0 error),
  vitest 444/444 ✓, check:functions ✓, check:android ✓ (2.7.17/vC 49).

### 2026-10-30 (v2.7.16) — P1 security batch (audit 2026-10-28) + guideline root + merge main #327–#328

- **Direktif pemilik:** "ok push merge and deploy" (perbaikan P1 sudah
  di-approve sebelumnya).
- **Merge dulu:** main maju ke `ef7bcec` (document registry #327) + `b0a6bdb`
  (enforcement spesifikasi UI Admin #328 — lantai 11px, tema, kontras).
  Konflik nol; APP_VERSION main = 2.7.15 → bump rilis ke 2.7.16.
- **P1-A:** guard filter injection `.or()` di
  `supabase/functions/data-gateway/actions/orders.ts` — `coverage_type`
  disanitasi via `_shared/sanitize.ts` (`sanitizeOrValue` wrapper memakai
  `sanitizeFilterValue`; payload kotor ditolak 400); 3 situs interpolasi
  `orCoverage` aman; regression test
  `services/__tests__/postgrestSanitize.test.ts`. Cek silang daftar audit:
  6 situs `.or()` lain sudah bersih sejak FIX v2.6.18, situs pathy punya guard
  nomor order sendiri.
- **P1-B:** satu gate `requireAdminSecret` pada 5 endpoint internal `server.ts`
  — fail-closed 503 tanpa `SERVER_ADMIN_TOKEN`, 401 salah token (SHA-256
  `timingSafeEqual`), rate limit 10/menit di `aistudio-test`.
- **P1-C:** `vercel.json` → `camera=(self)` (paritas server.ts; kamera tidak
  lagi terblokir di produksi Vercel).
- **CSP / payments:** esm.sh + prod.spline.design dibuang dari CSP;
  simulator pembayaran di-404-kan di produksi kecuali env guard; stub
  `/api/payments/webhook` menjawab 404 korektif.
- **Guideline:** `product.md` (306 baris) + `design.md` root dibuat dari kode
  riil (validasi artefak + re-scan debt), DIDAFTARKAN di `docs/DOCS_INDEX.md`;
  mockup `design-proposals/2026-10-admin-agent/` ikut di-commit; eslint.config
  meng-ignore design-proposals.
- **Checks:** check:functions ✓; tsc 0; ESLint 0 error / 28 warning (baseline);
  vitest **446/446** (38 file); build+PWA ✓; Android selaras (2.7.16,
  versionCode 48). Vitest run paralel pertama gagal spawn worker (flake
  lingkungan Windows/OneDrive) — run ulang serial hijau.

### 2026-10-28 (v2.7.13) — merge main (admin redesign #322–#326) + dark-mode collapse fixed

- **Owner report:** night mode "error dan berantakan" — hanya bagian tertentu
  berubah hitam, teks/kontras admin tidak terlihat; push AND merge ke main.
- **merge first:** main had moved (admin redesign #322–#326 incl. new
  dashboard #325 and admin auto-dark #326). Merged origin/main into the
  branch (commit `702dc61`), resolving 4 conflicts: App.tsx (kept branch
  route-split; main's App-level fixes auto-merged), AdminPortal.tsx (took
  main's redesign, re-applied branch role-workspace routing, wired to
  `isDarkNow`/`ADMIN_THEME_KEY`), server.ts (kept branch CSP), PDF test
  (both sides raised the same 20s timeout).
- **Dark-mode root causes (post-merge audit):**
  1. `.sp-modern-app.dark` atmosphere twin was DEAD (`dark` lives on `html`)
     → customer/B2B/insurer canvases stayed white → replaced with
     `html.dark .sp-modern-app`.
  2. The admin "redesign v2" pass forced LIGHT variables + `#fff` card
     backgrounds `!important` with no `.dark` guard, feeding white text into
     white surfaces → added a complete dark twin for every rule in the pass.
  3. Bottom nav was a white glass pill for ALL themes → added a dark twin.
- **Already fixed by the merge:** sp-emerald chips (blocking agent dark
  screens), SketchPngLibrary dark gradient, operator dark pass.
- **Checks:** tsc 0; ESLint 0 errors (33 pre-existing warnings); vitest
  410/410 (35 files, +main suites); Playwright 75 passed / 1 flaky-pass /
  15 skipped / 0 failed; build + PWA ✓ 26 routes; Android aligned
  (2.7.13, versionCode 46). `npm audit`: 4 low severity in dev-build chain
  (workbox/vite-plugin-pwa) — accepted, dev-only, not shipped.
- **Dependency note:** `@google/genai` (main's Gemini AI Studio integration)
  needed a fresh `npm install` and a new Playwright browser binary
  (playwright bumped by main) before e2e could run.

### 2026-10-28 (v2.7.12) — tier apps ⚖ admin + diagnosis of the photo audit error

- **Scope (two reports from the owner):** tier count mismatch (apps 3 vs admin
  2) and non-functioning photo audit on the car purchase wizard.
- **Tier root cause:** both surfaces read the same `get_tier_definitions`
  action — the count differs because the admin Agents summary filters out the
  default tier (`AdminViews.tsx` `.filter(tier => !is_default)`) while
  `AgentLeaderboard.tsx` (Syarat Tier) and `AgentNetwork.tsx` (Cara Kerja)
  iterated the full active list including *Standard*. Apps now apply the same
  rule (default tier hidden) → both sides show exactly *Mitra Bintang ⭐ +
  Mitra Elite 💎*. Own-tier detection still uses the full list.
- **Photo audit verdict after re-audit:** the survey chain is sound as of
  v2.6.1/v2.6.2 (800px/768px compression, session-token auth instead of the
  v2.1.0 anon-key bug, `openai/gpt-4o` whitelisted, fail-open per-photo
  validation). The real defect was **error masking**: any failure rendered as
  the generic PESAN_OFFLINE, so the owner could not tell a dead network from
  an expired session from a full hourly AI quota from a missing server key.
  `mapAiError()` now maps known causes to actionable Indonesian messages;
  unknown ones stay PESAN_OFFLINE. Technical cause remains in the Pathy
  transcript + console (the 22 Oct guard stands).
- **Ops note:** `.env.development` is still a placeholder project — testing
  the wizard locally against the placeholder URL will always fail; use a real
  project in `.env.development.local` or the APK. If the owner's earlier
  failure was on production and it repeats, the new message will now name the
  cause directly (probably the 200/hour AI cap or an expired session).
- **Checks:** tsc 0; ESLint 0 errors; vitest 383/383; Playwright agent suite
  6/6 (mocks reshaped to real `sp_agent_tiers` rows incl. `get_leaderboard`);
  build+PWA ✓; Android aligned (2.7.12, versionCode 45).

### 2026-10-28 (v2.7.11) — Upgrade Pathy AI: 3 ketukan, suara, briefing, OCR foto dibereskan

- **Scope (owner: "upgrade pathy ai" → semuanya, simple & rapih, OCR/foto
  klaim harus jalan baik):** `components/shared/PathyChat.tsx`
  (greet card per peran + kutipan-3-ketukan + resume sesi + lima kartu lokal
  baru), `services/website.ts` (`PathyCard` +5 tipe lokal; **jalur proxy tidak
  lagi membuang dokumen**), `services/speech.ts` (TTS output `speakAnswer`/
  `stopSpeaking`, default MATI), `services/ktpOcr.ts` (kompres 1400px — bug
  foto 12MB utuh), `components/ClaimManager.tsx` (guard 12 MB + kompres
  kuitansi 1200px), `supabase/functions/pathy-agent/index.ts` (nada klaim),
  `tests/agentApp.spec.ts` (2 uji Pathy + APP_VERSION 2.5.19 → 2.7.11 +
  `get_leaderboard` mock). Bump 2.7.10 → 2.7.11 (versionCode 44).
- **Audit foto first (permintaan owner):** Pathy TIDAK pernah mengirim gambar
  ke server — OCR perangkat, hanya field-map yang lewat (aman, ditegaskan di
  `common.ts`). Yang perlu dibereskan: (1) KTP tidak dipampatkan sama
  sekali → WebView/edge permission sessak; (2) `pathy-agent-proxy` menjatuhkan
  `documents` → Pathy menjawab buta-konteks walau OCR sukses; (3) guard ukuran
  foto klaim tidak ada; (4) kuitansi kesehatan menampung data-URL resolusi
  penuh di baris klaim. Keempatnya dibetulkan pada batch ini.
- **Keputusan owner (§6 plan):** TTS default MATI (user menyalakan sendiri);
  "Bagikan ke WA" memakai KEDUA jalur (sheet OS Web Share + link wa.me).
- **P0/P1/P2/P3/P4:** greet card mitra/nasabah (3 ketukan), kutipan
  produk→foto STNK→opsi→PDF (alat yang sudah ada, Rp 0), resume sesi lokal,
  briefing pagi deterministik (`get_my_orders`+`get_leaderboard`, tanpa model,
  tanpa tabel uang), TTS + mic tekan-tahan, sapaan renewal ≤14 hari, nada
  klaim berlangkah-berikutnya, perayaan pop kecil kutipan jadi. Tur mitra baru
  dipadatkan jadi greet card itu sendiri; dashboard pemakaian (plan P4-6)
  **belum dieksploitasi** — butuh log pemakaian alat di server, jadi jujur
  dipindah ke iterasi berikut, bukan diam-diam dilewatkan.
- **Checks:** tsc 0 error; ESLint 0 error; vitest **383/383**; Playwright
  **76 pass / 15 skip / 0 fail** (baru: greets/briefing pulse test + alur
  3 ketukan test); build+PWA ✓; fixture APP_VERSION test dimutakhirkan.
- **Version:** v2.7.11 di `src/version.ts`, `package.json`+lock, Android
  (versionCode 44, versionName 2.7.11), README; changelog v2.7.11 ditambahkan
  di atas.

### 2026-10-28 (later) — tier mewarnai kartu mitra, ikon premium, kosakata, Admin CMS gelap konsisten (v2.7.10)

- **Scope:** `components/agent/AgentPartnerCard.tsx` (BARU — kartu diekstrak
  dari Beranda + modul palet tier), `components/agent/AgentHome.tsx` (kartu
  dipindah keluar, hero memakai gradien tier, ikon duotone, kosakata,
  label leaderboard soft-hyphen), `components/agent/AgentProfile.tsx`
  (kartu dipasang + mikro-stat penawaran aktif), `components/agent/
  AgentPortal.tsx` (profil kini di-oper `onNavigate`), `components/admin/
  AdminPortal.tsx` (kelas `sp-modern-app` ganda di sidebar dihapus),
  `components/admin/workspaces/command/CommandDashboard.tsx` (3 item tanpa
  ikon → crash), `components/admin/AIAdminView.tsx`,
  `components/admin/CommissionLedger.tsx`, `components/admin/AdminLogin.tsx`
  (permukaan terang keras → token ds / translusen). Bump 2.7.9 → 2.7.10
  (versionCode 43).
- **Logika tier (permintaan owner: warna kartu jadi pembeda tier):** tier
  adalah baris bebas di `sp_agent_tiers` (kode free-form + kolom `color`).
  `resolveTierPalette()` memetakan: `is_default` → STANDARD grafit (abu-abu
  metalik); kata kunci kode GOLD/EMERALD → tampilan jade+emas v2.7.9
  (template); SILVER → perak; PLATINUM/ICE → biru es; DIAMOND → navy/sian;
  BRONZE/COPPER → tembaga; tanpa kata kunci tapi punya `color` (bukan
  `#6b7280`) → grafit dengan warna tier sebagai aksen ring/glow/chip. Hero
  Beranda memakai gradien band palet yang sama, jadi hero selalu pas dengan
  kartu — permintaan eksplisit owner.
- **Bug produksi yang ditemukan sambil verifikasi (bukan bagian permintaan
  awal):** (1) `CommandDashboard` crash "Element type is invalid … got
  undefined" karena tiga entri "Aksi Kritis" tanpa properti `icon` — admin
  MASTER melihat error boundary alih-alih dashboard; (2) wrapper
  `SidebarContent` di AdminPortal membawa `sp-modern-app` ganda yang
  melukis gradien terang di atas aside gelap — inilah "sebagian gelap
  sebagian putih" yang dilaporkan owner. Keduanya diperbaiki dan diverifikasi
  visual.
- **Verifikasi visual:** skrip sementara (dihapus) dengan mock e2e penuh;
  tambahan mock: `get_my_profile` per-peran (refresh profil latar mandi
  `role` admin) dan tier berkode `code`/`is_default` agar palet GOLD
  terujung. Potret: home 390 px GOLD eks-satu, beranda tanpa kartu; profil
  menampilkan kartu + CTA "Buka dompet" + nav Bisnis/Penghasilan; admin
  dashboard/AI/ledger 1366 px serba gelap, `NO CONSOLE ERRORS`.
- **Checks:** tsc 0 error; ESLint tanpa warning baru; vitest **383/383**;
  `vite build` + PWA ✓; Playwright E2E **74 passed / 15 skipped /
  0 failed**; detector mekanis impeccable (`detect --json`) 0 failure /
  0 advisory di `components/agent` dan `components/admin`.
- **Version:** v2.7.10 di `src/version.ts`, `package.json` (+lock,
  diverifikasi `node`, tak ada dependensi yang ikut berganti) dan Android
  (`versionCode` 43, `versionName` 2.7.10); changelog v2.7.10 ditambahkan.

### 2026-10-28 (later) — Beranda apps mitra dirancang ulang mengikuti pola "saturated brand hero" (v2.7.9)

- **Scope:** `components/agent/AgentHome.tsx` (dítulis ulang, ±400 baris), `tests/agentApp.spec.ts` (3 perubahan klik + budget), bump versi 2.7.8 → 2.7.9 (versionCode 42). Tidak ada layar/tool yang ditambah atau dihapus — hanya pola layout Beranda.
- **Why the owner's mock translates, not copies.** Mock aplikasi pesan berbahasa Indonesia (band kuning jenuh + kartu "Mail VIP" gelap + dua grid). Padanannya: band = `ds-green` dengan tinta `ds-on-green` (pasangan token yang sudah ada); kartu gelap = kartu uang mitra yang sebenarnya (komisi berjalan + ring target + mikro-stat + CTA "Buka dompet") karena SurePath **tidak punya paywall** — posisi "premium" harus diperjuangkan dengan data uang nyata, bukan upsell palsu; dua grid = "Fitur Mitra" (8 destinasi portal nyata) dan "Lainnya" (Dompet/Komisi/Pathy/Profil, Pathy via `PATHY_OPEN_EVENT` yang sudah ada). Ikon bulat hero memakai lingkaran putih dengan ikon duotone `sp-emerald`.
- **Kejadian pin investigate yang layak dicatat:** setelah redesign, uji e2e "kelima tab berpindah" merah 4/5 run dengan dua gejala berbeda (screenshot timeout, lalu 2 `console.error` dari AgentWallet). Root cause RAJA-NYA bukan widget: e2e mengklik `getByText('Dompet').first()` — home baru sah-sah punya tile berlabel 'Dompet' (grid Lainnya) yang mendahului tab bar di DOM → uji membuka AgentWallet via tile → `supabase.auth.getUser()` dijawab mock `{user:null,session:null}` → console.error ×2 (StrictMode) → assertion. Pada home lama teks 'Dompet' tak ada, dan tab bar 'Dompet' ber-id `commission` (buka AgentCommission, bukan wallet), makanya lama selalu hijau. **Fix di harness, bukan di produk:** klik tab dipatok ke `getByRole('navigation', { name: 'Navigasi utama' })`, niat uji jadi persis ("pindah via tab bar"), dan home bebas punya label apa pun. Budget `setTimeout(90 s)` menutup flap screenshot kedua (dev-server dingin mengubah-ubah chunk lazy; budget default 30 s tipis).
- **Keandalan sebagai bukti:** di balik 2 kali run home-lama 3× hijau; home-baru 4× merah — dan setelah fix harness, home-baru hijau beruntun (2× run tunggal + full suite).
- **Verifikasi visual 390 px** dengan mock penuh milik e2e (skrip sementara, dihapus): viewport & fullpage — hero band, ikon bulat, kartu gelap menjembatani, dua grid, GWP/konversi, pelatih Pathy, komisi terbaru, tab bar — semuanya sesuai pola; label 'Perpanjangan' satu-satunya yang melipat 2 baris, diganti 'Renewals' (kosakata yang sudah dipakai copy RenewalManager) di tile hero + grid.
- **Checks:** tsc 0 error; ESLint 0 error; vitest **383/383**; `vite build` + PWA precache ✓; Playwright E2E **74 passed / 15 skipped / 0 failed**; detector mekanis impeccable (`detect --json`) di AgentHome: kosong.
- **Version:** v2.7.9 di `src/version.ts`, `package.json` (+lock) dan Android (`versionCode` 42, `versionName` 2.7.9); changelog v2.7.9 ditambahkan.

### 2026-10-28 — Route split: App.tsx hands its render tree to src/app/routes/, behavior byte-preserved

- **Scope:** `App.tsx` (slimmed ~790 → ~515 lines), 8 filled route modules (`src/app/routes/{auth,admin,operator,marketing,agent,b2b,customer,public}.tsx`), `src/app/routes/index.tsx` (new dispatcher), `src/app/routeHelpers.ts` (new `AppRouteProps`), 2 test files, 3 build scripts, version 2.7.7 → 2.7.8.
- **What was split, and what deliberately was not.** Only the pathname → screen mapping moved. Every pre-emptive global state (splash, oauthLoading, pendingRoleUser, entryUser, the T&C modal) stayed in App.tsx because they depend on App state, not on the route. Route modules are hook-free pure functions that either claim the current `pathname` (return JSX) or decline (return null); the dispatcher invokes them serially and preserves the original if-chain order exactly, invariants documented in a comment block at the top of `index.tsx`.
- **The odd-looking gates were preserved on purpose, not "fixed":** recovery (`?reset=1`) still beats every standalone page; a signed-in ADMIN still lands in the CMS on any pathname and never reaches the app selector; B2B at `/operatorapp` still sees OperatorLogin; an OPERATOR visiting `/agapps` still sees the customer portal; `/financing` still unlisted-but-alive and still receives the persistent language setter via the new optional `persistLang` prop (every other public page gets the raw `setLang`).
- **`routeHelpers.rolePath` remains deliberately unwired.** The dispatcher receives App.tsx's tested `rolePath` via `resolvePortalPath`. The helper variant reads `default_app/active_app` before `allowed_apps` and was never reviewed for production routing — wiring it silently is exactly the shape of mistake that produced the v1.57.0 "everyone becomes customer" bug.
- **One test followed the architecture instead of fighting it.** `financingUnlisted.test.ts` (the guard for the owner's "unlisted but alive" financing decision) read `App.tsx` source; it now reads `routes/public.tsx` and additionally asserts the dispatcher actually wires `PublicRoutes` in. Intent unchanged, coverage strengthened (+1 test → vitest 383).
- **`pathyQuotationPdf.test.ts` PDF timeout hardened 5 s → 20 s.** Failed twice during combined lint+vitest runs on Oct 28 (jsdom canvas rasterizing under full parallel load), always green isolated (306 ms) and in a quiet full run. Load-induced false timeout, assertion untouched.
- **Windows/Node 24 ESM scheme bug fixed in the build chain.** `await import(<bare absolute path>)` dies with `ERR_UNSUPPORTED_ESM_URL_SCHEME: protocol 'c:'` under Node ≥ 11 on Windows. `pathToFileURL()` from `node:url` now wraps the dynamic imports in `generate-sitemap.mjs`, `prerender.mjs` and `check-prerender.mjs` (POSIX-safe as well).
- **Checks:** `npm run lint` → edge gate ✓ (22 declared, ai-gateway intentionally off), tsc 0 errors, ESLint **0 errors / 33 warnings** (exact baseline; new files contribute 0; the pre-existing App.tsx `no-console` warning merely moved line 256 → 229), vitest **383/383**. `npm run build` → sitemap 26 URLs, vite 3835 modules with every portal chunk-split (AuthGate, Admin, Operator, Agent, Customer, Insurer, B2B, public pages), prerender 26 routes + `_fallback.html`, server bundle, `check:prerender` ✓, `check:dist` ✓ (155 files), `check:pwa` ✓. Playwright E2E against the local dev server: **74 passed / 15 skipped / 0 failed** (first attempt produced 70 failures that were purely a missing headless-Chromium binary; `npx playwright install chromium` was the only fix).
- **Audit:** `npm audit` 15 findings (0 critical), all pre-existing in dev/build tooling; package-lock diff this release carries only version strings, dependency tree unchanged. Treated as separate concern from this refactor.
- **Version:** v2.7.8 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 41, `versionName` 2.7.8); changelog entry added.
- **Commits (local, branch `redesign/uiux-all-apps`):** hygiene `203b008` (pathy-agent-proxy declaration + version re-sync), route split itself, artifact cleanup (`App.tsx.bak`, `temp_mig.txt` — both were committed accidentally in 654c401), and the registration plan document. No push without owner confirmation.
- **Known gaps / next:** registration verification plan (`docs/REGISTRATION_VERIFICATION_PLAN.md`) approved by the owner on 2026-10-28 — Stage 0 (AuthGate UX: timeout no longer reads as failure, spam hint on CHECK_EMAIL) is the next implementation window. `routeHelpers.rolePath` stays unwired until someone deliberately designs the `default_app` semantics it assumes.

### 2026-10-23 — Fase 3b: the portal interiors open, and the first two defects behind them

- **Scope:** `components/admin/AdminPortal.tsx` (the header).
- **How the interiors opened, and why no account was created.** The owner offered to have demo accounts created. They were not needed and were deliberately not made. The gates call `supabase.auth.signInWithPassword()` and then the gateway's `get_my_profile`; both are network calls, so both are answered locally in the harness — the token endpoint returns a well-formed session, `get_my_profile` returns the role the gate checks for. The gate then admits you through its own code path and the screen that renders is the real portal. The alternative was worse on every axis: the only Supabase project is production, it also carries another app's `handle_new_user` trigger, a real ADMIN account can see customer PII and the money paths, and the password would have to live somewhere. Admin and Operator both render this way now.
- **Defect 1 — the backup badge shattered.** At 390px the header's "BACKUP SELESAI" badge rendered **one letter per line**: flex squeezed it until every character wrapped, producing a vertical column that broke the header and pushed the control beside it off the edge. Now `hidden sm:flex` (the phone header already carries a search field and four controls) with `whitespace-nowrap shrink-0` so it cannot shatter at any width where it does show.
- **Defect 2 — the right-hand controls were clipped.** The search input was pinned at `w-52` (208px) while the left group was unconstrained, so the right group was pushed past the edge and cut off. Left group is now `flex-1 min-w-0`, the search shrinks with it under a `max-w-xs` cap, and the right group is `shrink-0` so it is never what gives way.
- **The second defect is the one worth remembering about method.** The header clips internally, so `document.documentElement.scrollWidth` stayed at 390 and the automated sweep reported "no overflow". Only looking at the rendered image caught it. A counter can confirm a number; it cannot tell you the screen is broken.
- **Scope held deliberately:** `components/admin/` stays on the inline-only lint rule. Only the dashboard has actually been looked at; the remaining 135 `text-[0.XXrem]` classes are spread across screens still unopened, and raising those unseen is precisely how labels get clipped.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **316 passed / 25 files**. `npm run build` → `dist/` clean (132 files), PWA release check passed.
- **Functional verification:** Admin Portal rendered at **390px and 768px** and inspected as images — badge hidden and header intact at 390, badge on a single line at 768, all controls visible at both. Operator Portal also rendered (741 chars, 22 sub-11px nodes, 20 raw buttons) and recorded for the next pass.
- **A result retracted:** a sweep run against the Vercel preview URL reported "6/6 PASS". It was measuring **Vercel's own login page** — the preview sits behind Deployment Protection, which is not the same thing as the network policy that was opened. Discarded; verification here is the local dev server plus production.
- **Version:** v2.6.16 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 29, `versionName` 2.6.16); changelog entry added.
- **Production:** recorded after merge and Vercel verification.
- **Known gaps:** the Admin interior's own audit (13 sub-11px nodes, 14 raw buttons, 7 distinct radii on the dashboard alone), the Operator interior (22 / 20), the Customer portal (27 / 18 / 7 plus a label clipped mid-word in the "SISA HARI" card), the `/ai` horizontal overflow, the radius scale, 826 raw `<button>`, and 1.003 hardcoded hex outside `components/ui/`.
- **Checklist:** Admin CMS moves from NOT STARTED to IN PROGRESS — two real defects fixed and the screen is now inspectable, which is the precondition for the rest.

### 2026-10-23 — Fase 3a: the typography floor leaked in three places, and the audit figure was wrong

- **Scope:** `components/admin/AdminLogin.tsx`, `components/operator/OperatorLogin.tsx`, `components/insurer/InsurerLogin.tsx`, `components/AuthGate.tsx`, `components/TermsModal.tsx`, `components/admin/AnalyticsDashboard.tsx`, `components/ui/{UnderlineTabs,CircularActionGrid,ReferralCard,FloatingWhatsApp}.tsx`, `components/landing/HowItWorks.tsx`, `src/pages/*` and `src/routes/splash.tsx` (80 nodes); `tailwind.config.cjs` (a `badge` size); `eslint.config.js` (two new selectors and a block split).
- **What unblocked this.** Network access to `myinsurepath.com` and `*.supabase.co` was opened, and more usefully, `tests/agentApp.spec.ts` already contained a harness that mocks the data-gateway and seeds a fake session. Reusing it renders the Customer portal and all three login gates at 390px, which is how everything below was found. It does **not** get past the Admin/Operator/Insurer login gates, so those interiors are still unseen.
- **The guardrail only covered one of four forms.** v2.6.13 banned `text-[Npx]`. It never saw inline `fontSize: '0.44rem'`, inline `fontSize: '9px'`, or `text-[0.55rem]`. The audit figure of 765 sub-11px nodes counted only the form it knew about; the real figure before this pass was **1.297** (725 px classes, 571 rem classes, 1 inline) — nearly 70% higher.
- **The worst of it was on screens anyone can reach without a login.** The three portal login gates set their labels with inline `fontSize` between `0.42rem` and `0.47rem` — **6.72px to 7.52px**, uppercase, at 0.42em tracking. That is the smallest type in the application, on the screen every admin and operator sees at every sign-in, and its colours were hardcoded hex (`#64748b`) so they do not follow the theme either. Raised to the 11px floor, with tracking reduced (0.42em → 0.14em, 0.34em/0.3em/0.28em → 0.12em/0.16em): at 11px the old tracking broke `AUTHORIZED ACCESS ONLY` onto two lines and stranded the decorative hairlines beside the first one. Confirmed by looking at the rendered screen, not by the counter alone.
- **`text-badge` (0.55rem) added to `tailwind.config.cjs`** as the single sanctioned sub-11px size, for a numeral inside a fixed-size count badge. v2.6.13 recorded that these needed a primitive rather than an exemption comment; this is that primitive, so the number lives in one place like every other size.
- **Guardrail now covers all three missed forms, with the ratchet split by what can be seen.** `admin/`, `operator/` and `insurer/` get the inline rule only, in a block of their own — they still hold ~219 rem classes on screens that need a real login, and raising those unseen is how labels get clipped in production. The separate block is deliberate: flat config **replaces** `no-restricted-syntax` when two blocks match one file, the same trap that nearly disabled the hex rule in Fase 2b. All four selectors probed non-vacuous (rem class, px class, inline rem, inline px), and the v2.6.10 hex rule was re-confirmed live in `components/ui/`.
- **A correction to Fase 2b's own verification.** That pass reported "16/16 across `/`, `/tentang-kami`, `/produk`, `/cara-kerja` and `/financing`". Three of those are **not routes** — the real paths are `/about`, `/products`, `/how-it-works` — so the sweep tested the home page four times. Re-run here against 10 real public paths: 9 clean at 390px.
- **Defect found, deliberately not fixed:** `/ai` overflows horizontally on a phone (scrollWidth 470px in a 390px viewport). Measured at 473px on the pre-change code, so it predates this work and is reported rather than claimed fixed. It needs its own look.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **316 passed / 25 files**. `npm run build` → `dist/` clean (132 files), PWA release check passed.
- **Functional verification:** the three login gates and `/login` rendered at 390px and inspected as images — 0 sub-11px nodes each (from 7, 6, 6 and 5), no overflow, no clipped labels. 10 public paths swept, 9 clean.
- **Version:** v2.6.15 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 28, `versionName` 2.6.15); changelog entry added.
- **Production:** merged as PR #262 (squash commit `2c616dd`); production deployment `dpl_2SiNVYm4EsPGwLBTzpKHtB9kw3dd` observed READY. Confirmed live on `myinsurepath.com` at 390px: the Admin, Operator and Insurer gates and `/login` each report **0 sub-11px nodes**, against the real app (page title and content checked, after an earlier sweep turned out to have been measuring Vercel's login page).
- **Known gaps:** 1.288 sub-11px nodes remain, all on screens that need a login — 724 px classes and 564 rem classes. Also open: the radius scale, 826 raw `<button>`, 1.003 hardcoded hex outside `components/ui/`, the `/ai` overflow, and the Customer portal's own audit (27 sub-11px nodes, 18 raw buttons, 7 distinct radii, and a clipped label in the "SISA HARI" card).
- **Checklist:** S4 (typography) stays PARTIAL, now with an accurate denominator and a guardrail that can actually hold it.

### 2026-10-23 — Fase 2c: a router nobody used, removed from the entry chunk

- **Scope:** `index.tsx` (the `<HashRouter>` wrapper and its import removed); `package.json` / `package-lock.json` (`react-router-dom` uninstalled); `CLAUDE.md` (a factually wrong statement corrected).
- **The find:** `index.tsx` wrapped `<App />` in `<HashRouter>`, and `grep -rn "react-router"` across the repo (excluding `node_modules/` and `dist/`) returned **that one line and nothing else**. No `Route`, no `Link`, no `useNavigate`, no `useParams` anywhere. Routing is the hand-rolled History API code in `App.tsx`, which does not need a provider. The whole library was therefore being parsed and executed by every visitor to do nothing.
- **Measured, not assumed:** the entry chunk — the one chunk everyone must download before anything renders — went from **445.6 kB raw / 141.6 kB gzip** (`index-DC6wkAQu.js`) to **421.4 kB raw / 132.8 kB gzip** (`index-ekWevY0E.js`): −24.2 kB raw, −8.8 kB gzip. That cost is paid up front on a mobile connection, before the splash screen appears.
- **No behaviour change, and this was checked before the removal rather than assumed after it.** A browser probe confirmed HashRouter was *not* rewriting URLs — no `#/` appeared on `/`, `/tentang-kami`, `/agapps` or `/admin` — so this is dead weight, not a routing bug, and the changelog says so rather than overclaiming a fix.
- **Audit finding retracted, not fixed:** "AnalyticsDashboard 395 kB needs code-splitting" is **wrong**. It is already `lazy(() => import('./AnalyticsDashboard'))` at `components/admin/AdminPortal.tsx:43`, Admin-only, and recharts is imported in exactly one file. `vite.config.ts` carries comments recording that manual chunks for recharts and jspdf were *deliberately removed*, because a manual chunk absorbs shared dependencies and forced the main entry to statically import ~240 kB on every page. Re-adding them would make the number this entry just improved worse. Recorded as a correction so the next pass does not "fix" it.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **316 passed / 25 files**. `npm run build` → `dist/` clean check passed (132 files), PWA release check passed.
- **Functional verification:** browser-confirmed against the local dev server, **10/10**: `pathname` preserved with no hash added on `/`, `/tentang-kami`, `/produk`, `/agapps`, `/admin`, `/custapp`, `/operatorapp`; `pushState` moving the URL; Back returning to the previous path; no uncaught page errors across the sweep. **What this does not prove:** unauthenticated, all six portal paths render the same loader, so the sweep shows the app mounts and the path survives — not that each portal's own screen is correct. That still needs a login or a reachable preview URL.
- **Version:** v2.6.14 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 27, `versionName` 2.6.14); changelog entry added.
- **Production:** merged as PR #261 (squash commit `f091c58`); production deployment `dpl_FXS83wcs9keTGcrxVTPU2GTz9iRn` observed READY with the `myinsurepath.com` alias.
- **Known gaps:** unchanged from Fase 2b — ~725 sub-11px nodes in the six portals, the radius scale, 826 raw `<button>`, 1.003 hardcoded hex outside `components/ui/`, and every C/A/O/D screen item. `myinsurepath.com` and `*.vercel.app` remain blocked by this environment's network policy.
- **Checklist:** no item moved to DONE; this is a performance and accuracy pass, not a surface pass.

### 2026-10-23 — Fase 2b: a typography floor, defined once and enforced by lint

- **Scope:** `tailwind.config.cjs` (new `2xs` size); `eslint.config.js` (a sub-11px guardrail, and a composition fix); `src/pages/FinancingPage.tsx`, `src/pages/site/siteKit.tsx`, `src/routes/RevampedSplashScreen.tsx`, `src/routes/RevampedPortalLoader.tsx`, `components/landing/ProductModules.tsx`, `components/public/EQuotationPage.tsx` (40 nodes migrated).
- **The problem:** 765 text nodes set below 11px with arbitrary values — `text-[10px]` 538, `[9px]` 213, `[8px]` 13, `[7px]` 1. Below what is comfortable on a phone, and because each node writes its own number the floor cannot be raised from one place. `text-2xs` (11px, `lineHeight: 1.45`) is that one place. Tailwind's own scale starts at `text-xs` (12px), so `2xs` sits one step below rather than pushing every caption up 20%.
- **Scoped deliberately, and this is the part worth arguing with.** Only the 40 nodes on surfaces that render **without authentication** were migrated — the marketing pages, splash screen, portal loader, e-quotation and financing pages — because those are the ones that can be opened in a browser and looked at from here. The six portals hold the remaining ~725 and need a login to see. Shipping a 725-node typography change to screens nobody has looked at risks clipped labels and broken badges in production; the per-portal passes want either a human eye or a preview URL this environment can reach. Counts by directory, for whoever picks it up: Admin 256, Agent 227, Shared 44, Operator 42, Insurer 42, Customer 35, B2B 12.
- **Deliberate carve-out:** numerals inside fixed-size count badges (`w-3.5 h-3.5` dots, `min-w-[16px] h-4` pills) stay small. They are glyphs inside a shape, not text to read, and 11px overflows a 14px dot. None of them are in the migrated directories; when the portals migrate they need a primitive of their own, not an exemption comment. Recorded so the next pass does not raise them blindly.
- **Defect found and fixed in the guardrail itself:** the first version of the new ESLint block listed `components/ui/**` alongside the other directories. Flat config **replaces** `no-restricted-syntax` rather than merging it when two blocks match the same file, so that block silently switched off the v2.6.10 hex guardrail for `components/ui/` — the exact directory it exists to protect. Caught by probing, not by reading. The selectors are now composed into shared `NO_HEX` / `NO_TINY_TEXT` arrays and spread into each block, with a comment saying why.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **316 passed / 25 files**. `npm run build` → `dist/` clean check passed (132 files), PWA release check passed.
- **Functional verification:** browser-confirmed at **390px** (the viewport the floor exists for), **16/16** across `/`, `/tentang-kami`, `/produk`, `/cara-kerja` and `/financing`: every `text-2xs` node computing to exactly 11px, zero arbitrary sub-11px classes left in the DOM, and no horizontal overflow on any page. The computed-size assertion matters because a Tailwind class that is never generated renders silently at the inherited size — a unit test asserting the class name would pass against a size that does not exist. Both guardrails were probed non-vacuous: a hex literal and two sub-11px literals in `components/ui/`, and sub-11px literals in `src/` and `components/public/`, each produced the expected error (and the hex rule correctly did **not** fire outside `components/ui/`); all probe files were restored.
- **Version:** v2.6.13 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 26, `versionName` 2.6.13); changelog entry added.
- **Production:** merged as PR #260 (commit `3b8283a`); production deployment `dpl_2SLv4bLgZzpAhvmvfej7tbwCdSRL` observed READY on `main`.
- **Known gaps:** ~725 sub-11px nodes in the six portals (counts above); the radius scale; 826 raw `<button>`; 1.003 hardcoded hex outside `components/ui/`; every C/A/O/D screen item. `myinsurepath.com` and `*.vercel.app` remain blocked by this environment's network policy, so no verification has run against a deployed build.
- **Checklist:** S4 (typography) moves to PARTIAL with the public surfaces done and the portal counts recorded. No item moved to DONE.

### 2026-10-23 — Fase 2a: `body` joins the theme, and the dark-mode flash is gone

- **Scope:** `index.html` (an inline pre-paint theme script; `body` and the scrollbar thumb moved onto tokens); `services/__tests__/theme.test.ts` (3 new guards).
- **Defect fixed, carried over from Fase 1a's known gaps:** `index.html` hardcoded `body { background: #fafaf9; color: #1e293b }` with no dark counterpart. The one surface behind every page was therefore the one surface that never followed the theme — `--ds-*` on `:root` flipped to its dark values while `body` stayed light. `body` now reads `var(--ds-bg)` / `var(--ds-text-primary)`, with the literals kept only as a first-paint fallback for the window before `styles.css` (bundle-imported) defines the tokens. Those fallbacks must stay equal to the token values, and a comment in the file says so.
- **Second defect fixed:** the `dark` class only landed after React mounted, so every load painted light first — a white flash for anyone using dark mode. A short inline script in `<head>` now reads the stored preference before first paint. It uses the same `sp_dark_mode` key as `components/shared/theme.ts`, which remains the single owner; this is an early read of that state, not a second owner. Only an explicit `'true'` turns it on, so a user who has never chosen still gets light (what five of the six portals open as) and the Admin CMS still applies its dark fallback at mount.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **316 passed / 25 files** (was 313/25). `npm run build` → `dist/` clean check passed, PWA release check passed.
- **Functional verification:** browser-confirmed against the local dev server, **8/8** assertions: the light token painted on `body` (`rgb(244,247,251)`), the class reaching `documentElement`, `body`'s background moving to `rgb(26,29,41)` and its text colour to white, the theme read appearing in `<head>` ahead of the module script in the served HTML, and no literal `background: #` left in the `body` rule. The last assertion was verified non-vacuous: restoring `background: #fafaf9` made it fail, and the file was restored. The 3 new unit tests guard `index.html` itself, which is outside the TypeScript build and would otherwise drift unnoticed.
- **Version:** v2.6.12 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 25, `versionName` 2.6.12); changelog entry added.
- **Production:** merged as PR #256 (commit `4294f1a`); production deployment `dpl_6B49GpRt7pxMVZaNLkuaFdmuRRLv` observed READY on `main`.
- **Known gaps:** the typography floor (765 nodes under 11px), the radius scale, 826 raw `<button>`, and 1.003 hardcoded hex outside `components/ui/` remain open, as does every C/A/O/D screen item. Browser confirmation inside the authenticated portals is still outstanding; `myinsurepath.com` and `*.vercel.app` are blocked by this environment's network policy.
- **Checklist:** S1 gains the `body` surface; no item moved to DONE.

### 2026-10-23 — Fase 1b: the admin tier screen off native dialogs, prompt support, one empty state

- **Scope:** `components/ui/ConfirmDialog.tsx` (input support + `usePromptDialog`); `components/ui/index.ts`; `components/admin/TierPromoConfigAdmin.tsx` (off `window.confirm`/`alert`/`prompt`); `components/admin/PolicyOrdersAdmin.tsx` (four console-only user messages + a `window.prompt` fallback moved to toasts); `components/ui/EmptyState.tsx` **deleted**; `services/__tests__/promptDialog.test.tsx` (new); `services/__tests__/components.test.tsx` repointed at `AgentEmpty`.
- **Audit corrected.** The Fase 1a figures came from greps that over-counted (`\bButton\b` matched prose and other identifiers; `confirm(` matched `useConfirmDialog(`). Re-counted against call sites:

  | Claimed in the plan | Verified |
  |---|---|
  | `Button` primitive used in 5 files | **0** — no file imports it, no file renders `<Button` outside `components/ui/` |
  | `Card` used in 21 files | **0** imports from `components/ui/` |
  | 21 `window.confirm` | **1 file** (`TierPromoConfigAdmin.tsx`): 1 `confirm`, 3 `alert`, 1 `prompt` |
  | 1.017 hardcoded hex | 1.012 total, 9 in comments → **1.003 in code** |
  | 827 raw `<button>` | **826** |
  | 766 texts under 11px | **765** |
  | — | token share now 3.210/5.070 = **38%** |
  | — | `useConfirmDialog` already in **10** files, `useToast` in **23**, `SkeletonCard` in **11** |

  The sharper finding the corrected numbers give: **feedback primitives are already widely adopted; structural primitives (Button, Card, IconButton, EmptyState) have zero adoption.** Fase 1b therefore finished the feedback layer rather than starting a Button migration, which belongs with the surface pass that will touch those 826 elements anyway.
- **Plan reversal, deliberate:** the plan said to adopt `components/ui/EmptyState.tsx`. It has **zero** call sites, while `AgentEmpty` (`components/agent/AgentArt.tsx:661`, branded `SpotEmpty` illustration) is used in **17** files across Agent, Operator and Insurer. Keeping both would leave "use the EmptyState primitive" ambiguous in exactly the way the duplicate `Button` was, so the unused one was deleted and `AgentEmpty` is now the single empty state. The unit test that covered the deleted component was repointed at `AgentEmpty`, not removed.
- **Defect found and fixed:** `ConfirmDialogProvider` held one `resolveRef`. Opening a second dialog while one was pending overwrote it, leaving the first caller's promise pending forever — an `await confirm(...)` that never returns, with no error. `open()` now settles any stranded promise as a dismissal first; a unit test covers it.
- **Second defect found and fixed:** `PolicyOrdersAdmin` wrote four user-facing messages to `console.warn`/`console.error` instead of showing them — "Wajib isi catatan penolakan", "Upload gagal", "Gagal membuat link", and the quotation-slip download failure. An admin who pressed Reject with an empty note therefore saw **nothing happen at all**: no error, no state change, no clue. All four are toasts now, and the `window.prompt('Salin link berikut:')` clipboard fallback became a toast carrying the link. After this there is no native dialog anywhere in the app except the no-provider fallback inside `ConfirmDialog` itself.
- **Behavior change, intentional:** rejecting a tier request now collects its reason in an in-app dialog instead of `window.prompt`. The `null`-means-cancel semantics are preserved exactly, so the existing `if (reason == null) return;` guard still bails out correctly; an empty string still means "proceed, no reason recorded".
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (unchanged baseline), vitest **313 passed / 25 files** (was 305/24 — 7 new in `promptDialog.test.tsx`, 1 added to `components.test.tsx`). `npm run build` → `dist/` clean check passed (132 files, unchanged), PWA release check passed.
- **Functional verification:** the 7 new tests cover the value coming back on confirm, `null` on dismissal, an empty answer accepted when the field is optional, a required field blocking both blank and whitespace-only input, the stranded-caller fix, `useConfirmDialog` still resolving to a plain boolean, and no textbox rendered when no input was asked for. **Not yet done:** browser confirmation of the tier screen itself, which needs an authenticated admin session.
- **Version:** v2.6.11 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 24, `versionName` 2.6.11); changelog entry added.
- **Production:** merged as PR #255 (commit `25d57d5`), deployed by Vercel as `dpl_4yvZ5JG6Wonm6SDRtNF2cqtUKfoa`, state READY, aliased to `myinsurepath.com`.
- **Known gaps:** unchanged from Fase 1a except the dialog items — 1.003 hardcoded hex outside `components/ui/`, 826 raw `<button>`, the typography floor (765 nodes), the radius scale, the unthemed `body` background in `index.html`, and every C/A/O/D screen item remain open.
- **Checklist:** S2 stays PARTIAL, now with the feedback layer complete and the structural layer named as the remaining work. No item moved to DONE.

### 2026-10-23 — Fase 1a: one dark-mode owner, duplicate primitives removed, token guardrail

- **Scope:** `components/shared/theme.ts` (new); `App.tsx`, `components/customer/CustomerPortal.tsx`, `components/admin/AdminPortal.tsx`, `components/operator/OperatorProfile.tsx` rewired to it; `components/shared/UI.tsx` (dead `Button` + `GlassCard` removed, `Badge` moved to tokens); `components/ui/FloatingWhatsApp.tsx`, `components/ui/ReferralCard.tsx` de-hexed; `styles.css` + `tailwind.config.cjs` gained `--ds-whatsapp`; `eslint.config.js` gained a hex guardrail scoped to `components/ui/**`.
- **Audit that motivated it:** 1.017 hardcoded hex across 91 files; 5.098 raw palette classes vs 3.196 `ds-*` token classes; 827 raw `<button>` against 5 files using the `Button` primitive; `EmptyState` and `IconButton` at zero adoption; 766 text nodes under 11px; 139 ad-hoc `animate-spin`; 21 `window.confirm`. Full plan: the UI/UX revamp plan doc (2026-10-23). **Several of these figures are wrong** — see the Fase 1b entry below for the re-counted set; in particular `Button` had 0 call sites, not 5, and `window.confirm` appeared in 1 file, not 21.
- **Defect found and fixed:** dark mode had **four independent owners** of the same `sp_dark_mode` key, not two. `App.tsx` themed the marketing site with a wrapper `<div className="dark">` and never touched `documentElement`, so a `dark` class left behind by any portal flipped the `--ds-*` tokens on `:root` to their dark values while the wrapper still said light — and a wrapper only governs `dark:` variants in its own subtree, so it could not undo that. Token-driven surfaces and `dark:` descendants therefore rendered dark on a page meant to be light. `AdminPortal` additionally seeded `useState(true)`, ignoring a stored light preference and never writing one back, so the CMS could not remember light mode across reloads.
- **Behavior change, intentional:** the Admin CMS still opens dark when the user has never chosen, but a stored preference now wins and is persisted. Previously the CMS always opened dark.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint **0 errors / 33 warnings** (identical to the pre-change baseline), vitest **305 passed / 24 files** (was 299/23 — the 6 new tests are `services/__tests__/theme.test.ts`). `npm run build` → built in 21.5s, `dist/` clean check passed (132 files, unchanged), PWA release check passed.
- **Functional verification:** the 6 new unit tests cover the fallback path, a stored light preference overriding a dark fallback (the CMS regression), the class landing on `documentElement` rather than a wrapper, the store/read round trip, and a blocked-storage path that must not throw. The ESLint guardrail was verified non-vacuous: a probe constant `'#ff0000'` added to `components/ui/LiveBadge.tsx` produced the expected `no-restricted-syntax` error, and the file was restored. Browser-confirmed on the marketing site with Chromium against the local dev server: 9/9 assertions, covering the class reaching `documentElement`, `--ds-bg` flipping `#F4F7FB` ↔ `#1A1D29`, the rendered surface repainting `rgb(245,251,247)` ↔ `rgb(7,26,19)`, persistence across reload, the return to light, and the absence of any `div.dark` below `<html>`. The Vercel preview host is blocked by this environment's network policy, so the check ran locally. **Not yet done:** the same confirmation inside the five authenticated portals.
- **Version:** v2.6.10 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 23, `versionName` 2.6.10); changelog entry added.
- **Production:** merged as PR #254 (commit `676219b`), deployed by Vercel as `dpl_DUxoqVBLT4WvAL534Yr6yPPDamnx`, state READY, target production.
- **Known gaps:** `index.html` hardcodes `body { background: #fafaf9; color: #1e293b }` with no dark counterpart, so `body` itself never themes — found during the browser check, left out of this PR because changing it repaints every page; it belongs with the surface/typography pass. ~1.008 hardcoded hex values remain outside `components/ui/`; the 827 raw `<button>` elements, the typography floor, the radius scale, `EmptyState`/`Skeleton`/`ConfirmDialog` adoption and every C/A/O/D screen item are untouched.
- **Checklist:** S1 and S2 moved to PARTIAL with their evidence. No item moved to DONE.

### 2026-10-23 — scope widened to four portals; shared scroll-reset primitive

- **Scope:** Portal scope widened from Customer+Agent to Customer, Agent, Operator and Admin CMS (§0), with Insurer and B2B stated as foundation-only. Added Operator (O1–O7) and Admin (D1–D8) acceptance checklists grounded in a source-level audit. Split old S3 into S3a (scroll position, now done) and S3b (remaining navigation behavior). Renamed this file from `AGENT_APP_REVAMP_EXECUTION.md`, since the agent-only name no longer described its scope.
- **Code scope:** new shared primitive `components/shared/scrollReset.ts`; wired into `CustomerPortal.tsx`, `AgentPortal.tsx`, `OperatorPortal.tsx`, `InsurerPortal.tsx`, `B2BPortal.tsx`, `AdminPortal.tsx`. Admin gained a `contentRef` on its content container and a single `goToTab` handler replacing six scattered `setActiveTab` call sites.
- **Audit findings recorded:** only the Customer portal reset scroll on in-portal navigation; the other five did not. Operator is fully card-based (0 `<table>`). Admin tables are already wrapped for horizontal scroll in most views (19 `<table>` / 21 `overflow-x-auto`). `AnalyticsDashboard` is a ~395 kB chunk. The Customer portal was forcing `behavior: 'smooth'` regardless of `prefers-reduced-motion`.
- **PR/commit:** see the PR opened from `claude/epic-heisenberg-tlbfco`.
- **Checks:** `npm run lint` → tsc 0 errors, ESLint 0 errors / 33 pre-existing warnings (verified unchanged against a stashed baseline — the two Customer-portal warnings only shifted one line), vitest 299 passed / 23 files. `npm run build` → built in 26.5s, `dist/` clean check passed (132 files, no sourcemaps/server bundle/credentials), PWA release check passed.
- **Functional verification:** 5 new unit tests cover window scroll, container scroll, `prefers-reduced-motion` downgrade to `auto`, the `scrollTop` fallback where `Element.scrollTo` is absent, and the null-container path. The jsdom `scrollTop` fallback assertion was itself verified non-vacuous (jsdom retains an assigned `scrollTop`). **Not yet done:** browser-based confirmation in the six authenticated portals.
- **Version:** v2.6.9 across `src/version.ts`, `package.json`, `package-lock.json` and Android (`versionCode` 22, `versionName` 2.6.9); changelog entry added.
- **Production:** merged as PR #253 (commit `6a0a6e8`), deployed by Vercel as `dpl_BLfQ5qTFRJigSnAdki6KWVsh45ji`, state READY, target production.
- **Known gaps:** no screen-level redesign work started for Operator or Admin — only the audit and the checklists. S1, S2, S3b, S4 and every C/A/O/D item remain open. Browser and on-device verification still outstanding.
- **Checklist:** S3a → DONE (shared primitive implemented in all six portals, unit-tested, version-shipped). No other item moved.

### 2026-10-23 (earlier) — brief created

- Recorded the approved revamp direction as an actionable execution brief and reusable master prompt.
- Documented that existing Agent Home/Wallet changes are incremental polish, not completion of the approved full redesign.
- Added screen-level acceptance criteria and a status ledger so future work can be audited against the approved target.

## 7. Required update format for future log entries

Use this format so status remains auditable:

```md
### YYYY-MM-DD — [screen/workstream]
- **Scope:** exact screens/components changed
- **PR/commit:** link and SHA
- **Preview:** URL + final Vercel state
- **Checks:** lint/type/build/tests and result
- **Functional verification:** flows actually exercised
- **Production:** deployment ID/state/domain, if merged
- **Known gaps:** unresolved issues
- **Checklist:** items moved to DONE, with reason/evidence
```

## 8. Recommended execution order

Foundation first, then the surfaces with the most users, then the operational tools. Each numbered step is one reviewable PR unless noted.

1. **S1 + S2 — tokens and shared primitives.** Everything else inherits these, and doing them later means redoing screens. Verify against all six portals.
2. **S3b + S4 — navigation and the responsive/accessibility pass.** Cheap once primitives exist, and it closes the audit's P0 items.
3. **Customer C2, C4, C5** — home, purchase wizard, policy wallet. Highest user volume and the revenue path.
4. **Agent A1, A2, A4/A5** — home, quote builder, commission and wallet. Wire "Total Withdrawn" to real data as part of A4.
5. **Customer C1, C3, C6, C7, C8**, then **Agent A3, A6–A10**.
6. **Operator O2, O3, O6** — work queue, orders, withdrawals. Operator volume is low but each screen gates money and policy issuance.
7. **Operator O1, O4, O5, O7.**
8. **Admin D1, D2, D4** — shell, dashboard, finance. Then **D3, D5, D6, D7, D8**.

Rationale for putting Admin last: it is the only portal whose users can be trained, it is desktop-first so it has the fewest layout hazards, and its recent reliability work (v2.6.5, v2.6.6, PR #243, v2.6.9) already removed the defects that actually blocked work. Customer and Agent screens are seen by people who will not file a bug report — they will simply leave.
