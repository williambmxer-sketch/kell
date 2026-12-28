-- UUID nativo funciona tanto com colunas UUID quanto com colunas textuais.
BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE OR REPLACE FUNCTION kell_security.log_order_cancellation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.historico_ordem(id, tenant_id, id_ordem, acao, diff, data_hora, id_usuario)
    VALUES (gen_random_uuid(), NEW.tenant_id, NEW.id, 'CANCELAMENTO',
      CASE WHEN OLD.data_agendamento IS NOT NULL AND NEW.data_agendamento IS NULL
        THEN 'OS cancelada. Agendamento liberado: ' || OLD.data_agendamento::text
        ELSE 'OS cancelada. Histórico preservado.' END, now(), auth.uid());
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.reverse_order_finance(p_tenant_id uuid, p_order_id text) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE order_status text; removed_count integer; removed_total numeric;
BEGIN
  IF NOT kell_security.has_tenant_access(p_tenant_id) THEN
    RAISE EXCEPTION 'Oficina sem acesso.' USING ERRCODE = '42501';
  END IF;
  SELECT status INTO order_status FROM public.ordens_servico
    WHERE tenant_id = p_tenant_id AND id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'OS não encontrada.' USING ERRCODE = 'P0002'; END IF;
  SELECT count(*), coalesce(sum(valor), 0) INTO removed_count, removed_total
    FROM public.transacoes WHERE tenant_id = p_tenant_id AND id_ordem = p_order_id;
  IF removed_count = 0 THEN RETURN 0; END IF;
  DELETE FROM public.transacoes WHERE tenant_id = p_tenant_id AND id_ordem = p_order_id;
  INSERT INTO public.historico_ordem(id, tenant_id, id_ordem, acao, diff, data_hora, id_usuario)
    VALUES (gen_random_uuid(), p_tenant_id, p_order_id, 'FINANCEIRO',
      'Estorno financeiro: removidos ' || removed_count || ' lançamento(s), valor registrado R$ ' || removed_total, now(), auth.uid());
  RETURN removed_count;
END $$;

NOTIFY pgrst, 'reload schema';
COMMIT;
