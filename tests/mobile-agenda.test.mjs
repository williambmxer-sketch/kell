import test from 'node:test';
import assert from 'node:assert/strict';
import { groupMobileAgenda } from '../utils/mobileAgenda.ts';

const slot = (date, startMin, mechanicId, isSpillover = false) => ({
  date, startMin, duration: 30, isSpillover, order: { id: `${date}-${startMin}`, mechanicId }
});

test('agrupa somente datas com agendamentos e ordena datas e horários', () => {
  const slots = [slot('2026-12-24', 600, 'a'), slot('2026-12-18', 660, 'a'), slot('2026-12-18', 480, 'b')];
  const groups = groupMobileAgenda(slots, 'all');
  assert.deepEqual(groups.map(group => group.date), ['2026-12-18', '2026-12-24']);
  assert.deepEqual(groups[0].entries.map(entry => entry.startMin), [480, 660]);
  assert.equal(slots[0].date, '2026-12-24');
});

test('filtra por mecânico e mantém continuações em seus respectivos dias', () => {
  const slots = [slot('2026-12-18', 1020, 'a'), slot('2026-12-21', 480, 'a', true), slot('2026-12-19', 480, 'b')];
  const groups = groupMobileAgenda(slots, 'a');
  assert.deepEqual(groups.map(group => group.date), ['2026-12-18', '2026-12-21']);
  assert.equal(groups[1].entries[0].isSpillover, true);
  assert.deepEqual(groupMobileAgenda(slots, 'missing'), []);
});
