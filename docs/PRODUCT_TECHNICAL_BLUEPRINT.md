# SurePath — Product & Technical Blueprint

**Baseline:** repository `main`, inspected 3 January 2027; app version recorded in `src/version.ts` (release notes through v2.115.0).  
**Status:** implementation reference and engineering guidance. This document does not authorize a feature, business-rule, design, schema, or production change.

## 1. Purpose

This blueprint gives Product, Design, Engineering, QA, DevOps, and future technical leadership one shared map of:
- product scope and user roles;
- application surfaces and navigation;
- core business journeys;
- frontend/backend boundaries;
- data ownership and integration responsibilities;
- security, reliability, and release expectations;
- how to verify a feature before declaring it complete.

It is written from repository evidence. A capability is labelled **Implemented** only when the repository describes or contains its implementation. **Restricted** means code exists but the surface or flow is currently closed/limited. **Planned** means not to be treated as shipped. **Verify** means code/docs are inconsistent or live configuration must be checked.

## 2. Product definition

SurePath is an Indonesian insurance distribution and operations platform connecting insurance agents, corporate clients, partner insurers, and internal operations. It supports product discovery and quotation, policy submission, payment collection, insurer review/issuance, claims intake, commission accounting, and agent withdrawal workflows.

SurePath is a technology/distribution platform, not an insurance risk carrier. Insurance coverage, underwriting acceptance, policy issuance, and claim decisions remain subject to the relevant licensed insurer and policy terms.

### Product principles
1. **Correctness before speed:** premium, payment, commission, wallet, and policy status must be derived or confirmed server-side.
2. **One source of truth:** avoid duplicate business rules across UI, Edge Functions, and database.
3. **AI assists; authorised parties decide:** AI output is a signal or recommendation, not an insurer's binding decision.
4. **Tenant and ownership isolation:** every record lookup or mutation must enforce the verified caller's ownership and role.
5. **No silent failure:** loading, empty, error, retry, and success states must be explicit.
6. **Indonesian-first:** customer-facing copy and operational guidance use clear Bahasa Indonesia.
7. **Traceability:** money, underwriting, insurer decisions, and sensitive administrative actions must be auditable.

## 3. Users, roles, and permissions

Role labels below describe product responsibilities. The server-side action guards are authoritative; never implement authorization by hiding a menu alone.

| Persona / role | Primary surface | Main responsibility | Important boundary |
|---|---|---|---|
| Public visitor | Website `/` | Learn about SurePath, products, technology, contact | No access to private records |
| Agent / Mitra (`AGENT`) | `/agapps` | Quote, submit orders, manage clients, view commissions/wallet, request withdrawal | Can access only own permitted portfolio; verification/trust gates apply |
| Corporate client (`B2B_CLIENT`) | B2B portal | Submit corporate/fleet requirements, manage quotes and documents | Tenant/company records must remain isolated |
| Insurer PIC (`INSURANCE_ADMIN`) | `/insurerapp`, review links | Review submissions/claims, request information, decide, upload policy documents | Scoped to linked insurer; token and scope checks apply |
| Operator (`OPERATOR`) | Admin workspace (v2.112.0) | Operational queues, agent/partner verification, order/claim administration | No money, commission, withdrawal, or finance authority |
| Admin (`ADMIN`, `MASTER_ADMIN`) | `/admin` | Platform operations, users, orders, insurers, configuration | Privileged actions require server-side checks and audit |
| Finance roles (`FINANCE`, `FINANCE_MANAGER`, `FINANCE_DIRECTOR`) | Finance workspace in `/admin` | Payments, commission, financial reports, tiered withdrawal approval | Access limited by finance role and approval level |
| Marketing (`MARKETING`) | `/marketingapp` / role workspace | Marketing CRM and assigned agent subtree | No platform-wide finance authority |

**Current route/role caveat:** the repository has evolved: Operator was moved into Admin in v2.112.0, while older documents still describe a separate Operator app. The current changelog and route/permission code must win over older descriptions. The customer portal is closed for now (v2.100.1); do not treat its older journey as currently available to end users.

## 4. Application surfaces and route map

| Surface | Route / entry | State | Notes |
|---|---|---|---|
| Public marketing website | `/` and public content routes | Implemented | Public education, partner/company/insurer entry points, lead capture |
| Agent app | `/agapps` (legacy aliases may redirect) | Implemented | Mobile-first partner workspace |
| Admin CMS / role workspaces | `/admin` and `/admin/*` | Implemented | Admin, finance, insurer-scoped and operator workspaces are permission-shaped |
| B2B portal | `/b2bapps/*` | Implemented | Corporate submissions, quotes, fleet workflows |
| Insurer portal | `/insurerapp` | Implemented | Token-authenticated partner portal |
| Insurer review page | `/review/:token` | Implemented | Restricted token-based review of an individual order |
| Customer portal | `/custapp` | Restricted / closed | Code and historical journey exist; entry is controlled by `isCustomerPortalOpen()` |
| Android app | Capacitor wrapper around shared web bundle | Implemented / verify release | Version compatibility with web bundle must be checked |
| Push notifications | Native push | Planned / not implemented | In-app notifications and Realtime are not proof of native push |

