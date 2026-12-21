import React, { useContext, useState } from 'react';
import { WorkshopContext } from '../App';
import { OSStatus, WorkshopOrder, Priority } from '../types';
import { STATUS_CONFIG, PRIORITY_CONFIG } from '../constants';
import { Plus, Search, MoreHorizontal, Clock, CalendarClock, User as UserIcon, ArrowUp, ArrowDown, ListOrdered, Columns3, List, FileDown, Eye } from 'lucide-react';
import OSDetailsModal from './OSDetailsModal';
import AgendaOrderDetails from './AgendaOrderDetails';
import { scheduleSegments } from '../utils/mechanicScheduling';
import NewOSModal from './NewOSModal';
import ProductionOrderList from './ProductionOrderList';
import { formatProductionDate, getStageDate, matchesProductionStatus, moveProductionOrder, normalizeProductionText, productionWeekday, sortProductionOrders, type ProductionSort } from '../utils/productionPanel';
import { exportProductionReport } from '../services/productionReport';
import { useTenantSelection } from './TenantGate';
import { toast } from 'sonner';
import { useMobileLayout } from '../hooks/useMobileLayout';

const Dashboard: React.FC = () => {
  const context = useContext(WorkshopContext);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const [isNewOSModalOpen, setIsNewOSModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [mechanicFilter, setMechanicFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<OSStatus | 'all'>('all');
  const [view, setView] = useState<'kanban' | 'list'>('kanban');
  const mobile = useMobileLayout();
  const effectiveView = mobile ? 'list' : view;
  const [sort, setSort] = useState<ProductionSort>('scheduled');
  const [descending, setDescending] = useState(false);
  const [exporting, setExporting] = useState(false);
  const tenantId = useTenantSelection()?.selectedId;
  const manualKey = `kell:production-order:${tenantId || 'default'}`;
  const [manualIds, setManualIds] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(manualKey) || '[]');
      return Array.isArray(saved) ? saved.filter((id): id is string => typeof id === 'string') : [];
    } catch { return []; }
  });

  // Date Range Filter State
  const [isDateFilterEnabled, setIsDateFilterEnabled] = useState(true);
  const [dateRange, setDateRange] = useState(() => {
    const start = new Date();
    start.setDate(start.getDate() - 10);
    const end = new Date();
    end.setDate(end.getDate() + 20);
    return {
      start: start.toISOString().split('T')[0],
      end: end.toISOString().split('T')[0]
    };
  });

  const [openSortMenu, setOpenSortMenu] = useState<OSStatus | null>(null);
  const [columnSort, setColumnSort] = useState<Record<OSStatus, 'createdAt' | 'priorityAsc' | 'priorityDesc'>>({
    [OSStatus.RECEPTION]: 'createdAt',
    [OSStatus.BUDGET]: 'createdAt',
    [OSStatus.APPROVAL]: 'createdAt',
    [OSStatus.SCHEDULED]: 'createdAt',
    [OSStatus.EXECUTION]: 'createdAt',
    [OSStatus.FINISHED]: 'createdAt'
  });

  if (!context) return null;

  const { orders, vehicles, clients, mechanics, history, settings } = context;
  const historyByOrder = new Map<string, typeof history>();
  for (const event of history) {
    const events = historyByOrder.get(event.orderId) || [];
    events.push(event);
    historyByOrder.set(event.orderId, events);
  }
  const stageDateFor = (order: typeof orders[number], status: OSStatus) => getStageDate(order, historyByOrder.get(order.id) || [], status);

  // Filtrando para não exibir RECEPTION
  const columns: OSStatus[] = Object.values(OSStatus).filter(status => status !== OSStatus.RECEPTION);

  const filteredOrders = orders.filter(o => {
    const vehicle = vehicles.find(v => v.id === o.vehicleId);
    const client = vehicle ? clients.find(c => c.id === vehicle.clientId) : null;
    const searchStr = normalizeProductionText(`${o.id} ${vehicle?.brand || ''} ${vehicle?.model || ''} ${vehicle?.plate || ''} ${client?.name || ''}`);
    const matchesSearch = searchStr.includes(normalizeProductionText(searchTerm));
    const matchesMechanic = mechanicFilter === 'all' || o.mechanicId === mechanicFilter;
    const matchesStatus = matchesProductionStatus(o.status, statusFilter);
    const finishedDate = o.status === OSStatus.FINISHED ? stageDateFor(o, OSStatus.FINISHED) : null;
    const date = (finishedDate || o.scheduledDate || o.createdAt || '').slice(0, 10);
    const matchesDate = o.status !== OSStatus.FINISHED || !isDateFilterEnabled ||
      ((!dateRange.start || date >= dateRange.start) && (!dateRange.end || date <= dateRange.end));
    return matchesSearch && matchesMechanic && matchesStatus && matchesDate;
  });

  const arrivalIds = sortProductionOrders(orders, 'arrival', false, []).map(o => o.id);
  const knownIds = new Set(arrivalIds);
  const allManualIds = [...new Set([...manualIds.filter(id => knownIds.has(id)), ...arrivalIds])];
  const listOrders = sortProductionOrders(filteredOrders, sort, descending, allManualIds);
  const changeSort = (nextSort: ProductionSort) => {
    if (nextSort === 'manual' && !manualIds.length) {
      const ids = sortProductionOrders(orders, sort, descending, allManualIds).map(o => o.id);
      setManualIds(ids);
      try { localStorage.setItem(manualKey, JSON.stringify(ids)); } catch { /* armazenamento indisponível */ }
    }
    setSort(nextSort);
    setDescending(false);
  };
  const moveOrder = (id: string, direction: -1 | 1) => {
    const next = moveProductionOrder(allManualIds, listOrders.map(o => o.id), id, direction);
    setManualIds(next);
    try { localStorage.setItem(manualKey, JSON.stringify(next)); } catch { /* armazenamento indisponível */ }
  };
  const exportPdf = async () => {
    setExporting(true);
    try {
      const filterText = [
        `Status: ${statusFilter === 'all' ? 'Em andamento' : STATUS_CONFIG[statusFilter].label}`,
        `Mecânico: ${mechanics.find(m => m.id === mechanicFilter)?.name || 'Todos'}`,
        searchTerm ? `Busca: ${searchTerm}` : '',
        isDateFilterEnabled && statusFilter === OSStatus.FINISHED
          ? `Finalizados: ${dateRange.start || 'início'} a ${dateRange.end || 'hoje'}`
          : ''
      ].filter(Boolean).join(' | ');
      await exportProductionReport(listOrders, vehicles, clients, mechanics, settings?.nome_oficina || 'Oficina', filterText, statusFilter);
    } catch (error) { console.error(error); toast.error('Não foi possível exportar o PDF.'); }
    finally { setExporting(false); }
  };

  const getOrdersInStatus = (status: OSStatus) => {
    let ordersInStatus = filteredOrders.filter(o => o.status === status);

    const sortType = columnSort[status];

    // Priority weight: HIGH=3, MEDIUM=2, LOW=1
    const priorityWeight = (p: Priority): number => {
      if (p === Priority.HIGH) return 3;
      if (p === Priority.MEDIUM) return 2;
      return 1;
    };

    if (sortType === 'priorityAsc') {
      return [...ordersInStatus].sort((a, b) => priorityWeight(a.priority) - priorityWeight(b.priority));
    } else if (sortType === 'priorityDesc') {
      return [...ordersInStatus].sort((a, b) => priorityWeight(b.priority) - priorityWeight(a.priority));
    } else {
      // Default: by createdAt (most recent first)
      return [...ordersInStatus].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
  };

  const selectedOrder = orders.find(o => o.id === selectedOrderId);
  const previewOrder = orders.find(o => o.id === previewOrderId);
  const previewVehicle = previewOrder && vehicles.find(v => v.id === previewOrder.vehicleId);
  const previewClient = previewVehicle && clients.find(c => c.id === previewVehicle.clientId);
  const previewMechanic = previewOrder && mechanics.find(m => m.id === previewOrder.mechanicId);
  const previewSlot = (() => {
    if (!previewOrder?.scheduledDate) return undefined;
    try {
      const segment = scheduleSegments(previewOrder.scheduledDate, previewOrder.estimatedDuration, settings?.horario_funcionamento, false)[0];
      return segment ? { order: previewOrder, ...segment } : undefined;
    } catch { return undefined; }
  })();

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-4 lg:p-6 gap-4 transition-colors duration-300">
      <header className="shrink-0">
        <h2 className="text-2xl font-black text-slate-900 dark:text-dark-text tracking-tight">Painel de Produção</h2>
      </header>

      <div className="production-toolbar shrink-0">
        <div className="production-search production-toolbar-control">
          <Search size={16} className="shrink-0" />
          <input type="text" aria-label="Buscar por placa, cliente ou OS" placeholder="Buscar placa, cliente ou OS..."
            value={searchTerm} onChange={e => setSearchTerm(e.target.value)} />
        </div>
        <select aria-label="Filtrar por mecânico" value={mechanicFilter} onChange={e => setMechanicFilter(e.target.value)}
          className="production-toolbar-control production-mechanic">
          <option value="all">{mobile ? 'Mecânicos' : 'Todos os mecânicos'}</option>
          {mechanics.filter(m => m.active || orders.some(o => o.mechanicId === m.id)).map(m => (
            <option key={m.id} value={m.id}>{m.name}{!m.active ? ' (inativo)' : ''}</option>
          ))}
        </select>
        <select aria-label="Filtrar por status" value={statusFilter} onChange={e => setStatusFilter(e.target.value as OSStatus | 'all')}
          className="production-toolbar-control production-status">
          <option value="all">{mobile ? 'Status ativos' : 'Todos os status ativos'}</option>
          <optgroup label="Em andamento">{columns.filter(status => status !== OSStatus.FINISHED).map(status => <option key={status} value={status}>{STATUS_CONFIG[status].label}</option>)}</optgroup>
          <optgroup label="Encerradas"><option value={OSStatus.FINISHED}>{STATUS_CONFIG[OSStatus.FINISHED].label}</option></optgroup>
        </select>
        <div className={`production-toolbar-control production-dates ${mobile ? 'production-dates-mobile' : ''}`} title="Período aplicado às OS finalizadas">
          {mobile && <span className="production-date-label">Período de finalizadas</span>}
          <input type="checkbox" aria-label="Filtrar período das OS finalizadas" checked={isDateFilterEnabled}
            onChange={e => setIsDateFilterEnabled(e.target.checked)} />
          <input type="date" aria-label="Data inicial das OS finalizadas" value={dateRange.start} disabled={!isDateFilterEnabled}
            onChange={e => setDateRange(prev => ({ ...prev, start: e.target.value }))} />
          <span aria-hidden="true">–</span>
          <input type="date" aria-label="Data final das OS finalizadas" value={dateRange.end} disabled={!isDateFilterEnabled}
            onChange={e => setDateRange(prev => ({ ...prev, end: e.target.value }))} />
        </div>
        <div className="production-view-switch" role="group" aria-label="Visualização">
          {(['kanban', 'list'] as const).map(mode => <button key={mode} type="button" aria-pressed={view === mode} onClick={() => setView(mode)}>
            {mode === 'kanban' ? <Columns3 size={15} /> : <List size={15} />}{mode === 'kanban' ? 'Kanban' : 'Lista'}
          </button>)}
        </div>
        <button type="button" onClick={() => setIsNewOSModalOpen(true)} className="production-new-order">
          <Plus size={16} /> Nova OS
        </button>
      </div>

      {effectiveView === 'list' && <div className="production-list-controls flex flex-wrap items-center gap-2 shrink-0">
        <select aria-label="Ordenar lista" value={sort} onChange={e => changeSort(e.target.value as ProductionSort)}
          className="production-toolbar-control">
          <option value="arrival">Ordem de chegada</option><option value="scheduled">Agendamento</option>
          <option value="priority">Prioridade</option><option value="status">Status</option><option value="manual">Ordem manual</option>
        </select>
        {sort !== 'manual' && <button type="button" onClick={() => setDescending(value => !value)} title="Inverter ordem" aria-label="Inverter ordem"
          className="production-toolbar-control justify-center w-10">{descending ? <ArrowDown size={16} /> : <ArrowUp size={16} />}</button>}
        {sort === 'manual' && <span className="text-xs text-slate-500 dark:text-dark-muted">Use as setas nas linhas para organizar.</span>}
        <button type="button" aria-label="Exportar PDF" disabled={!listOrders.length || exporting} onClick={exportPdf}
          className="production-toolbar-control ml-auto disabled:opacity-50">
          <FileDown size={16} />{exporting ? 'Gerando...' : mobile ? 'PDF' : 'Exportar PDF'}
        </button>
      </div>}
      {effectiveView === 'list' ? <ProductionOrderList orders={listOrders} vehicles={vehicles} clients={clients} mechanics={mechanics}
        manual={sort === 'manual'} onOpen={setSelectedOrderId} onMove={moveOrder} /> :
      <div className="flex-1 overflow-x-auto overflow-y-hidden pb-4 custom-scrollbar">
        <div className="flex gap-4 h-full w-full">
          {columns.filter(status => matchesProductionStatus(status, statusFilter)).map((status) => {
            const isFinished = status === OSStatus.FINISHED;
            return (
              <div
                key={status}
                className={`flex-1 min-w-[245px] ${statusFilter !== 'all' ? 'max-w-[360px]' : ''} flex flex-col h-full rounded-2xl border transition-colors duration-300 ${isFinished
                  ? 'bg-slate-200 dark:bg-dark-root border-slate-300 dark:border-dark-border'
                  : 'bg-slate-100 dark:bg-dark-primary border-slate-200 dark:border-dark-border'
                  }`}
              >
                <div className="p-4 border-b border-slate-200 dark:border-dark-border flex items-center justify-between bg-slate-50 dark:bg-dark-primary rounded-t-2xl transition-colors">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-slate-400 dark:bg-dark-muted"></div>
                    <h3 className="font-black text-slate-700 dark:text-dark-secondary text-[10px] uppercase tracking-widest">{STATUS_CONFIG[status].label}</h3>
                    <span className="bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border text-slate-600 dark:text-dark-secondary text-[10px] px-2 py-0.5 rounded-full font-black shadow-sm transition-colors">
                      {getOrdersInStatus(status).length}
                    </span>
                  </div>
                  <div className="relative">
                    <button
                      onClick={() => setOpenSortMenu(openSortMenu === status ? null : status)}
                      className="text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary p-1 hover:bg-slate-200 dark:hover:bg-dark-elevated rounded-lg transition-all"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>

                    {openSortMenu === status && (
                      <>
                        {/* Invisible overlay to close menu when clicking outside */}
                        <div
                          className="fixed inset-0 z-40"
                          onClick={() => setOpenSortMenu(null)}
                        />
                        <div className="absolute right-0 top-full mt-1 bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border rounded-xl shadow-xl z-50 py-1 min-w-[180px] animate-in fade-in slide-in-from-top-2 duration-200">
                          <p className="text-[9px] font-black text-slate-400 mt-1 uppercase tracking-widest px-3 py-2">Ordenar por</p>
                          <button
                            onClick={() => { setColumnSort(prev => ({ ...prev, [status]: 'createdAt' })); setOpenSortMenu(null); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-dark-hover transition-colors text-left ${columnSort[status] === 'createdAt' ? 'text-slate-900 dark:text-dark-text bg-slate-100 dark:bg-dark-elevated' : 'text-slate-600 dark:text-dark-secondary'}`}
                          >
                            <ListOrdered className="w-3.5 h-3.5" />
                            Ordem de Lançamento
                          </button>
                          <button
                            onClick={() => { setColumnSort(prev => ({ ...prev, [status]: 'priorityDesc' })); setOpenSortMenu(null); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-dark-hover transition-colors text-left ${columnSort[status] === 'priorityDesc' ? 'text-slate-900 dark:text-dark-text bg-slate-100 dark:bg-dark-elevated' : 'text-slate-600 dark:text-dark-secondary'}`}
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                            Prioridade Alta → Baixa
                          </button>
                          <button
                            onClick={() => { setColumnSort(prev => ({ ...prev, [status]: 'priorityAsc' })); setOpenSortMenu(null); }}
                            className={`w-full flex items-center gap-2 px-3 py-2 text-xs font-bold hover:bg-slate-50 dark:hover:bg-dark-hover transition-colors text-left ${columnSort[status] === 'priorityAsc' ? 'text-slate-900 dark:text-dark-text bg-slate-100 dark:bg-dark-elevated' : 'text-slate-600 dark:text-dark-secondary'}`}
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                            Prioridade Baixa → Alta
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
                  {getOrdersInStatus(status).map((order) => {
                    const vehicle = vehicles.find(v => v.id === order.vehicleId);
                    const client = vehicle ? clients.find(c => c.id === vehicle.clientId) : null;
                    const priorityInfo = PRIORITY_CONFIG[order.priority];
                    const stageLabel = status === OSStatus.BUDGET ? 'Entrada' : status === OSStatus.APPROVAL ? 'Orçamento enviado' :
                      status === OSStatus.SCHEDULED ? 'Montagem' : status === OSStatus.EXECUTION ? 'Em execução' : 'Finalizado';
                    const stageDate = status === OSStatus.BUDGET ? order.createdAt : status === OSStatus.SCHEDULED ? order.scheduledDate : stageDateFor(order, status);

                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className="bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border p-4 rounded-2xl border shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-all cursor-pointer group"
                      >
                        <div className="flex justify-between items-center gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-[13px] font-bold text-slate-800 dark:border-dark-border dark:bg-dark-elevated dark:text-dark-text">OS #{order.id}</span>
                            <button type="button" aria-label={`Visualizar OS #${order.id}`} title="Visualizar OS"
                              onClick={event => { event.stopPropagation(); setPreviewOrderId(order.id); }}
                              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 dark:hover:bg-emerald-900">
                              <Eye size={17} aria-hidden="true" />
                            </button>
                          </div>
                          <div className={`rounded-md border px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide ${priorityInfo.bg} ${priorityInfo.color} ${priorityInfo.border}`}>
                            {priorityInfo.label}
                          </div>
                        </div>

                        <h4 className="font-bold text-slate-900 dark:text-dark-text group-hover:text-indigo-700 dark:group-hover:text-indigo-300 transition-colors text-sm uppercase tracking-tight">
                          {vehicle?.brand} {vehicle?.model}
                        </h4>
                        <div className="flex items-center gap-1.5 mt-1 text-slate-500 dark:text-dark-secondary">
                          <span className="text-[10px] bg-slate-100 dark:bg-dark-elevated border border-slate-200 dark:border-dark-border-strong px-1.5 py-0.5 rounded font-mono font-bold text-slate-700 dark:text-dark-secondary uppercase tracking-tighter">{vehicle?.plate}</span>
                          <span className="text-xs">•</span>
                          <span className="text-xs truncate font-medium">{client?.name}</span>
                        </div>

                          {(
                            <div className="mt-3 flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50/60 px-2 py-1.5 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/5 dark:text-emerald-300">
                              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
                                <span className="text-[10px] font-medium leading-4">{stageLabel}</span>
                                {stageDate ? <time dateTime={stageDate} className="whitespace-nowrap text-xs font-semibold leading-4 tabular-nums"><span className="mr-1 text-[9px] font-medium opacity-75">{productionWeekday(stageDate)}</span>{formatProductionDate(stageDate)}</time>
                                  : <span className="text-[10px]">Data não registrada</span>}
                              </div>
                          </div>
                        )}

                        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-dark-border flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-dark-muted">
                          <div className="flex items-center gap-1 text-[10px] font-bold">
                            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Atualizado em {formatProductionDate(order.updatedAt)}</span>
                          </div>
                          {order.items?.some(i => i.waitingForParts) ? (
                            (() => {
                              const waitingItem = order.items.find(i => i.waitingForParts);
                              const date = waitingItem?.expectedArrival ? new Date(waitingItem.expectedArrival) : null;
                              const dateStr = date ? date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '---';
                              return (
                                <div className="flex items-center gap-1.5 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 px-2 py-1 rounded-full">
                                  <Clock className="w-3 h-3 text-amber-600 dark:text-amber-300" />
                                  <span className="text-[9px] font-black text-amber-700 dark:text-amber-300 uppercase tracking-tight">Aguardando peça {dateStr}</span>
                                </div>
                              )
                            })()
                          ) : order.mechanicId ? (
                            <div className="flex items-center gap-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300 uppercase tracking-widest">
                              <UserIcon className="w-3.5 h-3.5" />
                              <span>{mechanics.find(m => m.id === order.mechanicId)?.name || 'Mecânico'}</span>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>}

      {previewOrder && <AgendaOrderDetails order={previewOrder} slot={previewSlot}
        vehicle={previewVehicle || undefined} client={previewClient || undefined} mechanic={previewMechanic || undefined}
        onDismiss={() => setPreviewOrderId(null)}
        onOpenOrder={() => { setPreviewOrderId(null); setSelectedOrderId(previewOrder.id); }} />}

      {selectedOrder && (
        <OSDetailsModal
          order={selectedOrder}
          onClose={() => setSelectedOrderId(null)}
        />
      )}

      {isNewOSModalOpen && (
        <NewOSModal onClose={() => setIsNewOSModalOpen(false)} />
      )}
    </div>
  );
};


export default Dashboard;
