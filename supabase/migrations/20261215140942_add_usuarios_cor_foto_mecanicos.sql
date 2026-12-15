-- Aparência dos mecânicos na Agenda.
ALTER TABLE public.usuarios
  ADD COLUMN IF NOT EXISTS cor_agenda TEXT NOT NULL DEFAULT '#0F172A',
  ADD COLUMN IF NOT EXISTS foto_path TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'usuarios_cor_agenda_hex'
      AND conrelid = 'public.usuarios'::regclass
  ) THEN
    ALTER TABLE public.usuarios ADD CONSTRAINT usuarios_cor_agenda_hex
      CHECK (cor_agenda ~ '^#[0-9A-Fa-f]{6}$');
  END IF;
END $$;
