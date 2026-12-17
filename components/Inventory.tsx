
import React, { useContext, useState } from 'react';
import { WorkshopContext } from '../App';
import { AlertTriangle, Package, TrendingUp, Settings2, Cpu, Trash2, Edit3, X, Save, Clock, CreditCard, FileText, Wrench } from 'lucide-react';
import { InventoryItem, Service, Gearbox, PaymentMethod } from '../types';
import GearboxReport from './Reports/GearboxReport';
import MechanicsPanel from './MechanicsPanel';
import MechanicModal from './MechanicModal';
import { RegistrationSearch, RegistrationAddButton } from './RegistrationControls';

const Inventory: React.FC = () => {
  const context = useContext(WorkshopContext);
  const [activeTab, setActiveTab] = useState<'parts' | 'services' | 'gearboxes' | 'brands' | 'payment-methods' | 'mechanics'>('parts');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedBrand, setSelectedBrand] = useState('');

  // Report State
  const [showReport, setShowReport] = useState(false);
  const [reportMonth, setReportMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM

  // CRUD states
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [itemToDelete, setItemToDelete] = useState<string | null>(null);

  if (!context) return null;
  const {
    inventory, gearboxes, services, brands, orders, vehicles, // Added orders, vehicles
    addInventoryItem, updateInventoryItem, deleteInventoryItem,
    addService, updateService, deleteService,
    addGearbox, updateGearbox, deleteGearbox,
    addBrand, deleteBrand,
    paymentMethods, addPaymentMethod, deletePaymentMethod, togglePaymentMethod
  } = context;

  const filteredInventory = inventory.filter(i => i.name.toLowerCase().includes(searchTerm.toLowerCase()) || i.code.toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredServices = services.filter(s => s.name.toLowerCase().includes(searchTerm.toLowerCase()) || s.code.toLowerCase().includes(searchTerm.toLowerCase()));
  const filteredGearboxes = gearboxes.filter(e => {
    const matchesSearch = e.model.toLowerCase().includes(searchTerm.toLowerCase()) || e.code.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesBrand = selectedBrand ? e.brand === selectedBrand : true;
    return matchesSearch && matchesBrand;
  });
  const filteredBrands = brands.filter(b => b.name.toLowerCase().includes(searchTerm.toLowerCase()));

  // ... (stats array - same as before)
  const stats = [
    { label: 'Peças em Estoque', value: inventory.reduce((acc, i) => acc + i.stock, 0), icon: Package, color: 'text-slate-600', bg: 'bg-slate-50' },
    { label: 'Abaixo do Mínimo', value: inventory.filter(i => i.stock < i.minStock).length, icon: AlertTriangle, color: 'text-red-600', bg: 'bg-red-50' },
    { label: 'Marcas Cadastradas', value: brands.length, icon: TrendingUp, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Câmbios em Base', value: gearboxes.length, icon: Cpu, color: 'text-indigo-600', bg: 'bg-indigo-50' },
    { label: 'Formas Pagto', value: paymentMethods?.length || 0, icon: CreditCard, color: 'text-violet-600', bg: 'bg-violet-50' },
  ];

  const handleOpenModal = (item?: any) => {
    setEditingItem(item || null);
    setIsModalOpen(true);
  };

  const handleDelete = (id: string) => {
    setItemToDelete(id);
  };

  const performDelete = () => {
    if (!itemToDelete) return;
    if (activeTab === 'parts') deleteInventoryItem(itemToDelete);
    else if (activeTab === 'services') deleteService(itemToDelete);
    else if (activeTab === 'gearboxes') deleteGearbox(itemToDelete);
    else if (activeTab === 'brands') deleteBrand(itemToDelete);
    else if (activeTab === 'payment-methods') deletePaymentMethod(itemToDelete);
    setItemToDelete(null);
  };

  return (
    <div className="flex-1 min-h-0 min-w-0 flex flex-col p-4 md:p-6 gap-4 md:gap-6 overflow-hidden bg-slate-50/50 dark:bg-dark-root/50 transition-colors duration-300">
      <header className="shrink-0 flex flex-wrap xl:flex-nowrap items-center justify-between gap-3">
        <div className="min-w-0 xl:flex-1">
          <h2 className="text-2xl font-black text-slate-900 dark:text-dark-text uppercase tracking-tight transition-colors">Catálogo Mestre</h2>
          <p className="text-slate-500 dark:text-dark-secondary text-sm font-semibold uppercase tracking-widest text-[10px]">Gestão técnica de componentes, câmbios e marcas.</p>
        </div>
      </header>

      {/* Render Report Modal */}
      {showReport && (
        <GearboxReport
          orders={orders}
          vehicles={vehicles}
          gearboxes={filteredGearboxes}
          filters={{
            month: reportMonth,
            brand: selectedBrand,
            search: searchTerm
          }}
          onClose={() => setShowReport(false)}
        />
      )}

      {/* Existing Stats Cards */}
      <div className="shrink-0 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 md:gap-3">
        {stats.map((s, i) => (
          <div key={i} className="min-w-0 bg-white dark:bg-dark-card p-3 lg:p-4 rounded-2xl border border-slate-200 dark:border-dark-border shadow-sm flex items-center gap-2 lg:gap-3">
            <div className={`shrink-0 p-2 lg:p-3 rounded-xl ${s.bg} dark:bg-opacity-10`}>
              <s.icon className={`w-5 h-5 ${s.color}`} />
            </div>
            <div>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest">{s.label}</p>
              <p className="text-lg font-black text-slate-900 dark:text-dark-text leading-none mt-1 uppercase tracking-tight">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="flex-1 min-h-0 min-w-0 bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border rounded-2xl overflow-hidden shadow-sm flex flex-col">
        <div className="shrink-0 flex border-b border-slate-100 dark:border-dark-border/50 bg-slate-50/30 dark:bg-dark-card/50 overflow-x-auto">
          <button
            onClick={() => { setActiveTab('parts'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'parts' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'
              }`}
          >
            <Package className="w-3.5 h-3.5" /> Peças
          </button>
          <button
            onClick={() => { setActiveTab('gearboxes'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'gearboxes' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'
              }`}
          >
            <Cpu className="w-3.5 h-3.5" /> Câmbios
          </button>
          <button
            onClick={() => { setActiveTab('brands'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'brands' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'
              }`}
          >
            <Settings2 className="w-3.5 h-3.5" /> Marcas
          </button>
          <button
            onClick={() => { setActiveTab('services'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'services' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'
              }`}
          >
            <Settings2 className="w-3.5 h-3.5" /> Serviços
          </button>
          <button
            onClick={() => { setActiveTab('payment-methods'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'payment-methods' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'
              }`}
          >
            <CreditCard className="w-3.5 h-3.5" /> Pagamento
          </button>
          <button
            onClick={() => { setActiveTab('mechanics'); setSearchTerm(''); }}
            className={`px-8 py-4 text-[10px] font-black transition-all flex items-center gap-2 uppercase tracking-widest border-b-2 shrink-0 ${activeTab === 'mechanics' ? 'bg-white dark:bg-dark-card text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-500' : 'text-slate-400 hover:text-slate-600 dark:hover:text-dark-secondary border-transparent'}`}
          >
            <Wrench className="w-3.5 h-3.5" /> Mecânicos
          </button>
        </div>

        <div className="registration-list-toolbar catalog-list-toolbar">
        <div className="registration-controls">
          {activeTab === 'gearboxes' && (
            <>
              <select
                value={selectedBrand}
                onChange={(e) => setSelectedBrand(e.target.value)}
                className="px-4 py-2.5 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-[11px] focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm font-bold text-slate-700 dark:text-dark-text uppercase"
              >
                <option value="">Todas as Marcas</option>
                {brands.map(b => (
                  <option key={b.id} value={b.name}>{b.name}</option>
                ))}
              </select>

              <div className="h-6 w-px bg-slate-200 dark:bg-dark-elevated mx-2"></div>

              <input
                type="month"
                value={reportMonth}
                onChange={(e) => setReportMonth(e.target.value)}
                className="px-4 py-2.5 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-[11px] focus:ring-2 focus:ring-indigo-500 outline-none transition-all shadow-sm font-bold text-slate-700 dark:text-dark-text uppercase"
              />

              <button
                onClick={() => setShowReport(true)}
                className="bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 px-4 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest flex items-center gap-2 transition-all"
              >
                <FileText className="w-4 h-4" />
                Relatório
              </button>
            </>
          )}

          <RegistrationSearch value={searchTerm} onChange={setSearchTerm}
            placeholder={`Buscar ${activeTab === 'parts' ? 'peças' : activeTab === 'services' ? 'serviços' : activeTab === 'gearboxes' ? 'câmbios' : activeTab === 'payment-methods' ? 'pagamentos' : activeTab === 'mechanics' ? 'mecânicos' : 'marcas'}...`} />
          <RegistrationAddButton onClick={() => handleOpenModal()}>
            {activeTab === 'parts' ? 'Nova peça' : activeTab === 'services' ? 'Novo serviço' : activeTab === 'gearboxes' ? 'Novo câmbio' : activeTab === 'payment-methods' ? 'Novo pagamento' : activeTab === 'mechanics' ? 'Novo mecânico' : 'Nova marca'}
          </RegistrationAddButton>
        </div>
        </div>
        {activeTab === 'mechanics' ? (
          <MechanicsPanel searchTerm={searchTerm} onEdit={handleOpenModal} />
        ) : (
        <div key={activeTab} role="region" aria-label="Lista do catálogo" tabIndex={0}
          className="flex-1 min-h-0 overflow-auto overscroll-contain custom-scrollbar focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-500 focus-visible:-outline-offset-2">
          {activeTab === 'parts' && (
            <table className="mobile-responsive-table w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest w-2/5">Item / Referência</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Fornecedor</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Saldo</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Preço Venda</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {filteredInventory.map(item => (
                  <tr key={item.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors group">
                    <td data-label="Item / Referência" className="px-6 py-4">
                      <div className="text-xs font-bold text-slate-700 dark:text-dark-text uppercase group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{item.name}</div>
                      <div className="flex gap-2 mt-0.5">
                        <span className="text-[9px] font-black text-slate-300 dark:text-dark-muted bg-slate-100 dark:bg-dark-card px-1 rounded">#{item.id}</span>
                        <span className="text-[9px] font-mono text-slate-400 uppercase">{item.code}</span>
                      </div>
                    </td>
                    <td data-label="Fornecedor" className="px-6 py-4 text-xs font-medium text-slate-500 dark:text-dark-secondary uppercase">{item.supplier}</td>
                    <td data-label="Saldo" className="px-6 py-4 text-center">
                      <span className={`text-xs font-black ${item.stock < item.minStock ? 'text-red-600 dark:text-red-400' : 'text-slate-700 dark:text-dark-secondary'}`}>{item.stock}</span>
                      <span className="text-[9px] text-slate-400 ml-1 font-bold">/ {item.minStock}</span>
                    </td>
                    <td data-label="Preço Venda" className="px-6 py-4 text-xs text-indigo-600 dark:text-indigo-400 font-black text-right font-mono tracking-tighter">R$ {item.salePrice.toLocaleString()}</td>
                    <td data-label="Ações" className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleOpenModal(item)} className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"><Edit3 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(item.id)} className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'brands' && (
            <table className="mobile-responsive-table w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Nome da Marca</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {filteredBrands.map(brand => (
                  <tr key={brand.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors group">
                    <td data-label="Nome da Marca" className="px-6 py-4">
                      <span className="text-xs font-bold text-slate-700 dark:text-dark-text uppercase">{brand.name}</span>
                      <span className="ml-2 text-[9px] font-black text-slate-300 dark:text-dark-muted bg-slate-100 dark:bg-dark-card px-1 rounded">#{brand.id}</span>
                    </td>
                    <td data-label="Ações" className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleDelete(brand.id)} className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'gearboxes' && (
            <table className="mobile-responsive-table w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest w-1/4">Cód. Câmbio</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Marca</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Modelo</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Tempo Montagem</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {filteredGearboxes.map(gearbox => (
                  <tr key={gearbox.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors group">
                    <td data-label="Cód. Câmbio" className="px-6 py-4">
                      <div className="text-xs font-black text-indigo-600 dark:text-indigo-400 uppercase font-mono tracking-widest">{gearbox.code}</div>
                      <span className="text-[9px] font-black text-slate-300 dark:text-dark-muted bg-slate-100 dark:bg-dark-card px-1 rounded block w-fit mt-1">#{gearbox.id}</span>
                    </td>
                    <td data-label="Marca" className="px-6 py-4 text-xs font-bold text-slate-700 dark:text-dark-text uppercase">{gearbox.brand}</td>
                    <td data-label="Modelo" className="px-6 py-4 text-xs font-medium text-slate-500 dark:text-dark-secondary uppercase">{gearbox.model}</td>
                    <td data-label="Tempo Montagem" className="px-6 py-4"><span className="bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 text-[9px] font-black px-2 py-0.5 rounded border border-amber-200 dark:border-amber-700/50 uppercase tracking-widest">{gearbox.assemblyTime || '-'}</span></td>
                    <td data-label="Ações" className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleOpenModal(gearbox)} className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"><Edit3 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(gearbox.id)} className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'services' && (
            <table className="mobile-responsive-table w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest w-2/5">Serviço / Especialidade</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-right">Valor MO</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {filteredServices.map(service => (
                  <tr key={service.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors group">
                    <td data-label="Serviço / Especialidade" className="px-6 py-4">
                      <div className="text-xs font-bold text-slate-700 dark:text-dark-text uppercase group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{service.name}</div>
                      <div className="flex gap-2 mt-0.5">
                        <span className="text-[9px] font-black text-slate-300 dark:text-dark-muted bg-slate-100 dark:bg-dark-card px-1 rounded">#{service.id}</span>
                        <span className="text-[9px] font-mono text-slate-400 uppercase">{service.code}</span>
                      </div>
                    </td>
                    <td data-label="Valor MO" className="px-6 py-4 text-xs text-emerald-600 dark:text-emerald-400 font-black text-right font-mono tracking-tighter">R$ {service.price.toLocaleString()}</td>
                    <td data-label="Ações" className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleOpenModal(service)} className="p-1.5 text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"><Edit3 className="w-4 h-4" /></button>
                        <button onClick={() => handleDelete(service.id)} className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {activeTab === 'payment-methods' && (
            <table className="mobile-responsive-table w-full text-left min-w-[800px]">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-dark-card border-b border-slate-200 dark:border-dark-border">
                <tr>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest">Nome do Método</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Status</th>
                  <th className="px-6 py-4 text-[10px] font-black text-slate-400 uppercase tracking-widest text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-dark-border/50">
                {paymentMethods?.filter(p => p.name.toLowerCase().includes(searchTerm.toLowerCase())).map(method => (
                  <tr key={method.id} className="hover:bg-slate-50/50 dark:hover:bg-dark-elevated/20 transition-colors group">
                    <td data-label="Nome do Método" className="px-6 py-4">
                      <span className="text-xs font-bold text-slate-700 dark:text-dark-text uppercase">{method.name}</span>
                    </td>
                    <td data-label="Status" className="px-6 py-4 text-center">
                      <button
                        onClick={() => togglePaymentMethod(method.id, !method.active)}
                        className={`px-2 py-1 rounded text-[9px] font-black uppercase tracking-wider ${method.active ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400' : 'bg-slate-100 text-slate-500 dark:bg-dark-card dark:text-dark-secondary'}`}
                      >
                        {method.active ? 'Ativo' : 'Inativo'}
                      </button>
                    </td>
                    <td data-label="Ações" className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        <button onClick={() => handleDelete(method.id)} className="p-1.5 text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors"><Trash2 className="w-4 h-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

        </div>
        )}
      </div>

      {isModalOpen && (activeTab === 'mechanics' ? (
        <MechanicModal mechanic={editingItem} onClose={() => setIsModalOpen(false)} />
      ) : (
        <InventoryModal
          type={activeTab}
          item={editingItem}
          onClose={() => setIsModalOpen(false)}
          context={{
            addInventoryItem, updateInventoryItem,
            addService, updateService,
            addGearbox, updateGearbox,
            addBrand, brands,
            addPaymentMethod
          }}
        />
      ))}

      {itemToDelete && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200" onClick={() => setItemToDelete(null)}>
          <div className="bg-white dark:bg-dark-card rounded-2xl shadow-2xl overflow-hidden max-w-sm w-full p-6 animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="w-12 h-12 bg-red-100 dark:bg-red-900/30 rounded-2xl flex items-center justify-center mb-1">
                <Trash2 className="w-6 h-6 text-red-600 dark:text-red-500" />
              </div>
              <div>
                <h3 className="text-lg font-black text-slate-900 dark:text-dark-text leading-tight mb-2">Excluir Registro?</h3>
                <p className="text-sm text-slate-500 dark:text-dark-secondary font-medium">
                  Tem certeza que deseja excluir este item? Esta ação não pode ser desfeita.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 w-full pt-2">
                <button
                  className="w-full py-2.5 bg-slate-100 hover:bg-slate-200 dark:bg-dark-elevated dark:hover:bg-dark-border-strong text-slate-700 dark:text-dark-text font-bold text-xs uppercase tracking-widest rounded-xl transition-colors"
                  onClick={() => setItemToDelete(null)}
                >
                  Cancelar
                </button>
                <button
                  className="w-full py-2.5 bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-widest rounded-xl transition-colors shadow-lg shadow-red-100 dark:shadow-red-900/20"
                  onClick={performDelete}
                >
                  Sim, Excluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface InventoryModalProps {
  type: 'parts' | 'services' | 'gearboxes' | 'brands' | 'payment-methods';
  item?: any;
  onClose: () => void;
  context: any;
}

const InventoryModal: React.FC<InventoryModalProps> = ({ type, item, onClose, context }) => {
  const [formData, setFormData] = useState<any>(item || {
    id: `i-${Date.now()}`,
    code: '',
    name: '',
    supplier: '',
    costPrice: 0,
    salePrice: 0,
    stock: 0,
    minStock: 0,
    category: '',
    time: '',
    price: 0,
    brand: '',
    model: '',
    assemblyTime: ''
  });

  // Effect to generate code for NEW gearboxes
  React.useEffect(() => {
    if (type === 'gearboxes' && !item) {
      const existingCodes = context.gearboxes?.map((g: any) => g.code) || [];
      const numbers = existingCodes
        .map((c: string) => parseInt(c.replace('AUTO-', '')))
        .filter((n: number) => !isNaN(n));

      const max = numbers.length > 0 ? Math.max(...numbers) : 0;
      const next = max + 1;
      const formatted = `AUTO-${next.toString().padStart(4, '0')}`;

      setFormData((prev: any) => ({ ...prev, code: formatted }));
    }
  }, [type, item, context.gearboxes]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (type === 'parts') {
      item ? context.updateInventoryItem(item.id, formData) : context.addInventoryItem(formData);
    } else if (type === 'services') {
      item ? context.updateService(item.id, formData) : context.addService(formData);
    } else if (type === 'gearboxes') {
      item ? context.updateGearbox(item.id, formData) : context.addGearbox(formData);
    } else if (type === 'brands') {
      item ? null : context.addBrand(formData);
    } else if (type === 'payment-methods') {
      item ? null : context.addPaymentMethod(formData.name);
    }
    onClose();
  };

  const inputClasses = "w-full p-2.5 bg-white dark:bg-dark-primary border border-slate-200 dark:border-dark-border rounded-xl text-xs font-bold text-slate-900 dark:text-dark-text focus:ring-2 focus:ring-indigo-500 outline-none transition-colors";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-dark-card w-full max-w-md rounded-2xl shadow-2xl overflow-hidden border border-slate-200 dark:border-dark-border transition-colors" onClick={e => e.stopPropagation()}>
        <header className="px-6 py-4 border-b border-slate-100 dark:border-dark-border/50 flex justify-between items-center bg-slate-50/50 dark:bg-dark-card/50">
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-dark-text uppercase tracking-tight">{item ? 'Editar' : 'Novo'} {type === 'parts' ? 'Peça' : type === 'services' ? 'Serviço' : type === 'gearboxes' ? 'Câmbio' : type === 'payment-methods' ? 'Pagamento' : 'Marca'}</h3>
            <p className="text-[9px] text-slate-400 dark:text-dark-muted font-bold uppercase tracking-widest mt-0.5">Gestão de Catálogo</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 dark:hover:bg-dark-elevated rounded-lg transition-colors"><X className="w-4 h-4 text-slate-400 dark:text-dark-muted" /></button>
        </header>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">

          {type === 'brands' && (
            <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Nome da Marca</label><input required className={inputClasses} value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
          )}

          {type === 'payment-methods' && (
            <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Descrição (Ex: Pix, Crédito)</label><input required className={inputClasses} value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
          )}

          {(type !== 'brands' && type !== 'payment-methods') && (
            <div className="grid grid-cols-2 gap-3">
              <div className={type === 'services' ? "col-span-2" : "col-span-1"}>
                <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Código / Ref</label>
                <input
                  required={type === 'gearboxes'}
                  className={`${inputClasses} ${type !== 'brands' && type !== 'payment-methods' ? 'bg-slate-100 dark:bg-dark-primary/50 text-slate-500 dark:text-dark-secondary cursor-not-allowed' : ''}`}
                  value={type === 'gearboxes' ? formData.code : 'Automático'}
                  onChange={e => type === 'gearboxes' && setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                  readOnly={true}
                />
              </div>

              {type !== 'services' && (
                <div className="col-span-1"><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">{type === 'gearboxes' ? 'Marca' : 'Fornecedor'}</label>
                  {type === 'gearboxes' ? (
                    <select required className={inputClasses} value={formData.brand} onChange={e => setFormData({ ...formData, brand: e.target.value })}>
                      <option value="">Selecione...</option>
                      {context.brands?.map((b: any) => <option key={b.id} value={b.name}>{b.name}</option>)}
                    </select>
                  ) : (
                    <input required className={inputClasses} value={formData.supplier} onChange={e => setFormData({ ...formData, supplier: e.target.value })} />
                  )}
                </div>
              )}
            </div>
          )}

          {(type !== 'brands' && type !== 'payment-methods') && (
            <div className="space-y-1">
              <label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">{type === 'parts' ? 'Descrição da Peça' : type === 'services' ? 'Nome do Serviço' : 'Modelo do Câmbio'}</label>
              <input required className={inputClasses} value={type === 'parts' ? formData.name : type === 'services' ? formData.name : formData.model} onChange={e => setFormData({ ...formData, [type === 'gearboxes' ? 'model' : 'name']: e.target.value })} />
            </div>
          )}

          {type === 'parts' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Preço Custo (R$)</label><input type="number" step="0.01" className={inputClasses} value={formData.costPrice} onChange={e => setFormData({ ...formData, costPrice: Number(e.target.value) })} /></div>
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Preço Venda (R$)</label><input type="number" step="0.01" className={inputClasses} value={formData.salePrice} onChange={e => setFormData({ ...formData, salePrice: Number(e.target.value) })} /></div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Estoque Atual</label><input type="number" className={inputClasses} value={formData.stock} onChange={e => setFormData({ ...formData, stock: Number(e.target.value) })} /></div>
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Estoque Mínimo</label><input type="number" className={inputClasses} value={formData.minStock} onChange={e => setFormData({ ...formData, minStock: Number(e.target.value) })} /></div>
              </div>
            </>
          )}

          {type === 'services' && (
            <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Valor Mão de Obra</label><input type="number" step="0.01" className={inputClasses} value={formData.price} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} /></div>
          )}

          {type === 'gearboxes' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Configuração (Tipo)</label>
                  <select className={inputClasses} value={formData.type} onChange={e => setFormData({ ...formData, type: e.target.value })}>
                    <option value="">Selecione...</option>
                    <option value="MANUAL">MANUAL</option>
                    <option value="AUTOMÁTICO">AUTOMÁTICO</option>
                    <option value="CVT">CVT</option>
                    <option value="AUTOMATIZADO">AUTOMATIZADO</option>
                    <option value="DUPLA EMBREAGEM">DUPLA EMBREAGEM</option>
                  </select>
                </div>
                <div><label className="text-[9px] font-black text-slate-400 uppercase tracking-widest ml-1">Tempo Montagem</label>
                  <select className={inputClasses} value={formData.assemblyTime} onChange={e => setFormData({ ...formData, assemblyTime: e.target.value })}>
                    <option value="">Selecione...</option>
                    {Array.from({ length: 10 }, (_, i) => {
                      const minutes = (i + 1) * 30;
                      const h = Math.floor(minutes / 60);
                      const m = minutes % 60;
                      const label = h > 0 ? (m > 0 ? `${h}h ${m}min` : `${h}h`) : `${m}min`;
                      // Storing simpler format for parsing, or just the label since types say string?
                      // Let's store the Label to be user friendly, but we need to parse it later.
                      // Or store "HH:MM"?
                      // User asked for "1h, hasta 5h".
                      return <option key={i} value={label}>{label}</option>;
                    })}
                  </select>
                </div>
              </div>
            </>
          )}

          <button type="submit" className="w-full py-3 bg-indigo-600 text-white font-black text-[10px] uppercase tracking-widest rounded-xl shadow-lg shadow-indigo-100 dark:shadow-indigo-900/20 hover:bg-indigo-700 active:scale-[0.98] transition-all flex items-center justify-center gap-2 mt-4">
            <Save className="w-4 h-4" /> Salvar Registro
          </button>
        </form>
      </div>
    </div>
  );
};

export default Inventory;
