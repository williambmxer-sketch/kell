-- Script legado. Fornecedores são separados por oficina.
-- Uma tabela antiga sem tenant_id exige atribuição revisada dos dados existentes.
BEGIN;
DO $$
BEGIN
  IF to_regclass('public.suppliers') IS NOT NULL THEN
    RAISE EXCEPTION 'suppliers já existe. Audite a propriedade dos registros antes de migrar.';
  END IF;
END $$;
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),
  user_id uuid DEFAULT auth.uid(),
  name text NOT NULL,
  contact_name text, email text, phone text, cnpj text, address text,
  active boolean DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX suppliers_tenant_idx ON public.suppliers(tenant_id);
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_members_access ON public.suppliers FOR ALL TO authenticated
  USING (kell_security.has_tenant_access(tenant_id)) WITH CHECK (kell_security.has_tenant_access(tenant_id));
CREATE TRIGGER prevent_tenant_change BEFORE UPDATE OF tenant_id ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION kell_security.prevent_tenant_change();
COMMIT;
