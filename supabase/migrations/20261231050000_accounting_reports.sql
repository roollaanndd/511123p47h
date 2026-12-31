-- 20261231050000_accounting_reports.sql
-- Pembukuan SurePath, bagian 5: angka laporan, tutup buku, dan pemeriksaan harian.
-- Semua angka dibaca dari baris jurnal. Tidak ada angka laporan yang disimpan terpisah.

create table if not exists public.sp_acc_check_runs (
  id uuid primary key default gen_random_uuid(),
  no bigint not null unique,   -- diisi berurutan di bawah kunci, jadi nomor yang hilang berarti baris yang dihapus
  at timestamptz not null default now(),
  ok boolean not null,
  results jsonb not null,
  ledger_head text,
  journal_count bigint not null,
  audit_count bigint not null default 0,
  audit_head text,
  actor uuid
);
drop trigger if exists sp_acc_check_runs_kunci on public.sp_acc_check_runs;
create trigger sp_acc_check_runs_kunci before update or delete on public.sp_acc_check_runs for each row execute function public.sp_acc_no_change();

-- ── Angka dasar laporan ─────────────────────────────────────────────────────
create or replace function public.sp_acc_api_balances(p_actor uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(jsonb_build_object('code', a.code, 'name', a.name, 'kind', a.kind, 'section', a.section, 'active', a.active, 'allow_manual', a.allow_manual, 'note', a.note,
      'opening', coalesce(x.o,0), 'debit', coalesce(x.d,0), 'credit', coalesce(x.c,0)) order by a.code), '[]'::jsonb)
    from public.sp_acc_accounts a left join (
      select l.account_code, sum(l.debit - l.credit) filter (where j.entry_date < p_from) o, sum(l.debit) filter (where j.entry_date >= p_from) d, sum(l.credit) filter (where j.entry_date >= p_from) c
      from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where j.entry_date <= p_to group by 1) x on x.account_code = a.code);
end $$;

/* Per bulan: net = debit - kredit, akun laba rugi saja, ditambah saldo kas akhir bulan. */
create or replace function public.sp_acc_api_monthly(p_actor uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(jsonb_build_object('month', m, 'section', section, 'net', net) order by m, section), '[]'::jsonb) from (
    select to_char(date_trunc('month', j.entry_date), 'YYYY-MM') m, a.section, sum(l.debit - l.credit) net
    from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_acc_accounts a on a.code = l.account_code
    where j.entry_date between p_from and p_to and a.kind in ('PENDAPATAN','BEBAN') group by 1, 2) x);
end $$;

/* Pendapatan dan beban langsung per asuransi, produk, atau mitra. */
create or replace function public.sp_acc_api_by(p_actor uuid, p_from date, p_to date, p_dim text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  if p_dim not in ('ASURANSI','PRODUK','MITRA') then raise exception 'ACC_INPUT_INVALID'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('key', k, 'name', case p_dim when 'ASURANSI' then (select name from public.sp_insurers where id::text = k) when 'MITRA' then (select name from public.sp_users where id::text = k) else k end,
      'income', inc, 'cost', cost, 'policies', pol) order by inc desc, k), '[]'::jsonb) from (
    select case p_dim when 'ASURANSI' then l.insurer_id::text when 'MITRA' then l.agent_id::text else l.product_type end k,
      sum(l.credit - l.debit) filter (where a.section = 'PENDAPATAN_USAHA') inc, coalesce(sum(l.debit - l.credit) filter (where a.section = 'BEBAN_LANGSUNG'),0) cost,
      count(distinct l.order_id) filter (where l.account_code in ('4110','4120')) pol
    from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_acc_accounts a on a.code = l.account_code
    where j.entry_date between p_from and p_to and a.section in ('PENDAPATAN_USAHA','BEBAN_LANGSUNG') group by 1) x);
end $$;

/* Arus kas langsung: lawan dari setiap gerakan kas, jadi jumlahnya selalu sama dengan perubahan kas.
   Saldo awal pembukuan bukan uang masuk: ia menjadi saldo awal laporan. */
create or replace function public.sp_acc_api_cashflow(p_actor uuid, p_from date, p_to date) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_open numeric; v_close numeric; v_rows jsonb;
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  with awal as (select j.id from public.sp_acc_journals j where j.kind = 'SALDO_AWAL' or exists (select 1 from public.sp_acc_journals o where o.id = j.reversal_of and o.kind = 'SALDO_AWAL'))
  select coalesce(sum(l.debit-l.credit) filter (where j.entry_date < p_from or j.id in (select id from awal)),0), coalesce(sum(l.debit-l.credit),0) into v_open, v_close
    from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id join public.sp_acc_accounts a on a.code = l.account_code and a.section = 'KAS' where j.entry_date <= p_to;
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'section', section, 'kind', kind, 'in', i, 'out', o) order by code), '[]'::jsonb) into v_rows from (
    select a.code, a.name, a.section, a.kind, sum(l.credit) i, sum(l.debit) o
    from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id
      -- Utang untuk pembelian aset dibayar belakangan: tetap arus kas investasi.
      join public.sp_acc_accounts a on a.code = case when l.tag = 'ASET' and l.account_code = '2210' then '1510' else l.account_code end
    where j.entry_date between p_from and p_to and a.section <> 'KAS' and j.kind <> 'SALDO_AWAL' and not exists (select 1 from public.sp_acc_journals o where o.id = j.reversal_of and o.kind = 'SALDO_AWAL')
      and exists (select 1 from public.sp_acc_lines k join public.sp_acc_accounts ka on ka.code = k.account_code and ka.section = 'KAS' where k.journal_id = j.id)
    group by a.code, a.name, a.section, a.kind) x;
  return jsonb_build_object('opening', v_open, 'closing', v_close, 'rows', v_rows);
