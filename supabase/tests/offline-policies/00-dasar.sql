-- Potongan skema yang dipakai uji polis manual. Bentuknya sama dengan database
-- langsung per 30 Des 2026 (tabel lain tidak ikut). Hanya untuk uji lokal:
-- jangan dijalankan di Supabase.
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage;
create function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);

create table public.sp_agent_tiers (id uuid default gen_random_uuid() primary key, code text not null unique, name text not null, coin_bonus_rate numeric default 0 not null, l1_override_rate numeric default 0 not null, l2_override_rate numeric default 0 not null, is_default boolean default false not null, is_active boolean default true not null);
create table public.sp_users (id uuid default gen_random_uuid() primary key, email text not null unique, name text not null, phone text, role text default 'CUSTOMER' not null, agent_code text unique, commission_rate numeric(5,4) default 0.10, coins_balance bigint default 0, upline_id uuid references public.sp_users(id), override_commission_total bigint default 0 not null, tier text default 'STANDARD' not null, is_suspended boolean default false not null, created_at timestamptz default now());
create table public.sp_insurers (id uuid default gen_random_uuid() primary key, code text not null unique, name text not null, is_active boolean default true not null);
create table public.sp_insurer_finance_terms (id uuid default gen_random_uuid() primary key, insurer_id uuid not null, product_type text default 'ALL' not null, ojk_commission_rate numeric(6,4) default 0 not null, additional_income_rate numeric(6,4) default 0 not null, effective_from date default current_date not null);
create table public.sp_audit_log (id uuid default gen_random_uuid() not null, table_name text not null, row_id text, action text not null, old_data jsonb, new_data jsonb, actor_id uuid, actor_email text, session_info text, reason text, created_at timestamptz default now() not null);
create table public.sp_policy_orders (id uuid default gen_random_uuid() primary key, order_number text default ('ORD-' || upper(substr(gen_random_uuid()::text, 1, 8))) unique, agent_id uuid not null references public.sp_users(id), client_id uuid references public.sp_users(id), client_name text not null, client_phone text, client_ktp text, product_code text not null, product_name text not null, vehicle_type text, vehicle_details jsonb default '{}'::jsonb, vehicle_image_url text, ai_score integer, ai_verdict text, ai_findings jsonb default '[]'::jsonb, coverage_type text not null, sum_insured numeric not null, zone integer not null, vehicle_category integer, addons jsonb default '{}'::jsonb not null, base_premium numeric not null, addon_premium numeric default 0 not null, admin_fee numeric default 50000 not null, stamp_duty numeric default 10000 not null, total_premium numeric not null, ojk_rate numeric, start_date date, end_date date, status text default 'SUBMITTED' not null, reviewer_id uuid references public.sp_users(id), reviewer_notes text, reviewed_at timestamptz, policy_number text unique, policy_document_url text, issued_at timestamptz, sp_policy_id uuid, created_at timestamptz default now() not null, updated_at timestamptz default now() not null, discount_rate numeric(5,4) default 0, discount_amount bigint default 0, net_premium bigint, commission_rate numeric(5,4), commission_amount bigint, coin_reward bigint default 0, insurer_id uuid references public.sp_insurers(id), insurer_name text, application_fee bigint default 5000 not null, deleted_at timestamptz, insurer_decision text, insurer_decision_notes text, insurer_decision_at timestamptz, client_email text, delivery_method text default 'DIGITAL', delivery_region text, delivery_fee integer default 0, payment_status text default 'UNPAID' not null check (payment_status in ('UNPAID','PAID')), paid_at timestamptz, payment_due_at timestamptz, payment_reminder_count integer default 0 not null, commission_credited_at timestamptz, cancel_reason text);
create table public.sp_payments (id uuid default gen_random_uuid() primary key, order_id uuid references public.sp_policy_orders(id) on delete cascade, external_id text not null unique, xendit_invoice_id text unique, invoice_url text, amount numeric not null, currency text default 'IDR' not null, status text default 'PENDING' not null, payment_method text, payment_channel text, paid_amount numeric, paid_at timestamptz, payer_email text, xendit_payload jsonb default '{}'::jsonb, created_at timestamptz default now() not null, updated_at timestamptz default now() not null, deleted_at timestamptz, batch_id uuid);
create table public.sp_commissions (id uuid default gen_random_uuid() primary key, agent_id uuid not null references public.sp_users(id), policy_id uuid, client_name text, product_type text, premium_amount numeric, commission_rate numeric, commission_amount numeric not null, status text default 'PENDING', paid_at timestamptz, created_at timestamptz default now(), discount_rate numeric(5,4) default 0, coin_reward bigint default 0, order_id uuid, order_number text, deleted_at timestamptz);
create table public.sp_agent_wallets (id uuid default gen_random_uuid() primary key, agent_id uuid not null unique references public.sp_users(id), balance bigint default 0 not null check (balance >= 0), total_earned bigint default 0 not null, total_withdrawn bigint default 0 not null, updated_at timestamptz default now() not null);
create table public.sp_wallet_transactions (id uuid default gen_random_uuid() primary key, agent_id uuid not null references public.sp_users(id), type text not null constraint sp_wallet_transactions_type_check check (type in ('COMMISSION_CREDIT','COIN_CREDIT','WITHDRAWAL_DEBIT','WITHDRAWAL_REVERSAL')), amount bigint not null, balance_after bigint not null, reference_id uuid, reference_type text, description text, created_at timestamptz default now() not null, deleted_at timestamptz, constraint sp_wallet_transactions_reference_unique unique (reference_id, reference_type));
create table public.sp_coin_ledger (id uuid default gen_random_uuid() primary key, agent_id uuid not null, type text not null check (type in ('EARNED','REDEEMED','ADJUSTED')), coins bigint not null, rp_value bigint not null, order_id uuid, description text, created_at timestamptz default now(), unique (agent_id, order_id, type));
create table public.sp_policy_revenue (order_id uuid primary key references public.sp_policy_orders(id) on delete cascade, insurer_id uuid, product_type text, terms_id uuid, premium_basis bigint default 0 not null, policy_cost bigint default 0 not null, stamp_duty bigint default 0 not null, other_fees bigint default 0 not null, discount_amount bigint default 0 not null, total_payable bigint default 0 not null, ojk_commission_rate numeric(6,4) default 0 not null, ojk_commission_amount bigint default 0 not null, additional_income_rate numeric(6,4) default 0 not null, additional_income_amount bigint default 0 not null, agent_commission_rate numeric(6,4) default 0 not null, agent_commission_amount bigint default 0 not null, coin_reward bigint default 0 not null, source text default 'ORDER_CREATED' not null constraint sp_policy_revenue_source_check check (source in ('ORDER_CREATED','BACKFILL')), captured_at timestamptz default now() not null);
create table public.sp_manual_commission_requests (id uuid default gen_random_uuid() primary key, agent_id uuid not null references public.sp_users(id), commission_amount numeric(14,2) default 0 not null, coin_amount integer default 0 not null, policy_ref text, reason text not null, requested_by uuid not null references public.sp_users(id), requested_at timestamptz default now() not null, status text default 'PENDING' not null check (status in ('PENDING','APPROVED','REJECTED','APPLIED')), decided_by uuid, decided_at timestamptz, decision_note text, applied_wallet_tx_id uuid, applied_at timestamptz, created_at timestamptz default now() not null);
create table public.sp_admin_notifications (id uuid default gen_random_uuid() primary key, type text default 'SYSTEM' not null, title text not null, body text not null, order_id uuid, review_url text, metadata jsonb, read boolean default false not null, created_at timestamptz default now() not null);
create table public.sp_notifications (id uuid default gen_random_uuid() primary key, agent_id uuid not null, type text default 'SYSTEM' not null, title text not null, body text not null, read boolean default false not null, metadata jsonb default '{}'::jsonb not null, created_at timestamptz default now() not null);

