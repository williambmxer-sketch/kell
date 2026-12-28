import React, { useId, useState } from 'react';
import { CalendarDays, ChevronDown, Clock, Eye, UserRound, Wrench } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { OSStatus, type Client, type Mechanic, type Vehicle } from '../types';
import { agendaEventColorStyle, formatAgendaDate, formatAgendaDuration, formatAgendaTimeRange, type AgendaSlot } from '../utils/agendaPresentation';
import './MobileAgendaCard.css';

export default function MobileAgendaCard({ slot, vehicle, client, mechanic, onOpenOrder }: {
  slot: AgendaSlot; vehicle?: Vehicle; client?: Client; mechanic?: Mechanic; onOpenOrder: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const vehicleName = [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado';
  return <article className="mobile-schedule-card" data-status={slot.order.status}
    style={slot.order.status === OSStatus.CANCELLED ? undefined : agendaEventColorStyle(mechanic?.color)}>
    <button type="button" className="mobile-schedule-summary" aria-expanded={expanded} aria-controls={detailsId}
      onClick={() => setExpanded(value => !value)}>
      <span className="mobile-schedule-reference">
        <span className="mobile-schedule-time"><Clock size={16} aria-hidden="true" />{formatAgendaTimeRange(slot.startMin, slot.duration)}</span>
        <span className="mobile-schedule-os">OS #{slot.order.id}</span>
      </span>
      <span className="mobile-schedule-identity">
        <span className="mobile-schedule-names">
          <strong>{vehicleName}</strong>
          <span>{client?.name || 'Cliente não informado'}{vehicle?.plate ? ` · ${vehicle.plate}` : ''}</span>
        </span>
        <ChevronDown className="mobile-schedule-chevron" size={20} aria-hidden="true" />
      </span>
      <span className="mobile-schedule-mechanic"><Wrench size={14} aria-hidden="true" />{mechanic?.name || 'Sem mecânico'}</span>
      {slot.order.status === OSStatus.CANCELLED && <span className="text-xs font-semibold text-red-600 dark:text-red-300">Cancelada</span>}
    </button>
    <div id={detailsId} className="mobile-schedule-expansion" data-expanded={expanded} inert={!expanded} aria-hidden={!expanded}>
      <div className="mobile-schedule-expansion-inner">
        <div className="mobile-schedule-details">
          <div><CalendarDays size={15} aria-hidden="true" /><span><small>Data</small>{formatAgendaDate(slot.date)}</span></div>
          <div><Clock size={15} aria-hidden="true" /><span><small>Duração prevista</small>{formatAgendaDuration(slot.duration)}</span></div>
          <div><UserRound size={15} aria-hidden="true" /><span><small>Status</small>{STATUS_CONFIG[slot.order.status].label}</span></div>
          <div><span><small>Prioridade</small>{PRIORITY_CONFIG[slot.order.priority].label}</span></div>
        </div>
        {slot.isSpillover && <p className="mobile-schedule-continuation">Continuação do agendamento</p>}
        <button type="button" className="mobile-schedule-open" onClick={onOpenOrder}>
          <Eye size={17} aria-hidden="true" /> Ver OS completa
        </button>
      </div>
    </div>
  </article>;
}
