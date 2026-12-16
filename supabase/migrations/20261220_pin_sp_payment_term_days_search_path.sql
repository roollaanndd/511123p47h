-- Supabase advisor: function_search_path_mutable on public.sp_payment_term_days.
-- The function body is a constant (SELECT 14) with no object references, so an
-- empty search_path is behaviour-preserving and removes the mutable-search_path warning.
-- NOTE: review-only in this PR. Do not apply to production without an explicit go-ahead.
ALTER FUNCTION public.sp_payment_term_days() SET search_path = '';
