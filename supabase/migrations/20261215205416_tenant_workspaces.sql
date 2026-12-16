-- Isolamento por oficina. Execute o arquivo completo em uma sessão PostgreSQL única
-- (Supabase CLI ou psql, com ON_ERROR_STOP habilitado); não o fragmente no SQL Editor.
-- Os IDs, dados e vínculos existentes permanecem na oficina Kell.
-- Se uma instrução falhar, audite o estado antes de qualquer nova execução.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $preflight$
DECLARE
  expected text[] := ARRAY['cambios','clientes','configuracoes','fiscal_ncm',
    'fiscal_operations','fiscal_settings','fiscal_tax_rules','formas_pagamento',
    'historico_ordem','itens_checklist','itens_estoque','itens_ordem','marcas',
    'notas_fiscais','ordens_servico','order_documents','servicos','transacoes',
    'usuarios','veiculos'];
  actual text[];
BEGIN
  SELECT array_agg(c.relname::text ORDER BY c.relname::text COLLATE "C") INTO actual
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN ('r','p');
  SELECT array_agg(x ORDER BY x COLLATE "C") INTO expected FROM unnest(expected) x;
  IF actual IS DISTINCT FROM expected THEN
    RAISE EXCEPTION 'Tabelas públicas diferentes das auditadas. Revise antes de aplicar.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r','p') AND NOT c.relrowsecurity)
    OR NOT (SELECT relrowsecurity FROM pg_class WHERE oid = 'storage.objects'::regclass)
    OR EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('v','m'))
    OR EXISTS (SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
      WHERE n.nspname = 'public' AND p.prosecdef AND p.prorettype <> 'trigger'::regtype
        AND (has_function_privilege('anon', p.oid, 'EXECUTE')
          OR has_function_privilege('authenticated', p.oid, 'EXECUTE'))) THEN
    RAISE EXCEPTION 'RLS, views ou funções privilegiadas diferentes das auditadas.';
  END IF;
  IF to_regclass('kell_security.allowed_users') IS NULL
     OR (SELECT count(*) FROM kell_security.allowed_users) <> 2
     OR EXISTS (SELECT 1 FROM kell_security.allowed_users a LEFT JOIN auth.users u ON u.id = a.user_id
       WHERE u.id IS NULL OR u.deleted_at IS NOT NULL OR coalesce(u.is_anonymous, false)
         OR u.banned_until > now())
     OR (SELECT count(*) FROM public.configuracoes) <> 1
     OR NOT EXISTS (SELECT 1 FROM public.configuracoes WHERE id = '01') THEN
    RAISE EXCEPTION 'Contas ou configuração da Kell diferentes das auditadas.';
  END IF;
  IF (SELECT array_agg(id::text ORDER BY id::text COLLATE "C") FROM storage.buckets)
       IS DISTINCT FROM ARRAY['company-assets','documents','mechanic-photos']::text[] THEN
    RAISE EXCEPTION 'Buckets diferentes dos auditados.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public'
      AND policyname NOT IN ('kell_members','kell_login_branding'))
     OR EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'storage'
       AND tablename = 'objects' AND policyname <> 'kell_storage_members')
     OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'public'
       AND policyname = 'kell_members') <> 20
     OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage'
       AND tablename = 'objects' AND policyname = 'kell_storage_members') <> 1 THEN
    RAISE EXCEPTION 'Políticas diferentes das auditadas.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND NOT t.tgisinternal AND t.tgenabled <> 'O') THEN
    RAISE EXCEPTION 'Há gatilhos desativados ou especiais. Revise antes de aplicar.';
  END IF;
  IF to_regclass('kell_security.tenant_migration_checksums') IS NOT NULL THEN
    RAISE EXCEPTION 'Há um snapshot de checksum de execução anterior. Audite o estado e não reexecute a migração.';
  END IF;
END $preflight$;

