-- Somente os ícones derivados para instalação são públicos.
-- A logo original e os demais arquivos permanecem nos buckets privados.
BEGIN;

DO $guard$
BEGIN
  IF to_regprocedure('kell_security.has_tenant_access(uuid)') IS NULL THEN
    RAISE EXCEPTION 'Aplique primeiro a migração de oficinas.';
  END IF;
  IF EXISTS (SELECT 1 FROM storage.buckets WHERE id = 'pwa-icons') THEN
    RAISE EXCEPTION 'O bucket pwa-icons já existe. Confira sua configuração antes de continuar.';
  END IF;
END $guard$;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pwa-icons', 'pwa-icons', true, 2097152, ARRAY['image/png']);

-- O caminho contém a oficina, a versão da logo e o tamanho do ícone.
-- A leitura pública do arquivo é necessária para a instalação pelo navegador.
CREATE POLICY tenant_pwa_icons_write ON storage.objects FOR ALL TO authenticated
  USING (
    bucket_id = 'pwa-icons' AND CASE
      WHEN name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}/icon-(192|512)\.png$'
      THEN kell_security.has_tenant_access(split_part(name, '/', 1)::uuid)
      ELSE false END
  )
  WITH CHECK (
    bucket_id = 'pwa-icons' AND CASE
      WHEN name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{64}/icon-(192|512)\.png$'
      THEN kell_security.has_tenant_access(split_part(name, '/', 1)::uuid)
      ELSE false END
  );

COMMIT;
