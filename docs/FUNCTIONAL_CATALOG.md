# SurePath — Functional & Technical Function Catalog

**Baseline:** repository `main` inspected 3 January 2027.  
**Purpose:** map user-visible functions to implementation boundaries and expected responsibilities.  
**Important:** this is a domain/module catalog, not a promise that every provider integration is configured or every action is deployed in production.

## 1. How to read this catalog

- **UI** = screen/component where the user initiates or sees the function.
- **Client service** = frontend adapter that calls backend.
- **Gateway / Edge** = server-side entry point and domain logic.
- **Database** = tables, constraints, policies, or RPCs involved.
- **External** = third-party service.
- Exact action names and parameter shapes must be checked against the current code/API reference before implementation. This catalog intentionally avoids inventing request schemas.

## 2. Shared platform functions

| Capability | User-visible behaviour | Implementation boundary | Key controls |
|---|---|---|---|
| Route resolution | Opens the correct portal and page | `App.tsx`, `src/app/routes/*`, route helpers | Role and allowed-app routing; deep-link rewrites |
| Session restore | Resume valid session or return to login | `App.tsx`, Supabase Auth services | No guessed role on transient failure |
| Profile bootstrap | Read/create user's SurePath profile | `ensure_profile`, `get_my_profile`, `actions/users.ts` | Verified JWT identity; explicit role; idempotent |
| Terms acceptance | Show terms gate and record acceptance | `TermsModal`, terms gateway actions | Record version/time and actor |
| Multi-app access | Let permitted user select workspace | `sp_users.allowed_apps`, role routing | Server checks remain authoritative |
| Notifications | Show in-app and selected outbound alerts | notification actions, Realtime, email/WhatsApp helpers | Recipient scope, dedupe, channel state |
| Activity trail | Record meaningful action and result | `_shared/trail.ts`, activity modules | Redact secrets, KTP, phone and sensitive payload |
| Rate limit | Throttle risky/public operations | `_shared/rateLimit.ts`, `sp_rate_limits`, RPC | Fail closed on unexpected DB errors |
| Feature gate | Hide/disable restricted capability | feature service + server enforcement | UI gate is not security boundary |

## 3. Agent / Mitra functions

| Function group | Expected behaviour | Primary implementation |
|---|---|---|
| Agent dashboard | Portfolio, quick actions, order/commission summaries | `components/agent/AgentPortal.tsx` and dashboard modules |
| Quote builder | Select product, insurer, coverage and insured/vehicle data | Agent quote components, quotation services |
| OJK premium calculation | Calculate base premium and expansions from approved rate table | `services/ojkRates.ts`, `_shared/ojk.ts` |
| Insurer comparison | Show enabled insurer products and available attributes | insurer product catalogue actions |
| Client CRM | Create/read/update permitted agent-owned client records | client services and gateway users/actions |
| Order submission | Persist order after server-side validation | `actions/orders.ts`, `create_policy_order` |
| Order status | List own order and revisions; display next action | `get_my_orders`, order actions |
| Document upload | Upload permitted documents and associate to order | document/R2 actions and storage |
| Claims intake | Submit FNOL and evidence for eligible policy | `actions/claims.ts` |
| Commission | Show earned/paid commission ledger | commission actions, `sp_commissions` |
| Wallet | Show balance and immutable transactions | wallet actions, `sp_agent_wallets`, `sp_wallet_transactions` |
| Withdrawal | Request and track bank disbursement | wallet actions, withdrawal RPCs and provider integration |
| Network / downline | Show permitted upline/downline and leaderboard | agent and tier actions |
| Coins / rewards | View, earn, redeem within configured rules | coin ledger and RPC/actions |
| Pathy assistant | Explain, guide and help prepare tasks | Pathy components and AI Edge Functions; advisory only |

## 4. Policy quotation and underwriting functions

