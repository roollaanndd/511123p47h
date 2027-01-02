# SurePath Security Audit — 2027-01-03

## Scope and safety

Repository reviewed: `roollaanndd/511123p47h`  
Base commit: `e5cec4070544226cd6673a5e40ff22047bf8af77`  
Review type: source-code review, passive production metadata review, and narrowly scoped production hardening.

No active scanner or exploit test was run. No production application endpoint was probed. No customer, agent, payment, wallet, or webhook records were changed. Two database hardening migrations were applied (details below). A Vercel preview was built, but it uses the production Supabase backend and was not used for active application testing. No production Vercel deployment or alias change was made.

## Existing controls observed

- Gateway actions validate Supabase identity and enforce role checks.
- Withdrawal approvals are finance-role gated, tiered from the withdrawal row, and use conditional status updates to prevent two approvers claiming the same stage.
- Withdrawal rejection is limited to pending states. A matching wallet debit is checked before reversal; the SQL reversal RPC also checks for exactly one debit and prevents a second reversal while holding a wallet row lock.
- Withdrawal creation checks agent role, verification, terms acceptance, KYC documents, rate limits, amount, bank code, and account-number format before calling the debit RPC.
- B2B access hardening has tests for insurer-linked staff separation, submission document path checks, and removal of a broad storage upload policy.
- DOKU callback signatures use HMAC-SHA512 and timing-safe comparison; payment updates include a not-already-PAID condition and order transitions are conditionally claimed.

## Applied hardening and verification

- Pinned the `search_path` to an empty value for `public.can_access_order_documents(text)`, `public.is_admin()`, `public.is_operator()`, and `public.is_staff()`. Their bodies, return values, grants, role checks, and dependent RLS/storage policies were left unchanged.
- Removed the two YPPK cron schedules (`generate-daily-renungan` and `backup-daily`) from the SurePath production project. The schedules remain in the separate YPPK project. YPPK tables and Edge Functions were not deleted.
- Revoked redundant `authenticated` table privileges on `public.backups` and `public.sp_insurer_auth_tokens`. Both tables had RLS enabled and no client policies, so authenticated access was already denied by RLS. `service_role` privileges remain unchanged. Verified that neither table has `anon` or `authenticated` grants after the migration.
- Verified all five callable `SECURITY DEFINER` helper functions now have an empty `search_path` and retain their existing `authenticated` and `service_role` EXECUTE grants. Anonymous-context smoke checks returned false for the role/document access helpers without SQL errors; this is not a substitute for authenticated role regression tests.
- Supabase security advisor still reports 49 RLS-enabled tables without policies. Metadata review found that only `backups` and `sp_insurer_auth_tokens` had direct `authenticated` table grants; those grants have now been removed. The remaining tables were service-role-only in the inspected grant results. No policies were added to these tables.
- Current-head GitHub Security Review workflow passed. GitHub CI was still `in_progress` at the last status check. The matching Vercel preview reached `READY`, but its backend is production, so no live flows were exercised.

## Findings and actions

### F-01 — Historical Google API key requires owner verification
**Priority: High / owner action; exposure is historical, not confirmed active.**

`docs/SECURITY_POLICY.md` records that a Google API key was committed in Git history and an old Android bundle, and explicitly says it must be restricted or rotated. Removing the file from the current tree does not remove it from Git history.

**Action:** In Google Cloud Console, identify the key for the documented project, restrict it to only the required APIs and application identities, or rotate/revoke it if its current usage cannot be justified. Verify old key is no longer accepted. Do not paste key material into issues, chat, or source control.

### F-02 — Main branch protection is not enabled
**Priority: High / repository governance.**

The reviewed GitHub branch metadata reported `main` as unprotected. CI and security workflows exist, but unprotected main does not guarantee those checks are required before changes land.

**Action:** Require pull requests, require the CI and Security Review checks, block force pushes and deletion, and require at least one independent approval where team size permits.

### F-03 — DOKU timestamp freshness and callback replay policy need verification
**Priority: Medium / verify against current DOKU specification.**

The webhook includes `X-TIMESTAMP` in the signed string but the inspected handler does not parse or enforce a timestamp freshness window. It has useful replay protections for payments already marked PAID and conditional payment/order state transitions. However, the handler updates non-PAID payment statuses and does not show a durable provider event identifier check in the inspected path.

**Action:** Confirm DOKU's current timestamp format and retry/signature requirements. Add an agreed freshness policy if supported, and a durable idempotency strategy keyed to the provider event or transaction reference. Preserve legitimate delayed retries. Test duplicate, delayed, out-of-order, invalid-signature, and already-processed callbacks in a non-production environment.

### F-04 — Withdrawal request idempotency and partial-failure recovery need regression coverage
**Priority: Medium / reliability of financial workflow.**

