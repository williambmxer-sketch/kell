-- Corrige os avisos de funções do Security Advisor sem alterar dados da oficina.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '30s';

DO $preflight$
DECLARE e record; p record; grants text[];
BEGIN
  FOR e IN SELECT * FROM (VALUES
    ('public.auto_set_user_id()', 'ff1cdf51175e4b0f2f4eb3fd52ceafbb', true),
    ('public.create_permissive_policy(text,text)', 'f8fa78a522fd50d6b4a62aa3f97e7f5b', false),
    ('public.update_updated_at_column()', 'ec7a12a2d829293b9d70106b5f7834f6', false)
  ) AS v(signature, body_hash, definer) LOOP
    SELECT * INTO p FROM pg_proc WHERE oid = to_regprocedure(e.signature);
    IF NOT FOUND OR md5(p.prosrc) IS DISTINCT FROM e.body_hash
      OR p.prosecdef IS DISTINCT FROM e.definer OR p.proconfig IS NOT NULL
      OR pg_get_userbyid(p.proowner) <> 'postgres' THEN
      RAISE EXCEPTION 'Função diferente da auditada: %', e.signature;
    END IF;
    SELECT array_agg(CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee)::text END
      ORDER BY (CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE pg_get_userbyid(a.grantee)::text END) COLLATE "C")
      INTO grants FROM aclexplode(p.proacl) a WHERE a.privilege_type = 'EXECUTE' AND NOT a.is_grantable;
    IF grants IS DISTINCT FROM ARRAY['PUBLIC','anon','authenticated','postgres','service_role']::text[]
      OR EXISTS (SELECT 1 FROM aclexplode(p.proacl) a WHERE a.is_grantable) THEN
      RAISE EXCEPTION 'Permissões diferentes das auditadas: %', e.signature;
    END IF;
  END LOOP;
  IF has_schema_privilege('anon','public','CREATE')
    OR has_schema_privilege('authenticated','public','CREATE')
    OR NOT has_schema_privilege('authenticated','auth','USAGE')
    OR NOT has_function_privilege('authenticated','auth.uid()','EXECUTE')
    OR (SELECT count(*) FROM kell_security.allowed_users) <> 2 THEN
    RAISE EXCEPTION 'Pré-condições de acesso diferentes das auditadas.';
  END IF;
  IF (SELECT count(*) FROM pg_trigger WHERE tgfoid = 'public.auto_set_user_id()'::regprocedure AND NOT tgisinternal AND tgenabled = 'O') <> 3
    OR (SELECT count(*) FROM pg_trigger WHERE tgfoid = 'public.update_updated_at_column()'::regprocedure AND NOT tgisinternal AND tgenabled = 'O') <> 5
    OR EXISTS (SELECT 1 FROM pg_depend WHERE refclassid = 'pg_proc'::regclass
      AND refobjid = 'public.create_permissive_policy(text,text)'::regprocedure) THEN
    RAISE EXCEPTION 'Dependências diferentes das auditadas.';
  END IF;
END $preflight$;

ALTER FUNCTION public.auto_set_user_id() SECURITY INVOKER;
ALTER FUNCTION public.auto_set_user_id() SET search_path = '';
ALTER FUNCTION public.update_updated_at_column() SET search_path = '';
-- O auxiliar administrativo usa nomes de tabelas do schema public.
ALTER FUNCTION public.create_permissive_policy(text,text) SET search_path = pg_catalog, public;
REVOKE EXECUTE ON FUNCTION public.auto_set_user_id(),
  public.update_updated_at_column(), public.create_permissive_policy(text,text)
  FROM PUBLIC, anon, authenticated;

DO $permissions$
DECLARE f text;
BEGIN
  FOREACH f IN ARRAY ARRAY['public.auto_set_user_id()', 'public.update_updated_at_column()',
    'public.create_permissive_policy(text,text)'] LOOP
    IF has_function_privilege('anon',f,'EXECUTE')
      OR has_function_privilege('authenticated',f,'EXECUTE')
      OR NOT has_function_privilege('service_role',f,'EXECUTE') THEN
      RAISE EXCEPTION 'Permissões inesperadas após o ajuste: %', f;
    END IF;
  END LOOP;
END $permissions$;

-- Testa os gatilhos existentes em uma tabela temporária, com as duas contas.
CREATE TEMP TABLE kell_advisor_trigger_test (
  id integer PRIMARY KEY, user_id uuid, atualizado_em timestamptz
) ON COMMIT DROP;
CREATE TRIGGER test_user BEFORE INSERT ON kell_advisor_trigger_test
  FOR EACH ROW EXECUTE FUNCTION public.auto_set_user_id();
CREATE TRIGGER test_time BEFORE UPDATE ON kell_advisor_trigger_test
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
GRANT SELECT, INSERT, UPDATE ON kell_advisor_trigger_test TO authenticated;

DO $verify$
DECLARE members uuid[]; member uuid; n integer := 0; actual_user uuid; actual_time timestamptz;
BEGIN
  SELECT array_agg(user_id) INTO members FROM kell_security.allowed_users;
  FOREACH member IN ARRAY members LOOP
    n := n + 1;
    PERFORM set_config('request.jwt.claim.sub', member::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    IF NOT kell_security.has_access() THEN RAISE EXCEPTION 'Conta sem acesso no teste.'; END IF;
    INSERT INTO pg_temp.kell_advisor_trigger_test (id) VALUES (n) RETURNING user_id INTO actual_user;
    UPDATE pg_temp.kell_advisor_trigger_test SET atualizado_em = NULL WHERE id = n
      RETURNING atualizado_em INTO actual_time;
    IF actual_user IS DISTINCT FROM member OR actual_time IS NULL THEN
      RAISE EXCEPTION 'Falha nos gatilhos. Alterações desfeitas.';
    END IF;
    EXECUTE 'RESET ROLE';
  END LOOP;
END $verify$;
COMMIT;
