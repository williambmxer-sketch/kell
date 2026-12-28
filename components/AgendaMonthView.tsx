import React, { useMemo } from 'react';
import { agendaEventColorStyle, type AgendaSlot, type AgendaSlotHover } from '../utils/agendaPresentation';
import { OSStatus } from '../types';
import { agendaMonthDays, agendaMinuteLabel, agendaMonthClosedColumns, agendaMonthColumns, agendaMonthWeekdays } from '../utils/agendaMonth';
import './AgendaEventCard.css';

export default function AgendaMonthView({ date, slots, today, hours, describe, onOpen, onHover, onDay }: {
  date: Date; slots: AgendaSlot[]; today: string;
  hours?: Record<string, { ativo: boolean }>;
  describe: (slot: AgendaSlot) => { title: string; client: string; mechanic: string; mechanicColor?: string };
  onOpen: (slot: AgendaSlot) => void;
  onHover: (hover: AgendaSlotHover | null) => void;
  onDay: (date: Date) => void;
}) {
  const days = useMemo(() => agendaMonthDays(date), [date]);
  const closed = agendaMonthClosedColumns(hours);
  const gridTemplateColumns = agendaMonthColumns(closed);
  const byDay = useMemo(() => {
    const result = new Map<string, AgendaSlot[]>();
    for (const slot of slots) {
      const list = result.get(slot.date) || [];
      list.push(slot);
      result.set(slot.date, list);
    }
    for (const list of result.values()) list.sort((a, b) => a.startMin - b.startMin);
    return result;
  }, [slots]);
  return <div className="flex min-h-0 flex-1 flex-col bg-white dark:bg-dark-primary">
    <div className="grid shrink-0 border-b border-slate-300 bg-slate-100 dark:border-dark-border dark:bg-dark-card"
      style={{ gridTemplateColumns }}>
      {agendaMonthWeekdays.map(([key, label]) =>
        <div key={key} className={`py-2 text-center text-xs font-bold uppercase tracking-wide ${key === 'domingo' || key === 'sabado'
          ? 'text-slate-500 dark:text-dark-muted' : 'text-slate-600 dark:text-dark-secondary'}`}>{label}</div>)}
    </div>
    <div className="grid min-h-0 flex-1"
      style={{ gridTemplateColumns, gridTemplateRows: `repeat(${days.length / 7}, minmax(0, 1fr))` }}>
      {days.map(({ date: day, key, inMonth }, index) => {
        const events = byDay.get(key) || [];
        const isClosed = closed[index % 7];
        const isWeekend = index % 7 === 0 || index % 7 === 6;
        return <div key={key} className={`flex min-h-0 min-w-0 flex-col border-b border-r border-slate-200 p-1 dark:border-dark-border lg:p-1.5 ${!inMonth
          ? 'bg-slate-100/70 dark:bg-dark-root/50' : isWeekend ? 'bg-slate-100/50 dark:bg-dark-root/30' : ''}`}>
          <button type="button" onClick={() => onDay(day)} aria-label={`Abrir agenda de ${day.toLocaleDateString('pt-BR')}`}
            className={`mb-0.5 flex h-6 w-6 max-w-full shrink-0 items-center justify-center rounded-full text-xs font-bold ${key === today ? 'bg-slate-900 dark:bg-indigo-600 text-white' : inMonth && !isWeekend ? 'text-slate-800 dark:text-dark-text hover:bg-slate-100 dark:hover:bg-dark-card' : 'text-slate-500 dark:text-dark-muted hover:bg-slate-200 dark:hover:bg-dark-card'}`}>
            {day.getDate()}
          </button>
          <div className="min-h-0 flex-1 space-y-1 overflow-x-hidden overflow-y-auto overscroll-y-contain custom-scrollbar"
            aria-label={`Agendamentos de ${day.toLocaleDateString('pt-BR')}`} tabIndex={events.length ? 0 : undefined}>
            {events.map(slot => {
              const info = describe(slot);
              const updateHover = (event: React.MouseEvent<HTMLButtonElement>) => onHover({ slot, x: event.clientX, y: event.clientY });
              return <button key={slot.order.id} type="button" onClick={() => onOpen(slot)} aria-haspopup="dialog"
                onMouseEnter={updateHover} onMouseMove={updateHover} onMouseLeave={() => onHover(null)}
                aria-label={`${agendaMinuteLabel(slot.startMin)} · OS #${slot.order.id} · ${info.title} · ${info.client} · ${info.mechanic}`}
                className="agenda-event-card block w-full rounded px-1.5 py-0.5 text-left leading-tight"
                style={slot.order.status === OSStatus.CANCELLED ? undefined : agendaEventColorStyle(info.mechanicColor)}
                data-status={slot.order.status} data-continuation={slot.isSpillover || undefined}>
                {isClosed ? <>
                  <span className="agenda-event-time block truncate text-[10px] font-bold">{agendaMinuteLabel(slot.startMin)}</span>
                  <span className="agenda-event-number block truncate text-[10px] font-semibold">#{slot.order.id}</span>
                </> : <>
                <span className="flex min-w-0 items-baseline gap-1.5">
                  <span className="agenda-event-time shrink-0 text-[10px] font-bold">{agendaMinuteLabel(slot.startMin)}{slot.isSpillover ? ' ↪' : ''}</span>
                  <span className="agenda-event-number truncate text-[10px] font-semibold">OS #{slot.order.id}</span>
                </span>
                <span className="block truncate text-[11px] font-semibold">{info.title}</span>
                <span className="agenda-event-secondary block truncate text-[10px]">{info.client} · {info.mechanic}</span>
                </>}
              </button>;
            })}
          </div>
        </div>;
      })}
    </div>
  </div>;
}