-- Snapshot protegido, removido após a validação dos dados legados.
CREATE TABLE kell_security.tenant_migration_checksums (
  table_name text PRIMARY KEY, row_count bigint NOT NULL, checksum text NOT NULL
);
ALTER TABLE kell_security.tenant_migration_checksums ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kell_security.tenant_migration_checksums FROM PUBLIC, anon, authenticated;
DO $snapshot$
DECLARE t text; n bigint; digest text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','fiscal_settings','fiscal_tax_rules',
      'formas_pagamento','historico_ordem','itens_checklist','itens_estoque','itens_ordem',
      'marcas','notas_fiscais','ordens_servico','order_documents','servicos','transacoes','usuarios','veiculos'] LOOP
    EXECUTE format('SELECT count(*), md5(coalesce(string_agg(md5(to_jsonb(r)::text), '''' ORDER BY r.id::text COLLATE "C"), '''')) FROM public.%I r', t)
      INTO n, digest;
    INSERT INTO kell_security.tenant_migration_checksums VALUES (t, n, digest);
  END LOOP;
END $snapshot$;

CREATE TABLE kell_security.tenants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(trim(name)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kell_security.tenant_members (
  tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('admin','member')),
  PRIMARY KEY (tenant_id, user_id)
);
CREATE INDEX tenant_members_user_idx ON kell_security.tenant_members(user_id, tenant_id);
CREATE TABLE kell_security.tenant_storage_legacy (
  bucket_id text NOT NULL,
  object_name text NOT NULL,
  tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),
  PRIMARY KEY (bucket_id, object_name)
);
CREATE TABLE kell_security.id_counters (
  table_name text PRIMARY KEY,
  next_value bigint NOT NULL CHECK (next_value > 0)
);
CREATE TABLE kell_security.tenant_fk_snapshot (
  table_name text NOT NULL,
  constraint_name text NOT NULL,
  definition text NOT NULL,
  PRIMARY KEY (table_name, constraint_name)
);
ALTER TABLE kell_security.tenants ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.tenant_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.tenant_storage_legacy ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.id_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE kell_security.tenant_fk_snapshot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kell_security.tenants, kell_security.tenant_members,
  kell_security.tenant_storage_legacy, kell_security.id_counters,
  kell_security.tenant_fk_snapshot FROM PUBLIC, anon, authenticated;

INSERT INTO kell_security.tenants(id, name)
SELECT '10000000-0000-4000-8000-000000000001'::uuid, coalesce(nullif(nome_oficina, ''), 'Kell')
FROM public.configuracoes WHERE id = '01';
INSERT INTO kell_security.tenant_members(tenant_id, user_id, role)
SELECT '10000000-0000-4000-8000-000000000001', user_id, 'admin'
FROM kell_security.allowed_users;
INSERT INTO kell_security.tenant_storage_legacy(bucket_id, object_name, tenant_id)
SELECT bucket_id, name, '10000000-0000-4000-8000-000000000001'
FROM storage.objects WHERE bucket_id IN ('company-assets','documents','mechanic-photos');

CREATE FUNCTION kell_security.has_tenant_access(p_tenant_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM kell_security.tenant_members m
    WHERE m.tenant_id = p_tenant_id AND m.user_id = (SELECT auth.uid()));
$$;
CREATE FUNCTION kell_security.has_any_tenant() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM kell_security.tenant_members m WHERE m.user_id = (SELECT auth.uid()));
$$;
-- Compatibilidade temporária com o cliente antigo enquanto existe uma única associação.
CREATE FUNCTION kell_security.single_tenant() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT (array_agg(m.tenant_id))[1] FROM kell_security.tenant_members m
  WHERE m.user_id = (SELECT auth.uid()) HAVING count(*) = 1;
