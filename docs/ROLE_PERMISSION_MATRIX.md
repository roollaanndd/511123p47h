# SurePath — Role & Permission Matrix

> Status: source-derived working matrix, not a substitute for runtime authorization tests.
> Baseline: branch `docs/product-technical-blueprint-2027`, reviewed 3 January 2027.
> Scope: roles and trust boundaries visible in the repository. Live database policies and deployed Edge Function versions must still be checked before a production access decision.

## 1. Authoritative rules

1. A visible route, disabled button, or hidden menu is not an authorization boundary. The server-side action guard and database policy are authoritative.
2. Supabase Auth JWT, insurer-session credentials, and public review tokens are separate credentials. Do not treat them as interchangeable.
3. `INSURANCE_ADMIN` is not SurePath staff. It is excluded from the staff/admin helper and uses the insurer portal and insurer-scoped access.
4. `OPERATOR` is an operational role, not a finance role. It may use selected operational queues but must not receive money, commission, wallet, insurer-credential, or partner-configuration authority merely because a broad dispatcher flag includes it.
5. A role label in a UI or document is not evidence that a role can perform every action in that domain. Confirm the exact action handler and guard.

## 2. Role matrix (high-level)

| Role | Product surface / scope | Permitted responsibility evidenced in source | Explicit restrictions / verification |
|---|---|---|---|
| `MASTER_ADMIN` | Admin | Core admin operations; privileged user, insurer, configuration and finance actions where the handler permits | Still subject to action-specific validation, audit and database constraints |
| `ADMIN` | Admin | Core admin operations and selected platform configuration | Not every admin action is automatically allowed; inspect action guard |
| `FINANCE` | Admin finance workspace | Finance actions and finance reporting where included in `FINANCE_ROLES` | Not equivalent to core admin for insurer credentials or OJK rate configuration |
| `FINANCE_MANAGER` | Admin finance workspace | Finance actions and approval scope as implemented | Approval level must be checked per withdrawal action |
| `FINANCE_DIRECTOR` | Admin finance workspace | Finance actions and approval scope as implemented | Approval level must be checked per withdrawal action |
| `OPERATOR` | Admin operational workspace | Operational queues (orders, claims, agent verification) where explicitly allowed | Excluded from `FINANCE_ROLES`; do not grant commission/wallet/withdrawal or insurer-credential/configuration actions |
| `MARKETING` | Marketing workspace | Marketing CRM and assigned agent/subtree workflows where explicitly allowed | No platform-wide finance authority; exact action scope requires handler-level verification |
| `AGENT` | Agent app | Own profile, clients, quotes/orders, claims, commissions/wallet views and withdrawal request flows where permitted | Ownership, verification/trust, status and balance checks apply; no cross-agent access |
| `B2B_CLIENT` | B2B portal | Own company submissions, quotes, batch/unit and document workflows | Tenant ownership and file-path binding are mandatory; cannot directly set trusted status, pricing or final insurer decision |
| `INSURANCE_ADMIN` | Insurer portal | Insurer-scoped review, claims and policy-document workflows | Not SurePath staff; access must be scoped to linked `insurer_id`; do not include in generic admin/staff helpers |
| Public visitor | Public website | Public content and explicitly public actions | No access to private customer, agent, insurer or financial records |

## 3. Important implementation distinctions

### 3.1 Shared auth helper versus data-gateway dispatcher

The repository contains two related but non-identical role lists:

- `supabase/functions/_shared/auth.ts` defines `ADMIN_ROLES` as `MASTER_ADMIN`, `ADMIN`, `FINANCE`, `FINANCE_MANAGER`, and `FINANCE_DIRECTOR`. It intentionally excludes `INSURANCE_ADMIN`.
- `supabase/functions/data-gateway/index.ts` defines a broader dispatcher `ADMIN_ROLES` that also includes `OPERATOR`, then separates `CORE_ADMIN_ROLES`, `RATE_ADMIN_ROLES`, and `FINANCE_ROLES`. `OPERATOR` is intentionally excluded from `FINANCE_ROLES`.

**Do not collapse these lists into one universal “admin” concept.** Their names are local implementation details and their meaning depends on the caller and handler. This difference is a required review item, not automatically a defect: confirm every consumer and the action-level guard before refactoring.

### 3.2 Insurer identity and scope

