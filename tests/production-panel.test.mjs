import test from 'node:test';
import assert from 'node:assert/strict';
import { OSStatus, Priority } from '../types.ts';
import { formatProductionDate, getStageDate, matchesProductionStatus, moveProductionOrder, productionReportOrders, productionWeekday, sortProductionOrders } from '../utils/productionPanel.ts';

const order = (id, createdAt, priority, scheduledDate) => ({ id, createdAt, priority, scheduledDate, status: OSStatus.BUDGET });
const orders = [
  order('2', '2026-12-02T12:00:00Z', Priority.HIGH),
  order('1', '2026-12-01T12:00:00Z', Priority.LOW, '2026-12-08T12:00:00Z'),
  order('3', '2026-12-03T12:00:00Z', Priority.MEDIUM, '2026-12-06T12:00:00Z')
];
const ids = values => values.map(value => value.id);

test('abrevia o dia da semana no horário local exibido', () => {
  assert.equal(productionWeekday('2026-12-14T12:00:00'), 'SEG');
  assert.equal(productionWeekday('2026-12-16T12:00:00'), 'QUA');
  assert.equal(productionWeekday('2026-12-20T12:00:00'), 'DOM');
  assert.equal(productionWeekday('invalid'), '');
});

test('separa finalizadas dos status ativos', () => {
  assert.equal(matchesProductionStatus(OSStatus.BUDGET, 'all'), true);
  assert.equal(matchesProductionStatus(OSStatus.FINISHED, 'all'), false);
  assert.equal(matchesProductionStatus(OSStatus.FINISHED, OSStatus.FINISHED), true);
  assert.equal(matchesProductionStatus(OSStatus.EXECUTION, OSStatus.FINISHED), false);
});

test('PDF exclui finalizadas até que esse status seja selecionado', () => {
  const mixed = [
    { ...orders[0], status: OSStatus.EXECUTION },
    { ...orders[1], status: OSStatus.FINISHED },
    { ...orders[2], status: OSStatus.BUDGET }
  ];
  assert.deepEqual(ids(productionReportOrders(mixed, 'all')), ['2', '3']);
  assert.deepEqual(ids(productionReportOrders(mixed, OSStatus.EXECUTION)), ['2']);
  assert.deepEqual(ids(productionReportOrders(mixed, OSStatus.FINISHED)), ['1']);
});

test('ordena por chegada, prioridade e agendamento com datas ausentes no fim', () => {
  assert.deepEqual(ids(sortProductionOrders(orders, 'arrival', false, [])), ['1', '2', '3']);
  assert.deepEqual(ids(sortProductionOrders(orders, 'priority', false, [])), ['2', '3', '1']);
  assert.deepEqual(ids(sortProductionOrders(orders, 'scheduled', true, [])), ['1', '3', '2']);
});

test('reordena as linhas visíveis preservando as demais', () => {
  assert.deepEqual(moveProductionOrder(['1', '2', '3'], ['1', '3'], '3', -1), ['3', '2', '1']);
  assert.deepEqual(ids(sortProductionOrders(orders, 'manual', false, ['3', '2', '1'])), ['3', '2', '1']);
});

test('usa a mudança registrada para aprovação e não inventa data de envio', () => {
  const events = [
    { orderId: '1', action: 'Mudança de Status', diff: 'Alterado para Aprovação do Cliente', timestamp: '2026-12-04T12:00:00Z' },
    { orderId: '1', action: 'IMPRESSÃO', diff: 'Imprimiu Orçamento', timestamp: '2026-12-05T12:00:00Z' }
  ];
  assert.equal(getStageDate(orders[1], events, OSStatus.APPROVAL), events[0].timestamp);
  assert.equal(getStageDate(orders[0], events, OSStatus.APPROVAL), null);
  assert.equal(formatProductionDate('invalid'), '—');
});
