-- Somente leitura. Execute como postgres no SQL Editor.
-- 1. Tabelas públicas sem RLS ou sem tenant_id, exceto catálogos fiscais globais.
SELECT c.relname AS tabela, c.relrowsecurity AS rls,
  EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped) AS tem_tenant
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE n.nspname = 'public' AND c.relkind IN ('r','p')
  AND (NOT c.relrowsecurity OR (c.relname NOT IN ('fiscal_ncm','fiscal_operations') AND NOT EXISTS
    (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.oid AND a.attname = 'tenant_id' AND NOT a.attisdropped)))
ORDER BY c.relname;

-- 2. FKs entre tabelas de oficina que não incluem tenant_id em ambos os lados.
SELECT c.conrelid::regclass AS origem, c.confrelid::regclass AS destino, c.conname, pg_get_constraintdef(c.oid) AS vinculo
FROM pg_constraint c
WHERE c.contype = 'f' AND c.connamespace = 'public'::regnamespace
  AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.conrelid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
  AND EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid = c.confrelid AND a.attname = 'tenant_id' AND NOT a.attisdropped)
  AND NOT EXISTS (SELECT 1 FROM generate_subscripts(c.conkey, 1) i
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[i]
    JOIN pg_attribute b ON b.attrelid = c.confrelid AND b.attnum = c.confkey[i]
    WHERE a.attname = 'tenant_id' AND b.attname = 'tenant_id')
ORDER BY c.conrelid::regclass::text, c.conname;

-- 3. Políticas para revisão, inclusive políticas permissivas adicionais.
SELECT schemaname, tablename, policyname, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')
ORDER BY schemaname, tablename, policyname;
