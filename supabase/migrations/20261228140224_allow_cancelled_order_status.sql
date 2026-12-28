-- Amplia a restrição existente sem alterar os demais status aceitos.
BEGIN;
SET LOCAL lock_timeout = '10s';
LOCK TABLE public.ordens_servico IN ACCESS EXCLUSIVE MODE;

DO $migration$
DECLARE
  old_expression text;
  was_validated boolean;
  status_attribute smallint;
BEGIN
  SELECT attnum INTO status_attribute FROM pg_attribute
    WHERE attrelid = 'public.ordens_servico'::regclass AND attname = 'status' AND NOT attisdropped;
  SELECT pg_get_expr(c.conbin, c.conrelid), c.convalidated
    INTO old_expression, was_validated
    FROM pg_constraint c
    WHERE c.conrelid = 'public.ordens_servico'::regclass
      AND c.conname = 'ordens_servico_status_check' AND c.contype = 'c'
      AND c.conkey = ARRAY[status_attribute]::smallint[];
  IF old_expression IS NULL THEN
    RAISE EXCEPTION 'Restrição de status esperada não encontrada. Verifique o esquema antes de continuar.';
  END IF;
  ALTER TABLE public.ordens_servico DROP CONSTRAINT ordens_servico_status_check;
  EXECUTE format('ALTER TABLE public.ordens_servico ADD CONSTRAINT ordens_servico_status_check CHECK ((%s) OR status = %L)%s',
    old_expression, 'CANCELLED', CASE WHEN was_validated THEN '' ELSE ' NOT VALID' END);
END $migration$;

NOTIFY pgrst, 'reload schema';
COMMIT;
