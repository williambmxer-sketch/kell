-- Reparo pontual executado no SQL Editor. Recusa repetir se o estado mudou.
DO $repair$
DECLARE
 target uuid := '4727ddfb-e089-44f1-a549-cb10ab7f775e';
 r record; fks jsonb; src regclass; ta smallint; ia smallint;
BEGIN
 PERFORM set_config('lock_timeout','10s',true);
 IF NOT EXISTS (SELECT 1 FROM kell_security.tenants WHERE id=target AND lower(trim(name))='wolves') THEN RAISE EXCEPTION 'Oficina inválida'; END IF;
 LOCK TABLE public.clientes IN ACCESS EXCLUSIVE MODE;
 IF (SELECT count(*) FROM public.clientes WHERE tenant_id=target) <> 1 OR NOT EXISTS (SELECT 1 FROM public.clientes WHERE tenant_id=target AND id='124') THEN RAISE EXCEPTION 'Estado mudou. Nenhuma alteração feita.'; END IF;
 SELECT attnum INTO STRICT ta FROM pg_attribute WHERE attrelid='public.clientes'::regclass AND attname='tenant_id';
 SELECT attnum INTO STRICT ia FROM pg_attribute WHERE attrelid='public.clientes'::regclass AND attname='id';
 IF EXISTS (SELECT 1 FROM pg_constraint c WHERE c.contype='f' AND c.confrelid='public.clientes'::regclass AND (c.confkey <> ARRAY[ta,ia]::smallint[] OR cardinality(c.conkey)<>2 OR NOT c.convalidated OR c.conrelid=c.confrelid OR (SELECT relnamespace FROM pg_class WHERE oid=c.conrelid)<>'public'::regnamespace OR NOT EXISTS (SELECT 1 FROM pg_attribute a WHERE a.attrelid=c.conrelid AND a.attnum=c.conkey[1] AND a.attname='tenant_id'))) THEN RAISE EXCEPTION 'Vínculo inesperado. Nenhuma alteração feita.'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('oid',c.conrelid,'col',a.attname,'name',c.conname,'def',c.condeferrable,'deferred',c.condeferred)), '[]'::jsonb) INTO fks FROM pg_constraint c JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attnum=c.conkey[2] WHERE c.contype='f' AND c.confrelid='public.clientes'::regclass;
 FOR r IN SELECT DISTINCT (value->>'oid')::oid AS oid FROM jsonb_array_elements(fks) ORDER BY oid LOOP EXECUTE format('LOCK TABLE %s IN ACCESS EXCLUSIVE MODE',r.oid::regclass); END LOOP;
 IF EXISTS (SELECT 1 FROM pg_trigger WHERE NOT tgisinternal AND tgenabled<>'O' AND (tgrelid='public.clientes'::regclass OR tgrelid IN (SELECT (value->>'oid')::oid FROM jsonb_array_elements(fks)))) THEN RAISE EXCEPTION 'Gatilhos especiais encontrados'; END IF;
 PERFORM 1 FROM kell_security.tenant_id_counters WHERE tenant_id=target AND table_name='clientes' FOR UPDATE;
 IF EXISTS (SELECT 1 FROM kell_security.tenant_id_reservations WHERE tenant_id=target AND table_name='clientes' AND created_at>=now()-interval '15 minutes') THEN RAISE EXCEPTION 'Há reservas pendentes. Aguarde 15 minutos sem uso.'; END IF;
 CREATE TABLE IF NOT EXISTS kell_security.client_number_repair_backup (tenant_id uuid NOT NULL, table_name text NOT NULL, record_id text NOT NULL, record_data jsonb NOT NULL, saved_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(tenant_id,table_name,record_id));
 ALTER TABLE kell_security.client_number_repair_backup ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON kell_security.client_number_repair_backup FROM PUBLIC,anon,authenticated;
 INSERT INTO kell_security.client_number_repair_backup(tenant_id,table_name,record_id,record_data) SELECT target,'clientes',id,to_jsonb(c) FROM public.clientes c WHERE tenant_id=target AND id='124';
 FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
  src := (r.fk->>'oid')::oid::regclass;
  EXECUTE format('INSERT INTO kell_security.client_number_repair_backup(tenant_id,table_name,record_id,record_data) SELECT $1,%L,s.id,to_jsonb(s) FROM %s s WHERE s.tenant_id=$1 AND s.%I=''124''',src::text,src,r.fk->>'col') USING target;
  EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I DEFERRABLE INITIALLY DEFERRED',src,r.fk->>'name');
 END LOOP;
 FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
  src := (r.fk->>'oid')::oid::regclass;
  EXECUTE format('UPDATE %s SET %I=''01'' WHERE tenant_id=$1 AND %I=''124''',src,r.fk->>'col',r.fk->>'col') USING target;
 END LOOP;
 UPDATE public.clientes SET id='01' WHERE tenant_id=target AND id='124';
 SET CONSTRAINTS ALL IMMEDIATE;
 FOR r IN SELECT value AS fk FROM jsonb_array_elements(fks) LOOP
  EXECUTE format('ALTER TABLE %s ALTER CONSTRAINT %I %s',(r.fk->>'oid')::oid::regclass,r.fk->>'name',CASE WHEN NOT (r.fk->>'def')::boolean THEN 'NOT DEFERRABLE' WHEN (r.fk->>'deferred')::boolean THEN 'DEFERRABLE INITIALLY DEFERRED' ELSE 'DEFERRABLE INITIALLY IMMEDIATE' END);
 END LOOP;
 INSERT INTO kell_security.tenant_id_counters(tenant_id,table_name,next_value) VALUES(target,'clientes',2) ON CONFLICT(tenant_id,table_name) DO UPDATE SET next_value=2;
 CREATE TABLE IF NOT EXISTS kell_security.client_number_repair_log (tenant_id uuid NOT NULL REFERENCES kell_security.tenants(id),old_id text NOT NULL,new_id text NOT NULL,repaired_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(tenant_id,old_id));
 ALTER TABLE kell_security.client_number_repair_log ENABLE ROW LEVEL SECURITY;
 REVOKE ALL ON kell_security.client_number_repair_log FROM PUBLIC,anon,authenticated;
 INSERT INTO kell_security.client_number_repair_log(tenant_id,old_id,new_id) VALUES(target,'124','01');
END $repair$;
