import React from 'react';
import { CornerDownRight } from 'lucide-react';
import { PRIORITY_CONFIG } from '../constants';
import { OSStatus, type Client, type Mechanic, type Vehicle } from '../types';
import { formatAgendaDuration, formatAgendaTimeRange, type AgendaSlot } from '../utils/agendaPresentation';
import './AgendaWeekCard.css';

const WEEK_STATUS_LABELS: Partial<Record<OSStatus, string>> = {
  [OSStatus.EXECUTION]: 'Em execução',
  [OSStatus.FINISHED]: 'Finalizado',
};

interface AgendaWeekCardProps {
  slot: AgendaSlot;
  vehicle?: Vehicle;
  client?: Client;
  mechanic?: Mechanic;
  position: React.CSSProperties;
  onOpen: (slot: AgendaSlot) => void;
  onHover: (point: { x: number; y: number } | null) => void;
}

const AgendaWeekCard: React.FC<AgendaWeekCardProps> = ({ slot, vehicle, client, mechanic, position, onOpen, onHover }) => {
  const { order } = slot;
  const status = WEEK_STATUS_LABELS[order.status];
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

  const updateHover = (event: React.MouseEvent<HTMLButtonElement>) => onHover({ x: event.clientX, y: event.clientY });

  return (
    <button type="button" className="agenda-week-event" style={position} aria-label={description} aria-haspopup="dialog"
      onClick={() => onOpen(slot)} onMouseEnter={updateHover} onMouseMove={updateHover} onMouseLeave={() => onHover(null)}>
      <span className="agenda-week-card" data-status={order.status} data-continuation={slot.isSpillover || undefined}>
        <span className="agenda-week-card-reference">
          <span className="agenda-week-card-number"><span className="agenda-week-os-prefix">OS </span>#{order.id}</span>
          <span className="agenda-week-card-time">
            {slot.isSpillover && <span className="agenda-week-card-continuation" title="Continuação do agendamento">
              <CornerDownRight size={13} aria-hidden="true" />
            </span>}
            <span>{timeRange}</span>
            <span className="agenda-week-card-duration">{duration}</span>
          </span>
        </span>
        {status && <span className="agenda-week-card-status"><span>{status}</span></span>}

        <strong className="agenda-week-card-vehicle">
          <span className="agenda-week-vehicle-name">{vehicleName}</span>
          <span className="agenda-week-vehicle-model">{vehicle?.model || vehicleName}</span>
        </strong>

        <span className="agenda-week-card-meta">
          {vehicle?.plate && <span className="agenda-week-card-plate">{vehicle.plate}</span>}
          <span className={`agenda-week-card-priority ${priority.color}`}>
            <span className="agenda-week-priority-label">{priority.label}</span>
            <span className="agenda-week-priority-short">{priority.label.split(' ')[0]}</span>
          </span>
        </span>

        <span className="agenda-week-card-people">
          <span className="agenda-week-card-person">
            <span className="agenda-week-person-label">Cliente</span>
            <span className="agenda-week-person-name">{clientName}</span>
          </span>
          <span className="agenda-week-card-person">
            <span className="agenda-week-person-label">Mecânico</span>
            <span className="agenda-week-person-name">{mechanicName}</span>
          </span>
        </span>
      </span>
    </button>
  );
};

export default AgendaWeekCard;