end $$;

create or replace function public.sp_acc_api_ledger(p_actor uuid, p_code text, p_from date, p_to date, p_limit integer default 200, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_open numeric; v_n bigint; v_rows jsonb;
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  select coalesce(sum(l.debit-l.credit),0) into v_open from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.account_code = p_code and j.entry_date < p_from;
  select count(*) into v_n from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.account_code = p_code and j.entry_date between p_from and p_to;
  select coalesce(jsonb_agg(to_jsonb(x) order by x.n), '[]'::jsonb) into v_rows from (
    select row_number() over w n, j.id journal_id, j.journal_no, j.entry_date date, j.memo, j.kind, l.debit, l.credit, v_open + sum(l.debit - l.credit) over (order by j.entry_date, j.chain_no, l.line_no) balance
    from public.sp_acc_lines l join public.sp_acc_journals j on j.id = l.journal_id where l.account_code = p_code and j.entry_date between p_from and p_to
    window w as (order by j.entry_date, j.chain_no, l.line_no) order by j.entry_date, j.chain_no, l.line_no limit greatest(1, least(p_limit, 5000)) offset greatest(0, p_offset)) x;
  return jsonb_build_object('opening', v_open, 'total', v_n, 'rows', v_rows);
end $$;

create or replace function public.sp_acc_api_journals(p_actor uuid, p_from date, p_to date, p_kind text default null, p_search text default null, p_limit integer default 50, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_n bigint; v_rows jsonb; v_s text := nullif(btrim(coalesce(p_search,'')),'');
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  if v_s is not null then v_s := '%' || replace(replace(replace(left(v_s,60), '\', '\\'), '%', '\%'), '_', '\_') || '%'; end if;
  select count(*) into v_n from public.sp_acc_journals j where j.entry_date between p_from and p_to and (p_kind is null or j.kind = p_kind) and (v_s is null or j.memo ilike v_s or j.journal_no ilike v_s);
  select coalesce(jsonb_agg(x.o order by x.chain_no desc), '[]'::jsonb) into v_rows from (
    select j.chain_no, jsonb_build_object('id', j.id, 'journal_no', j.journal_no, 'entry_date', j.entry_date, 'event_date', j.event_date, 'kind', j.kind, 'source_type', j.source_type, 'memo', j.memo, 'total', j.total,
      'reversal_of', j.reversal_of, 'reversed_by', (select r.journal_no from public.sp_acc_journals r where r.reversal_of = j.id), 'created_by', (select name from public.sp_users where id = j.created_by),
      'approved_by', (select coalesce(jsonb_agg(u.name), '[]'::jsonb) from public.sp_users u where u.id = any(j.approved_by)), 'posted_at', j.posted_at, 'row_hash', left(j.row_hash, 12),
      'lines', (select jsonb_agg(jsonb_build_object('code', l.account_code, 'name', a.name, 'debit', l.debit, 'credit', l.credit) order by l.line_no) from public.sp_acc_lines l join public.sp_acc_accounts a on a.code = l.account_code where l.journal_id = j.id)) o
    from public.sp_acc_journals j where j.entry_date between p_from and p_to and (p_kind is null or j.kind = p_kind) and (v_s is null or j.memo ilike v_s or j.journal_no ilike v_s)
    order by j.chain_no desc limit greatest(1, least(p_limit, 500)) offset greatest(0, p_offset)) x;
  return jsonb_build_object('total', v_n, 'rows', v_rows, 'my_level', public.sp_acc_level(p_actor));
end $$;

/* Umur utang premi ke asuransi (2120), piutang komisi dari asuransi (1210), atau premi yang masih dititipkan (2110), per order. */
create or replace function public.sp_acc_api_aging(p_actor uuid, p_what text, p_at date default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_at date := coalesce(p_at, public.sp_acc_today());
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  if p_what not in ('UTANG_PREMI','PIUTANG_KOMISI') then raise exception 'ACC_INPUT_INVALID'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('order_id', o.order_id, 'order_number', coalesce(p.order_number, b.batch_number, f.label), 'client_name', coalesce(p.client_name, b.company_name), 'policy_number', p.policy_number, 'insurer_id', o.insurer_id, 'insurer_name', i.name,
      'amount', o.open_amount, 'since', o.since, 'days', v_at - o.since, 'due', o.since + d.days, 'overdue', o.open_amount > 0 and coalesce(v_at > o.since + d.days, false),
      'pending', exists (select 1 from public.sp_acc_requests q where q.status = 'MENUNGGU' and q.kind in ('SETORAN','KOMISI_MASUK') and q.payload->'order_ids' ? o.order_id::text and (q.kind = case p_what when 'UTANG_PREMI' then 'SETORAN' else 'KOMISI_MASUK' end or (q.payload->>'offset_commission')::boolean is true))) order by o.since, p.order_number), '[]'::jsonb)
    from public.sp_acc_open_orders(case p_what when 'UTANG_PREMI' then '2120' else '1210' end, null, p_at) o
    left join public.sp_policy_orders p on p.id = o.order_id left join public.sp_b2b_batches b on b.id = o.order_id left join public.sp_acc_refs f on f.id = o.order_id
    left join public.sp_insurers i on i.id = o.insurer_id left join public.sp_acc_insurer_terms t on t.insurer_id = o.insurer_id
    cross join lateral (select case p_what when 'UTANG_PREMI' then t.remit_days else t.commission_days end days) d);
end $$;

-- ── Tutup buku ──────────────────────────────────────────────────────────────
create or replace function public.sp_acc_close_blockers(p_month date) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with r as (select date_trunc('month', p_month)::date a, (date_trunc('month', p_month) + interval '1 month')::date b, s.books_start from public.sp_acc_settings s)
  select jsonb_strip_nulls(jsonb_build_object(
    'bulan_belum_selesai', case when r.b > public.sp_acc_today() then true end,
    'sebelum_buku', case when r.a < r.books_start then true end,
    -- Semua bulan sejak buku dimulai, juga yang kosong: bulan kosong yang terbuka masih bisa diisi mundur.
    'bulan_sebelumnya_terbuka', (select to_char(min(g), 'YYYY-MM') from generate_series(r.books_start::timestamp, (r.a - interval '1 month'), interval '1 month') g where public.sp_acc_period_open(g::date)),
    'kejadian', nullif((select count(*) from public.sp_acc_events where event_date >= r.a and event_date < r.b and status in ('MENUNGGU','GAGAL','PERLU_DATA')), 0),
    'mutasi', nullif((select count(*) from public.sp_acc_statement_lines where date >= r.a and date < r.b and status in ('BARU','SARAN')), 0),
    'mutasi_belum_dipastikan', nullif((select count(*) from public.sp_acc_statements where voided_at is null and confirmed_at is null and period_from < r.b and period_to >= r.a), 0),
    'permintaan', nullif((select count(*) from public.sp_acc_requests where status = 'MENUNGGU' and event_date >= r.a and event_date < r.b), 0),
    'rekening_tanpa_mutasi', nullif((select count(*) from public.sp_acc_bank_accounts k where k.active and k.created_at < r.b and not exists (select 1 from public.sp_acc_statements s where s.bank_account_id = k.id and s.voided_at is null and s.period_to >= r.b - 1)), 0)))
  from r
$$;

create or replace function public.sp_acc_api_close_period(p_actor uuid, p_month date, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_block jsonb; m date := date_trunc('month', p_month)::date;
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  -- Kejadian terbaru dibukukan dulu, supaya tidak ada yang tertinggal di luar bulan yang ditutup.
  perform public.sp_acc_sync(2000);
  if not public.sp_acc_period_open(m) then raise exception 'ACC_STATE'; end if;
  v_block := public.sp_acc_close_blockers(m);
  if v_block ?| array['bulan_belum_selesai','bulan_sebelumnya_terbuka','sebelum_buku'] then return jsonb_build_object('closed', false, 'blockers', v_block); end if;
  if v_block <> '{}'::jsonb then
    -- Menutup walau masih ada sisa: hanya senior, dengan alasan yang tercatat.
    if length(btrim(coalesce(p_reason,''))) < 15 then return jsonb_build_object('closed', false, 'blockers', v_block); end if;
    perform public.sp_acc_require(p_actor, 'SENIOR');
  end if;
  insert into public.sp_acc_periods(month, status, changed_by) values (m, 'DITUTUP', p_actor) on conflict (month) do update set status = 'DITUTUP', changed_by = excluded.changed_by, changed_at = now();
  perform public.sp_acc_log(p_actor, 'PERIODE_DITUTUP', 'periode', to_char(m,'YYYY-MM'), jsonb_build_object('sisa', v_block, 'alasan', nullif(left(btrim(coalesce(p_reason,'')),300),'')));
  return jsonb_build_object('closed', true);
end $$;

-- ── Pemeriksaan harian ──────────────────────────────────────────────────────
-- Mencocokkan buku dengan dompet, koin, mutasi bank, dan sumbernya. Selisih satu
-- rupiah pun muncul di Ringkasan keuangan dan notifikasi admin.
create or replace function public.sp_acc_run_checks(p_actor uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r jsonb := '[]'::jsonb; a numeric; b numeric; n bigint; v jsonb; s public.sp_acc_settings%rowtype; v_ok boolean; v_head text; v_count bigint; v_bad jsonb; v_ahead text; v_acount bigint;
begin
  perform public.sp_acc_lock();
  select * into s from public.sp_acc_settings;
  select coalesce(sum(debit),0), coalesce(sum(credit),0) into a, b from public.sp_acc_lines;
  select count(*) into n from (select journal_id from public.sp_acc_lines group by 1 having sum(debit) <> sum(credit)) x;
  r := r || jsonb_build_object('key','NERACA_SALDO','ok', a = b and n = 0, 'level','KRITIS','diff', a - b);

  v := public.sp_acc_verify_chain(); v_head := v->>'head'; v_count := (v->>'journals')::bigint; v_ahead := v->>'audit_head'; v_acount := (v->>'audit')::bigint;
  r := r || jsonb_build_object('key','JEJAK_UTUH','ok', (v->>'ok')::boolean, 'level','KRITIS','ref', coalesce(v->>'bad_journal', v->>'bad_audit'));
  -- Yang hilang dari ujung rantai tidak memutus rantainya. Karena itu ujungnya dibandingkan dengan SEMUA pemeriksaan
  -- sebelumnya, bukan hanya yang terakhir: sekali berbeda, tandanya tidak pernah hilang sendiri.
  select count(*) into n from public.sp_acc_check_runs c where (c.ledger_head is not null and not exists (select 1 from public.sp_acc_journals j where j.chain_no = c.journal_count and j.row_hash = c.ledger_head))
     or (c.audit_head is not null and not exists (select 1 from public.sp_acc_audit x where x.no = c.audit_count and x.row_hash = c.audit_head));
  r := r || jsonb_build_object('key','JURNAL_TIDAK_BERKURANG','ok', n = 0 and not exists (select 1 from (select no, lag(no) over (order by no) p from public.sp_acc_check_runs) g where g.no <> coalesce(g.p, 0) + 1), 'level','KRITIS','count', n);

  select coalesce(sum(credit-debit),0) into a from public.sp_acc_lines where account_code = '2130';
  select coalesce(sum(balance),0) into b from public.sp_agent_wallets;
  r := r || jsonb_build_object('key','DOMPET_MITRA','ok', a = b, 'level','KRITIS','diff', a - b);
  select count(*) into n from public.sp_agent_wallets w where w.balance <> (select coalesce(sum(t.amount),0) from public.sp_wallet_transactions t where t.agent_id = w.agent_id and t.deleted_at is null);
  r := r || jsonb_build_object('key','RINCIAN_DOMPET','ok', n = 0, 'level','KRITIS','count', n);

  select coalesce(sum(credit-debit),0) into a from public.sp_acc_lines where account_code = '2150';
  select coalesce(sum(case when type = 'REDEEMED' then -abs(rp_value) else rp_value end),0) into b from public.sp_coin_ledger;
  r := r || jsonb_build_object('key','KOIN_MITRA','ok', a = b, 'level','KRITIS','diff', a - b);

  select count(*), coalesce(sum(abs(x.d)),0) into n, a from (
    select (select coalesce(sum(l.debit-l.credit),0) from public.sp_acc_lines l where l.account_code = k.account_code)
         + (select coalesce(sum(t.amount),0) from public.sp_acc_statement_lines t where t.bank_account_id = k.id and t.status in ('BARU','SARAN'))
         - (public.sp_acc_last_statement(k.id)).closing d
    from public.sp_acc_bank_accounts k where (public.sp_acc_last_statement(k.id)).id is not null) x where x.d <> 0;
  r := r || jsonb_build_object('key','SALDO_BANK','ok', n = 0, 'level','KRITIS','count', n, 'diff', a);

  -- Uang titipan nasabah harus selalu tertutup kas. Kurang berarti premi nasabah terpakai untuk hal lain.
  select coalesce(sum(l.debit-l.credit),0) into a from public.sp_acc_lines l join public.sp_acc_accounts c on c.code = l.account_code where c.section = 'KAS';
  select coalesce(sum(credit-debit),0) into b from public.sp_acc_lines where account_code in ('2110','2120');
  r := r || jsonb_build_object('key','TITIPAN_TERTUTUP','ok', a >= b, 'level','KRITIS','diff', least(a - b, 0));
  -- Dan sebaiknya berada di rekening titipan, bukan tercampur dengan uang operasional. Pencairan yang masih di jalan dihitung.
  select coalesce(sum(l.debit-l.credit),0) into a from public.sp_acc_lines l where l.account_code in ('1130','1140') or (l.account_code = '1190' and l.insurer_id is not null) or l.account_code in (select account_code from public.sp_acc_bank_accounts where purpose = 'TITIPAN');
  r := r || jsonb_build_object('key','TITIPAN_TERPISAH','ok', a >= b, 'level','PERLU_DILIHAT','diff', least(a - b, 0));

  -- Sumber berubah setelah dibukukan: pembayaran, dompet, polis, atau komisinya tidak lagi sama dengan jurnalnya.
  select count(*) into n from public.sp_acc_events e where e.status = 'DIBUKUKAN' and (
    (e.event_type = 'PREMIUM_RECEIVED' and not exists (select 1 from public.sp_payments p where p.id::text = e.source_id and p.deleted_at is null and p.status in ('PAID','REFUNDED','VOID','AMOUNT_MISMATCH') and coalesce(p.paid_amount,p.amount) = (e.payload->>'amount')::numeric)) or
    (e.event_type = 'AGENT_WALLET' and not exists (select 1 from public.sp_wallet_transactions t where t.id::text = e.source_id and t.deleted_at is null and t.amount = (e.payload->>'amount')::numeric)) or
    (e.event_type = 'COIN' and not exists (select 1 from public.sp_coin_ledger t where t.id::text = e.source_id and t.rp_value = (e.payload->>'value')::numeric)) or
    (e.event_type = 'POLICY_EARNED' and (e.payload->>'batch') is null and not exists (select 1 from public.sp_policy_orders o where o.id::text = e.source_id and o.insurer_id::text = e.payload->>'insurer_id' and o.total_premium = (e.payload->>'total')::numeric and coalesce(o.discount_amount,0) = (e.payload->>'discount')::numeric)) or
    (e.event_type = 'COMMISSION_DUE' and e.payload ? 'commission' and not exists (select 1 from public.sp_policy_revenue v2 where v2.order_id::text = e.source_id and v2.ojk_commission_amount = (e.payload->>'commission')::numeric and v2.additional_income_amount = (e.payload->>'additional')::numeric)) or
    (e.event_type = 'AGENT_PAID_OUT' and not exists (select 1 from public.sp_withdrawals w where w.id::text = e.source_id and w.deleted_at is null and w.amount = (e.payload->>'amount')::numeric and (w.status = 'DISBURSED' or exists (select 1 from public.sp_acc_events f where f.event_key = 'payout_failed:'||w.id)))));
  r := r || jsonb_build_object('key','SUMBER_TIDAK_BERUBAH','ok', n = 0, 'level','KRITIS','count', n);

  -- Pemindahan antar rekening harus habis, dan premi order yang polisnya sudah terbit tidak boleh tersisa di titipan (kelebihan bayar nasabah).
  select coalesce(sum(debit-credit),0) into a from public.sp_acc_lines where account_code = '1180';
  r := r || jsonb_build_object('key','PEMINDAHAN_TUNTAS','ok', a = 0, 'level','PERLU_DILIHAT','diff', a);
  select count(*), coalesce(sum(x.n),0) into n, a from (select l.order_id, sum(l.credit-l.debit) n from public.sp_acc_lines l where l.account_code = '2110' and exists (select 1 from public.sp_acc_events e where e.event_key = 'policy_earned:'||l.order_id and e.status = 'DIBUKUKAN') group by 1 having sum(l.credit-l.debit) <> 0) x;
  r := r || jsonb_build_object('key','KELEBIHAN_BAYAR','ok', n = 0, 'level','PERLU_DILIHAT','count', n, 'diff', a);
  -- Komisi mitra dari order yang sudah batal tidak boleh tertinggal sebagai aset.
  select count(*), coalesce(sum(x.n),0) into n, a from (select sum(l.debit - l.credit) n from public.sp_acc_lines l join public.sp_policy_orders o on o.id = l.order_id where l.account_code = '1330' and o.status in ('CANCELLED','REJECTED') group by l.order_id having sum(l.debit - l.credit) <> 0) x;
  r := r || jsonb_build_object('key','KOMISI_TERTAHAN','ok', n = 0, 'level','PERLU_DILIHAT','count', n, 'diff', a);
  select count(*) into n from public.sp_acc_statements where voided_at is null and confirmed_at is null and uploaded_at < now() - interval '3 days';
  r := r || jsonb_build_object('key','MUTASI_DIPASTIKAN','ok', n = 0, 'level','PERLU_DILIHAT','count', n);

  -- Pencairan tanpa persetujuan lengkap, atau satu rekening dipakai beberapa mitra.
  select count(*) into n from public.sp_withdrawals w where w.status in ('DISBURSED','PROCESSING') and w.deleted_at is null and (w.l1_approved_by is null or (w.amount >= 10000000 and w.l2_approved_by is null) or (w.amount >= 25000000 and w.l3_approved_by is null) or w.agent_id in (w.l1_approved_by, w.l2_approved_by, w.l3_approved_by));
  r := r || jsonb_build_object('key','PENCAIRAN_DISETUJUI','ok', n = 0, 'level','KRITIS','count', n);
  select count(*) into n from (select bank_code, regexp_replace(account_number,'\D','','g') from public.sp_withdrawals where deleted_at is null and status not in ('REJECTED','CANCELLED') group by 1,2 having count(distinct agent_id) > 1) x;
  r := r || jsonb_build_object('key','REKENING_MITRA_UNIK','ok', n = 0, 'level','PERLU_DILIHAT','count', n);

  select count(*) into n from public.sp_acc_events where status in ('GAGAL','PERLU_DATA') and created_at < now() - interval '1 day';
  r := r || jsonb_build_object('key','KEJADIAN_TUNTAS','ok', n = 0, 'level','PERLU_DILIHAT','count', n);
  select count(*), coalesce(sum(o.open_amount),0) into n, a from public.sp_acc_open_orders('2120') o join public.sp_acc_insurer_terms t on t.insurer_id = o.insurer_id where t.remit_days is not null and public.sp_acc_today() > o.since + t.remit_days and o.open_amount > 0;
  r := r || jsonb_build_object('key','SETORAN_TEPAT_WAKTU','ok', n = 0, 'level','PERLU_DILIHAT','count', n, 'diff', a);
  select count(*) into n from public.sp_acc_open_items() o where o.event_date < public.sp_acc_today() - s.clearing_alert_days;
  r := r || jsonb_build_object('key','MENUNGGU_MUTASI','ok', n = 0, 'level','PERLU_DILIHAT','count', n);

  select coalesce(jsonb_agg(x.v->>'key' order by x.v->>'key'), '[]'::jsonb), count(*) = 0 into v_bad, v_ok from jsonb_array_elements(r) x(v) where not (x.v->>'ok')::boolean;
  select coalesce(jsonb_agg(x.v->>'key' order by x.v->>'key'), '[]'::jsonb) into v from (select results from public.sp_acc_check_runs order by no desc limit 1) q, jsonb_array_elements(q.results) x(v) where not (x.v->>'ok')::boolean;
  insert into public.sp_acc_check_runs(no, ok, results, ledger_head, journal_count, audit_head, audit_count, actor) values ((select coalesce(max(no),0)+1 from public.sp_acc_check_runs), v_ok, r, v_head, v_count, v_ahead, v_acount, p_actor);
  -- Beri tahu admin hanya bila daftar masalahnya bertambah atau berganti, bukan setiap hari dengan isi yang sama.
  if not v_ok and v_bad is distinct from coalesce(v,'[]'::jsonb) then
    insert into public.sp_admin_notifications(type, title, body, metadata) values ('SYSTEM', 'Pemeriksaan keuangan menemukan selisih',
      format('%s hal perlu dilihat di Ringkasan keuangan.', jsonb_array_length(v_bad)), jsonb_build_object('area','keuangan','checks', v_bad));
  end if;
  return jsonb_build_object('ok', v_ok, 'results', r, 'at', now());
end $$;

create or replace function public.sp_acc_api_run_checks(p_actor uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'BUAT');
  perform public.sp_acc_lock();
  perform public.sp_acc_sync(2000);
  return public.sp_acc_run_checks(p_actor);
end $$;

-- ── Ringkasan ───────────────────────────────────────────────────────────────
create or replace function public.sp_acc_api_overview(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_role text; t date := public.sp_acc_today(); m date := date_trunc('month', t)::date;
begin
  v_role := public.sp_acc_require(p_actor, 'LIHAT');
  return jsonb_build_object(
    'role', v_role, 'level', public.sp_acc_level(p_actor), 'me', p_actor, 'today', t, 'settings', (select to_jsonb(s) - 'id' - 'updated_by' from public.sp_acc_settings s),
    'balances', (select coalesce(jsonb_object_agg(code, bal), '{}'::jsonb) from (select l.account_code code, sum(l.debit-l.credit) bal from public.sp_acc_lines l group by 1) x),
    'cash', (select coalesce(sum(l.debit-l.credit),0) from public.sp_acc_lines l join public.sp_acc_accounts a on a.code = l.account_code where a.section = 'KAS'),
    'client_money', (select coalesce(sum(credit-debit),0) from public.sp_acc_lines where account_code in ('2110','2120')),
    'banks', (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'name', k.name, 'bank_code', k.bank_code, 'last4', k.last4, 'purpose', k.purpose, 'account_code', k.account_code, 'active', k.active,
        'balance', st.closing, 'until', st.period_to, 'next_from', public.sp_acc_next_from(k.id), 'unconfirmed', (select count(*) from public.sp_acc_statements u where u.bank_account_id = k.id and u.voided_at is null and u.confirmed_at is null), 'open_lines', (select count(*) from public.sp_acc_statement_lines x where x.bank_account_id = k.id and x.status in ('BARU','SARAN','DITAHAN'))) order by k.account_code), '[]'::jsonb)
      from public.sp_acc_bank_accounts k left join lateral (select x.closing, x.period_to from public.sp_acc_last_statement(k.id) x) st on true),
    'todo', jsonb_build_object(
      'requests', (select count(*) from public.sp_acc_requests where status = 'MENUNGGU'),
      'bank_lines', (select count(*) from public.sp_acc_statement_lines where status in ('BARU','SARAN','DITAHAN')),
      'events', (select count(*) from public.sp_acc_events where status in ('GAGAL','PERLU_DATA')),
      'statements', (select count(*) from public.sp_acc_statements where voided_at is null and confirmed_at is null and uploaded_by <> p_actor),
      'overdue', (select jsonb_build_object('count', count(*), 'amount', coalesce(sum(o.open_amount),0)) from public.sp_acc_open_orders('2120') o join public.sp_acc_insurer_terms x on x.insurer_id = o.insurer_id where o.open_amount > 0 and t > o.since + x.remit_days)),
    'months', public.sp_acc_api_monthly(p_actor, (m - interval '11 months')::date, t),
    'last_check', (select jsonb_build_object('at', at, 'ok', ok, 'results', results) from public.sp_acc_check_runs order by no desc limit 1),
    'closed_until', (select max(month) from public.sp_acc_periods where status = 'DITUTUP'));
end $$;

-- ── Bacaan untuk layar ──────────────────────────────────────────────────────
create or replace function public.sp_acc_api_requests(p_actor uuid, p_status text default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(x.o order by x.w desc, x.created_at desc), '[]'::jsonb) from (
    select (q.status = 'MENUNGGU') w, q.created_at, (to_jsonb(q) - 'client_key' - 'document_path' - 'payload' - 'lines') || jsonb_build_object('payload', q.payload - 'lines' - 'order_ids', 'lines', case when q.status = 'MENUNGGU' then q.lines else '[]'::jsonb end, 'line_count', jsonb_array_length(q.lines), 'order_count', case when q.payload ? 'order_ids' then jsonb_array_length(q.payload->'order_ids') end,
      'insurer_name', (select i.name from public.sp_insurers i where i.id::text = q.payload->>'insurer_id'),
      -- Nilai yang berlaku sekarang, supaya penyetuju melihat lama dan barunya berdampingan.
      'current', case when q.status <> 'MENUNGGU' then null when q.kind = 'SETELAN' then (select to_jsonb(s) - 'id' - 'updated_by' - 'updated_at' from public.sp_acc_settings s) when q.kind = 'ATURAN_ASURANSI' then (select to_jsonb(t) - 'updated_by' - 'updated_at' from public.sp_acc_insurer_terms t where t.insurer_id::text = q.payload->>'insurer_id')
        when q.kind = 'BATAL_MUTASI' then (select jsonb_build_object('file_name', t.file_name, 'period_from', t.period_from, 'period_to', t.period_to, 'lines', t.new_count, 'bank', k.name) from public.sp_acc_statements t join public.sp_acc_bank_accounts k on k.id = t.bank_account_id where t.id::text = q.payload->>'statement_id')
        when q.kind = 'KEJADIAN' then (select jsonb_build_object('event_type', e.event_type, 'issue', e.issue, 'event_date', e.event_date) from public.sp_acc_events e where e.id::text = q.payload->>'event_id') end,
      -- Bukti yang sama persis dipakai permintaan lain: bisa sah (faktur lalu pembayarannya), bisa juga dibayar dua kali.
      'document_reused', (select count(*) from public.sp_acc_requests z where z.document_path = q.document_path and z.id <> q.id and z.status in ('MENUNGGU','SELESAI')),
      'has_document', q.document_path is not null, 'created_by_name', coalesce((select name from public.sp_users where id = q.created_by), 'Tidak dikenal'),
      'approvals', (select coalesce(jsonb_agg(jsonb_build_object('actor', a.actor, 'name', coalesce(u.name,'Tidak dikenal'), 'role', a.actor_role, 'counts', public.sp_acc_level(a.actor) >= 3, 'senior', public.sp_acc_level(a.actor) = 4, 'decision', a.decision, 'note', a.note, 'at', a.at) order by a.at), '[]'::jsonb) from public.sp_acc_approvals a left join public.sp_users u on u.id = a.actor where a.request_id = q.id)) o
    from public.sp_acc_requests q where p_status is null or q.status = p_status order by (q.status = 'MENUNGGU') desc, q.created_at desc limit 200) x);
end $$;

create or replace function public.sp_acc_api_request_document(p_actor uuid, p_request uuid) returns text
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select document_path from public.sp_acc_requests where id = p_request);
end $$;

create or replace function public.sp_acc_api_bank_lines(p_actor uuid, p_status text, p_bank uuid default null, p_limit integer default 200, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_open boolean := p_status is distinct from 'SELESAI';
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return jsonb_build_object(
    'total', (select count(*) from public.sp_acc_statement_lines l where l.status <> 'BATAL' and (l.status <> 'COCOK') = v_open and (p_bank is null or l.bank_account_id = p_bank)),
    'rows', (select coalesce(jsonb_agg(x.o order by x.n), '[]'::jsonb) from (
      select row_number() over (order by case when v_open then l.seq else -l.seq end) n, jsonb_build_object('id', l.id, 'bank_account_id', l.bank_account_id, 'date', l.date, 'description', l.description, 'reference', l.reference, 'amount', l.amount, 'category', l.category, 'suggestion', l.suggestion, 'status', l.status) o
      from public.sp_acc_statement_lines l where l.status <> 'BATAL' and (l.status <> 'COCOK') = v_open and (p_bank is null or l.bank_account_id = p_bank)
      order by case when v_open then l.seq else -l.seq end limit greatest(1, least(p_limit, 1000)) offset greatest(0, p_offset)) x));
end $$;

/* Catatan yang menunggu bukti bank, dengan nama yang mungkin tertulis di mutasi. */
create or replace function public.sp_acc_api_open_items(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', i.ledger_line_id, 'akun', i.account_code, 'arah', i.direction, 'nilai', i.open_amount, 'tanggal', i.event_date, 'memo', i.memo, 'nomor', o.order_number, 'asuransi', case when i.account_code = '1190' or i.source_type = 'REQUEST' then s.name end,
      'mitra', i.source_type = 'AGENT_PAID_OUT',
      'nama', array_remove(array[o.client_name, to_jsonb(p)->>'payer_name', w.account_holder_name, case when i.source_type = 'AGENT_PAID_OUT' then u.name end], null)) order by i.event_date, i.journal_no), '[]'::jsonb)
    from public.sp_acc_open_items() i
    left join public.sp_policy_orders o on o.id = i.order_id
    left join public.sp_insurers s on s.id = i.insurer_id
    left join public.sp_users u on u.id = i.agent_id
    left join public.sp_payments p on i.source_type in ('PREMIUM_RECEIVED','PREMIUM_REFUNDED') and p.id::text = i.source_id
    left join public.sp_withdrawals w on i.source_type = 'AGENT_PAID_OUT' and w.id::text = i.source_id);
