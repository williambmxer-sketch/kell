-- Execute no SQL Editor como postgres, após backup e com a Wolves sem uso.
-- Reindexa somente clientes da Wolves pela ordem numérica atual e atualiza FKs.
-- Confira primeiro supabase/verification/tenant_record_numbers_audit.sql.
DO $repair$
DECLARE
  target uuid := '4727ddfb-e089-44f1-a549-cb10ab7f775e';
  r record;
  fks jsonb;
  src regclass;
  tenant_att smallint;
  id_att smallint;
  total bigint;
BEGIN
  PERFORM set_config('lock_timeout', '10s', true);
  IF NOT EXISTS (SELECT 1 FROM kell_security.tenants WHERE id = target AND lower(trim(name)) = 'wolves') THEN
    RAISE EXCEPTION 'UUID não corresponde à Wolves.';
  END IF;
  LOCK TABLE public.clientes IN ACCESS EXCLUSIVE MODE;
  SELECT attnum INTO STRICT tenant_att FROM pg_attribute WHERE attrelid = 'public.clientes'::regclass AND attname = 'tenant_id';
  SELECT attnum INTO STRICT id_att FROM pg_attribute WHERE attrelid = 'public.clientes'::regclass AND attname = 'id';
  IF EXISTS (SELECT 1 FROM public.clientes WHERE tenant_id = target AND id !~ '^[0-9]{1,18}$') THEN
    RAISE EXCEPTION 'Há IDs não numéricos ou muito longos. Revise manualmente.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype = 'f' AND c.confrelid = 'public.clientes'::regclass
    AND (c.confkey <> ARRAY[tenant_att,id_att]::smallint[] OR cardinality(c.conkey) <> 2
      OR NOT c.convalidated OR c.conrelid = c.confrelid
      OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attnum = c.conkey[1] AND a.attname = 'tenant_id')
      OR (SELECT relnamespace FROM pg_class WHERE oid = c.conrelid) <> 'public'::regnamespace)) THEN
    RAISE EXCEPTION 'Há vínculos fora do formato esperado. Nenhuma alteração foi feita.';
  END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object('oid', c.conrelid, 'col', a.attname,
    'name', c.conname, 'def', c.condeferrable, 'deferred', c.condeferred)), '[]'::jsonb)
    INTO fks FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[2]
    WHERE c.contype = 'f' AND c.confrelid = 'public.clientes'::regclass;
  FOR r IN SELECT DISTINCT (value->>'oid')::oid AS oid FROM jsonb_array_elements(fks) ORDER BY oid LOOP
    EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE', r.oid::regclass);
  END LOOP;
  IF EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled <> 'O'
    AND (tgrelid = 'public.clientes'::regclass OR tgrelid IN (SELECT (value->>'oid')::oid FROM jsonb_array_elements(fks)))) THEN
    RAISE EXCEPTION 'Há gatilhos desativados ou especiais nas tabelas envolvidas.';
  END IF;
  -- O bloqueio impede inserções durante a correção. Reservas pendentes exigem nova tentativa.
  PERFORM 1 FROM kell_security.tenant_id_counters WHERE tenant_id = target AND table_name = 'clientes' FOR UPDATE;
  IF EXISTS (SELECT 1 FROM kell_security.tenant_id_reservations WHERE tenant_id = target AND table_name = 'clientes'
    AND created_at >= now() - interval '15 minutes') THEN
    RAISE EXCEPTION 'Há números de cliente reservados. Aguarde 15 minutos sem uso e tente novamente.';
  END IF;
  DELETE FROM kell_security.tenant_id_reservations WHERE tenant_id = target AND table_name = 'clientes';
  CREATE TEMP TABLE client_number_map ON COMMIT DROP AS
    SELECT id AS old_id, '~r' || id AS temp_id,
      lpad(n::text, greatest(2, length(n::text)), '0') AS new_id
    FROM (SELECT id, row_number() OVER (ORDER BY id::bigint, id) AS n
      FROM public.clientes WHERE tenant_id = target) s;
  SELECT count(*) INTO total FROM pg_temp.client_number_map;
  IF EXISTS (SELECT 1 FROM public.clientes c JOIN pg_temp.client_number_map m ON c.id = m.temp_id WHERE c.tenant_id = target) THEN
    RAISE EXCEPTION 'Colisão de IDs temporários.';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_temp.client_number_map WHERE old_id <> new_id) THEN
    FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
      EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY DEFERRED',
        (r.fk->>'oid')::oid::regclass, r.fk->>'name');
    END LOOP;
    FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
      src := (r.fk->>'oid')::oid::regclass;
      EXECUTE format('UPDATE %s s SET %I = m.temp_id FROM pg_temp.client_number_map m WHERE s.tenant_id = $1 AND s.%I = m.old_id AND m.old_id <> m.new_id',
        src, r.fk->>'col', r.fk->>'col') USING target;
    END LOOP;
    UPDATE public.clientes c SET id = m.temp_id FROM pg_temp.client_number_map m
      WHERE c.tenant_id = target AND c.id = m.old_id AND m.old_id <> m.new_id;
    FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
      src := (r.fk->>'oid')::oid::regclass;
      EXECUTE format('UPDATE %s s SET %I = m.new_id FROM pg_temp.client_number_map m WHERE s.tenant_id = $1 AND s.%I = m.temp_id AND m.old_id <> m.new_id',
        src, r.fk->>'col', r.fk->>'col') USING target;
    END LOOP;
    UPDATE public.clientes c SET id = m.new_id FROM pg_temp.client_number_map m
      WHERE c.tenant_id = target AND c.id = m.temp_id AND m.old_id <> m.new_id;
    SET CONSTRAINTS ALL IMMEDIATE;
    FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
      EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I %s', (r.fk->>'oid')::oid::regclass, r.fk->>'name',
        CASE WHEN NOT (r.fk->>'def')::boolean THEN 'NOT DEFERRABLE'
          WHEN (r.fk->>'deferred')::boolean THEN 'DEFERRABLE INITIALLY DEFERRED' ELSE 'DEFERRABLE INITIALLY IMMEDIATE' END);
    END LOOP;
    CREATE TABLE IF NOT EXISTS kell_security.client_number_repair_log (
      tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id), old_id text NOT NULL, new_id text NOT NULL,
      repaired_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (tenant_id, old_id)
    );
    ALTER TABLE kell_security.client_number_repair_log ENABLE ROW LEVEL SECURITY;
    REVOKE ALL ON kell_security.client_number_repair_log FROM PUBLIC, anon, authenticated;
    INSERT INTO kell_security.client_number_repair_log(tenant_id, old_id, new_id)
      SELECT target, old_id, new_id FROM pg_temp.client_number_map WHERE old_id <> new_id;
    INSERT INTO kell_security.tenant_id_counters(tenant_id, table_name, next_value) VALUES (target, 'clientes', total + 1)
      ON CONFLICT (tenant_id, table_name) DO UPDATE SET next_value = excluded.next_value;
  END IF;
  DROP TABLE pg_temp.client_number_map;
  RAISE NOTICE 'Clientes da Wolves verificados: %', total;
END $repair$;
