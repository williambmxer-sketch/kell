import React, { useEffect, useRef } from 'react';
import { ArrowRight, CalendarClock, CarFront, ClipboardList, Clock3, UserRound, Wrench, X } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { Client, Mechanic, Vehicle } from '../types';
import { AgendaSlot, formatAgendaDate, formatAgendaDuration, formatAgendaTimeRange } from '../utils/agendaPresentation';
import MechanicAvatar from './MechanicAvatar';

interface AgendaOrderDetailsProps {
  slot: AgendaSlot;
  vehicle?: Vehicle;
  client?: Client;
  mechanic?: Mechanic;
  onDismiss: () => void;
  onOpenOrder?: () => void;
}

const AgendaOrderDetails: React.FC<AgendaOrderDetailsProps> = ({ slot, vehicle, client, mechanic, onDismiss, onOpenOrder }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const { order } = slot;
  const priority = PRIORITY_CONFIG[order.priority];
  const vehicleName = [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado';
  const vehicleDetails = [
    vehicle?.year ? { label: 'Ano', value: String(vehicle.year) } : null,
    vehicle?.color?.trim() ? { label: 'Cor', value: vehicle.color } : null,
    vehicle?.transmission?.trim() && vehicle.transmission !== 'N/A' ? { label: 'Câmbio', value: vehicle.transmission } : null
  ].filter((item): item is { label: string; value: string } => Boolean(item));
  const createdAt = new Date(order.createdAt);
  const triageDate = Number.isNaN(createdAt.getTime()) ? null : createdAt.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="agenda-order-title" className="agenda-order-dialog w-full max-w-xl p-0 overflow-hidden rounded-2xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card text-slate-900 dark:text-dark-text shadow-2xl"
      onCancel={event => { event.preventDefault(); onDismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) onDismiss(); }}>
      <div className="flex flex-col max-h-[90vh]">
        <header className="shrink-0 px-5 sm:px-6 pt-5 pb-4 border-b border-slate-200 dark:border-dark-border">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span title={priority.label} className={`px-2 py-1 rounded-md border text-xs font-bold ${priority.bg} ${priority.color} ${priority.border}`}>OS #{order.id}</span>
                <span className="px-2 py-1 rounded-md bg-slate-100 dark:bg-dark-elevated text-slate-700 dark:text-dark-secondary text-xs font-semibold">{STATUS_CONFIG[order.status].label}</span>
                <span className="text-xs font-medium text-slate-600 dark:text-dark-muted">{priority.label}</span>
              </div>
              <h2 id="agenda-order-title" className="text-xl sm:text-2xl font-bold leading-tight break-words">{vehicleName}</h2>
              {vehicle?.plate && <p className="mt-1 text-sm font-mono font-semibold text-slate-600 dark:text-dark-secondary">{vehicle.plate}</p>}
            </div>
            <button type="button" autoFocus aria-label="Fechar detalhes" onClick={onDismiss}
              className="p-2 rounded-lg text-slate-600 dark:text-dark-secondary hover:bg-slate-100 dark:hover:bg-dark-elevated focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500">
              <X size={20} />
            </button>
          </div>
        </header>

        <div className="overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-5">
          <section aria-label="Horário do agendamento" className="flex items-center gap-3 rounded-xl border border-slate-200 dark:border-dark-border bg-slate-50 dark:bg-dark-primary p-4">
            <span className="p-2.5 rounded-lg bg-slate-200 dark:bg-dark-elevated text-slate-700 dark:text-dark-secondary shrink-0"><CalendarClock size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-600 dark:text-dark-muted">{slot.isSpillover ? 'Continuação do agendamento' : 'Agendamento'}</p>
              <p className="font-semibold text-sm">{formatAgendaDate(slot.date)}</p>
              <p className="font-bold text-lg leading-tight mt-0.5">{formatAgendaTimeRange(slot.startMin, slot.duration)}</p>
            </div>
            {order.estimatedDuration != null && <div className="text-right text-xs text-slate-600 dark:text-dark-muted shrink-0">
              <Clock3 size={15} className="ml-auto mb-1" />
              <span className="font-semibold">{formatAgendaDuration(order.estimatedDuration)}</span>
              <p>Previsto</p>
            </div>}
          </section>

          <section aria-label="Cliente e mecânico" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <span className="p-2 rounded-lg bg-slate-100 dark:bg-dark-elevated text-slate-600 dark:text-dark-secondary shrink-0"><UserRound size={17} /></span>
              <div className="min-w-0"><p className="text-xs text-slate-600 dark:text-dark-muted">Cliente</p>
                <p className="text-sm font-semibold break-words">{client?.name || 'Não informado'}</p></div>
            </div>
            <div className="flex items-start gap-3 min-w-0">
              {mechanic ? <MechanicAvatar name={mechanic.name} color={mechanic.color} photoPath={mechanic.photoPath} className="w-9 h-9" />
                : <span className="p-2 rounded-lg bg-slate-100 dark:bg-dark-elevated text-slate-600 dark:text-dark-secondary shrink-0"><Wrench size={17} /></span>}
              <div className="min-w-0"><p className="text-xs text-slate-600 dark:text-dark-muted">Mecânico responsável</p>
                <p className="text-sm font-semibold break-words">{mechanic?.name || 'Não atribuído'}</p></div>
            </div>
          </section>

          {vehicleDetails.length > 0 && <section className="border-t border-slate-200 dark:border-dark-border pt-4">
            <h3 className="flex items-center gap-2 text-sm font-semibold mb-2"><CarFront size={16} className="text-slate-600 dark:text-dark-muted" /> Dados do veículo</h3>
            <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
              {vehicleDetails.map(item => <div key={item.label} className="flex gap-1.5"><dt className="text-slate-600 dark:text-dark-muted">{item.label}</dt><dd className="font-semibold">{item.value}</dd></div>)}
            </dl>
          </section>}

          <section className="border-t border-slate-200 dark:border-dark-border pt-4 space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-semibold"><ClipboardList size={16} className="text-slate-600 dark:text-dark-muted" /> Informações da OS</h3>
            <div><h4 className="text-xs font-semibold text-slate-600 dark:text-dark-muted mb-1">Relato do cliente</h4>
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{order.reportedFault?.trim() || 'Sem relato informado.'}</p></div>
            <div><h4 className="text-xs font-semibold text-slate-600 dark:text-dark-muted mb-1">Diagnóstico técnico</h4>
              <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">{order.diagnosis?.trim() || 'Não informado.'}</p></div>
          </section>
        </div>

        <footer className="shrink-0 flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3 border-t border-slate-200 dark:border-dark-border bg-slate-50 dark:bg-dark-primary">
          {triageDate && <p className="text-xs text-slate-600 dark:text-dark-muted">Triagem em {triageDate}</p>}
          {onOpenOrder && <button type="button" onClick={onOpenOrder} className="agenda-open-order">Abrir OS <ArrowRight size={16} /></button>}
          <button type="button" onClick={onDismiss} className="ml-auto px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white dark:bg-dark-elevated dark:hover:bg-dark-border-strong text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500">Fechar</button>
        </footer>
      </div>
    </dialog>
  );
};

export default AgendaOrderDetails;
