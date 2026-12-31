-- Statistik kunjungan dibaca lewat server Admin (admin_traffic_stats) saja.
-- Diterapkan di produksi 31 Des 2026 dengan izin pemilik. Pencatatan kunjungan
-- dari website tetap jalan, dan tidak ada baris yang berubah.
-- Aman dijalankan ulang.

drop policy if exists "auth select" on public.sp_page_views;
revoke select on public.sp_page_views from anon, authenticated;
