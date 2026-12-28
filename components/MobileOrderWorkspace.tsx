import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Car, Check, ChevronDown, Clock, FileText, MoreHorizontal, Phone, Plus, Printer, Share2, Trash2, Undo2, Wrench } from 'lucide-react';
import { Client, Mechanic, OSStatus, OrderItem, Vehicle, WorkshopOrder } from '../types';
import { PRIORITY_CONFIG, STATUS_CONFIG } from '../constants';
import BudgetDiscountInput from './BudgetDiscountInput';
import { workshopDateTime } from '../utils/mechanicScheduling';

export type MobileOrderTab = 'details' | 'items' | 'documents' | 'history' | 'vehicle';
const extraTabs: { id: MobileOrderTab; label: string }[] = [
  { id: 'documents', label: 'Documentos' }, { id: 'history', label: 'Histórico' }, { id: 'vehicle', label: 'Histórico do veículo' }
];
const shortTabLabel: Partial<Record<MobileOrderTab, string>> = { documents: 'Docs', history: 'Histórico', vehicle: 'Veículo' };
const money = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function MobileOrderHeader({ order, vehicle, client, tab, scheduling, onTab, onClose, onDelete, onRevert }: {
  order: WorkshopOrder; vehicle?: Vehicle; client?: Client | null; tab: MobileOrderTab; scheduling: boolean;
  onTab: (tab: MobileOrderTab) => void; onClose: () => void; onDelete: () => void; onRevert: () => void;
}) {
  const [menu, setMenu] = useState<'sections' | 'actions' | null>(null);
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: PointerEvent) => {
      if (!header.current?.contains(event.target as Node)) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); setMenu(null); }
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', escape, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', escape, true);
    };
  }, [menu]);
  const extra = extraTabs.find(item => item.id === tab);
  const select = (id: MobileOrderTab) => { onTab(id); setMenu(null); };
  return <header className="mo-header" ref={header}>
    <div className="mo-topbar">
      <button type="button" className="mo-icon-button" aria-label={scheduling ? 'Voltar ao resumo' : 'Voltar à produção'} onClick={onClose}><ArrowLeft size={21} /></button>
      <span className="mo-top-label">OS #{order.id}</span>
      <span className="mo-status">{scheduling ? 'Agendamento' : STATUS_CONFIG[order.status].label}</span>
      {!scheduling && <div className="mo-menu-anchor">
        <button type="button" className="mo-icon-button" aria-label="Ações da OS" aria-expanded={menu === 'actions'} onClick={() => setMenu(menu === 'actions' ? null : 'actions')}><MoreHorizontal size={22} /></button>
        {menu === 'actions' && <div className="mo-popover">
          <button type="button" disabled={[OSStatus.BUDGET, OSStatus.RECEPTION, OSStatus.CANCELLED].includes(order.status)} onClick={() => { setMenu(null); onRevert(); }}><Undo2 size={17} /> Estornar etapa</button>
          <button type="button" className="mo-danger" disabled={order.status === OSStatus.CANCELLED} onClick={() => { setMenu(null); onDelete(); }}><Trash2 size={17} /> Cancelar OS</button>
        </div>}
      </div>}
    </div>
    <div className="mo-heading">
      <h2 id="order-details-title">{[vehicle?.brand, vehicle?.model].filter(Boolean).join(' ') || 'Veículo não informado'}</h2>
      <div className="mo-heading-meta">
        <span className="mo-plate">{vehicle?.plate || 'Sem placa'}</span>
        <p>{client?.name || 'Cliente não informado'}</p>
        {client?.phone && <a aria-label={'Ligar para ' + client.phone} href={'tel:' + client.phone.replace(/[^+\d]/g, '')}><Phone size={17} /></a>}
      </div>
    </div>
    {!scheduling && <nav className="mo-tabs" aria-label="Seções da OS">
      <button type="button" aria-pressed={tab === 'details'} onClick={() => select('details')}>Resumo</button>
      <button type="button" aria-pressed={tab === 'items'} onClick={() => select('items')}>Orçamento</button>
      <div className="mo-menu-anchor">
        <button type="button" aria-label={extra ? extra.label + ' — outras seções' : 'Mais seções'} aria-expanded={menu === 'sections'} aria-pressed={!!extra} onClick={() => setMenu(menu === 'sections' ? null : 'sections')}>{shortTabLabel[tab] || 'Mais'} <ChevronDown size={15} /></button>
        {menu === 'sections' && <div className="mo-popover">{extraTabs.map(item => <button type="button" key={item.id} onClick={() => select(item.id)}>{item.label}{tab === item.id && <Check size={15} />}</button>)}</div>}
      </div>
    </nav>}
  </header>;
}

