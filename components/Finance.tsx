
import React, { useContext, useState, useMemo } from 'react';
import { WorkshopContext } from '../App';
import { DollarSign, TrendingUp, TrendingDown, Clock, Plus, X, Trash2 } from 'lucide-react';
import { Transaction, WorkshopOrder, Vehicle, Client } from '../types';

const formatBRL = (value: number) => value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const formatMovementDate = (value?: string) => {
  const date = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return date ? `${date[3]}/${date[2]}/${date[1]}` : '—';
};

const Finance: React.FC = () => {
  const context = useContext(WorkshopContext);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Date Filter State
  const [startDate, setStartDate] = useState(() => {
    const date = new Date();
    return new Date(date.getFullYear(), date.getMonth(), 1).toISOString().split('T')[0];
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedPaymentMethodFilter, setSelectedPaymentMethodFilter] = useState('');
  const [transactionToDelete, setTransactionToDelete] = useState<string | null>(null);

  if (!context) return null;
  const { transactions, orders, vehicles, clients, addTransaction, deleteTransaction, paymentMethods } = context;

  // Filter Transactions by Date Range
  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      if (!t.date) return false;
      const tDate = t.date.split('T')[0]; // Normalize to YYYY-MM-DD
      const dateMatch = tDate >= startDate && tDate <= endDate;
      const methodMatch = selectedPaymentMethodFilter ? t.paymentMethod === selectedPaymentMethodFilter : true;
      return dateMatch && methodMatch;
    });
  }, [transactions, startDate, endDate, selectedPaymentMethodFilter]);

  const combinedList = [...filteredTransactions].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  const ordersById = new Map<string, WorkshopOrder>(orders.map((order: WorkshopOrder) => [order.id, order]));
  const vehiclesById = new Map<string, Vehicle>(vehicles.map((vehicle: Vehicle) => [vehicle.id, vehicle]));
  const clientsById = new Map<string, Client>(clients.map((client: Client) => [client.id, client]));
  const getTransactionIdentity = (row: Transaction) => {
    const legacy = row.description?.match(/^Receita\s+OS\s*#?([^\s]+)\s*[-–]\s*(.+)$/i);
    const order = row.orderId ? ordersById.get(row.orderId) : undefined;
    const vehicle = order ? vehiclesById.get(order.vehicleId) : undefined;
    const client = vehicle ? clientsById.get(vehicle.clientId) : undefined;
    return {
      client: client?.name || legacy?.[2] || row.description || '—',
      order: (row.orderId || legacy?.[1] || '—').replace(/^#/, ''),
    };
  };

  // Calculate Stats based on FILTERED transactions (as per user request "verificar o faturamento no periodo selecionado")
  const stats = useMemo(() => {
    const pendingIn = filteredTransactions.filter(t => t.type === 'IN' && t.status === 'PENDING').reduce((acc, t) => acc + t.amount, 0);
    const pendingOut = filteredTransactions.filter(t => t.type === 'OUT' && t.status === 'PENDING').reduce((acc, t) => acc + t.amount, 0);

    const realizedIn = filteredTransactions.filter(t => t.type === 'IN' && t.status === 'PAID').reduce((acc, t) => acc + t.amount, 0);
    const realizedOut = filteredTransactions.filter(t => t.type === 'OUT' && t.status === 'PAID').reduce((acc, t) => acc + t.amount, 0);
    const flow = realizedIn - realizedOut;

    return [
      { label: 'A receber', value: formatBRL(pendingIn), icon: TrendingUp, tone: 'income' },
      { label: 'A pagar', value: formatBRL(pendingOut), icon: TrendingDown, tone: 'expense' },
      { label: 'Fluxo do período', value: formatBRL(flow), icon: DollarSign, tone: flow >= 0 ? 'flow' : 'expense' },
      { label: 'Transações', value: filteredTransactions.length.toString(), icon: Clock, tone: 'count' },
    ];
  }, [filteredTransactions]);

  return (
    <div className="finance-page flex-1 min-w-0 p-4 md:p-6 space-y-4 overflow-y-auto bg-slate-50/50 dark:bg-dark-root/50 transition-colors duration-300">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-dark-text tracking-tight transition-colors">Módulo Financeiro</h2>
          <p className="text-slate-500 dark:text-dark-secondary text-sm">Controle de receitas, despesas e fluxo de caixa.</p>
        </div>
        <div className="finance-filters flex flex-wrap items-center gap-2">
          <div className="finance-period flex items-center gap-2 bg-white dark:bg-dark-primary p-1 rounded-xl border border-slate-200 dark:border-dark-border shadow-sm transition-colors">
            <input
              type="date"
              aria-label="Início do período financeiro"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="text-xs font-bold text-slate-600 dark:text-dark-secondary bg-transparent border-none outline-none focus:ring-0"
            />
            <span className="text-slate-300 dark:text-dark-muted font-bold">-</span>
            <input
              type="date"
              aria-label="Fim do período financeiro"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="text-xs font-bold text-slate-600 dark:text-dark-secondary bg-transparent border-none outline-none focus:ring-0"
            />
            <div className="px-2 text-[10px] font-black uppercase text-slate-400 dark:text-dark-muted tracking-widest border-l border-slate-100 dark:border-dark-border pl-2">
              Período
            </div>
          </div>

          <div className="flex items-center gap-2 bg-white dark:bg-dark-primary p-1 rounded-xl border border-slate-200 dark:border-dark-border shadow-sm px-3 transition-colors">
            <select
              className="text-xs font-bold text-slate-600 dark:text-dark-secondary bg-transparent border-none outline-none focus:ring-0 min-w-[100px]"
              value={selectedPaymentMethodFilter}
              onChange={(e) => setSelectedPaymentMethodFilter(e.target.value)}
            >
              <option value="" className="dark:bg-dark-primary dark:text-dark-secondary">Todas as formas</option>
              {paymentMethods?.map(p => (
                <option key={p.id} value={p.name} className="dark:bg-dark-primary dark:text-dark-secondary">{p.name}</option>
              ))}
            </select>
            <div className="px-2 text-[10px] font-black uppercase text-slate-400 dark:text-dark-muted tracking-widest border-l border-slate-100 dark:border-dark-border pl-2">
              Pagamento
            </div>
          </div>
          <button onClick={() => setIsModalOpen(true)} className="bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-sm flex items-center gap-2 transition-all active:scale-95 shadow-indigo-100 dark:shadow-indigo-900/20">
            <Plus className="w-4 h-4" /> Novo Lançamento
          </button>
        </div>
      </header>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        {stats.map((s, i) => (
          <div key={i} className="finance-kpi" data-tone={s.tone}>
            <div className="finance-kpi-icon">
              <s.icon size={19} />
            </div>
            <div className="min-w-0">
              <p className="finance-kpi-label">{s.label}</p>
              <p className="finance-kpi-value">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border rounded-xl overflow-hidden transition-colors">
        <div className="p-4 border-b border-slate-100 dark:border-dark-border/50 flex items-center justify-between bg-slate-50/30 dark:bg-dark-card/50">
          <h3 className="font-bold text-slate-800 dark:text-dark-text">Movimentações</h3>
          <div className="flex gap-2">
            {/* Future filters */}
          </div>
        </div>
        <div className="overflow-x-auto">
          {combinedList.length === 0 ? (
            <div className="p-8 text-center text-slate-400 dark:text-dark-muted font-medium">Nenhuma movimentação no período selecionado.</div>
          ) : (
            <table className="finance-record-table mobile-responsive-table w-full text-left text-sm">
              <thead className="bg-slate-50 dark:bg-dark-elevated/30 border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th scope="col" className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest">OS</th>
                  <th scope="col" className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest">Cliente</th>
                  <th scope="col" className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest">Data da movimentação</th>
                  <th scope="col" className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest">Forma de pgto</th>
                  <th className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest text-right">Valor</th>
                  <th className="px-6 py-4 font-bold text-slate-500 dark:text-dark-secondary uppercase text-[10px] tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {combinedList.map((row) => {
                  const identity = getTransactionIdentity(row);
                  return (
                  <tr key={row.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors">
                    <td data-label="OS" className="px-6 py-4 text-slate-500 dark:text-dark-secondary text-xs">{identity.order === '—' ? '—' : '#' + identity.order}</td>
                    <td data-label="Cliente" className="px-6 py-4 font-bold text-slate-800 dark:text-dark-text">{identity.client}</td>
                    <td data-label="Data da movimentação" className="px-6 py-4 text-slate-500 dark:text-dark-secondary text-xs whitespace-nowrap">{formatMovementDate(row.date)}</td>
                    <td data-label="Forma de pgto" className="px-6 py-4 text-slate-500 dark:text-dark-secondary text-xs font-bold uppercase tracking-wider">{row.paymentMethod || '-'}</td>
                    <td data-label="Valor" className={`px-6 py-4 font-black text-right ${row.type === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-dark-text'}`}>
                      {formatBRL(row.amount)}
                    </td>
                    <td data-label="Ações" className="px-6 py-4 text-center">
                      <button
                        onClick={() => setTransactionToDelete(row.id)}
                        aria-label="Excluir movimentação" title="Excluir movimentação"
                        className="inline-flex items-center justify-center p-2 rounded-lg text-slate-500 dark:text-dark-secondary hover:text-red-500 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition-colors"
                      >
                        <Trash2 size={16} />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Delete Confirmation Modal */}
      {transactionToDelete && (
        <div className="fixed inset-0 bg-slate-900/40 dark:bg-dark-primary/60 backdrop-blur-sm z-[9999] flex items-center justify-center p-4">
          <div className="bg-white dark:bg-dark-card rounded-2xl shadow-2xl max-w-sm w-full p-6 animate-in fade-in zoom-in-95 duration-200 border border-slate-200 dark:border-dark-border">
            <h3 className="text-lg font-bold text-slate-900 dark:text-dark-text mb-2">Confirmar Exclusão</h3>
            <p className="text-slate-500 dark:text-dark-secondary text-sm mb-6">
              Tem certeza que deseja excluir esta transação? Essa ação não pode ser desfeita.
            </p>
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setTransactionToDelete(null)}
                className="px-4 py-2 text-slate-600 dark:text-dark-secondary hover:bg-slate-100 dark:hover:bg-dark-elevated rounded-lg font-bold text-sm transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  if (transactionToDelete) deleteTransaction(transactionToDelete);
                  setTransactionToDelete(null);
                }}
                className="px-4 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg font-bold text-sm shadow-sm transition-colors"
              >
                Sim, Excluir
              </button>
            </div>
          </div>
        </div>
      )}

      {isModalOpen && (
        <TransactionModal onClose={() => setIsModalOpen(false)} onSave={addTransaction} paymentMethods={paymentMethods} />
      )}
    </div>
  );
};

interface TransactionModalProps {
  onClose: () => void;
  onSave: (t: Transaction) => Promise<void>;
  paymentMethods: import('../types').PaymentMethod[];
}

const TransactionModal: React.FC<TransactionModalProps> = ({ onClose, onSave, paymentMethods }) => {
  const [formData, setFormData] = useState({
    description: '',
    category: 'Geral',
    amount: '',
    type: 'OUT' as 'IN' | 'OUT',
    status: 'PAID' as 'PENDING' | 'PAID',
    date: new Date().toISOString().split('T')[0],
    paymentMethod: ''
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const newTransaction: Transaction = {
      id: crypto.randomUUID(), // Temp ID, DB will likely ignore or use it
      ...formData,
      amount: Number(formData.amount)
    };
    await onSave(newTransaction);
    onClose();
  };

  const inputClass = "w-full p-3 bg-slate-50 dark:bg-dark-primary/50 border border-slate-200 dark:border-dark-border rounded-xl text-sm font-bold text-slate-700 dark:text-dark-text outline-none focus:ring-2 focus:ring-indigo-500 focus:bg-white dark:focus:bg-dark-primary transition-all";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-dark-card w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-dark-border transition-colors" onClick={e => e.stopPropagation()}>
        <header className="px-6 py-4 border-b border-slate-100 dark:border-dark-border/50 flex justify-between items-center bg-slate-50/50 dark:bg-dark-card/50">
          <h3 className="text-sm font-black text-slate-900 dark:text-dark-text uppercase tracking-tight">Novo Lançamento</h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400 dark:text-dark-muted hover:text-slate-600 dark:hover:text-dark-secondary" /></button>
        </header>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Descrição</label>
            <input required className={inputClass} placeholder="Ex: Aluguel, Peças, Serviço X..." value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Valor (R$)</label>
              <input required type="number" step="0.01" className={inputClass} placeholder="0.00" value={formData.amount} onChange={e => setFormData({ ...formData, amount: e.target.value })} />
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Data</label>
              <input required type="date" className={inputClass} value={formData.date} onChange={e => setFormData({ ...formData, date: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Tipo</label>
              <div className="flex bg-slate-100 dark:bg-dark-primary p-1 rounded-xl">
                <button type="button" onClick={() => setFormData({ ...formData, type: 'IN' })} className={`flex-1 py-2 rounded-lg text-xs font-black uppercase ${formData.type === 'IN' ? 'bg-emerald-500 text-white shadow-sm' : 'text-slate-500 dark:text-dark-secondary hover:text-slate-700 dark:hover:text-dark-text'}`}>Entrada</button>
                <button type="button" onClick={() => setFormData({ ...formData, type: 'OUT' })} className={`flex-1 py-2 rounded-lg text-xs font-black uppercase ${formData.type === 'OUT' ? 'bg-red-500 text-white shadow-sm' : 'text-slate-500 dark:text-dark-secondary hover:text-slate-700 dark:hover:text-dark-text'}`}>Saída</button>
              </div>
            </div>
            <div>
              <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Status</label>
              <select className={inputClass} value={formData.status} onChange={e => setFormData({ ...formData, status: e.target.value as any })}>
                <option value="PAID" className="dark:bg-dark-primary">Pago / Recebido</option>
                <option value="PENDING" className="dark:bg-dark-primary">Pendente</option>
              </select>
            </div>
          </div>
          <div>
            <input className={inputClass} placeholder="Ex: Fixo, Variável, Peças..." value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })} />
          </div>

          <div>
            <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1 mb-1 block">Forma de Pagamento</label>
            <select className={inputClass} value={formData.paymentMethod} onChange={e => setFormData({ ...formData, paymentMethod: e.target.value })}>
              <option value="" className="dark:bg-dark-primary">Nenhuma / Outros</option>
              {paymentMethods?.filter(p => p.active).map(p => (
                <option key={p.id} value={p.name} className="dark:bg-dark-primary">{p.name}</option>
              ))}
            </select>
          </div>

          <button type="submit" className="w-full py-3.5 bg-indigo-600 text-white font-black text-xs uppercase tracking-widest rounded-xl shadow-lg shadow-indigo-100 dark:shadow-indigo-900/20 hover:bg-indigo-700 active:scale-[0.98] transition-all mt-4">
            Salvar Lançamento
          </button>
        </form>
      </div>
    </div>
  );
};

export default Finance;
