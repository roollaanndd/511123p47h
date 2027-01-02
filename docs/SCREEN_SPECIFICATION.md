# SurePath — Screen Inventory & Interaction Specification

**Baseline:** repository `main`, inspected 3 January 2027.  
**Purpose:** define what each major surface must expose to a user and what engineering must verify. This is a screen-level map, not a pixel-perfect UI spec; visual tokens and component patterns are governed by `docs/DESIGN_SYSTEM.md`.

## 1. Screen specification standard

Every screen specification must include:
1. Route and allowed roles.
2. Entry conditions and required permissions.
3. Primary task and expected user outcome.
4. Components, fields, input constraints and default values.
5. Primary/secondary actions and confirmation rules.
6. Loading, empty, error, retry, success and disabled states.
7. Data source and server action.
8. Ownership/tenant boundary and sensitive fields.
9. Analytics/audit event (without sensitive payload).
10. Responsive/mobile/Android behaviour.

## 2. Public website

| Screen / route | Audience | Purpose | Key interactions | Notes |
|---|---|---|---|---|
| Home `/` | Public | Explain SurePath and direct visitors to the right entry point | Company, Mitra, insurer and technology routes | Customer-facing sales path removed while customer portal is closed |
| `/perusahaan` | Company / fleet | Explain company and fleet workflows | Contact SurePath via configured channel | Do not promise online payment/instant policy if not implemented |
| `/mitra` | Prospective agent | Explain partner value and registration path | Start partner sign-up | Must describe actual onboarding requirements |
| `/asuransi` / insurer page | Insurer | Explain partner workflow | Contact / insurer entry | No claim that every insurer is API-integrated |
| `/teknologi-ai` | Business and insurer | Explain AI capabilities | Learn about evidence, OCR and workflow | AI must be described as assistance, not final underwriting/claim decision |
| `/tentang`, `/kontak`, content pages | Public | Trust and information | Navigation, contact | Copy follows Design System |

## 3. Agent app (`/agapps`)

### 3.1 Main navigation
The current repository's agent surface includes:
- Home/dashboard;
- policy and quote workspace;
- product marketplace / quote entry;
- commission and wallet;
- profile;
- secondary destinations such as leaderboard, network, renewals, endorsements, claims and client CRM.

### 3.2 Agent home
**Goal:** show the agent what needs action and how their portfolio is performing.

Expected sections:
- greeting/profile identity;
- wallet balance and recent commission;
- quick actions to create quote, view orders, clients and claims;
- portfolio/order summary;
- notifications and action-required items.

**Actions:** navigate to quote, order, client, claims, wallet and profile.  
**States:** dashboard loading skeleton; no portfolio empty state; partial-data warning; retry for failed modules; no fabricated zero values when the API failed.

### 3.3 Product marketplace and quote builder
**Goal:** start a compliant quote for a supported product.

Minimum interaction:
1. Choose product category.
2. Enter insured/customer and risk details.
3. For vehicle product: enter plate, vehicle identity, year, usage and market value; validate source data.
4. Choose coverage and add-ons permitted by selected insurer product.
5. View eligible insurer products and compare only configured values.
6. Complete required KYC/agent readiness prompts.
7. Review premium and commission/discount explanation.
8. Submit or save only where the implementation supports the relevant persistence.

**Rules:** canonical server-side premium/commission validation; no client-supplied owner ID; no unsupported product/insurer combinations; show the source and timestamp of quote snapshot where possible.

### 3.4 Vehicle underwriting wizard
**Steps evidenced by repository flow docs:** vehicle details → coverage → insurer products → KYC → pre-summary → survey/evidence → review → payment/next action. Confirm exact active step list from current component before changing it.

**Vehicle fields:** plate, make, model, year, chassis/engine identifiers, colour, usage and insured value, as applicable to product.  
**Coverage fields:** Comprehensive/TLO and insurer-configured add-ons.  
**KYC fields:** name, NIK/KTP and contact/address fields where required.  
**Survey evidence:** required photo slots, STNK/document uploads, per-file validation and server-side evidence verification.  
**Review:** show full calculation breakdown and selected insurer/product.

Do not allow the client to set AI verdict, risk score, final underwriting decision, premium or commission.

### 3.5 Order list and detail
**Goal:** track every submitted order and understand next action.

List fields (role-appropriate): order reference, product/vehicle summary, insurer, premium, payment indicator, order status, last updated.  
Detail sections: insured/risk details, coverage, documents, payment summary, insurer requests, revision history and activity timeline.

Actions may include open details, cancel if eligible, attach requested information, resubmit when allowed and open insurer/policy document. Each action must be enabled only when server state permits.

### 3.6 Claims
**Goal:** submit a first notice of loss and track review.

Fields: policy reference, claim type, incident description, date/time, location, estimated amount where applicable, third-party involvement where relevant, supporting evidence.  
Flow: select policy → enter incident → attach evidence → review → submit → track status / requested information.

AI analysis must be labelled as assistance and cannot imply guaranteed coverage, approval or payout.

