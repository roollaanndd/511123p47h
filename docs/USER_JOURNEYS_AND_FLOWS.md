# SurePath — User Journeys, Screen Flows & State Transitions

**Baseline:** repository `main` inspected 3 January 2027.  
**Status:** implementation map. Verify each journey in staging before release; route existence does not imply customer availability.

## 1. Journey notation

- **User action:** what a person does.
- **UI response:** what the screen shows.
- **Server action:** gateway/Edge Function operation.
- **Data effect:** durable record or status change.
- **Guard:** role, ownership, trust, consent, payment or insurer rule.
- **Failure path:** what happens when an external system or database fails.

The flow below describes intended behaviour evidenced in code/docs. Where a branch is uncertain or environment-dependent it is marked **Verify**.

## 2. Cross-platform entry and identity

### 2.1 Website to application

```mermaid
flowchart TD
 A[Visitor opens SurePath website] --> B{Choose entry point}
 B --> C[Company / B2B contact]
 B --> D[Partner / Agent entry]
 B --> E[Insurer partner entry]
 C --> F[Lead or corporate contact flow]
 D --> G[Agent registration / login]
 E --> H[Insurer onboarding / contact]
 G --> I[Authentication]
 H --> I
```

Website is a public information and lead-entry surface. Do not describe every advertised product as available for online purchase; verify its current status in product configuration and code.

### 2.2 Authentication and role routing

```mermaid
flowchart TD
 A[Open app route] --> B{Existing valid session?}
 B -- No --> C[Login / Register]
 B -- Yes --> D[Resolve Supabase user + SurePath profile]
 C --> E{Method}
 E --> E1[Email + password]
 E --> E2[Google ID token -> Supabase Auth]
 E --> E3[Email OTP / magic link]
 E1 --> D
 E2 --> D
 E3 --> D
 D --> F{Profile exists and role known?}
 F -- No --> G[Role selection / profile completion]
 F -- Yes --> H[Terms & conditions gate]
 G --> H
 H --> I{Role and allowed apps}
 I --> J[Agent workspace]
 I --> K[Admin role workspace]
 I --> L[B2B portal]
 I --> M[Insurer token portal]
 I --> N[Marketing workspace]
 I --> O[Customer route gated / closed]
```

**Rules**
- Do not silently create a profile with a guessed role.
- Profile identity comes from verified Auth identity; client role metadata is not a permission grant.
- Role changes are admin-controlled and audited.
- An expired or invalid session must return to authentication with a clear message.
- Insurer tokens and public review tokens are separate auth models; do not treat them as Supabase user JWTs.

## 3. Agent / Mitra journey

### 3.1 Registration and readiness

1. Open `/agapps` and choose sign-up.
2. Register using supported Google or email flow.
3. Verify email when requested.
4. Server resolves/creates the AGENT profile.
5. Agent lands in the workspace with unverified/limited status.
6. When the agent first prepares or submits a quote/order, the app requests the missing phone, KYC and agreement information at the appropriate step.
7. Server checks trust, KYC and agreement requirements before order submission.

**Acceptance:** an unverified agent cannot bypass the server gate by changing browser payloads or calling the gateway directly.

### 3.2 Agent quote to order

```mermaid
flowchart TD
 A[Agent workspace] --> B[Choose product]
 B --> C[Enter vehicle / insured details]
 C --> D[Choose cover and add-ons]
 D --> E[Choose insurer product]
 E --> F[Enter client / policyholder data]
 F --> G[Review premium and documents]
 G --> H{Underwriting / survey requirement}
 H -- Required --> I[Upload STNK and required vehicle photos]
 I --> J[Server-side validation / AI evidence]
 H -- Not required --> K[Final review]
 J --> K
 K --> L[Submit order]
 L --> M[Server validates owner, product, rate, KYC, discount and underwriting]
 M --> N{Accepted?}
 N -- No --> O[Show reason / request correction]
 N -- Yes --> P[Create SUBMITTED order]
 P --> Q[Payment or pay-later state]
```

**Data rules**
- Agent ID is derived from verified caller; never accept arbitrary agent ownership from client.
- Premium and commission are calculated/validated server-side.
- Vehicle and insured data must pass schema and product validation.
- Client-side AI results are not authoritative; server verifies survey/underwriting requirements.
- Save draft locally only where the implementation supports it; do not claim server draft persistence unless confirmed.

### 3.3 Payment

