-- Somente leitura. Números altos podem ser legítimos após exclusões.
-- Compare primeiro_id e quantidade antes de decidir qualquer reparo.
WITH records AS (
  SELECT 'clientes' AS tabela, tenant_id, id FROM public.clientes UNION ALL
  SELECT 'veiculos', tenant_id, id FROM public.veiculos UNION ALL
  SELECT 'ordens_servico', tenant_id, id FROM public.ordens_servico UNION ALL
  SELECT 'itens_ordem', tenant_id, id FROM public.itens_ordem UNION ALL
  SELECT 'itens_estoque', tenant_id, id FROM public.itens_estoque UNION ALL
  SELECT 'cambios', tenant_id, id FROM public.cambios UNION ALL
  SELECT 'marcas', tenant_id, id FROM public.marcas UNION ALL
  SELECT 'servicos', tenant_id, id FROM public.servicos UNION ALL
  SELECT 'transacoes', tenant_id, id FROM public.transacoes UNION ALL
  SELECT 'usuarios', tenant_id, id FROM public.usuarios UNION ALL
  SELECT 'configuracoes', tenant_id, id FROM public.configuracoes
), summary AS (
  SELECT tenant_id, tabela, count(*) AS quantidade,
    min(CASE WHEN id ~ '^[0-9]{1,18}$' THEN id::bigint END) AS primeiro_id,
    max(CASE WHEN id ~ '^[0-9]{1,18}$' THEN id::bigint END) AS ultimo_id,
    count(*) FILTER (WHERE id !~ '^[0-9]{1,18}$') AS ids_nao_numericos
  FROM records GROUP BY tenant_id, tabela
)
SELECT t.id AS tenant_id, t.name AS oficina, s.tabela, coalesce(s.quantidade,0) AS quantidade,
  s.primeiro_id, s.ultimo_id, coalesce(s.ids_nao_numericos,0) AS ids_nao_numericos,
  c.next_value AS proximo_id,
  CASE WHEN s.ultimo_id IS NOT NULL AND (c.next_value IS NULL OR c.next_value <= s.ultimo_id)
    THEN 'REVISAR CONTADOR' ELSE 'OK' END AS contador
FROM kell_security.tenants t
CROSS JOIN (VALUES ('clientes'),('veiculos'),('ordens_servico'),('itens_ordem'),('itens_estoque'),
  ('cambios'),('marcas'),('servicos'),('transacoes'),('usuarios'),('configuracoes')) AS names(tabela)
LEFT JOIN summary s ON s.tenant_id = t.id AND s.tabela = names.tabela
LEFT JOIN kell_security.tenant_id_counters c ON c.tenant_id = t.id AND c.table_name = names.tabela
ORDER BY t.name, names.tabela;