Routing is implemented with the History API and project route dispatchers, not a third-party router. Use existing route helpers; do not invent subdomains or replace routing without an approved architecture decision.

## 5. System architecture

### 5.1 Main components

| Layer | Technology / location | Responsibility |
|---|---|---|
| Web frontend | React 19, TypeScript, Vite 6, TailwindCSS | Portals, website, forms, navigation, presentation |
| Native shell | Capacitor / Android | Packages shared web experience for Android |
| Auth | Supabase Auth | User sessions and JWT identity for agent/admin and supported user flows |
| API boundary | Supabase Edge Function `data-gateway` (Deno) | Authentication, action dispatch, rate limiting, caller context, audit |
| Domain logic | `supabase/functions/data-gateway/actions/*.ts` | Orders, claims, wallet, insurers, users, B2B, finance and other business actions |
| Shared backend rules | `supabase/functions/_shared/*.ts` | Auth, underwriting, premium, commission, identity, rate limit, security helpers |
| Database | Supabase PostgreSQL | Operational records, ledgers, configuration, audit trail |
| File storage | Supabase Storage / configured object storage | Documents, photos, policy files (check bucket policy and path ownership) |
| Payments | Xendit | Invoice collection and disbursement integration |
| Messaging | Resend, WhatsApp/Fonnte, Telegram where configured | Transactional and operational communication |
| Hosting | Vercel | Frontend hosting, routing rewrites, headers and deployment |
| AI providers | Configured server-side providers | OCR, photo analysis, assistant and review assistance; secrets remain server-side |

### 5.2 Data access pattern

Sensitive browser requests use:

```text
Browser / Android
  -> callGateway(action, params) + Supabase user JWT
  -> Supabase Edge Function: data-gateway
       -> verify JWT and resolve sp_users profile
       -> apply role, trust, ownership and rate-limit checks
       -> dispatch to domain action module
       -> query PostgreSQL with service_role
       -> return allowlisted response
```

The browser must not receive the service-role key and must not directly write sensitive money, payment, wallet, claims, or policy-order tables. RLS is a second line of defence; because the gateway uses privileged service access, each action must independently enforce caller scope.

Some public/low-sensitivity reads may use the public client. Do not expand direct client access to sensitive tables to work around a gateway issue.

### 5.3 Authentication models

1. Supabase Auth JWT for supported user roles (agent, admin, finance, operator and relevant user flows).
2. Insurer bearer token for `/insurerapp`, stored and validated through insurer token records.
3. Restricted review token for `/review/:token`, with expiry and one-time/decision-state controls.

The exact flow for email/password, Google, email OTP, registration and profile creation is documented in `docs/AUTH_FLOW.md`. Profile role must never be guessed or silently defaulted by the client.

## 6. Functional domains

| Domain | Core capability | Main code areas |
|---|---|---|
| Identity & access | Login, registration, profile, role routing, trust and verification | `App.tsx`, `components/AuthGate.tsx`, `services/*`, `actions/users.ts`, `_shared/auth.ts` |
| Agent workspace | Dashboard, quote, clients, order status, network, commission and wallet | `components/agent/*`, `actions/orders.ts`, `actions/wallet.ts` |
| Quotation & pricing | Vehicle/product data, OJK rate, insurer products, addons, fees, discounts | `services/ojkRates.ts`, `_shared/ojk.ts`, `_shared/agentEarnings.ts`, quotation components |
| Underwriting & survey | KYC, STNK OCR, vehicle photo validation/scoring, manual review | `_shared/underwriting.ts`, OCR/survey functions and wizard components |
| Policy orders | Create, revise, cancel, review, issue, policy document | `actions/orders.ts`, `actions/orderRevision.ts`, `actions/orderDecision.ts` |
| Payment | Invoice creation, callback, reconciliation, payment ledger | `create-xendit-invoice`, `xendit-webhook`, `sp_payments` |
| Claims | FNOL, evidence, AI assistance, review, insurer decision, status | `actions/claims.ts`, claim components and AI functions |
| Commission & wallet | Commission calculation, immutable ledger, coin reward, withdrawal and approval | `actions/wallet.ts`, SQL RPCs, `sp_commissions`, `sp_wallet_transactions` |
| Insurer collaboration | Insurer catalog, token access, review, request info, policy upload | `actions/insurers.ts`, `insurerLogin.ts`, `sp_review_tokens` |
| B2B | Company profile, fleet batch, submissions, quotes, documents and payment | `components/b2b/*`, `actions/b2bBulk.ts`, B2B domain modules |
| Admin & finance | Queues, users, product/insurer config, finance, reports, notifications | `components/admin/*`, `actions/admin.ts`, finance modules |
| Marketing CRM | Lead and assigned-agent pipeline | Marketing portal and gateway modules |
| Notifications & audit | In-app notifications, Realtime, activity trail, email/WhatsApp/Telegram | notification modules, `_shared/trail.ts`, email helpers |

