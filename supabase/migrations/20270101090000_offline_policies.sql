-- Polis yang ditutup di luar aplikasi, dicatat sebagai produksi resmi.
--
-- Satu berkas = satu polis. Berkas diajukan satu orang dan disetujui orang lain.
-- Saat disetujui, berkas menjadi SATU baris sp_policy_orders berstatus ISSUED,
-- jadi produksi, tier, peringkat, laporan, perpanjangan, komisi, dan koin
-- memakai jalur yang sama dengan order aplikasi. Tidak ada jalur uang kedua.
--
-- Penjagaannya di database, bukan hanya di layar:
--   * pengaju tidak bisa menyetujui berkas, pembayaran, atau pembatalannya sendiri;
--   * satu nomor polis hanya bisa dicatat sekali, termasuk terhadap komisi manual;
--   * order dari berkas ini tidak bisa diubah nilainya lewat menu lain;
--   * order baru dianggap lunas bila pembayaran yang disetujui sudah penuh;
--   * salah catat dibatalkan dengan jurnal balik, tidak pernah dihapus.
--
-- Aditif dan aman dijalankan ulang. Tidak mengubah isi baris yang sudah ada.

-- ── Penormalan nomor polis ───────────────────────────────────────────────────
create or replace function public.sp_policy_key(p_number text)
returns text language sql immutable set search_path to '' as $$
  select nullif(upper(regexp_replace(coalesce(p_number, ''), '[^A-Za-z0-9]', '', 'g')), '')
$$;

-- ── Kolom tambahan pada tabel yang sudah ada ─────────────────────────────────
alter table public.sp_policy_orders add column if not exists entry_source text not null default 'APP';
alter table public.sp_policy_orders add column if not exists earnings_hold boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sp_policy_orders_entry_source_check' and conrelid = 'public.sp_policy_orders'::regclass) then
    alter table public.sp_policy_orders add constraint sp_policy_orders_entry_source_check check (entry_source in ('APP', 'OFFLINE'));
  end if;
end $$;
create index if not exists sp_policy_orders_policy_key_idx on public.sp_policy_orders (public.sp_policy_key(policy_number)) where policy_number is not null;

alter table public.sp_policy_revenue drop constraint if exists sp_policy_revenue_source_check;
alter table public.sp_policy_revenue add constraint sp_policy_revenue_source_check check (source in ('ORDER_CREATED', 'BACKFILL', 'OFFLINE'));

alter table public.sp_wallet_transactions drop constraint if exists sp_wallet_transactions_type_check;
alter table public.sp_wallet_transactions add constraint sp_wallet_transactions_type_check
  check (type in ('COMMISSION_CREDIT', 'COIN_CREDIT', 'WITHDRAWAL_DEBIT', 'WITHDRAWAL_REVERSAL', 'COMMISSION_REVERSAL'));

-- ── Berkas polis ─────────────────────────────────────────────────────────────
create table if not exists public.sp_offline_policies (
  id uuid primary key default gen_random_uuid(),
  case_number text not null unique
    default ('PM-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMM') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6))),
  request_key uuid not null unique,
  source text not null check (source in ('ADMIN', 'AGENT')),
  status text not null default 'DRAFT'
    check (status in ('DRAFT', 'REPORTED', 'NEEDS_AGENT', 'SUBMITTED', 'RETURNED', 'APPROVED', 'REJECTED', 'CANCEL_REQUESTED', 'CANCELLED')),
  version integer not null default 1,

  agent_id uuid not null references public.sp_users(id),
  created_by uuid not null references public.sp_users(id),
  edited_by uuid references public.sp_users(id),
  submitted_by uuid references public.sp_users(id),
  submitted_at timestamptz,
  decided_by uuid references public.sp_users(id),
  decided_at timestamptz,
  decision_note text,

  client_name text not null check (length(btrim(client_name)) between 2 and 200),
  client_phone text,
  client_email text,

  product_line text not null
    check (product_line in ('PROPERTY', 'CAR', 'MOTORCYCLE', 'MARINE', 'ENGINEERING', 'LIABILITY', 'SURETY', 'PA', 'TRAVEL', 'HEALTH', 'LIFE', 'OTHER')),
  product_name text,
  insurer_id uuid references public.sp_insurers(id),
  policy_number text,
  policy_key text generated always as (public.sp_policy_key(policy_number)) stored,
  object_name text,
  object_address text,
  sum_insured bigint check (sum_insured is null or sum_insured > 0),
  start_date date,
  end_date date,
  issued_date date,

  base_premium bigint check (base_premium >= 0),
  addon_premium bigint not null default 0 check (addon_premium >= 0),
  policy_cost bigint not null default 0 check (policy_cost >= 0),
  stamp_duty bigint not null default 0 check (stamp_duty >= 0),
  other_fees bigint not null default 0 check (other_fees >= 0),
  discount_amount bigint not null default 0 check (discount_amount >= 0),
  total_premium bigint generated always as
    (coalesce(base_premium, 0) + addon_premium + policy_cost + stamp_duty + other_fees - discount_amount) stored,
  payee text check (payee in ('SUREPATH', 'INSURER')),

  commission_rate numeric(5,4) check (commission_rate between 0 and 0.30),
  commission_rate_source text check (commission_rate_source in ('PRODUCT', 'CONFIG', 'EXCEPTION')),
  commission_rate_reason text,
  commission_amount bigint,
  coin_rate numeric(5,4) check (coin_rate between 0 and 1),
  coin_reward bigint,
  insurer_commission_rate numeric(6,4) check (insurer_commission_rate between 0 and 1),
  insurer_income_rate numeric(6,4) not null default 0 check (insurer_income_rate between 0 and 1),
  hold_until_insurer_pays boolean not null default false,

  order_id uuid unique references public.sp_policy_orders(id),
  replaces_id uuid references public.sp_offline_policies(id),
  cancel_kind text check (cancel_kind in ('SALAH_CATAT', 'POLIS_BATAL')),
  cancel_reason text,
  cancel_requested_by uuid references public.sp_users(id),
  cancel_requested_at timestamptz,
  cancelled_by uuid references public.sp_users(id),
  cancelled_at timestamptz,
  commission_shortfall bigint not null default 0 check (commission_shortfall >= 0),
  coin_shortfall bigint not null default 0 check (coin_shortfall >= 0),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint offline_total_positive check (coalesce(base_premium, 0) = 0 or
    (coalesce(base_premium, 0) + addon_premium + policy_cost + stamp_duty + other_fees - discount_amount) > 0),
  constraint offline_period check (start_date is null or end_date is null or end_date > start_date),
  constraint offline_four_eyes check (decided_by is null or submitted_by is null or decided_by <> submitted_by),
  constraint offline_four_eyes_cancel check (cancelled_by is null or cancelled_by <> cancel_requested_by),
  constraint offline_exception_reason check (commission_rate_source is distinct from 'EXCEPTION' or length(btrim(coalesce(commission_rate_reason, ''))) >= 10),
  -- Komisi dan koin selalu hasil hitungan, tidak pernah nominal yang diketik.
  constraint offline_commission_math check (commission_amount is null or
    commission_amount = greatest(0, round((coalesce(base_premium, 0) + addon_premium) * commission_rate) - discount_amount)),
  constraint offline_coin_math check (coin_reward is null or
    coin_reward = floor((coalesce(base_premium, 0) + addon_premium) * coin_rate / 1000)),
  constraint offline_complete check (status in ('DRAFT', 'REPORTED', 'NEEDS_AGENT', 'RETURNED', 'REJECTED') or (
    insurer_id is not null and policy_key is not null and object_name is not null and sum_insured is not null
    and start_date is not null and end_date is not null and issued_date is not null and base_premium > 0
    and payee is not null and commission_amount is not null and coin_reward is not null
    and commission_rate_source is not null and insurer_commission_rate is not null and submitted_by is not null))
);
create unique index if not exists sp_offline_policies_policy_unique
  on public.sp_offline_policies (insurer_id, policy_key)
  where policy_key is not null and status not in ('REJECTED', 'CANCELLED');
