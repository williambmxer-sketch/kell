import React from 'react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { Client, Mechanic, Vehicle } from '../types';
import { AgendaSlot, formatAgendaTimeRange } from '../utils/agendaPresentation';

interface AgendaOrderTooltipProps {
  slot: AgendaSlot;
  vehicle?: Vehicle;
  client?: Client;
  mechanic?: Mechanic;
}

const AgendaOrderTooltip: React.FC<AgendaOrderTooltipProps> = ({ slot, vehicle, client, mechanic }) => {
  const priority = PRIORITY_CONFIG[slot.order.priority];
  return (
    <div className="w-64 max-w-[calc(100vw-1rem)] rounded-xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card text-slate-900 dark:text-dark-text shadow-xl p-3 text-left">
      <div className="flex items-center gap-2 mb-2">
        <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${priority.bg} ${priority.color} ${priority.border}`}>OS #{slot.order.id}</span>
        {slot.isSpillover && <span className="text-xs text-slate-600 dark:text-dark-muted">Continuação</span>}
      </div>
      <p className="font-semibold text-sm break-words">{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</p>
      {vehicle?.plate && <p className="font-mono text-xs text-slate-600 dark:text-dark-secondary">{vehicle.plate}</p>}
      <dl className="mt-2 pt-2 border-t border-slate-200 dark:border-dark-border space-y-1 text-xs">
        {[
          ['Horário', formatAgendaTimeRange(slot.startMin, slot.duration)],
          ['Cliente', client?.name || 'Não informado'],
          ['Mecânico', mechanic?.name || 'Não atribuído'],
          ['Status', STATUS_CONFIG[slot.order.status].label]
        ].map(([label, value]) => <div key={label} className="flex gap-2">
          <dt className="text-slate-600 dark:text-dark-muted shrink-0">{label}</dt>
          <dd className="font-medium break-words min-w-0">{value}</dd>
        </div>)}
      </dl>
    </div>
  );
};

export default AgendaOrderTooltip;
