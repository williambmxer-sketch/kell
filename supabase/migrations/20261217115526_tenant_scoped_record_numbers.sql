-- Numeração independente por oficina. Os números já emitidos são preservados.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';

CREATE TABLE kell_security.tenant_id_counters (
  tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),
  table_name text NOT NULL,
  next_value bigint NOT NULL CHECK (next_value > 0),
  PRIMARY KEY (tenant_id, table_name)
);
ALTER TABLE kell_security.tenant_id_counters ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kell_security.tenant_id_counters FROM PUBLIC, anon, authenticated;

-- A chave composta permite que duas oficinas tenham a mesma numeração.
-- Não usa CASCADE. Dependências inesperadas interrompem toda a transação.
DO $migration$
DECLARE
  t text;
  pk text;
  id_att smallint;
  oversized boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','itens_estoque',
    'itens_ordem','marcas','ordens_servico','servicos','transacoes','usuarios','veiculos']
  LOOP
    EXECUTE format('LOCK TABLE public.%I IN ACCESS EXCLUSIVE MODE', t);
    SELECT attnum INTO STRICT id_att FROM pg_attribute
      WHERE attrelid = format('public.%I', t)::regclass AND attname = 'id' AND NOT attisdropped;
    SELECT conname INTO STRICT pk FROM pg_constraint
      WHERE conrelid = format('public.%I', t)::regclass AND contype = 'p'
        AND conkey = ARRAY[id_att]::smallint[];
    IF EXISTS (
      SELECT 1 FROM pg_index WHERE indrelid = format('public.%I', t)::regclass
        AND indisunique AND NOT indisprimary AND indnkeyatts = 1 AND indkey[0] = id_att
    ) THEN
      RAISE EXCEPTION 'Índice único global inesperado em %. Revise antes de migrar.', t;
    END IF;
    EXECUTE format('SELECT coalesce(bool_or(id ~ ''^[0-9]+$'' AND length(id) > 18), false) FROM public.%I', t)
      INTO oversized;
    IF oversized THEN RAISE EXCEPTION 'ID numérico muito longo em %.', t; END IF;

    EXECUTE format('INSERT INTO kell_security.tenant_id_counters(tenant_id, table_name, next_value)
      SELECT tenant_id, %L, coalesce(max(CASE WHEN id ~ ''^[0-9]{1,18}$'' THEN id::bigint END), 0) + 1
      FROM public.%I GROUP BY tenant_id', t, t);
    EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', t, pk);
    EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I PRIMARY KEY (tenant_id, id)', t, pk);
  END LOOP;
END $migration$;

CREATE FUNCTION kell_security.reserve_id(p_tenant_id uuid, p_table text) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n bigint;
BEGIN
  IF p_table IS NULL OR NOT (p_table = ANY (ARRAY['cambios','clientes','configuracoes',
    'itens_estoque','itens_ordem','marcas','ordens_servico','servicos','transacoes','usuarios','veiculos']))
  THEN RAISE EXCEPTION 'Tabela inválida para numeração.'; END IF;
  INSERT INTO kell_security.tenant_id_counters AS c (tenant_id, table_name, next_value)
    VALUES (p_tenant_id, p_table, 2)
    ON CONFLICT (tenant_id, table_name) DO UPDATE SET next_value = c.next_value + 1
    RETURNING next_value - 1 INTO n;
  RETURN lpad(n::text, greatest(2, length(n::text)), '0');
END $$;

CREATE OR REPLACE FUNCTION kell_security.allocate_id(p_tenant_id uuid, p_table text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT kell_security.has_tenant_access(p_tenant_id) THEN
    RAISE EXCEPTION 'Acesso à oficina negado.' USING ERRCODE = '42501';
  END IF;
  RETURN kell_security.reserve_id(p_tenant_id, p_table);
END $$;

CREATE OR REPLACE FUNCTION kell_security.sync_legacy_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE n bigint;
BEGIN
  IF NEW.id ~ '^[0-9]{1,18}$' THEN
    INSERT INTO kell_security.tenant_id_counters(tenant_id, table_name, next_value)
      VALUES (NEW.tenant_id, TG_TABLE_NAME, 1) ON CONFLICT DO NOTHING;
    SELECT next_value INTO n FROM kell_security.tenant_id_counters
      WHERE tenant_id = NEW.tenant_id AND table_name = TG_TABLE_NAME FOR UPDATE;
    IF NEW.id::bigint > n THEN
      RAISE EXCEPTION 'Número fora da sequência da oficina em %.', TG_TABLE_NAME USING ERRCODE = '23514';
    END IF;
    UPDATE kell_security.tenant_id_counters SET next_value = greatest(next_value, NEW.id::bigint + 1)
      WHERE tenant_id = NEW.tenant_id AND table_name = TG_TABLE_NAME;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION kell_security.create_tenant(p_name text, p_admin uuid) RETURNS uuid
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
    VALUES (kell_security.reserve_id(new_id, 'configuracoes'), new_id, trim(p_name), p_admin);
  RETURN new_id;
END $$;

REVOKE ALL ON FUNCTION kell_security.reserve_id(uuid,text) FROM PUBLIC, anon, authenticated;
DROP FUNCTION kell_security.reserve_id(text);
DROP TABLE kell_security.id_counters;
NOTIFY pgrst, 'reload schema';
COMMIT;
