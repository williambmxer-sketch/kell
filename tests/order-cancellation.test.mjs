import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';

const migration = await readFile(new URL('../supabase/migrations/20261228135153_cancel_orders_preserve_history.sql', import.meta.url), 'utf8');
const statusMigration = await readFile(new URL('../supabase/migrations/20261228140224_allow_cancelled_order_status.sql', import.meta.url), 'utf8');
const uuidMigration = await readFile(new URL('../supabase/migrations/20261228140549_fix_order_history_uuid_types.sql', import.meta.url), 'utf8');
const tenant = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';

test('amplia a restrição de status sem liberar valores inválidos', async () => {
  const db = new PGlite();
  try {
    await db.exec(`CREATE TABLE public.ordens_servico (
      id text PRIMARY KEY, status text NOT NULL,
      CONSTRAINT ordens_servico_status_check CHECK (status IN ('RECEPTION','BUDGET','APPROVAL','SCHEDULED','EXECUTION','FINISHED'))
    ); INSERT INTO ordens_servico VALUES ('01','FINISHED');`);
    await assert.rejects(db.exec("UPDATE ordens_servico SET status='CANCELLED'"), /check constraint/);
    await db.exec(statusMigration);
    await db.exec("UPDATE ordens_servico SET status='CANCELLED'");
    assert.equal((await db.query('SELECT status FROM ordens_servico')).rows[0].status, 'CANCELLED');
    await assert.rejects(db.exec("UPDATE ordens_servico SET status='INVALID'"), /check constraint/);
    await db.exec("UPDATE ordens_servico SET status='BUDGET'");
  } finally { await db.close(); }
});

for (const historyType of ['uuid', 'text']) test(`cancelamento e estorno com histórico ${historyType} preservam OS e isolam oficinas`, async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated;
      CREATE SCHEMA auth; CREATE SCHEMA kell_security;
      GRANT USAGE ON SCHEMA auth, kell_security TO authenticated;
      CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$ SELECT nullif(current_setting('test.uid', true), '')::uuid $$;
      CREATE FUNCTION kell_security.has_tenant_access(id uuid) RETURNS boolean LANGUAGE sql AS
        $$ SELECT id = '${tenant}'::uuid AND auth.uid() IS NOT NULL $$;
      CREATE TABLE public.ordens_servico(id text, tenant_id uuid, status text, data_agendamento timestamptz,
        id_mecanico text, atualizado_em timestamptz DEFAULT now(), PRIMARY KEY(tenant_id,id));
      CREATE TABLE public.transacoes(id text, tenant_id uuid, id_ordem text, valor numeric, PRIMARY KEY(tenant_id,id));
      CREATE TABLE public.historico_ordem(id ${historyType}, tenant_id uuid, id_ordem text, acao text, diff text, data_hora timestamptz, id_usuario ${historyType});
      CREATE TABLE public.itens_ordem(tenant_id uuid, id_ordem text);
      GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
      ALTER TABLE public.ordens_servico ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.transacoes ENABLE ROW LEVEL SECURITY;
      ALTER TABLE public.historico_ordem ENABLE ROW LEVEL SECURITY;
      CREATE POLICY tenant_access ON public.ordens_servico USING (kell_security.has_tenant_access(tenant_id));
      CREATE POLICY tenant_access ON public.transacoes USING (kell_security.has_tenant_access(tenant_id));
      CREATE POLICY tenant_access ON public.historico_ordem USING (kell_security.has_tenant_access(tenant_id));
    `);
    await db.exec(migration);
    await db.exec(uuidMigration);
    await db.exec(`
      INSERT INTO ordens_servico(id,tenant_id,status,data_agendamento,id_mecanico) VALUES
        ('01','${tenant}','SCHEDULED',now() + interval '2 days','M1'),
        ('02','${tenant}','SCHEDULED',now() - interval '2 days','M1'),
        ('03','${tenant}','FINISHED',NULL,'M1'),
        ('03','${other}','FINISHED',NULL,'M2');
      INSERT INTO transacoes VALUES ('a','${tenant}','03',100),('b','${tenant}','03',50),('c','${other}','03',900);
      INSERT INTO itens_ordem VALUES ('${tenant}','01');
      SET ROLE authenticated; SELECT set_config('test.uid','${tenant}',false);
    `);
    const query = async sql => (await db.query(sql)).rows;
    await query(`SELECT cancel_workshop_order('${tenant}','01')`);
    assert.deepEqual((await query("SELECT status, data_agendamento, id_mecanico FROM ordens_servico WHERE id='01'"))[0],
      { status: 'CANCELLED', data_agendamento: null, id_mecanico: null });
    assert.equal((await query('SELECT count(*)::int AS n FROM itens_ordem'))[0].n, 1);
    await query(`SELECT cancel_workshop_order('${tenant}','02')`);
    assert.ok((await query("SELECT data_agendamento FROM ordens_servico WHERE id='02'"))[0].data_agendamento);
    await assert.rejects(query(`SELECT cancel_workshop_order('${tenant}','03')`), /Estorne/);
    await assert.rejects(query("UPDATE ordens_servico SET status='EXECUTION' WHERE id='03'"), /Estorne/);
    await assert.rejects(query(`SELECT cancel_workshop_order('${other}','03')`), /sem acesso/);
    assert.equal((await query(`SELECT reverse_order_finance('${tenant}','03') AS n`))[0].n, 2);
    await query(`SELECT cancel_workshop_order('${tenant}','03')`);
    await assert.rejects(query(`INSERT INTO transacoes VALUES ('d','${tenant}','03',1)`), /cancelada/);
    await assert.rejects(query("DELETE FROM ordens_servico WHERE id='01'"), /não podem ser excluídas/);
    await assert.rejects(query("UPDATE ordens_servico SET status='BUDGET' WHERE id='01'"), /cancelada/);
    assert.equal((await query("SELECT count(*)::int AS n FROM historico_ordem WHERE acao='CANCELAMENTO'"))[0].n, 3);
    await db.exec('RESET ROLE');
    assert.equal((await query(`SELECT count(*)::int AS n FROM transacoes WHERE tenant_id='${other}'`))[0].n, 1);
    assert.equal((await query(`SELECT status FROM ordens_servico WHERE tenant_id='${other}'`))[0].status, 'FINISHED');
  } finally { await db.close(); }
});
