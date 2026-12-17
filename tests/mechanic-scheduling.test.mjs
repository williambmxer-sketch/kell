import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { scheduleSegments, workshopInstant, workshopDateTime, findScheduleConflict, nextFreeSchedule, scheduleSlotPreview } from '../utils/mechanicScheduling.ts';

const hours = Object.fromEntries(['domingo','segunda','terca','quarta','quinta','sexta','sabado']
  .map(day => [day, { ativo: !['domingo','sabado'].includes(day), inicio: '08:00', fim: '17:30' }]));
const migration = await readFile(new URL('../supabase/migrations/20261217002453_enforce_mechanic_scheduling.sql', import.meta.url), 'utf8');
const audit = await readFile(new URL('../supabase/verification/mechanic_scheduling_audit.sql', import.meta.url), 'utf8');

test('prévia destaca duração e sobreposição apenas nos intervalos ocupados', () => {
  const segments = scheduleSegments(workshopInstant('2026-12-17', '08:00'), 90, hours);
  const orders = [{ id: '1', mechanicId: 'm1', status: 'SCHEDULED',
    scheduledDate: workshopInstant('2026-12-17', '09:00'), estimatedDuration: 60 }];
  const preview = minute => scheduleSlotPreview(segments, '2026-12-17', minute, orders, 'm1', '2', hours);
  assert.equal(preview(480), 'selected');
  assert.equal(preview(525), 'selected');
  assert.equal(preview(540), 'overlap');
  assert.equal(preview(555), 'overlap');
  assert.equal(preview(570), null);
  assert.equal(scheduleSlotPreview(segments, '2026-12-17', 540, orders, 'm2', '2', hours), 'selected');
});

test('divide no expediente e detecta a continuação do mesmo mecânico', () => {
  const start = workshopInstant('2026-12-16', '16:30');
  assert.deepEqual(workshopDateTime(new Date(start)), { date: '2026-12-16', time: '16:30' });
  const segments = scheduleSegments(start, 120, hours);
  assert.deepEqual(segments, [
    { date: '2026-12-16', startMin: 990, duration: 60, isSpillover: false },
    { date: '2026-12-17', startMin: 480, duration: 60, isSpillover: true }
  ]);
  const orders = [{ id: '1', mechanicId: 'm1', status: 'SCHEDULED', scheduledDate: start, estimatedDuration: 120 }];
  const atEight = scheduleSegments(workshopInstant('2026-12-17', '08:00'), 60, hours);
  assert.equal(findScheduleConflict(atEight, orders, 'm1', '2', hours)?.id, '1');
  assert.equal(findScheduleConflict(atEight, orders, 'm2', '2', hours), undefined);
  assert.equal(workshopDateTime(new Date(nextFreeSchedule(workshopInstant('2026-12-17', '08:00'), 60, hours, orders, 'm1', '2'))).time, '09:00');
  assert.throws(() => scheduleSegments(workshopInstant('2026-12-19', '08:00'), 60, hours));
});

test('migration bloqueia colisões e protege alterações de expediente', async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      CREATE ROLE anon; CREATE ROLE authenticated; CREATE SCHEMA kell_security;
      CREATE TABLE kell_security.tenant_members(tenant_id uuid);
      CREATE TABLE public.configuracoes(tenant_id uuid PRIMARY KEY, horario_funcionamento jsonb);
      CREATE TABLE public.usuarios(tenant_id uuid, id text, papel text, ativo boolean);
      CREATE TABLE public.ordens_servico(id text PRIMARY KEY, tenant_id uuid, id_mecanico text,
        data_agendamento timestamptz, duracao_estimada integer, status text);
    `);
    await db.exec(migration);
    const tenant = '10000000-0000-4000-8000-000000000001';
    await db.query('INSERT INTO configuracoes VALUES ($1, $2)', [tenant, JSON.stringify(hours)]);
    await db.query("INSERT INTO usuarios VALUES ($1,'m1','MECHANIC',true),($1,'m2','MECHANIC',true)", [tenant]);
    const insert = (id, mechanic, start, duration) => db.query(
      'INSERT INTO ordens_servico VALUES ($1,$2,$3,$4,$5,\'SCHEDULED\')', [id, tenant, mechanic, start, duration]);
    await insert('1', 'm1', workshopInstant('2026-12-16', '16:30'), 120);
    await assert.rejects(insert('2', 'm1', workshopInstant('2026-12-17', '08:00'), 60), /Horário ocupado/);
    await insert('3', 'm1', workshopInstant('2026-12-17', '09:00'), 60);
    await insert('4', 'm2', workshopInstant('2026-12-17', '08:00'), 60);
    await assert.rejects(insert('5', 'm1', workshopInstant('2026-12-19', '08:00'), 60), /fechada/);
    const result = await db.query('SELECT lower(span) AS start, upper(span) AS finish FROM kell_security.schedule_segments($1,120,$2::jsonb)',
      [workshopInstant('2026-12-16', '16:30'), JSON.stringify(hours)]);
    assert.equal(result.rows.length, 2);
    assert.equal(result.rows[1].start.toISOString(), workshopInstant('2026-12-17', '08:00'));
    await assert.rejects(db.query('UPDATE configuracoes SET horario_funcionamento = $1 WHERE tenant_id = $2',
      [JSON.stringify({ ...hours, quarta: { ativo: true, inicio: '08:00', fim: '16:00' } }), tenant]), /fora do expediente/);
    // Simula uma sobreposição legada para conferir o relatório de auditoria.
    await db.exec('ALTER TABLE ordens_servico DISABLE TRIGGER validate_mechanic_schedule');
    await insert('legacy', 'm1', workshopInstant('2026-12-17', '08:30'), 30);
    await db.exec('ALTER TABLE ordens_servico ENABLE TRIGGER validate_mechanic_schedule');
    const auditResults = await db.exec(audit);
    const findings = auditResults.flatMap(result => result.rows || []);
    assert.ok(findings.some(row => row.os === '1' && row.outra_os === 'legacy'));
  } finally {
    await db.close();
  }
});