```mermaid
sequenceDiagram
 participant A as Agent
 participant C as Customer
 participant G as SurePath Gateway
 participant X as Xendit
 participant DB as Database
 A->>G: Create order / submit
 G->>DB: Validate and persist SUBMITTED order
 A->>G: Request invoice for order
 G->>DB: Verify caller ownership + payable status
 G->>X: Create invoice from DB-sourced amount
 X-->>A: Invoice URL
 C->>X: Pay via selected payment method
 X->>G: Signed/token-verified webhook
 G->>DB: Claim payment transition and verify paid amount
 G->>DB: Advance order and run commission side effects
 G-->>X: Acknowledge callback
```

**Important edge cases**
- Double tap / concurrent invoice requests must return one reusable invoice, not create multiple active invoices.
- Webhook replay must not credit wallet/commission twice.
- A paid amount mismatch must be flagged for manual reconciliation, not treated as a normal payment.
- Browser success redirect is not a payment confirmation.
- If a downstream side effect fails after payment is claimed, create a recoverable reconciliation task; do not silently discard the failure.
- Expired invoice must not revive a cancelled or otherwise non-payable order.

### 3.4 Order review and policy issuance

```mermaid
flowchart TD
 A[Payment confirmed / order queued] --> B[Admin or permitted operator reviews]
 B --> C{Need more information?}
 C -- Yes --> D[Request information / return to agent]
 D --> E[Agent updates permitted fields and documents]
 E --> B
 C -- No --> F[Forward to insurer]
 F --> G[Insurer opens scoped portal or review token]
 G --> H{Insurer decision}
 H -- Request info --> D
 H -- Reject --> I[Rejected with reason]
 H -- Approve --> J[Insurer supplies policy document/number]
 J --> K[Order ISSUED]
 K --> L[Notify agent / relevant user]
```

**Rules**
- Review links are scoped to one order, expire and must reject repeat/invalid decisions.
- Insurer is the authority for acceptance and issuance.
- Uploading a policy document must be validated for file type, size, ownership and order association.
- Operator may service the queue but does not perform finance or policy issuance actions outside its server-side allowlist.
- A correction/resubmission must preserve an audit history of prior revisions.

## 4. Claims journey

```mermaid
flowchart TD
 A[Agent / permitted claimant opens claim intake] --> B[Select relevant policy]
 B --> C[Select claim type]
 C --> D[Enter incident chronology, date, time and location]
 D --> E[Upload supporting photos / receipts / documents]
 E --> F[AI evidence extraction or photo assistance, if applicable]
 F --> G[Review extracted data and submit]
 G --> H[Server verifies policy, owner, file and evidence token]
 H --> I[Create claim in SUBMITTED]
 I --> J[Operations / admin review]
 J --> K{Complete?}
 K -- No --> L[Request additional documents]
 L --> J
 K -- Yes --> M[Send to insurer / authorised reviewer]
 M --> N[Insurer decision]
 N --> O[Approved / Rejected / Further information]
 O --> P[Update status and notify permitted parties]
```

**Acceptance and safety**
- AI extraction or damage analysis is advisory; do not automatically promise claim acceptance or payout.
- Uploaded files must be linked to the correct user/policy/claim and protected from cross-user access.
- File limits, MIME validation, image compression and evidence token expiry must be tested.
- Claim status changes must be auditable and visible only to authorised parties.

## 5. Agent wallet and withdrawal

```mermaid
flowchart TD
 A[Verified payment / eligible policy event] --> B[Calculate commission server-side]
 B --> C[Credit wallet through approved SQL RPC]
 C --> D[Append wallet transaction ledger]
 D --> E[Agent views available balance]
 E --> F[Request withdrawal]
 F --> G[Atomic debit / reserve balance]
 G --> H[Finance approval L1]
 H --> I{Amount tier}
 I -- Below Rp10m --> J[Disbursement eligible]
 I -- Rp10m to below Rp25m --> K[L2 approval]
 K --> J
 I -- Rp25m or more --> L[L2 + L3 approval and 24h delay]
 L --> J
 J --> M[Provider disbursement]
 M --> N{Success?}
 N -- Yes --> O[Mark paid and reconcile]
 N -- No --> P[Reverse withdrawal exactly once]
 H -- Rejected --> P
 K -- Rejected --> P
 L -- Rejected --> P
```

Withdrawal tiers and fees must be confirmed from current product rules/config before implementation. The historical README describes <Rp10m L1, Rp10m–<Rp25m L1+L2, and ≥Rp25m L1+L2+L3 with 24-hour delay. Do not change these values without an approved decision.

