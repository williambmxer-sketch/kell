import type { OrderHistory } from '../types';

type StatusEvent = Pick<OrderHistory, 'orderId' | 'action' | 'diff' | 'timestamp'>;

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const getOrderCompletionDates = (events: StatusEvent[]): Map<string, string> => {
  const statusEvents = events
    .filter(event => ['mudanca de status', 'mudanca de etapa'].includes(normalize(event.action || '')) && Number.isFinite(Date.parse(event.timestamp)))
    .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp));
  const seen = new Set<string>();
  const dates = new Map<string, string>();
  for (const event of statusEvents) {
    if (seen.has(event.orderId)) continue;
    seen.add(event.orderId);
    const detail = normalize(event.diff || '');
    if (/^(finished|finalizado(?:\s*\(qualidade\))?)$/.test(detail) ||
      /(?:\bpara\s+|→\s*|->\s*)(finished|finalizado)\b/.test(detail)) {
      dates.set(event.orderId, event.timestamp);
    }
  }
  return dates;
};

export const formatVisitTimestamp = (timestamp?: string | null): string | null => {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return null;
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return `${date.toLocaleDateString('pt-BR')} às ${time}`;
};
