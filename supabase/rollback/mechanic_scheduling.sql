-- Remove somente a proteção criada por enforce_mechanic_scheduling.
-- Execute apenas se precisar reverter a aplicação para uma versão anterior.
BEGIN;
DROP TRIGGER IF EXISTS validate_mechanic_schedule ON public.ordens_servico;
DROP TRIGGER IF EXISTS validate_schedule_hours ON public.configuracoes;
DROP INDEX IF EXISTS public.ordens_servico_schedule_lookup;
DROP FUNCTION IF EXISTS kell_security.validate_mechanic_schedule();
DROP FUNCTION IF EXISTS kell_security.validate_schedule_hours();
DROP FUNCTION IF EXISTS kell_security.lock_schedule(uuid);
DROP FUNCTION IF EXISTS kell_security.schedule_segments(timestamptz, integer, jsonb, boolean);
COMMIT;
