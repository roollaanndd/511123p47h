# SurePath — API Contract Catalog

> **Status:** source-derived contract inventory; not a generated OpenAPI specification.
> **Repository baseline:** `docs/product-technical-blueprint-2027`, inspected 3 January 2027.
> **Gateway:** Supabase Edge Function `data-gateway`.
> **Important:** this document records the contract shape and source ownership. It does not claim every action's full parameter schema has been exhaustively documented or that the deployed function matches this branch.

## 1. Gateway envelope

### Request

All application actions are dispatched to the `data-gateway` Edge Function using a JSON request body:

```http
POST /functions/v1/data-gateway
Content-Type: application/json
Authorization: Bearer <Supabase access token>  # when required by the action
```

```json
{
  "action": "get_my_profile",
  "params": {}
}
```

- `action` selects a handler branch.
- `params` is the action-specific input object.
- The dispatcher applies CORS, authentication/token routing, rate limits, activity/trail instrumentation and domain dispatch.
- Some public-facing actions accept narrow credentials in `params`; being listed in `PUBLIC_ACTIONS` is not proof that the operation is anonymous.

### Response

Domain handlers return an `ActionResult` (body and optional status); the dispatcher serializes it as JSON. Common observed shapes include:

```json
{ "data": { "id": "..." } }
```

```json
{ "error": "Forbidden" }
```

```json
{ "success": true }
```

Do not assume every action uses the same wrapper. Some legacy and public flows return domain-specific fields such as `sent`, `token`, `expires_at`, or status metadata. Check the exact handler branch before generating a typed client.

## 2. Authentication classes

| Class | Credential / validation | Example action families | Contract rule |
|---|---|---|---|
| Supabase user JWT | `Authorization: Bearer <JWT>`, verified via Supabase Auth; caller profile and role resolved server-side | profile, orders, claims, agent, wallet, admin, B2B client | Require server-side role and owner/tenant checks; never trust caller-supplied role or owner ID |
| Public, token-bound | No normal user JWT required by dispatcher; action validates a specific HMAC/review token or public code | public policy, SPPA, quotation, insurer review links | Token must be scoped to one resource and action, with expiry and replay/conflict rules where applicable |
| Insurer portal credential | Insurer login/session token passed to insurer action; validated in insurer domain code | insurer dashboard, review, decision, payments, claims, policy uploads, B2B submissions | Validate insurer identity and resource `insurer_id`; do not treat as SurePath staff JWT |
| Public intake / rate-limited | Public request with validation, anti-abuse and rate limits | contact lead, password reset, signup/login-code request | Avoid account enumeration; validate input and enforce rate limits |
| Server/service-only | Internal server context, scheduled job or service-role operation | sensitive financial RPCs, internal maintenance and selected system flows | Never expose service credentials or service-only operations to browser clients |

**Critical distinction:** `PUBLIC_ACTIONS` in `data-gateway/index.ts` is a dispatcher allowlist. The actual credential check may occur inside the target handler. Examples include insurer login, review-token decisions, public policy tokens, public SPPA links and public quotations.

## 3. Dispatcher public-action inventory

The following action names are present in the inspected `PUBLIC_ACTIONS` set in `supabase/functions/data-gateway/index.ts`:

### Public intake and account access
- `submit_contact_lead`
- `request_password_reset`
- `request_email_login_link`
- `register_with_email`
- `resend_signup_verification`
- `email_unsubscribe`

### Insurer login and portal
- `insurer_request_login_code`
- `insurer_verify_login_code`
- `get_insurer_review`
- `submit_insurer_decision`
- `get_insurer_dashboard`
- `insurer_logout`
- `insurer_submit_decision_authed`
- `insurer_list_payments`
- `insurer_list_claims`
- `insurer_claim_photos`
- `insurer_update_claim`
- `insurer_upload_policy`
- `insurer_policy_request_upload_url`
- `insurer_list_order_documents`
- `insurer_logo_request_upload_url`
- `insurer_update_profile`

### Public quote and customer approval
- `get_public_quotation`
- `confirm_public_quotation`
- `get_public_policy`
- `get_public_sppa`
- `confirm_public_sppa`

### Insurer B2B / bulk fleet
- `insurer_list_bulk_batches`
- `insurer_list_batch_units`
- `insurer_bulk_request_upload_url`
- `insurer_upload_bulk_master_policy`
- `insurer_list_b2b_submissions`
- `insurer_submit_b2b_quote`

This is the dispatcher allowlist, not a statement that each action is unauthenticated. For example, insurer actions validate insurer session tokens, while public policy/SPPA/quotation actions validate resource-specific tokens or codes in their domain handlers.

## 4. Domain handler map

The dispatcher imports domain modules from `supabase/functions/data-gateway/actions/`. This map describes source ownership and representative action names confirmed in the current branch. It is not a promise that the examples are the only actions in each module.

