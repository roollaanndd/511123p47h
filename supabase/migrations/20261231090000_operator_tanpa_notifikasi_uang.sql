-- Operator membaca kabar admin lewat data-gateway, yang mengirim kabar order,
-- klaim, dan mitra saja (_shared/operatorScope.ts). Aturan baca langsung dari
-- browser cukup untuk peran Admin dan Keuangan.
--
-- Pembalikan: ganti is_admin() dengan is_staff() pada kedua aturan di bawah.
BEGIN;

ALTER POLICY "sp_admin_notifications_staff_select" ON public.sp_admin_notifications
  USING (public.is_admin());
ALTER POLICY "sp_admin_notifications_staff_update" ON public.sp_admin_notifications
  USING (public.is_admin()) WITH CHECK (public.is_admin());

COMMIT;