end $$;

/* Berkas mutasi yang sudah masuk: siapa mengunggah, siapa memastikan, mana yang masih bisa dibatalkan. */
create or replace function public.sp_acc_api_statements(p_actor uuid, p_bank uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(x.o order by x.no desc), '[]'::jsonb) from (
    select s.no, jsonb_build_object('id', s.id, 'bank_account_id', s.bank_account_id, 'file_name', s.file_name, 'format', s.format, 'period_from', s.period_from, 'period_to', s.period_to, 'opening', s.opening, 'closing', s.closing, 'line_count', s.line_count, 'new_count', s.new_count,
      'uploaded_by', s.uploaded_by, 'uploaded_by_name', (select name from public.sp_users where id = s.uploaded_by), 'uploaded_at', s.uploaded_at, 'confirmed_by_name', (select name from public.sp_users where id = s.confirmed_by), 'confirmed_at', s.confirmed_at, 'voided_at', s.voided_at,
      'last', s.voided_at is null and s.id = (public.sp_acc_last_statement(s.bank_account_id)).id, 'booked', (select count(*) from public.sp_acc_statement_lines l where l.statement_id = s.id and l.status in ('COCOK','DITAHAN'))) o
    from public.sp_acc_statements s where p_bank is null or s.bank_account_id = p_bank order by s.no desc limit 60) x);