| Domain module | Responsibility | Representative source actions |
|---|---|---|
| `users.ts` | User profile, agreements, referral and profile maintenance | `get_my_profile`, `ensure_profile`, `update_my_profile`, `accept_agreement`, `apply_referral`, `record_tc_acceptance` |
| `orders.ts` | Policy order lifecycle, order reads, payment reads, admin order operations | `create_policy_order`, `get_my_orders`, `cancel_my_order`, `admin_list_orders`, `admin_update_order`, `get_public_policy` |
| `claims.ts` | Individual claims intake and operations | `get_my_claims`, `submit_claim`, `admin_list_claims`, `admin_update_claim` |
| `wallet.ts` | Agent statistics, coins, withdrawals and withdrawal operations | `get_agent_stats`, `agent_request_withdrawal`, `admin_approve_withdrawal`, `admin_reject_withdrawal`, `award_coins`, `redeem_coins` |
| `insurers.ts` | Insurer catalogue, insurer administration, insurer portal actions and insurer decisions | `list_active_insurers`, `get_insurer_review`, `submit_insurer_decision`, `insurer_list_claims`, `insurer_upload_policy` |
| `insurerLogin.ts` | Insurer email-code login | `insurer_request_login_code`, `insurer_verify_login_code` |
| `agents.ts` | Agent administration, verification and agent-related lists | `admin_list_pending_agents`, `admin_get_agent_detail`, `admin_verify_agent`, `admin_list_agents` |
| `admin.ts` | Admin users, platform statistics, finance and audit views | `admin_list_users`, `admin_update_user`, `admin_activity_log`, `admin_financial_reports` |
| `marketing.ts` | Marketing CRM and assigned-agent workflows | `marketing_list_agents`, `marketing_dashboard_summary`, `marketing_assign_agent`, `get_my_handler` |
| `tiers.ts` | Agent tier definitions and approval workflow | `get_tier_definitions`, `admin_assign_agent_tier`, `admin_approve_tier_request` |
| `financeRevenue.ts` | Insurer finance terms and policy revenue | `admin_list_insurer_finance_terms`, `admin_upsert_insurer_finance_terms`, `admin_policy_revenue_report` |
| `manualCommission.ts` | Manual commission request and four-eyes approval | `finance_request_manual_commission`, `admin_list_manual_commission_requests`, `master_decide_manual_commission` |
| `b2bBulk.ts` | B2B bulk fleet batch, quote and insurer routing | `b2b_bulk_create_batch`, `b2b_bulk_list_batches`, `b2b_decide_quote`, `admin_b2b_bulk_issue` |
| `b2bClaims.ts` | B2B fleet unit claims | `b2b_claim_units`, `b2b_list_claims`, `b2b_submit_claim`, `b2b_answer_claim` |
| `quotations.ts` | E-quotation creation and public confirmation | `save_quotation`, `get_public_quotation`, `confirm_public_quotation` |
| `documents.ts` | Validated uploads, document registry and signed downloads | `upload_validated_document`, `orders_attach_documents`, `documents_signed_url`, `documents_list` |
| `notifications.ts` | User and admin notifications | `get_my_notifications`, `mark_my_notification_read`, `admin_list_notifications` |
| `sppa.ts` | SPPA link creation, public acceptance and agent attestation | `create_sppa_link`, `get_public_sppa`, `confirm_public_sppa`, `record_sppa_agent_attestation` |
| `accountDeletion.ts` / `accountFilePurge.ts` | Account deletion requests and controlled file cleanup | Verify exact action names and lifecycle in both handlers before integration |
| `agentKyc.ts` / `agentPin.ts` | Agent KYC and PIN-related workflows | Verify exact action names and credential handling in the handler |
| `b2bSettings.ts` / `clayFields.ts` | B2B settings and configurable field metadata | Verify action-specific tenant and admin checks |
| `contactLeads.ts` / `welcome.ts` | Contact lead and welcome/onboarding support | Verify public vs authenticated route per action |
| `emailCrm.ts` / `emailUnsubscribe.ts` / `signupEmail.ts` / `passwordReset.ts` | Email CRM, unsubscribe, signup and account access | Public intake actions are rate-limited and must not reveal account existence |
| `mitraAccounts.ts` / `clientLink.ts` | Agent/partner account and customer linking | Verify caller ownership and identity matching |
| `orderDecision.ts` / `orderRevision.ts` / `orderWrite.ts` | Order decision/revision/write helpers | Helpers may not be directly callable gateway actions |
| `r2.ts` / `workshopPartners.ts` / `trail.ts` | Object storage, workshop partner and audit trail operations | Verify signed URL scope, access checks and audit behavior |
| `types.ts` | Shared gateway context and action result types | Internal types, not an API endpoint |

## 5. Contract examples confirmed in source

These examples illustrate the request envelope. They are intentionally not full schemas; required fields and response fields must be confirmed from the named handler branch.

