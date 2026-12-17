import test from 'node:test';
import assert from 'node:assert/strict';
import { agendaMonthDays, agendaMinuteLabel, agendaMonthClosedColumns, agendaMonthColumns, agendaMonthWeekdays } from '../utils/agendaMonth.ts';

test('mês começa no domingo e inclui dias das semanas completas', () => {
  const days = agendaMonthDays(new Date(2026, 11, 17, 12));
  assert.equal(days[0].key, '2026-11-29');
  assert.equal(days.at(-1).key, '2027-01-02');
  assert.deepEqual(agendaMonthWeekdays.map(([, label]) => label), ['Dom','Seg','Ter','Qua','Qui','Sex','Sáb']);
  assert.equal(days.filter(day => day.inMonth).length, 31);
  assert.equal(days.length % 7, 0);
});

test('respeita fevereiro bissexto e meses que começam no domingo', () => {
  assert.equal(agendaMonthDays(new Date(2028, 1, 1)).filter(day => day.inMonth).length, 29);
  const february = agendaMonthDays(new Date(2027, 1, 1));
  assert.equal(february.length, 35);
  assert.equal(february[0].key, '2027-01-31');
  assert.equal(agendaMonthDays(new Date(2026, 1, 1))[0].key, '2026-02-01');
  assert.equal(agendaMinuteLabel(510), '08:30');
});

test('estreita somente os dias de fim de semana explicitamente fechados', () => {
  assert.deepEqual(agendaMonthClosedColumns(), Array(7).fill(false));
  const closed = agendaMonthClosedColumns({ sabado: { ativo: false }, domingo: { ativo: true } });
  assert.deepEqual(closed, [false, false, false, false, false, false, true]);
  assert.equal(agendaMonthColumns(closed), [...Array(6).fill('minmax(110px, 1fr)'), 'minmax(54px, 0.4fr)'].join(' '));
  assert.deepEqual(agendaMonthClosedColumns({ domingo: { ativo: false } }), [true, false, false, false, false, false, false]);
});
