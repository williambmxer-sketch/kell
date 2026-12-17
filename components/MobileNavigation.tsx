import React, { useEffect, useRef } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutDashboard, CalendarDays, UsersRound, Menu, ClipboardList, WalletCards, Settings, Sun, Moon, LogOut, X, Building2, Download } from 'lucide-react';
import { usePwaInstall, requestPwaInstall } from '../hooks/usePwaInstall';
import { WorkshopContext } from '../App';
import { useTheme } from '../contexts/ThemeContext';
import { signOut } from '../services/supabase';
import { useTenantSelection } from './TenantGate';
import CompanyLogo from './CompanyLogo';
import { AppUpdateButton } from './AppUpdateControls';

const primary = [
  { to: '/dashboard', label: 'Produção', icon: LayoutDashboard },
  { to: '/agenda', label: 'Agenda', icon: CalendarDays },
  { to: '/clients', label: 'Clientes', icon: UsersRound },
];
const secondary = [
  { to: '/inventory', label: 'Cadastros', icon: ClipboardList },
  { to: '/finance', label: 'Financeiro', icon: WalletCards },
  { to: '/settings', label: 'Configurações', icon: Settings },
];

export default function MobileNavigation() {
  const dialog = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const { theme, toggleTheme } = useTheme();
  const tenant = useTenantSelection();
  const { status: installStatus } = usePwaInstall();
  const settings = React.useContext(WorkshopContext)?.settings;
  useEffect(() => {
    document.querySelector('.app-content')?.scrollTo({ top: 0 });
  }, [pathname]);
  const close = () => dialog.current?.close();
  return <>
    <div className="mobile-app-header">
      <span className="mobile-brand-logo"><CompanyLogo src={settings?.logo_url} alt="Logo da oficina" fallback={<Building2 size={22} />} /></span>
      <span className="min-w-0 truncate font-bold">{settings?.nome_oficina || 'Oficina Master'}</span>
    </div>
    <nav className="mobile-bottom-nav" aria-label="Navegação principal">
      {primary.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} className={({ isActive }) => `mobile-nav-item ${isActive ? 'is-active' : ''}`}>
        <Icon size={21} /><span>{label}</span>
      </NavLink>)}
      <button type="button" className={`mobile-nav-item ${secondary.some(item => item.to === pathname) ? 'is-active' : ''}`} onClick={() => dialog.current?.showModal()} aria-haspopup="dialog">
        <Menu size={21} /><span>Menu</span>
      </button>
    </nav>
    <dialog ref={dialog} className="mobile-menu-dialog" aria-labelledby="mobile-menu-title" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div className="flex items-center justify-between gap-3 mb-4"><h2 id="mobile-menu-title" className="font-bold text-lg">Menu</h2>
        <button type="button" aria-label="Fechar menu" onClick={close}><X size={22} /></button></div>
      <div className="flex flex-col gap-1">
        {secondary.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} onClick={close} className="mobile-menu-row"><Icon size={20} />{label}</NavLink>)}
        {tenant && tenant.tenants.length > 1 && <label className="mobile-menu-row"><Building2 size={20} /><span className="flex-1">Oficina</span>
          <select value={tenant.selectedId} onChange={e => { tenant.switchTenant(e.target.value); close(); }} className="min-w-0 max-w-[55%] bg-transparent">
            {tenant.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select></label>}
        <button type="button" className="mobile-menu-row" onClick={() => { toggleTheme(); close(); }}>{theme === 'dark' ? <Sun size={20} /> : <Moon size={20} />}{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</button>
        {installStatus !== 'installed' && <button type="button" className="mobile-menu-row" onClick={() => { close(); requestPwaInstall(); }}><Download size={20} />Instalar app</button>}
        <AppUpdateButton />
        <button type="button" className="mobile-menu-row text-red-600 dark:text-red-400" onClick={async () => { await signOut(); window.location.replace('/'); }}><LogOut size={20} />Sair do sistema</button>
      </div>
    </dialog>
  </>;
}
