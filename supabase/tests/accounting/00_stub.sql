-- Tabel tiruan secukupnya untuk menguji pembukuan di Postgres lokal yang kosong.
-- Bentuk kolomnya mengikuti database produksi; isinya karangan. JANGAN dijalankan
-- di database sungguhan.
do $$ begin
  if to_regclass('public.sp_users') is not null then raise exception 'Database ini tidak kosong. Tes hanya untuk database percobaan.'; end if;
end $$;
do $$ declare r text; begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if not exists (select 1 from pg_roles where rolname = r) then execute format('create role %I nologin', r); end if;
  end loop;
end $$;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;

create table public.sp_users (id uuid primary key default gen_random_uuid(), email text not null, name text not null, role text not null default 'CUSTOMER', is_suspended boolean not null default false, deletion_requested_at timestamptz, coins_balance bigint default 0, upline_id uuid);
create table public.sp_insurers (id uuid primary key default gen_random_uuid(), code text not null, name text not null, is_active boolean not null default true);
create table public.sp_policy_orders (
  id uuid primary key default gen_random_uuid(), order_number text default ('ORD-' || upper(substr(gen_random_uuid()::text, 1, 8))), agent_id uuid not null, client_name text not null,
  product_code text not null, product_name text not null, vehicle_type text, coverage_type text not null, sum_insured numeric not null default 0,
  base_premium numeric not null, addon_premium numeric not null default 0, admin_fee numeric not null default 50000, stamp_duty numeric not null default 10000, total_premium numeric not null,
  status text not null default 'SUBMITTED', policy_number text, issued_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  discount_amount bigint default 0, insurer_id uuid, insurer_name text, application_fee bigint not null default 5000, delivery_fee integer default 0,
  payment_status text not null default 'UNPAID', paid_at timestamptz, commission_credited_at timestamptz, deleted_at timestamptz);
create table public.sp_b2b_batches (id uuid primary key default gen_random_uuid(), batch_number text not null default 'BULK-X', client_id uuid, company_name text not null, product_type text not null default 'FLEET', total_amount numeric not null default 0, status text not null default 'DRAFT', insurer_id uuid, issued_at timestamptz, updated_at timestamptz not null default now());
create table public.sp_payments (id uuid primary key default gen_random_uuid(), order_id uuid, batch_id uuid, external_id text not null unique, amount numeric not null, status text not null default 'PENDING', payment_method text, payment_channel text, paid_amount numeric, paid_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
create table public.sp_agent_wallets (id uuid primary key default gen_random_uuid(), agent_id uuid not null unique, balance bigint not null default 0, total_earned bigint not null default 0, total_withdrawn bigint not null default 0, updated_at timestamptz not null default now());
create table public.sp_wallet_transactions (id uuid primary key default gen_random_uuid(), agent_id uuid not null, type text not null, amount bigint not null, balance_after bigint not null, reference_id uuid, reference_type text, description text, created_at timestamptz not null default now(), deleted_at timestamptz);
create table public.sp_coin_ledger (id uuid primary key default gen_random_uuid(), agent_id uuid not null, type text not null, coins bigint not null, rp_value bigint not null, order_id uuid, description text, created_at timestamptz default now());
create table public.sp_withdrawals (id uuid primary key default gen_random_uuid(), agent_id uuid not null, amount bigint not null, xendit_fee bigint not null default 5000, net_amount bigint not null, bank_code text not null, account_number text not null, account_holder_name text not null, status text not null default 'PENDING_L1', xendit_disbursement_id text, xendit_reference text, l1_approved_by uuid, l2_approved_by uuid, l3_approved_by uuid, disbursed_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz);
create table public.sp_policy_revenue (order_id uuid primary key, insurer_id uuid, product_type text, premium_basis bigint not null default 0, policy_cost bigint not null default 0, stamp_duty bigint not null default 0, other_fees bigint not null default 0, discount_amount bigint not null default 0, total_payable bigint not null default 0, ojk_commission_rate numeric not null default 0, ojk_commission_amount bigint not null default 0, additional_income_rate numeric not null default 0, additional_income_amount bigint not null default 0, agent_commission_rate numeric not null default 0, agent_commission_amount bigint not null default 0, coin_reward bigint not null default 0, captured_at timestamptz not null default now());
create table public.sp_admin_notifications (id uuid primary key default gen_random_uuid(), type text not null default 'SYSTEM', title text not null, body text not null, order_id uuid, review_url text, metadata jsonb, read boolean not null default false, created_at timestamptz not null default now());