$$;
CREATE FUNCTION kell_security.can_access_object(p_bucket text, p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_bucket IN ('company-assets','documents','mechanic-photos') AND
    kell_security.has_tenant_access(coalesce(
      (SELECT l.tenant_id FROM kell_security.tenant_storage_legacy l
       WHERE l.bucket_id = p_bucket AND l.object_name = p_name),
      CASE WHEN split_part(p_name, '/', 1) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND position('/' in p_name) > 0 THEN split_part(p_name, '/', 1)::uuid END
    ));
$$;
CREATE FUNCTION kell_security.prevent_tenant_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.tenant_id IS DISTINCT FROM OLD.tenant_id THEN
    RAISE EXCEPTION 'A oficina de um registro não pode ser alterada.' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kell_security.has_tenant_access(uuid), kell_security.has_any_tenant(),
  kell_security.single_tenant(), kell_security.can_access_object(text,text),
  kell_security.prevent_tenant_change() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION kell_security.has_tenant_access(uuid), kell_security.has_any_tenant(),
  kell_security.single_tenant(), kell_security.can_access_object(text,text) TO authenticated;

DO $backfill$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','fiscal_settings','fiscal_tax_rules',
      'formas_pagamento','historico_ordem','itens_checklist','itens_estoque','itens_ordem',
      'marcas','notas_fiscais','ordens_servico','order_documents','servicos','transacoes','usuarios','veiculos'] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN tenant_id uuid', t);
    -- Não altera datas, autoria ou outros campos mantidos por gatilhos de negócio.
    EXECUTE format('ALTER TABLE public.%I DISABLE TRIGGER USER', t);
    EXECUTE format('UPDATE public.%I SET tenant_id = %L::uuid', t, '10000000-0000-4000-8000-000000000001');
    EXECUTE format('ALTER TABLE public.%I ENABLE TRIGGER USER', t);
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN tenant_id SET NOT NULL, ALTER COLUMN tenant_id SET DEFAULT kell_security.single_tenant()', t);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (tenant_id) REFERENCES kell_security.tenants(id)', t, t || '_tenant_fk');
    EXECUTE format('CREATE INDEX %I ON public.%I (tenant_id)', t || '_tenant_idx', t);
    EXECUTE format('CREATE TRIGGER prevent_tenant_change BEFORE UPDATE OF tenant_id ON public.%I FOR EACH ROW EXECUTE FUNCTION kell_security.prevent_tenant_change()', t);
    EXECUTE format('DROP POLICY kell_members ON public.%I', t);
    EXECUTE format('CREATE POLICY tenant_members_access ON public.%I FOR ALL TO authenticated USING (kell_security.has_tenant_access(tenant_id)) WITH CHECK (kell_security.has_tenant_access(tenant_id))', t);
  END LOOP;
END $backfill$;
DROP POLICY kell_login_branding ON public.configuracoes;
DROP POLICY kell_members ON public.fiscal_ncm;
DROP POLICY kell_members ON public.fiscal_operations;
CREATE POLICY tenant_catalog_read ON public.fiscal_ncm FOR SELECT TO authenticated USING ((SELECT kell_security.has_any_tenant()));
CREATE POLICY tenant_catalog_read ON public.fiscal_operations FOR SELECT TO authenticated USING ((SELECT kell_security.has_any_tenant()));
CREATE UNIQUE INDEX configuracoes_one_per_tenant ON public.configuracoes(tenant_id);

