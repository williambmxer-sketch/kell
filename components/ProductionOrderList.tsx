import React from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import type { Client, Mechanic, Vehicle, WorkshopOrder } from '../types';
import { formatProductionDate } from '../utils/productionPanel';

interface Props {
  orders: WorkshopOrder[];
  vehicles: Vehicle[];
  clients: Client[];
  mechanics: Mechanic[];
  manual: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, direction: -1 | 1) => void;
}

const ProductionOrderList: React.FC<Props> = ({ orders, vehicles, clients, mechanics, manual, onOpen, onMove }) => (
  <div className="production-order-list flex-1 min-h-0 overflow-auto rounded-2xl border border-slate-200 bg-white dark:border-dark-border dark:bg-dark-card custom-scrollbar">
    <div className="mobile-order-cards">
      {orders.map((order, index) => {
        const vehicle = vehicles.find(v => v.id === order.vehicleId);
        const client = clients.find(c => c.id === vehicle?.clientId);
        const mechanic = mechanics.find(m => m.id === order.mechanicId);
        const priority = PRIORITY_CONFIG[order.priority];
        return <article key={order.id} className="mobile-order-card">
          <button type="button" className="mobile-order-open" onClick={() => onOpen(order.id)}>
            <span className="flex items-center justify-between gap-2"><span className="font-bold text-xs">OS #{order.id}</span>
              <span className={`rounded border px-2 py-0.5 text-[10px] font-bold ${priority.bg} ${priority.color} ${priority.border}`}>{priority.label}</span></span>
            <strong className="block text-base leading-tight">{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</strong>
            <span className="text-xs opacity-75">{vehicle?.plate || 'Sem placa'} · {client?.name || 'Cliente não informado'}</span>
            <span className="mobile-order-status">{STATUS_CONFIG[order.status]?.label || order.status}</span>
            <span className="text-xs opacity-80">Mecânico · {mechanic?.name || 'Não definido'}</span>
            <span className="text-xs opacity-80">{order.scheduledDate ? 'Agendamento · ' + formatProductionDate(order.scheduledDate) : 'Entrada · ' + formatProductionDate(order.createdAt)}</span>
          </button>
          {manual && <div className="flex gap-2 px-3 pb-3">
            <button type="button" aria-label={`Mover OS ${order.id} para cima`} disabled={!index} onClick={() => onMove(order.id, -1)}><ArrowUp size={18} /></button>
            <button type="button" aria-label={`Mover OS ${order.id} para baixo`} disabled={index === orders.length - 1} onClick={() => onMove(order.id, 1)}><ArrowDown size={18} /></button>
          </div>}
        </article>;
      })}
      {!orders.length && <p className="p-6 text-center text-sm">Nenhuma OS encontrada com estes filtros.</p>}
    </div>
    <table className="production-desktop-table w-full min-w-[850px] text-left text-sm text-slate-700 dark:text-dark-secondary">
      <thead className="sticky top-0 z-10 bg-slate-100 text-[11px] uppercase tracking-wide text-slate-600 dark:bg-dark-elevated dark:text-dark-secondary">
        <tr>{(manual ? ['Ordem', 'OS', 'Veículo / placa', 'Cliente', 'Status', 'Prioridade', 'Mecânico', 'Entrada', 'Agendamento'] : ['OS', 'Veículo / placa', 'Cliente', 'Status', 'Prioridade', 'Mecânico', 'Entrada', 'Agendamento']).map(label =>
          <th key={label} className="px-3 py-3 font-bold">{label}</th>)}</tr>
      </thead>
      <tbody>
        {orders.map((order, index) => {
          const vehicle = vehicles.find(v => v.id === order.vehicleId);
          const client = clients.find(c => c.id === vehicle?.clientId);
          const mechanic = mechanics.find(m => m.id === order.mechanicId);
          const priority = PRIORITY_CONFIG[order.priority];
          return <tr key={order.id} className="border-t border-slate-200 hover:bg-slate-50 dark:border-dark-border dark:hover:bg-dark-hover">
            {manual && <td className="px-3 py-3"><div className="flex gap-1">
              <button type="button" aria-label={`Mover OS ${order.id} para cima`} disabled={index === 0} onClick={() => onMove(order.id, -1)} className="rounded p-1 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-dark-elevated"><ArrowUp size={16} /></button>
              <button type="button" aria-label={`Mover OS ${order.id} para baixo`} disabled={index === orders.length - 1} onClick={() => onMove(order.id, 1)} className="rounded p-1 hover:bg-slate-200 disabled:opacity-30 dark:hover:bg-dark-elevated"><ArrowDown size={16} /></button>
            </div></td>}
            <td className="px-3 py-3"><button type="button" onClick={() => onOpen(order.id)} className="font-bold underline-offset-4 hover:underline text-indigo-700 dark:text-indigo-300">#{order.id}</button></td>
            <td className="px-3 py-3"><span className="block font-semibold text-slate-900 dark:text-dark-text">{vehicle?.brand} {vehicle?.model}</span><span className="text-xs">{vehicle?.plate || '—'}</span></td>
            <td className="px-3 py-3">{client?.name || '—'}</td>
            <td className="px-3 py-3">{STATUS_CONFIG[order.status]?.label || order.status}</td>
            <td className="px-3 py-3"><span className={`rounded border px-2 py-1 text-xs font-semibold whitespace-nowrap ${priority.bg} ${priority.color} ${priority.border}`}>{priority.label.replace(' Prioridade', '')}</span></td>
            <td className="px-3 py-3">{mechanic?.name || '—'}</td>
            <td className="px-3 py-3 whitespace-nowrap tabular-nums">{formatProductionDate(order.createdAt)}</td>
            <td className="px-3 py-3 whitespace-nowrap tabular-nums">{formatProductionDate(order.scheduledDate)}</td>
          </tr>;
        })}
        {!orders.length && <tr><td colSpan={manual ? 9 : 8} className="px-4 py-12 text-center">Nenhuma OS encontrada com estes filtros.</td></tr>}
      </tbody>
    </table>
  </div>
);

export default ProductionOrderList;
