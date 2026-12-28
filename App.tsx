
import React, { useState, useMemo, useEffect } from 'react';
import { toast, Toaster } from 'sonner';
import { useBranding } from './hooks/useBranding';
import { usePwaInstall } from './hooks/usePwaInstall';
import PwaInstallButton from './components/PwaInstallButton';
import { AppUpdateNotice } from './components/AppUpdateControls';
import { ThemeProvider } from './contexts/ThemeContext';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './components/Sidebar';
import MobileNavigation from './components/MobileNavigation';
import Dashboard from './components/Dashboard';
import Agenda from './components/Agenda';
import Clients from './components/Clients';
import Inventory from './components/Inventory';
import Finance from './components/Finance';
import Settings from './components/Settings';
import { useOrders } from './hooks/useOrders';
import { useClients } from './hooks/useClients';
import { useInventory } from './hooks/useInventory';
import { useFinance } from './hooks/useFinance';
import { useMechanics } from './hooks/useMechanics';
import { fetchSettings as fetchSettingsService } from './services/supabase';
import TenantGate, { useTenantSelection } from './components/TenantGate';
import { useTenantPwa } from './hooks/useTenantPwa';
import { WorkshopSettings } from './types';

export const WorkshopContext = React.createContext<{
  orders: ReturnType<typeof useOrders>['orders'];
  clients: ReturnType<typeof useClients>['clients'];
  vehicles: ReturnType<typeof useClients>['vehicles'];
  inventory: ReturnType<typeof useInventory>['inventory'];
  gearboxes: ReturnType<typeof useInventory>['gearboxes'];
  services: ReturnType<typeof useInventory>['services'];
  mechanics: ReturnType<typeof useMechanics>['mechanics'];
  history: ReturnType<typeof useOrders>['history'];
  transactions: ReturnType<typeof useFinance>['transactions'];
  settings: WorkshopSettings | null;
  brands: ReturnType<typeof useInventory>['brands'];
  paymentMethods: ReturnType<typeof useFinance>['paymentMethods'];
  setOrders: ReturnType<typeof useOrders>['setOrders'];
  setClients: ReturnType<typeof useClients>['setClients'];
  setVehicles: ReturnType<typeof useClients>['setVehicles'];
  setGearboxes: ReturnType<typeof useInventory>['setGearboxes'];
  setServices: ReturnType<typeof useInventory>['setServices'];
  setInventory: ReturnType<typeof useInventory>['setInventory'];
  setSettings: React.Dispatch<React.SetStateAction<WorkshopSettings | null>>;
  setBrands: ReturnType<typeof useInventory>['setBrands'];
  setPaymentMethods: ReturnType<typeof useFinance>['setPaymentMethods'];
  updateOrderStatus: ReturnType<typeof useOrders>['updateOrderStatus'];
  updateOrder: ReturnType<typeof useOrders>['updateOrder'];
  addHistoryLog: ReturnType<typeof useOrders>['addHistoryLog'];
  addClient: ReturnType<typeof useClients>['addClient'];
  updateClient: ReturnType<typeof useClients>['updateClient'];
  deleteClient: ReturnType<typeof useClients>['deleteClient'];
  addVehicle: ReturnType<typeof useClients>['addVehicle'];
  updateVehicle: ReturnType<typeof useClients>['updateVehicle'];
  deleteVehicle: ReturnType<typeof useClients>['deleteVehicle'];
  addGearbox: ReturnType<typeof useInventory>['addGearbox'];
  updateGearbox: ReturnType<typeof useInventory>['updateGearbox'];
  deleteGearbox: ReturnType<typeof useInventory>['deleteGearbox'];
  addBrand: ReturnType<typeof useInventory>['addBrand'];
  deleteBrand: ReturnType<typeof useInventory>['deleteBrand'];
  addService: ReturnType<typeof useInventory>['addService'];
  updateService: ReturnType<typeof useInventory>['updateService'];
  deleteService: ReturnType<typeof useInventory>['deleteService'];
  addInventoryItem: ReturnType<typeof useInventory>['addInventoryItem'];
  updateInventoryItem: ReturnType<typeof useInventory>['updateInventoryItem'];
  deleteInventoryItem: ReturnType<typeof useInventory>['deleteInventoryItem'];
  addNewOrder: ReturnType<typeof useOrders>['addNewOrder'];
  addTransaction: ReturnType<typeof useFinance>['addTransaction'];
  deleteTransaction: ReturnType<typeof useFinance>['deleteTransaction'];
  addMechanic: ReturnType<typeof useMechanics>['addMechanic'];
  updateMechanic: ReturnType<typeof useMechanics>['updateMechanic'];
  addPaymentMethod: ReturnType<typeof useFinance>['addPaymentMethod'];
  deletePaymentMethod: ReturnType<typeof useFinance>['deletePaymentMethod'];
  togglePaymentMethod: ReturnType<typeof useFinance>['togglePaymentMethod'];
  cancelOrder: ReturnType<typeof useOrders>['cancelOrder'];
  reverseOrderFinance: ReturnType<typeof useFinance>['reverseOrderFinance'];
} | null>(null);