The request path inserts a withdrawal row and then calls the wallet debit RPC. On RPC failure it marks the row CANCELLED. The inspected RPC locks the wallet and checks balance, but the reviewed function body does not itself show a unique request/idempotency key. Repeated client requests can therefore create distinct withdrawal records if the caller retries after an ambiguous network result.

**Action:** Design a server-enforced idempotency key or equivalent duplicate-request guard, with a clear retry contract. Test lost responses, concurrent requests, debit failure, cancellation failure, duplicate rejection, and payout/reversal reconciliation. Do not test against real wallets.

### F-05 — Upload limits must be enforced server-side
**Priority: Medium / verification required.**

`services/uploadGuard.ts` validates file size and MIME/extension in the client. Its comments correctly state that client checks are not a security boundary. The B2B upload flow has additional gateway and Storage policy hardening, but the full set of upload paths and bucket policies still needs a complete inventory.

**Action:** Inventory every bucket and upload path. Confirm server-side Storage limits, MIME/content checks where feasible, object ownership/path constraints, and least-privilege read/write policies. Test using isolated test users and synthetic files only.

### F-06 — CSP script allowances weaken XSS protection
**Priority: Medium / compatibility-sensitive.**

`vercel.json` permits `unsafe-inline` and `unsafe-eval` in `script-src`. Repository security documentation says some libraries currently rely on these allowances. Removing them without compatibility testing risks breaking production features.

**Action:** Inventory actual script requirements and evaluate nonce/hash-based CSP or dependency replacement in a separate preview-only change. Validate OAuth, analytics, PWA, portals, and embedded content before rollout.

### F-07 — YPPK legacy Edge Functions remain in SurePath
**Priority: Medium / ownership and attack-surface cleanup.**

Five YPPK-specific functions remain deployed in the SurePath Supabase project: `admin-auth`, `backup-daily`, `generate-daily-renungan`, `push-notify`, and `signup-member`. Their source identifies YPPK-specific domains, tables, secrets, or workflows. Several have `verify_jwt=false` because they implement their own application-token checks. They were not deleted or replaced: the available management interface does not expose a delete operation, and replacing them with stubs or toggling JWT verification could break YPPK integrations. The separate YPPK Supabase project remains distinct.

**Action:** Confirm the YPPK frontend no longer references these SurePath function URLs, then retire them through the Supabase Dashboard/Management API with a rollback plan. Do not remove YPPK data or secrets from the SurePath project until dependencies and ownership are confirmed.

### F-08 — Leaked password protection is disabled
**Priority: Medium / Auth configuration.**

Supabase Auth reports leaked-password protection disabled. The available project-management actions in this session do not expose this Auth setting, so it was not changed.

**Action:** Enable leaked-password protection in Supabase Dashboard → Authentication → Settings → Password Security, then verify the advisor finding clears. Existing users and current sessions should be unaffected; test new password creation and password changes after enabling.

### F-09 — Edge Function deployment reconciliation
**Priority: Medium / operational verification.**

A GitHub Actions Edge Function deployment run on 2026-12-31 was recorded as failed at the deploy step. The currently deployed functions were inventoried, but a complete source-to-deployed-version reconciliation has not been established.

**Action:** Compare deployed Supabase function versions with the intended commit using deployment records. Do not redeploy until the cause and current production state are understood.

## Existing CI evidence

At the reviewed main commit, the recorded GitHub Actions results were successful for:
- Unit tests, quality checks, Edge Function type checks, and browser smoke tests.
- Secret scanning, CodeQL JavaScript/TypeScript analysis, and runtime dependency audit.
- Android and iOS native builds.

Those are historical results for the reviewed main commit. For the current audit branch head `64a551ccfae9492683e67aaf2e0eb67beab8df17`, Security Review passed, while CI remained in progress at the last check. Neither result establishes that production runtime behavior has been fully regression-tested.

## Safe next-stage test plan

1. Create or identify a dedicated non-production Supabase project and test accounts for customer, agent, operator, finance, insurer, and B2B client roles.
2. Run unit/type/build/secret/dependency checks on the audit branch.
3. Add deterministic tests for authorization boundaries, tenant isolation, webhook state transitions, withdrawal idempotency, ledger integrity, and upload policy enforcement.
4. Run integration tests only against synthetic records in the isolated environment.
5. Verify CSP changes in a Vercel preview; no production header changes in this stage.
6. Record each finding with evidence, severity, fix, test, and rollback path. Require review before merge or deployment.

## Explicit exclusions and remaining gates

No live exploit testing, destructive testing, production scanning, real payment or payout, or real customer data access was performed. No credential rotation, Auth leaked-password setting change, firewall mode change, production application deployment, or production alias change was performed. A dedicated isolated staging environment is still unavailable; the Vercel preview points to production Supabase. Full regression coverage for customer/agent/operator/finance/insurer/B2B roles, tenant isolation, claims, policies, storage, wallet, payments, and webhooks remains a release gate. Do not merge or promote this audit branch until current CI finishes successfully and those environment-dependent checks can be run safely.
