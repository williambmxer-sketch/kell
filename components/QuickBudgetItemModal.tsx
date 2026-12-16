import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, Plus, Search, X } from 'lucide-react';
import type { InventoryItem, OrderItem, Service } from '../types';

type ItemDraft = Omit<OrderItem, 'id'>;
interface Props {
  inventory: InventoryItem[];
  services: Service[];
  onAdd: (item: ItemDraft) => Promise<void>;
  onClose: () => void;
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const formatMoney = (value: number) => value.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const moneyFromInput = (value: string) => Number(value.replace(/\D/g, '').slice(0, 12) || '0') / 100;

const QuickBudgetItemModal: React.FC<Props> = ({ inventory, services, onAdd, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const description = useRef<HTMLInputElement>(null);
  const quantity = useRef<HTMLInputElement>(null);
  const price = useRef<HTMLInputElement>(null);
  const saving = useRef(false);
  const [type, setType] = useState<'PART' | 'SERVICE'>('PART');
  const [catalog, setCatalog] = useState(false);
  const [desc, setDesc] = useState('');
  const [qty, setQty] = useState('1');
  const [amount, setAmount] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [days, setDays] = useState('2');
  const [focused, setFocused] = useState(false);
  const [selected, setSelected] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<string[]>([]);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    description.current?.focus();
    return () => { element?.close(); };
  }, []);

