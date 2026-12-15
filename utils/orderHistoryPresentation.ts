import type { OrderHistory } from '../types';

export type HistoryTone = 'neutral' | 'green' | 'blue' | 'violet' | 'amber' | 'red';
export type GroupedOrderHistory = OrderHistory & { count: number };

const normalized = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

export const groupOrderHistory = (history: OrderHistory[], orderId: string): GroupedOrderHistory[] => {
  const timestamp = (log: OrderHistory) => {
    const value = new Date(log.timestamp).getTime();
    return Number.isFinite(value) ? value : -Infinity;
  };
  const sorted = history.filter(log => log.orderId === orderId).sort((a, b) => timestamp(b) - timestamp(a) || 0);
  const grouped: GroupedOrderHistory[] = [];
  for (const log of sorted) {
    const last = grouped[grouped.length - 1];
    const minute = Math.floor(timestamp(log) / 60000);
    const lastMinute = last ? Math.floor(timestamp(last) / 60000) : NaN;
    if (last && Number.isFinite(minute) && minute === lastMinute &&
      last.action === log.action && last.diff === log.diff && last.userId === log.userId) {
      last.count++;
    } else {
      grouped.push({ ...log, count: 1 });
    }
  }
  return grouped;
};

const actions: Record<string, { label: string; tone: HistoryTone }> = {
  'criacao': { label: 'Abertura da OS', tone: 'green' },
  'abertura de os': { label: 'Abertura da OS', tone: 'green' },
  'mudanca de status': { label: 'Mudança de etapa', tone: 'blue' },
  'alteracao de dados': { label: 'Atualização de dados', tone: 'neutral' },
  'agendamento de montagem': { label: 'Agendamento de montagem', tone: 'violet' },
  'adicao de item': { label: 'Adição de item', tone: 'violet' },
  'atualizacao de item': { label: 'Atualização de item', tone: 'blue' },
  'remocao de item': { label: 'Remoção de item', tone: 'red' },
  'orcamento salvo': { label: 'Orçamento salvo', tone: 'blue' },
  'observacao adicionada': { label: 'Observação adicionada', tone: 'blue' },
  'whatsapp': { label: 'Envio via WhatsApp', tone: 'green' },
  'estorno': { label: 'Estorno de etapa', tone: 'amber' },
  'financeiro': { label: 'Financeiro', tone: 'amber' },
  'documento': { label: 'Documento', tone: 'neutral' },
  'impressao': { label: 'Impressão', tone: 'neutral' }
};

const fieldNames: Record<string, string> = {
  estimatedDuration: 'Tempo estimado', mechanicId: 'Mecânico responsável',
  scheduledDate: 'Data agendada', scheduledTime: 'Horário agendado', diagnosis: 'Diagnóstico',
  discountType: 'Tipo de desconto', discount: 'Desconto', notes: 'Observações',
  priority: 'Prioridade', status: 'Status', gearboxId: 'Câmbio', vehicleId: 'Veículo', clientId: 'Cliente',
  BUDGET: 'Orçamento', APPROVAL: 'Aguardando aprovação', SCHEDULED: 'Agendado montagem',
  EXECUTION: 'Em execução', FINISHED: 'Finalizado', RECEPTION: 'Recepção',
  HIGH: 'Alta', MEDIUM: 'Média', LOW: 'Baixa', URGENT: 'Urgente',
  null: '(vazio)', undefined: '(não definido)'
};

export const getHistoryPresentation = (log: OrderHistory) => {
  const action = normalized(log.action || '');
  const detail = log.diff || '';
  const normalizedDetail = normalized(detail);
  const base = actions[action] || { label: log.action || 'Evento', tone: 'neutral' as HistoryTone };
  let label = base.label;
  if (action === 'impressao') {
    if (normalizedDetail.includes('orcamento')) label = 'Impressão do orçamento';
    else if (normalizedDetail.includes('termo')) label = 'Impressão de termo';
  } else if (action === 'documento') {
    if (normalizedDetail.startsWith('removeu')) label = 'Documento removido';
    else if (normalizedDetail.startsWith('enviou')) label = 'Documento enviado';
  } else if (action === 'agendamento de montagem' && normalizedDetail.startsWith('reagendado')) {
    label = 'Reagendamento de montagem';
  } else if (action === 'financeiro' && normalizedDetail.startsWith('estorno')) {
    label = 'Estorno financeiro';
  }

  // Apenas alterações estruturadas usam nomes internos de campos e estados.
  let description = detail;
  if (action === 'alteracao de dados' || action === 'mudanca de status') {
    description = description.replace(/\b(estimatedDuration|mechanicId|scheduledDate|scheduledTime|diagnosis|discountType|discount|notes|priority|status|gearboxId|vehicleId|clientId|BUDGET|APPROVAL|SCHEDULED|EXECUTION|FINISHED|RECEPTION|HIGH|MEDIUM|LOW|URGENT|null|undefined)\b/g, key => fieldNames[key] || key)
      .replace(/\s*->\s*/g, ' → ');
  } else if (action === 'atualizacao de item') {
    description = description.replace(/\s*->\s*/g, ' → ');
  } else if (action === 'abertura de os' || action === 'criacao') {
    const categories: Record<string, string> = { PRIVATE: 'Particular', COMPANY: 'Empresa', RESTORATION: 'Restauração' };
    description = description
      .replace(/(\bTipo:\s*)(PRIVATE|COMPANY|RESTORATION)\b/g, (_, prefix, value) => prefix + categories[value])
      .replace(/(\bPrioridade:\s*)(HIGH|MEDIUM|LOW)\b/g, (_, prefix, value) => prefix + fieldNames[value]);
  }
  return { label, tone: base.tone, description };
};

export const getHistoryDate = (timestamp: string) => {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) {
    return { key: 'unknown', day: '—', month: 'Sem data', year: '', time: '—', full: 'Data não informada' };
  }
  const year = String(date.getFullYear());
  const monthNumber = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return {
    key: `${year}-${monthNumber}-${day}`,
    day,
    month: date.toLocaleDateString('pt-BR', { month: 'short' }).replace(/\.$/, ''),
    year,
    time,
    full: date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  };
};