end $$;

create or replace function public.sp_acc_api_events(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return (select coalesce(jsonb_agg(x.o order by x.event_date), '[]'::jsonb) from (
    select e.event_date, jsonb_build_object('id', e.id, 'event_type', e.event_type, 'event_date', e.event_date, 'status', e.status, 'issue', e.issue, 'amount', coalesce(e.payload->'amount', e.payload->'total', e.payload->'value'), 'order_number', coalesce(o.order_number, b.batch_number), 'label', coalesce(o.client_name, b.company_name),
      'pending', exists (select 1 from public.sp_acc_requests q where q.status = 'MENUNGGU' and q.kind = 'KEJADIAN' and q.payload->>'event_id' = e.id::text)) o
    from public.sp_acc_events e left join public.sp_policy_orders o on o.id::text = coalesce(e.payload->>'order_id', e.source_id) left join public.sp_b2b_batches b on b.id::text = coalesce(e.payload->>'order_id', e.source_id)
    where e.status in ('GAGAL','PERLU_DATA') order by e.event_date limit 200) x);
end $$;

create or replace function public.sp_acc_api_settings(p_actor uuid) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  return jsonb_build_object('my_level', public.sp_acc_level(p_actor),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('user_id', u.id, 'name', u.name, 'role', u.role, 'level', p.level, 'active', coalesce(p.active, false), 'effective', public.sp_acc_level(u.id)) order by u.role = 'MASTER_ADMIN' desc, u.name), '[]'::jsonb) from public.sp_users u left join public.sp_acc_people p on p.user_id = u.id where u.role in ('MASTER_ADMIN','ADMIN','FINANCE','FINANCE_MANAGER','FINANCE_DIRECTOR') and u.is_suspended is not true and u.deletion_requested_at is null),
    'insurers', (select coalesce(jsonb_agg(jsonb_build_object('insurer_id', i.id, 'insurer_name', i.name, 'premium_to', coalesce(t.premium_to,'SUREPATH'), 'commission_mode', coalesce(t.commission_mode,'TERPISAH'), 'remit_days', t.remit_days, 'commission_days', t.commission_days, 'pph23_rate', coalesce(t.pph23_rate,0), 'vat_rate', coalesce(t.vat_rate,0)) order by i.name), '[]'::jsonb) from public.sp_insurers i left join public.sp_acc_insurer_terms t on t.insurer_id = i.id where i.is_active or t.insurer_id is not null),
    'periods', (select coalesce(jsonb_agg(jsonb_build_object('month', p.month, 'status', p.status, 'changed_at', p.changed_at, 'by', u.name) order by p.month desc), '[]'::jsonb) from public.sp_acc_periods p left join public.sp_users u on u.id = p.changed_by));
