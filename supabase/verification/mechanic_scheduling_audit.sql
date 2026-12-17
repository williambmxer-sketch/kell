-- Execute no SQL Editor após a migração, com o papel postgres.
-- Consulta os agendamentos ativos de todas as oficinas. Não altera dados permanentes.
BEGIN;
CREATE FUNCTION pg_temp.inspect_schedule(p_start timestamptz, p_minutes integer, p_hours jsonb)
RETURNS TABLE (spans tstzrange[], problem text)
LANGUAGE plpgsql AS $$
BEGIN
  RETURN QUERY SELECT array_agg(s.span), null::text
    FROM kell_security.schedule_segments(p_start, p_minutes, p_hours, true) s;
EXCEPTION WHEN OTHERS THEN
  RETURN QUERY SELECT null::tstzrange[], SQLERRM::text;
END $$;

WITH checked AS MATERIALIZED (
  SELECT o.tenant_id, o.id, o.id_mecanico, o.data_agendamento,
    CASE WHEN o.id_mecanico IS NULL THEN 'Mecânico ausente'
      WHEN u.id IS NULL OR u.papel IS DISTINCT FROM 'MECHANIC' OR u.ativo IS FALSE THEN 'Mecânico inválido ou inativo'
      WHEN o.data_agendamento IS NULL THEN 'Data ausente'
      ELSE s.problem END AS problem,
    s.spans
  FROM public.ordens_servico o
  LEFT JOIN public.configuracoes c ON c.tenant_id = o.tenant_id
  LEFT JOIN public.usuarios u ON u.tenant_id = o.tenant_id AND u.id = o.id_mecanico
  LEFT JOIN LATERAL pg_temp.inspect_schedule(o.data_agendamento, o.duracao_estimada, c.horario_funcionamento) s
    ON o.data_agendamento IS NOT NULL
  WHERE o.status IN ('SCHEDULED','EXECUTION')
), findings AS (
  SELECT tenant_id, id AS os, null::text AS outra_os, id_mecanico, problem AS problema
  FROM checked WHERE problem IS NOT NULL
  UNION ALL
  SELECT a.tenant_id, a.id, b.id, a.id_mecanico, 'Sobreposição de horários'
  FROM checked a JOIN checked b ON a.tenant_id = b.tenant_id
    AND a.id_mecanico = b.id_mecanico AND a.id < b.id
  WHERE EXISTS (SELECT 1 FROM unnest(a.spans) x CROSS JOIN unnest(b.spans) y WHERE x && y)
)
SELECT * FROM findings ORDER BY tenant_id, os, outra_os;
ROLLBACK;
