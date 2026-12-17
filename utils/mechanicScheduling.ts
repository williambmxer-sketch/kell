import { OSStatus, WorkshopOrder, WorkshopSettings } from '../types';

export const WORKSHOP_TIME_ZONE = 'America/Sao_Paulo';
type Hours = NonNullable<WorkshopSettings['horario_funcionamento']>;
export type ScheduleSegment = { date: string; startMin: number; duration: number; isSpillover: boolean };
const dayKeys = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
const formatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: WORKSHOP_TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23'
});
const wallMillis = (date: Date) => {
  const parts = Object.fromEntries(formatter.formatToParts(date).map(p => [p.type, p.value]));
  return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) + date.getUTCMilliseconds();
};
const dateKey = (wall: number) => new Date(wall).toISOString().slice(0, 10);
const minutes = (value: string) => {
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(value);
  if (!match || +match[1] > 23 || +match[2] > 59) throw new Error('Expediente inválido.');
  return +match[1] * 60 + +match[2];
};

export function workshopDateTime(instant: Date) {
  const wall = new Date(wallMillis(instant)).toISOString();
  return { date: wall.slice(0, 10), time: wall.slice(11, 16) };
}

export function workshopInstant(date: string, time: string): string {
  const wall = Date.parse(date + 'T' + time + ':00Z');
  if (!Number.isFinite(wall)) throw new Error('Data ou horário inválido.');
  let instant = wall;
  for (let i = 0; i < 4; i++) instant += wall - wallMillis(new Date(instant));
  if (wallMillis(new Date(instant)) !== wall) throw new Error('Horário local inválido.');
  return new Date(instant).toISOString();
}

// Mantém a mesma divisão usada pela função SQL schedule_segments.
export function scheduleSegments(start: string, duration: number | undefined, hours?: Hours, strict = true): ScheduleSegment[] {
  const instant = new Date(start);
  if (!Number.isFinite(instant.getTime())) throw new Error('Data inválida.');
  let remaining = duration || 60;
  if (!Number.isInteger(remaining) || remaining < 1 || remaining > 525600) throw new Error('Duração inválida.');
  const wall = wallMillis(instant);
  let day = Math.floor(wall / 86400000) * 86400000;
  let startMin = (wall - day) / 60000;
  const result: ScheduleSegment[] = [];
  for (let i = 0; i < 370; i++, day += 86400000) {
    const config = hours?.[dayKeys[new Date(day).getUTCDay()]];
    if (config?.ativo === false) {
      if (i === 0 && strict) throw new Error('Oficina fechada na data selecionada.');
      continue;
    }
    const open = minutes(config?.inicio || '08:00');
    const close = minutes(config?.fim || '18:00');
    if (close <= open) throw new Error('Expediente inválido.');
    if (i === 0 && strict && (startMin < open || startMin >= close)) throw new Error('Início fora do expediente.');
    if (i > 0 || startMin < open) startMin = open;
    const used = Math.min(remaining, Math.floor(close - startMin));
    if (used > 0) {
      result.push({ date: dateKey(day), startMin, duration: used, isSpillover: result.length > 0 });
      remaining -= used;
      if (!remaining) return result;
    }
  }
  throw new Error('Não há expediente suficiente no período de 370 dias.');
}

export function findScheduleConflict(segments: ScheduleSegment[], orders: WorkshopOrder[], mechanicId: string,
  currentId: string, hours?: Hours): WorkshopOrder | undefined {
  return orders.find(order => {
    if (order.id === currentId || order.mechanicId !== mechanicId || !order.scheduledDate ||
      ![OSStatus.SCHEDULED, OSStatus.EXECUTION].includes(order.status)) return false;
    const existing = scheduleSegments(order.scheduledDate, order.estimatedDuration, hours, false);
    return segments.some(a => existing.some(b => a.date === b.date &&
      a.startMin < b.startMin + b.duration && b.startMin < a.startMin + a.duration));
  });
}

// Destaca somente a parte de cada intervalo de 15 minutos dentro da reserva.
export function scheduleSlotPreview(segments: ScheduleSegment[], date: string, minute: number,
  orders: WorkshopOrder[], mechanicId: string, currentId: string, hours?: Hours): 'selected' | 'overlap' | null {
  const segment = segments.find(s => s.date === date && minute < s.startMin + s.duration && s.startMin < minute + 15);
  if (!segment) return null;
  const startMin = Math.max(minute, segment.startMin);
  const endMin = Math.min(minute + 15, segment.startMin + segment.duration);
  const slice = [{ ...segment, startMin, duration: endMin - startMin }];
  return findScheduleConflict(slice, orders, mechanicId, currentId, hours) ? 'overlap' : 'selected';
}

export function nextFreeSchedule(start: string, duration: number, hours: Hours | undefined,
  orders: WorkshopOrder[], mechanicId: string, currentId: string): string | undefined {
  const first = new Date(start).getTime();
  for (let step = 1; step <= 90 * 24 * 4; step++) {
    const candidate = new Date(first + step * 15 * 60000).toISOString();
    try {
      const segments = scheduleSegments(candidate, duration, hours);
      if (!findScheduleConflict(segments, orders, mechanicId, currentId, hours)) return candidate;
    } catch { /* Dia fechado ou fora do expediente. */ }
  }
  return undefined;
}
