import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CarFront, ChevronDown, ChevronUp, Gauge } from 'lucide-react';
import { STATUS_CONFIG } from '../constants';
import { OSStatus } from '../types';
import type { OrderHistory, WorkshopOrder } from '../types';
import { fetchOrderCompletionDates, fetchVehicleVisits } from '../services/supabase';
import type { VehicleVisit } from '../services/_orders';
import { formatVisitTimestamp, getOrderCompletionDates } from '../utils/vehicleVisitDates';

interface VehicleOrderHistoryProps {
  currentOrder: WorkshopOrder;
  orders: WorkshopOrder[];
  history: OrderHistory[];
}

const VisitSummary: React.FC<{
  visit: VehicleVisit;
  isCurrent?: boolean;
  completedAt?: string;
  completionState: 'loading' | 'error' | 'ready';
}> = ({ visit, isCurrent = false, completedAt, completionState }) => {
  const [expanded, setExpanded] = useState(false);
  const entryLabel = formatVisitTimestamp(visit.createdAt);
  const completionLabel = formatVisitTimestamp(completedAt);
  const items = visit.items.map(item => item.description?.trim()).filter(Boolean).join(', ');
  const fields = [
    { label: 'Relato', value: visit.reportedFault?.trim() },
    { label: 'Diagnóstico', value: visit.diagnosis?.trim() },
    { label: 'Itens da OS', value: items }
  ].filter(field => field.value);
  const canExpand = fields.some(field => (field.value?.length || 0) > 120 || field.value?.includes('\n'));

  return (
    <li className="border-b border-slate-200 dark:border-dark-border py-3 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-slate-900 dark:text-dark-text">OS #{visit.id}</span>
          {isCurrent && <span className="rounded-md bg-emerald-50 dark:bg-emerald-500/10 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">OS atual</span>}
        </div>
        <span className="rounded-md bg-slate-100 dark:bg-dark-elevated px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-dark-secondary">
          {STATUS_CONFIG[visit.status]?.label || visit.status}
        </span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-dark-secondary">
        <span className="inline-flex items-center gap-1" title="Data de abertura da OS">
          <CalendarDays className="h-3.5 w-3.5 text-slate-500 dark:text-dark-muted" aria-hidden="true" />
          <span className="font-semibold">Entrada</span> {entryLabel || 'não registrada'}
        </span>
        {visit.status === OSStatus.FINISHED && (
          <span>
            <span className="font-semibold">Finalização</span>{' '}
            {completionLabel || (completionState === 'loading' ? 'em consulta' : completionState === 'error' ? 'indisponível' : 'não registrada')}
          </span>
        )}
      </div>
      {Number.isFinite(visit.km) && (
        <p className="mt-1 inline-flex items-center gap-1 text-xs text-slate-600 dark:text-dark-muted">
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          {visit.km.toLocaleString('pt-BR')} km
        </p>
      )}
      {fields.length ? (
        <div className="mt-1.5 space-y-1">
          {fields.map(field => (
            <p key={field.label} className={`whitespace-pre-line break-words text-xs leading-5 text-slate-700 dark:text-dark-secondary ${!expanded && canExpand ? 'line-clamp-2' : ''}`}>
              <span className="font-semibold text-slate-800 dark:text-dark-text">{field.label} · </span>{field.value}
            </p>
          ))}
          {canExpand && (
            <button type="button" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}
              className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 dark:text-dark-secondary hover:text-slate-900 dark:hover:text-dark-text">
              {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              {expanded ? 'Recolher' : 'Ver resumo completo'}
            </button>
          )}
        </div>
      ) : <p className="mt-1 text-xs text-slate-600 dark:text-dark-muted">Sem detalhes registrados nesta OS.</p>}
    </li>
  );
};

