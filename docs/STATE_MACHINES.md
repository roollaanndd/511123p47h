# SurePath — Business State Machines & Transition Rules

**Baseline:** repository documentation and source references inspected 3 January 2027.  
**Status:** transition design reference. Where current implementation status or exact enum differs, inspect the current action and database constraint before coding.

## 1. Why state machines are mandatory

A status field is not a workflow specification. Every transition needs:
- current state and target state;
- authorised actor;
- business precondition;
- allowed data changes;
- side effects;
- idempotency/concurrency rule;
- audit event;
- notification policy;
- failure and recovery path.

A UI must not invent or directly set a status. State changes must pass through the server-side domain action.

## 2. Policy order lifecycle

### 2.1 Known statuses and business meaning

| Status | Meaning | Typical next states |
|---|---|---|
| `SUBMITTED` | Order submitted and awaiting review/payment handling | `UNDER_REVIEW`, `CANCELLED`, `REJECTED` |
| `UNDER_REVIEW` | Admin/insurer review in progress or information requested | `SUBMITTED` (resubmission), `REJECTED`, `APPROVED` / issuance path |
| `APPROVED` | Insurer approval recorded; policy fulfilment pending | `ISSUED` |
| `ISSUED` | Policy number/document recorded | Terminal for ordinary review |
| `REJECTED` | Declined or rejected; may be eligible for correction/resubmission depending on decision reason | `SUBMITTED` / `UNDER_REVIEW` only through controlled resubmit path |
| `CANCELLED` | Order cancelled | Terminal |
| `PAID` | Payment state, not necessarily the order's entire lifecycle | Must be modelled as payment state, not conflated with insurer decision |

**Important:** repository material uses `PAID` in some payment descriptions and order flows, while current order flow may keep payment in `sp_payments` and order status separately. Confirm actual enum and transition code before adding or removing an order status. Payment state and policy-order state should remain separate concepts.

### 2.2 Transition table

| From | To | Actor | Required guard | Side effects |
|---|---|---|---|---|
| New | `SUBMITTED` | Agent / permitted client flow | Authenticated caller, eligible product, server-calculated premium, ownership and trust/KYC gates | Persist order snapshot and audit |
| `SUBMITTED` | `UNDER_REVIEW` | Admin / authorised workflow | Order exists and is not closed | Queue assignment and audit |
| `UNDER_REVIEW` | `REQUEST_INFO` concept | Insurer / authorised reviewer | Valid scoped token, reason and requested items | Store request metadata, notify submitting agent |
| `UNDER_REVIEW` | `APPROVED` | Insurer | Valid insurer scope, decision not previously consumed | Record insurer decision and audit |
| `UNDER_REVIEW` | `REJECTED` | Insurer / authorised admin | Required reason; order not closed | Record reason, notify parties |
| `REJECTED` or requested-info state | `SUBMITTED` / `UNDER_REVIEW` | Original agent | Only allowed revision fields, required docs/photos, prior decision preserved in revision history | Close old review link, create revision, audit |
| `APPROVED` | `ISSUED` | Insurer / authorised admin | Policy number and valid policy document | Attach policy record/document and notify |
| Eligible open state | `CANCELLED` | Owner / authorised admin | Allowed current state; no conflicting finalisation | Cancel invoice if provider supports it; audit |

The `REQUEST_INFO` marker may be represented in decision metadata while the order remains `UNDER_REVIEW`; do not assume it is a separate database enum. Source: `actions/orderDecision.ts` and `actions/orderRevision.ts`.

### 2.3 Order invariants

- Order owner/agent is resolved from authenticated caller, not trusted from browser payload.
- Premium, fees, discount, commission and insurer product are validated server-side.
- Every revision preserves a bounded history of prior values/decisions.
- A review token is scoped to one order/insurer and cannot be replayed for another.
- `ISSUED` and `CANCELLED` cannot be silently rewritten as ordinary rejection.
- Order state changes are concurrency-safe; stale writes must retry or return conflict.
- Notification failure must not reverse a valid insurer decision, but it must be observable/retryable.

## 3. Payment lifecycle (separate from order lifecycle)

### 3.1 Conceptual states

Use actual provider/database enum values when implementing. The lifecycle should distinguish:
- invoice not created;
- invoice pending;
- payment pending;
- paid/settled;
- expired;
- failed;
- refunded/reversed (only if supported by provider and business process);
- reconciliation required.

### 3.2 Payment sequence

```mermaid
stateDiagram-v2
 [*] --> NOT_CREATED
 NOT_CREATED --> PENDING: create or reuse invoice
 PENDING --> PAID: verified provider webhook
 PENDING --> EXPIRED: provider expiry
 PENDING --> FAILED: terminal provider failure
 PAID --> RECONCILIATION_REQUIRED: amount or side-effect mismatch
 RECONCILIATION_REQUIRED --> PAID: reconciled
 RECONCILIATION_REQUIRED --> REFUNDED: authorised refund (if supported)
```

### 3.3 Payment invariants

- Create invoice from server-side order/batch amount.
- Idempotency key and unique provider invoice reference prevent duplicates.
- Webhook verification is mandatory; browser redirect is not proof.
- Webhook event processing must be idempotent and concurrency-safe.
- Compare provider paid amount, currency, order reference and expected amount.
- Never credit commission/wallet twice on webhook replay.
- A failed post-payment side effect creates a repairable exception record.
- Late payment for a cancelled order/batch is a reconciliation case, not an automatic revival.

