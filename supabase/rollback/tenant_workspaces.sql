-- Reversão administrativa para uso imediato, antes de criar outra oficina ou
-- alterar a privacidade dos buckets. Nenhum registro de negócio é excluído.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = public, pg_catalog;

DO $guard$
BEGIN
  IF (SELECT count(*) FROM kell_security.tenants) <> 1
    OR NOT EXISTS (SELECT 1 FROM kell_security.tenants WHERE id = '10000000-0000-4000-8000-000000000001')
    OR EXISTS (SELECT 1 FROM kell_security.tenant_members m
      WHERE m.tenant_id <> '10000000-0000-4000-8000-000000000001'
        OR NOT EXISTS (SELECT 1 FROM kell_security.allowed_users a WHERE a.user_id = m.user_id))
    OR (SELECT count(*) FROM kell_security.tenant_members) <> 2 THEN
    RAISE EXCEPTION 'Há outras oficinas ou associações. Reversão automática bloqueada.';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets
    WHERE (id IN ('documents','company-assets') AND NOT public)
       OR (id = 'mechanic-photos' AND public))
    OR (SELECT count(*) FROM storage.buckets) <> 3 THEN
    RAISE EXCEPTION 'A privacidade dos buckets mudou. Revise a reversão manualmente.';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.objects o WHERE NOT EXISTS (
      SELECT 1 FROM kell_security.tenant_storage_legacy l
      WHERE l.bucket_id = o.bucket_id AND l.object_name = o.name))
    OR EXISTS (SELECT 1 FROM public.order_documents WHERE url LIKE 'storage://%')
    OR EXISTS (SELECT 1 FROM public.configuracoes WHERE logo_url LIKE 'storage://%')
    OR EXISTS (SELECT 1 FROM public.marcas WHERE logo_url LIKE 'storage://%') THEN
    RAISE EXCEPTION 'Há arquivos novos. Revise a compatibilidade antes de reverter.';
  END IF;
  IF (SELECT count(*) FROM kell_security.tenant_fk_snapshot) <> 10
    OR (SELECT count(*) FROM pg_policies WHERE schemaname = 'storage'
      AND tablename = 'objects' AND policyname = 'tenant_storage_access') <> 1 THEN
    RAISE EXCEPTION 'Estrutura de isolamento diferente da esperada.';
  END IF;
END $guard$;

DO $restore$
DECLARE r record; t text;
BEGIN
  FOR r IN SELECT * FROM kell_security.tenant_fk_snapshot LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = format('public.%I', r.table_name)::regclass
        AND c.conname = r.constraint_name AND c.contype = 'f'
        AND pg_get_constraintdef(c.oid) LIKE 'FOREIGN KEY (tenant_id,%') THEN
      RAISE EXCEPTION 'Vínculo alterado desde a migração %.%', r.table_name, r.constraint_name;
    END IF;
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.table_name, r.constraint_name);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I %s', r.table_name, r.constraint_name, r.definition);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','fiscal_settings','fiscal_tax_rules',
      'formas_pagamento','historico_ordem','itens_checklist','itens_estoque','itens_ordem',
      'marcas','notas_fiscais','ordens_servico','order_documents','servicos','transacoes','usuarios','veiculos'] LOOP
    IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t
      AND policyname <> 'tenant_members_access') THEN
      RAISE EXCEPTION 'Políticas adicionais em %. Revise a reversão.', t;
    END IF;
    EXECUTE format('DROP POLICY tenant_members_access ON public.%I', t);
    EXECUTE format('DROP TRIGGER prevent_tenant_change ON public.%I', t);
    IF t IN ('cambios','clientes','configuracoes','itens_estoque','itens_ordem',
        'marcas','ordens_servico','servicos','transacoes','usuarios','veiculos') THEN
      EXECUTE format('DROP TRIGGER sync_legacy_id ON public.%I', t);
    END IF;
    EXECUTE format('ALTER TABLE public.%I DROP COLUMN tenant_id', t);
    EXECUTE format('CREATE POLICY kell_members ON public.%I FOR ALL TO authenticated USING ((SELECT kell_security.has_access())) WITH CHECK ((SELECT kell_security.has_access()))', t);
  END LOOP;
END $restore$;
DROP POLICY tenant_catalog_read ON public.fiscal_ncm;
DROP POLICY tenant_catalog_read ON public.fiscal_operations;
CREATE POLICY kell_members ON public.fiscal_ncm FOR ALL TO authenticated
  USING ((SELECT kell_security.has_access())) WITH CHECK ((SELECT kell_security.has_access()));
CREATE POLICY kell_members ON public.fiscal_operations FOR ALL TO authenticated
  USING ((SELECT kell_security.has_access())) WITH CHECK ((SELECT kell_security.has_access()));
CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = '01');
DROP POLICY tenant_storage_access ON storage.objects;
CREATE POLICY kell_storage_members ON storage.objects FOR ALL TO authenticated
  USING (bucket_id IN ('documents','company-assets','mechanic-photos') AND (SELECT kell_security.has_access()))
  WITH CHECK (bucket_id IN ('documents','company-assets','mechanic-photos') AND (SELECT kell_security.has_access()));

DROP FUNCTION public.list_my_tenants(), public.allocate_tenant_record_id(uuid,text);
DROP FUNCTION kell_security.create_tenant(text,uuid), kell_security.allocate_id(uuid,text),
  kell_security.my_tenants(), kell_security.sync_legacy_id(), kell_security.reserve_id(text),
  kell_security.prevent_tenant_change(), kell_security.can_access_object(text,text),
  kell_security.single_tenant(), kell_security.has_any_tenant(), kell_security.has_tenant_access(uuid);
DROP TABLE kell_security.tenant_fk_snapshot, kell_security.tenant_storage_legacy,
  kell_security.id_counters, kell_security.tenant_members, kell_security.tenants;
NOTIFY pgrst, 'reload schema';
COMMIT;
