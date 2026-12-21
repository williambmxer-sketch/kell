import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, CalendarClock, CarFront, ClipboardList, Clock3, FileText, ListChecks, Package, UserRound, Wrench, X } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { Client, Mechanic, Vehicle, VehicleCategory, WorkshopOrder } from '../types';
import { fetchOrderDetails } from '../services/_orders';
import { AgendaSlot, formatAgendaDate, formatAgendaDuration, formatAgendaTimeRange } from '../utils/agendaPresentation';
import MechanicAvatar from './MechanicAvatar';

interface AgendaOrderDetailsProps {
  order: WorkshopOrder;
  slot?: AgendaSlot;
  vehicle?: Vehicle;
  client?: Client;
  mechanic?: Mechanic;
  onDismiss: () => void;
  onOpenOrder?: () => void;
}

const currency = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const categories: Record<VehicleCategory, string> = {
  [VehicleCategory.PRIVATE]: 'Particular',
  [VehicleCategory.COMPANY]: 'Empresa / frota',
  [VehicleCategory.RESTORATION]: 'Restauração / premium'
};

const AgendaOrderDetails: React.FC<AgendaOrderDetailsProps> = ({ order: initialOrder, slot, vehicle, client, mechanic, onDismiss, onOpenOrder }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  // A agenda já recebe os itens junto com a OS em fetchOrders.
  const hasCachedItems = Array.isArray(initialOrder.items);
  const [freshOrder, setFreshOrder] = useState<WorkshopOrder | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>(hasCachedItems ? 'ready' : 'loading');
  const [attempt, setAttempt] = useState(0);
  const order = freshOrder?.id === initialOrder.id ? freshOrder : initialOrder;
  const priority = PRIORITY_CONFIG[order.priority];
  const items = order.items || [];
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = order.discountType === 'percent' ? subtotal * (order.discount || 0) / 100 : order.discount || 0;
  const vehicleName = [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado';
  const createdAt = new Date(order.createdAt);
  const triageDate = Number.isNaN(createdAt.getTime()) ? null : createdAt.toLocaleString('pt-BR', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  const vehicleDetails = [
    vehicle?.year ? ['Ano', String(vehicle.year)] : null,
    vehicle?.color?.trim() ? ['Cor', vehicle.color] : null,
    vehicle?.transmission?.trim() && vehicle.transmission !== 'N/A' ? ['Câmbio', vehicle.transmission] : null,
    order.km != null ? ['Quilometragem', `${order.km.toLocaleString('pt-BR')} km`] : null,
    order.fuelLevel != null ? ['Combustível', `${order.fuelLevel}%`] : null
  ].filter((entry): entry is string[] => entry !== null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  }, []);

  useEffect(() => {
    let active = true;
    if (!hasCachedItems) setLoadState('loading');
    fetchOrderDetails(initialOrder.id).then(data => {
      if (active) { setFreshOrder(data); setLoadState('ready'); }
    }).catch(error => {
      console.error('Erro ao carregar detalhes da OS', error);
      if (active && !hasCachedItems) setLoadState('error');
    });
    return () => { active = false; };
  }, [initialOrder.id, hasCachedItems, attempt]);

  return (
    <dialog ref={dialog} aria-labelledby="agenda-order-title" className="agenda-order-dialog"
      onCancel={event => { event.preventDefault(); onDismiss(); }}
      onClick={event => { if (event.target === event.currentTarget) onDismiss(); }}>
      <div className="agenda-os-layout">
        <header className="agenda-os-header">
          <div className="agenda-os-heading">
            <span className="agenda-os-document-label">Ordem de serviço</span>
            <div className="agenda-os-badges">
              <span className="agenda-os-number">OS #{order.id}</span>
              <span className="agenda-os-status">{STATUS_CONFIG[order.status].label}</span>
              <span className={`agenda-os-priority ${priority.bg} ${priority.color} ${priority.border}`}>{priority.label}</span>
            </div>
            <h2 id="agenda-order-title">{vehicleName}</h2>
            <div className="agenda-os-header-meta">
              <span><CarFront size={14} /> {vehicle?.plate || 'Sem placa'}</span>
              <span>{categories[order.category] || 'Atendimento'}</span>
              {vehicleDetails.map(([label, value]) => <span key={label}>{label} <strong>{value}</strong></span>)}
            </div>
          </div>
          <button type="button" autoFocus aria-label="Fechar detalhes" className="agenda-os-close" onClick={onDismiss}><X size={20} /></button>
        </header>

        <div className="agenda-os-body">
          <div className="agenda-os-summary">
          <section className="agenda-os-schedule" aria-label="Agendamento">
            <CalendarClock size={22} />
            <div><span className="agenda-os-label">{slot?.isSpillover ? 'Continuação do agendamento' : 'Agendamento'}</span>
              <strong>{slot ? formatAgendaDate(slot.date) : 'Sem agendamento disponível'}</strong>
              {slot && <b className="agenda-os-time">{formatAgendaTimeRange(slot.startMin, slot.duration)}</b>}
            </div>
            {order.estimatedDuration != null && <div className="agenda-os-duration"><Clock3 size={16} />
              <strong>{formatAgendaDuration(order.estimatedDuration)}</strong><span>Tempo previsto</span></div>}
          </section>

          <div className="agenda-os-people">
            <section><UserRound size={19} /><div><span className="agenda-os-label">Cliente</span>
              <strong>{client?.name || 'Não informado'}</strong>{client?.phone && <small>{client.phone}</small>}</div></section>
            <section>{mechanic ? <MechanicAvatar name={mechanic.name} color={mechanic.color} photoPath={mechanic.photoPath} className="w-9 h-9" /> : <Wrench size={19} />}
              <div><span className="agenda-os-label">Mecânico responsável</span><strong>{mechanic?.name || 'Não atribuído'}</strong></div></section>
          </div>
          </div>

          <section className="agenda-os-section agenda-os-full agenda-os-budget">
            <div className="agenda-os-budget-heading"><div><span className="agenda-os-label">Composição da ordem</span>
              <h3><Package size={18} /> Orçamento e itens <span className="agenda-os-count">{items.length}</span></h3></div>
              {loadState === 'ready' && items.length > 0 && <div className="agenda-os-budget-total"><span>Total da OS</span><strong>{currency(subtotal - discount)}</strong></div>}
            </div>
            <div className="agenda-os-budget-scroll" role="region" aria-label="Itens e observações do orçamento" tabIndex={0}>
            {loadState === 'loading' ? <p className="agenda-os-empty" role="status">Carregando itens do orçamento…</p>
              : loadState === 'error' ? <div className="agenda-os-load-error" role="alert">Não foi possível carregar o orçamento. <button type="button" onClick={() => setAttempt(n => n + 1)}>Tentar novamente</button></div>
              : items.length ? <>
              <div className="agenda-os-items">
                <div className="agenda-os-item-head"><span>Descrição</span><span>Qtd.</span><span>Total</span></div>
                {items.map(item => <div className="agenda-os-item" key={item.id}>
                  <div><strong>{item.description}</strong><small>{item.type === 'PART' ? 'Peça' : 'Serviço'} · {currency(item.price)} / un.</small>
                    {item.waitingForParts && <small>Aguardando peça{item.expectedArrival ? ` · ${item.expectedArrival}` : ''}</small>}</div>
                  <span>{item.quantity}</span><strong>{currency(item.price * item.quantity)}</strong>
                </div>)}
              </div>
            </> : <p className="agenda-os-empty">Nenhuma peça ou serviço adicionado ao orçamento.</p>}
            {order.notes?.trim() && <div className="agenda-os-texts"><div><h4>Observações do orçamento</h4><p>{order.notes}</p></div></div>}
            </div>
            {loadState === 'ready' && discount > 0 && <div className="agenda-os-totals">
              <div><span>Subtotal</span><strong>{currency(subtotal)}</strong></div>
              <div><span>Desconto</span><strong>− {currency(discount)}</strong></div>
            </div>}
          </section>

          <section className="agenda-os-section agenda-os-full agenda-os-technical">
            <h3><ClipboardList size={17} /> Informações técnicas</h3>
            <div className="agenda-os-texts">
              <div><h4>Relato do cliente</h4><p>{order.reportedFault?.trim() || 'Sem relato informado.'}</p></div>
              <div><h4>Diagnóstico técnico</h4><p>{order.diagnosis?.trim() || 'Não informado.'}</p></div>
            </div>
          </section>

          {!!order.checklist?.length && <section className="agenda-os-section">
            <h3><ListChecks size={17} /> Checklist</h3>
            <ul className="agenda-os-checklist">{order.checklist.map(item => <li key={item.id}>
              <span>{item.label}</span><small>{item.checked ? 'Concluído' : 'Pendente'}</small>
            </li>)}</ul>
          </section>}
          {!!order.documents?.length && <section className="agenda-os-section">
            <h3><FileText size={17} /> Documentos</h3>
            <ul className="agenda-os-checklist">{order.documents.map(doc => <li key={doc.id}><span>{doc.name}</span><small>{doc.type}</small></li>)}</ul>
          </section>}
        </div>
        <footer className="agenda-os-footer">
          {triageDate && <span>Triagem em {triageDate}</span>}
          <div><button type="button" className="agenda-os-secondary" onClick={onDismiss}>Fechar</button>
            {onOpenOrder && <button type="button" className="agenda-os-primary" onClick={onOpenOrder}>Abrir OS <ArrowRight size={16} /></button>}</div>
        </footer>
      </div>
    </dialog>
  );
};

export default AgendaOrderDetails;
