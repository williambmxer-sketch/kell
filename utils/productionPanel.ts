import { OSStatus, Priority, type OrderHistory, type WorkshopOrder } from '../types';
import { STATUS_CONFIG } from '../constants';

export type ProductionSort = 'arrival' | 'scheduled' | 'priority' | 'status' | 'manual';
export const normalizeProductionText = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const timestamp = (value?: string | null) => {
  const parsed = value ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};
const priorityRank: Record<Priority, number> = { [Priority.HIGH]: 3, [Priority.MEDIUM]: 2, [Priority.LOW]: 1 };
const statuses = Object.values(OSStatus);

export const matchesProductionStatus = (status: OSStatus, filter: OSStatus | 'all') =>
  filter === 'all'
    ? [OSStatus.BUDGET, OSStatus.APPROVAL, OSStatus.SCHEDULED, OSStatus.EXECUTION].includes(status)
    : status !== OSStatus.RECEPTION && status === filter;

export const productionReportOrders = (orders: WorkshopOrder[], filter: OSStatus | 'all') =>
  orders.filter(order => matchesProductionStatus(order.status, filter));

export const getStageDate = (order: WorkshopOrder, history: OrderHistory[], status: OSStatus): string | null => {
  if (status === OSStatus.CANCELLED) {
    return history.filter(event => event.orderId === order.id && event.action === 'CANCELAMENTO' && timestamp(event.timestamp) !== null)
      .sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0]?.timestamp ?? null;
  }
  const label = normalizeProductionText(STATUS_CONFIG[status].label);
  const code = normalizeProductionText(status);
  const events = history.filter(event => event.orderId === order.id && timestamp(event.timestamp) !== null &&
    ['mudanca de status', 'mudanca de etapa'].includes(normalizeProductionText(event.action)) &&
    [label, code].some(value => {
      const detail = normalizeProductionText(event.diff || '');
      return detail === value || detail === `alterado para ${value}` || detail === `alterado para: ${value}`;
    }));
  return events.sort((a, b) => Date.parse(b.timestamp) - Date.parse(a.timestamp))[0]?.timestamp ?? null;
};

export const productionWeekday = (value?: string | null) => {
  if (timestamp(value) === null) return '';
  const date = new Date(value!);
  return ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'][date.getDay()];
};

export const formatProductionDate = (value?: string | null) => {
  if (timestamp(value) === null) return '—';
  const date = new Date(value!);
  return `${date.toLocaleDateString('pt-BR')} · ${date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
};

export const sortProductionOrders = (orders: WorkshopOrder[], sort: ProductionSort, descending: boolean, manualIds: string[]) => {
  const positions = new Map(manualIds.map((id, index) => [id, index]));
  const compareDate = (a: string | null | undefined, b: string | null | undefined) => {
    const x = timestamp(a), y = timestamp(b);
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * (descending ? -1 : 1);
  };
  return [...orders].sort((a, b) => {
    let result = 0;
    if (sort === 'arrival') result = compareDate(a.createdAt, b.createdAt);
    if (sort === 'scheduled') result = compareDate(a.scheduledDate, b.scheduledDate);
    if (sort === 'priority') result = (priorityRank[b.priority] - priorityRank[a.priority]) * (descending ? -1 : 1);
    if (sort === 'status') result = (statuses.indexOf(a.status) - statuses.indexOf(b.status)) * (descending ? -1 : 1);
    if (sort === 'manual') result = (positions.get(a.id) ?? Infinity) - (positions.get(b.id) ?? Infinity) || 0;
    return result || (timestamp(a.createdAt) ?? Infinity) - (timestamp(b.createdAt) ?? Infinity) || a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
  });
};

export const moveProductionOrder = (allIds: string[], visibleIds: string[], id: string, direction: -1 | 1) => {
  const index = visibleIds.indexOf(id);
  const neighbor = visibleIds[index + direction];
  if (index < 0 || !neighbor) return allIds;
  const next = [...allIds];
  const from = next.indexOf(id), to = next.indexOf(neighbor);
  if (from < 0 || to < 0) return allIds;
  [next[from], next[to]] = [next[to], next[from]];
  return next;
};