create index if not exists sp_offline_policies_agent_idx on public.sp_offline_policies (agent_id, created_at desc);
create index if not exists sp_offline_policies_status_idx on public.sp_offline_policies (status, created_at desc);
create index if not exists sp_offline_policies_key_idx on public.sp_offline_policies (policy_key) where policy_key is not null;

create table if not exists public.sp_offline_policy_documents (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.sp_offline_policies(id),
  kind text not null check (kind in ('POLICY', 'PAYMENT_PROOF', 'INVOICE', 'CORRESPONDENCE', 'OTHER')),
  path text not null unique,
  file_name text not null,
  mime text not null,
  size_bytes bigint not null default 0,
  sha256 text,
  status text not null default 'PENDING' check (status in ('PENDING', 'READY', 'REJECTED')),
  uploaded_by uuid not null references public.sp_users(id),
  uploaded_role text,
  created_at timestamptz not null default now(),
  ready_at timestamptz
);
create index if not exists sp_offline_policy_documents_case_idx on public.sp_offline_policy_documents (case_id, created_at);
create index if not exists sp_offline_policy_documents_hash_idx on public.sp_offline_policy_documents (sha256) where sha256 is not null;

-- Linimasa berkas: surat-menyurat, keputusan, uang. Hanya bisa ditambah.
create table if not exists public.sp_offline_policy_events (
  id bigint generated always as identity primary key,
  case_id uuid not null references public.sp_offline_policies(id),
  at timestamptz not null default now(),
  occurred_on date,
  actor_id uuid references public.sp_users(id),
  kind text not null,
  visibility text not null default 'ALL' check (visibility in ('ALL', 'INTERNAL')),
  channel text check (channel in ('WHATSAPP', 'EMAIL', 'TELEPON', 'TATAP_MUKA', 'SISTEM')),
  note text check (note is null or length(note) <= 2000),
  document_id uuid references public.sp_offline_policy_documents(id),
  data jsonb not null default '{}'::jsonb
);
create index if not exists sp_offline_policy_events_case_idx on public.sp_offline_policy_events (case_id, id);

-- ── Pembayaran premi manual (nama kolom sesuai kontrak data keuangan) ────────
alter table public.sp_payments add column if not exists offline_case_id uuid references public.sp_offline_policies(id);
alter table public.sp_payments add column if not exists payee text;
alter table public.sp_payments add column if not exists payer_kind text;
alter table public.sp_payments add column if not exists payer_name text;
alter table public.sp_payments add column if not exists proof_path text;
alter table public.sp_payments add column if not exists bank_reference text;
alter table public.sp_payments add column if not exists recorded_by uuid references public.sp_users(id);
alter table public.sp_payments add column if not exists approved_by uuid references public.sp_users(id);
alter table public.sp_payments add column if not exists approved_at timestamptz;
alter table public.sp_payments add column if not exists decision_note text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'sp_payments_payee_check') then
    alter table public.sp_payments add constraint sp_payments_payee_check check (payee is null or payee in ('SUREPATH', 'INSURER'));
    alter table public.sp_payments add constraint sp_payments_payer_kind_check check (payer_kind is null or payer_kind in ('NASABAH', 'AGEN', 'PERUSAHAAN', 'LEASING', 'LAINNYA'));
    alter table public.sp_payments add constraint sp_payments_four_eyes check (approved_by is null or recorded_by is null or approved_by <> recorded_by);
    alter table public.sp_payments add constraint sp_payments_offline_fields check (offline_case_id is null or
      (payee is not null and payer_kind is not null and recorded_by is not null and amount > 0 and paid_at is not null));
    alter table public.sp_payments add constraint sp_payments_offline_approved check (offline_case_id is null or status <> 'PAID' or approved_by is not null);
  end if;
