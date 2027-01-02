-- Security hardening: pin SECURITY DEFINER helper search_path.
-- Function bodies, return values, grants, and role checks are unchanged.
-- Every object referenced by these functions is schema-qualified.
-- Rollback: ALTER FUNCTION ... RESET search_path (see statements below).
BEGIN;

ALTER FUNCTION public.can_access_order_documents(text) SET search_path = '';
ALTER FUNCTION public.is_admin() SET search_path = '';
ALTER FUNCTION public.is_operator() SET search_path = '';
ALTER FUNCTION public.is_staff() SET search_path = '';

COMMIT;

-- Rollback (run only if required):
-- ALTER FUNCTION public.can_access_order_documents(text) RESET search_path;
-- ALTER FUNCTION public.is_admin() RESET search_path;
-- ALTER FUNCTION public.is_operator() RESET search_path;
-- ALTER FUNCTION public.is_staff() RESET search_path;
