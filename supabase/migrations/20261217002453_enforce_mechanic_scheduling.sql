-- Reservas por mecânico, incluindo continuações no expediente seguinte.
-- Requer a migração tenant_workspaces. Não altera os registros existentes.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '120s';

DO $preflight$
BEGIN
  IF to_regclass('kell_security.tenant_members') IS NULL
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'ordens_servico' AND column_name = 'tenant_id') THEN
    RAISE EXCEPTION 'Aplique tenant_workspaces antes desta migração.';
  END IF;
END $preflight$;

-- O horário da oficina é o de São Paulo. Cada intervalo é semiaberto [início, fim).
CREATE FUNCTION kell_security.schedule_segments(
  p_start timestamptz, p_minutes integer, p_hours jsonb, p_strict boolean DEFAULT true
) RETURNS TABLE (span tstzrange)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  zone_name constant text := 'America/Sao_Paulo';
  day_date date;
  local_start timestamp;
  day_open timestamp;
  day_close timestamp;
  cfg jsonb;
  day_key text;
  remaining integer := coalesce(nullif(p_minutes, 0), 60);
  used integer;
  i integer;
  hours jsonb := coalesce(p_hours, '{}'::jsonb);
BEGIN
  IF p_start IS NULL OR remaining < 1 OR remaining > 525600 THEN
    RAISE EXCEPTION 'Data ou duração de agendamento inválida.' USING ERRCODE = '22023';
  END IF;
  IF jsonb_typeof(hours) = 'string' THEN
    hours := (hours #>> '{}')::jsonb;
  END IF;
  local_start := p_start AT TIME ZONE zone_name;
  day_date := local_start::date;
  FOR i IN 1..370 LOOP
    day_key := (ARRAY['domingo','segunda','terca','quarta','quinta','sexta','sabado'])[extract(dow FROM day_date)::integer + 1];
    cfg := hours -> day_key;
    IF coalesce((cfg ->> 'ativo')::boolean, true) THEN
      day_open := day_date + coalesce(nullif(cfg ->> 'inicio', '')::time, time '08:00');
      day_close := day_date + coalesce(nullif(cfg ->> 'fim', '')::time, time '18:00');
      IF day_close <= day_open THEN
        RAISE EXCEPTION 'Expediente inválido para %.', day_key USING ERRCODE = '22023';
      END IF;
      IF i = 1 AND p_strict AND (local_start < day_open OR local_start >= day_close) THEN
        RAISE EXCEPTION 'Início fora do expediente da oficina.' USING ERRCODE = '22023';
      END IF;
      IF i > 1 OR local_start < day_open THEN local_start := day_open; END IF;
      IF local_start < day_close THEN
        used := least(remaining, floor(extract(epoch FROM (day_close - local_start)) / 60)::integer);
        IF used > 0 THEN
          span := tstzrange(local_start AT TIME ZONE zone_name,
            (local_start + make_interval(mins => used)) AT TIME ZONE zone_name, '[)');
          RETURN NEXT;
          remaining := remaining - used;
          IF remaining = 0 THEN RETURN; END IF;
        END IF;
      END IF;
    ELSIF i = 1 AND p_strict THEN
      RAISE EXCEPTION 'Oficina fechada na data selecionada.' USING ERRCODE = '22023';
    END IF;
    day_date := day_date + 1;
  END LOOP;
  RAISE EXCEPTION 'Não há expediente suficiente no período de 370 dias.' USING ERRCODE = '22023';
END $$;

-- Uma trava por oficina serializa reservas e alterações de expediente.
CREATE FUNCTION kell_security.lock_schedule(p_tenant uuid) RETURNS void
LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT pg_advisory_xact_lock(hashtextextended(p_tenant::text, 481516));
$$;

CREATE FUNCTION kell_security.validate_mechanic_schedule() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  hours jsonb;
  conflict_id text;
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.tenant_id IS NOT DISTINCT FROM OLD.tenant_id
    AND NEW.id_mecanico IS NOT DISTINCT FROM OLD.id_mecanico
    AND NEW.data_agendamento IS NOT DISTINCT FROM OLD.data_agendamento
    AND NEW.duracao_estimada IS NOT DISTINCT FROM OLD.duracao_estimada
    AND NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW;
  END IF;
  PERFORM kell_security.lock_schedule(NEW.tenant_id);
  IF NEW.status NOT IN ('SCHEDULED','EXECUTION') THEN RETURN NEW; END IF;
  IF NEW.id_mecanico IS NULL OR NEW.data_agendamento IS NULL THEN
    RAISE EXCEPTION 'Selecione mecânico e horário para agendar.' USING ERRCODE = '22023';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.usuarios u WHERE u.tenant_id = NEW.tenant_id
    AND u.id = NEW.id_mecanico AND u.papel = 'MECHANIC' AND coalesce(u.ativo, true)) THEN
    RAISE EXCEPTION 'Selecione um mecânico ativo desta oficina.' USING ERRCODE = '22023';
  END IF;
  SELECT horario_funcionamento INTO hours FROM public.configuracoes WHERE tenant_id = NEW.tenant_id;
  -- Valida inclusive o início e a duração, mesmo quando a agenda está vazia.
  PERFORM * FROM kell_security.schedule_segments(NEW.data_agendamento, NEW.duracao_estimada, hours, true);
  SELECT o.id::text INTO conflict_id
  FROM public.ordens_servico o
  CROSS JOIN LATERAL kell_security.schedule_segments(o.data_agendamento, o.duracao_estimada, hours, false) existing
  CROSS JOIN LATERAL kell_security.schedule_segments(NEW.data_agendamento, NEW.duracao_estimada, hours, true) proposed
  WHERE o.tenant_id = NEW.tenant_id AND o.id_mecanico = NEW.id_mecanico
    AND o.id IS DISTINCT FROM NEW.id AND o.status IN ('SCHEDULED','EXECUTION')
    AND o.data_agendamento IS NOT NULL AND existing.span && proposed.span
  LIMIT 1;
  IF conflict_id IS NOT NULL THEN
    RAISE EXCEPTION 'Horário ocupado pela OS #%. Escolha outro horário.', conflict_id USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER validate_mechanic_schedule
