import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Client, Mechanic, Vehicle } from '../types';
import { AgendaSlot, formatAgendaDate } from '../utils/agendaPresentation';
import { agendaDateKey } from '../utils/agendaMonth';
import { groupMobileAgenda } from '../utils/mobileAgenda';
import MobileAgendaCard from './MobileAgendaCard';

export default function MobileAgendaList({ date, today, slots, vehicles, clients, mechanics, filter, onFilter, onDate, onOpen }: {
  date: Date; today: Date; slots: AgendaSlot[]; vehicles: Vehicle[]; clients: Client[]; mechanics: Mechanic[];
  filter: string; onFilter: (id: string) => void; onDate: (date: Date) => void; onOpen: (slot: AgendaSlot) => void;
}) {
  const groups = groupMobileAgenda(slots, filter);
  const start = agendaDateKey(date);
  const upcoming = groups.filter(group => group.date >= start);
  const previous = groups.filter(group => group.date < start).slice(-7);
  const page = upcoming.slice(0, 7);
  const goTo = (key: string) => {
    const [y, m, d] = key.split('-').map(Number);
    onDate(new Date(y, m - 1, d, 12));
  };
  return <div className="mobile-agenda-page">
    <header><h1 className="text-2xl font-bold">Agenda</h1><p className="text-sm opacity-70">Agendamentos</p></header>
    <div className="mobile-agenda-controls">
      <button type="button" aria-label="Agendamentos anteriores" disabled={!previous.length} onClick={() => goTo(previous[0].date)}><ChevronLeft size={20} /></button>
      <input type="date" aria-label="Data inicial da agenda" value={agendaDateKey(date)} onChange={e => {
        const [y, m, d] = e.target.value.split('-').map(Number); if (y && m && d) onDate(new Date(y, m - 1, d, 12));
      }} />
      <button type="button" aria-label="Próximos agendamentos" disabled={upcoming.length <= 7} onClick={() => goTo(upcoming[7].date)}><ChevronRight size={20} /></button>
      <button type="button" onClick={() => onDate(today)}>Hoje</button>
    </div>
    <select aria-label="Filtrar por mecânico" value={filter} onChange={e => onFilter(e.target.value)} className="mobile-agenda-filter">
      <option value="all">Todos os mecânicos</option>
      {mechanics.filter(m => m.active).map(m => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
    {!page.length && <div className="mobile-agenda-empty" role="status"><strong>Nenhum agendamento a partir desta data</strong><span>Escolha outra data ou mecânico para consultar a agenda.</span></div>}
    {page.map(({ date: key, entries }) => {
      return <section key={key} className="mobile-agenda-day">
        <h2>{formatAgendaDate(key)} {key === agendaDateKey(today) && <span className="mobile-today">Hoje</span>}</h2>
        {entries.map(slot => {
          const vehicle = vehicles.find(v => v.id === slot.order.vehicleId);
          const client = clients.find(c => c.id === vehicle?.clientId);
          const mechanic = mechanics.find(m => m.id === slot.order.mechanicId);
          return <div key={`${slot.order.id}-${key}`}><MobileAgendaCard slot={slot} vehicle={vehicle}
            client={client} mechanic={mechanic} onOpenOrder={() => onOpen(slot)} /></div>;
        })}
      </section>;
    })}
  </div>;
}
