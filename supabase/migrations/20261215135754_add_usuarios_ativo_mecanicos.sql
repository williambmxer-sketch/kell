-- Inativar um mecânico preserva as ordens vinculadas.
ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS ativo BOOLEAN NOT NULL DEFAULT TRUE;
