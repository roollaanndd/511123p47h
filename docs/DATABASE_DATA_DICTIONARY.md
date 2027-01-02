# SurePath — Database Data Dictionary (source-derived)

> Status: working dictionary, not a live schema dump. This document records tables and columns that are explicitly visible in the checked-in migrations listed below. It does not claim to enumerate every column, constraint, index, trigger, or production-only object. Production parity must be verified against the target Supabase database before using this as an operational schema contract.

## 1. Reading rules and confidence

- **Confirmed** means the table/column/constraint is explicitly created or altered in a migration cited in §7.
- **Partial** means only selected columns or relationships are exposed by the inspected migration; consult the full migration history and live catalog before writing SQL.
- **Gateway-only / deny-all** means browser roles are intentionally blocked by RLS and the data-gateway/service role is the expected access path. It is not a statement that every edge handler is correctly authorized.
- Numeric money fields are documented with their source SQL types; do not assume all monetary values use one unit or rounding rule.
- Foreign keys describe database relationships, not necessarily complete business lifecycle rules.

## 2. Core insurance and finance entities

### public.sp_insurer_finance_terms — Partial, confirmed columns

Purpose: effective-dated commission and additional-income terms per insurer/product.

| Column | SQL type | Meaning / rule |
|---|---|---|
| id | uuid PK | Generated identifier |
| insurer_id | uuid FK → sp_insurers.id | Insurer owner; cascade delete |
| product_type | text | Defaults ALL; constrained to uppercase identifier pattern |
| ojk_commission_rate | numeric(6,4) | 0–1 |
| additional_income_rate | numeric(6,4) | 0–1 |
| effective_from | date | Effective date |
| notes | text nullable | Maximum 500 characters |
| updated_by | text nullable | Actor label |
| created_at / updated_at | timestamptz | Audit timestamps |

Unique key: (insurer_id, product_type, effective_from). Lookup index: insurer/product/effective date descending. RLS enabled; anon/authenticated privileges revoked; intentionally no client policy (deny-all).

### public.sp_policy_revenue — Partial, confirmed columns

Purpose: immutable-at-capture revenue snapshot for each policy order; one row per order.

| Column | SQL type | Meaning / rule |
|---|---|---|
| order_id | uuid PK, FK → sp_policy_orders.id | One-to-one order snapshot; cascade delete |
| insurer_id | uuid nullable FK → sp_insurers.id | Insurer; set null on insurer deletion |
| product_type | text nullable | Product category |
| terms_id | uuid nullable FK → sp_insurer_finance_terms.id | Source terms row; set null on deletion |
| premium_basis | bigint | Non-negative premium basis |
| policy_cost / stamp_duty / other_fees | bigint | Non-negative amounts |
| discount_amount / total_payable | bigint | Non-negative amounts |
| ojk_commission_rate / additional_income_rate / agent_commission_rate | numeric(6,4) | Captured rates |
| ojk_commission_amount / additional_income_amount / agent_commission_amount | bigint | Non-negative captured amounts |
| coin_reward | bigint | Non-negative |
| source | text | ORDER_CREATED or BACKFILL |
| captured_at | timestamptz | Snapshot timestamp |

Index: (insurer_id, captured_at DESC). RLS enabled; anon/authenticated privileges revoked; no client policy. Migration notes define premium_basis as base premium plus extensions (including age loading), before discount and excluding policy cost, stamp duty, app fee and shipping. The migration explicitly says Finance must validate this basis against each insurer agreement.

### public.sp_claims — Partial, confirmed relationships

- policy_id references public.sp_policy_orders(id), with ON DELETE SET NULL after migration 20261219_claims_policy_fk_orders.sql.
- b2b_batch_id nullable FK → sp_b2b_batches.id, ON DELETE SET NULL.
- b2b_item_id nullable FK → sp_b2b_batch_items.id, ON DELETE SET NULL.
- Indexes include policy_id and partial index for non-null b2b_batch_id.
- Claim photos use the private claim-photos bucket; owner folder or staff access is defined by the storage policy in 20261216_claim_photos_private.sql.
- Other claim columns are intentionally not inferred here.

## 3. B2B bulk fleet

### public.sp_b2b_batches — Partial, confirmed columns

Purpose: one bulk fleet batch, aggregate invoice and master policy.

| Column | SQL type | Meaning / rule |
|---|---|---|
| id | uuid PK | Generated batch id |
| batch_number | text | Generated BULK-… identifier; unique index |
| client_id | uuid FK → sp_users.id | Owning B2B client |
| company_name | text | Client company |
| product_type | text | Default FLEET_TLO_FINANCE |
| source_file_name | text nullable | Original file name |
| item_count | integer | Default 0 |
| total_premium_gross / total_discount / total_premium_net | numeric | Aggregate amounts |
| total_admin_fee / total_amount | numeric | Aggregate amounts |
| status | text | DRAFT, SUBMITTED, INVOICED, PAID, ISSUED, CANCELLED |
| insurer_id | uuid nullable FK → sp_users.id | Insurer reference as declared by migration |
| insurer_name | text nullable | Display snapshot |
| master_policy_number / master_policy_document_url | text nullable | Master policy data |
| notes | text nullable | Operational notes |
| created_at / updated_at / issued_at | timestamptz | Lifecycle timestamps |
| cancelled_at | timestamptz nullable | Cancellation timestamp |
| cancelled_by | uuid nullable FK → sp_users.id | Cancelling actor |
| cancel_reason | text nullable | Cancellation reason |

