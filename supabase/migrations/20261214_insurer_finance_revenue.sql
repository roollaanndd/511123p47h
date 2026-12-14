-- 20261214_insurer_finance_revenue.sql — v2.20.0 (pencatatan pendapatan per asuransi)
--
-- Permintaan Roland (13 Des 2026): untuk setiap asuransi tercatat berapa
-- komisi OJK yang SurePath dapat dan berapa pendapatan tambahan (additional
-- income), supaya tim finance bisa menyusun laporan keuangan, akuntansi dan
-- pajak. OONA: komisi OJK 25%, pendapatan tambahan 25%.
--
-- 1. sp_insurer_finance_terms — tarif per asuransi (per jenis produk atau
--    'ALL'), berlaku mulai tanggal tertentu. Perubahan tarif = baris baru
--    dengan effective_from baru, jadi riwayat tarif tidak hilang.
-- 2. sp_policy_revenue — satu baris per order polis: angka yang dikunci saat
--    order dibuat (dasar premi, tarif & nominal komisi OJK, pendapatan
--    tambahan, diskon, komisi agen, koin, biaya polis, materai). Laporan
--    membaca baris ini, jadi mengubah tarif kemudian TIDAK mengubah laporan
--    periode yang sudah lewat.
--
-- Dasar perhitungan (premium_basis) = premi dasar + perluasan (termasuk
-- loading usia), SEBELUM diskon dan TANPA biaya polis, materai, biaya
-- aplikasi dan ongkos kirim. Tim finance perlu mengonfirmasi dasar ini
-- terhadap perjanjian dengan masing-masing asuransi.
--
-- Kedua tabel deny-all (RLS tanpa policy): tidak terbaca aplikasi agen,
-- nasabah, mitra B2B, maupun portal asuransi. Hanya data-gateway
-- (service_role) melalui aksi admin finance.
--
-- Aditif & aman diulang. Rollback:
--   drop table if exists public.sp_policy_revenue;
--   drop table if exists public.sp_insurer_finance_terms;

create table if not exists public.sp_insurer_finance_terms (
  id                     uuid primary key default gen_random_uuid(),
  insurer_id             uuid not null references public.sp_insurers(id) on delete cascade,
  -- 'ALL' berlaku untuk semua produk asuransi tsb; jenis produk spesifik
  -- (mis. 'CAR') mengalahkan 'ALL' bila keduanya ada.
  product_type           text not null default 'ALL'
                           check (product_type ~ '^[A-Z_]{2,30}$'),
  ojk_commission_rate    numeric(6,4) not null default 0
                           check (ojk_commission_rate >= 0 and ojk_commission_rate <= 1),
  additional_income_rate numeric(6,4) not null default 0
                           check (additional_income_rate >= 0 and additional_income_rate <= 1),
  effective_from         date not null default current_date,
  notes                  text check (notes is null or length(notes) <= 500),
  updated_by             text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now(),
  unique (insurer_id, product_type, effective_from)
);

create index if not exists sp_insurer_finance_terms_lookup_idx
  on public.sp_insurer_finance_terms (insurer_id, product_type, effective_from desc);

alter table public.sp_insurer_finance_terms enable row level security;
revoke all on public.sp_insurer_finance_terms from anon, authenticated;
-- Sengaja tanpa policy: deny-all untuk anon/authenticated.

comment on table public.sp_insurer_finance_terms is
  'v2.20.0 — komisi OJK & pendapatan tambahan SurePath per asuransi. Hanya gateway (admin finance).';

create table if not exists public.sp_policy_revenue (
  order_id                 uuid primary key references public.sp_policy_orders(id) on delete cascade,
  insurer_id               uuid references public.sp_insurers(id) on delete set null,
  product_type             text,
  terms_id                 uuid references public.sp_insurer_finance_terms(id) on delete set null,
  premium_basis            bigint not null default 0 check (premium_basis >= 0),
  policy_cost              bigint not null default 0 check (policy_cost >= 0),
  stamp_duty               bigint not null default 0 check (stamp_duty >= 0),
  other_fees               bigint not null default 0 check (other_fees >= 0),
  discount_amount          bigint not null default 0 check (discount_amount >= 0),
  total_payable            bigint not null default 0 check (total_payable >= 0),
  ojk_commission_rate      numeric(6,4) not null default 0,
  ojk_commission_amount    bigint not null default 0 check (ojk_commission_amount >= 0),
  additional_income_rate   numeric(6,4) not null default 0,
  additional_income_amount bigint not null default 0 check (additional_income_amount >= 0),
  agent_commission_rate    numeric(6,4) not null default 0,
  agent_commission_amount  bigint not null default 0 check (agent_commission_amount >= 0),
  coin_reward              bigint not null default 0 check (coin_reward >= 0),
  -- 'ORDER_CREATED' = dikunci otomatis saat order dibuat;
  -- 'BACKFILL'      = dicatat belakangan oleh admin finance untuk order lama.
  source                   text not null default 'ORDER_CREATED'
                             check (source in ('ORDER_CREATED', 'BACKFILL')),
  captured_at              timestamptz not null default now()
);

create index if not exists sp_policy_revenue_insurer_idx
  on public.sp_policy_revenue (insurer_id, captured_at desc);

alter table public.sp_policy_revenue enable row level security;
revoke all on public.sp_policy_revenue from anon, authenticated;
-- Sengaja tanpa policy: deny-all untuk anon/authenticated.

comment on table public.sp_policy_revenue is
  'v2.20.0 — snapshot pendapatan per order (komisi OJK, pendapatan tambahan, diskon, komisi agen). Hanya gateway (admin finance).';

-- OONA: komisi OJK 25%, pendapatan tambahan 25% (Roland, 13 Des 2026).
insert into public.sp_insurer_finance_terms
  (insurer_id, product_type, ojk_commission_rate, additional_income_rate, effective_from, notes, updated_by)
select i.id, 'ALL', 0.25, 0.25, date '2026-12-13',
       'Dari Roland 13 Des 2026: komisi OJK 25%, additional 25%.', 'migration'
from public.sp_insurers i
where i.code = 'OONA'
  and not exists (
    select 1 from public.sp_insurer_finance_terms t
    where t.insurer_id = i.id and t.product_type = 'ALL'
  );
