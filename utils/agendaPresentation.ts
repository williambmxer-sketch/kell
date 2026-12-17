import type { CSSProperties } from 'react';
import type { WorkshopOrder } from '../types';
import { isMechanicColor } from './mechanicAppearance';

export interface AgendaSlot {
  order: WorkshopOrder;
  date: string;
  startMin: number;
  duration: number;
  isSpillover: boolean;
}

export interface AgendaSlotHover {
  slot: AgendaSlot;
  x: number;
  y: number;
}

export const agendaEventColorStyle = (
  mechanicColor?: string
): (CSSProperties & { '--agenda-card-tint': string }) | undefined => {
  if (!mechanicColor || !isMechanicColor(mechanicColor)) return undefined;
  return { '--agenda-card-tint': mechanicColor };
};

export const formatAgendaDate = (date: string): string => {
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return 'Data não informada';
  const formatted = new Date(year, month - 1, day).toLocaleDateString('pt-BR', {
    weekday: 'short', day: '2-digit', month: 'short', year: 'numeric'
  });
  return formatted.charAt(0).toLocaleUpperCase('pt-BR') + formatted.slice(1);
};

const formatMinutes = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const remainder = Math.floor(minutes % 60);
  return `${String(hours).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`;
};

export const formatAgendaTimeRange = (startMin: number, duration: number): string =>
  `${formatMinutes(startMin)} – ${formatMinutes(startMin + duration)}`;

export const formatAgendaDuration = (minutes: number): string => {
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return [hours ? `${hours}h` : '', remainder ? `${remainder}min` : ''].filter(Boolean).join(' ') || '0min';
};
