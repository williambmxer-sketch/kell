import test from 'node:test';
import assert from 'node:assert/strict';
import { formatAgendaDate, formatAgendaDuration, formatAgendaTimeRange } from '../utils/agendaPresentation.ts';

test('apresenta a data local do agendamento', () => {
  const date = formatAgendaDate('2026-12-15');
  assert.match(date, /15/);
  assert.match(date, /2026/);
  assert.equal(formatAgendaDate(''), 'Data não informada');
});

test('formata horário e duração do agendamento', () => {
  assert.equal(formatAgendaTimeRange(660, 270), '11:00 – 15:30');
  assert.equal(formatAgendaDuration(270), '4h 30min');
  assert.equal(formatAgendaDuration(60), '1h');
  assert.equal(formatAgendaDuration(45), '45min');
  assert.equal(formatAgendaDuration(0), '0min');
});