Indexes: unique batch_number; client_id + created_at DESC; status; partial stale-queue index for SUBMITTED/INVOICED.

### public.sp_b2b_batch_items — Partial, confirmed columns

Purpose: one insured financed unit per row in a batch.

| Column | SQL type | Meaning / rule |
|---|---|---|
| id | uuid PK | Generated id |
| batch_id | uuid FK → sp_b2b_batches.id | Parent batch; cascade delete |
| row_no | integer | Source row number |
| nasabah_name / nasabah_ktp / nasabah_phone / nasabah_address | text | Insured/customer identity/contact fields |
| contract_no | text nullable; contract_date | Financing contract reference |
| tenor_months | integer | Default 12 |
| financing_value | numeric | Financed value |
| vehicle_class | text | MOTORCYCLE, CAR, HEAVY_EQUIPMENT |
| make / model | text nullable | Vehicle details |
| model_year | integer nullable | Vehicle year |
| otr | numeric nullable | OTR value |
| plate_no / chassis_no / engine_no / bpkb_no | text nullable | Vehicle identifiers |
| region_text | text nullable | Region label |
| zone | integer | 1, 2, or 3 |
| coverage_type | text | Default TLO |
| rate | numeric | Applied rate |
| premium_gross / discount_rate / discount_amount | numeric | Premium and discount values |
| premium_after_discount / admin_fee / total_premium | numeric | Net and total values |
| flags | jsonb | Defaults [] |
| status | text | PENDING, READY, ISSUED |
| policy_number / certificate_document_url | text nullable | Issuance references |
| created_at / updated_at | timestamptz | Timestamps |
| coverage_end_date | date nullable | Added/used by renewal lookup index |

Index: (batch_id, row_no), plus partial coverage_end_date index.

### Related B2B tables and rules

- sp_b2b_submissions, sp_b2b_quotes and sp_b2b_documents are referenced by B2B hardening migrations. Their complete column definitions are not reconstructed here.
- sp_payments receives nullable batch_id FK → sp_b2b_batches.id; partial index applies where batch_id IS NOT NULL. Existing order_id remains nullable at column level; a batch payment leaves order_id null.
- sp_claims can link to both B2B batch and item.
- sp_b2b_batches and sp_b2b_batch_items have RLS enabled with deny-all policies. They are intended for data-gateway/service-role access, not direct browser table access.
- B2B document client INSERT policy checks submission ownership and requires file_path to begin with <uid>/<submission_id>/ while rejecting '..'. The client may SELECT/INSERT permitted document rows, not UPDATE/DELETE under the 20261213 hardening changes.

## 4. Wallet and manual commission control

### public.sp_manual_commission_requests — Confirmed schema

Purpose: manual commission/coin credit requests with four-eyes approval.

| Column | SQL type | Meaning / rule |
|---|---|---|
| id | uuid PK | Generated request id |
| agent_id | uuid FK → sp_users.id | Beneficiary; delete restricted |
| commission_amount | numeric(14,2) | Non-negative |
| coin_amount | integer | Non-negative |
| policy_ref | text nullable | Policy/offline order reference |
| reason | text | Required reason |
| requested_by | uuid FK → sp_users.id | Requesting actor |
| requested_at | timestamptz | Request time |
| status | text | PENDING, APPROVED, REJECTED, APPLIED |
| decided_by | uuid nullable FK → sp_users.id | Approver; cannot equal requested_by |
| decided_at | timestamptz nullable | Decision time |
| decision_note | text nullable | Decision note |
| applied_wallet_tx_id | uuid nullable FK → sp_wallet_transactions.id | Applied ledger transaction |
| applied_at | timestamptz nullable | Application time |
| created_at | timestamptz | Creation time |

Constraints: at least one of commission_amount/coin_amount > 0; four-eyes distinct actor; decision fields consistent with pending/non-pending status; applied fields required exactly when status=APPLIED. Indexes cover status, agent/time, requester/time. RLS deny-all; gateway only. Intended lifecycle: PENDING → APPROVED → APPLIED or PENDING → REJECTED. Approval by MASTER_ADMIN is required before wallet credit RPC.

### Wallet and withdrawal tables — Partial, referenced