BEFORE INSERT OR UPDATE OF tenant_id, id_mecanico, data_agendamento, duracao_estimada, status
ON public.ordens_servico FOR EACH ROW EXECUTE FUNCTION kell_security.validate_mechanic_schedule();

-- Mudanças no expediente também podem deslocar continuações existentes.
CREATE FUNCTION kell_security.validate_schedule_hours() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE conflict_id text; other_id text; r record;
BEGIN
  IF NEW.horario_funcionamento IS NOT DISTINCT FROM OLD.horario_funcionamento THEN RETURN NEW; END IF;
  PERFORM kell_security.lock_schedule(NEW.tenant_id);
  FOR r IN SELECT * FROM public.ordens_servico
    WHERE tenant_id = NEW.tenant_id AND status IN ('SCHEDULED','EXECUTION')
      AND id_mecanico IS NOT NULL AND data_agendamento IS NOT NULL LOOP
    PERFORM * FROM kell_security.schedule_segments(r.data_agendamento, r.duracao_estimada, NEW.horario_funcionamento, true);
  END LOOP;
  SELECT a.id::text, b.id::text INTO conflict_id, other_id
  FROM public.ordens_servico a JOIN public.ordens_servico b
    ON a.tenant_id = b.tenant_id AND a.id_mecanico = b.id_mecanico AND a.id::text < b.id::text
  CROSS JOIN LATERAL kell_security.schedule_segments(a.data_agendamento, a.duracao_estimada, NEW.horario_funcionamento, true) sa
  CROSS JOIN LATERAL kell_security.schedule_segments(b.data_agendamento, b.duracao_estimada, NEW.horario_funcionamento, true) sb
  WHERE a.tenant_id = NEW.tenant_id AND a.status IN ('SCHEDULED','EXECUTION')
    AND b.status IN ('SCHEDULED','EXECUTION') AND a.data_agendamento IS NOT NULL
    AND b.data_agendamento IS NOT NULL AND sa.span && sb.span LIMIT 1;
  IF conflict_id IS NOT NULL THEN
    RAISE EXCEPTION 'Expediente gera conflito entre OS #% e #%.', conflict_id, other_id USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER validate_schedule_hours BEFORE UPDATE OF horario_funcionamento ON public.configuracoes
FOR EACH ROW EXECUTE FUNCTION kell_security.validate_schedule_hours();

CREATE INDEX ordens_servico_schedule_lookup ON public.ordens_servico(tenant_id, id_mecanico)
  WHERE status IN ('SCHEDULED','EXECUTION') AND data_agendamento IS NOT NULL;

REVOKE ALL ON FUNCTION kell_security.schedule_segments(timestamptz,integer,jsonb,boolean),
  kell_security.lock_schedule(uuid), kell_security.validate_mechanic_schedule(),
  kell_security.validate_schedule_hours() FROM PUBLIC, anon, authenticated;
COMMIT;