end $$;
create index if not exists sp_payments_offline_case_idx on public.sp_payments (offline_case_id) where offline_case_id is not null;

-- ── Akses: hanya service_role lewat gateway ──────────────────────────────────
alter table public.sp_offline_policies enable row level security;
alter table public.sp_offline_policy_documents enable row level security;
alter table public.sp_offline_policy_events enable row level security;
revoke all on public.sp_offline_policies, public.sp_offline_policy_documents, public.sp_offline_policy_events from public, anon, authenticated;
grant select, insert, update on public.sp_offline_policies, public.sp_offline_policy_documents to service_role;
grant select, insert on public.sp_offline_policy_events to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('offline-policy-docs', 'offline-policy-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- ── Penjaga ──────────────────────────────────────────────────────────────────
create or replace function public.sp_offline_append_only()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  raise exception 'OFFLINE_APPEND_ONLY' using errcode = 'P0001', hint = 'Linimasa dan berkas hanya bisa ditambah.';
end $$;
drop trigger if exists sp_offline_events_append_only on public.sp_offline_policy_events;
create trigger sp_offline_events_append_only before update or delete on public.sp_offline_policy_events for each row execute function public.sp_offline_append_only();
drop trigger if exists sp_offline_policies_no_delete on public.sp_offline_policies;
create trigger sp_offline_policies_no_delete before delete on public.sp_offline_policies for each row execute function public.sp_offline_append_only();
drop trigger if exists sp_offline_documents_no_delete on public.sp_offline_policy_documents;
create trigger sp_offline_documents_no_delete before delete on public.sp_offline_policy_documents for each row execute function public.sp_offline_append_only();

-- Berkas yang sudah diajukan hanya berubah lewat fungsi di bawah.
create or replace function public.sp_offline_case_guard()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
begin
  if coalesce(current_setting('app.offline_policy', true), '') = 'on' then
    new.updated_at := now();
    return new;
  end if;
  if old.status not in ('DRAFT', 'REPORTED', 'NEEDS_AGENT', 'RETURNED')
     or new.status not in ('DRAFT', 'REPORTED', 'NEEDS_AGENT', 'RETURNED')
     or new.order_id is distinct from old.order_id
     or new.decided_by is distinct from old.decided_by
     or new.source is distinct from old.source
     or new.created_by is distinct from old.created_by then
    raise exception 'OFFLINE_LOCKED' using errcode = 'P0001', hint = 'Berkas ini sudah diajukan. Kembalikan dulu sebelum diubah.';
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists sp_offline_case_guard on public.sp_offline_policies;
create trigger sp_offline_case_guard before update on public.sp_offline_policies for each row execute function public.sp_offline_case_guard();

-- Order dari berkas ini tidak bisa diubah nilainya dari menu lain. Namanya
-- sengaja mendahului sp_orders_payment_lifecycle menurut abjad.
create or replace function public.sp_offline_order_guard()
returns trigger language plpgsql set search_path to 'public', 'pg_temp' as $$
declare v_paid numeric;
begin
  if coalesce(current_setting('app.offline_policy', true), '') <> 'on' then
    if tg_op = 'INSERT' then
      raise exception 'OFFLINE_LOCKED' using errcode = 'P0001', hint = 'Polis manual hanya dibuat lewat persetujuan dua orang.';
    end if;
    if new.entry_source is distinct from old.entry_source or new.earnings_hold is distinct from old.earnings_hold
       or new.status is distinct from old.status or new.payment_status is distinct from old.payment_status
       or new.agent_id is distinct from old.agent_id or new.insurer_id is distinct from old.insurer_id
       or new.policy_number is distinct from old.policy_number or new.sum_insured is distinct from old.sum_insured
       or new.base_premium is distinct from old.base_premium or new.addon_premium is distinct from old.addon_premium
       or new.admin_fee is distinct from old.admin_fee or new.stamp_duty is distinct from old.stamp_duty
       or new.application_fee is distinct from old.application_fee or new.delivery_fee is distinct from old.delivery_fee
       or new.discount_amount is distinct from old.discount_amount or new.total_premium is distinct from old.total_premium
       or new.commission_rate is distinct from old.commission_rate or new.commission_amount is distinct from old.commission_amount
       or new.coin_reward is distinct from old.coin_reward or new.issued_at is distinct from old.issued_at
       or new.commission_credited_at is distinct from old.commission_credited_at or new.deleted_at is distinct from old.deleted_at then
      raise exception 'OFFLINE_LOCKED' using errcode = 'P0001', hint = 'Ubah atau batalkan lewat menu Polis manual.';
    end if;
  end if;
  if tg_op = 'UPDATE' and new.payment_status = 'PAID' and old.payment_status is distinct from 'PAID' then
    select coalesce(sum(coalesce(paid_amount, amount)), 0) into v_paid from sp_payments
     where order_id = new.id and status = 'PAID' and deleted_at is null;
    if v_paid < new.total_premium then
      raise exception 'OFFLINE_NOT_FULLY_PAID' using errcode = 'P0001', hint = 'Premi yang disetujui belum penuh.';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists sp_offline_order_guard on public.sp_policy_orders;
create trigger sp_offline_order_guard before update on public.sp_policy_orders
  for each row when (old.entry_source = 'OFFLINE' or new.entry_source = 'OFFLINE') execute function public.sp_offline_order_guard();
drop trigger if exists sp_offline_order_guard_insert on public.sp_policy_orders;
create trigger sp_offline_order_guard_insert before insert on public.sp_policy_orders
  for each row when (new.entry_source = 'OFFLINE') execute function public.sp_offline_order_guard();

create or replace function public.sp_offline_payment_guard()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  if coalesce(current_setting('app.offline_policy', true), '') = 'on' then return new; end if;
  if new.offline_case_id is not null or (tg_op = 'UPDATE' and old.offline_case_id is not null)
     or exists (select 1 from sp_policy_orders o where o.id = new.order_id and o.entry_source = 'OFFLINE') then
    raise exception 'OFFLINE_LOCKED' using errcode = 'P0001', hint = 'Pembayaran polis manual dicatat lewat menu Polis manual.';
  end if;
  return new;
end $$;
drop trigger if exists sp_offline_payment_guard on public.sp_payments;
create trigger sp_offline_payment_guard before insert or update on public.sp_payments for each row execute function public.sp_offline_payment_guard();

-- Komisi manual lama tidak boleh dipakai untuk polis yang sudah dicatat utuh.
create or replace function public.sp_offline_manual_credit_guard()
returns trigger language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare v_key text := public.sp_policy_key(new.policy_ref);
begin
  if v_key is null or new.status = 'REJECTED' then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended('sp_policy:' || v_key, 0));
  if exists (select 1 from sp_offline_policies where policy_key = v_key and status not in ('REJECTED', 'CANCELLED'))
     or exists (select 1 from sp_policy_orders where public.sp_policy_key(policy_number) = v_key and status not in ('REJECTED', 'CANCELLED') and deleted_at is null) then
    raise exception 'POLICY_ALREADY_RECORDED' using errcode = 'P0001', hint = 'Komisi polis ini mengikuti catatan polisnya.';
  end if;
  return new;
