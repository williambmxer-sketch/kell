-- Cada número emitido precisa pertencer à oficina e à tabela do registro.
BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE TABLE IF NOT EXISTS kell_security.tenant_id_reservations (
  tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),
  table_name text NOT NULL,
  id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (tenant_id, table_name, id)
);
ALTER TABLE kell_security.tenant_id_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON kell_security.tenant_id_reservations FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION kell_security.reserve_id(p_tenant_id uuid, p_table text) RETURNS text
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE n bigint; result text;
BEGIN
  IF p_table IS NULL OR NOT (p_table = ANY (ARRAY['cambios','clientes','configuracoes',
    'itens_estoque','itens_ordem','marcas','ordens_servico','servicos','transacoes','usuarios','veiculos']))
  THEN RAISE EXCEPTION 'Tabela inválida para numeração.'; END IF;
  DELETE FROM kell_security.tenant_id_reservations WHERE tenant_id = p_tenant_id
    AND table_name = p_table AND created_at < now() - interval '15 minutes';
  INSERT INTO kell_security.tenant_id_counters AS c (tenant_id, table_name, next_value)
    VALUES (p_tenant_id, p_table, 2)
    ON CONFLICT (tenant_id, table_name) DO UPDATE SET next_value = c.next_value + 1
    RETURNING next_value - 1 INTO n;
  result := lpad(n::text, greatest(2, length(n::text)), '0');
  INSERT INTO kell_security.tenant_id_reservations(tenant_id, table_name, id)
    VALUES (p_tenant_id, p_table, result);
  RETURN result;
END $$;
REVOKE ALL ON FUNCTION kell_security.reserve_id(uuid,text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION kell_security.validate_tenant_record_id() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.tenant_id IS NULL THEN
    RAISE EXCEPTION 'Oficina obrigatória.' USING ERRCODE = '23502';
  END IF;
  IF NEW.id IS NULL OR NEW.id = '' THEN
    NEW.id := kell_security.reserve_id(NEW.tenant_id, TG_TABLE_NAME);
  END IF;
  DELETE FROM kell_security.tenant_id_reservations
    WHERE tenant_id = NEW.tenant_id AND table_name = TG_TABLE_NAME AND id = NEW.id
      AND created_at >= now() - interval '15 minutes';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Número não reservado para esta oficina em %.', TG_TABLE_NAME
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION kell_security.validate_tenant_record_id() FROM PUBLIC, anon, authenticated;

DO $guards$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['cambios','clientes','configuracoes','itens_estoque','itens_ordem',
      'marcas','ordens_servico','servicos','transacoes','usuarios','veiculos'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS validate_tenant_record_id ON public.%I', t);
    EXECUTE format('CREATE TRIGGER validate_tenant_record_id BEFORE INSERT ON public.%I FOR EACH ROW EXECUTE FUNCTION kell_security.validate_tenant_record_id()', t);
  END LOOP;
END $guards$;
NOTIFY pgrst, 'reload schema';
COMMIT;
