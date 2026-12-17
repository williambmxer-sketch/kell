-- Execute como postgres no SQL Editor. Destino: oficina Wolves.
-- Correção específica para a Wolves com exatamente as OS 82 e 83.
-- Execute com a oficina sem uso e com backup disponível.
-- Uma única instrução mantém toda a correção atômica no SQL Editor.
DO $repair$
DECLARE
  target uuid := '4727ddfb-e089-44f1-a549-cb10ab7f775e'::uuid;
  r record;
  n bigint;
  parent_tenant smallint;
  parent_id smallint;
  fks jsonb;
  src regclass;
BEGIN
  PERFORM set_config('lock_timeout', '10s', true);
  IF target IS NULL OR NOT EXISTS (SELECT 1 FROM kell_security.tenants
      WHERE id = target AND lower(trim(name)) = 'wolves') THEN
    RAISE EXCEPTION 'O UUID informado não corresponde à oficina Wolves.';
  END IF;
  LOCK TABLE public.ordens_servico IN ACCESS EXCLUSIVE MODE;
  SELECT count(*) INTO n FROM public.ordens_servico WHERE tenant_id = target;
  IF n <> 2 OR NOT EXISTS (SELECT 1 FROM public.ordens_servico WHERE tenant_id = target AND id = '82')
     OR NOT EXISTS (SELECT 1 FROM public.ordens_servico WHERE tenant_id = target AND id = '83') THEN
    RAISE EXCEPTION 'A oficina deve conter exatamente as OS 82 e 83. Nenhuma alteração foi feita.';
  END IF;
  SELECT attnum INTO STRICT parent_tenant FROM pg_attribute
    WHERE attrelid = 'public.ordens_servico'::regclass AND attname = 'tenant_id';
  SELECT attnum INTO STRICT parent_id FROM pg_attribute
    WHERE attrelid = 'public.ordens_servico'::regclass AND attname = 'id';

  -- Só aceita vínculos compostos por oficina e OS, inclusive os de outras tabelas.
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f'
      AND c.confrelid = 'public.ordens_servico'::regclass
      AND (c.confkey <> ARRAY[parent_tenant,parent_id]::smallint[]
        OR cardinality(c.conkey) <> 2 OR NOT c.convalidated
        OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid
          AND a.attnum = c.conkey[1] AND a.attname = 'tenant_id')
        OR c.conrelid = c.confrelid
        OR (SELECT relnamespace FROM pg_class WHERE oid = c.conrelid) <> 'public'::regnamespace)) THEN
    RAISE EXCEPTION 'Há vínculos fora do formato esperado. Revise o esquema antes de corrigir.';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
      'table_oid', c.conrelid, 'column_name', a.attname, 'constraint_name', c.conname,
      'was_deferrable', c.condeferrable, 'was_deferred', c.condeferred)), '[]'::jsonb)
    INTO fks
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[2]
    WHERE c.contype = 'f' AND c.confrelid = 'public.ordens_servico'::regclass;
  FOR r IN SELECT DISTINCT (value->>'table_oid')::oid AS table_oid FROM jsonb_array_elements(fks) ORDER BY table_oid LOOP
    src := r.table_oid::regclass;
    EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', src);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled <> 'O'
      AND (tgrelid = 'public.ordens_servico'::regclass OR tgrelid IN
        (SELECT (value->>'table_oid')::oid FROM jsonb_array_elements(fks)))) THEN
    RAISE EXCEPTION 'Há gatilhos desativados ou especiais nas tabelas envolvidas.';
  END IF;
  FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
    src := (r.fk->>'table_oid')::oid::regclass;
    EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY DEFERRED',
      src, r.fk->>'constraint_name');
  END LOOP;
  ALTER TABLE public.ordens_servico DISABLE TRIGGER USER;
  FOR r IN SELECT DISTINCT (value->>'table_oid')::oid AS table_oid FROM jsonb_array_elements(fks) LOOP
    src := r.table_oid::regclass;
    EXECUTE format('ALTER TABLE %s DISABLE TRIGGER USER', src);
  END LOOP;
  FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
    src := (r.fk->>'table_oid')::oid::regclass;
    EXECUTE format('UPDATE %s SET %I = CASE %I WHEN ''82'' THEN ''01'' WHEN ''83'' THEN ''02'' END
      WHERE tenant_id = $1 AND %I IN (''82'', ''83'')', src,
      r.fk->>'column_name', r.fk->>'column_name', r.fk->>'column_name')
      USING target;
  END LOOP;
  UPDATE public.ordens_servico SET id = CASE id WHEN '82' THEN '01' WHEN '83' THEN '02' END
    WHERE tenant_id = target AND id IN ('82','83');
  SET CONSTRAINTS ALL IMMEDIATE;
  FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
    src := (r.fk->>'table_oid')::oid::regclass;
    EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I %s', src, r.fk->>'constraint_name',
      CASE WHEN NOT (r.fk->>'was_deferrable')::boolean THEN 'NOT DEFERRABLE'
        WHEN (r.fk->>'was_deferred')::boolean THEN 'DEFERRABLE INITIALLY DEFERRED'
        ELSE 'DEFERRABLE INITIALLY IMMEDIATE' END);
  END LOOP;
  ALTER TABLE public.ordens_servico ENABLE TRIGGER USER;
  FOR r IN SELECT DISTINCT (value->>'table_oid')::oid AS table_oid FROM jsonb_array_elements(fks) LOOP
    src := r.table_oid::regclass;
    EXECUTE format('ALTER TABLE %s ENABLE TRIGGER USER', src);
  END LOOP;
  UPDATE kell_security.tenant_id_counters SET next_value = 3
    WHERE tenant_id = target AND table_name = 'ordens_servico';
  IF NOT FOUND THEN RAISE EXCEPTION 'Contador da oficina não encontrado.'; END IF;
  -- Mantém a correspondência para consultar documentos e registros antigos.
  CREATE TABLE IF NOT EXISTS kell_security.order_number_repair_log (
    tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),
    old_id text NOT NULL, new_id text NOT NULL, repaired_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (tenant_id, old_id)
  );
  ALTER TABLE kell_security.order_number_repair_log ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON kell_security.order_number_repair_log FROM PUBLIC, anon, authenticated;
  INSERT INTO kell_security.order_number_repair_log(tenant_id, old_id, new_id)
    VALUES (target, '82', '01'), (target, '83', '02');
END $repair$;