  const query = normalize(desc.trim());
  const entries = type === 'PART'
    ? inventory.map(item => ({ id: item.id, name: item.name, code: item.code, price: item.salePrice }))
    : services.map(item => ({ id: item.id, name: item.name, code: item.code, price: item.price }));
  const results = catalog && focused && query ? entries.filter(item => normalize(`${item.name} ${item.code || ''}`).includes(query)).slice(0, 8) : [];
  const focusQuantity = () => { setFocused(false); quantity.current?.focus(); quantity.current?.select(); };
  const selectEntry = (item: typeof entries[number]) => {
    setDesc(item.name); setAmount(item.price > 0 ? formatMoney(item.price) : ''); setError('');
    focusQuantity();
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving.current) return;
    if (!desc.trim()) { setError('Informe a descrição.'); description.current?.focus(); return; }
    const count = Number(qty), value = moneyFromInput(amount), arrivalDays = Number(days);
    if (!Number.isInteger(count) || count < 1) { setError('Informe uma quantidade válida.'); quantity.current?.focus(); return; }
    if (!value) { setError('Informe um preço maior que zero.'); price.current?.focus(); return; }
    if (waiting && type === 'PART' && (!Number.isInteger(arrivalDays) || arrivalDays < 1 || arrivalDays > 3650)) {
      setError('Informe um prazo válido em dias.'); return;
    }
    saving.current = true; setBusy(true); setError(''); setFocused(false);
    try {
      await onAdd({ type, description: desc.trim(), quantity: count, price: value,
        waitingForParts: type === 'PART' && waiting,
        expectedArrival: type === 'PART' && waiting ? new Date(Date.now() + arrivalDays * 86400000).toISOString() : undefined });
      setAdded(previous => [desc.trim(), ...previous]);
      setDesc(''); setQty('1'); setAmount(''); setWaiting(false); setDays('2'); setSelected(0);
      requestAnimationFrame(() => description.current?.focus());
    } catch (err) {
      console.error(err); setError('Não foi possível salvar o item. Tente novamente.');
    } finally { saving.current = false; setBusy(false); }
  };
  const field = 'w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-dark-border dark:bg-dark-primary dark:text-dark-text';
  return createPortal(
    <dialog ref={dialog} aria-labelledby="quick-item-title" onCancel={event => { event.preventDefault(); if (!saving.current) onClose(); }}
      className="fixed m-auto max-h-[90dvh] w-[min(94vw,520px)] overflow-auto rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl backdrop:bg-black/55 dark:border-dark-border dark:bg-dark-card dark:text-dark-text">
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-3">
          <div><h2 id="quick-item-title" className="text-lg font-bold">Adicionar itens</h2><p className="mt-1 text-xs text-slate-500 dark:text-dark-secondary">Inclua vários itens sem fechar esta janela.</p></div>
          <button type="button" aria-label="Fechar inclusão" disabled={busy} onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100 dark:hover:bg-dark-hover"><X size={18} /></button>
        </div>
        <form onSubmit={submit} className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-dark-elevated">
              {(['PART', 'SERVICE'] as const).map(t => <button key={t} type="button" aria-pressed={type === t} onClick={() => {
                if (t !== type) { setType(t); setDesc(''); setAmount(''); setWaiting(false); setSelected(0); setError(''); }
              }} className={`rounded-md px-3 py-1.5 text-xs font-semibold ${type === t ? 'bg-white text-slate-900 shadow-sm dark:bg-dark-card dark:text-dark-text' : 'text-slate-500 dark:text-dark-secondary'}`}>
                {t === 'PART' ? 'Peça' : 'Serviço'}
              </button>)}
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input type="checkbox" role="switch" checked={catalog} onChange={e => { setCatalog(e.target.checked); setSelected(0); }} className="peer sr-only" />
              <span className="relative h-5 w-9 rounded-full bg-slate-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-indigo-600 peer-checked:after:translate-x-4 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500 dark:bg-dark-border-strong" /> Buscar no catálogo
            </label>
          </div>
          <div className="relative">
            <label className="mb-1 block text-xs font-semibold" htmlFor="quick-item-description">Descrição</label>
            <input id="quick-item-description" ref={description} value={desc} autoComplete="off" placeholder={catalog ? 'Busque por nome ou código' : 'Ex. Engrenagem da 4ª'}
              className={field} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
              onChange={e => { setDesc(e.target.value); setSelected(0); setFocused(true); setError(''); }}
              onKeyDown={e => {
                if (e.key === 'ArrowDown' && results.length) { e.preventDefault(); setSelected(i => (i + 1) % results.length); }
                if (e.key === 'ArrowUp' && results.length) { e.preventDefault(); setSelected(i => (i - 1 + results.length) % results.length); }
                if (e.key === 'Enter') { e.preventDefault(); if (results[selected]) selectEntry(results[selected]); else focusQuantity(); }
              }} />
            {results.length > 0 && <div className="absolute z-10 mt-1 max-h-48 w-full overflow-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-dark-border dark:bg-dark-elevated">
              {results.map((item, i) => <button key={item.id} type="button" onMouseDown={e => e.preventDefault()} onClick={() => selectEntry(item)}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs ${i === selected ? 'bg-indigo-50 dark:bg-dark-hover' : ''}`}>
                <span><Search size={12} className="mr-1 inline" />{item.name} {item.code && <span className="opacity-60">· {item.code}</span>}</span>
                <span className="whitespace-nowrap font-semibold">R$ {formatMoney(item.price || 0)}</span>
              </button>)}
            </div>}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label htmlFor="quick-item-qty" className="mb-1 block text-xs font-semibold">Quantidade</label>
              <input id="quick-item-qty" ref={quantity} type="number" min="1" step="1" value={qty} onChange={e => setQty(e.target.value)} onFocus={e => e.target.select()}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); price.current?.focus(); price.current?.select(); } }} className={field} /></div>
            <div><label htmlFor="quick-item-price" className="mb-1 block text-xs font-semibold">Preço unitário · R$</label>
              <input id="quick-item-price" ref={price} inputMode="numeric" value={amount} placeholder="0,00" onFocus={e => e.target.select()}
                onKeyDown={e => {
                  if (e.key !== 'Backspace') return;
                  e.preventDefault();
                  const field = e.currentTarget;
                  if (field.selectionStart === 0 && field.selectionEnd === field.value.length) { setAmount(''); return; }
                  const digits = amount.replace(/\D/g, '').replace(/^0+/, '').slice(0, -1);
                  setAmount(digits ? formatMoney(Number(digits) / 100) : '');
                }}
                onChange={e => { const raw = e.target.value; setAmount(raw.replace(/\D/g, '') ? formatMoney(moneyFromInput(raw)) : ''); setError(''); }} className={field} /></div>
          </div>
          {type === 'PART' && <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-2 font-semibold"><input type="checkbox" checked={waiting} onChange={e => setWaiting(e.target.checked)} className="accent-amber-600" /> Aguardar peça</label>
            {waiting && <label className="flex items-center gap-2">Prazo em dias <input type="number" min="1" max="3650" value={days} onChange={e => setDays(e.target.value)} className="w-16 rounded border border-slate-300 bg-transparent px-2 py-1 dark:border-dark-border" /></label>}
          </div>}
          {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
          <button type="submit" disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"><Plus size={17} />{busy ? 'Salvando...' : 'Adicionar item'}</button>
        </form>
        {added.length > 0 && <div role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300">
          <p className="flex items-center gap-2 font-semibold"><CheckCircle2 size={15} /> {added.length} {added.length === 1 ? 'item adicionado' : 'itens adicionados'}</p>
          <p className="mt-1">Último: {added[0]}</p>
        </div>}
      </div>
    </dialog>, document.body);
};

export default QuickBudgetItemModal;
