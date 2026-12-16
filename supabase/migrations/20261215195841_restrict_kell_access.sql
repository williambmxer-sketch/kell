-- Restringe a oficina atual às duas contas já utilizadas. Não altera dados de negócio.
-- Execute em uma transação. Qualquer falha de pré-validação ou teste desfaz a mudança.
BEGIN;
SET LOCAL lock_timeout = '2s';
SET LOCAL statement_timeout = '60s';

DO $preflight$
DECLARE
  expected text[] := ARRAY['cambios','clientes','configuracoes','fiscal_ncm',
    'fiscal_operations','fiscal_settings','fiscal_tax_rules','formas_pagamento',
    'historico_ordem','itens_checklist','itens_estoque','itens_ordem','marcas',
    'notas_fiscais','ordens_servico','order_documents','servicos','transacoes',
    'usuarios','veiculos'];
  actual text[];
  account_count integer;
BEGIN
  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C") INTO actual
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p');
  SELECT array_agg(x ORDER BY x COLLATE "C") INTO expected FROM unnest(expected) x;
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Tabelas públicas diferentes das auditadas. Revise a migração.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('v','m'))
    OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef AND p.prorettype <> 'trigger'::regtype
        AND (has_function_privilege('anon', p.oid, 'EXECUTE')
          OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))
        AND p.oid IS DISTINCT FROM to_regprocedure('public.create_invitation(uuid,uuid,text,integer,jsonb)')) THEN
    RAISE EXCEPTION 'Views ou funções privilegiadas adicionais exigem revisão.';
  END IF;
  SELECT count(*) INTO account_count FROM auth.users
  WHERE deleted_at IS NULL AND last_sign_in_at IS NOT NULL
    AND (banned_until IS NULL OR banned_until <= now())
    AND NOT coalesce(is_anonymous, false);
  IF account_count <> 2 OR (SELECT count(*) FROM auth.users WHERE deleted_at IS NULL) <> 2 THEN
    RAISE EXCEPTION 'A migração espera exatamente duas contas ativas já utilizadas.';
  END IF;
  IF (SELECT array_agg(id::text ORDER BY id::text COLLATE "C") FROM storage.buckets)
      IS DISTINCT FROM ARRAY['company-assets','documents','mechanic-photos']::text[] THEN
    RAISE EXCEPTION 'Buckets diferentes dos auditados. Revise a migração.';
  END IF;
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass) THEN
    RAISE EXCEPTION 'RLS do Storage desativado. Revise a migração.';
  END IF;
  IF to_regprocedure('public.create_invitation(uuid,uuid,text,integer,jsonb)') IS NULL
    OR to_regprocedure('app_private.has_permission(uuid,text)') IS NOT NULL
    OR to_regclass('public.invitations') IS NOT NULL THEN
    RAISE EXCEPTION 'Estrutura de convites diferente da auditada. Revise a migração.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects'
      AND policyname NOT IN ('Acesso Total Storage','Mechanic photos read',
        'Mechanic photos upload','Mechanic photos delete'))
    OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects') <> 4 THEN
    RAISE EXCEPTION 'Políticas de Storage diferentes das auditadas. Revise a migração.';
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(expected) t
    WHERE NOT has_table_privilege('authenticated', format('public.%I', t), 'SELECT'))
    OR NOT has_table_privilege('authenticated', 'storage.objects', 'SELECT') THEN
    RAISE EXCEPTION 'Faltam privilégios de leitura para authenticated.';
  END IF;
END $preflight$;

CREATE SCHEMA kell_security;
REVOKE ALL ON SCHEMA kell_security FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA kell_security TO authenticated;

CREATE TABLE kell_security.allowed_users (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
);
CREATE TABLE kell_security.rls_snapshot (
  schema_name text NOT NULL,
  table_name text NOT NULL,
  rls_enabled boolean NOT NULL,
  rls_forced boolean NOT NULL,
  policy_sql text[] NOT NULL,
  row_count bigint,
  PRIMARY KEY (schema_name, table_name)
);
CREATE TABLE kell_security.routine_grants (
  grant_sql text PRIMARY KEY
);
REVOKE ALL ON ALL TABLES IN SCHEMA kell_security FROM PUBLIC, anon, authenticated;
ALTER TABLE kell_security.allowed_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.rls_snapshot ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.routine_grants ENABLE ROW LEVEL SECURITY;
INSERT INTO kell_security.allowed_users (user_id)
SELECT id FROM auth.users WHERE deleted_at IS NULL AND last_sign_in_at IS NOT NULL
  AND (banned_until IS NULL OR banned_until <= now()) AND NOT coalesce(is_anonymous, false);

CREATE FUNCTION kell_security.has_access() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $function$
  SELECT EXISTS (SELECT 1 FROM kell_security.allowed_users a WHERE a.user_id = auth.uid());
$function$;
REVOKE ALL ON FUNCTION kell_security.has_access() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION kell_security.has_access() TO authenticated;

-- A função antiga de convites depende de estruturas ausentes no projeto.
-- Guarda as permissões anteriores antes de retirar o acesso pela API.
INSERT INTO kell_security.routine_grants (grant_sql)
SELECT format('GRANT EXECUTE ON FUNCTION public.create_invitation(uuid,uuid,text,integer,jsonb) TO %s%s',
    CASE WHEN a.grantee = 0 THEN 'PUBLIC' ELSE quote_ident(pg_get_userbyid(a.grantee)) END,
    CASE WHEN a.is_grantable THEN ' WITH GRANT OPTION' ELSE '' END)
FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
WHERE p.oid = 'public.create_invitation(uuid,uuid,text,integer,jsonb)'::regprocedure
  AND a.privilege_type = 'EXECUTE'
  AND a.grantee IN (0, 'anon'::regrole::oid, 'authenticated'::regrole::oid);
