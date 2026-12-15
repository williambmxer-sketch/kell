-- Mantém os clientes e seus vínculos ao inativar um cadastro.
ALTER TABLE public.clientes
  ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;
