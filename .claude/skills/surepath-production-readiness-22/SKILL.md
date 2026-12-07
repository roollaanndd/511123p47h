---
name: surepath-production-readiness-22
description: Run and verify the 22-point production readiness, security, and performance baseline audit for SurePath (React/Vite + Supabase Edge Functions/Postgres RLS + Vercel/Express). Covers server-only secrets, tenant isolation/RLS, server-authoritative pricing, debug/demo stripping, server validation, dotfile/directory hiding, password hashing, HTTPS, auth rate limiting, strict CORS, outbound API timeouts, token/password log redaction, skeleton loaders, modern image formats, pagination, background work, lazy images, safe error pages, and upload MIME/size caps.
---

# SurePath 22-Point Production Readiness & Security Audit

Use this skill before major releases, after adding new Edge Functions / database tables / Storage buckets / upload flows, or whenever evaluating whether SurePath is safe to ship.

> **Important disclaimer:** This 22-point checklist is a **starting baseline**, not a guarantee or certification that the application is completely safe. Always report what is **PASS**, **FIXED**, and **STILL OPEN** honestly with exact file references and command outputs.

## Workflow (Follows `AGENTS.md`)

1. **Audit first** across frontend (`src/`, `components/`, `services/`), Express server (`server.ts`), hosting config (`vercel.json`, `public/_headers`), Supabase Edge Functions (`supabase/functions/`), and SQL migrations (`supabase/migrations/`).
2. **Fix narrow high-impact gaps** without breaking SurePath architecture, branding, or standing guardrails (`components/b2b/B2BLogin.tsx`, `public/_headers`, PNG assets required by PDF generators).
3. **Run automated checks** including `services/__tests__/productionReadiness22.test.ts`, `npm run lint`, `npm run build`, and `npm run check:android` (always sequentially — never run `lint` and `build` concurrently).
4. **Report candidly** with a 22-row status table and an explicit **Still Open** section listing remaining architectural, infrastructure, or dashboard-level gaps.

## The 22 Checks (SurePath Mapping)

