import React from 'react';
import { ChevronLeft, ChevronRight, Clock, UserRound } from 'lucide-react';
import type { Client, Mechanic, Vehicle } from '../types';
import { STATUS_CONFIG } from '../constants';
import { AgendaSlot, formatAgendaDate, formatAgendaTimeRange } from '../utils/agendaPresentation';
import { agendaDateKey } from '../utils/agendaMonth';

export default function MobileAgendaList({ date, today, slots, vehicles, clients, mechanics, filter, onFilter, onDate, onOpen }: {
  date: Date; today: Date; slots: AgendaSlot[]; vehicles: Vehicle[]; clients: Client[]; mechanics: Mechanic[];
  filter: string; onFilter: (id: string) => void; onDate: (date: Date) => void; onOpen: (slot: AgendaSlot) => void;
}) {
  const shift = (days: number) => { const next = new Date(date); next.setDate(next.getDate() + days); onDate(next); };
  const days = Array.from({ length: 7 }, (_, i) => { const day = new Date(date); day.setDate(day.getDate() + i); return day; });
  return <div className="mobile-agenda-page">
    <header><h1 className="text-2xl font-bold">Agenda</h1><p className="text-sm opacity-70">Agendamentos por dia</p></header>
    <div className="mobile-agenda-controls">
      <button type="button" aria-label="Sete dias anteriores" onClick={() => shift(-7)}><ChevronLeft size={20} /></button>
      <input type="date" aria-label="Data inicial da agenda" value={agendaDateKey(date)} onChange={e => {
        const [y, m, d] = e.target.value.split('-').map(Number); if (y && m && d) onDate(new Date(y, m - 1, d, 12));
      }} />
      <button type="button" aria-label="Próximos sete dias" onClick={() => shift(7)}><ChevronRight size={20} /></button>
      <button type="button" onClick={() => onDate(today)}>Hoje</button>
    </div>
    <select aria-label="Filtrar por mecânico" value={filter} onChange={e => onFilter(e.target.value)} className="mobile-agenda-filter">
      <option value="all">Todos os mecânicos</option>
      {mechanics.filter(m => m.active).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
    {days.map(day => {
      const key = agendaDateKey(day);
      const entries = slots.filter(s => s.date === key && (filter === 'all' || s.order.mechanicId === filter)).sort((a, b) => a.startMin - b.startMin);
      return <section key={key} className="mobile-agenda-day">
        <h2>{formatAgendaDate(key)} {key === agendaDateKey(today) && <span className="mobile-today">Hoje</span>}</h2>
        {entries.map(slot => {
          const vehicle = vehicles.find(v => v.id === slot.order.vehicleId);
          const client = clients.find(c => c.id === vehicle?.clientId);
          const mechanic = mechanics.find(m => m.id === slot.order.mechanicId);
          return <button type="button" key={`${slot.order.id}-${key}`} onClick={() => onOpen(slot)} className="mobile-agenda-entry">
            <span className="flex items-center justify-between gap-2 text-xs font-bold"><span className="flex items-center gap-1"><Clock size={14} />{formatAgendaTimeRange(slot.startMin, slot.duration)}</span>OS #{slot.order.id}</span>
            <strong>{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</strong>
            <span className="text-xs opacity-75">{vehicle?.plate || 'Sem placa'} · {client?.name || 'Cliente não informado'}</span>
            <span className="flex items-center gap-1 text-xs opacity-80"><UserRound size={14} />{mechanic?.name || 'Sem mecânico'}</span>
            <span className="text-xs font-semibold">{STATUS_CONFIG[slot.order.status].label}{slot.isSpillover ? ' · Continuação' : ''}</span>
          </button>;
        })}
        {!entries.length && <p className="text-xs opacity-60">Sem agendamentos.</p>}
      </section>;
    })}
  </div>;
}