end $$;
drop trigger if exists sp_offline_manual_credit_guard on public.sp_manual_commission_requests;
create trigger sp_offline_manual_credit_guard before insert or update of status, policy_ref on public.sp_manual_commission_requests
  for each row execute function public.sp_offline_manual_credit_guard();

-- Pemicu lama: hanya syaratnya yang bertambah, fungsinya tidak disentuh.
-- 1. Komisi yang ditahan menunggu komisi dari asuransi tidak ikut dicairkan.
drop trigger if exists sp_orders_payment_lifecycle on public.sp_policy_orders;
create trigger sp_orders_payment_lifecycle before update on public.sp_policy_orders
  for each row when (not (new.earnings_hold and new.payment_status = 'PAID')) execute function public.sp_orders_payment_lifecycle();
-- 2. Polis lama yang baru dicatat bukan "order baru" bagi tim dan sistem mitra.
drop trigger if exists trg_notify_new_order on public.sp_policy_orders;
create trigger trg_notify_new_order after insert on public.sp_policy_orders
  for each row when (new.entry_source <> 'OFFLINE') execute function public.notify_admin_telegram();
drop trigger if exists sp_api_orders_webhook on public.sp_policy_orders;
create trigger sp_api_orders_webhook after insert or update of status on public.sp_policy_orders
  for each row when (new.entry_source <> 'OFFLINE') execute function public.sp_api_orders_webhook_trg();
drop trigger if exists sp_api_payments_webhook on public.sp_payments;
create trigger sp_api_payments_webhook after insert or update of status on public.sp_payments
  for each row when (new.offline_case_id is null) execute function public.sp_api_payments_webhook_trg();

-- ── Fungsi kerja ─────────────────────────────────────────────────────────────
create or replace function public.sp_offline_role(p_actor uuid)
returns text language sql stable security definer set search_path to 'public', 'pg_temp' as $$
  select role from sp_users where id = p_actor and coalesce(is_suspended, false) = false
$$;

create or replace function public.sp_offline_check_duplicate(p_case public.sp_offline_policies)
returns void language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('sp_policy:' || p_case.policy_key, 0));
  if exists (select 1 from sp_policy_orders where public.sp_policy_key(policy_number) = p_case.policy_key
              and status not in ('REJECTED', 'CANCELLED') and deleted_at is null and id is distinct from p_case.order_id)
     or exists (select 1 from sp_offline_policies where policy_key = p_case.policy_key and id <> p_case.id
              and status in ('SUBMITTED', 'APPROVED', 'CANCEL_REQUESTED')) then
    raise exception 'POLICY_DUPLICATE' using errcode = 'P0001';
  end if;
  if exists (select 1 from sp_manual_commission_requests where public.sp_policy_key(policy_ref) = p_case.policy_key and status <> 'REJECTED') then
    raise exception 'POLICY_HAS_MANUAL_CREDIT' using errcode = 'P0001';
  end if;
end $$;

create or replace function public.sp_offline_submit(p_case uuid, p_actor uuid, p_version integer)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.version <> p_version then raise exception 'OFFLINE_CHANGED' using errcode = 'P0001'; end if;
  if c.status not in ('DRAFT', 'REPORTED', 'RETURNED') then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if c.policy_key is null then raise exception 'OFFLINE_INCOMPLETE' using errcode = 'P0001'; end if;
  if c.agent_id = p_actor then raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001'; end if;
  perform public.sp_offline_check_duplicate(c);
  perform set_config('app.offline_policy', 'on', true);
  begin
    update sp_offline_policies set status = 'SUBMITTED', submitted_by = p_actor, submitted_at = now(),
      decided_by = null, decided_at = null, decision_note = null, version = version + 1
     where id = c.id returning * into c;
  exception when check_violation then
    perform set_config('app.offline_policy', '', true);
    raise exception 'OFFLINE_INCOMPLETE' using errcode = 'P0001';
  end;
  insert into sp_offline_policy_events (case_id, actor_id, kind, visibility) values (c.id, p_actor, 'SUBMITTED', 'ALL');
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

-- Mencatat premi yang sudah dibayar. Belum dihitung sebelum disetujui orang lain.
create or replace function public.sp_offline_payment_record(
  p_case uuid, p_actor uuid, p_amount bigint, p_paid_on date, p_payee text, p_payer_kind text, p_payer_name text,
  p_bank_reference text, p_document uuid, p_request_key uuid)