-- Penghitung pengganti notifikasi dan webhook keluar, supaya uji bisa melihat
-- apakah pemicunya jalan tanpa mengirim apa pun.
create table public.uji_keluar (jenis text, ref uuid);
create function public.notify_admin_telegram() returns trigger language plpgsql as $$ begin insert into public.uji_keluar values ('telegram_order', new.id); return new; end $$;
create function public.sp_api_enqueue_webhook(p_event text, p_order_id uuid, p_agent_id uuid, p_insurer_id uuid, p_payload jsonb) returns void language plpgsql as $$ begin insert into public.uji_keluar values ('webhook:' || p_event, p_order_id); end $$;

create function public.sp_payment_term_days() returns integer language sql immutable set search_path to '' as $$ select 14 $$;
create function public.increment_coins_balance(p_agent_id uuid, p_delta bigint) returns void language plpgsql security definer set search_path to 'public','pg_temp' as $$
begin update sp_users set coins_balance = coalesce(coins_balance, 0) + p_delta where id = p_agent_id; end $$;
create function public.credit_agent_wallet(p_agent_id uuid, p_amount bigint, p_reference_id uuid default null, p_reference_type text default 'ORDER', p_description text default 'Komisi diterima') returns void language plpgsql security definer set search_path to 'public' as $$
declare v_balance bigint;
begin
  insert into sp_agent_wallets (agent_id, balance, total_earned) values (p_agent_id, p_amount, p_amount)
  on conflict (agent_id) do update set balance = sp_agent_wallets.balance + p_amount, total_earned = sp_agent_wallets.total_earned + p_amount, updated_at = now();
  select balance into v_balance from sp_agent_wallets where agent_id = p_agent_id;
  insert into sp_wallet_transactions (agent_id, type, amount, balance_after, reference_id, reference_type, description)
  values (p_agent_id, 'COMMISSION_CREDIT', p_amount, v_balance, p_reference_id, p_reference_type, p_description);
