import React, { useContext, useEffect, useState } from 'react';
import { Archive, Pencil, UserRoundCheck, UserRoundMinus, Users } from 'lucide-react';
import { WorkshopContext } from '../App';
import { Mechanic, OSStatus } from '../types';
import MechanicAvatar from './MechanicAvatar';

interface MechanicsPanelProps {
  searchTerm: string;
  onEdit: (mechanic: Mechanic) => void;
}

const actionClass = 'p-2 rounded-lg text-slate-500 dark:text-dark-secondary hover:bg-indigo-50 dark:hover:bg-dark-elevated hover:text-indigo-600 dark:hover:text-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500';
const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const MechanicsPanel: React.FC<MechanicsPanelProps> = ({ searchTerm, onEdit }) => {
  const context = useContext(WorkshopContext);
  const [showInactive, setShowInactive] = useState(false);
  const [statusTarget, setStatusTarget] = useState<Mechanic | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!statusTarget || saving) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setStatusTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [statusTarget, saving]);

  if (!context) return null;
  const { mechanics, orders, updateMechanic } = context;
  const activeCount = mechanics.filter(mechanic => mechanic.active).length;
  const query = normalize(searchTerm.trim());
  const visible = mechanics.filter(mechanic =>
    mechanic.active !== showInactive && (!query || normalize(mechanic.name).includes(query) || normalize(mechanic.id).includes(query))
  );
  const openAppointments = statusTarget
    ? orders.filter(order => order.mechanicId === statusTarget.id && order.scheduledDate && order.status !== OSStatus.FINISHED).length
    : 0;

  const changeStatus = async () => {
    if (!statusTarget || saving) return;
    setSaving(true);
    const saved = await updateMechanic(statusTarget.id, { active: !statusTarget.active });
    setSaving(false);
    if (saved) setStatusTarget(null);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col">
      <div className="shrink-0 flex flex-wrap gap-2 p-3 border-b border-slate-200 dark:border-dark-border">
        <button type="button" aria-pressed={!showInactive} onClick={() => setShowInactive(false)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold ${!showInactive ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-dark-elevated text-slate-600 dark:text-dark-secondary'}`}>
          <Users size={15} /> Ativos ({activeCount})
        </button>
        <button type="button" aria-pressed={showInactive} onClick={() => setShowInactive(true)}
          className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-bold ${showInactive ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-dark-elevated text-slate-600 dark:text-dark-secondary'}`}>
          <Archive size={15} /> Inativos ({mechanics.length - activeCount})
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-auto overscroll-contain" role="region" aria-label="Lista de mecânicos" tabIndex={0}>
        <table className="mobile-responsive-table w-full min-w-[480px] text-left">
          <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
            <tr className="text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-dark-secondary">
              <th scope="col" className="px-6 py-4">Mecânico</th>
              <th scope="col" className="px-6 py-4">Status</th>
              <th scope="col" className="px-6 py-4 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-dark-border">
            {visible.map(mechanic => (
              <tr key={mechanic.id} className="hover:bg-slate-50 dark:hover:bg-dark-elevated/30">
                <td data-label="Mecânico" className="px-6 py-3">
                  <div className="flex items-center gap-3">
                    <MechanicAvatar name={mechanic.name} color={mechanic.color} photoPath={mechanic.photoPath} />
                    <div><p className="text-sm font-bold text-slate-900 dark:text-dark-text">{mechanic.name}</p>
                      <p className="text-xs text-slate-500 dark:text-dark-secondary">#{mechanic.id}</p></div>
                  </div>
                </td>
                <td data-label="Status" className="px-6 py-3">
                  <span className={`text-xs font-bold px-2 py-1 rounded-lg ${mechanic.active ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-dark-elevated dark:text-dark-secondary'}`}>
                    {mechanic.active ? 'Ativo' : 'Inativo'}
                  </span>
                </td>
                <td data-label="Ações" className="px-6 py-3">
                  <div className="flex justify-end gap-1">
                    <button type="button" className={actionClass} title="Editar mecânico" aria-label={'Editar ' + mechanic.name} onClick={() => onEdit(mechanic)}><Pencil size={17} /></button>
                    <button type="button" className={actionClass} title={mechanic.active ? 'Inativar mecânico' : 'Reativar mecânico'}
                      aria-label={(mechanic.active ? 'Inativar ' : 'Reativar ') + mechanic.name} onClick={() => setStatusTarget(mechanic)}>
                      {mechanic.active ? <UserRoundMinus size={18} /> : <UserRoundCheck size={18} />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visible.length && <p className="text-center py-12 text-sm text-slate-500 dark:text-dark-secondary">Nenhum mecânico encontrado.</p>}
      </div>
      {statusTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => { if (!saving) setStatusTarget(null); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="mechanic-status-title" onClick={event => event.stopPropagation()}
            className="w-full max-w-sm p-5 rounded-2xl bg-white dark:bg-dark-card shadow-2xl">
            <h2 id="mechanic-status-title" className="text-lg font-bold text-slate-900 dark:text-dark-text">{statusTarget.active ? 'Inativar mecânico?' : 'Reativar mecânico?'}</h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-dark-secondary">
              {statusTarget.active
                ? statusTarget.name + ' sairá da lista da Agenda. As ordens vinculadas serão mantidas.'
                : statusTarget.name + ' voltará a aparecer na Agenda.'}
            </p>
            {statusTarget.active && openAppointments > 0 && <p className="mt-3 text-sm font-semibold text-amber-700 dark:text-amber-400">
              Há {openAppointments} agendamento(s) em ordens abertas vinculados a este mecânico. Revise-os antes de inativar.
            </p>}
            <div className="flex justify-end gap-2 mt-5">
              <button type="button" autoFocus disabled={saving} onClick={() => setStatusTarget(null)}
                className="px-3 py-2 rounded-lg text-sm font-bold bg-slate-100 dark:bg-dark-elevated text-slate-600 dark:text-dark-secondary">Cancelar</button>
              <button type="button" disabled={saving} onClick={() => void changeStatus()}
                className="px-3 py-2 rounded-lg text-sm font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50">{saving ? 'Salvando...' : 'Confirmar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MechanicsPanel;