returns public.sp_payments language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies; v_doc sp_offline_policy_documents; v_sum numeric; pay sp_payments; v_ext text := 'MANUAL-' || p_request_key::text;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  -- Kiriman ulang dengan kunci yang sama adalah pembayaran yang sama.
  select * into pay from sp_payments where external_id = v_ext;
  if pay.id is not null then
    if pay.offline_case_id is distinct from c.id then raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001'; end if;
    return pay;
  end if;
  if c.status in ('REJECTED', 'CANCELLED', 'CANCEL_REQUESTED') then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if p_amount is null or p_amount <= 0 or p_paid_on is null or p_paid_on > (now() at time zone 'Asia/Jakarta')::date then
    raise exception 'OFFLINE_PAYMENT_INVALID' using errcode = 'P0001';
  end if;
  select * into v_doc from sp_offline_policy_documents where id = p_document and case_id = c.id and status = 'READY';
  if v_doc.id is null then raise exception 'OFFLINE_PROOF_REQUIRED' using errcode = 'P0001'; end if;
  select coalesce(sum(amount), 0) into v_sum from sp_payments where offline_case_id = c.id and status in ('PENDING', 'PAID') and deleted_at is null;
  if coalesce(c.base_premium, 0) > 0 and v_sum + p_amount > c.total_premium then
    raise exception 'OFFLINE_OVERPAID' using errcode = 'P0001';
  end if;
  perform set_config('app.offline_policy', 'on', true);
  insert into sp_payments (order_id, offline_case_id, external_id, amount, status, payment_method, paid_at, payee, payer_kind, payer_name, bank_reference, proof_path, recorded_by)
  values (c.order_id, c.id, v_ext, p_amount, 'PENDING', 'BANK_TRANSFER', (p_paid_on + time '12:00') at time zone 'Asia/Jakarta',
    p_payee, p_payer_kind, nullif(btrim(p_payer_name), ''), nullif(btrim(p_bank_reference), ''), v_doc.path, p_actor)
  returning * into pay;
  insert into sp_offline_policy_events (case_id, actor_id, occurred_on, kind, visibility, document_id, data)
  values (c.id, p_actor, p_paid_on, 'PAYMENT_RECORDED', 'ALL', v_doc.id,
    jsonb_build_object('payment_id', pay.id, 'amount', p_amount, 'payee', p_payee, 'payer_kind', p_payer_kind));
  perform set_config('app.offline_policy', '', true);
  return pay;
end $$;

-- Dipanggil hanya dari fungsi lain, dengan berkas sudah terkunci.
create or replace function public.sp_offline_apply_paid(p_case uuid, p_actor uuid)
returns boolean language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies; o sp_policy_orders; v_sum numeric; v_last timestamptz;
begin
  select * into c from sp_offline_policies where id = p_case;
  if c.order_id is null then return false; end if;
  select * into o from sp_policy_orders where id = c.order_id for update;
  if o.status <> 'ISSUED' then return false; end if;
  if o.payment_status <> 'PAID' then
    select coalesce(sum(coalesce(paid_amount, amount)), 0), max(paid_at) into v_sum, v_last from sp_payments
     where order_id = o.id and status = 'PAID' and deleted_at is null;
    if v_sum < o.total_premium then return false; end if;
    update sp_policy_orders set payment_status = 'PAID', paid_at = v_last, updated_at = now() where id = o.id returning * into o;
    insert into sp_offline_policy_events (case_id, actor_id, occurred_on, kind, visibility, data)
    values (c.id, p_actor, (v_last at time zone 'Asia/Jakarta')::date, 'PREMIUM_PAID', 'ALL', jsonb_build_object('amount', v_sum));
  elsif o.commission_credited_at is null and not o.earnings_hold then
    update sp_policy_orders set updated_at = now() where id = o.id returning * into o;
  else
    return o.commission_credited_at is not null;
  end if;
  if o.commission_credited_at is not null then
    insert into sp_offline_policy_events (case_id, kind, visibility, channel, data)
    values (c.id, 'EARNINGS_CREDITED', 'ALL', 'SISTEM', jsonb_build_object('commission', o.commission_amount, 'coins', o.coin_reward));
    return true;
  end if;
  if o.earnings_hold then
    insert into sp_offline_policy_events (case_id, kind, visibility, channel) values (c.id, 'EARNINGS_HELD', 'ALL', 'SISTEM');
  end if;
  return false;
end $$;

create or replace function public.sp_offline_payment_decide(p_payment uuid, p_actor uuid, p_approve boolean, p_note text)
returns public.sp_payments language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies; pay sp_payments;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select c0.* into c from sp_offline_policies c0 join sp_payments p on p.offline_case_id = c0.id where p.id = p_payment for update of c0;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  select * into pay from sp_payments where id = p_payment for update;
  if pay.recorded_by = p_actor or c.agent_id = p_actor then raise exception 'OFFLINE_SELF_APPROVAL' using errcode = 'P0001'; end if;
  if pay.status <> 'PENDING' then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if p_approve and (c.status <> 'APPROVED' or c.order_id is null) then raise exception 'OFFLINE_APPROVE_POLICY_FIRST' using errcode = 'P0001'; end if;
  if not p_approve and length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'OFFLINE_REASON_REQUIRED' using errcode = 'P0001'; end if;
  perform set_config('app.offline_policy', 'on', true);
  update sp_payments set status = case when p_approve then 'PAID' else 'FAILED' end,
    paid_amount = case when p_approve then amount end, approved_by = p_actor, approved_at = now(),
    decision_note = nullif(btrim(p_note), ''), updated_at = now()
   where id = pay.id returning * into pay;
  insert into sp_offline_policy_events (case_id, actor_id, occurred_on, kind, visibility, note, data)
  values (c.id, p_actor, (pay.paid_at at time zone 'Asia/Jakarta')::date, case when p_approve then 'PAYMENT_APPROVED' else 'PAYMENT_REJECTED' end, 'ALL',
    case when p_approve then null else pay.decision_note end, jsonb_build_object('payment_id', pay.id, 'amount', pay.amount, 'payee', pay.payee));
  if p_approve then perform public.sp_offline_apply_paid(c.id, p_actor); end if;
  perform set_config('app.offline_policy', '', true);
  return pay;