REVOKE ALL ON FUNCTION public.create_invitation(uuid,uuid,text,integer,jsonb) FROM PUBLIC, anon, authenticated;
DO $routine_check$
BEGIN
  IF has_function_privilege('anon', 'public.create_invitation(uuid,uuid,text,integer,jsonb)', 'EXECUTE')
    OR has_function_privilege('authenticated', 'public.create_invitation(uuid,uuid,text,integer,jsonb)', 'EXECUTE') THEN
    RAISE EXCEPTION 'A função de convite mantém acesso herdado. Revise a migração.';
  END IF;
END $routine_check$;

-- Guarda as regras anteriores para permitir reversão sem reconstruir o banco.
DO $snapshot$
DECLARE r record; policies text[]; total bigint;
BEGIN
  FOR r IN SELECT n.nspname::text AS schema_name, c.relname::text AS table_name,
      c.relrowsecurity, c.relforcerowsecurity
    FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE (n.nspname = 'public' AND c.relkind IN ('r','p'))
       OR (n.nspname = 'storage' AND c.relname = 'objects' AND c.relkind = 'r')
  LOOP
    SELECT coalesce(array_agg(format('CREATE POLICY %I ON %I.%I AS %s FOR %s TO %s%s%s',
      p.policyname, p.schemaname, p.tablename, p.permissive, p.cmd,
      (SELECT string_agg(CASE WHEN role_name = 'public' THEN 'PUBLIC' ELSE quote_ident(role_name) END, ', ')
         FROM unnest(p.roles) AS role_name),
      CASE WHEN p.qual IS NULL THEN '' ELSE format(' USING (%s)', p.qual) END,
      CASE WHEN p.with_check IS NULL THEN '' ELSE format(' WITH CHECK (%s)', p.with_check) END
    ) ORDER BY p.policyname), ARRAY[]::text[]) INTO policies
    FROM pg_policies p WHERE p.schemaname = r.schema_name AND p.tablename = r.table_name;
    EXECUTE format('SELECT count(*) FROM %I.%I', r.schema_name, r.table_name) INTO total;
    INSERT INTO kell_security.rls_snapshot VALUES
      (r.schema_name, r.table_name, r.relrowsecurity, r.relforcerowsecurity, policies, total);
  END LOOP;
END $snapshot$;

DO $policies$
DECLARE r record; p record;
BEGIN
  FOR r IN SELECT schema_name, table_name FROM kell_security.rls_snapshot LOOP
    FOR p IN SELECT policyname FROM pg_policies
      WHERE schemaname = r.schema_name AND tablename = r.table_name LOOP
      EXECUTE format('DROP POLICY %I ON %I.%I', p.policyname, r.schema_name, r.table_name);
    END LOOP;
    IF r.schema_name = 'public' THEN
      EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY', r.schema_name, r.table_name);
      EXECUTE format('CREATE POLICY kell_members ON %I.%I FOR ALL TO authenticated USING ((SELECT kell_security.has_access())) WITH CHECK ((SELECT kell_security.has_access()))', r.schema_name, r.table_name);
    END IF;
  END LOOP;
END $policies$;

-- A tela de login ainda lê a configuração 01 para exibir a marca da oficina.
CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = '01');
-- URLs públicas já distribuídas continuam funcionando. Listagem e escrita exigem membro.
CREATE POLICY kell_storage_members ON storage.objects FOR ALL TO authenticated
  USING (bucket_id IN ('documents','company-assets','mechanic-photos') AND (SELECT kell_security.has_access()))
  WITH CHECK (bucket_id IN ('documents','company-assets','mechanic-photos') AND (SELECT kell_security.has_access()));

-- Simula a leitura das duas contas e de um usuário sem vínculo antes do COMMIT.
DO $verify$
DECLARE members uuid[]; member uuid; baseline jsonb; item record; actual bigint; storage_total bigint;
BEGIN
  SELECT array_agg(user_id) INTO members FROM kell_security.allowed_users;
  SELECT jsonb_object_agg(table_name, row_count) INTO baseline
    FROM kell_security.rls_snapshot WHERE schema_name = 'public';
  SELECT row_count INTO storage_total FROM kell_security.rls_snapshot
    WHERE schema_name = 'storage' AND table_name = 'objects';
  FOREACH member IN ARRAY members LOOP
    PERFORM set_config('request.jwt.claim.sub', member::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub', member, 'role', 'authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOR item IN SELECT key, value FROM jsonb_each_text(baseline) LOOP
      EXECUTE format('SELECT count(*) FROM public.%I', item.key) INTO actual;
      IF actual <> item.value::bigint THEN
        RAISE EXCEPTION 'Falha de acesso de membro à tabela %', item.key;
      END IF;
    END LOOP;
    SELECT count(*) INTO actual FROM storage.objects;
    IF actual <> storage_total THEN RAISE EXCEPTION 'Falha de acesso de membro ao Storage'; END IF;
    EXECUTE 'RESET ROLE';
  END LOOP;
  IF '00000000-0000-0000-0000-000000000000'::uuid = ANY(members) THEN
    RAISE EXCEPTION 'Identificador reservado de teste em uso.';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  FOR item IN SELECT key FROM jsonb_each_text(baseline) LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', item.key) INTO actual;
    IF actual <> 0 THEN RAISE EXCEPTION 'Acesso indevido à tabela %', item.key; END IF;
  END LOOP;
  SELECT count(*) INTO actual FROM storage.objects;
  IF actual <> 0 THEN RAISE EXCEPTION 'Acesso indevido ao Storage'; END IF;
  EXECUTE 'RESET ROLE';
END $verify$;
COMMIT;