## 4. Insurer review token lifecycle

```mermaid
stateDiagram-v2
 [*] --> ACTIVE
 ACTIVE --> APPROVED: valid insurer decision
 ACTIVE --> DECLINED: valid insurer decision
 ACTIVE --> REQUEST_INFO: valid information request
 ACTIVE --> EXPIRED: time limit reached
 ACTIVE --> REVOKED: admin revokes
 REQUEST_INFO --> CLOSED: token consumed / review link closed
 APPROVED --> CLOSED
 DECLINED --> CLOSED
 EXPIRED --> CLOSED
 REVOKED --> CLOSED
```

- Validate token hash/identity, expiry, revocation, insurer scope and order scope.
- Decision reason is required for decline and request-information paths.
- A consumed link cannot submit a second decision.
- Token itself must not appear in logs or analytics.
- Insurer authentication token and per-order review token are distinct types.

## 5. Claims lifecycle

### 5.1 Conceptual lifecycle

```mermaid
stateDiagram-v2
 [*] --> DRAFT
 DRAFT --> SUBMITTED: claimant submits valid FNOL and evidence
 SUBMITTED --> UNDER_REVIEW: operations / insurer queue
 UNDER_REVIEW --> REQUEST_INFO: missing evidence
 REQUEST_INFO --> UNDER_REVIEW: claimant supplies requested evidence
 UNDER_REVIEW --> APPROVED: insurer decision
 UNDER_REVIEW --> REJECTED: insurer decision
 APPROVED --> PAID: settlement confirmed
 REJECTED --> CLOSED
 PAID --> CLOSED
```

**Verify:** exact claim statuses and whether draft is persisted server-side. Older flow docs describe a localStorage draft and a submitted claim; do not claim a server-side DRAFT state unless the schema/action confirms it.

### 5.2 Claim invariants

- Claim must reference a policy and eligible claimant.
- Evidence must be validated by type, size, hash/token and owner.
- AI output is advisory; it cannot approve, reject or promise payout.
- Insurer decision and settlement are distinct events.
- Status history, notes and document access are role-scoped.
- Duplicate FNOL submission must be detected or made idempotent.

## 6. Commission and wallet lifecycle

### 6.1 Commission

Conceptual states: `PENDING` → `ELIGIBLE` → `CREDITED` → `REVERSED` / `ADJUSTED`, with actual DB enum to be verified. Commission is calculated from server-side product/revenue snapshot and relevant payment/policy event.

### 6.2 Wallet transaction types

Wallet is a ledger, not a mutable number. The balance is a projection of entries such as:
- commission credit;
- coin reward / redemption where supported;
- withdrawal debit or reservation;
- withdrawal reversal;
- approved adjustment with reason.

### 6.3 Withdrawal lifecycle

```mermaid
stateDiagram-v2
 [*] --> REQUESTED
 REQUESTED --> RESERVED: atomic wallet reservation
 RESERVED --> L1_APPROVED: finance level 1
 L1_APPROVED --> L2_APPROVED: amount tier requires L2
 L2_APPROVED --> L3_APPROVED: amount tier requires L3
 L1_APPROVED --> PROCESSING: lower tier complete
 L2_APPROVED --> PROCESSING: middle tier complete
 L3_APPROVED --> PROCESSING: highest tier complete
 PROCESSING --> PAID: provider success
 PROCESSING --> FAILED: provider failure
 REQUESTED --> REJECTED: authorised rejection
 RESERVED --> REVERSED: rejection / provider failure
 FAILED --> REVERSED: exactly-once reversal
```

Approval levels and amounts must be loaded from current business configuration/code. Historical docs mention thresholds, but do not hardcode them in new UI without verifying current server logic.

### 6.4 Wallet invariants

- All monetary writes use approved server-side RPC/actions.
- Debit/reservation is atomic with balance check.
- Every transaction has a unique business reference.
- Provider retry cannot create duplicate disbursement or debit.
- Reversal references the original debit and can happen once only.
- Reconciliation compares wallet ledger, withdrawal record and provider outcome.
- Operator role is excluded from finance money actions.

## 7. B2B batch lifecycle

Conceptual states: `DRAFT` → `VALIDATING` → `SUBMITTED` → `QUOTED` → `ACCEPTED` / `DECLINED` → `PAYMENT_PENDING` → `PAID` → `FULFILLED`, with `CANCELLED` and `RECONCILIATION_REQUIRED` exception paths.

- Company scope must be checked for every batch, item, quote and document.
- Row-level import errors must identify row and field without exposing another company's data.
- Batch totals must be recalculated server-side.
- A payment event must match the batch total and current batch state.
- Unit-level issuance and master policy issuance must be distinguishable.

## 8. Audit event minimums

For every material transition record:
- entity type and ID;
- previous and new state;
- actor ID and actor role;
- reason / note (where required);
- timestamp and request correlation ID;
- source channel (agent, admin, insurer, webhook, system);
- idempotency/business reference;
- redacted before/after fields where appropriate.

Never log raw tokens, API keys, full KTP/NIK, full document URLs with secrets, or raw AI payloads containing PII.
