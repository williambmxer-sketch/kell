import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile(new URL('../supabase/migrations/20261215205416_tenant_workspaces.sql', import.meta.url), 'utf8');
const rollback = await readFile(new URL('../supabase/rollback/tenant_workspaces.sql', import.meta.url), 'utf8');
const registration = await readFile(new URL('../supabase/migrations/20261217010902_self_service_tenant_registration.sql', import.meta.url), 'utf8');
const personalDocuments = await readFile(new URL('../supabase/migrations/20261217011804_allow_personal_workshop_documents.sql', import.meta.url), 'utf8');
const scopedNumbers = await readFile(new URL('../supabase/migrations/20261217115526_tenant_scoped_record_numbers.sql', import.meta.url), 'utf8');
const reservations = await readFile(new URL('../supabase/migrations/20261217202854_enforce_tenant_record_reservations.sql', import.meta.url), 'utf8');
const repairClients = await readFile(new URL('../supabase/maintenance/repair_wolves_client_numbers.sql', import.meta.url), 'utf8');
const auditNumbers = await readFile(new URL('../supabase/verification/tenant_record_numbers_audit.sql', import.meta.url), 'utf8');
const repairOrders = await readFile(new URL('../supabase/maintenance/renumber_new_tenant_orders.sql', import.meta.url), 'utf8');
const diagnoseOrders = await readFile(new URL('../supabase/maintenance/diagnose_wolves_order_numbers.sql', import.meta.url), 'utf8');
const tables = ['cambios','clientes','configuracoes','fiscal_ncm','fiscal_operations',
  'fiscal_settings','fiscal_tax_rules','formas_pagamento','historico_ordem','itens_checklist',
  'itens_estoque','itens_ordem','marcas','notas_fiscais','ordens_servico','order_documents',
  'servicos','transacoes','usuarios','veiculos'];
const kell = '10000000-0000-4000-8000-000000000001';
const user1 = '11111111-1111-4111-8111-111111111111';
const user2 = '22222222-2222-4222-8222-222222222222';
const outsider = '33333333-3333-4333-8333-333333333333';
const registrationDetails = { nome_oficina: 'Outra', cnpj: '12345678000190', telefone: '19999999999',
  email: 'contato@exemplo.com', cep: '13400000', endereco: 'Rua A', numero: '10', bairro: 'Centro', cidade: 'Piracicaba', estado: 'SP' };