end $$;

-- Keputusan orang kedua. Menyetujui = membuat satu order terbit.
create or replace function public.sp_offline_decide(p_case uuid, p_actor uuid, p_version integer, p_decision text, p_note text)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies; o sp_policy_orders; v_role text; v_agent sp_users; v_basis bigint; v_insurer text; v_issued timestamptz;
begin
  v_role := coalesce(public.sp_offline_role(p_actor), '');
  if v_role not in ('MASTER_ADMIN', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001'; end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.status <> 'SUBMITTED' then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if c.version <> p_version then raise exception 'OFFLINE_CHANGED' using errcode = 'P0001'; end if;
  -- Siapa pun yang membuat, mengubah, atau mengajukan berkas ini tidak bisa menyetujuinya.
  if p_actor = any (array_remove(array[c.created_by, c.edited_by, c.submitted_by, c.agent_id], null)) then raise exception 'OFFLINE_SELF_APPROVAL' using errcode = 'P0001'; end if;
  if p_decision not in ('APPROVE', 'RETURN', 'REJECT') then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if p_decision <> 'APPROVE' and length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'OFFLINE_REASON_REQUIRED' using errcode = 'P0001'; end if;
  perform set_config('app.offline_policy', 'on', true);

  if p_decision <> 'APPROVE' then
    update sp_offline_policies set status = case p_decision when 'RETURN' then 'RETURNED' else 'REJECTED' end,
      decided_by = p_actor, decided_at = now(), decision_note = btrim(p_note), version = version + 1
     where id = c.id returning * into c;
    insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note)
    values (c.id, p_actor, case p_decision when 'RETURN' then 'RETURNED' else 'REJECTED' end, case p_decision when 'RETURN' then 'INTERNAL' else 'ALL' end, btrim(p_note));
    if p_decision = 'REJECT' then
      update sp_payments set status = 'FAILED', decision_note = 'Berkas polis ditolak', updated_at = now() where offline_case_id = c.id and status = 'PENDING';
      if c.source = 'AGENT' then
        insert into sp_notifications (agent_id, type, title, body, metadata)
        values (c.agent_id, 'SYSTEM', 'Laporan polis tidak diterima', 'Laporan atas nama ' || c.client_name || ' tidak diterima: ' || btrim(p_note), jsonb_build_object('offline_case_id', c.id, 'link', 'orders'));
      end if;
    end if;
    perform set_config('app.offline_policy', '', true);
    return c;
  end if;

  if c.commission_rate_source = 'EXCEPTION' and v_role not in ('MASTER_ADMIN', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_EXCEPTION_ROLE' using errcode = 'P0001';
  end if;
  if not exists (select 1 from sp_offline_policy_documents where case_id = c.id and kind = 'POLICY' and status = 'READY') then
    raise exception 'OFFLINE_POLICY_FILE_REQUIRED' using errcode = 'P0001';
  end if;
  select * into v_agent from sp_users where id = c.agent_id;
  if v_agent.role is distinct from 'AGENT' then raise exception 'OFFLINE_AGENT_INVALID' using errcode = 'P0001'; end if;
  perform public.sp_offline_check_duplicate(c);

  v_basis := c.base_premium + c.addon_premium;
  v_issued := (c.issued_date + time '12:00') at time zone 'Asia/Jakarta';
  select name into v_insurer from sp_insurers where id = c.insurer_id;
  insert into sp_policy_orders (agent_id, client_name, client_phone, client_email, product_code, product_name, vehicle_type, vehicle_details,
    coverage_type, sum_insured, zone, base_premium, addon_premium, admin_fee, stamp_duty, application_fee, delivery_fee,
    discount_amount, discount_rate, total_premium, net_premium, commission_rate, commission_amount, coin_reward,
    insurer_id, insurer_name, insurer_decision, insurer_decision_at, start_date, end_date, status, reviewer_id, reviewed_at,
    policy_number, entry_source, earnings_hold)
  values (c.agent_id, c.client_name, c.client_phone, c.client_email, c.product_line, coalesce(nullif(btrim(c.product_name), ''), c.product_line),
    case when c.product_line in ('CAR', 'MOTORCYCLE') then c.product_line end,
    jsonb_build_object('source', 'OFFLINE', 'offline_case_id', c.id, 'case_number', c.case_number, 'object_name', c.object_name, 'object_address', c.object_address,
      'insured', jsonb_build_object('name', c.client_name, 'phone', c.client_phone)),
    c.product_line, c.sum_insured, 0, c.base_premium, c.addon_premium, c.policy_cost, c.stamp_duty, c.other_fees, 0,
    c.discount_amount, least(1, round(c.discount_amount::numeric / v_basis, 4)), c.total_premium, c.total_premium,
    round(c.commission_amount::numeric / v_basis, 4), c.commission_amount, c.coin_reward,
    c.insurer_id, v_insurer, 'APPROVED', v_issued, c.start_date, c.end_date, 'APPROVED', p_actor, now(),
    btrim(c.policy_number), 'OFFLINE', c.hold_until_insurer_pays)
  returning * into o;
  update sp_policy_orders set status = 'ISSUED', issued_at = v_issued, updated_at = now() where id = o.id returning * into o;

  insert into sp_policy_revenue (order_id, insurer_id, product_type, premium_basis, policy_cost, stamp_duty, other_fees, discount_amount, total_payable,
    ojk_commission_rate, ojk_commission_amount, additional_income_rate, additional_income_amount, agent_commission_rate, agent_commission_amount, coin_reward, source)
  values (o.id, c.insurer_id, c.product_line, v_basis, c.policy_cost, c.stamp_duty, c.other_fees, c.discount_amount, c.total_premium,
    c.insurer_commission_rate, round(v_basis * c.insurer_commission_rate), c.insurer_income_rate, round(v_basis * c.insurer_income_rate),
    o.commission_rate, c.commission_amount, c.coin_reward, 'OFFLINE');

  update sp_offline_policies set status = 'APPROVED', order_id = o.id, decided_by = p_actor, decided_at = now(), decision_note = nullif(btrim(p_note), ''), version = version + 1
   where id = c.id returning * into c;
  update sp_payments set order_id = o.id, updated_at = now() where offline_case_id = c.id;
  insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note, data)
  values (c.id, p_actor, 'APPROVED', 'ALL', null, jsonb_build_object('order_id', o.id, 'order_number', o.order_number));
  insert into sp_notifications (agent_id, type, title, body, metadata)
  values (c.agent_id, 'POLICY_ISSUED', 'Polis dicatat SurePath',
    'Polis ' || btrim(c.policy_number) || ' atas nama ' || c.client_name || ' sudah masuk produksi Anda.',
    jsonb_build_object('order_id', o.id, 'link', 'policy:order:' || o.id));
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

