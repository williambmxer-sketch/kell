-- Reverte o ajuste de funções e restaura as permissões anteriores.
-- Use somente se necessário. A reversão também restaura os avisos de segurança.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';
DO $guard$
BEGIN
  IF (SELECT count(*) FROM pg_proc p
      WHERE p.oid IN ('public.auto_set_user_id()'::regprocedure,
        'public.update_updated_at_column()'::regprocedure,
        'public.create_permissive_policy(text,text)'::regprocedure)
      AND NOT p.prosecdef AND p.proconfig IS NOT NULL) <> 3 THEN
    RAISE EXCEPTION 'Funções diferentes das esperadas. Revise a reversão.';
  END IF;
END $guard$;
ALTER FUNCTION public.auto_set_user_id() SECURITY DEFINER;
ALTER FUNCTION public.auto_set_user_id() RESET search_path;
ALTER FUNCTION public.update_updated_at_column() RESET search_path;
ALTER FUNCTION public.create_permissive_policy(text,text) RESET search_path;
GRANT EXECUTE ON FUNCTION public.auto_set_user_id(),
  public.update_updated_at_column(), public.create_permissive_policy(text,text)
  TO PUBLIC, anon, authenticated;
COMMIT;
