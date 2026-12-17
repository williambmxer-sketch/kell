import React, { useMemo } from 'react';
import type { AgendaSlot } from '../utils/agendaPresentation';
import { agendaMonthDays, agendaMinuteLabel } from '../utils/agendaMonth';

export default function AgendaMonthView({ date, slots, today, describe, onOpen, onDay }: {
  date: Date; slots: AgendaSlot[]; today: string;
  describe: (slot: AgendaSlot) => { title: string; client: string; mechanic: string };
  onOpen: (slot: AgendaSlot) => void; onDay: (date: Date) => void;
}) {
  const days = useMemo(() => agendaMonthDays(date), [date]);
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
    <div className="sticky top-0 z-20 grid min-w-[840px] grid-cols-7 border-b border-slate-300 dark:border-dark-border bg-slate-100 dark:bg-dark-card">
      {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map(day =>
        <div key={day} className="py-2 text-center text-xs font-bold uppercase tracking-wide text-slate-600 dark:text-dark-secondary">{day}</div>)}
    </div>
    <div className="grid min-w-[840px] flex-1 grid-cols-7 auto-rows-[minmax(125px,auto)]">
      {days.map(({ date: day, key, inMonth }) => {
        const events = byDay.get(key) || [];
        return <div key={key} className={`min-w-0 border-b border-r border-slate-200 dark:border-dark-border p-1.5 ${inMonth ? '' : 'bg-slate-100/70 dark:bg-dark-root/50'}`}>
          <button type="button" onClick={() => onDay(day)} aria-label={`Abrir agenda de ${day.toLocaleDateString('pt-BR')}`}
            className={`mb-1 flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${key === today ? 'bg-slate-900 dark:bg-indigo-600 text-white' : inMonth ? 'text-slate-800 dark:text-dark-text hover:bg-slate-100 dark:hover:bg-dark-card' : 'text-slate-400 dark:text-dark-muted'}`}>
            {day.getDate()}
          </button>
          <div className="space-y-1">
            {events.map(slot => {
              const info = describe(slot);
              return <button key={slot.order.id} type="button" onClick={() => onOpen(slot)}
                title={`OS #${slot.order.id} · ${info.title} · ${info.client} · ${info.mechanic}`}
                className="block w-full rounded-md border border-slate-300 dark:border-dark-border-strong bg-slate-50 dark:bg-dark-card px-1.5 py-1 text-left hover:border-indigo-400 dark:hover:border-indigo-400 focus-visible:outline focus-visible:outline-2">
                <span className="block truncate text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                  {agendaMinuteLabel(slot.startMin)} · OS #{slot.order.id}{slot.isSpillover ? ' ↪' : ''}
                </span>
                <span className="block truncate text-xs font-semibold text-slate-900 dark:text-dark-text">{info.title}</span>
                <span className="block truncate text-[10px] text-slate-600 dark:text-dark-secondary">{info.client}</span>
                <span className="block truncate text-[10px] text-slate-500 dark:text-dark-muted">{info.mechanic}</span>
              </button>;
            })}
          </div>
        </div>;
      })}
    </div>
  </div>;
}
