# SurePath — Prioritized Product & Engineering Backlog

**Baseline:** repository `main`, inspected 3 January 2027.  
**Purpose:** execution order for product, design, engineering and QA. This is a proposed prioritisation, not approval to change production behaviour.

## 1. Prioritisation method

- **P0 — protect the core:** correctness, money, access control, policy and claim lifecycle, recoverability. Must be proven before scaling.
- **P1 — make operations dependable:** observability, exception handling, admin/insurer/agent workflow completeness and test automation.
- **P2 — improve efficiency and growth:** automation, integrations, UX improvements and new distribution capabilities.
- **P3 — future expansion:** new products/channels after the existing core is reliable.

Order of execution is dependency-aware. Security and data integrity work precedes traffic scale-up. Do not prioritise new AI or new product lines over broken payment, policy or wallet invariants.

## 2. P0 — Core correctness and production safety

| ID | Workstream | Deliverable | Acceptance evidence | Priority |
|---|---|---|---|---|
| P0-01 | Canonical product truth | Reconcile product.md, PRD, API reference, route map and live gates | One approved source per business rule; stale claims labelled/removed | P0 |
| P0-02 | Authentication & role access | Role/permission matrix from actual server guards; auth regression suite | Unauthenticated, wrong-role and wrong-tenant requests denied server-side | P0 |
| P0-03 | Order lifecycle | Canonical order state machine and transition matrix | Every transition has actor, precondition, side effect and audit record | P0 |
| P0-04 | Payment correctness | Invoice idempotency, verified webhook, amount reconciliation, retry-safe downstream effects | Replay/concurrency/amount-mismatch tests pass; no duplicate paid state or ledger credit | P0 |
| P0-05 | Commission & wallet integrity | Document and test commission calculation, append-only ledger, withdrawal reservation/approval/reversal | Concurrent and duplicate operations reconcile exactly; no negative/phantom balance | P0 |
| P0-06 | Insurer decision and issuance | Scoped token, decision, request-info, policy upload/issuance journey | Expired/revoked/wrong-insurer token denied; duplicate decision blocked; audit complete | P0 |
| P0-07 | Claims integrity | Claim intake, evidence ownership, AI advisory boundary, insurer decision state | Cross-user evidence access denied; file limits and state transitions tested | P0 |
| P0-08 | Staging isolation | Separate Supabase Auth, DB, Storage, secrets and sandbox integrations | Proof no preview environment can read/write production data | P0 |
| P0-09 | Backup and recovery | Restore runbook and recovery exercise | Successful restore with documented RPO/RTO, integrity checks and owner sign-off | P0 |

### P0 implementation sequence

1. Freeze a baseline and identify conflicting documentation.
2. Verify the current role/action guards and sensitive data access paths.
3. Define order, payment, claim and withdrawal state machines.
4. Add tests for ownership, role, replay, concurrency and invalid transitions.
5. Establish truly isolated staging and synthetic test fixtures.
6. Run end-to-end business journey tests in staging.
7. Only after P0 evidence exists, begin load testing and capacity tuning.

## 3. P1 — Operational reliability and scale readiness

| ID | Workstream | Deliverable | Acceptance evidence |
|---|---|---|---|
| P1-01 | Observability | Correlation IDs, structured errors, dashboards and alert rules | Failed webhook, payment mismatch, stuck order and provider outage are visible |
| P1-02 | Exception queue | Recoverable queue for payment/commission/notification/issuance failures | Every failed side effect has retry, owner, status and audit |
| P1-03 | API contract | Current action catalogue with schema, auth, errors, examples and deprecation status | Contracts generated/checked against source; no undocumented sensitive action |
| P1-04 | Screen specifications | Role-specific screen map and field/validation/state requirements | Each P0 screen has loading, empty, error, success, disabled and retry states |
| P1-05 | Regression automation | Unit, gateway integration, E2E and security-negative test suites | CI gates run and report reproducible results |
| P1-06 | Database hygiene | Index/FK/RLS review and query plans based on observed workload | Changes justified by EXPLAIN and staging tests; no blind index removal |
| P1-07 | Capacity baseline | Workload model and staging load-test report | 50→100→250→500→750→1,000 VU test plus soak; thresholds and bottlenecks recorded |
| P1-08 | Android release quality | WebView/deep-link/upload/payment smoke suite | Supported Android builds pass auth, upload, checkout and notification tests |
| P1-09 | Data dictionary | Table/column/owner/PII/retention/relationship catalogue | Every sensitive table has owner, access path and retention classification |

## 4. P2 — Productivity and distribution

- Agent renewal calendar and reminders (email/WhatsApp where enabled and consented).
- Improved insurer comparison and quote presentation based only on configured products and verified terms.
- B2B fleet bulk upload validation, row-level correction and reconciliation improvements.
- Partner/insurer API adapters only after contract, sandbox and failure semantics are approved.
- Native push notifications only after token lifecycle, consent, opt-out and delivery monitoring are specified.
- Operational automation for repetitive queue assignment and missing-document reminders.
- Pathy improvements with explicit citations to policy/product data and safe human handoff.

## 5. P3 — Expansion (gated by P0/P1)

- Embedded insurance partner API and partner developer portal.
- New insurance lines and new underwriting automation.
- WhatsApp self-service journeys.
- Advanced analytics and risk models.
- New pricing/telematics or other data-driven products.

Every P3 item requires a business case, regulatory/product review, insurer agreement, data protection review and staged launch plan.

## 6. Work package template

Each work item must include:

1. Problem and measurable outcome.
2. Persona and affected roles.
3. Current behaviour (source paths and tests).
4. Desired behaviour and explicit out-of-scope items.
5. Journey and screen specifications.
6. API contract and authorization rules.
7. Data model and migration impact.
8. State transitions and idempotency requirements.
9. Error, retry, timeout and reconciliation paths.
10. Security/privacy/retention review.
11. Acceptance criteria and test cases.
12. Monitoring, rollout, rollback and operational owner.

## 7. Capacity gate — 1,000 concurrent users

The target is not a capacity claim. Before a 1,000-user test:
- use isolated staging only;
- use synthetic identities and synthetic records;
- mock insurer and payment endpoints or use their sandbox;
- ensure email/WhatsApp/Telegram notifications are suppressed or sandboxed;
- model read, write, upload and AI traffic separately;
- include webhook replay and queue back-pressure tests;
- capture p50/p95/p99, throughput, errors, DB pool wait, CPU, memory, edge duration and provider latency;
- run staged ramps and a soak test;
- stop on error-rate, DB saturation or data-integrity thresholds.

Proposed initial acceptance targets (must be agreed by engineering): ordinary read p95 <800 ms, ordinary write p95 <1.5 s, error rate <1%, no cross-tenant access, no duplicate money side effects. AI and large file uploads need separate latency budgets.

## 8. Explicit non-goals for this backlog

- No production schema or configuration change is authorised by this document.
- No load test against production.
- No new insurer/payment integration without sandbox credentials and signed-off contract.
- No reopening of the customer portal merely because older code exists.
- No claim that current deployment meets 1,000 concurrent users until test evidence is attached.
