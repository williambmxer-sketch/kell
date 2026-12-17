import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaMonthDays, agendaMinuteLabel } from '../utils/agendaMonth.ts';

test('mês começa na segunda e inclui dias das semanas completas', () => {
  const days = agendaMonthDays(new Date(2026, 11, 17, 12));
  assert.equal(days[0].key, '2026-11-30');
  assert.equal(days.at(-1).key, '2027-01-03');
  assert.equal(days.filter(day => day.inMonth).length, 31);
  assert.equal(days.length % 7, 0);
});

test('respeita fevereiro bissexto e meses que começam na segunda', () => {
  assert.equal(agendaMonthDays(new Date(2028, 1, 1)).filter(day => day.inMonth).length, 29);
  const february = agendaMonthDays(new Date(2027, 1, 1));
  assert.equal(february.length, 28);
  assert.equal(february[0].key, '2027-02-01');
  assert.equal(agendaMinuteLabel(510), '08:30');
});
