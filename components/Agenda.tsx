
import React, { useContext, useState, useMemo, useEffect } from 'react';
import { WorkshopContext } from '../App';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import { ChevronLeft, ChevronRight, Clock, LayoutGrid, CalendarDays, CalendarRange, User as UserIcon } from 'lucide-react';
import { OSStatus } from '../types';
import { AgendaSlot } from '../utils/agendaPresentation';
import MechanicAvatar from './MechanicAvatar';
import AgendaOrderDetails from './AgendaOrderDetails';
import AgendaOrderTooltip from './AgendaOrderTooltip';
import { scheduleSegments, workshopDateTime } from '../utils/mechanicScheduling';
import AgendaMonthView from './AgendaMonthView';
import { agendaDateKey } from '../utils/agendaMonth';
import { useMobileLayout } from '../hooks/useMobileLayout';
import MobileAgendaList from './MobileAgendaList';
import OSDetailsModal from './OSDetailsModal';

type ViewMode = 'day' | 'week' | 'month';

const QuarterHourLines = () => <>
  <span className="absolute inset-y-0 left-1/4 border-l border-dashed border-slate-200/70 dark:border-dark-border/40" />
  <span className="absolute inset-y-0 left-1/2 border-l border-slate-200 dark:border-dark-border/60" />
  <span className="absolute inset-y-0 left-3/4 border-l border-dashed border-slate-200/70 dark:border-dark-border/40" />
</>;

// Constants removed - now dynamic based on settings