| Function | Responsibility | Required server-side validation |
|---|---|---|
| Vehicle lookup | Resolve make/model/year and market value | Validate source, year and supported category |
| STNK OCR | Extract plate/vehicle fields from document | Treat OCR output as untrusted; confirm/correct fields |
| KYC extraction | Assist extraction from identity document | Minimise PII, validate format, restrict retention/access |
| Premium calculation | Apply OJK region/rate, coverage, sum insured, add-ons and fees | Recalculate with canonical server rule; persist quote snapshot |
| Insurer product selection | Present enabled products and terms | Product must be active and valid for vehicle/period |
| Underwriting evaluation | Evaluate insurer-configured rules | Server evaluates rules; client cannot submit its own verdict |
| Survey photo validation | Validate expected image slots and evidence | File type/size, order/ownership, token, duplicate/hash checks |
| AI photo scoring | Provide evidence score or review recommendation | Advisory signal; thresholds/config must be approved and versioned |
| Manual survey route | Move to manual/video/physical review when required | Persist reason, assignment and status |
| Discount | Apply allowed discount | Enforce configured cap and commission-funded rule server-side |
| Quote summary | Present breakdown and insurer choice | Display values from same calculation snapshot as order |

## 5. Order, payment and insurer functions

| Function group | Responsibility | Main implementation |
|---|---|---|
| Create order | Create order with server-derived ownership and financial values | `actions/orders.ts` |
| Read own orders | Return orders scoped to caller | `get_my_orders` and ownership filters |
| Cancel order | Cancel eligible own order | `cancel_my_order` |
| Revise/resubmit | Update only permitted fields and preserve revision history | `actions/orderRevision.ts` |
| Create/reuse invoice | Verify order owner, payable status, consent, amount; create or reuse provider invoice | `create-xendit-invoice`, `_shared/xenditOrderInvoice.ts` |
| Payment webhook | Verify callback secret, claim payment state, verify amount and run downstream effects | `xendit-webhook` |
| Reconcile payment | Resolve missing/duplicate/mismatched provider and database states | Payment/admin finance actions (verify exact available action) |
| Admin review | Approve, reject or request information | order decision/admin modules |
| Insurer review | Scoped approve/reject/request information | insurer actions and review token |
| Policy issuance | Attach insurer-issued policy number/document and transition to issued | authorised admin/insurer action |
| Notifications | Tell relevant agent/admin/insured about state changes | notification/email helpers |

**Payment invariants**
- Never trust browser redirect as payment evidence.
- Never trust client-supplied amount or order owner.
- Validate callback token/signature using provider contract.
- Use idempotency and concurrency-safe state transitions for invoice creation and webhook processing.
- Reconcile provider amount to the server-side order/batch amount.
- Ensure downstream commission/wallet effects can be retried or repaired without duplicate credits.

## 6. Claims functions

| Function group | Responsibility | Main implementation |
|---|---|---|
| Claim eligibility | Confirm policy and claimant association | claims gateway action |
| FNOL | Capture incident facts and chronology | claim intake UI and `actions/claims.ts` |
| Evidence upload | Upload photos, receipts and supporting documents | document/storage services |
| AI assistance | Extract/describe evidence or estimate relevant fields | AI claim functions; advisory |
| Submit claim | Persist claim after validation | claims action and DB |
| Operations review | Review evidence, request missing information | Admin/operator claims queue |
| Insurer decision | Record authorised decision | insurer decision actions |
| Claim status | Display permitted status and timeline | claims read actions and notifications |

## 7. B2B functions

| Function group | Responsibility | Main implementation |
|---|---|---|
| Corporate profile | Identify corporate account and scope | B2B profile services and `sp_users` |
| Product selection | Choose available group/fleet product | B2B components and product catalogue |
| Fleet import | Upload and validate multiple vehicle rows | B2B bulk components and batch actions |
| Row validation | Return per-row errors and accepted records | `actions/b2bBulk.ts` and related actions |
| Batch submission | Create batch and submissions | B2B gateway modules |
| Quote handling | Receive, view, accept or reject insurer quote | B2B quote actions |
| Document management | Upload and retrieve company-scoped documents | B2B document actions and storage |
| Batch invoice/payment | Collect one payment for batch and reconcile total | payment functions and webhook |
| Policy fulfilment | Track insurer master policy and unit-level issuance | B2B batch and insurer actions |

## 8. Insurer and Admin functions

### Insurer portal
- Authenticate using insurer bearer token; validate expiry, revocation and insurer scope.
- List insurer-scoped order and claim queues.
- Inspect submission and evidence.
- Approve, reject or request additional information with required notes.
- Upload policy document and provide issuance details.
- View relevant payments/claims and profile settings where enabled.
- Write activity log entries for material actions.

### Admin / Finance / Operator
- Admin: platform configuration, user/agent management, insurer/product settings, order workflow, notification and audit.
- Finance: payment/commission reports and withdrawal approvals according to role tier.
- Operator: limited operational queues, partner verification and document handling; no money authority.
- Marketing: scoped CRM and agent subtree, no broad administrative/finance permission.
- Master Admin: high-privilege settings and role controls.

