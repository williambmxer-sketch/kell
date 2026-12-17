-- Somente leitura. Identifique a oficina nova antes de executar a correção.
SELECT t.id AS tenant_id, t.name AS oficina, count(o.id) AS quantidade_os,
       min(CASE WHEN o.id ~ '^[0-9]{1,18}$' THEN o.id::bigint END) AS primeira_os,
       max(CASE WHEN o.id ~ '^[0-9]{1,18}$' THEN o.id::bigint END) AS ultima_os,
       c.next_value AS proxima_os
FROM kell_security.tenants t
LEFT JOIN public.ordens_servico o ON o.tenant_id = t.id
LEFT JOIN kell_security.tenant_id_counters c
  ON c.tenant_id = t.id AND c.table_name = 'ordens_servico'
GROUP BY t.id, t.name, c.next_value
ORDER BY t.name, t.id;