end $$;

create or replace function public.sp_acc_api_audit(p_actor uuid, p_limit integer default 50, p_offset integer default 0) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'SETUJU');
  return jsonb_build_object('total', (select count(*) from public.sp_acc_audit), 'rows', (select coalesce(jsonb_agg(jsonb_build_object('no', a.no, 'at', a.at, 'name', u.name, 'action', a.action,
      'target', case a.entity when 'periode' then a.entity_id when 'asuransi' then (select i.name from public.sp_insurers i where i.id::text = a.entity_id) when 'orang' then (select x.name from public.sp_users x where x.id::text = a.entity_id)
        when 'mutasi' then (select s.file_name from public.sp_acc_statements s where s.id::text = a.entity_id) when 'permintaan' then (select q.memo from public.sp_acc_requests q where q.id::text = a.entity_id) end) order by a.no desc), '[]'::jsonb)
    from (select * from public.sp_acc_audit order by no desc limit greatest(1, least(p_limit, 500)) offset greatest(0, p_offset)) a left join public.sp_users u on u.id = a.actor));
end $$;

/* Jejak dari layar: laporan diunduh, berkas dibuka, berkas ditolak. */
create or replace function public.sp_acc_api_log(p_actor uuid, p_action text, p_entity text, p_entity_id text, p_detail jsonb default '{}'::jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.sp_acc_require(p_actor, 'LIHAT');
  if p_action not in ('LAPORAN_DIUNDUH','BERKAS_DIBUKA','BERKAS_DIUNGGAH','MUTASI_DITOLAK') then raise exception 'ACC_ACTION_INVALID'; end if;
  perform public.sp_acc_log(p_actor, p_action, p_entity, left(p_entity_id,120), p_detail);
end $$;

select public.sp_acc_lock_down();
