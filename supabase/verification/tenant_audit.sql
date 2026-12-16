-- Consultas somente de leitura para executar após a migração.
SELECT t.id, t.name, count(m.user_id) AS membros
FROM kell_security.tenants t LEFT JOIN kell_security.tenant_members m ON m.tenant_id = t.id
GROUP BY t.id, t.name ORDER BY t.name;

SELECT c.table_name, c.is_nullable, c.column_default
FROM information_schema.columns c
WHERE c.table_schema = 'public' AND c.column_name = 'tenant_id'
ORDER BY c.table_name;

SELECT schemaname, tablename, policyname, cmd, roles
FROM pg_policies
WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;

SELECT id, public FROM storage.buckets ORDER BY id;
SELECT bucket_id, count(*) AS arquivos FROM storage.objects GROUP BY bucket_id ORDER BY bucket_id;

-- Verifica se há referências externas que merecem teste antes de privatizar buckets.
SELECT 'order_documents' AS origem, count(*) AS referencias_externas
FROM public.order_documents WHERE url ~ '^https?://' AND url NOT LIKE '%/storage/v1/object/%'
UNION ALL
SELECT 'configuracoes', count(*) FROM public.configuracoes
WHERE logo_url ~ '^https?://' AND logo_url NOT LIKE '%/storage/v1/object/%'
UNION ALL
SELECT 'marcas', count(*) FROM public.marcas
WHERE logo_url ~ '^https?://' AND logo_url NOT LIKE '%/storage/v1/object/%';
