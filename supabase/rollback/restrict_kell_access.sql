-- Reverte apenas as regras da migração, usando o snapshot salvo no próprio banco.
-- Reabre o acesso anterior. Execute somente se precisar desfazer a migração.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '60s';
DO $rollback$
DECLARE r record; p record; statement text; enabled boolean; forced boolean;
BEGIN
  IF (SELECT count(*) FROM kell_security.rls_snapshot) <> 21 THEN
    RAISE EXCEPTION 'Snapshot incompleto. Reversão interrompida.';
  END IF;
  FOR r IN SELECT * FROM kell_security.rls_snapshot LOOP
    FOR p IN SELECT policyname FROM pg_policies
      WHERE schemaname = r.schema_name AND tablename = r.table_name LOOP
      EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, r.schema_name, r.table_name);
    END LOOP;
    FOREACH statement IN ARRAY r.policy_sql LOOP EXECUTE statement; END LOOP;
    SELECT c.relrowsecurity, c.relforcerowsecurity INTO enabled, forced
      FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = r.schema_name AND c.relname = r.table_name;
    IF enabled IS DISTINCT FROM r.rls_enabled THEN
      EXECUTE format('ALTER TABLE %I.%I %s ROW LEVEL SECURITY', r.schema_name, r.table_name,
        CASE WHEN r.rls_enabled THEN 'ENABLE' ELSE 'DISABLE' END);
    END IF;
    IF forced IS DISTINCT FROM r.rls_forced THEN
      EXECUTE format('ALTER TABLE %I.%I %s ROW LEVEL SECURITY', r.schema_name, r.table_name,
        CASE WHEN r.rls_forced THEN 'FORCE' ELSE 'NO FORCE' END);
    END IF;
  END LOOP;
END $rollback$;
DROP FUNCTION kell_security.has_access();
DO $grants$
DECLARE statement text;
BEGIN
  FOR statement IN SELECT grant_sql FROM kell_security.routine_grants LOOP EXECUTE statement; END LOOP;
END $grants$;
DROP TABLE kell_security.routine_grants;
DROP TABLE kell_security.allowed_users;
DROP TABLE kell_security.rls_snapshot;
DROP SCHEMA kell_security;
COMMIT;