-- Menutup berkas yang belum diajukan: laporan mitra yang bukan milik SurePath,
-- atau catatan yang tidak jadi dipakai. Belum ada uang, jadi cukup satu orang,
-- dengan alasan. Berkasnya tetap tersimpan dan nomor polisnya bebas lagi.
create or replace function public.sp_offline_close(p_case uuid, p_actor uuid, p_version integer, p_note text)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.status not in ('DRAFT', 'REPORTED', 'NEEDS_AGENT', 'RETURNED') then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if c.version <> p_version then raise exception 'OFFLINE_CHANGED' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_note, ''))) < 5 then raise exception 'OFFLINE_REASON_REQUIRED' using errcode = 'P0001'; end if;
  perform set_config('app.offline_policy', 'on', true);
  update sp_offline_policies set status = 'REJECTED', decided_by = case when c.submitted_by = p_actor then null else p_actor end, decided_at = now(),
    decision_note = btrim(p_note), version = version + 1
   where id = c.id returning * into c;
  update sp_payments set status = 'FAILED', decision_note = 'Berkas polis ditutup', updated_at = now() where offline_case_id = c.id and status = 'PENDING';
  insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note)
  values (c.id, p_actor, case c.source when 'AGENT' then 'REJECTED' else 'CLOSED' end, case c.source when 'AGENT' then 'ALL' else 'INTERNAL' end, btrim(p_note));
  if c.source = 'AGENT' then
    insert into sp_notifications (agent_id, type, title, body, metadata)
    values (c.agent_id, 'SYSTEM', 'Laporan polis tidak diterima', 'Laporan atas nama ' || c.client_name || ' tidak diterima: ' || btrim(p_note), jsonb_build_object('offline_case_id', c.id, 'link', 'orders'));
  end if;
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

-- Komisi dari asuransi sudah masuk: komisi mitra yang ditahan boleh cair.
create or replace function public.sp_offline_release(p_case uuid, p_actor uuid, p_received_on date, p_reference text)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.status <> 'APPROVED' or not exists (select 1 from sp_policy_orders where id = c.order_id and earnings_hold) then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if p_actor in (c.submitted_by, c.agent_id) then raise exception 'OFFLINE_SELF_APPROVAL' using errcode = 'P0001'; end if;
  if p_received_on is null or p_received_on > (now() at time zone 'Asia/Jakarta')::date or length(btrim(coalesce(p_reference, ''))) < 3 then
    raise exception 'OFFLINE_PAYMENT_INVALID' using errcode = 'P0001';
  end if;
  perform set_config('app.offline_policy', 'on', true);
  -- Tahanan dilepas: pemicu siklus bayar mencairkan komisi bila premi sudah lunas.
  update sp_policy_orders set earnings_hold = false, updated_at = now() where id = c.order_id;
  insert into sp_offline_policy_events (case_id, actor_id, occurred_on, kind, visibility, note)
  values (c.id, p_actor, p_received_on, 'INSURER_COMMISSION_RECEIVED', 'INTERNAL', btrim(p_reference));
  insert into sp_offline_policy_events (case_id, kind, visibility, channel, data)
  select c.id, 'EARNINGS_CREDITED', 'ALL', 'SISTEM', jsonb_build_object('commission', commission_amount, 'coins', coin_reward)
    from sp_policy_orders where id = c.order_id and commission_credited_at is not null;
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

create or replace function public.sp_offline_cancel_request(p_case uuid, p_actor uuid, p_kind text, p_reason text)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'ADMIN', 'FINANCE', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then
    raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001';
  end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.status <> 'APPROVED' then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if length(btrim(coalesce(p_reason, ''))) < 10 then raise exception 'OFFLINE_REASON_REQUIRED' using errcode = 'P0001'; end if;
  perform set_config('app.offline_policy', 'on', true);
  update sp_offline_policies set status = 'CANCEL_REQUESTED', cancel_kind = p_kind, cancel_reason = btrim(p_reason),
    cancel_requested_by = p_actor, cancel_requested_at = now(), version = version + 1 where id = c.id returning * into c;
  insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note) values (c.id, p_actor, 'CANCEL_REQUESTED', 'INTERNAL', c.cancel_reason);
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