export function MobileOrderSummary({ order, mechanic, diagnosis, observation, onObservation, onAdd, onReschedule, classification }: {
  order: WorkshopOrder; mechanic?: Mechanic; diagnosis: string; observation: string;
  classification: React.ReactNode;
  onObservation: (value: string) => void; onAdd: () => void; onReschedule: () => void;
}) {
  const scheduled = order.scheduledDate && !Number.isNaN(new Date(order.scheduledDate).getTime()) ? workshopDateTime(new Date(order.scheduledDate)) : null;
  return <div className="mo-stack">
    <section className="order-original-report"><p>Relato original</p><blockquote>{order.reportedFault || 'Nenhum relato.'}</blockquote></section>
    {classification}
    {scheduled && <section className="mo-section"><div className="mo-section-heading"><h3><Clock size={17} /> Agendamento</h3>
      {order.status === OSStatus.SCHEDULED && <button type="button" className="mo-link" onClick={onReschedule}>Reagendar</button>}</div>
      <p className="mo-text">{scheduled.date.split('-').reverse().join('/')} às {scheduled.time}</p><p className="mo-muted">{mechanic?.name || 'Sem mecânico'}</p>
    </section>}
    <section className="mo-section"><h3><FileText size={17} /> Diagnóstico e observações</h3>
      {order.status !== OSStatus.FINISHED && <><label className="mo-field-label" htmlFor="mobile-observation">Nova observação</label>
        <textarea id="mobile-observation" value={observation} onChange={e => onObservation(e.target.value)} placeholder="Escreva uma observação…" rows={3} />
        <button type="button" className="mo-secondary" disabled={!observation.trim()} onClick={onAdd}><Plus size={17} /> Adicionar observação</button></>}
      {diagnosis ? <p className="mo-text mo-note">{diagnosis}</p> : <p className="mo-muted">Nenhuma observação registrada.</p>}
    </section>
  </div>;
}

export function MobileOrderBudget({ items, editable, subtotal, discount, discountType, discountValue, total, notes, onDiscount, onDiscountType, onNotes, onAdd, onRemove, onPrint, onShare, onAuth }: {
  items: OrderItem[]; editable: boolean; subtotal: number; discount: number; discountType: 'value' | 'percent'; discountValue: number; total: number; notes: string;
  onDiscount: (value: number) => void; onDiscountType: (value: 'value' | 'percent') => void; onNotes: (value: string) => void;
  onAdd: () => void; onRemove: (id: string) => void; onPrint: () => void; onShare: () => void; onAuth?: () => void;
}) {
  return <div className="mo-stack">
    <section className="mo-section"><div className="mo-section-heading"><h3><Wrench size={17} /> Itens do orçamento</h3>
      {editable && <button type="button" className="mo-link" onClick={onAdd}><Plus size={16} /> Adicionar</button>}</div>
      {items.length ? <ul className="mo-item-list">{items.map(item => <li key={item.id}>
        <div><strong>{item.description}</strong><span>{item.type === 'PART' ? 'Peça' : 'Serviço'} · Qtd. {item.quantity}</span></div>
        <div className="mo-item-end"><b>{money(item.price * item.quantity)}</b>{editable && <button type="button" aria-label={'Remover ' + item.description} onClick={() => onRemove(item.id)}><Trash2 size={16} /></button>}</div>
      </li>)}</ul> : <p className="mo-muted">Nenhum item adicionado.</p>}
    </section>
    <section className="mo-section"><h3>Valores</h3><div className="mo-value-line"><span>Subtotal</span><strong>{money(subtotal)}</strong></div>
      <label className="mo-field-label" htmlFor="budget-discount">Desconto</label><div className="mo-discount">
        <select aria-label="Tipo de desconto" disabled={!editable} value={discountType} onChange={e => onDiscountType(e.target.value as 'value' | 'percent')}><option value="value">R$</option><option value="percent">%</option></select>
        <BudgetDiscountInput key={discountType} value={discount} onChange={onDiscount} disabled={!editable} />
      </div><div className="mo-value-line mo-total"><span>Total final</span><strong>{money(total)}</strong></div>
      {discountType === 'percent' && <p className="mo-muted">Desconto aplicado: {money(discountValue)}</p>}
    </section>
    <section className="mo-section"><h3>Observações do orçamento</h3><textarea aria-label="Observações do orçamento" value={notes} onChange={e => onNotes(e.target.value)} disabled={!editable} rows={4} /></section>
    <section className="mo-section"><h3>Compartilhar e imprimir</h3><div className="mo-tool-row">
      <button type="button" className="mo-secondary" onClick={onPrint}><Printer size={16} /> Imprimir</button>
      {editable && <button type="button" className="mo-secondary" onClick={onShare}><Share2 size={16} /> WhatsApp</button>}
      {onAuth && <button type="button" className="mo-secondary" onClick={onAuth}>Termo</button>}
    </div></section>
  </div>;
}

export function MobileOrderFooter({ primary, onPrimary, disabled, onSave, saving, onBack }: {
  primary: string; onPrimary: () => void; disabled?: boolean; onSave?: () => void; saving?: boolean; onBack?: () => void;
}) {
  return <footer className="mo-footer">
    {onBack && <button type="button" className="mo-secondary" onClick={onBack}>Voltar</button>}
    {onSave && <button type="button" className="mo-secondary" disabled={saving} onClick={onSave}>Salvar</button>}
    <button type="button" className="mo-primary" disabled={disabled || saving} onClick={onPrimary}>{saving ? 'Salvando…' : primary} <ArrowRight size={17} /></button>
  </footer>;
}
