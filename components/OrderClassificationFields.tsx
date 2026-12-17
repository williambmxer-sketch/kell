import React, { useRef, useState } from 'react';
import { Priority, VehicleCategory, WorkshopOrder } from '../types';
import { PRIORITY_CONFIG } from '../constants';
import { ChevronDown } from 'lucide-react';

export default function OrderClassificationFields({ order, disabled, onUpdate }: {
  order: WorkshopOrder;
  disabled: boolean;
  onUpdate: (fields: Partial<WorkshopOrder>) => Promise<boolean>;
}) {
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const save = async (fields: Partial<WorkshopOrder>) => {
    if (pending.current || disabled) return;
    pending.current = true;
    setSaving(true);
    try { await onUpdate(fields); } finally { pending.current = false; setSaving(false); }
  };
  return <div className="order-classification">
    <label>Prioridade
      <span className="order-classification-control" data-priority={order.priority}>
        <select value={order.priority} disabled={disabled || saving} onChange={event => { void save({ priority: event.target.value as Priority }); }}>
          {Object.values(Priority).map(priority => <option key={priority} data-priority={priority} value={priority}>{PRIORITY_CONFIG[priority].label}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </label>
    <label>Tipo de atendimento
      <span className="order-classification-control" data-category={order.category}>
        <select value={order.category} disabled={disabled || saving} onChange={event => { void save({ category: event.target.value as VehicleCategory }); }}>
          <option data-category="PRIVATE" value={VehicleCategory.PRIVATE}>Particular</option>
          <option data-category="COMPANY" value={VehicleCategory.COMPANY}>Frota / Empresa</option>
          <option data-category="RESTORATION" value={VehicleCategory.RESTORATION}>Restauração / Premium</option>
        </select>
        <ChevronDown aria-hidden="true" />
      </span>
    </label>
  </div>;
}
