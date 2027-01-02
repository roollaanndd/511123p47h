# SurePath Security Audit — 2027-01-03

## Scope and safety

Repository reviewed: `roollaanndd/511123p47h`  
Base commit: `e5cec4070544226cd6673a5e40ff22047bf8af77`  
Review type: source-code and existing CI review only.

No Decepticon or other active scanner was run. No production endpoint was probed. No customer, agent, payment, wallet, webhook, or database state was changed. No migration was applied and no deployment was triggered. Existing CI results are evidence from GitHub Actions, not tests executed in this review session.

## Existing controls observed

- Gateway actions validate Supabase identity and enforce role checks.
- Withdrawal approvals are finance-role gated, tiered from the withdrawal row, and use conditional status updates to prevent two approvers claiming the same stage.
- Withdrawal rejection is limited to pending states. A matching wallet debit is checked before reversal; the SQL reversal RPC also checks for exactly one debit and prevents a second reversal while holding a wallet row lock.
- Withdrawal creation checks agent role, verification, terms acceptance, KYC documents, rate limits, amount, bank code, and account-number format before calling the debit RPC.
- B2B access hardening has tests for insurer-linked staff separation, submission document path checks, and removal of a broad storage upload policy.
- DOKU callback signatures use HMAC-SHA512 and timing-safe comparison; payment updates include a not-already-PAID condition and order transitions are conditionally claimed.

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

### F-07 — Edge Function deployment reconciliation
**Priority: Medium / operational verification.**

A GitHub Actions Edge Function deployment run on 2026-12-31 was recorded as failed at the deploy step. The latest reviewed main commit had passing CI/security workflows, but that alone does not establish which Edge Function versions are currently deployed.

**Action:** Compare deployed Supabase function versions with the intended commit using the Supabase dashboard or deployment records. Do not redeploy until the cause and current production state are understood.

## Existing CI evidence

At the reviewed main commit, the recorded GitHub Actions results were successful for:
- Unit tests, quality checks, Edge Function type checks, and browser smoke tests.
- Secret scanning, CodeQL JavaScript/TypeScript analysis, and runtime dependency audit.
- Android and iOS native builds.

These are existing workflow results. They are not evidence that this review ran those suites again or that production runtime behavior has been verified.

## Safe next-stage test plan

1. Create or identify a dedicated non-production Supabase project and test accounts for customer, agent, operator, finance, insurer, and B2B client roles.
2. Run unit/type/build/secret/dependency checks on the audit branch.
3. Add deterministic tests for authorization boundaries, tenant isolation, webhook state transitions, withdrawal idempotency, ledger integrity, and upload policy enforcement.
4. Run integration tests only against synthetic records in the isolated environment.
5. Verify CSP changes in a Vercel preview; no production header changes in this stage.
6. Record each finding with evidence, severity, fix, test, and rollback path. Require review before merge or deployment.

## Explicit exclusions

No live exploit testing, destructive testing, production scanning, real payment or payout, real customer data access, migration execution, credential rotation, production configuration change, or production deployment was performed.
