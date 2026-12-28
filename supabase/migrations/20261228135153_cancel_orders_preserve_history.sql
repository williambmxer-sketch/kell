-- Cancelamento preserva a OS e seus vínculos. O estorno financeiro é explícito.
BEGIN;
SET LOCAL lock_timeout = '10s';

CREATE FUNCTION kell_security.guard_order_cancellation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE previous_schedule timestamptz;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Ordens de serviço não podem ser excluídas. Use o cancelamento.' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Uma OS cancelada não pode ser alterada.' USING ERRCODE = '23514';
  END IF;
  IF OLD.status = 'FINISHED' AND NEW.status IS DISTINCT FROM OLD.status
    AND EXISTS (SELECT 1 FROM public.transacoes t WHERE t.tenant_id = OLD.tenant_id AND t.id_ordem = OLD.id) THEN
    RAISE EXCEPTION 'Estorne o financeiro vinculado antes de alterar a OS finalizada.' USING ERRCODE = '23514';
  END IF;
  IF NEW.status = 'CANCELLED' THEN
    IF EXISTS (SELECT 1 FROM public.transacoes t WHERE t.tenant_id = OLD.tenant_id AND t.id_ordem = OLD.id) THEN
      RAISE EXCEPTION 'Estorne o financeiro vinculado antes de cancelar a OS.' USING ERRCODE = '23514';
    END IF;
    previous_schedule := OLD.data_agendamento;
    IF previous_schedule >= (date_trunc('day', now() AT TIME ZONE 'America/Sao_Paulo') AT TIME ZONE 'America/Sao_Paulo') THEN
      NEW.data_agendamento := NULL;
      NEW.id_mecanico := NULL;
    END IF;
    NEW.atualizado_em := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER guard_order_cancellation BEFORE UPDATE OR DELETE ON public.ordens_servico
FOR EACH ROW EXECUTE FUNCTION kell_security.guard_order_cancellation();

CREATE FUNCTION kell_security.log_order_cancellation() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF NEW.status = 'CANCELLED' AND OLD.status IS DISTINCT FROM NEW.status THEN
    INSERT INTO public.historico_ordem(id, tenant_id, id_ordem, acao, diff, data_hora, id_usuario)
    VALUES (gen_random_uuid()::text, NEW.tenant_id, NEW.id, 'CANCELAMENTO',
      CASE WHEN OLD.data_agendamento IS NOT NULL AND NEW.data_agendamento IS NULL
        THEN 'OS cancelada. Agendamento liberado: ' || OLD.data_agendamento::text
        ELSE 'OS cancelada. Histórico preservado.' END, now(), auth.uid()::text);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER log_order_cancellation AFTER UPDATE OF status ON public.ordens_servico
FOR EACH ROW EXECUTE FUNCTION kell_security.log_order_cancellation();

-- Serializa lançamentos vinculados com cancelamentos e estornos.
CREATE FUNCTION kell_security.guard_order_transaction() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE order_status text;
BEGIN
  IF NEW.id_ordem IS NULL THEN RETURN NEW; END IF;
  SELECT status INTO order_status FROM public.ordens_servico
    WHERE tenant_id = NEW.tenant_id AND id = NEW.id_ordem FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'OS vinculada não encontrada nesta oficina.' USING ERRCODE = '23503';
  END IF;
  IF order_status = 'CANCELLED' THEN
    RAISE EXCEPTION 'Não é permitido lançar financeiro em uma OS cancelada.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER guard_order_transaction BEFORE INSERT OR UPDATE OF tenant_id, id_ordem ON public.transacoes
FOR EACH ROW EXECUTE FUNCTION kell_security.guard_order_transaction();

CREATE FUNCTION public.cancel_workshop_order(p_tenant_id uuid, p_order_id text) RETURNS jsonb
LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE result public.ordens_servico%ROWTYPE;
BEGIN
  IF NOT kell_security.has_tenant_access(p_tenant_id) THEN
    RAISE EXCEPTION 'Oficina sem acesso.' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO result FROM public.ordens_servico WHERE tenant_id = p_tenant_id AND id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'OS não encontrada.' USING ERRCODE = 'P0002'; END IF;
  IF result.status <> 'CANCELLED' THEN
    UPDATE public.ordens_servico SET status = 'CANCELLED'
      WHERE tenant_id = p_tenant_id AND id = p_order_id RETURNING * INTO result;
  END IF;
  RETURN jsonb_build_object('scheduledDate', result.data_agendamento, 'mechanicId', result.id_mecanico,
    'updatedAt', result.atualizado_em);
END $$;

CREATE FUNCTION public.reverse_order_finance(p_tenant_id uuid, p_order_id text) RETURNS integer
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
    VALUES (gen_random_uuid()::text, p_tenant_id, p_order_id, 'FINANCEIRO',
      'Estorno financeiro: removidos ' || removed_count || ' lançamento(s), valor registrado R$ ' || removed_total, now(), auth.uid()::text);
  RETURN removed_count;
END $$;

REVOKE ALL ON FUNCTION public.cancel_workshop_order(uuid,text), public.reverse_order_finance(uuid,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_workshop_order(uuid,text), public.reverse_order_finance(uuid,text) TO authenticated;
REVOKE ALL ON FUNCTION kell_security.guard_order_cancellation(), kell_security.log_order_cancellation(),
  kell_security.guard_order_transaction() FROM PUBLIC, anon, authenticated;
NOTIFY pgrst, 'reload schema';
COMMIT;
