import test from 'node:test';
import assert from 'node:assert/strict';
import { plannedWeekday, shiftPlannedDate } from '../utils/plannedDate.ts';

test('mostra o dia da semana e navega entre datas sem depender do fuso', () => {
  assert.equal(plannedWeekday('2026-12-18'), 'sexta-feira');
  assert.equal(shiftPlannedDate('2026-12-31', 1), '2027-01-01');
  assert.equal(shiftPlannedDate('2028-03-01', -1), '2028-02-29');
  assert.equal(shiftPlannedDate('2026-02-30', 1), null);
  assert.equal(plannedWeekday(''), '');
});