| # | Check | SurePath Verification Targets |
|---|---|---|
| 1 | **Keep API keys on the server, not in the browser** | Verify only `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and public client config reach `dist/`. Run `npm run build` (invokes `scripts/check-dist-clean.mjs` scanning for `service_role`, `AIza`, `DOKU_SECRET_KEY`, `FONNTE_TOKEN`, `gsk_`, `sk-ant-`, `re_`, `wacrm_live_`, `sp_ins_live_`). Keep AI/OCR/Payment/WA keys strictly in Supabase Secrets/Vault. |
| 2 | **Let a signed-in user see only their own data** | Check RLS enabled on all `public.*` tables (`supabase/migrations/`), verify `public.backups` is locked down, ensure `data-gateway` enforces `caller.authId` / `caller.isAdmin` / `caller.role` server-side, and never return `pin_hash`/`pin_salt` in profile responses (`actions/users.ts`). |
| 3 | **Never trust the price the browser sends** | In `supabase/functions/data-gateway/actions/orders.ts` (`create_policy_order`), derive `grossTotal` → validate promo `min_premium` & discount → compute `serverTotal` → derive `commission_amount` (≤30% cap) and `coin_reward` exclusively from `serverTotal`. In `doku-webhook/index.ts`, cap commission payout at 30% of `actualPaid`. Invoices (`create-doku-invoice`, `create-b2b-bulk-invoice`) must read amounts from DB rows. |
| 4 | **Turn off debug mode before going live** | Ensure `vite.config.ts` disables production sourcemaps (`sourcemap: false`), `server.ts` disables `/api/ai-gateway` in production (`404`), and verbose diagnostics are gated on `import.meta.env.DEV` / non-production. |
| 5 | **Validate every form on the server** | Enforce server-side field validation, length caps, status allowlists, and HTTPS URL checks across `data-gateway/actions/*`, `quotations-gateway`, `submit-policy-insurer` (SSRF guard blocking private IPv4/IPv6/`.local`/`.internal`), and webhook handlers. |
| 6 | **Hide `.env` and secret files from the web** | `.gitignore` ignores `.env` and `.env.*` (allowing only sanitized templates `.env.example`, `.env.wacrm.example`, `.env.development`). `server.ts` serves static assets with `{ dotfiles: 'deny', redirect: false }`. `vercel.json` excludes hidden dotfiles (except `/.well-known/`) from the SPA rewrite. |
| 7 | **Hash passwords; don't store them in plain text** | Supabase Auth (GoTrue) handles password hashing; PINs use PBKDF2-SHA256 (`_shared/pin.ts` + `data-gateway/actions/agentPin.ts`); insurer/partner API keys use SHA-256 (`insurer-partner-api/index.ts`). Track remaining plaintext OTP/magic-link/provider-key tables in **Still Open** until migrated. |
| 8 | **Serve the whole app over HTTPS** | `vercel.json` and `public/_headers` enforce `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`. `server.ts` performs a 301 HTTP→HTTPS redirect in production using `x-forwarded-proto` / `req.secure`. |
| 9 | **Rate limit sign-in and password reset** | Verify DB-backed rate limits in `send-otp` (per-phone + per-IP), `verify-otp`, `agentPin.ts` (lockout), `data-gateway`, `insurer-partner-api`, and `wacrm-proxy`. Remind operators that Supabase Dashboard Auth (`[auth.rate_limit]` + Turnstile/CAPTCHA) must remain enabled in production. |
| 10 | **Lock CORS to your own site** | `supabase/functions/_shared/cors.ts` and `server.ts` enforce the explicit SurePath origin allowlist (`myinsurepath.com`, `www.myinsurepath.com`, `capacitor://localhost`, `http://localhost`, and dev localhost ports). Never use wildcard `*` with credentials. |
| 11 | **Set timeouts on external API calls** | Wrap outbound third-party `fetch` calls (Doku, Groq/Gemini/Anthropic AI, Google Vision OCR, Fonnte/wacrm, Telegram, Insurer REST) with `supabase/functions/_shared/fetchWithTimeout.ts` (`AbortSignal.timeout`). |
| 12 | **Never log tokens or passwords** | Never pass API keys in URL query strings (`ocr-scan` must use `X-Goog-Api-Key`), redact Telegram bot URLs / Bearer tokens via `redactSecretUrl`, never store plaintext `magicLink` or tokens in `sp_admin_notifications`, and never log raw auth headers or upstream error bodies containing credentials. |
| 13 | **Show a skeleton screen while content loads** | Verify core portals (`AdminDashboard`, `B2B`, `Operator`, `Insurer`, `Customer`, `Agent`) render layout-matched shimmer skeletons (`animate-pulse` / skeleton cards) rather than blank screens while loading. Note secondary sub-views still using spinners in **Still Open**. |
| 14 | **Serve images in a modern format, not huge PNGs** | Remove unused legacy high-KB rasters (`public/logo.jpg`), cache `.webp`/`.avif` immutably in `vercel.json`, and prefer `<picture>` WebP/AVIF with PNG fallback where PDF generators still need PNGs. |
| 15 | **Paginate long lists** | Clamp list limits server-side with `supabase/functions/_shared/pagination.ts` (`clampLimit`, `clampRange`) on `data-gateway` actions (`admin_list_orders`, `admin_list_payments`, `list_my_payments`, `list_my_clients`, `admin_list_review_tokens`) and `/api/ai-audit-log`. |
| 16 | **Move slow work off the request** | Register fire-and-forget notifications (WhatsApp, Telegram, digest fan-out) via `supabase/functions/_shared/background.ts` (`runInBackground` → `EdgeRuntime.waitUntil`) so user requests return immediately without truncating outbound I/O. |
| 17 | **Lazy load images below the fold** | Non-LCP images (carousels, partner logo strips, claim/vehicle galleries, avatars below the fold) should declare `loading="lazy"` and `decoding="async"`. |
| 18 | **Strip test accounts and debug flags** | Ensure no personal emails, hardcoded admin credentials, or un-gated demo quick-login buttons ship in production UI (`src/pages/FinancingPage.tsx`, etc.). Verify `VITE_B2B_DEMO_*` env vars are unset in production. |
| 19 | **Hide stack traces on error pages** | `src/routes/PortalErrorBoundary.tsx` displays `error.message` only when `import.meta.env.DEV` is true. `server.ts` has a 4-argument Express error handler returning generic JSON in production. Edge Functions (`ocr-scan`, `quotations-gateway`, `submit-policy-insurer`, `daily-report`, `data-gateway`) return safe generic messages on HTTP 500. |
| 20 | **Cap upload size and file type** | Enforce **both** client-side validation (`services/uploadGuard.ts` + `services/storage.ts`, explicitly rejecting `image/svg+xml` and HTML and enforcing extension fallback when `file.type === ''`) **and** server-side Supabase Storage bucket limits (`file_size_limit`, `allowed_mime_types` in SQL migrations). |
| 21 | **Turn off directory listing** | Express `express.static` runs with `{ dotfiles: 'deny', redirect: false }` (no `serve-index`). Vercel serves static assets without auto-indexing (`cleanUrls` / SPA rewrite). |
| 22 | **Test those checks & report what is still open** | Run `npx vitest run services/__tests__/productionReadiness22.test.ts`, then `npm run lint`, then `npm run build && npm run check:android`. Always deliver a concise status report explicitly listing open items and infrastructure prerequisites. |

## Verification Commands (Run Sequentially)

```bash
# 1. Focused 22-point regression suite
npx vitest run services/__tests__/productionReadiness22.test.ts

# 2. Full repository lint + typecheck + edge-function checks + unit tests
npm run lint

# 3. Production build + dist secret scan + Android version check
npm run build && npm run check:android
```

## Report Template

When presenting results to the user, output:
1. A compact 22-row table (`#`, `Check`, `Status`: `PASS` / `FIXED` / `PARTIAL — OPEN`, `Key Evidence / Files`).
2. A **Still Open** bulleted list covering database migrations pending deployment, live Supabase Dashboard settings (Auth rate limits / Turnstile), remaining architectural work (e.g. server-side OJK tariff recomputation, WebP conversion, remaining spinners/lazy images), and open Dependabot advisories.
3. Exact verification commands executed and their observed exit codes/counts.
4. Explicit reminder that this 22-point checklist is a starting baseline, not a guarantee that the app is safe.