const Agenda: React.FC = () => {
  const mobile = useMobileLayout();
  const context = useContext(WorkshopContext);
  const { orders, vehicles, clients, mechanics, settings } = context || { orders: [], vehicles: [], clients: [], mechanics: [], settings: null };

  const { businessStartHour, businessDayMinutes, hours } = useMemo(() => {
    let start = 8;
    let end = 18;

    if (settings && settings.horario_funcionamento) {
      let minS = 24;
      let maxE = 0;
      let hasActive = false;

      Object.values(settings.horario_funcionamento).forEach((conf: any) => {
        if (conf.ativo !== false) {
          hasActive = true;
          const [sH] = conf.inicio.split(':').map(Number);
          const [eH, eM] = conf.fim.split(':').map(Number);

          if (sH < minS) minS = sH;
          // If the end time has minutes (e.g. 17:30), extend the grid to the next full hour (18:00)
          const effectiveEndHour = eM > 0 ? eH + 1 : eH;
          if (effectiveEndHour > maxE) maxE = effectiveEndHour;
        }
      });

      if (hasActive) {
        start = minS;
        end = maxE;
      }
    }

    const totalMinutes = (end - start) * 60;
    const hoursArr = Array.from({ length: (end - start) + 1 }, (_, i) => `${i + start}:00`);

    return { businessStartHour: start, businessDayMinutes: totalMinutes, hours: hoursArr };
  }, [settings]);

  const workshopToday = () => {
    const [year, month, day] = workshopDateTime(new Date()).date.split('-').map(Number);
    return new Date(year, month - 1, day, 12);
  };
  const [currentDate, setCurrentDate] = useState(workshopToday);
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [mechanicFilter, setMechanicFilter] = useState<string>('all');
  const activeMechanics = useMemo(() => mechanics.filter(mechanic => mechanic.active), [mechanics]);
  const [viewOnlySlot, setViewOnlySlot] = useState<AgendaSlot | null>(null);
  const [mobileOrderId, setMobileOrderId] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<{ x: number; y: number; slot: AgendaSlot } | null>(null);

  useEffect(() => {
    if (mechanicFilter !== 'all' && !activeMechanics.some(mechanic => mechanic.id === mechanicFilter)) {
      setMechanicFilter('all');
    }
  }, [activeMechanics, mechanicFilter]);

  if (!context) return null;

  const openSlot = (slot: AgendaSlot) => {
    setTooltip(null);
    setViewOnlySlot(slot);
  };
  const slotDetails = (slot: AgendaSlot) => {
    const vehicle = vehicles.find(item => item.id === slot.order.vehicleId);
    return {
      vehicle,
      client: vehicle ? clients.find(item => item.id === vehicle.clientId) : undefined,
      mechanic: mechanics.find(item => item.id === slot.order.mechanicId)
    };
  };




  const navigateDate = (amount: number) => {
    const nextDate = new Date(currentDate);
    if (viewMode === 'day') {
      nextDate.setDate(currentDate.getDate() + amount);
    } else if (viewMode === 'month') {
      nextDate.setDate(1);
      nextDate.setMonth(currentDate.getMonth() + amount);
    } else {
      // For week view, jump 7 days
      // The weekDays logic will handle aligning to Monday
      nextDate.setDate(currentDate.getDate() + amount * 7);
    }
    setCurrentDate(nextDate);
  };

  const goToToday = () => {
    setCurrentDate(workshopToday());
  };

  const monthYearLabel = useMemo(() => {
    return currentDate.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  }, [currentDate]);

  const weekDays = useMemo(() => {
    const days: Date[] = [];

    // Always start from Monday of the current week relative to currentDate
    // We want the cycle to be Mon-Sun (or whatever the settings say, but base is Mon-Sun)
    const scanDate = new Date(currentDate);
    const day = scanDate.getDay(); // 0 = Sun, 1 = Mon ...
    const diff = scanDate.getDate() - day + (day === 0 ? -6 : 1); // Adjust to Monday
    const monday = new Date(scanDate.setDate(diff));

    const daysMap = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];

    // Iterate for 7 days (Mon -> Sun)
    for (let i = 0; i < 7; i++) {
      const d = new Date(monday);
      d.setDate(monday.getDate() + i);

      // Safety Check for Settings
      if (settings && settings.horario_funcionamento) {
        const dayKey = daysMap[d.getDay()];
        const dayConfig = settings.horario_funcionamento[dayKey];
        // Default to active if missing config, unless explicitly false
        const isActive = dayConfig ? dayConfig.ativo !== false : true;
        if (isActive) days.push(d);
      } else {
        // Default: All days active if no settings
        days.push(d);
      }
    }
    return days;
  }, [currentDate, settings]);

  const isToday = (date: Date) => {
    const today = workshopToday();
    return date.getDate() === today.getDate() &&
      date.getMonth() === today.getMonth() &&
      date.getFullYear() === today.getFullYear();
  };

  // --- Layout Algorithm ---

  type OrderSegment = AgendaSlot;

  const processOrdersForView = useMemo(() => {
    const segments: AgendaSlot[] = [];
    orders.forEach(order => {
      if (!order.scheduledDate || ![OSStatus.SCHEDULED, OSStatus.EXECUTION, OSStatus.FINISHED].includes(order.status)) return;
      try {
        scheduleSegments(order.scheduledDate, order.estimatedDuration, settings?.horario_funcionamento, false)
          .forEach(segment => segments.push({ order, ...segment }));
      } catch (error) {
        console.error('Agendamento inválido na OS', order.id, error);
      }
    });
    return segments;
  }, [orders, settings]);


  if (mobile) return <>
    <MobileAgendaList date={currentDate} today={workshopToday()} slots={processOrdersForView}
      vehicles={vehicles} clients={clients} mechanics={activeMechanics} filter={mechanicFilter}
      onFilter={setMechanicFilter} onDate={setCurrentDate} onOpen={openSlot} />
    {viewOnlySlot && <AgendaOrderDetails slot={viewOnlySlot} {...slotDetails(viewOnlySlot)} onDismiss={() => setViewOnlySlot(null)}
      onOpenOrder={() => { setMobileOrderId(viewOnlySlot.order.id); setViewOnlySlot(null); }} />}
    {mobileOrderId && orders.find(order => order.id === mobileOrderId) && <OSDetailsModal
      order={orders.find(order => order.id === mobileOrderId)!} onClose={() => setMobileOrderId(null)} />}
  </>;

  return (
    <div className="flex-1 flex flex-col p-6 overflow-hidden bg-slate-100/80 dark:bg-dark-root/50 transition-colors duration-300">
      <header className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6 shrink-0">
        <div>
          <h2 className="text-2xl font-black text-slate-900 dark:text-dark-text tracking-tight transition-colors">Agenda Operacional</h2>
          <p className="text-slate-700 dark:text-dark-secondary text-sm font-semibold">Carga técnica e cronograma de serviços.</p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* A visão diária já separa os mecânicos em linhas. */}
          {viewMode !== 'day' && (
            <div className="flex items-center bg-white dark:bg-dark-primary border border-slate-300 dark:border-dark-border rounded-xl p-1 shadow-md mr-2 transition-colors">
              <div className="flex items-center gap-2 px-3 border-r border-slate-200 dark:border-dark-border">
                <UserIcon className="w-3.5 h-3.5 text-slate-400" />
                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Técnico:</span>
              </div>
              <select
                value={mechanicFilter}
                onChange={(e) => setMechanicFilter(e.target.value)}
                className="bg-transparent border-none text-[10px] font-bold text-slate-900 dark:text-dark-text focus:ring-0 cursor-pointer pl-2 pr-8 py-1 uppercase tracking-tight"
              >
                <option value="all" className="dark:bg-dark-primary">TODOS</option>
                {activeMechanics.map(m => (
                  <option key={m.id} value={m.id} className="dark:bg-dark-primary">{m.name.split(' ')[0]}</option>
                ))}
              </select>
            </div>
          )}

          <div className="flex h-11 items-center bg-white dark:bg-dark-primary border border-slate-300 dark:border-dark-border rounded-xl p-1 shadow-md transition-colors">
            <button
              onClick={() => setViewMode('day')}
              className={`flex h-full items-center gap-2 px-4 rounded-lg text-xs font-black transition-all ${viewMode === 'day' ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-md' : 'text-slate-500 dark:text-dark-secondary hover:bg-slate-50 dark:hover:bg-dark-card'
                }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> DIA
            </button>
            <button
              onClick={() => setViewMode('week')}
              className={`flex h-full items-center gap-2 px-4 rounded-lg text-xs font-black transition-all ${viewMode === 'week' ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-md' : 'text-slate-500 dark:text-dark-secondary hover:bg-slate-50 dark:hover:bg-dark-card'
                }`}
            >
              <CalendarRange className="w-3.5 h-3.5" /> SEMANA
            </button>
            <button onClick={() => setViewMode('month')}
              className={`flex h-full items-center gap-2 px-4 rounded-lg text-xs font-black transition-all ${viewMode === 'month' ? 'bg-slate-900 dark:bg-indigo-600 text-white shadow-md' : 'text-slate-500 dark:text-dark-secondary hover:bg-slate-50 dark:hover:bg-dark-card'}`}>
              <CalendarDays className="w-3.5 h-3.5" /> MÊS
            </button>
          </div>

          <div className="flex h-11 items-center bg-white dark:bg-dark-primary border border-slate-300 dark:border-dark-border rounded-xl p-1 shadow-md transition-colors">
            <button aria-label="Período anterior" onClick={() => navigateDate(-1)} className="flex h-8 w-8 items-center justify-center hover:bg-slate-100 dark:hover:bg-dark-card rounded-lg transition-colors text-slate-800 dark:text-dark-secondary hover:text-slate-900 dark:hover:text-white">
              <ChevronLeft className="w-5 h-5" />
            </button>
            <div className="px-4 flex flex-col items-center min-w-[140px]">
              <span className="text-[9px] font-black text-indigo-700 dark:text-indigo-400 uppercase tracking-widest leading-none mb-1">{monthYearLabel}</span>
              <span className="text-xs font-black text-slate-900 dark:text-dark-text uppercase">
                {viewMode === 'month' ? 'Calendário mensal' : viewMode === 'day'
                  ? currentDate.toLocaleDateString('pt-BR', { day: '2-digit', weekday: 'long' })
                  : weekDays.length > 0
                    ? `${weekDays[0].getDate()} - ${weekDays[weekDays.length - 1].getDate()} ${monthYearLabel.split(' ')[0]}`
                    : monthYearLabel}
              </span>
            </div>
            <button aria-label="Próximo período" onClick={() => navigateDate(1)} className="flex h-8 w-8 items-center justify-center hover:bg-slate-100 dark:hover:bg-dark-card rounded-lg transition-colors text-slate-800 dark:text-dark-secondary hover:text-slate-900 dark:hover:text-white">
              <ChevronRight className="w-5 h-5" />
            </button>
          </div>

          <button onClick={goToToday} className="h-11 bg-slate-900 dark:bg-indigo-600 border border-slate-900 dark:border-indigo-600 px-5 rounded-xl text-xs font-black text-white hover:bg-slate-800 dark:hover:bg-indigo-500 transition-all shadow-md active:scale-95 uppercase tracking-widest">
            Hoje
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-hidden bg-white dark:bg-dark-primary border border-slate-400 dark:border-dark-border rounded-2xl shadow-2xl flex flex-col transition-colors">
        <div className="flex-1 overflow-auto bg-white dark:bg-dark-primary border border-slate-400 dark:border-dark-border rounded-2xl shadow-2xl flex flex-col relative transition-colors">
          {/* VIEW MODE: DAY (Keep Table) */}
          {viewMode === 'month' ? (
            <AgendaMonthView date={currentDate} today={agendaDateKey(workshopToday())} hours={settings?.horario_funcionamento}
              slots={processOrdersForView.filter(slot => mechanicFilter === 'all' || slot.order.mechanicId === mechanicFilter)}
              describe={slot => {
                const { vehicle, client, mechanic } = slotDetails(slot);
                return { title: [vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo',
                  client: client?.name || 'Cliente não informado', mechanic: mechanic?.name || 'Sem mecânico' };
              }}
              onOpen={openSlot} onDay={day => { setCurrentDate(day); setViewMode('day'); }} />
          ) : viewMode === 'day' ? (
            /* VIEW MODE: DAY (Horizontal / Gantt Style) */
            <div className="flex flex-col min-w-[1200px] bg-slate-50 dark:bg-dark-root/50 transition-colors">
              {/* Header: Hours */}
              <div className="relative h-10 bg-slate-50 dark:bg-dark-primary/80 border-b border-slate-300 dark:border-dark-border shadow-sm ml-[148px]">
                {hours.map((hour, idx) => (
                  <div
                    key={hour}
                    className={`absolute top-0 bottom-0 flex items-center justify-center transform ${idx === 0 ? 'translate-x-0' : idx === hours.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`}
                    style={{ left: `${(idx / (hours.length - 1)) * 100}%` }}
                  >
                    <span className="text-[10px] font-black text-slate-500 dark:text-dark-secondary bg-slate-50 dark:bg-dark-primary px-1">{hour}</span>
                    {/* Tick Mark */}
                    <div className={`absolute bottom-0 h-1.5 w-px bg-slate-300 dark:bg-dark-elevated ${idx === 0 ? 'left-0' : idx === hours.length - 1 ? 'right-0' : 'left-1/2'}`}></div>
                  </div>
                ))}
              </div>

              {/* Rows: Mechanics */}
              <div className="flex-1 overflow-y-auto custom-scrollbar">
                {activeMechanics.map((mechanic) => (
                  <div key={mechanic.id} className="flex border-b border-slate-200 dark:border-dark-border bg-white dark:bg-dark-primary hover:bg-slate-50 dark:hover:bg-dark-card/80 transition-colors h-24 group">
                    {/* Mechanic Info Column (Sticky Left) */}
                    <div className="w-[148px] shrink-0 sticky left-0 z-20 bg-white dark:bg-dark-primary border-r border-slate-300 dark:border-dark-border px-2 flex items-center gap-2 group-hover:bg-slate-50 dark:group-hover:bg-dark-card/50 shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)] transition-colors">
                      <MechanicAvatar name={mechanic.name} color={mechanic.color} photoPath={mechanic.photoPath} className="w-8 h-8" />
                      <div className="min-w-0">
                        <p className="font-black text-slate-900 dark:text-dark-text text-xs uppercase leading-tight break-words" style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }} title={mechanic.name}>{mechanic.name}</p>
                        <p className="text-[9px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider">Mecânico</p>
                      </div>
                    </div>

                    {/* Timeline Track */}
                    <div className="flex-1 relative">
                      {/* Background Grid Lines */}
                      <div className="absolute inset-0 flex pointer-events-none">
                        {hours.slice(0, -1).map((h) => (
                          <div key={h} className="relative flex-1 border-r border-slate-100 dark:border-dark-border/60 last:border-none"><QuarterHourLines /></div>
                        ))}
                      </div>

                      {/* Events */}
                      {(() => {
                        const year = currentDate.getFullYear();
                        const month = String(currentDate.getMonth() + 1).padStart(2, '0');
                        const dayStr = String(currentDate.getDate()).padStart(2, '0');
                        const dateKey = `${year}-${month}-${dayStr}`;

                        const mechanicSegments = processOrdersForView.filter(seg =>
                          seg.order.mechanicId === mechanic.id &&
                          seg.date === dateKey
                        );

                        return mechanicSegments.map((segment, idx) => {
                          const activeOrder = segment.order;

                          // Calculate Position and Width relative to businessStartHour
                          // Business hours start at businessStartHour
                          const startOffset = segment.startMin - (businessStartHour * 60);
                          const totalDayMinutes = businessDayMinutes;


                          const leftPercent = (Math.max(0, startOffset) / totalDayMinutes) * 100;
                          const widthPercent = (segment.duration / totalDayMinutes) * 100;

                          const vehicle = vehicles.find(v => v.id === activeOrder.vehicleId);
                          const client = vehicle ? clients.find(c => c.id === vehicle.clientId) : null;
                          const priorityStyle = PRIORITY_CONFIG[activeOrder.priority];

                          // Text Label Time Range
                          const endMin = segment.startMin + segment.duration;
                          const startH = Math.floor(segment.startMin / 60);
                          const startM = Math.floor(segment.startMin % 60);
                          const endH = Math.floor(endMin / 60);
                          const endM = Math.floor(endMin % 60);
                          const timeRange = `${startH.toString().padStart(2, '0')}:${startM.toString().padStart(2, '0')} - ${endH.toString().padStart(2, '0')}:${endM.toString().padStart(2, '0')}`;

                          const isFinished = activeOrder.status === OSStatus.FINISHED;
                          const cardBg = isFinished ? 'bg-slate-100 dark:bg-dark-primary' : 'bg-white dark:bg-dark-card';
                          const cardBorder = 'border-slate-300 dark:border-dark-border-strong';


                          // Helper to format status (remove "Em " for brevity)
                          const statusLabel = STATUS_CONFIG[activeOrder.status].label.replace(/^Em\s+/, '');

                          return (
                            <div
                              key={`${activeOrder.id}-${idx}`}
                              role="button" tabIndex={0} aria-label={`Abrir detalhes da OS ${activeOrder.id}`}
                              onClick={() => openSlot(segment)}
                              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSlot(segment); } }}
                              onMouseEnter={(e) => setTooltip({
                                x: e.clientX,
                                y: e.clientY,
                                slot: segment
                              })}
                              onMouseMove={(e) => setTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null)}
                              onMouseLeave={() => setTooltip(null)}
                              style={{
                                left: `${leftPercent}%`,
                                width: `${widthPercent}%`,
                                top: '8px',
                                height: 'calc(100% - 16px)'
                              }}
                              className={`absolute z-10 rounded-lg shadow-md border-[2px] cursor-pointer hover:shadow-xl hover:scale-[1.02] hover:z-20 focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500 transition-all overflow-hidden flex flex-col justify-center px-2 ${cardBg} ${cardBorder} ${segment.isSpillover ? 'border-dashed' : ''}`}
                            >
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <div className="flex items-center justify-between gap-1 mb-0.5">
                                  <span title={priorityStyle.label} className={`font-extrabold text-[10px] truncate px-1 rounded border ${priorityStyle.bg} ${priorityStyle.color} ${priorityStyle.border}`}>
                                    {segment.isSpillover && <span className="text-indigo-600 dark:text-indigo-400 mr-1">↪</span>}
                                    OS #{activeOrder.id}
                                  </span>
                                  <span className={`text-[8px] font-black uppercase tracking-wider px-1 rounded border ${isFinished ? 'bg-slate-300 dark:bg-dark-border-strong border-slate-400 dark:border-dark-border-strong text-slate-600 dark:text-dark-text' : 'bg-white/50 dark:bg-black/20 border-black/5 text-slate-700 dark:text-dark-text'}`}>
                                    {statusLabel.split(' ')[0]}
                                  </span>
                                </div>
                                <div className="flex flex-col gap-0.5">
                                  <span className="text-[9px] font-black text-slate-800 dark:text-dark-text uppercase truncate leading-none mb-0.5">{vehicle?.model}</span>
                                  <span className="text-[9px] font-bold text-slate-600 dark:text-dark-secondary truncate leading-none">CLIENTE: <span className="text-slate-800 dark:text-dark-text">{client?.name.split(' ')[0]}</span></span>
                                  <span className="text-[9px] font-bold text-slate-600 dark:text-dark-secondary truncate leading-none">MECÂNICO: <span className="text-slate-800 dark:text-dark-text">{mechanics.find(m => m.id === activeOrder.mechanicId)?.name.split(' ')[0] || 'N/A'}</span></span>
                                  <span className="text-[9px] font-bold text-slate-500 dark:text-dark-muted truncate leading-none mt-0.5">{timeRange}</span>
                                </div>
                              </div>
                            </div>
                          )
                        });
                      })()}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            /* VIEW MODE: WEEK (Horizontal Gantt Layout) */
            <div className="flex flex-col w-full bg-slate-50 dark:bg-dark-primary h-full transition-colors">
              {/* Header: Time Axis (Sticky Top) */}
              <div className="sticky top-0 z-30 flex items-center bg-slate-100 dark:bg-dark-card border-b border-slate-300 dark:border-dark-border h-10 ml-[100px] shadow-sm transition-colors">
                <div className="relative w-full h-full">
                  {hours.map((hour, idx) => {
                    const leftPct = (idx / (hours.length - 1)) * 100;
                    const isFirst = idx === 0;
                    const isLast = idx === hours.length - 1;

                    let wrapperStyle: React.CSSProperties = { left: `${leftPct}%` };
                    let tickStyle: React.CSSProperties = {};
                    let textStyle = "text-[10px] font-black text-slate-500 dark:text-dark-secondary relative -top-1";

                    if (isFirst) {
                      wrapperStyle.transform = 'translateX(0)';
                      wrapperStyle.alignItems = 'flex-start'; // Align content left
                      tickStyle.left = '0';
                      textStyle += " left-1 text-left origin-left";
                    } else if (isLast) {
                      wrapperStyle.transform = 'translateX(-100%)';
                      wrapperStyle.alignItems = 'flex-end'; // Align content right
                      tickStyle.right = '0';
                      textStyle += " -left-1 text-right origin-right";
                    } else {
                      wrapperStyle.transform = 'translateX(-50%)';
                      wrapperStyle.alignItems = 'center';
                      tickStyle.left = '50%';
                      tickStyle.transform = 'translateX(-50%)';
                      textStyle += " text-center";
                    }

                    return (
                      <div
                        key={hour}
                        className="absolute top-0 h-full flex flex-col justify-center w-8" // Fixed width wrapper to hold content
                        style={wrapperStyle}
                      >
                        {/* Tick Mark */}
                        <div className="absolute bottom-0 h-1.5 w-px bg-slate-400 dark:bg-dark-muted" style={tickStyle}></div>

                        {/* Text Label */}
                        <span className={textStyle}>
                          {hour}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Body: Days (Rows) */}
              <div className="flex-1 overflow-y-auto flex flex-col min-h-0 custom-scrollbar">
                {weekDays.map((day, dayIdx) => {
                  const isDayToday = isToday(day);
                  const dYear = day.getFullYear();
                  const dMonth = String(day.getMonth() + 1).padStart(2, '0');
                  const dDay = String(day.getDate()).padStart(2, '0');
                  const dateKey = `${dYear}-${dMonth}-${dDay}`;

                  // Calculate Daily Specific Limits
                  const daysMap = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'];
                  const dayKey = daysMap[day.getDay()];
                  const dayConfig = settings?.horario_funcionamento?.[dayKey];

                  // Defaults if config missing
                  let dayStartMin = businessStartHour * 60;
                  let dayEndMin = (businessStartHour * 60) + businessDayMinutes;

                  if (dayConfig && dayConfig.ativo !== false) {
                    const [sH, sM] = dayConfig.inicio.split(':').map(Number);
                    const [eH, eM] = dayConfig.fim.split(':').map(Number);
                    dayStartMin = sH * 60 + sM;
                    dayEndMin = eH * 60 + eM;
                  } else if (dayConfig && dayConfig.ativo === false) {
                    // Closed day: entire day unavailable
                    dayStartMin = (businessStartHour * 60) + businessDayMinutes; // Start = End (effectively closed relative to open window)
                  }

                  // Calculate Gaps relative to Grid Start (businessStartHour)
                  const gridStartMin = businessStartHour * 60;
                  const gridTotalMin = businessDayMinutes;

                  // Pre-gap (e.g. 7h - 8h)
                  const preGapDuration = Math.max(0, dayStartMin - gridStartMin);
                  const preGapPct = (preGapDuration / gridTotalMin) * 100;

                  // Post-gap (e.g. 12h - 18h)
                  // Grid End time
                  const gridEndMin = gridStartMin + gridTotalMin;
                  const postGapDuration = Math.max(0, gridEndMin - dayEndMin);
                  const postGapPct = (postGapDuration / gridTotalMin) * 100;


                  // Filter segments for this day
                  const daySegments = processOrdersForView.filter(seg =>
                    seg.date === dateKey &&
                    (mechanicFilter === 'all' || seg.order.mechanicId === mechanicFilter)
                  );

                  // Use safe parsing for startMin
                  const rowEvents = daySegments.map(seg => {
                    const startOffset = Math.max(0, seg.startMin - (businessStartHour * 60));
                    // Ensure we don't go out of bounds
                    const safeOffset = Math.min(businessDayMinutes, startOffset);
                    const leftPct = (safeOffset / businessDayMinutes) * 100;
                    // Cap duration to remaining day
                    const maxDuration = businessDayMinutes - safeOffset;
                    const safeDuration = Math.min(seg.duration, maxDuration);
                    const widthPct = (safeDuration / businessDayMinutes) * 100;

                    return { ...seg, leftPct, widthPct };
                  });

                  // Calculate Lanes (Vertical Stacking within the Row)
                  const lanes: (typeof rowEvents)[] = [];
                  const placedEvents: (typeof rowEvents[0] & { laneIndex: number })[] = [];

                  // Sort by start time
                  rowEvents.sort((a, b) => a.startMin - b.startMin).forEach(ev => {
                    let laneIdx = 0;
                    while (true) {
                      // Check collision in this lane
                      const lane = lanes[laneIdx] || [];
                      const hasCollision = lane.some(placed => {
                        const evEnd = ev.startMin + ev.duration;
                        const placedEnd = placed.startMin + placed.duration;
                        return ev.startMin < placedEnd && evEnd > placed.startMin;
                      });

                      if (!hasCollision) {
                        if (!lanes[laneIdx]) lanes[laneIdx] = [];
                        lanes[laneIdx].push(ev);
                        placedEvents.push({ ...ev, laneIndex: laneIdx });
                        break;
                      }
                      laneIdx++;
                    }
                  });

                  const maxLanes = Math.max(1, lanes.length);

                  return (
                    <div key={day.toISOString()} className={`flex-1 flex border-b border-slate-200 dark:border-dark-border ${isDayToday ? 'bg-slate-100 dark:bg-dark-card' : 'bg-white dark:bg-dark-primary'} transition-colors`} style={{ minHeight: '100px' }}>
                      {/* Left Column: Day Label */}
                      <div className={`w-[100px] shrink-0 border-r border-slate-300 dark:border-dark-border p-4 flex flex-col items-center justify-center sticky left-0 z-20 ${isDayToday ? 'bg-slate-200 dark:bg-dark-elevated' : 'bg-white dark:bg-dark-primary'} transition-colors`}>
                        <span className={`text-[10px] font-black uppercase tracking-widest ${isDayToday ? 'text-orange-600 dark:text-orange-400' : 'text-slate-500 dark:text-dark-muted'}`}>
                          {day.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '')}
                        </span>
                        <span className={`text-2xl font-black ${isDayToday ? 'text-orange-900 dark:text-orange-300' : 'text-slate-800 dark:text-dark-text'}`}>
                          {day.getDate()}
                        </span>
                      </div>

                      {/* Right Track: Horizontal Events */}
                      <div className="flex-1 relative">
                        {/* Background Grid Lines */}
                        <div className="absolute inset-0 flex pointer-events-none">
                          {/* Map intervals */}
                          <div className="absolute inset-0 flex pointer-events-none">
                            {hours.slice(0, -1).map((_, i) => (
                              <div key={i} className="flex-1 border-r border-slate-200 dark:border-dark-border/60 relative">
                                <QuarterHourLines />
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* UNAVAILABLE ZONES */}
                        {/* Pre-Gap Overlay */}
                        {preGapPct > 0 && (
                          <div
                            className="absolute top-0 bottom-0 left-0 bg-slate-100/50 dark:bg-black/40 z-0 h-full border-r border-slate-300/50 dark:border-dark-border/50"
                            style={{
                              width: `${preGapPct}%`,
                              backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(0,0,0,0.03) 5px, rgba(0,0,0,0.03) 10px)'
                            }}
                          ></div>
                        )}
                        {/* Post-Gap Overlay */}
                        {postGapPct > 0 && (
                          <div
                            className="absolute top-0 bottom-0 right-0 bg-slate-100/50 dark:bg-black/40 z-0 h-full border-l border-slate-300/50 dark:border-dark-border/50"
                            style={{
                              width: `${postGapPct}%`,
                              backgroundImage: 'repeating-linear-gradient(45deg, transparent, transparent 5px, rgba(0,0,0,0.03) 5px, rgba(0,0,0,0.03) 10px)'
                            }}
                          ></div>
                        )}


                        {/* Events */}
                        {placedEvents.map(ev => {
                          const isFinished = ev.order.status === OSStatus.FINISHED;
                          const v = vehicles.find(x => x.id === ev.order.vehicleId);
                          const client = v ? clients.find(c => c.id === v.clientId) : null;

                          // Calculate vertical position (Percentage Based)
                          // Total height = 100%. Split by maxLanes.
                          const laneHeightPct = 100 / maxLanes;
                          const topPct = ev.laneIndex * laneHeightPct;

                          const cardBg = isFinished ? 'bg-slate-100 dark:bg-dark-primary' : 'bg-white dark:bg-dark-card';
                          const cardBorder = 'border-slate-300 dark:border-dark-border-strong';
                          const priorityStyle = PRIORITY_CONFIG[ev.order.priority];

                          // Helper to format status (remove "Em " for brevity without losing meaning)
                          const statusLabel = STATUS_CONFIG[ev.order.status].label.replace(/^Em\s+/, '');

                          return (
                            <div
                              key={`${ev.order.id}-${dayIdx}-${ev.laneIndex}`}
                              role="button" tabIndex={0} aria-label={`Abrir detalhes da OS ${ev.order.id}`}
                              onClick={() => openSlot(ev)}
                              onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openSlot(ev); } }}
                              className={`absolute z-10 transition-all hover:z-30 p-[1px]`}
                              style={{
                                left: `${ev.leftPct}%`,
                                width: `${ev.widthPct}%`,
                                top: `${topPct}%`,
                                height: `${laneHeightPct}%`
                              }}
                              onMouseEnter={(e) => setTooltip({
                                x: e.clientX,
                                y: e.clientY,
                                slot: ev
                              })}
                              onMouseLeave={() => setTooltip(null)}
                              onMouseMove={(e) => setTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null)}
                            >
                              <div className={`w-full h-full rounded-md border-[2px] shadow-md hover:shadow-xl hover:scale-[1.01] transition-all cursor-pointer ${cardBg} ${cardBorder} overflow-hidden flex flex-col ${ev.isSpillover ? 'border-dashed' : ''} text-[10px]`}>
                                <div className="bg-white/40 dark:bg-black/10 px-1.5 py-1 flex items-center justify-between border-b border-black/5 shrink-0">
                                  <span title={priorityStyle.label} className={`font-extrabold text-[10px] px-1 rounded border ${priorityStyle.bg} ${priorityStyle.color} ${priorityStyle.border}`}>OS #{ev.order.id}</span>
                                  <div className="flex items-center gap-1">
                                    <span className={`text-[7px] font-black uppercase tracking-wider px-1 rounded border ${isFinished ? 'bg-slate-300 dark:bg-dark-border-strong border-slate-400 dark:border-dark-border-strong text-slate-600 dark:text-dark-text' : 'bg-white/50 dark:bg-black/20 border-black/5 text-slate-700 dark:text-dark-text'}`}>
                                      {statusLabel.split(' ')[0]}
                                    </span>
                                    {ev.isSpillover && <Clock className="w-2.5 h-2.5 text-indigo-400" />}
                                  </div>
                                </div>
                                <div className="px-1.5 py-0.5 flex-1 min-h-0 flex flex-col justify-center gap-0.5">
                                  <div className="font-black text-slate-800 dark:text-dark-text uppercase leading-none truncate mb-0.5">{v?.model}</div>
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <UserIcon className="w-3 h-3 text-slate-500 dark:text-dark-secondary shrink-0" />
                                    <span className="text-[9px] font-bold text-slate-700 dark:text-dark-secondary truncate leading-none">{client?.name.split(' ')[0]}</span>
                                  </div>
                                </div>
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
          )}
        </div>
      </div>

      {viewOnlySlot && <AgendaOrderDetails slot={viewOnlySlot} {...slotDetails(viewOnlySlot)} onDismiss={() => setViewOnlySlot(null)} />}

      {tooltip && !viewOnlySlot && (
        <div aria-hidden="true" className="fixed z-[90] pointer-events-none"
          style={{
            left: tooltip.x > window.innerWidth - 280 ? Math.max(8, tooltip.x - 268) : tooltip.x + 12,
            ...(tooltip.y > window.innerHeight - 240
              ? { bottom: Math.max(8, window.innerHeight - tooltip.y + 12) }
              : { top: tooltip.y + 12 })
          }}>
          <AgendaOrderTooltip slot={tooltip.slot} {...slotDetails(tooltip.slot)} />
        </div>
      )}
    </div>
  );
};

export default Agenda;