## 9. Integration catalogue

| Integration | Use | Failure handling / verification |
|---|---|---|
| Supabase Auth | User authentication | Invalid/expired session -> re-auth; rate limit and auth configuration verified separately |
| Supabase PostgreSQL | Operational data | Pooling, migrations, backups, restore and RLS verified |
| Supabase Storage / object storage | Photos, KYC, policies, documents | Signed URL expiry, MIME/size, ownership and retention checks |
| Xendit | Invoice and disbursement | Webhook verification, idempotency, amount reconciliation, sandbox test |
| Resend | Transactional email | Retry, delivery status and template configuration |
| WhatsApp/Fonnte | OTP and operational notifications | Rate limit, provider failure, channel opt-out/configuration |
| Telegram | Admin alerts | Non-blocking delivery but observable failure |
| AI provider(s) | OCR, photo analysis, assistant | Timeouts, quotas, safe fallback, prompt/output validation, no binding decisions |
| Vercel | Frontend deployment | Preview/prod environment separation, deployment rollback and route smoke test |
| Supabase Edge Functions | Server execution | Version tracking, deployment verification, logs and health checks |

## 10. Database domain map

Key tables identified in repository documentation include:

| Domain | Tables / records |
|---|---|
| Identity | `sp_users`, Auth users, profile and signup records |
| Orders | `sp_policy_orders`, order revision fields/history |
| Payments | `sp_payments` |
| Commission | `sp_commissions`, `sp_policy_revenue` |
| Wallet | `sp_agent_wallets`, `sp_wallet_transactions`, `sp_withdrawals` |
| Claims | `sp_claims`, evidence/document records |
| Insurer | `sp_insurers`, `sp_insurer_products`, `sp_insurer_auth_tokens`, `sp_review_tokens` |
| B2B | `sp_b2b_batches`, `sp_b2b_batch_items`, submissions, quotes and documents |
| Notifications | `sp_notifications`, `sp_admin_notifications` |
| Security/observability | `sp_rate_limits`, `sp_activity_log`, `sp_insurer_activity_log`, trail records |

This is a domain map, not a complete schema. Consult `docs/DATABASE_STATE.md` and actual migrations before any DB change. Production schema may differ from repository migrations.

## 11. API contract conventions

Gateway requests use a JSON envelope:

```json
{
  "action": "action_name",
  "params": {}
}
```

Typical response shapes are `{ "data": ... }` or `{ "error": ... }`, with HTTP status used for success/failure semantics. Exact payload schemas must come from current action implementation and `docs/API_REFERENCE.md`.

Common response expectations:
- 400: invalid/missing input;
- 401: missing/invalid authentication;
- 403: role, ownership, trust or scope denied;
- 404: record/token not found;
- 409: state conflict / not payable / already decided;
- 410: expired resource/token where applicable;
- 429: rate limit;
- 5xx: unexpected or unavailable service.

Do not leak SQL errors, provider credentials, raw identity documents, or full third-party payloads.

## 12. Engineering checklists

### New feature checklist
- [ ] Persona, role, route and problem defined.
- [ ] User journey and screen states documented.
- [ ] Action contract and owner/role rules defined.
- [ ] DB schema/RLS/migration impact reviewed.
- [ ] Input validation and response allowlist defined.
- [ ] Audit, PII, retention and consent impact reviewed.
- [ ] Provider and failure/retry behaviour defined.
- [ ] Unit, integration, negative-auth and E2E tests added.
- [ ] Monitoring, rollback and operational handover documented.

### Change to money / policy / claims
- [ ] Server is the source of truth.
- [ ] Unique reference and idempotency strategy defined.
- [ ] Concurrent requests and webhook replay tested.
- [ ] Reconciliation and manual exception queue defined.
- [ ] No direct client writes to money or decision tables.
- [ ] Role/tenant isolation tested with two or more synthetic identities.

### Release checklist
- [ ] Isolated staging environment verified.
- [ ] Migration state checked against target database.
- [ ] CI quality gates passed.
- [ ] Web and Android (if affected) smoke tests passed.
- [ ] Provider sandbox test passed.
- [ ] Backup/restore and rollback path understood.
- [ ] Deployment health, logs and user journeys checked after release.