const fixture = `
  CREATE ROLE anon; CREATE ROLE authenticated;
  CREATE SCHEMA auth; GRANT USAGE ON SCHEMA auth TO anon, authenticated;
  CREATE TABLE auth.users(id uuid PRIMARY KEY, deleted_at timestamptz, banned_until timestamptz, is_anonymous boolean);
  INSERT INTO auth.users(id) VALUES ('${user1}'),('${user2}'),('${outsider}');
  CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
    $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  CREATE SCHEMA kell_security; GRANT USAGE ON SCHEMA kell_security TO authenticated;
  CREATE TABLE kell_security.allowed_users(user_id uuid PRIMARY KEY);
  INSERT INTO kell_security.allowed_users VALUES ('${user1}'),('${user2}');
  CREATE FUNCTION kell_security.has_access() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER
    AS $$ SELECT EXISTS (SELECT 1 FROM kell_security.allowed_users WHERE user_id = auth.uid()) $$;
  CREATE SCHEMA storage; GRANT USAGE ON SCHEMA storage TO anon, authenticated;
  CREATE TABLE storage.buckets(id text PRIMARY KEY, public boolean NOT NULL);
  INSERT INTO storage.buckets VALUES ('documents',true),('company-assets',true),('mechanic-photos',false);
  CREATE TABLE storage.objects(bucket_id text, name text, PRIMARY KEY(bucket_id,name));
  INSERT INTO storage.objects VALUES ('documents','old.pdf'),('company-assets','logo.png');
  ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
  CREATE POLICY kell_storage_members ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK (true);
  CREATE TABLE public.cambios(id text PRIMARY KEY);
  CREATE TABLE public.clientes(id text PRIMARY KEY, nome text, atualizado_em timestamptz);
  CREATE TABLE public.configuracoes(id text PRIMARY KEY, nome_oficina text NOT NULL, user_id uuid, logo_url text);
  CREATE TABLE public.fiscal_ncm(code text PRIMARY KEY);
  CREATE TABLE public.fiscal_operations(code text PRIMARY KEY);
  CREATE TABLE public.fiscal_settings(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE TABLE public.fiscal_tax_rules(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), cfop_state text REFERENCES public.fiscal_operations(code));
  CREATE TABLE public.formas_pagamento(id uuid PRIMARY KEY DEFAULT gen_random_uuid());
  CREATE TABLE public.usuarios(id text PRIMARY KEY);
  CREATE TABLE public.veiculos(id text PRIMARY KEY, id_cliente text REFERENCES public.clientes(id) ON DELETE CASCADE);
  CREATE TABLE public.ordens_servico(id text PRIMARY KEY, id_veiculo text REFERENCES public.veiculos(id) ON DELETE SET NULL,
    id_mecanico text REFERENCES public.usuarios(id) ON DELETE SET NULL);
  CREATE TABLE public.itens_estoque(id text PRIMARY KEY, tax_rule_id uuid REFERENCES public.fiscal_tax_rules(id));
  CREATE TABLE public.itens_ordem(id text PRIMARY KEY, id_ordem text REFERENCES public.ordens_servico(id) ON DELETE CASCADE);
  CREATE TABLE public.itens_checklist(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), id_ordem text REFERENCES public.ordens_servico(id) ON DELETE CASCADE);
  CREATE TABLE public.historico_ordem(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), id_ordem text REFERENCES public.ordens_servico(id) ON DELETE CASCADE);
  CREATE TABLE public.notas_fiscais(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), id_ordem text REFERENCES public.ordens_servico(id));
  CREATE TABLE public.order_documents(id text PRIMARY KEY, order_id text REFERENCES public.ordens_servico(id) ON DELETE CASCADE, url text);
  CREATE TABLE public.transacoes(id text PRIMARY KEY, id_ordem text REFERENCES public.ordens_servico(id) ON DELETE SET NULL);
  CREATE TABLE public.marcas(id text PRIMARY KEY, logo_url text);
  CREATE TABLE public.servicos(id text PRIMARY KEY);
  INSERT INTO public.configuracoes(id,nome_oficina,user_id) VALUES ('01','Kell','${user1}');
  INSERT INTO public.clientes VALUES ('01','Cliente Kell','2026-01-01Z');
  INSERT INTO public.usuarios VALUES ('01');
  INSERT INTO public.veiculos VALUES ('01','01');
  INSERT INTO public.ordens_servico VALUES ('01','01','01');
  INSERT INTO public.itens_ordem VALUES ('01','01');
  INSERT INTO public.order_documents VALUES ('doc-1','01','https://example.com/old.pdf');
  CREATE FUNCTION public.touch_fixture() RETURNS trigger LANGUAGE plpgsql AS
    $$ BEGIN NEW.atualizado_em = now(); RETURN NEW; END $$;
  CREATE TRIGGER touch_fixture BEFORE UPDATE ON public.clientes FOR EACH ROW EXECUTE FUNCTION public.touch_fixture();
  GRANT USAGE ON SCHEMA public TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
  GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO anon, authenticated;
`;

const asUser = async (db, id, role = 'authenticated') => {
  await db.exec('RESET ROLE');
  await db.query("SELECT set_config('request.jwt.claim.sub', $1, false)", [id]);
  await db.exec('SET ROLE ' + role);
};
const rows = async (db, sql) => (await db.query(sql)).rows;

