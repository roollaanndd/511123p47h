-- Defense in depth: these RLS-enabled tables have no client policies.
-- Keep service_role access for trusted server-side workflows.
REVOKE ALL PRIVILEGES ON TABLE public.backups, public.sp_insurer_auth_tokens FROM authenticated;
