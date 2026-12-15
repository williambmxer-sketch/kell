import test from 'node:test';
import assert from 'node:assert/strict';
import { getHistoryDate, getHistoryPresentation, groupOrderHistory } from '../utils/orderHistoryPresentation.ts';

const log = (id, timestamp, action = 'IMPRESSÃO', diff = 'Imprimiu Orçamento', orderId = '1', userId = 'admin') =>
  ({ id, timestamp, action, diff, orderId, userId });

test('ordena por data e agrupa repetições somente no mesmo minuto e usuário', () => {
  const entries = [
    log('antigo', '2026-08-05T14:08:01Z'),
    log('novo', '2026-09-01T16:34:45Z'),
    log('repetido', '2026-09-01T16:34:12Z'),
    log('outro-usuario', '2026-09-01T16:34:05Z', 'IMPRESSÃO', 'Imprimiu Orçamento', '1', 'outro'),
    log('outra-os', '2026-09-02T12:00:00Z', 'Criação', '', '2')
  ];
  assert.deepEqual(groupOrderHistory(entries, '1').map(({ id, count }) => [id, count]), [
    ['novo', 2], ['outro-usuario', 1], ['antigo', 1]
  ]);
});

test('apresenta os tipos registrados e preserva observações livres', () => {
  assert.equal(getHistoryPresentation(log('1', '', 'IMPRESSÃO', 'Imprimiu Termo de Autorização')).label, 'Impressão de termo');
  assert.equal(getHistoryPresentation(log('2', '', 'DOCUMENTO', 'Removeu documento: foto')).label, 'Documento removido');
  assert.equal(getHistoryPresentation(log('3', '', 'Alteração de dados', 'Alterou priority -> MEDIUM')).description, 'Alterou Prioridade → Média');
  assert.equal(getHistoryPresentation(log('4', '', 'Observação Adicionada', 'status -> HIGH')).description, 'status -> HIGH');
  assert.equal(getHistoryPresentation(log('5', '', 'Abertura de OS', 'Relato: MEDIUM | Tipo: PRIVATE | Prioridade: MEDIUM')).description,
    'Relato: MEDIUM | Tipo: Particular | Prioridade: Média');
  assert.equal(getHistoryPresentation(log('6', '', 'Evento legado', 'Detalhe original')).label, 'Evento legado');
});

test('trata datas ausentes sem inventar horário', () => {
  assert.equal(getHistoryDate('').key, 'unknown');
  assert.equal(getHistoryDate('inválida').time, '—');
  const date = getHistoryDate('2026-12-15T12:34:00');
  assert.equal(date.key, '2026-12-15');
  assert.equal(date.time, '12:34');
});
