import React, { useContext, useState } from 'react';
import { WorkshopContext } from '../App';
import { OSStatus, WorkshopOrder, Priority } from '../types';
import { STATUS_CONFIG, PRIORITY_CONFIG } from '../constants';
import { Plus, Search, MoreHorizontal, Clock, CalendarClock, User as UserIcon, ArrowUp, ArrowDown, ListOrdered, Sparkles, Briefcase, Sun, Moon } from 'lucide-react';
import { useTheme } from '../contexts/ThemeContext';
import OSDetailsModal from './OSDetailsModal';
import NewOSModal from './NewOSModal';
import { formatScheduledDate, formatScheduledTime } from '../utils/date';

const Dashboard: React.FC = () => {
  const context = useContext(WorkshopContext);
  const { theme, toggleTheme } = useTheme();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [isNewOSModalOpen, setIsNewOSModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [mechanicFilter, setMechanicFilter] = useState<string>('all');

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

  const { orders, vehicles, clients, mechanics } = context;

  // Filtrando para não exibir RECEPTION
  const columns: OSStatus[] = Object.values(OSStatus).filter(status => status !== OSStatus.RECEPTION);

  const filteredOrders = orders.filter(o => {
    const vehicle = vehicles.find(v => v.id === o.vehicleId);
    const client = vehicle ? clients.find(c => c.id === vehicle.clientId) : null;
    const searchStr = `${o.id} ${vehicle?.model} ${vehicle?.plate} ${client?.name}`.toLowerCase();
    const matchesSearch = searchStr.includes(searchTerm.toLowerCase());
    const matchesMechanic = mechanicFilter === 'all' || o.mechanicId === mechanicFilter;

    return matchesSearch && matchesMechanic;
  });

  const getOrdersInStatus = (status: OSStatus) => {
    let ordersInStatus = filteredOrders.filter(o => o.status === status);

    // Filtro de data só na coluna Finalizado
    if (status === OSStatus.FINISHED && isDateFilterEnabled) {
      ordersInStatus = ordersInStatus.filter(o => {
        const targetDateStr = o.scheduledDate
          ? o.scheduledDate.split('T')[0]
          : o.createdAt.split('T')[0];
        return (
          (!dateRange.start || targetDateStr >= dateRange.start) &&
          (!dateRange.end || targetDateStr <= dateRange.end)
        );
      });
    }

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

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden p-6 gap-6 transition-colors duration-300">
      <header className="flex items-center justify-between shrink-0">
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-dark-text tracking-tight transition-colors">Painel de Produção</h2>
          <p className="text-slate-500 dark:text-dark-secondary text-sm font-medium">Fluxo operacional do diagnóstico à finalização.</p>
        </div>

        <div className="flex items-center gap-4">
          {/* Date Filter Inputs */}
          <div className="flex items-center gap-2 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl p-1 shadow-sm transition-opacity duration-200">
            <div className="flex items-center gap-2 px-2 border-r border-slate-200 dark:border-dark-border">
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  className="sr-only peer"
                  checked={isDateFilterEnabled}
                  onChange={(e) => setIsDateFilterEnabled(e.target.checked)}
                />
                <div className="w-7 h-4 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-300 dark:peer-focus:ring-indigo-800 rounded-full peer dark:bg-dark-elevated peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all dark:border-gray-600 peer-checked:bg-indigo-600"></div>
                <span className="ml-2 text-[10px] font-bold uppercase tracking-widest text-slate-500 dark:text-dark-secondary">
                  {isDateFilterEnabled ? 'ON' : 'OFF'}
                </span>
              </label>
            </div>
            <div className={`flex items-center gap-2 transition-opacity duration-200 ${!isDateFilterEnabled ? 'opacity-50 pointer-events-none' : 'opacity-100'}`}>
              <input
                type="date"
                value={dateRange.start}
                onChange={(e) => setDateRange(prev => ({ ...prev, start: e.target.value }))}
                className="bg-transparent border-none text-xs font-bold text-slate-600 dark:text-dark-secondary outline-none focus:ring-0 w-24 uppercase tracking-tighter text-right"
                disabled={!isDateFilterEnabled}
              />
              <span className="text-slate-300 dark:text-dark-muted">|</span>
              <input
                type="date"
                value={dateRange.end}
                onChange={(e) => setDateRange(prev => ({ ...prev, end: e.target.value }))}
                className="bg-transparent border-none text-xs font-bold text-slate-600 dark:text-dark-secondary outline-none focus:ring-0 w-24 uppercase tracking-tighter"
                disabled={!isDateFilterEnabled}
              />
            </div>
          </div>

          {/* Tema */}
          <button
            type="button"
            onClick={toggleTheme}
            title={theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
            aria-label={theme === 'dark' ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
            className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 dark:bg-dark-card dark:border-dark-border dark:text-dark-secondary hover:bg-slate-100 dark:hover:bg-dark-hover transition-colors"
          >
            {theme === 'dark' ? <Moon size={18} /> : <Sun size={18} />}
          </button>
          <select
            value={mechanicFilter}
            onChange={(e) => setMechanicFilter(e.target.value)}
            className="bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl px-3 py-2 text-xs font-bold text-slate-700 dark:text-dark-text outline-none focus:ring-2 focus:ring-indigo-500 shadow-sm transition-colors"
          >
            <option value="all">Todos os Mecânicos</option>
            {mechanics.filter(m => m.active).map(m => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar por placa, cliente ou OS..."
              className="pl-10 pr-4 py-2 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-sm w-64 focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm font-medium text-slate-900 dark:text-dark-text placeholder-slate-400"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <button
            onClick={() => setIsNewOSModalOpen(true)}
            className="bg-indigo-600 hover:bg-indigo-700 text-white px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-widest flex items-center gap-2 transition-all shadow-sm active:scale-95"
          >
            <Plus className="w-4 h-4" />
            Novo Check-in
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-x-auto overflow-y-hidden pb-4 custom-scrollbar">
        <div className="flex gap-4 h-full w-full">
          {columns.map((status) => {
            const isFinished = status === OSStatus.FINISHED;
            return (
              <div
                key={status}
                className={`flex-1 min-w-0 flex flex-col h-full rounded-2xl border transition-colors duration-300 ${isFinished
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

                    return (
                      <div
                        key={order.id}
                        onClick={() => setSelectedOrderId(order.id)}
                        className="bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border p-4 rounded-2xl border shadow-sm hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-500/50 transition-all cursor-pointer group"
                      >
                        <div className="flex justify-between items-start mb-2">
                          <span className={`text-[10px] font-black border px-2 py-0.5 rounded uppercase tracking-tighter ${priorityInfo.bg} ${priorityInfo.color} ${priorityInfo.border}`}>OS: #{order.id}</span>
                          <div className="text-[9px] font-bold py-0.5 text-slate-500 dark:text-dark-muted uppercase tracking-wider">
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

                          {order.scheduledDate && (
                            <div className="mt-3 flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50/60 px-2 py-1.5 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/5 dark:text-emerald-300">
                              <CalendarClock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="text-[10px] font-medium leading-4">
                                {order.status === OSStatus.FINISHED ? 'Finalizado' :
                                  order.status === OSStatus.SCHEDULED ? 'Montagem' :
                                    order.status === OSStatus.EXECUTION ? 'Execução' :
                                      order.status === OSStatus.BUDGET ? 'Orçamento' : 'Previsão'}
                              </span>
                              <time dateTime={order.scheduledDate} className="ml-auto whitespace-nowrap text-xs font-semibold leading-4 tabular-nums">
                                {formatScheduledDate(order.scheduledDate)} <span aria-hidden="true">·</span> {formatScheduledTime(order.scheduledDate)}
                              </time>
                          </div>
                        )}

                        <div className="mt-4 pt-4 border-t border-slate-200 dark:border-dark-border flex items-center justify-between text-slate-400 dark:text-dark-muted">
                          <div className="flex items-center gap-1 text-[10px] font-bold">
                            <Clock className="w-3.5 h-3.5" />
                            <span>{new Date(order.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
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
      </div>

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