test('reservas e reparo de clientes isolam oficinas e preservam veículos', async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    for (const table of tables) {
      await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
        CREATE POLICY kell_members ON public.${table} FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
    }
    await db.exec("CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = '01')");
    await db.exec(migration);
    await db.exec('UPDATE storage.buckets SET public = false');
    await db.exec(scopedNumbers);
    const wolves = (await db.query('SELECT kell_security.create_tenant($1,$2) AS id', ['Wolves', outsider])).rows[0].id;
    await db.query("INSERT INTO kell_security.tenant_id_counters VALUES ($1,'clientes',124)", [wolves]);
    await db.query("INSERT INTO public.clientes(id,nome,tenant_id) VALUES ('124','Wolves',$1)", [wolves]);
    await db.query("INSERT INTO public.veiculos(id,id_cliente,tenant_id) VALUES ('01','124',$1)", [wolves]);
    await db.exec(reservations);
    await db.exec(reservations);
    await db.exec(repairClients.replace('4727ddfb-e089-44f1-a549-cb10ab7f775e', wolves));
    assert.equal((await db.query('SELECT id FROM public.clientes WHERE tenant_id=$1', [wolves])).rows[0].id, '01');
    assert.equal((await db.query('SELECT id_cliente FROM public.veiculos WHERE tenant_id=$1', [wolves])).rows[0].id_cliente, '01');
    assert.equal((await db.query('SELECT nome FROM public.clientes WHERE tenant_id=$1 AND id=$2', [kell,'01'])).rows[0].nome, 'Cliente Kell');
    await asUser(db, outsider);
    const reserve = async (tenant) => (await db.query("SELECT public.allocate_tenant_record_id($1,'clientes') AS id", [tenant])).rows[0].id;
    assert.equal(await reserve(wolves), '02');
    await assert.rejects(() => db.query("INSERT INTO public.clientes(id,nome,tenant_id) VALUES ('124','Inválido',$1)", [wolves]));
    await db.query("INSERT INTO public.clientes(id,nome,tenant_id) VALUES ('02','Segundo',$1)", [wolves]);
    await db.query("INSERT INTO public.clientes(nome,tenant_id) VALUES ('Terceiro',$1)", [wolves]);
    assert.deepEqual((await db.query('SELECT id FROM public.clientes WHERE tenant_id=$1 ORDER BY id', [wolves])).rows.map(r => r.id), ['01','02','03']);
    await db.exec('RESET ROLE');
    assert.ok((await db.query(auditNumbers)).rows.some(r => r.tenant_id === wolves && r.tabela === 'clientes' && Number(r.proximo_id) === 4));
    const isolationAudit = await readFile(new URL('../supabase/verification/tenant_isolation_audit.sql', import.meta.url), 'utf8');
    await db.exec(isolationAudit);
    await db.query('INSERT INTO kell_security.tenant_members VALUES ($1,$2,$3)', [wolves,user1,'member']);
    await asUser(db, user1);
    assert.equal(await reserve(kell), '02');
    await assert.rejects(() => db.query("INSERT INTO public.clientes(id,nome,tenant_id) VALUES ('03','Sem reserva',$1)", [kell]));
    await db.query("SELECT public.allocate_tenant_record_id($1,'marcas')", [kell]);
    await assert.rejects(() => db.query("INSERT INTO public.marcas(id,tenant_id) VALUES ('01',$1)", [wolves]), /Número não reservado/);
  } finally { await db.close(); }
});

test('corrige somente a oficina indicada e mantém vínculos das OS', async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    for (const table of tables) {
      await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
        CREATE POLICY kell_members ON public.${table} FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
    }
    await db.exec("CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = '01')");
    await db.exec(migration);
    await db.exec('UPDATE storage.buckets SET public = false');
    await db.exec(scopedNumbers);
    const other = (await db.query('SELECT kell_security.create_tenant($1,$2) AS id', ['Wolves', outsider])).rows[0].id;
    await db.query("INSERT INTO kell_security.tenant_id_counters VALUES ($1,'ordens_servico',82)", [other]);
    await db.query("INSERT INTO public.ordens_servico(id,tenant_id) VALUES ('82',$1),('83',$1)", [other]);
    await db.query("INSERT INTO public.itens_ordem(id,id_ordem,tenant_id) VALUES ('01','82',$1)", [other]);
    await db.query("INSERT INTO public.transacoes(id,id_ordem,tenant_id) VALUES ('01','83',$1)", [other]);
    const diagnose = () => db.query(diagnoseOrders.replace('4727ddfb-e089-44f1-a549-cb10ab7f775e', other));
    assert.deepEqual((await diagnose()).rows[0].ids_os, ['82','83']);
    await assert.rejects(() => db.exec(repairOrders));
    await db.exec('ROLLBACK');
    await db.exec(repairOrders.replace('4727ddfb-e089-44f1-a549-cb10ab7f775e', other));
    assert.deepEqual((await diagnose()).rows[0].ids_os, ['01','02']);
    assert.deepEqual((await db.query('SELECT id FROM public.ordens_servico WHERE tenant_id=$1 ORDER BY id', [other])).rows.map(r => r.id), ['01','02']);
    assert.equal((await db.query('SELECT id_ordem FROM public.itens_ordem WHERE tenant_id=$1', [other])).rows[0].id_ordem, '01');
    assert.equal((await db.query('SELECT id_ordem FROM public.transacoes WHERE tenant_id=$1', [other])).rows[0].id_ordem, '02');
    assert.equal((await db.query('SELECT id FROM public.ordens_servico WHERE tenant_id=$1', [kell])).rows[0].id, '01');
    await asUser(db, outsider);
    assert.equal((await db.query("SELECT public.allocate_tenant_record_id($1,'ordens_servico') AS id", [other])).rows[0].id, '03');
  } finally {
    await db.close();
  }
});

