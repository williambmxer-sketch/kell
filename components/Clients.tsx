import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Archive, Car, ChevronRight, Eye, Link2, Pencil, Trash2, User, UserRoundCheck, UserRoundMinus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { WorkshopContext } from '../App';
import { Client, Vehicle } from '../types';
import ClientModal from './ClientModal';
import ClientDetailsModal from './ClientDetailsModal';
import VehicleModal from './VehicleModal';
import { RegistrationSearch, RegistrationAddButton } from './RegistrationControls';
import { useMobileLayout } from '../hooks/useMobileLayout';

const actionClass = 'inline-flex items-center justify-center p-2 rounded-lg text-slate-500 hover:bg-indigo-50 hover:text-indigo-600 dark:text-dark-secondary dark:hover:bg-dark-elevated dark:hover:text-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed transition-colors';
const normalize = (value: string | number | null | undefined) =>
  String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const Clients: React.FC = () => {
  const mobile = useMobileLayout();
  const context = useContext(WorkshopContext);
  const [searchTerm, setSearchTerm] = useState('');
  const [view, setView] = useState<'active' | 'inactive'>('active');
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [clientModalOpen, setClientModalOpen] = useState(false);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const [vehicleModalConfig, setVehicleModalConfig] = useState<{ clientId: string; vehicle?: Vehicle } | null>(null);
  const [vehicleToRemove, setVehicleToRemove] = useState<Vehicle | null>(null);
  const [statusChange, setStatusChange] = useState<Client | null>(null);
  const [savingStatus, setSavingStatus] = useState(false);

  const clients = context?.clients ?? [];
  const vehicles = context?.vehicles ?? [];
  const orders = context?.orders ?? [];

  const vehiclesByClient = useMemo(() => {
    const grouped = new Map<string, Vehicle[]>();
    vehicles.forEach(vehicle => {
      const list = grouped.get(vehicle.clientId) ?? [];
      list.push(vehicle);
      grouped.set(vehicle.clientId, list);
    });
    return grouped;
  }, [vehicles]);

  const ordersByVehicle = useMemo(() => {
    const grouped = new Map<string, typeof orders>();
    orders.forEach(order => {
      const list = grouped.get(order.vehicleId) ?? [];
      list.push(order);
      grouped.set(order.vehicleId, list);
    });
    return grouped;
  }, [orders]);

  const filteredClients = useMemo(() => {
    const query = normalize(searchTerm.trim());
    return clients.filter(client => {
      if ((client.active === false) !== (view === 'inactive')) return false;
      if (!query) return true;
      if ([client.name, client.id, client.cpf, client.phone, client.email, client.city].some(value => normalize(value).includes(query))) return true;
      return (vehiclesByClient.get(client.id) ?? []).some(vehicle =>
        [vehicle.model, vehicle.brand, vehicle.plate, vehicle.color].some(value => normalize(value).includes(query)) ||
        (ordersByVehicle.get(vehicle.id) ?? []).some(order =>
          [order.id, order.reportedFault, order.diagnosis, new Date(order.createdAt).toLocaleDateString('pt-BR')].some(value => normalize(value).includes(query))
        )
      );
    });
  }, [clients, view, searchTerm, vehiclesByClient, ordersByVehicle]);

  useEffect(() => {
    if (!statusChange && !vehicleToRemove) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !savingStatus) {
        setStatusChange(null);
        setVehicleToRemove(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [statusChange, vehicleToRemove, savingStatus]);

  if (!context) return null;
  const { addClient, updateClient, addVehicle, updateVehicle, deleteVehicle } = context;
  const activeCount = clients.filter(client => client.active !== false).length;
  const inactiveCount = clients.length - activeCount;
  const detailsClient = clients.find(client => client.id === detailsId);

  const saveClient = async (client: Client) => {
    const existing = clients.find(item => item.id === client.id);
    const { active, ...fields } = client;
    const saved = existing
      ? await updateClient(client.id, fields)
      : await addClient(client);
    if (!saved) return false;
    setClientModalOpen(false);
    setEditingClient(null);
    return true;
  };

  const saveVehicle = async (vehicle: Vehicle) => {
    const saved = vehicles.some(item => item.id === vehicle.id)
      ? await updateVehicle(vehicle.id, vehicle)
      : await addVehicle(vehicle);
    if (!saved) return false;
    setVehicleModalConfig(null);
    return true;
  };

  const changeStatus = async () => {
    if (!statusChange || savingStatus) return;
    const active = statusChange.active === false;
    setSavingStatus(true);
    const saved = await updateClient(statusChange.id, { active });
    setSavingStatus(false);
    setStatusChange(null);
    if (saved) toast.success(active ? 'Cliente reativado.' : 'Cliente inativado.');
  };

  const openVehicle = (clientId: string, vehicle?: Vehicle) => {
    setDetailsId(null);
    setVehicleModalConfig({ clientId, vehicle });
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col p-4 md:p-6 gap-3 overflow-hidden bg-slate-100/50 dark:bg-dark-root/50">
      <header className="shrink-0">
        <h1 className="text-xl font-black text-slate-900 dark:text-dark-text tracking-tight uppercase">Clientes & Frota</h1>
      </header>

      <div className="registration-list-toolbar">
        <RegistrationSearch value={searchTerm} onChange={setSearchTerm} placeholder="Buscar cliente ou veículo..." label="Pesquisar clientes e veículos" />
        <div className="registration-controls">
      <div className="flex flex-wrap items-center gap-2" aria-label="Status dos clientes">
        <button type="button" aria-pressed={view === 'active'} onClick={() => setView('active')}
          className={'flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ' + (view === 'active' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border text-slate-600 dark:text-dark-secondary')}>
          <Users size={15} /> Ativos <span className="opacity-75">{activeCount}</span>
        </button>
        <button type="button" aria-pressed={view === 'inactive'} onClick={() => setView('inactive')}
          className={'flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold border transition-colors ' + (view === 'inactive' ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white dark:bg-dark-card border-slate-200 dark:border-dark-border text-slate-600 dark:text-dark-secondary')}>
          <Archive size={15} /> Inativos <span className="opacity-75">{inactiveCount}</span>
        </button>
      </div>
          <RegistrationAddButton onClick={() => { setEditingClient(null); setClientModalOpen(true); }}>Novo cliente</RegistrationAddButton>
        </div>
      </div>

      <div className="client-list-panel flex-1 min-h-0 overflow-auto rounded-2xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card shadow-sm custom-scrollbar">
        {mobile ? <div className="client-mobile-list" aria-label="Lista de clientes">
          {filteredClients.map(client => <button key={client.id} type="button" className="client-mobile-row" onClick={() => setDetailsId(client.id)}>
            <span className="client-mobile-row-copy"><strong>{client.name}</strong>
              <span>{client.phone || 'Sem telefone'} · {client.city || 'Cidade não informada'} · {client.type === 'COMPANY' ? 'Frota / Empresa' : 'Particular'}</span></span>
            <ChevronRight size={19} aria-hidden="true" />
          </button>)}
        </div> : <table className="client-list-table mobile-responsive-table w-full min-w-[650px] text-left border-collapse">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-primary">
            <tr className="text-[10px] uppercase tracking-widest font-bold text-slate-500 dark:text-dark-secondary border-b border-slate-200 dark:border-dark-border">
              <th scope="col" className="px-4 py-3">Cliente</th>
              <th scope="col" className="px-4 py-3">Contato</th>
              <th scope="col" className="px-4 py-3">Cidade</th>
              <th scope="col" className="px-4 py-3">Tipo</th>
              <th scope="col" className="px-4 py-3">Frota</th>
              <th scope="col" className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-border">
            {filteredClients.map(client => {
              const count = vehiclesByClient.get(client.id)?.length ?? 0;
              return (
                <tr key={client.id} className="hover:bg-slate-50 dark:hover:bg-dark-elevated/40 transition-colors">
                  <td data-label="Cliente" className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <span className="client-avatar shrink-0 flex items-center justify-center w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400"><User size={18} /></span>
                      <div className="client-identity">
                        <p className="text-sm font-bold text-slate-900 dark:text-dark-text">{client.name}</p>
                        <p className="text-xs text-slate-500 dark:text-dark-secondary">#{client.id} {client.cpf ? ' · ' + client.cpf : ''}</p>
                      </div>
                    </div>
                  </td>
                  <td data-label="Contato" className="px-4 py-3">
                    <p className="text-xs font-semibold text-slate-700 dark:text-dark-text">{client.phone || '—'}</p>
                    {client.email && <p className="text-xs text-slate-500 dark:text-dark-secondary break-all">{client.email}</p>}
                  </td>
                  <td data-label="Cidade" className="px-4 py-3 text-xs text-slate-700 dark:text-dark-secondary">{client.city || '—'}{client.state ? ` / ${client.state}` : ''}</td>
                  <td data-label="Tipo" className="px-4 py-3 text-xs font-semibold text-slate-700 dark:text-dark-secondary">{client.type === 'COMPANY' ? 'Frota / Empresa' : 'Particular'}</td>
                  <td data-label="Frota" className="px-4 py-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-dark-secondary"><Car size={16} /> {count}</span>
                  </td>
                  <td data-label="Ações" className="px-4 py-3">
                    <div className="client-row-actions flex justify-end items-center gap-1">
                      <button type="button" className={actionClass} title="Ver detalhes" aria-label={'Ver detalhes de ' + client.name} onClick={() => setDetailsId(client.id)}><Eye size={18} /></button>
                      <button type="button" className={actionClass} title="Editar cliente" aria-label={'Editar ' + client.name} onClick={() => { setEditingClient(client); setClientModalOpen(true); }}><Pencil size={17} /></button>
                      {view === 'active' && <button type="button" className={actionClass} title="Vincular veículo" aria-label={'Vincular veículo a ' + client.name} onClick={() => openVehicle(client.id)}><Link2 size={18} /></button>}
                      <button type="button" className={actionClass} title={view === 'active' ? 'Inativar cliente' : 'Reativar cliente'}
                        aria-label={(view === 'active' ? 'Inativar ' : 'Reativar ') + client.name} onClick={() => setStatusChange(client)}>
                        {view === 'active' ? <UserRoundMinus size={18} /> : <UserRoundCheck size={18} />}
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>}
        {!filteredClients.length && <div className="flex flex-col items-center justify-center gap-2 py-16 text-slate-400">
          <Users size={28} /><p className="text-sm font-semibold">{searchTerm ? 'Nenhum cliente encontrado.' : view === 'active' ? 'Nenhum cliente ativo.' : 'Nenhum cliente inativo.'}</p>
        </div>}
      </div>

      {clientModalOpen && <ClientModal client={editingClient} onClose={() => { setClientModalOpen(false); setEditingClient(null); }} onSave={saveClient} />}
      {detailsClient && <ClientDetailsModal client={detailsClient} vehicles={vehiclesByClient.get(detailsClient.id) ?? []}
        onEditClient={() => { setDetailsId(null); setEditingClient(detailsClient); setClientModalOpen(true); }}
        onChangeStatus={() => { setDetailsId(null); setStatusChange(detailsClient); }}
        onClose={() => setDetailsId(null)} onLinkVehicle={() => openVehicle(detailsClient.id)}
        onEditVehicle={vehicle => openVehicle(detailsClient.id, vehicle)}
        onRemoveVehicle={vehicle => { setDetailsId(null); setVehicleToRemove(vehicle); }} />}
      {vehicleModalConfig && <VehicleModal clientId={vehicleModalConfig.clientId} vehicle={vehicleModalConfig.vehicle}
        onClose={() => setVehicleModalConfig(null)} onSave={saveVehicle} />}

      {(statusChange || vehicleToRemove) && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => { if (!savingStatus) { setStatusChange(null); setVehicleToRemove(null); } }}>
          <div role="dialog" aria-modal="true" aria-labelledby="client-action-title" onClick={event => event.stopPropagation()}
            className="w-full max-w-sm p-5 rounded-2xl bg-white dark:bg-dark-card shadow-2xl">
            <div className="flex items-start justify-between gap-3 mb-3">
              <h2 id="client-action-title" className="text-lg font-bold text-slate-900 dark:text-dark-text">
                {statusChange ? (statusChange.active === false ? 'Reativar cliente?' : 'Inativar cliente?') : 'Remover veículo?'}
              </h2>
              <button type="button" className={actionClass} aria-label="Fechar" disabled={savingStatus}
                onClick={() => { setStatusChange(null); setVehicleToRemove(null); }}><X size={17} /></button>
            </div>
            <p className="text-sm text-slate-600 dark:text-dark-secondary">
              {statusChange
                ? statusChange.name + (statusChange.active === false ? ' voltará à lista de clientes ativos.' : ' ficará disponível em Inativos. Seus veículos e históricos serão mantidos.')
                : 'O veículo ' + vehicleToRemove?.model + ' (' + vehicleToRemove?.plate + ') será removido. Ordens existentes podem perder o vínculo com ele.'}
            </p>
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" autoFocus disabled={savingStatus} className="px-3 py-2 rounded-lg text-sm font-bold text-slate-600 dark:text-dark-secondary bg-slate-100 dark:bg-dark-elevated"
                onClick={() => { setStatusChange(null); setVehicleToRemove(null); }}>Cancelar</button>
              <button type="button" disabled={savingStatus}
                className={'px-3 py-2 rounded-lg text-sm font-bold text-white disabled:opacity-50 ' + (vehicleToRemove ? 'bg-red-600 hover:bg-red-700' : 'bg-indigo-600 hover:bg-indigo-700')}
                onClick={() => { if (statusChange) void changeStatus(); else if (vehicleToRemove) { void deleteVehicle(vehicleToRemove.id); setVehicleToRemove(null); } }}>
                {vehicleToRemove ? <span className="flex items-center gap-1"><Trash2 size={15} /> Remover</span> : savingStatus ? 'Salvando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Clients;