- `_shared/auth.ts` verifies a Supabase JWT through `auth.getUser()`, reads the caller's `sp_users` role, and extracts `insurer_id` from `app_metadata`.
- `data-gateway/index.ts` has insurer-specific public action names and imports `denyInsurerAccount` and insurer-scope helpers.
- `supabase/migrations/20261225040000_insurance_admin_scope.sql` removes `INSURANCE_ADMIN` from `public.is_admin()` and documents insurer access through the insurer portal.
- `supabase/migrations/20261218_b2b_access_hardening.sql` prevents an insurer-linked account from using generic B2B admin access across tenants.

A user role alone is insufficient to authorize insurer data. Verify the insurer link, requested resource's `insurer_id`, token/session validity, expiry/revocation and action scope.

### 3.3 B2B tenant boundary

- `supabase/functions/_shared/b2bAccess.ts` is the shared access helper.
- `20261218_b2b_access_hardening.sql` restricts B2B document and submission access and binds client document paths to the authenticated client's own folder and submission.
- Never trust a client-supplied `client_id`, folder prefix, insurer identifier or role without deriving or checking it against the authenticated caller and server-side record.

### 3.4 Money and withdrawal boundary

- `data-gateway/index.ts` defines `FINANCE_ROLES` separately from broad dispatcher admin roles.
- `20261213_production_readiness_rls_money.sql` removes direct client withdrawal insertion and restricts wallet debit/reversal RPCs to `service_role`.
- The migration's `reverse_withdrawal` checks for exactly one matching debit and rejects a duplicate reversal under a wallet row lock.

A UI approval is not a financial control. Enforce role, approval level, amount, current state, ledger consistency and idempotency on the server.

## 4. Credential types

| Credential | Used for | Required checks | Must not be treated as |
|---|---|---|---|
| Supabase Auth JWT | Signed-in app user calling protected Edge actions | Verify with Supabase Auth; resolve profile and role server-side; enforce ownership and action guard | Proof of insurer scope or permission to access arbitrary rows |
| Insurer portal session/token | Insurer-facing portal actions | Validate credential, linked insurer, expiry/revocation and resource insurer scope | Generic SurePath admin JWT |
| Public review token | Narrow insurer review link | Validate token, order binding, allowed decision/action, expiry and one-time/conflict behavior | General login or reusable insurer API credential |

Exact token storage, rotation and expiry semantics must be confirmed in the relevant current handlers before publishing an integration contract.

## 5. Action-level review checklist

For every sensitive action, record:

- action name and handler file;
- whether it is public, JWT-authenticated, insurer-token-authenticated, or cron/service-only;
- exact allowed roles (not just a boolean `isAdmin`);
- owner/tenant/insurer scope source;
- status and transition preconditions;
- money amount source and reconciliation;
- idempotency/replay protection;
- audit event and failure behavior;
- related RLS policy or service-role-only RPC;
- test covering allow, deny, cross-tenant and replay cases.

## 6. Known verification gaps

| Gap | Why it matters | Next evidence required |
|---|---|---|
| Complete role-to-action mapping | High-level roles do not describe each dispatcher action | Enumerate all `action` cases in `data-gateway/actions/*.ts` and capture exact guards |
| Live RLS parity | Repository migrations may not equal the currently deployed database state | Compare deployed `pg_policies`, grants, functions and migration history |
| Insurer credential lifecycle | Login, renewal, logout and revocation paths may differ | Review insurer login handlers and token tables/functions |
| Marketing scope | Assigned subtree semantics are action-specific | Review marketing action handler and tests |
| Finance approval matrix | Role names alone do not prove L1/L2/L3 approval authority | Review withdrawal handlers, approval RPCs and tests |
| Operator read/write split | Dispatcher-level inclusion is broader than intended operational scope | Audit every operator-allowed action and data projection |


## 6A. Live Supabase checks — 3 January 2027

Read-only inspection of the connected SurePath project confirms the following selected policies and function grants:

- `sp_policy_orders`, `sp_payments`, `sp_b2b_batches`, `sp_b2b_batch_items`, and `sp_manual_commission_requests` have live deny-all policies for direct anon/authenticated access.
- `sp_users` has self-read/self-update and admin policies. Self-update is row-scoped; the existence of a row policy does not establish that sensitive columns are safe to update. Column-level restrictions, triggers and gateway guards still need review.
- `sp_agent_wallets`, `sp_wallet_transactions`, and `sp_withdrawals` have agent-own SELECT and finance/admin ALL policies. These are not gateway-only tables; document them as direct RLS-controlled surfaces.
- `sp_claims` has owner SELECT and `is_admin()` ALL policies.
- B2B submissions/quotes/documents have client-owned read/write policies and admin policies. Insurer-linked identities are excluded from generic admin policies through `jwt_insurer_linked()`.