-- Pembatalan oleh orang kedua: komisi dan koin dibalik, baris lama tetap ada.
create or replace function public.sp_offline_cancel_decide(p_case uuid, p_actor uuid, p_approve boolean, p_note text)
returns public.sp_offline_policies language plpgsql security definer set search_path to 'public', 'pg_temp' as $$
declare c sp_offline_policies; o sp_policy_orders; w record; v_balance bigint; v_take bigint; v_short bigint := 0; v_coins bigint; v_coin_take bigint := 0; v_have bigint;
begin
  if coalesce(public.sp_offline_role(p_actor), '') not in ('MASTER_ADMIN', 'FINANCE_MANAGER', 'FINANCE_DIRECTOR') then raise exception 'OFFLINE_FORBIDDEN' using errcode = 'P0001'; end if;
  select * into c from sp_offline_policies where id = p_case for update;
  if c.id is null then raise exception 'OFFLINE_NOT_FOUND' using errcode = 'P0001'; end if;
  if c.status <> 'CANCEL_REQUESTED' then raise exception 'OFFLINE_WRONG_STATUS' using errcode = 'P0001'; end if;
  if p_actor in (c.cancel_requested_by, c.agent_id) then raise exception 'OFFLINE_SELF_APPROVAL' using errcode = 'P0001'; end if;
  perform set_config('app.offline_policy', 'on', true);
  if not p_approve then
    update sp_offline_policies set status = 'APPROVED', cancel_kind = null, cancel_reason = null, cancel_requested_by = null, cancel_requested_at = null, version = version + 1
     where id = c.id returning * into c;
    insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note) values (c.id, p_actor, 'CANCEL_REFUSED', 'INTERNAL', nullif(btrim(p_note), ''));
    perform set_config('app.offline_policy', '', true);
    return c;
  end if;

  select * into o from sp_policy_orders where id = c.order_id for update;
  -- Setiap kredit dompet dari order ini dibalik sebesar saldo yang masih ada.
  for w in select id, agent_id, amount, reference_type from sp_wallet_transactions
            where reference_id = o.id and type = 'COMMISSION_CREDIT' and reference_type in ('ORDER', 'OVERRIDE') and deleted_at is null order by created_at loop
    select balance into v_balance from sp_agent_wallets where agent_id = w.agent_id for update;
    v_take := least(greatest(coalesce(v_balance, 0), 0), w.amount);
    v_short := v_short + (w.amount - v_take);
    if v_take > 0 then
      update sp_agent_wallets set balance = balance - v_take, total_earned = greatest(0, total_earned - v_take), updated_at = now()
       where agent_id = w.agent_id returning balance into v_balance;
      insert into sp_wallet_transactions (agent_id, type, amount, balance_after, reference_id, reference_type, description)
      values (w.agent_id, 'COMMISSION_REVERSAL', -v_take, v_balance, o.id, w.reference_type || '_REVERSAL', 'Pembatalan komisi order ' || coalesce(o.order_number, ''));
    end if;
  end loop;
  select coalesce(sum(coins), 0) into v_coins from sp_coin_ledger where order_id = o.id and type = 'EARNED' and agent_id = o.agent_id;
  if v_coins > 0 then
    select greatest(0, coalesce(coins_balance, 0)) into v_have from sp_users where id = o.agent_id for update;
    v_coin_take := least(v_have, v_coins);
    if v_coin_take > 0 then
      insert into sp_coin_ledger (agent_id, type, coins, rp_value, order_id, description)
      values (o.agent_id, 'ADJUSTED', -v_coin_take, -v_coin_take * 1000, o.id, 'Pembatalan koin order ' || coalesce(o.order_number, ''));
      perform increment_coins_balance(o.agent_id, -v_coin_take);
    end if;
  end if;
  update sp_commissions set status = 'CANCELLED' where order_id = o.id and status <> 'CANCELLED';
  update sp_payments set status = 'FAILED', decision_note = 'Berkas polis dibatalkan', updated_at = now() where offline_case_id = c.id and status = 'PENDING';
  -- Salah catat: uangnya nyata tetapi dicatat ulang di berkas pengganti.
  if c.cancel_kind = 'SALAH_CATAT' then
    update sp_payments set status = 'VOID', decision_note = 'Dicatat ulang di berkas pengganti', updated_at = now() where offline_case_id = c.id and status = 'PAID';
  end if;
  update sp_policy_orders set status = 'CANCELLED', cancel_reason = c.cancel_reason, policy_number = null, earnings_hold = false, updated_at = now() where id = o.id;
  update sp_offline_policies set status = 'CANCELLED', cancelled_by = p_actor, cancelled_at = now(), commission_shortfall = v_short, coin_shortfall = greatest(0, v_coins - v_coin_take), version = version + 1
   where id = c.id returning * into c;
  insert into sp_offline_policy_events (case_id, actor_id, kind, visibility, note, data)
  values (c.id, p_actor, 'CANCELLED', 'ALL', c.cancel_reason, jsonb_build_object('commission_shortfall', v_short, 'coin_shortfall', c.coin_shortfall));
  insert into sp_notifications (agent_id, type, title, body, metadata)
  values (c.agent_id, 'ORDER_CANCELLED', 'Catatan polis dibatalkan', 'Polis ' || btrim(c.policy_number) || ' atas nama ' || c.client_name || ' dibatalkan. Komisi dan koinnya ikut dibalik.',
    jsonb_build_object('order_id', o.id, 'link', 'policy:order:' || o.id));
  if v_short > 0 or c.coin_shortfall > 0 then
    insert into sp_admin_notifications (type, title, body, order_id, metadata)
    values ('OFFLINE_CLAWBACK', 'Komisi yang dibatalkan sudah ditarik mitra', 'Berkas ' || c.case_number || ': sebagian komisi atau koin tidak lagi ada di saldo. Tindak lanjuti di menu Polis manual.',
      o.id, jsonb_build_object('case_id', c.id, 'commission_shortfall', v_short, 'coin_shortfall', c.coin_shortfall));
  end if;
  perform set_config('app.offline_policy', '', true);
  return c;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and p.proname like 'sp\_offline\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

notify pgrst, 'reload schema';
