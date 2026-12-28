import React from 'react';
import { ArrowDown, ArrowUp, Eye } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { OSStatus, type Client, type Mechanic, type Vehicle, type WorkshopOrder } from '../types';
import { formatProductionDate } from '../utils/productionPanel';
import './ProductionOrderList.css';

interface Props {
  orders: WorkshopOrder[];
  vehicles: Vehicle[];
  clients: Client[];
  mechanics: Mechanic[];
  manual: boolean;
  onOpen: (id: string) => void;
  onPreview: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}

const StatusBadge = ({ status }: { status: OSStatus }) => (
  <span className="production-list-status" data-status={status}>
    <span aria-hidden="true" />{STATUS_CONFIG[status]?.label || status}
  </span>
);

const DateCell = ({ value, withTime = false }: { value?: string; withTime?: boolean }) => {
  const formatted = formatProductionDate(value);
  if (formatted === '—') return <span className="production-list-muted">—</span>;
  const [date, time] = formatted.split(' · ');
  return <time className="production-list-date" dateTime={value}>
    {date}{withTime && time ? ` · ${time}` : ''}
  </time>;
};

const MoveControls = ({ id, index, count, onMove }: {
  id: string; index: number; count: number; onMove: Props['onMove'];
}) => <div className="production-list-move">
  <button type="button" aria-label={`Mover OS ${id} para cima`} disabled={!index} onClick={() => onMove(id, -1)}><ArrowUp size={16} /></button>
  <button type="button" aria-label={`Mover OS ${id} para baixo`} disabled={index === count - 1} onClick={() => onMove(id, 1)}><ArrowDown size={16} /></button>
</div>;

const ProductionOrderList: React.FC<Props> = ({ orders, vehicles, clients, mechanics, manual, onOpen, onPreview, onMove }) => (
  <section className="production-order-list" aria-label="Lista de ordens de serviço">
    <header className="production-list-heading">
      <h3>Ordens de serviço</h3>
      <span>{orders.length} {orders.length === 1 ? 'registro' : 'registros'}</span>
    </header>
    {!orders.length ? <p className="production-list-empty" role="status">Nenhuma OS encontrada com estes filtros.</p> : <>
      <div className="mobile-order-cards">
        {orders.map((order, index) => {
          const vehicle = vehicles.find(v => v.id === order.vehicleId);
          const client = clients.find(c => c.id === vehicle?.clientId);
          const mechanic = mechanics.find(m => m.id === order.mechanicId);
          const priority = PRIORITY_CONFIG[order.priority];
          return <article key={order.id} className="mobile-order-card" data-status={order.status}>
            <button type="button" className="mobile-order-open" onClick={() => onOpen(order.id)}>
              <span className="mobile-order-copy">
                <span className="production-mobile-list-top"><b>OS #{order.id}</b><StatusBadge status={order.status} /></span>
                <strong>{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</strong>
                <span>{vehicle?.plate || 'Sem placa'} · {client?.name || 'Cliente não informado'}</span>
                <span>{order.scheduledDate ? 'Agendamento · ' + formatProductionDate(order.scheduledDate) : 'Entrada · ' + formatProductionDate(order.createdAt).split(' · ')[0]}{mechanic ? ' · ' + mechanic.name : ''}</span>
                <span className={`mobile-order-priority ${priority.color}`}>{priority.label}</span>
              </span>
            </button>
            <button type="button" className="production-list-preview production-mobile-preview" onClick={() => onPreview(order.id)}
              aria-label={`Visualizar detalhes da OS #${order.id}`} title="Visualizar OS"><Eye size={17} aria-hidden="true" /></button>
            {manual && <MoveControls id={order.id} index={index} count={orders.length} onMove={onMove} />}
          </article>;
        })}
      </div>
      <div className="production-table-wrap">
        <table className="production-desktop-table">
          <colgroup>
            {manual && <col className="production-col-move" />}
            {['os', 'vehicle', 'plate', 'client', 'status', 'priority', 'mechanic', 'date', 'schedule', 'action'].map((name, index) =>
              <col key={index} className={`production-col-${name}`} />)}
          </colgroup>
          <thead><tr>
            {(manual ? ['Ordem', 'OS', 'Veículo', 'Placa', 'Cliente', 'Status', 'Prioridade', 'Mecânico', 'Entrada', 'Agendamento', 'Ações'] :
              ['OS', 'Veículo', 'Placa', 'Cliente', 'Status', 'Prioridade', 'Mecânico', 'Entrada', 'Agendamento', 'Ações']).map(label =>
              <th key={label} scope="col">{label}</th>)}
          </tr></thead>
          <tbody>{orders.map((order, index) => {
            const vehicle = vehicles.find(v => v.id === order.vehicleId);
            const client = clients.find(c => c.id === vehicle?.clientId);
            const mechanic = mechanics.find(m => m.id === order.mechanicId);
            const priority = PRIORITY_CONFIG[order.priority];
            return <tr key={order.id} data-status={order.status}>
              {manual && <td><MoveControls id={order.id} index={index} count={orders.length} onMove={onMove} /></td>}
              <td><button type="button" className="production-list-os" onClick={() => onOpen(order.id)} aria-label={`Abrir OS #${order.id}`}>#{order.id}</button></td>
              <td><strong className="production-list-vehicle">{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</strong></td>
              <td>{vehicle?.plate ? <span className="production-list-plate">{vehicle.plate}</span> : <span className="production-list-muted">—</span>}</td>
              <td>{client?.name || <span className="production-list-muted">—</span>}</td>
              <td><StatusBadge status={order.status} /></td>
              <td><span className={`production-list-priority ${priority.bg} ${priority.color} ${priority.border}`}>{priority.label.replace(' Prioridade', '')}</span></td>
              <td>{mechanic?.name || <span className="production-list-muted">—</span>}</td>
              <td><DateCell value={order.createdAt} /></td>
              <td><DateCell value={order.scheduledDate} withTime /></td>
              <td><button type="button" className="production-list-preview" onClick={() => onPreview(order.id)}
                aria-label={`Visualizar detalhes da OS #${order.id}`} title="Visualizar OS"><Eye size={17} aria-hidden="true" /></button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
    </>}
  </section>
);

export default ProductionOrderList;