### Advisor warnings requiring investigation

Supabase's live advisor reports five public-schema SECURITY DEFINER functions executable by `authenticated`: `admin_signup_log(integer)`, `can_access_order_documents(text)`, `is_admin()`, `is_operator()`, and `is_staff()`. The predicate helpers may be intentionally callable by RLS. Do not revoke grants blindly: inspect each function body, its output disclosure, and policy dependencies, then add tests before narrowing grants. `admin_signup_log` and `can_access_order_documents` need explicit owner review.

Other live warnings: duplicate indexes on `sp_claims`, `pg_net` installed in `public`, 96 affected multiple-permissive-policy findings, and leaked-password protection disabled. These are current-project findings, not changes performed by this PR.

**Status:** live RLS parity has now been sampled for the listed tables, but exhaustive action-by-action role mapping and full policy/grant review remain open.

## 7. Source references

- `supabase/functions/_shared/auth.ts` — JWT verification, profile role lookup, `ADMIN_ROLES`, `adminOnly`.
- `supabase/functions/data-gateway/index.ts` — dispatcher, `PUBLIC_ACTIONS`, role lists and action handler routing.
- `supabase/functions/_shared/b2bAccess.ts` — B2B access helper.
- `supabase/functions/_shared/insurerAccount.ts` — insurer-account denial/scope helper.
- `supabase/functions/_shared/operatorScope.ts` — operator scope helpers.
- `supabase/migrations/20261225040000_insurance_admin_scope.sql` — insurer role separation and `is_admin()`.
- `supabase/migrations/20261218_b2b_access_hardening.sql` — B2B tenant and document access hardening.
- `supabase/migrations/20261213_production_readiness_rls_money.sql` — withdrawal and wallet RPC restrictions.
- `docs/API_REFERENCE.md` — existing action inventory; treat as a secondary index until reconciled action-by-action with current handlers.

---
This matrix is a documentation baseline. It is not proof that production permissions are correct. Do not widen access based on this document alone.


### Function-body review — 3 January 2027

A read-only query of the live definitions confirms the five advisor-flagged functions all set an empty `search_path` and are owned by `postgres`. Their bodies have materially different purposes:

| Function | Observed body behavior | Assessment / follow-up |
|---|---|---|
| `admin_signup_log(integer)` | Clamps the requested window to 1–90 days; checks the caller's `sp_users` role is `MASTER_ADMIN` or `ADMIN` and that the account is not suspended or pending deletion; then returns signup event and person metadata, capped at 5,000 events. | **Sensitive admin reporting.** The internal role gate is present and the window/output are bounded. Authenticated EXECUTE is not itself proof of unauthorized disclosure because non-admin calls raise `42501`. Still verify that every returned field is appropriate for all `ADMIN` users, and test missing-profile/email fallback behavior. |
| `can_access_order_documents(text)` | Returns a boolean when the order number belongs to the caller as agent/client, or `public.is_admin()` is true. | **Narrow authorization predicate.** It exposes a boolean, not document contents. Verify that order numbers are not guessable at scale and that every document download path also checks this predicate or an equivalent server-side scope. |
| `is_admin()` | Returns whether `auth.uid()` maps to one of the admin/finance roles in `sp_users`. | **Likely intentional RLS helper.** Boolean role disclosure only; retain only if needed by policies/functions and test null/anonymous behavior. |
| `is_operator()` | Returns whether `auth.uid()` maps to `OPERATOR`. | **Likely intentional RLS helper.** Boolean role disclosure only; retain only if needed by policies/functions and test null/anonymous behavior. |
| `is_staff()` | Returns `is_admin() OR is_operator()`. | **Likely intentional RLS helper.** Boolean staff-status disclosure only; confirm actual policy dependencies before changing grants. |

All five functions use `SECURITY DEFINER` with an explicit empty search path and schema-qualified table/function references in the inspected definitions. This reduces search-path hijacking risk, but does not remove the need to minimize EXECUTE grants. Do not change grants until policy dependencies and application RPC callers are inventoried.

**Recommended disposition:** no immediate revoke based solely on the advisor warning. Keep the finding open for owner sign-off; add regression tests for admin/non-admin/anonymous calls, cross-user order numbers and document-download enforcement. `admin_signup_log` is the highest-sensitivity function in this set because it returns signup metadata, despite its internal role check.

