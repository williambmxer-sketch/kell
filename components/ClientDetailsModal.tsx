import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Car, Mail, MapPin, Pencil, Phone, Plus, Trash2, User, X } from 'lucide-react';
import { Client, Vehicle } from '../types';

interface ClientDetailsModalProps {
  client: Client;
  vehicles: Vehicle[];
  onClose: () => void;
  onLinkVehicle: () => void;
  onEditVehicle: (vehicle: Vehicle) => void;
  onRemoveVehicle: (vehicle: Vehicle) => void;
  onEditClient?: () => void;
  onChangeStatus?: () => void;
}

const iconButton = 'p-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-dark-secondary dark:hover:bg-dark-elevated dark:hover:text-indigo-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500';

const ClientDetailsModal: React.FC<ClientDetailsModalProps> = ({
  client, vehicles, onClose, onLinkVehicle, onEditVehicle, onRemoveVehicle, onEditClient, onChangeStatus
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = dialogRef.current;
    dialog?.querySelector<HTMLButtonElement>('button')?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
      if (event.key !== 'Tab' || !dialog) return;
      const controls: HTMLElement[] = Array.from(dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), [tabindex="0"]')) as HTMLElement[];
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      previousFocus?.focus();
    };
  }, []);

  const address = [
    [client.address, client.addressNumber].filter(Boolean).join(', '),
    client.neighborhood,
    [client.city, client.state].filter(Boolean).join(' / '),
    client.zipCode
  ].filter(Boolean).join(' · ');

  return createPortal(
    <div className="client-details-overlay fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="client-details-title"
        className="client-details-dialog w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden rounded-2xl border border-slate-200 dark:border-dark-border bg-white dark:bg-dark-card shadow-2xl"
        onClick={event => event.stopPropagation()}>
        <header className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 dark:border-dark-border">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-3 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-400"><User size={22} /></div>
            <div className="min-w-0">
              <h2 id="client-details-title" className="text-lg font-bold text-slate-900 dark:text-dark-text break-words">{client.name}</h2>
              <p className="text-xs text-slate-500 dark:text-dark-secondary">#{client.id} · {client.active === false ? 'Inativo' : 'Ativo'}</p>
            </div>
          </div>
          <button type="button" className={iconButton} onClick={onClose} title="Fechar" aria-label="Fechar detalhes"><X size={18} /></button>
        </header>
        <div className="overflow-y-auto p-5 space-y-6">
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-dark-secondary mb-3">Dados do cliente</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm text-slate-700 dark:text-dark-text">
              <div><span className="block text-xs text-slate-500 dark:text-dark-secondary">CPF / CNPJ</span>{client.cpf || '—'}</div>
              <div className="flex items-center gap-2 break-all"><Phone size={16} className="shrink-0 text-slate-400" />{client.phone || '—'}</div>
              <div className="flex items-center gap-2 break-all"><Mail size={16} className="shrink-0 text-slate-400" />{client.email || '—'}</div>
              <div className="flex items-start gap-2 sm:col-span-2"><MapPin size={16} className="shrink-0 text-slate-400" />{address || 'Endereço não informado'}</div>
            </div>
            <div className="client-detail-actions">
              {onEditClient && <button type="button" onClick={onEditClient}><Pencil size={16} /> Editar cliente</button>}
              {onChangeStatus && <button type="button" onClick={onChangeStatus}>{client.active === false ? 'Reativar' : 'Inativar'}</button>}
            </div>
          </section>
          <section>
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-dark-text"><Car size={18} /> Veículos ({vehicles.length})</h3>
              {client.active !== false && <button type="button" onClick={onLinkVehicle}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700">
                <Plus size={15} /> Vincular
              </button>}
            </div>
            {vehicles.length ? (
              <ul className="divide-y divide-slate-200 dark:divide-dark-border rounded-xl border border-slate-200 dark:border-dark-border">
                {vehicles.map(vehicle => (
                  <li key={vehicle.id} className="flex items-center justify-between gap-3 p-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <Car size={18} className="shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 dark:text-dark-text">{[vehicle.brand, vehicle.model].filter(Boolean).join(' ') || 'Veículo'}</p>
                        <p className="text-xs text-slate-500 dark:text-dark-secondary">{[vehicle.plate, vehicle.year, vehicle.color].filter(Boolean).join(' · ') || '—'}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0">
                      <button type="button" className={iconButton} title="Editar veículo" aria-label="Editar veículo" onClick={() => onEditVehicle(vehicle)}><Pencil size={16} /></button>
                      <button type="button" className={iconButton} title="Remover veículo" aria-label="Remover veículo" onClick={() => onRemoveVehicle(vehicle)}><Trash2 size={16} /></button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <p className="p-4 rounded-xl border border-dashed border-slate-300 dark:border-dark-border-strong text-sm text-slate-500 dark:text-dark-secondary">Nenhum veículo vinculado.</p>}
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
};

export default ClientDetailsModal;