### 3.7 Wallet and commission
**Goal:** understand earned commission, available balance and withdrawal status.

Display separately:
- earned / pending / available amounts (only if source distinguishes them);
- ledger entries and references;
- withdrawal requests and approval status;
- payout destination in masked form;
- applicable fees and expected processing state.

Actions: view ledger, request withdrawal, inspect request status. Confirm amount and destination before submission. Do not let UI calculate authoritative balance or approval tier.

## 4. Admin CMS (`/admin`)

Workspace is role-specific. Menu visibility is presentation only; every action is guarded server-side.

| Workspace | Core screens | Core tasks | Forbidden assumptions |
|---|---|---|---|
| Master Admin / Command | Platform overview, users/roles, global settings, audit/security | Manage privileged settings and platform access | Do not expose secrets in settings read responses |
| Admin / Operations | Order queues, claims, agents, insurer/product configuration, B2B operations | Resolve operational work and configure catalogue | Cannot bypass insurer decision authority |
| Finance | Payments, commissions, wallet/withdrawal approvals, reports | Reconcile and approve money flows | No editing money by arbitrary table update |
| Insurer Admin | Insurer-scoped queue and product data | Review own insurer's submissions | Cannot see another insurer's records |
| Marketing | CRM and assigned agent subtree | Manage assigned pipeline | No broad user or finance visibility |
| Operator | Limited operations queue in Admin | Verification, claim/order service and partner operations | No finance or withdrawal authority |

### 4.1 Order review screen
- Pending-first queue with filters and clear status.
- Detail panel with customer/vehicle/product facts and evidence.
- Actions: request info, approve/forward, reject with reason, open insurer review.
- Require confirmation for irreversible actions.
- Show revision and audit timeline.
- Failed data fetch must show retry and request ID where safe.

### 4.2 Claims review screen
- Queue by status, insurer and age.
- Evidence viewer with access-controlled signed URLs.
- Claim chronology and policy reference.
- Admin notes separate from insurer decision.
- Clear state when insurer response is pending.
- Never display AI estimate as approved settlement.

### 4.3 Finance screens
- Payments and provider references.
- Commission snapshot and ledger.
- Withdrawal queue with approval tier and prior approvals.
- Provider disbursement state and reconciliation exceptions.
- Export controls by role; redact personal data where not needed.

## 5. Insurer portal (`/insurerapp`) and review link (`/review/:token`)

### Insurer dashboard
- Authenticate with insurer token.
- Show only insurer-scoped orders and relevant claims.
- Filter queue and open submission details.
- Inspect evidence and requested documents.
- Decide approve, decline or request information with required reason.
- Upload policy document and enter policy number for issuance.
- Display token expiry/session state and a safe re-auth path.

### Single-order review link
- Validate token and scope before displaying any order data.
- Show insurer and order context, evidence and decision actions.
- Expired, revoked, consumed or wrong-scope link must show a safe explanation without leaking record existence.
- Confirm irreversible decision and require reason for decline/request-info.

## 6. B2B portal

Core screen groups:
- corporate account and profile;
- product/fleet selection;
- fleet import and row validation;
- batch submission;
- quote comparison/acceptance;
- documents;
- payment and fulfilment status.

Every query and storage object must be scoped to the authenticated corporate account. Batch totals and unit counts are server-recomputed. Show row-level validation and allow correction without losing accepted rows.

## 7. Authentication and onboarding screens

- Login: supported email/password, Google or email-code flow according to configuration.
- Registration: explicit account type; do not infer role.
- Email verification: clear resend cooldown and change-email path.
- Role selection: only when profile role is genuinely missing.
- Agent readiness: request KYC/contact/agreement data at required stage; show why a gate blocks submission.
- Terms and privacy: show version and record acceptance.
- Password recovery: handle expired/used links without blank screen.

Refer to `docs/AUTH_FLOW.md` for detailed auth sequence and platform-specific callback handling.

## 8. Universal UI state requirements

| State | Required behaviour |
|---|---|
| Loading | Skeleton or progress indicator; prevent duplicate submission |
| Empty | Explain why empty and provide next action if available |
| Error | Human-readable explanation, correlation/request ID when safe, retry |
| Partial | Render available data and identify failed section; never silently substitute zeros |
| Disabled | Explain unmet condition and how to resolve it |
| Success | Confirm persisted outcome and next step |
| Conflict | Refresh state and explain another actor changed the record |
| Offline | Preserve safe local work where supported; clearly mark unsent data |

## 9. Screen-to-source mapping

Use current component source as the final authority. Existing maps:
- `docs/APP_FLOWCHART.md` — older detailed customer and agent journeys, last verified June 2026.
- `product.md` — current portal inventory and product truth.
- `docs/DESIGN_SYSTEM.md` — visual and interaction conventions.
- `docs/AUTH_FLOW.md` — auth and onboarding.
- `docs/API_REFERENCE.md` — gateway action names and historical request summaries.

Before implementation, add exact component file, action name and response schema to each ticket. The screen inventory intentionally avoids guessing exact UI field names where the current component may have changed.
