-- v2.35.0: notifikasi agen (sp_notifications) lewat Supabase Realtime.
--
-- Layar status order agen (components/agent/AgentOrderStatus.tsx) berlangganan
-- INSERT pada sp_notifications dengan filter agent_id=eq.<id> supaya linimasa
-- polis langsung berubah saat insurer memutuskan atau menerbitkan polis.
-- Tabel ini belum ada di publikasi supabase_realtime, jadi tanpa migrasi ini
-- langganan tidak menerima apa pun (layar tetap memakai polling 20 detik).
--
-- RLS tetap berlaku untuk Realtime: kebijakan sp_notifications_own hanya
-- mengirim baris milik pengguna yang login. Idempoten.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'sp_notifications'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sp_notifications;
  END IF;
END
$$;