-- Substitui as FKs existentes pelas equivalentes compostas, preservando nomes e ações.
-- Assim o PostgREST continua encontrando um único relacionamento para cada vínculo.
DO $relationships$
DECLARE r record; del text; upd text; deferred text; total integer := 0;
BEGIN
  FOR r IN
    SELECT con.conname, con.confdeltype, con.confupdtype, con.condeferrable, con.condeferred,
      con.convalidated, pg_get_constraintdef(con.oid) AS definition,
      src.relname AS source_table, dst.relname AS target_table,
      a.attname AS source_column, b.attname AS target_column,
      cardinality(con.conkey) AS key_count
    FROM pg_constraint con
    JOIN pg_class src ON src.oid = con.conrelid
    JOIN pg_namespace sn ON sn.oid = src.relnamespace AND sn.nspname = 'public'
    JOIN pg_class dst ON dst.oid = con.confrelid
    JOIN pg_namespace dn ON dn.oid = dst.relnamespace AND dn.nspname = 'public'
    JOIN pg_attribute a ON a.attrelid = src.oid AND a.attnum = con.conkey[1]
    JOIN pg_attribute b ON b.attrelid = dst.oid AND b.attnum = con.confkey[1]
    WHERE con.contype = 'f'
      AND src.relname IN ('cambios','clientes','configuracoes','fiscal_settings','fiscal_tax_rules',
        'formas_pagamento','historico_ordem','itens_checklist','itens_estoque','itens_ordem',
        'marcas','notas_fiscais','ordens_servico','order_documents','servicos','transacoes','usuarios','veiculos')
      AND dst.relname IN ('cambios','clientes','configuracoes','fiscal_settings','fiscal_tax_rules',
        'formas_pagamento','historico_ordem','itens_checklist','itens_estoque','itens_ordem',
        'marcas','notas_fiscais','ordens_servico','order_documents','servicos','transacoes','usuarios','veiculos')
  LOOP
    IF r.key_count <> 1 OR r.target_column <> 'id' OR NOT r.convalidated OR r.confupdtype NOT IN ('a','r','c') THEN
      RAISE EXCEPTION 'Vínculo não previsto %.%', r.source_table, r.conname;
    END IF;
    INSERT INTO kell_security.tenant_fk_snapshot VALUES (r.source_table, r.conname, r.definition);
    EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON public.%I (tenant_id, id)', r.target_table || '_tenant_id_unique', r.target_table);
    del := CASE r.confdeltype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT'
      WHEN 'c' THEN 'CASCADE' WHEN 'n' THEN format('SET NULL (%I)', r.source_column)
      ELSE NULL END;
    upd := CASE r.confupdtype WHEN 'a' THEN 'NO ACTION' WHEN 'r' THEN 'RESTRICT' WHEN 'c' THEN 'CASCADE' END;
    deferred := CASE WHEN r.condeferrable THEN
      CASE WHEN r.condeferred THEN 'DEFERRABLE INITIALLY DEFERRED' ELSE 'DEFERRABLE INITIALLY IMMEDIATE' END
      ELSE 'NOT DEFERRABLE' END;
    IF del IS NULL THEN RAISE EXCEPTION 'Ação de exclusão não prevista em %', r.conname; END IF;
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.source_table, r.conname);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I FOREIGN KEY (tenant_id, %I) REFERENCES public.%I (tenant_id, id) ON DELETE %s ON UPDATE %s %s',
      r.source_table, r.conname, r.source_column, r.target_table, del, upd, deferred);
    total := total + 1;
  END LOOP;
  IF total <> 10 THEN RAISE EXCEPTION 'Esperados 10 vínculos entre tabelas da oficina, encontrados %.', total; END IF;
END $relationships$;

DO $counters$
DECLARE t text; biggest numeric; oversized boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','itens_estoque','itens_ordem',
      'marcas','ordens_servico','servicos','transacoes','usuarios','veiculos'] LOOP
    EXECUTE format('SELECT coalesce(bool_or(length(id) > 18 AND id ~ ''^[0-9]+$''), false), max(CASE WHEN id ~ ''^[0-9]{1,18}$'' THEN id::numeric END) FROM public.%I', t)
      INTO oversized, biggest;
    IF oversized THEN RAISE EXCEPTION 'ID numérico muito longo em %', t; END IF;
    INSERT INTO kell_security.id_counters(table_name, next_value) VALUES (t, coalesce(biggest, 0)::bigint + 1);
  END LOOP;
