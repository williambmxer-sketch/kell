import React, { useMemo } from 'react';
import type { AgendaSlot } from '../utils/agendaPresentation';
import { agendaMonthDays, agendaMinuteLabel, agendaMonthClosedColumns, agendaMonthColumns, agendaMonthWeekdays } from '../utils/agendaMonth';

export default function AgendaMonthView({ date, slots, today, hours, describe, onOpen, onDay }: {
  date: Date; slots: AgendaSlot[]; today: string;
  hours?: Record<string, { ativo: boolean }>;
  describe: (slot: AgendaSlot) => { title: string; client: string; mechanic: string };
  onOpen: (slot: AgendaSlot) => void; onDay: (date: Date) => void;
}) {
  const days = useMemo(() => agendaMonthDays(date), [date]);
  const closed = agendaMonthClosedColumns(hours);
  const gridTemplateColumns = agendaMonthColumns(closed);
  const minWidth = closed.reduce((width, isClosed) => width + (isClosed ? 54 : 110), 0);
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
  return <div className="flex h-full min-h-0 flex-col overflow-auto custom-scrollbar bg-white dark:bg-dark-primary">
    <div className="sticky top-0 z-20 grid border-b border-slate-300 dark:border-dark-border bg-slate-100 dark:bg-dark-card"
      style={{ gridTemplateColumns, minWidth }}>
      {agendaMonthWeekdays.map(([key, label]) =>
        <div key={key} className={`py-2 text-center text-xs font-bold uppercase tracking-wide ${key === 'domingo' || key === 'sabado'
          ? 'text-slate-500 dark:text-dark-muted' : 'text-slate-600 dark:text-dark-secondary'}`}>{label}</div>)}
    </div>
    <div className="grid flex-1"
      style={{ gridTemplateColumns, minWidth, gridTemplateRows: `repeat(${days.length / 7}, minmax(108px, 1fr))` }}>
      {days.map(({ date: day, key, inMonth }, index) => {
        const events = byDay.get(key) || [];
        const isClosed = closed[index % 7];
        const isWeekend = index % 7 === 0 || index % 7 === 6;
        return <div key={key} className={`flex min-h-0 min-w-0 flex-col border-b border-r border-slate-200 dark:border-dark-border p-1.5 ${!inMonth
          ? 'bg-slate-100/70 dark:bg-dark-root/50' : isWeekend ? 'bg-slate-100/50 dark:bg-dark-root/30' : ''}`}>
          <button type="button" onClick={() => onDay(day)} aria-label={`Abrir agenda de ${day.toLocaleDateString('pt-BR')}`}
            className={`mb-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${key === today ? 'bg-slate-900 dark:bg-indigo-600 text-white' : inMonth && !isWeekend ? 'text-slate-800 dark:text-dark-text hover:bg-slate-100 dark:hover:bg-dark-card' : 'text-slate-500 dark:text-dark-muted hover:bg-slate-200 dark:hover:bg-dark-card'}`}>
            {day.getDate()}
          </button>
          <div className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-y-contain custom-scrollbar"
            aria-label={`Agendamentos de ${day.toLocaleDateString('pt-BR')}`} tabIndex={events.length ? 0 : undefined}>
            {events.map(slot => {
              const info = describe(slot);
              return <button key={slot.order.id} type="button" onClick={() => onOpen(slot)}
                title={`OS #${slot.order.id} · ${info.title} · ${info.client} · ${info.mechanic}`}
                aria-label={`${agendaMinuteLabel(slot.startMin)} · OS #${slot.order.id} · ${info.title} · ${info.client} · ${info.mechanic}`}
                className="block w-full rounded border border-slate-300 dark:border-dark-border-strong bg-slate-50 dark:bg-dark-card px-1.5 py-0.5 text-left leading-tight hover:border-indigo-400 dark:hover:border-indigo-400 focus-visible:outline focus-visible:outline-2">
                {isClosed ? <>
                  <span className="block truncate text-[10px] font-bold text-indigo-700 dark:text-indigo-300">{agendaMinuteLabel(slot.startMin)}</span>
                  <span className="block truncate text-[10px] text-slate-500 dark:text-dark-muted">#{slot.order.id}</span>
                </> : <>
                <span className="flex min-w-0 items-baseline gap-1.5">
                  <span className="shrink-0 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">{agendaMinuteLabel(slot.startMin)}{slot.isSpillover ? ' ↪' : ''}</span>
                  <span className="truncate text-[10px] text-slate-500 dark:text-dark-muted">OS #{slot.order.id}</span>
                </span>
                <span className="block truncate text-[11px] font-semibold text-slate-900 dark:text-dark-text">{info.title}</span>
                <span className="block truncate text-[10px] text-slate-600 dark:text-dark-secondary">{info.client} · {info.mechanic}</span>
                </>}
              </button>;
            })}
          </div>
        </div>;
      })}
    </div>
  </div>;
}