const VehicleOrderHistory: React.FC<VehicleOrderHistoryProps> = ({ currentOrder, orders, history }) => {
  const { vehicleId, id: currentOrderId, createdAt: currentCreatedAt } = currentOrder;
  const includeCurrent = currentOrder.status === OSStatus.FINISHED;
  const [visits, setVisits] = useState<VehicleVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [completionDates, setCompletionDates] = useState<Map<string, string>>(new Map());
  const [completionState, setCompletionState] = useState<'loading' | 'error' | 'ready'>('loading');
  const [completionAttempt, setCompletionAttempt] = useState(0);
  const cachedVisits = useMemo(() => orders
    .filter(order => order.vehicleId === vehicleId && order.id !== currentOrderId &&
      Number.isFinite(Date.parse(currentCreatedAt)) && Date.parse(order.createdAt) < Date.parse(currentCreatedAt))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)), [orders, vehicleId, currentOrderId, currentCreatedAt]);
  const displayedVisits = loading || error ? cachedVisits : visits;
  const cachedCompletionDates = useMemo(() => getOrderCompletionDates(history), [history]);
  const pendingIds = useMemo(() => [...new Set([
    ...(includeCurrent ? [currentOrderId] : []),
    ...displayedVisits.filter(visit => visit.status === OSStatus.FINISHED).map(visit => visit.id)
  ])].filter(id => !cachedCompletionDates.has(id)), [includeCurrent, currentOrderId, displayedVisits, cachedCompletionDates]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(false);
    fetchVehicleVisits(vehicleId, currentOrderId, currentCreatedAt)
      .then(data => { if (!cancelled) setVisits(data); })
      .catch(() => { if (!cancelled) setError(true); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [vehicleId, currentOrderId, currentCreatedAt, attempt]);

  useEffect(() => {
    let cancelled = false;
    if (!pendingIds.length) {
      setCompletionState('ready');
      return;
    }
    setCompletionState('loading');
    fetchOrderCompletionDates(pendingIds)
      .then(dates => { if (!cancelled) { setCompletionDates(previous => new Map([...previous, ...dates])); setCompletionState('ready'); } })
      .catch(() => { if (!cancelled) setCompletionState('error'); });
    return () => { cancelled = true; };
  }, [pendingIds, completionAttempt]);

  const total = displayedVisits.length + (includeCurrent ? 1 : 0);
  const completionDate = (id: string) => cachedCompletionDates.get(id) || completionDates.get(id);

  return (
    <section aria-label="Histórico do veículo">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-dark-text">
          <CarFront className="h-4 w-4 text-slate-500 dark:text-dark-muted" aria-hidden="true" />
          Visitas do veículo
        </h3>
        {!loading && !error && <span className="text-xs text-slate-600 dark:text-dark-muted">{total} {total === 1 ? 'registro' : 'registros'}</span>}
      </div>
      {(includeCurrent || displayedVisits.length > 0) && (
        <ol>
          {includeCurrent && <VisitSummary visit={{ ...currentOrder, items: currentOrder.items || [] }} isCurrent
            completedAt={completionDate(currentOrderId)} completionState={completionState} />}
          {displayedVisits.map(visit => <VisitSummary key={visit.id} visit={{ ...visit, items: visit.items || [] }}
            completedAt={completionDate(visit.id)} completionState={completionState} />)}
        </ol>
      )}
      {completionState === 'error' && <p role="alert" className="py-2 text-xs text-slate-600 dark:text-dark-secondary">
        Não foi possível consultar as finalizações.{' '}
        <button type="button" className="font-semibold underline" onClick={() => setCompletionAttempt(value => value + 1)}>Tentar novamente</button>
      </p>}
      {loading && total === 0 ? <p role="status" className="py-3 text-xs text-slate-600 dark:text-dark-muted">Carregando visitas anteriores...</p> :
        error ? <div role="alert" className="py-3 text-xs text-slate-600 dark:text-dark-secondary">
          Não foi possível carregar as visitas anteriores.{' '}
          <button type="button" onClick={() => setAttempt(value => value + 1)} className="font-semibold underline">Tentar novamente</button>
        </div> :
          total === 0 &&
            <p className="py-3 text-xs text-slate-600 dark:text-dark-muted">Nenhuma OS anterior vinculada a este veículo.</p>}
    </section>
  );
};

export default VehicleOrderHistory;