### Read own profile
```json
{ "action": "get_my_profile", "params": {} }
```
Source: `actions/users.ts`. User JWT required; profile is resolved from the authenticated caller.

### Create a policy order
```json
{ "action": "create_policy_order", "params": { "...": "action-specific order fields" } }
```
Source: `actions/orders.ts`. Do not accept a client-calculated premium or ownership claim as authoritative; server-side validation and trust gates apply.

### Submit a claim
```json
{
  "action": "submit_claim",
  "params": {
    "claim_type": "...",
    "description": "...",
    "location": "...",
    "amount_estimated": 0
  }
}
```
Source: `actions/claims.ts`. Caller identity and order/policy association must be validated server-side.

### Request agent withdrawal
```json
{ "action": "agent_request_withdrawal", "params": { "...": "action-specific withdrawal fields" } }
```
Source: `actions/wallet.ts`. Amount, balance, ledger debit, approval and duplicate/reversal protections are server responsibilities.

### Confirm public SPPA
```json
{ "action": "confirm_public_sppa", "params": { "...": "SPPA token and action-specific confirmation fields" } }
```
Source: `actions/sppa.ts`. The token is a narrow public resource credential; it is not a user login token.

## 6. Error and status handling

The gateway and domain handlers use HTTP status codes including:
- `400` for invalid/missing parameters;
- `401` for missing or invalid credentials;
- `403` for authenticated but unauthorized actions;
- `404` for missing resources;
- `409` for state/version conflicts or duplicate/conflicting operations;
- `429` for rate limiting;
- `5xx` for server/dependency failures.

These are common observed categories, not a complete error-code registry. Client code should:
1. treat non-2xx as failure even if a body exists;
2. display safe, user-facing messages rather than raw provider/database errors;
3. preserve request identifiers when present for support diagnostics;
4. never retry non-idempotent money, insurer-decision or issuance operations blindly;
5. refresh resource state after a conflict before retrying.

## 7. Security and correctness invariants

- **Authentication:** verify Supabase JWT using Supabase Auth; do not decode and trust client claims alone.
- **Authorization:** action-specific server-side role checks are required; a generic `isAdmin` flag is not sufficient for every admin action.
- **Ownership:** derive the caller's profile/agent/client scope server-side. Reject cross-agent and cross-tenant access.
- **Insurer scope:** validate insurer credential and compare requested order/claim/submission to the linked insurer.
- **Public tokens:** validate token purpose, resource binding, expiry and allowed transition; never use a review/SPPA/policy token as a general session.
- **Money:** use server-side calculations and ledger-backed state; browser redirects or UI state are not proof of payment.
- **Uploads:** validate content type/signature, ownership and folder path; use short-lived signed URLs for reads where appropriate.
- **Audit:** sensitive decisions and money changes must leave attributable audit/trail records without logging secrets or document contents.
- **Idempotency:** protect webhook, wallet, withdrawal, issuance and bulk-import operations from duplicate/replayed requests.

## 8. Gaps before this can become a typed API specification

| Gap | Current state | Required next work |
|---|---|---|
| Full action parameter schemas | Existing `docs/API_REFERENCE.md` is a secondary/legacy inventory and has drifted | Extract each current handler branch's required/optional fields, types, validation and defaults |
| Exact response schemas | Handlers return different legacy and modern shapes | Add response examples and TypeScript/Zod schemas per action |
| Complete action inventory | Directory and dispatcher are mapped; only selected domain action names are enumerated here | Enumerate every `case` and any dynamic dispatch in all current modules |
| Per-action authorization | Some representative guards are reviewed; no full guard matrix here | Record exact role, token, owner and tenant checks per action |
| Error-code registry | Common HTTP classes are described | Catalogue stable machine-readable error codes and retry semantics |
| Deployed parity | Repository branch only | Compare deployed Edge Function version, secrets presence (never values), and migration state |
| Client compatibility | Not established by this document | Generate typed client contracts and run contract tests against isolated staging |

## 9. Source files reviewed

- `supabase/functions/data-gateway/index.ts` — dispatcher, `PUBLIC_ACTIONS`, CORS, auth and handler routing.
- `supabase/functions/data-gateway/actions/types.ts` — `GatewayContext` and `ActionResult`.
- `actions/users.ts`, `orders.ts`, `claims.ts`, `wallet.ts`, `insurers.ts`, `insurerLogin.ts`, `agents.ts`, `admin.ts`, `marketing.ts`, `tiers.ts`, `financeRevenue.ts`, `manualCommission.ts`, `b2bBulk.ts`, `b2bClaims.ts`, `quotations.ts`, `documents.ts`, `notifications.ts`, and `sppa.ts`.
- `docs/API_REFERENCE.md` — historical action inventory; reconcile against current handlers before treating it as authoritative.

---
**Implementation rule:** update this catalog in the same pull request as a gateway action change. Do not publish credentials, token values, personal data, raw insurer keys or service-role material in examples.
