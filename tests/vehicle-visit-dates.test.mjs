import test from 'node:test';
import assert from 'node:assert/strict';
import { formatVisitTimestamp, getOrderCompletionDates } from '../utils/vehicleVisitDates.ts';

const event = (orderId, timestamp, diff, action = 'Mudança de Status') => ({ orderId, timestamp, diff, action });

test('usa a última mudança de etapa para identificar a finalização', () => {
  const dates = getOrderCompletionDates([
    event('74', '2026-12-14T14:00:00Z', 'Alterado para Finalizado (Qualidade)'),
    event('74', '2026-12-15T14:00:00Z', 'Alterado para Em Execução'),
    event('75', '2026-12-16T14:00:00Z', 'Alterado para FINISHED', 'Mudança de etapa'),
    event('76', '2026-12-17T14:00:00Z', 'Gerou receita', 'FINANCEIRO'),
    event('75', 'inválida', 'Alterado para Em Execução')
  ]);
  assert.equal(dates.has('74'), false);
  assert.equal(dates.get('75'), '2026-12-16T14:00:00Z');
  assert.equal(dates.has('76'), false);
});

test('formata entrada e finalização com data e hora locais sem inventar datas', () => {
  assert.equal(formatVisitTimestamp(undefined), null);
  assert.equal(formatVisitTimestamp('inválida'), null);
  assert.equal(formatVisitTimestamp('2026-12-14T13:55:00'), '14/12/2026 às 13:55');
});