## 7. Core business rules that must not drift

- Premium calculation must use the canonical OJK rate engine and the product/insurer configuration applicable to the quote. Do not hardcode a second rate table in UI.
- The server recalculates/validates sensitive order values. Client-submitted totals, commissions, roles, owner IDs, AI verdicts, and insurer decisions are untrusted.
- Commission base and discounts follow `_shared/agentEarnings.ts` and current product guideline. Do not infer a commission from gross payment amount.
- Wallet balances are changed only through approved server-side database functions; wallet transactions are an append-only ledger.
- Payment status is established from a verified provider callback and reconciled against the expected order amount. Browser redirect is not proof of payment.
- AI underwriting/photo/claim outputs are supporting evidence. Final underwriting, policy and claim decisions remain with authorised human/insurer workflows.
- Operator is not a finance role.
- Product portal availability is controlled by feature gates. A route or component existing in the repository does not prove it is open to customers.

## 8. Non-functional requirements and acceptance targets

The following are **proposed engineering acceptance targets**, not measured current performance:

| Area | Target / requirement |
|---|---|
| Availability | Define SLO by critical journey; payment callback and order submission must be monitored separately |
| Performance | Establish baseline; target API p95 <800 ms for ordinary reads and <1.5 s for ordinary writes under agreed test conditions |
| Capacity | Prove 1,000 concurrent mixed-workload users in isolated staging before claiming this capacity |
| Reliability | No duplicate payment, commission or wallet side effect under replay/concurrency tests |
| Security | 0 cross-user/cross-tenant data exposure in negative tests |
| Recovery | Documented RPO/RTO and successful restore drill before launch certification |
| Observability | Correlated request IDs, actionable errors, latency, rate-limit and webhook failure metrics |
| Accessibility | Keyboard, readable contrast, focus states, responsive layouts, meaningful status text |
| Compatibility | Web + supported Android Capacitor build; test mobile WebView separately |
| Data integrity | Reconciliation between orders, payments, commission ledger and wallet ledger |

## 9. Engineering definition of done

A feature is not complete until:
- user story, role, route and expected state transitions are documented;
- all UI states (loading, empty, error, success, disabled, retry) are designed;
- server-side input validation and ownership/role checks exist;
- data fields, constraints, RLS and migration are reviewed;
- secrets and PII are protected and logs are redacted;
- unit, integration, authorization-negative and E2E tests are added as appropriate;
- failure, retry, concurrency and rollback behaviour is documented;
- applicable repository quality gates pass;
- documentation is updated in the same PR;
- staging verification is recorded before production promotion.

## 10. Environments and release

- Local: developer-owned environment and synthetic data.
- Staging: isolated Supabase project/database, Auth, Storage, secrets, and sandbox/mock integrations. A Vercel preview connected to production Supabase is **not** staging.
- Production: protected environment, least-privilege secrets, monitored deployments and explicit release approval.

Never run destructive migration, real payment, disbursement, webhook replay, or load test against production as a test. Database rollback may require a forward-fix or restore; do not assume reverting frontend code reverses a migration.

## 11. Known discrepancies and open verification

| Topic | Why it matters | Required action |
|---|---|---|
| Customer portal | Closed for now while historical customer flow docs remain | Keep gate closed unless explicitly reopened and regression-tested |
| Operator portal | v2.112.0 moved Operator into Admin; older docs may describe standalone route | Align stale docs and route references |
| Auth / role matrix | Docs contain different historical role lists | Use current server guards and tests as authority; update matrix when code changes |
| Payment provider references | Some historical docs mention Doku while current payment code and recent release notes use Xendit | Treat active provider configuration and deployed function as authority; remove stale examples |
| Database state | Repo migrations and production schema can diverge | Verify applied migration ledger before any schema-dependent release |
| Insurer integration | Config storage does not prove a live insurer API integration | Verify each adapter, credentials and sandbox contract individually |
| Performance | Target of 1,000 concurrent is not a measured result | Isolated load test and publish results |
| Backup/recovery | Backup records do not prove recoverability | Restore drill, checksum/integrity and RPO/RTO evidence |

## 12. Source map

- `README.md` — current product and stack overview.
- `product.md` — product guideline and business-rule truth.
- `docs/APP_FLOWCHART.md` — screen-level journeys (some sections may be historical; apply current feature gates).
- `docs/AUTH_FLOW.md` — authentication and registration.
- `docs/DATA_GATEWAY.md` and `docs/API_REFERENCE.md` — gateway/action contracts.
- `docs/DATABASE_STATE.md` — schema history and live-vs-repo caveats.
- `docs/DESIGN_SYSTEM.md` — UI design system.
- `docs/SECURITY_POLICY.md` and `AGENTS.md` — security and engineering rules.
- `docs/CHANGELOG.md` — latest implementation changes and current product status.