END $counters$;
CREATE FUNCTION kell_security.reserve_id(p_table text) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n bigint;
BEGIN
  UPDATE kell_security.id_counters SET next_value = next_value + 1
    WHERE table_name = p_table RETURNING next_value - 1 INTO n;
  IF n IS NULL THEN RAISE EXCEPTION 'Tabela inválida para numeração.'; END IF;
  RETURN lpad(n::text, greatest(2, length(n::text)), '0');
END $$;
CREATE FUNCTION kell_security.sync_legacy_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.id ~ '^[0-9]{1,18}$' THEN
    UPDATE kell_security.id_counters SET next_value = greatest(next_value, NEW.id::bigint + 1)
      WHERE table_name = TG_TABLE_NAME AND next_value >= NEW.id::bigint;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Número fora da sequência da tabela %.', TG_TABLE_NAME USING ERRCODE = '23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DO $sync$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','itens_estoque','itens_ordem',
      'marcas','ordens_servico','servicos','transacoes','usuarios','veiculos'] LOOP
    EXECUTE format('CREATE TRIGGER sync_legacy_id AFTER INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION kell_security.sync_legacy_id()', t);
  END LOOP;
END $sync$;

-- Compara os registros completos, ignorando somente a nova coluna tenant_id.
DO $preservation$
DECLARE r record; n bigint; digest text;
BEGIN
  FOR r IN SELECT * FROM kell_security.tenant_migration_checksums LOOP
    EXECUTE format('SELECT count(*), md5(coalesce(string_agg(md5((to_jsonb(r) - ''tenant_id'')::text), '''' ORDER BY r.id::text COLLATE "C"), '''')) FROM public.%I r', r.table_name)
      INTO n, digest;
    IF n <> r.row_count OR digest <> r.checksum THEN
      RAISE EXCEPTION 'Dados alterados inesperadamente em %. Migração cancelada.', r.table_name;
    END IF;
  END LOOP;
END $preservation$;
DROP TABLE kell_security.tenant_migration_checksums;

