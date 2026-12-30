-- Pemicu siklus bayar order, sama dengan yang terpasang di database langsung
-- per 30 Des 2026. Migrasi polis manual hanya mengganti syarat WHEN-nya.
create function public.block_hard_delete() returns trigger language plpgsql as $$ begin raise exception 'Hard DELETE is blocked on %', tg_table_name; end $$;
create function public.sp_api_orders_webhook_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then perform public.sp_api_enqueue_webhook('order.created', new.id, new.agent_id, new.insurer_id, '{}'::jsonb);
  elsif new.status is distinct from old.status then perform public.sp_api_enqueue_webhook('order.status_changed', new.id, new.agent_id, new.insurer_id, '{}'::jsonb); end if;
  return new;
end $$;
create function public.sp_api_payments_webhook_trg() returns trigger language plpgsql security definer set search_path to 'public' as $$
begin
  if tg_op = 'INSERT' then perform public.sp_api_enqueue_webhook('payment.created', new.order_id, null, null, '{}'::jsonb);
  elsif new.status = 'PAID' and old.status is distinct from 'PAID' then perform public.sp_api_enqueue_webhook('payment.paid', new.order_id, null, null, '{}'::jsonb); end if;
  return new;
end $$;
create function public.sp_orders_payment_lifecycle() returns trigger language plpgsql security definer set search_path to 'public' as $$
declare v_role text;
begin
  if new.payment_status = 'PAID' and new.paid_at is null then new.paid_at := now(); end if;
  if new.status = 'ISSUED' and old.status is distinct from 'ISSUED' and new.payment_status <> 'PAID' then
    if new.payment_due_at is null then new.payment_due_at := now() + make_interval(days => sp_payment_term_days()); end if;
    new.payment_reminder_count := 0;
    if new.agent_id is not null and coalesce(new.commission_amount, 0) > 0 then
      select role into v_role from sp_users where id = new.agent_id;
      if v_role = 'AGENT' and not exists (select 1 from sp_commissions where order_id = new.id and status <> 'CANCELLED' and deleted_at is null) then
        insert into sp_commissions (agent_id, order_id, order_number, client_name, product_type, premium_amount, commission_rate, commission_amount, discount_rate, coin_reward, status)
        values (new.agent_id, new.id, new.order_number, new.client_name, case when new.coverage_type in ('TRAVEL','PA','MPAR','LIFE') then new.coverage_type else coalesce(new.vehicle_type, new.product_code, 'CAR') end,
          new.total_premium, new.commission_rate, new.commission_amount, coalesce(new.discount_rate, 0), coalesce(new.coin_reward, 0), 'PENDING');
      end if;
    end if;
  end if;
  if new.status = 'ISSUED' and new.payment_status = 'PAID' and new.commission_credited_at is null then
    begin
      perform sp_settle_order_earnings(new);
      new.commission_credited_at := now();
    exception when others then
      insert into sp_admin_notifications (type, title, body, order_id, metadata) values ('COMMISSION_SETTLE_FAILED', 'Komisi gagal dicairkan', 'uji', new.id, jsonb_build_object('sqlstate', sqlstate));
    end;
  end if;
  if new.status in ('CANCELLED','REJECTED') and old.status is distinct from new.status and new.commission_credited_at is null then
    update sp_commissions set status = 'CANCELLED' where order_id = new.id and status = 'PENDING';
  end if;
  return new;
end $$;
create trigger sp_orders_payment_lifecycle before update on public.sp_policy_orders for each row execute function public.sp_orders_payment_lifecycle();
create trigger trg_notify_new_order after insert on public.sp_policy_orders for each row execute function public.notify_admin_telegram();
create trigger sp_api_orders_webhook after insert or update of status on public.sp_policy_orders for each row execute function public.sp_api_orders_webhook_trg();
create trigger sp_api_payments_webhook after insert or update of status on public.sp_payments for each row execute function public.sp_api_payments_webhook_trg();
create trigger block_delete_sp_policy_orders before delete on public.sp_policy_orders for each row execute function public.block_hard_delete();
create trigger block_delete_sp_payments before delete on public.sp_payments for each row execute function public.block_hard_delete();
