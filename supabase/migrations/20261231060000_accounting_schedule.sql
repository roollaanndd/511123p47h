-- 20261231060000_accounting_schedule.sql
-- Pembukuan SurePath, bagian 6: jadwal. Dipasang paling akhir, setelah angka
-- pertama diperiksa. Melepasnya menghentikan pembukuan otomatis tanpa
-- mengganggu pembayaran atau pencairan:
--   select cron.unschedule('surepath-acc-sync'); select cron.unschedule('surepath-acc-check');
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('surepath-acc-sync', '*/5 * * * *', 'select public.sp_acc_sync()');
    -- 01:10 WIB setiap hari
    perform cron.schedule('surepath-acc-check', '10 18 * * *', 'select public.sp_acc_sync(2000); select public.sp_acc_run_checks()');
  end if;
end $$;