CREATE FUNCTION kell_security.allocate_id(p_tenant_id uuid, p_table text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT kell_security.has_tenant_access(p_tenant_id) THEN
    RAISE EXCEPTION 'Acesso à oficina negado.' USING ERRCODE = '42501';
  END IF;
  RETURN kell_security.reserve_id(p_table);
END $$;
CREATE FUNCTION kell_security.my_tenants() RETURNS TABLE(id uuid, name text, role text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT t.id, t.name, m.role FROM kell_security.tenants t
  JOIN kell_security.tenant_members m ON m.tenant_id = t.id
  WHERE m.user_id = (SELECT auth.uid()) ORDER BY t.name, t.id;
$$;
CREATE FUNCTION public.list_my_tenants() RETURNS TABLE(id uuid, name text, role text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
  SELECT * FROM kell_security.my_tenants();
$$;
CREATE FUNCTION public.allocate_tenant_record_id(p_tenant_id uuid, p_table text) RETURNS text
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
  SELECT kell_security.allocate_id(p_tenant_id, p_table);
$$;
REVOKE ALL ON FUNCTION kell_security.reserve_id(text), kell_security.sync_legacy_id(),
  kell_security.allocate_id(uuid,text), kell_security.my_tenants(), public.list_my_tenants(),
  public.allocate_tenant_record_id(uuid,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION kell_security.allocate_id(uuid,text), kell_security.my_tenants(),
  public.list_my_tenants(), public.allocate_tenant_record_id(uuid,text) TO authenticated;

DROP POLICY kell_storage_members ON storage.objects;
CREATE POLICY tenant_storage_access ON storage.objects FOR ALL TO authenticated
  USING (kell_security.can_access_object(bucket_id, name))
  WITH CHECK (kell_security.can_access_object(bucket_id, name));

-- A criação de outra oficina é uma operação administrativa explícita.
-- Os buckets precisam estar privados antes da criação, pois URLs públicas ignoram RLS.
CREATE FUNCTION kell_security.create_tenant(p_name text, p_admin uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE new_id uuid := gen_random_uuid();
BEGIN
  IF (SELECT count(*) FROM storage.buckets WHERE id IN ('company-assets','documents','mechanic-photos') AND NOT public) <> 3 THEN
    RAISE EXCEPTION 'Torne os três buckets privados antes de criar outra oficina.';
  END IF;
  IF nullif(trim(p_name), '') IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users WHERE id = p_admin AND deleted_at IS NULL
      AND (banned_until IS NULL OR banned_until <= now()) AND NOT coalesce(is_anonymous, false)
  ) THEN RAISE EXCEPTION 'Nome ou conta administrativa inválidos.'; END IF;
  INSERT INTO kell_security.tenants(id, name) VALUES (new_id, trim(p_name));
  INSERT INTO kell_security.tenant_members(tenant_id, user_id, role) VALUES (new_id, p_admin, 'admin');
  INSERT INTO public.configuracoes(id, tenant_id, nome_oficina, user_id)
    VALUES (kell_security.reserve_id('configuracoes'), new_id, trim(p_name), p_admin);
  RETURN new_id;
END $$;
REVOKE ALL ON FUNCTION kell_security.create_tenant(text,uuid) FROM PUBLIC, anon, authenticated;

-- Confere as duas contas e um identificador sem associação antes do COMMIT.
DO $verify$
DECLARE
  t text; member uuid; total bigint; visible bigint; baseline jsonb := '{}'::jsonb;
  tables text[] := ARRAY['cambios','clientes','configuracoes','fiscal_ncm','fiscal_operations',
    'fiscal_settings','fiscal_tax_rules','formas_pagamento','historico_ordem','itens_checklist',
    'itens_estoque','itens_ordem','marcas','notas_fiscais','ordens_servico','order_documents',
    'servicos','transacoes','usuarios','veiculos'];
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO total;
    baseline := baseline || jsonb_build_object(t, total);
  END LOOP;
  SELECT count(*) INTO total FROM storage.objects;
  baseline := baseline || jsonb_build_object('storage.objects', total);
  FOR member IN SELECT user_id FROM kell_security.allowed_users LOOP
    PERFORM set_config('request.jwt.claim.sub', member::text, true);
    PERFORM set_config('request.jwt.claims', json_build_object('sub',member,'role','authenticated')::text, true);
    EXECUTE 'SET LOCAL ROLE authenticated';
    FOREACH t IN ARRAY tables LOOP
      EXECUTE format('SELECT count(*) FROM public.%I', t) INTO visible;
      IF visible <> (baseline ->> t)::bigint THEN RAISE EXCEPTION 'Conta sem acesso completo a %', t; END IF;
    END LOOP;
    SELECT count(*) INTO visible FROM storage.objects;
    IF visible <> (baseline ->> 'storage.objects')::bigint THEN RAISE EXCEPTION 'Conta sem acesso aos arquivos.'; END IF;
    EXECUTE 'RESET ROLE';
  END LOOP;
  IF EXISTS (SELECT 1 FROM kell_security.allowed_users WHERE user_id = '00000000-0000-0000-0000-000000000000') THEN
    RAISE EXCEPTION 'Identificador de teste em uso.';
  END IF;
  PERFORM set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000000', true);
  PERFORM set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-000000000000","role":"authenticated"}', true);
  EXECUTE 'SET LOCAL ROLE authenticated';
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('SELECT count(*) FROM public.%I', t) INTO visible;
    IF visible <> 0 THEN RAISE EXCEPTION 'Acesso indevido a %', t; END IF;
  END LOOP;
  SELECT count(*) INTO visible FROM storage.objects;
  IF visible <> 0 THEN RAISE EXCEPTION 'Acesso indevido aos arquivos.'; END IF;
  EXECUTE 'RESET ROLE';
END $verify$;

NOTIFY pgrst, 'reload schema';
COMMIT;
