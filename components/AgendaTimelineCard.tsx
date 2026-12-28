import React from 'react';
import { CornerDownRight } from 'lucide-react';
import { PRIORITY_CONFIG } from '../constants';
import { OSStatus, type Client, type Mechanic, type Vehicle } from '../types';
import { agendaEventColorStyle, formatAgendaDuration, formatAgendaTimeRange, type AgendaSlot, type AgendaSlotHover } from '../utils/agendaPresentation';
import './AgendaEventCard.css';
import './AgendaTimelineCard.css';

const TIMELINE_STATUS_LABELS: Partial<Record<OSStatus, string>> = {
  [OSStatus.EXECUTION]: 'Em execução',
  [OSStatus.FINISHED]: 'Finalizado',
  [OSStatus.CANCELLED]: 'Cancelada',
};

interface AgendaTimelineCardProps {
  slot: AgendaSlot;
  vehicle?: Vehicle;
  client?: Client;
  mechanic?: Mechanic;
  compact?: boolean;
  position: React.CSSProperties;
  onOpen: (slot: AgendaSlot) => void;
  onHover: (hover: AgendaSlotHover | null) => void;
}

const AgendaTimelineCard: React.FC<AgendaTimelineCardProps> = ({ slot, vehicle, client, mechanic, compact, position, onOpen, onHover }) => {
  const { order } = slot;
  const status = TIMELINE_STATUS_LABELS[order.status];
  const priority = PRIORITY_CONFIG[order.priority];
  const vehicleName = [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado';
  const clientName = client?.name || 'Não informado';
  const mechanicName = mechanic?.name || 'Não atribuído';
  const timeRange = formatAgendaTimeRange(slot.startMin, slot.duration);
  const duration = formatAgendaDuration(slot.duration);
  const description = [
    `Abrir detalhes da OS ${order.id}`,
    status,
    vehicleName,
    vehicle?.plate && `Placa ${vehicle.plate}`,
    timeRange,
    `Duração ${duration}`,
    `Cliente ${clientName}`,
    `Mecânico ${mechanicName}`,
    priority.label,
    slot.isSpillover && 'Continuação do agendamento',
  ].filter(Boolean).join('. ');

  const updateHover = (event: React.MouseEvent<HTMLButtonElement>) => onHover({ slot, x: event.clientX, y: event.clientY });

  return (
    <button type="button" className="agenda-timeline-event" style={position} aria-label={description} aria-haspopup="dialog"
      onClick={() => onOpen(slot)} onMouseEnter={updateHover} onMouseMove={updateHover} onMouseLeave={() => onHover(null)}>
      <span className="agenda-event-card agenda-timeline-card" data-status={order.status} data-compact={compact || undefined}
        style={order.status === OSStatus.CANCELLED ? undefined : agendaEventColorStyle(mechanic?.color)}
        data-continuation={slot.isSpillover || undefined}>
        <span className="agenda-timeline-card-reference">
          <span className="agenda-event-number agenda-timeline-card-number"><span className="agenda-timeline-os-prefix">OS </span>#{order.id}</span>
          <span className="agenda-event-time agenda-timeline-card-time">
            {slot.isSpillover && <span className="agenda-timeline-card-continuation" title="Continuação do agendamento">
              <CornerDownRight size={13} aria-hidden="true" />
            </span>}
            <span>{timeRange}</span>
            <span className="agenda-timeline-card-duration">{duration}</span>
          </span>
        </span>
        {status && <span className="agenda-timeline-card-status"><span>{status}</span></span>}

        <strong className="agenda-timeline-card-vehicle">
          <span className="agenda-timeline-vehicle-name">{vehicleName}</span>
          <span className="agenda-timeline-vehicle-model">{vehicle?.model || vehicleName}</span>
        </strong>

        <span className="agenda-timeline-card-meta">
          {vehicle?.plate && <span className="agenda-timeline-card-plate">{vehicle.plate}</span>}
          <span className={`agenda-timeline-card-priority ${priority.color}`}>
            <span className="agenda-timeline-priority-label">{priority.label}</span>
            <span className="agenda-timeline-priority-short">{priority.label.split(' ')[0]}</span>
          </span>
        </span>

        <span className="agenda-timeline-card-people">
          <span className="agenda-timeline-card-person">
            <span className="agenda-timeline-person-label">Cliente</span>
            <span className="agenda-timeline-person-name">{clientName}</span>
          </span>
          <span className="agenda-timeline-card-person agenda-timeline-card-mechanic">
            <span className="agenda-timeline-person-label">Mecânico</span>
            <span className="agenda-timeline-person-name">{mechanicName}</span>
          </span>
        </span>
      </span>
    </button>
  );
};

export default AgendaTimelineCard;
