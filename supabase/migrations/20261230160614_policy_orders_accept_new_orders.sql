-- Order baru bisa masuk lagi (diterapkan di produksi 30 Des 2026 dengan izin pemilik).
--
-- Tiga aturan lama menolak order yang isinya sudah benar:
--   1. vehicle_category wajib, padahal produk selain kendaraan tidak punya kategori;
--   2. vehicle_details wajib, dengan alasan yang sama;
--   3. client_id menunjuk ke tabel lama sp_clients, sedangkan gateway mengisinya
--      dengan id dari sp_users.
-- Aman dijalankan ulang. Tidak mengubah isi baris mana pun.

alter table public.sp_policy_orders alter column vehicle_category drop not null;
alter table public.sp_policy_orders alter column vehicle_details drop not null;

do $$
declare
  v_name text;
begin
  for v_name in
    select c.conname
      from pg_constraint c
     where c.conrelid = 'public.sp_policy_orders'::regclass
       and c.contype = 'f'
       and c.confrelid <> 'public.sp_users'::regclass
       and c.conkey = array[(select a.attnum from pg_attribute a
                              where a.attrelid = 'public.sp_policy_orders'::regclass
                                and a.attname = 'client_id')]
  loop
    execute format('alter table public.sp_policy_orders drop constraint %I', v_name);
  end loop;

  if not exists (
    select 1 from pg_constraint c
     where c.conrelid = 'public.sp_policy_orders'::regclass
       and c.contype = 'f'
       and c.confrelid = 'public.sp_users'::regclass
       and c.conkey = array[(select a.attnum from pg_attribute a
                              where a.attrelid = 'public.sp_policy_orders'::regclass
                                and a.attname = 'client_id')]
  ) then
    alter table public.sp_policy_orders
      add constraint sp_policy_orders_client_id_fkey
      foreign key (client_id) references public.sp_users(id);
  end if;
end $$;

notify pgrst, 'reload schema';