test('numeração independente por oficina preserva registros e vínculos', async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec('ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz');
    for (const table of tables) {
      await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
        CREATE POLICY kell_members ON public.${table} FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
    }
    await db.exec("CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = '01')");
    await db.exec(migration);
    await db.exec('UPDATE storage.buckets SET public = false');
    await db.exec(scopedNumbers);
    const other = (await db.query('SELECT kell_security.create_tenant($1,$2) AS id', ['Outra', outsider])).rows[0].id;
    assert.equal((await db.query('SELECT id FROM public.configuracoes WHERE tenant_id=$1', [other])).rows[0].id, '01');
    await asUser(db, outsider);
    const reserve = async (tenant, table) => (await db.query('SELECT public.allocate_tenant_record_id($1,$2) AS id', [tenant, table])).rows[0].id;
    assert.equal(await reserve(other, 'ordens_servico'), '01');
    await db.query('INSERT INTO public.ordens_servico(id,tenant_id) VALUES ($1,$2)', ['01',other]);
    assert.equal(await reserve(other, 'ordens_servico'), '02');
    await assert.rejects(() => reserve(kell, 'ordens_servico'));
    await assert.rejects(() => reserve(other, 'invalid'));
    await asUser(db, user1);
    assert.equal(await reserve(kell, 'ordens_servico'), '02');
    assert.equal((await db.query('SELECT id_veiculo FROM public.ordens_servico WHERE tenant_id=$1 AND id=$2', [kell,'01'])).rows[0].id_veiculo, '01');
    await assert.rejects(() => db.query('INSERT INTO public.veiculos(id,id_cliente,tenant_id) VALUES ($1,$2,$3)', ['02','01',other]));
    await db.exec('RESET ROLE');
    assert.equal((await rows(db, "SELECT count(*)::int AS n FROM public.ordens_servico WHERE id='01'"))[0].n, 2);
    assert.equal((await rows(db, "SELECT count(*)::int AS n FROM public.itens_ordem WHERE id_ordem='01'"))[0].n, 1);
  } finally {
    await db.close();
  }
});