const WorkshopApp: React.FC = () => {
  const { status } = usePwaInstall();
  const [settings, setSettings] = useState<WorkshopSettings | null>(null);
  const tenantSelection = useTenantSelection();
  const pwaReady = useTenantPwa(tenantSelection?.selectedId ?? null, settings);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const ordersHook = useOrders();
  const clientsHook = useClients();
  const inventoryHook = useInventory();
  const financeHook = useFinance();
  const mechanicsHook = useMechanics();

  useBranding(settings);

  // Load All Data
  useEffect(() => {
    const loadData = async () => {
      try {
        setIsLoading(true);
        setLoadError(false);
        const [settingsData] = await Promise.all([
          fetchSettingsService(),
          ordersHook.load(),
          clientsHook.load(),
          inventoryHook.load(),
          financeHook.load(),
          mechanicsHook.load()
        ]);
        if (!settingsData) throw new Error('Configuração da oficina não encontrada.');
        setSettings(settingsData);
      } catch (error) {
        console.error('Error loading data from Supabase:', error);
        setLoadError(true);
        toast.error('Erro ao carregar dados do sistema. Verifique sua conexão.');
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [loadAttempt]);

  const contextValue = useMemo(() => ({
    orders: ordersHook.orders,
    clients: clientsHook.clients,
    vehicles: clientsHook.vehicles,
    inventory: inventoryHook.inventory,
    gearboxes: inventoryHook.gearboxes,
    services: inventoryHook.services,
    mechanics: mechanicsHook.mechanics,
    history: ordersHook.history,
    transactions: financeHook.transactions,
    settings,
    brands: inventoryHook.brands,
    paymentMethods: financeHook.paymentMethods,
    setOrders: ordersHook.setOrders,
    setClients: clientsHook.setClients,
    setVehicles: clientsHook.setVehicles,
    setGearboxes: inventoryHook.setGearboxes,
    setServices: inventoryHook.setServices,
    setInventory: inventoryHook.setInventory,
    setSettings,
    setBrands: inventoryHook.setBrands,
    setPaymentMethods: financeHook.setPaymentMethods,
    updateOrderStatus: ordersHook.updateOrderStatus,
    updateOrder: ordersHook.updateOrder,
    addHistoryLog: ordersHook.addHistoryLog,
    addClient: clientsHook.addClient,
    updateClient: clientsHook.updateClient,
    deleteClient: clientsHook.deleteClient,
    addVehicle: clientsHook.addVehicle,
    updateVehicle: clientsHook.updateVehicle,
    deleteVehicle: clientsHook.deleteVehicle,
    addGearbox: inventoryHook.addGearbox,
    updateGearbox: inventoryHook.updateGearbox,
    deleteGearbox: inventoryHook.deleteGearbox,
    addBrand: inventoryHook.addBrand,
    deleteBrand: inventoryHook.deleteBrand,
    addService: inventoryHook.addService,
    updateService: inventoryHook.updateService,
    deleteService: inventoryHook.deleteService,
    addInventoryItem: inventoryHook.addInventoryItem,
    updateInventoryItem: inventoryHook.updateInventoryItem,
    deleteInventoryItem: inventoryHook.deleteInventoryItem,
    addNewOrder: ordersHook.addNewOrder,
    cancelOrder: ordersHook.cancelOrder,
    reverseOrderFinance: financeHook.reverseOrderFinance,
    addTransaction: financeHook.addTransaction,
    deleteTransaction: financeHook.deleteTransaction,
    addMechanic: mechanicsHook.addMechanic,
    updateMechanic: mechanicsHook.updateMechanic,
    addPaymentMethod: financeHook.addPaymentMethod,
    deletePaymentMethod: financeHook.deletePaymentMethod,
    togglePaymentMethod: financeHook.togglePaymentMethod
  }), [
    ordersHook.orders, ordersHook.history,
    clientsHook.clients, clientsHook.vehicles,
    inventoryHook.inventory, inventoryHook.services, inventoryHook.gearboxes, inventoryHook.brands,
    financeHook.transactions, financeHook.paymentMethods, mechanicsHook.mechanics,
    settings
  ]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-50">
        <div className="text-slate-500 flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-slate-500 border-t-transparent rounded-full animate-spin"></div>
          <p>Carregando sistema...</p>
        </div>
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 h-screen bg-slate-50 dark:bg-dark-root text-slate-700 dark:text-dark-text">
        <p>Não foi possível carregar os dados da oficina.</p>
        <button className="px-4 py-2 rounded-lg border" onClick={() => setLoadAttempt(n => n + 1)}>Tentar novamente</button>
      </div>
    );
  }

  return (
    <ThemeProvider initialTheme={settings?.theme} initialSidebarMode={settings?.sidebarMode}>
      <Toaster position="bottom-right" richColors closeButton
        offset={status !== 'installed' ? { bottom: 76 } : undefined}
        mobileOffset={status !== 'installed' ? { bottom: 76 } : undefined} />
      <PwaInstallButton ready={pwaReady} />
      <WorkshopContext.Provider value={contextValue}>
        <Router>
          <div className="app-shell flex h-screen bg-slate-50 dark:bg-dark-root overflow-hidden transition-colors duration-300">
            <AppUpdateNotice />
            <MobileNavigation />
            <Sidebar />
            <main className="app-content flex-1 flex flex-col min-w-0 overflow-hidden">
              <Routes>
                <Route path="/" element={<Navigate to="/dashboard" replace />} />
                <Route path="/dashboard" element={<Dashboard />} />
                <Route path="/agenda" element={<Agenda />} />
                <Route path="/clients" element={<Clients />} />
                <Route path="/inventory" element={<Inventory />} />
                <Route path="/finance" element={<Finance />} />
                <Route path="/settings" element={<Settings />} />
              </Routes>
            </main>
          </div>
        </Router>
      </WorkshopContext.Provider>
    </ThemeProvider>
  );
};

const App: React.FC = () => <TenantGate><WorkshopApp /></TenantGate>;
export default App;