- sp_agent_wallets: withdrawal deduction locks the agent wallet row, checks sufficient balance, updates balance and total_withdrawn.
- sp_wallet_transactions: ledger rows record WITHDRAWAL_DEBIT and WITHDRAWAL_REVERSAL with agent_id, amount, balance_after, reference_id, reference_type and description.
- sp_withdrawals: direct client INSERT policy was removed in 20261213_production_readiness_rls_money.sql; legitimate requests are expected through agent_request_withdrawal in data-gateway.
- request_withdrawal_deduct(uuid, uuid, bigint) and reverse_withdrawal(uuid, uuid, bigint, text) are SECURITY DEFINER RPCs with search_path=public, revoked from PUBLIC/anon/authenticated and granted to service_role only.
- reverse_withdrawal requires exactly one matching debit and prevents a second reversal, under wallet row lock.
- Complete table definitions and all ledger columns must be sourced from the full migration chain before schema-level changes.

## 5. Insurer authentication and access boundaries

### public.sp_insurer_login_codes — Confirmed schema

| Column | SQL type | Meaning / rule |
|---|---|---|
| id | uuid PK | Generated |
| insurer_id | uuid FK → sp_insurers.id | Insurer |
| email | text | Lowercase, max 254 chars |
| code_hash | text | 64 lowercase hex chars |
| salt | text | 32 lowercase hex chars |
| expires_at | timestamptz | Expiry |
| attempts | smallint | Non-negative, default 0 |
| consumed_at | timestamptz nullable | One-time consumption |
| ip | text nullable | Request IP |
| created_at | timestamptz | Created time |

Indexes: open codes by email/time (partial consumed_at IS NULL), and insurer_id. RLS enabled; anon/authenticated privileges revoked; no client policy. The migration describes 10-minute expiry and 5 attempts in the table comment; confirm runtime constants before relying on those values.

### public.sp_insurer_auth_tokens — Partial, confirmed change

- token column is made nullable.
- token_hash stores SHA-256 digest for migrated tokens; plaintext token is cleared once a hash exists.
- Full token table definition and expiry/revocation lifecycle are not reproduced here.

## 6. Security and data-handling invariants

1. Do not expose PII, payment, wallet, insurer finance, B2B bulk or claim-photo records through direct browser table access unless a specific RLS policy explicitly permits the operation.
2. A table being gateway-only does not eliminate the need for per-action authorization, ownership checks, tenant scope, validation and audit in the edge handler.
3. Never treat UI route visibility as authorization.
4. Money mutations must use server-side validated actions and ledger-backed idempotent operations. Withdrawal reversal must match a prior debit exactly and be single-use.
5. Insurer portal credentials are distinct from Supabase user JWTs; insurer actions must be scoped to the linked insurer.
6. B2B file paths must remain bound to the authenticated client and submission. Bulk source evidence must not be replaceable by the client after upload.
7. Keep claim-photo storage private; issue short-lived signed URLs only after an ownership/staff check.
8. Do not infer that a migration is applied in production from its presence in Git. Some migration headers explicitly say manual approval or staged cutover is required.

## 7. Source migrations inspected

- 20260603_lockdown_sensitive_tables.sql — intended staged lockdown; includes explicit warning not to apply wholesale before gateway cutover.
- 20260603_tighten_sp_users_rls.sql — self policies and admin gateway expectation; commented drop of permissive policy is a caveat.
- 20260603_tighten_withdrawals_rls.sql — agent read/insert/cancel policy baseline.
- 20261104_b2b_bulk_fleet.sql — bulk batch and item table definitions, payment batch link, deny-all RLS.
- 20261106150000_manual_commission_requests.sql — manual credit request table and four-eyes constraints.
- 20261210_insurer_email_login.sql — login code table and token hashing changes.
- 20261213_production_readiness_rls_money.sql — withdrawal/B2B write lockdown and wallet RPC guards.
- 20261214_insurer_finance_revenue.sql — insurer finance terms and policy revenue snapshots.
- 20261216_claim_photos_private.sql — private claim-photo bucket policy.
- 20261218_b2b_access_hardening.sql — B2B tenant/document path restrictions.
- 20261219_claims_policy_fk_orders.sql — claims-to-policy-order FK correction.
- 20261224120000_b2b_batch_lifecycle.sql — batch cancellation fields and indexes.
- 20261225040000_insurance_admin_scope.sql — staff/insurer role separation and is_admin() scope.
- 20261226010000_b2b_claims.sql — B2B claim linkage.
- 20261231000000_b2b_batch_audit_columns.sql — B2B batch audit trigger functions.

## 8. Gaps before treating this as authoritative

- Full column inventory for sp_users, sp_clients, sp_policy_orders, sp_payments, sp_claims, sp_agent_wallets, sp_wallet_transactions, sp_withdrawals, sp_insurers, sp_b2b_submissions, sp_b2b_quotes and sp_b2b_documents.
- Production schema diff: columns, constraints, indexes, triggers, policies, grants, extensions and functions.
- Migration application ledger and confirmation of manually applied migrations.
- Explicit data classification/retention schedule for PII, KTP, claim media, financial records and audit logs.
- Per-table data ownership and deletion/retention semantics, including cascade effects.
- Typed mapping between DB columns, data-gateway request/response schemas and frontend models.

**Acceptance status:** useful source-derived reference for the inspected domains; not a complete database contract and not evidence of production parity.
