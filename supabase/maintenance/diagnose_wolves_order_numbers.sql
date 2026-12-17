-- Somente leitura. Execute no SQL Editor antes de tentar a correção novamente.
SELECT t.id AS tenant_id, t.name AS oficina,
       count(o.id) AS quantidade_os,
       array_agg(o.id ORDER BY o.id) FILTER (WHERE o.id IS NOT NULL) AS ids_os,
       c.next_value AS proxima_os,
       to_regclass('kell_security.order_number_repair_log') IS NOT NULL AS existe_log_correcao
FROM kell_security.tenants t
LEFT JOIN public.ordens_servico o ON o.tenant_id = t.id
LEFT JOIN kell_security.tenant_id_counters c
  ON c.tenant_id = t.id AND c.table_name = 'ordens_servico'
WHERE t.id = '4727ddfb-e089-44f1-a549-cb10ab7f775e'::uuid
GROUP BY t.id, t.name, c.next_value;