**Ledger invariants**
- Every debit/credit has a unique business reference.
- A retry cannot debit or credit twice.
- Reversal must reference the original debit and must itself be idempotent.
- Balance must reconcile to immutable ledger entries.
- Operator has no finance permission.

## 6. B2B corporate journey

```mermaid
flowchart TD
 A[Corporate user signs in] --> B[Company profile / account scope]
 B --> C[Choose corporate product / fleet workflow]
 C --> D[Enter or import unit / employee data]
 D --> E[Upload supporting documents]
 E --> F[Validate rows and show row-level errors]
 F --> G[Submit batch / proposal]
 G --> H[Admin / insurer review and quotation]
 H --> I[Corporate user reviews quote]
 I --> J{Accept?}
 J -- No --> K[Decline / revise / close]
 J -- Yes --> L[Invoice / payment]
 L --> M[Payment webhook and reconciliation]
 M --> N[Batch marked ready for insurer issuance]
 N --> O[Policy documents / status available to scoped corporate user]
```

Bulk payment must be checked against the batch total. A late payment for a cancelled batch must be flagged for manual handling, not automatically revive the batch.

## 7. Insurer journey

1. Admin configures insurer identity, product availability and scoped access.
2. Insurer PIC receives an access link/token through the configured channel.
3. Token is checked for validity, expiry, revocation and insurer scope.
4. Insurer sees only its own submissions, claims and relevant payment information.
5. Insurer reviews evidence and chooses approve, reject or request information.
6. Insurer uploads policy document or provides the required issuance details.
7. Every decision and relevant activity is logged.
8. Token can be revoked by authorised admin.

Never assume that storing an insurer API endpoint/configuration means a live carrier integration is active. Each integration needs a documented contract, sandbox and reconciliation test.

## 8. Admin / Finance / Operator journeys

### Admin
- Dashboard and operational queues.
- Review orders, assign/forward to insurer, manage users and partners.
- Configure insurers, insurer products, pricing inputs, tiers and promotions.
- Monitor payment, commission, claim and policy statuses.
- Manage role access and review audit records.

### Finance
- View payment and financial ledgers.
- Review commission and withdrawal requests.
- Approve withdrawals according to tier.
- Reconcile provider outcomes and investigate mismatch/failed side effects.
- Export reports only within permitted role scope.

### Operator
- Work operational queues (order service, claims support, agent/partner verification, contact leads and permitted partner tasks).
- Request missing information and move work to the authorised next owner.
- No commission, withdrawal, payment, finance report or issuance privilege unless an explicit server policy says otherwise.

## 9. Notification and exception flow

For each notification event, define:
- trigger event and source of truth;
- recipient role and ownership scope;
- channel (in-app, email, WhatsApp, Telegram);
- retry/timeout behaviour;
- deduplication key;
- PII redaction;
- fallback when the channel is disabled.

Notification delivery failure must not roll back a valid payment or policy state, but it must be logged and retryable where appropriate.

## 10. Journey test matrix

| Journey | Positive test | Negative / failure test |
|---|---|---|
| Registration | New agent selects correct role and reaches workspace | Missing role, unconfirmed email, stale session |
| Agent order | Valid agent submits allowed product | Unverified agent, altered owner ID, invalid rate/discount |
| Survey | Required photos accepted | Missing angle, wrong file type, manipulated score |
| Payment | One invoice paid and reconciled | Double request, webhook replay, amount mismatch, provider timeout |
| Insurer review | Scoped insurer approves valid order | Wrong insurer, expired token, duplicate decision |
| Claims | Correct policy owner submits evidence | Other user's policy ID, expired evidence token, oversized file |
| Wallet | Valid commission credited once | Duplicate callback, invalid reference, client direct write |
| Withdrawal | Correct tier approvals and disbursement | Insufficient balance, duplicate approval, provider failure/reversal |
| B2B | Batch accepted and paid | Cross-company read, row validation error, cancelled batch late payment |
| Admin | Role can perform allowed action | Operator attempts finance action, finance attempts master-only config |

## 11. Source of truth

- `docs/APP_FLOWCHART.md` — older detailed UI flow diagrams; check current gates and changelog.
- `docs/AUTH_FLOW.md` — auth flows.
- `docs/DATA_GATEWAY.md` — gateway action contracts.
- `docs/API_REFERENCE.md` — action/parameter reference.
- `docs/DATABASE_STATE.md` — schema and migration caveats.
- `docs/SECURITY_POLICY.md` — access and data-handling rules.
- `docs/CHANGELOG.md` — current release changes.