end $$;
create function public.request_withdrawal_deduct(p_withdrawal_id uuid, p_agent_id uuid, p_amount bigint) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_balance bigint;
begin
  select balance into v_balance from sp_agent_wallets where agent_id = p_agent_id for update;
  if v_balance is null or v_balance < p_amount then raise exception 'Insufficient wallet balance'; end if;
  update sp_agent_wallets set balance = balance - p_amount, total_withdrawn = total_withdrawn + p_amount where agent_id = p_agent_id returning balance into v_balance;
  insert into sp_wallet_transactions (agent_id, type, amount, balance_after, reference_id, reference_type, description)
  values (p_agent_id, 'WITHDRAWAL_DEBIT', -p_amount, v_balance, p_withdrawal_id, 'WITHDRAWAL', 'Penarikan dana diproses');
end $$;
-- Versi ringkas sp_settle_order_earnings: penjual, koin, notifikasi (tanpa upline).
create function public.sp_settle_order_earnings(p_order public.sp_policy_orders) returns void language plpgsql security definer set search_path to 'public' as $$
declare v_role text; v_commission bigint := greatest(coalesce(p_order.commission_amount, 0), 0); v_coins bigint := greatest(coalesce(p_order.coin_reward, 0), 0); v_id uuid; v_status text;
begin
  select role into v_role from sp_users where id = p_order.agent_id;
  if v_role is distinct from 'AGENT' then return; end if;
  if v_commission > 0 then
    select id, status into v_id, v_status from sp_commissions where order_id = p_order.id and status <> 'CANCELLED' and deleted_at is null order by created_at limit 1;
    if v_status is distinct from 'PAID' then
      perform credit_agent_wallet(p_order.agent_id, v_commission, p_order.id, 'ORDER', 'Komisi order ' || coalesce(p_order.order_number, ''));
    end if;
    if v_id is not null and v_status <> 'PAID' then
      update sp_commissions set status = 'PAID', paid_at = now(), commission_amount = v_commission, premium_amount = p_order.total_premium, commission_rate = p_order.commission_rate, coin_reward = v_coins where id = v_id;
    elsif v_id is null then
      insert into sp_commissions (agent_id, order_id, order_number, client_name, product_type, premium_amount, commission_rate, commission_amount, coin_reward, status, paid_at)
      values (p_order.agent_id, p_order.id, p_order.order_number, p_order.client_name, coalesce(p_order.vehicle_type, p_order.product_code), p_order.total_premium, p_order.commission_rate, v_commission, v_coins, 'PAID', now());
    end if;
  end if;
  if v_coins > 0 and not exists (select 1 from sp_coin_ledger where agent_id = p_order.agent_id and order_id = p_order.id and type = 'EARNED') then
    insert into sp_coin_ledger (agent_id, type, coins, rp_value, order_id, description) values (p_order.agent_id, 'EARNED', v_coins, v_coins * 1000, p_order.id, 'Koin dari order ' || coalesce(p_order.order_number, ''));
    perform increment_coins_balance(p_order.agent_id, v_coins);
  end if;
  insert into sp_notifications (agent_id, type, title, body, metadata) values (p_order.agent_id, 'COMMISSION_EARNED', 'Komisi & Koin Cair', 'uji', jsonb_build_object('order_id', p_order.id));
end $$;