test('migração preserva dados, vínculos e isola oficinas e arquivos', async () => {
  const db = new PGlite();
  try {
    await db.exec(fixture);
    await db.exec('ALTER TABLE auth.users ADD COLUMN email_confirmed_at timestamptz');
    await db.exec('ALTER TABLE public.configuracoes ADD COLUMN cnpj text, ADD COLUMN telefone text, ADD COLUMN email text, ADD COLUMN cep text, ADD COLUMN endereco text, ADD COLUMN numero text, ADD COLUMN bairro text, ADD COLUMN cidade text, ADD COLUMN estado text');
    for (const table of tables) {
      await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;
        CREATE POLICY kell_members ON public.${table} FOR ALL TO authenticated USING (true) WITH CHECK (true)`);
    }
    await db.exec('CREATE POLICY kell_login_branding ON public.configuracoes FOR SELECT TO anon USING (id = \'01\')');
    const snapshot = async () => Promise.all(tables.map(async table =>
      rows(db, `SELECT to_jsonb(t) - 'tenant_id' AS row FROM public.${table} t ORDER BY to_jsonb(t)::text`)));
    const before = await snapshot();
    await db.exec(migration);
    assert.deepEqual(await snapshot(), before);
    await db.exec(rollback);
    assert.deepEqual(await snapshot(), before);
    assert.equal((await rows(db, "SELECT count(*)::int AS n FROM information_schema.columns WHERE table_schema='public' AND column_name='tenant_id'"))[0].n, 0);
    await db.exec(migration);
    await db.exec(registration);
    await db.exec(personalDocuments);
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM kell_security.tenant_members'))[0].n, 2);
    for (const user of [user1, user2]) {
      await asUser(db, user);
      assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.clientes'))[0].n, 1);
      assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM storage.objects'))[0].n, 2);
      assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.list_my_tenants()'))[0].n, 1);
    }
    await asUser(db, outsider);
    await assert.rejects(() => db.query('SELECT public.create_my_tenant($1)', [registrationDetails]));
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.clientes'))[0].n, 0);
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM storage.objects'))[0].n, 0);
    await assert.rejects(() => db.query('SELECT public.allocate_tenant_record_id($1,$2)', [kell, 'clientes']));
    await asUser(db, '', 'anon');
    await assert.rejects(() => db.query('SELECT public.create_my_tenant($1)', [registrationDetails]));
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.configuracoes'))[0].n, 0);
    await db.exec('RESET ROLE');
    await assert.rejects(() => db.query('SELECT kell_security.create_tenant($1,$2)', ['Outra', outsider]));
    // Simula a mudança de privacidade pelo serviço de Storage no banco de teste.
    await db.exec('UPDATE storage.buckets SET public = false');
    await db.query('UPDATE auth.users SET email_confirmed_at = now() WHERE id = $1', [outsider]);
    await asUser(db, outsider);
    await assert.rejects(() => db.query('SELECT public.create_my_tenant($1)', [{ ...registrationDetails, nome_oficina: ' ' }]));
    const personalDetails = { ...registrationDetails, cnpj: '40393002896' };
    await assert.rejects(() => db.query('SELECT public.create_my_tenant($1)', [{ ...personalDetails, cnpj: '123' }]));
    const other = (await db.query('SELECT public.create_my_tenant($1) AS id', [personalDetails])).rows[0].id;
    assert.equal((await db.query('SELECT public.create_my_tenant($1) AS id', [registrationDetails])).rows[0].id, other);
    const created = (await db.query('SELECT nome_oficina, cnpj, email, cidade, estado FROM public.configuracoes WHERE tenant_id = $1', [other])).rows[0];
    assert.deepEqual(created, { nome_oficina: 'Outra', cnpj: personalDetails.cnpj, email: registrationDetails.email, cidade: 'Piracicaba', estado: 'SP' });
    await asUser(db, outsider);
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.clientes'))[0].n, 0);
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM storage.objects'))[0].n, 0);
    const id = (await db.query('SELECT public.allocate_tenant_record_id($1,$2) AS id', [other, 'clientes'])).rows[0].id;
    assert.equal(id, '02');
    await db.query('INSERT INTO public.clientes(id, nome, tenant_id) VALUES ($1,$2,$3)', [id, 'Outra', other]);
    await assert.rejects(() => db.query('INSERT INTO public.clientes(id,nome,tenant_id) VALUES ($1,$2,$3)', ['999999999','Fora da sequência',other]));
    await asUser(db, user2);
    await db.query('INSERT INTO public.clientes(id,nome) VALUES ($1,$2)', ['03','Cliente antigo']);
    assert.equal((await db.query('SELECT public.allocate_tenant_record_id($1,$2) AS id', [kell, 'clientes'])).rows[0].id, '04');
    await asUser(db, outsider);
    await assert.rejects(() => db.query('INSERT INTO public.veiculos(id,id_cliente,tenant_id) VALUES ($1,$2,$3)', ['02','01',other]));
    await assert.rejects(() => db.query('INSERT INTO public.clientes(id,nome,tenant_id) VALUES ($1,$2,$3)', ['03','Intruso',kell]));
    await db.query('INSERT INTO storage.objects VALUES ($1,$2)', ['documents', other + '/orders/02/file.pdf']);
    await assert.rejects(() => db.query('INSERT INTO storage.objects VALUES ($1,$2)', ['documents', kell + '/file.pdf']));
    await db.exec('RESET ROLE');
    await db.query('INSERT INTO kell_security.tenant_members VALUES ($1,$2,$3)', [other, user1, 'member']);
    await asUser(db, user1);
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM public.clientes'))[0].n, 3);
    await assert.rejects(() => db.query('UPDATE public.clientes SET tenant_id=$1 WHERE id=$2', [other,'01']));
    await assert.rejects(() => db.query('INSERT INTO public.veiculos(id,id_cliente,tenant_id) VALUES ($1,$2,$3)', ['03','01',other]));
    await assert.rejects(() => db.query('INSERT INTO public.clientes(id,nome) VALUES ($1,$2)', ['04','Sem oficina']));
    await db.exec('RESET ROLE');
    await assert.rejects(() => db.exec(rollback));
    await db.exec('ROLLBACK');
    assert.equal((await rows(db, 'SELECT count(*)::int AS n FROM kell_security.tenants'))[0].n, 2);
  } finally {
    await db.close();
  }
});
