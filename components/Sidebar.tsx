import React from 'react';
import { NavLink } from 'react-router-dom';
import { Settings as SettingsIcon, LayoutDashboard, CalendarDays, UsersRound, ClipboardList, WalletCards, LogOut, ChevronRight, PanelLeftOpen, PanelLeftClose, Building2, Sun, Moon, Download } from 'lucide-react';
import { usePwaInstall, requestPwaInstall } from '../hooks/usePwaInstall';
import { WorkshopContext } from '../App';
import { useTheme } from '../contexts/ThemeContext';
import { signOut } from '../services/supabase';
import { useTenantSelection } from './TenantGate';
import CompanyLogo from './CompanyLogo';
import { AppUpdateButton } from './AppUpdateControls';

const navItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/agenda', icon: CalendarDays, label: 'Agenda' },
  { to: '/clients', icon: UsersRound, label: 'Clientes' },
  { to: '/inventory', icon: ClipboardList, label: 'Cadastros' },
  { to: '/finance', icon: WalletCards, label: 'Financeiro' },
  { to: '/settings', icon: SettingsIcon, label: 'Configurações' },
];

const Sidebar: React.FC = () => {
  const context = React.useContext(WorkshopContext);
  const { theme, toggleTheme, sidebarMode, setSidebarMode } = useTheme();
  const tenantSelection = useTenantSelection();
  const { status: installStatus } = usePwaInstall();
  const settings = context?.settings;
  const isCollapsed = sidebarMode !== 'fixed-open';
  const companyName = settings?.nome_oficina || 'Oficina Master';

  return (
    <aside className="sidebar-rail" data-collapsed={isCollapsed}>
      <div className="sidebar-main">
        <div className="sidebar-brand">
          <span className="sidebar-brand-icon">
            <CompanyLogo src={settings?.logo_url} alt="Logo"
              fallback={<SettingsIcon className="w-7 h-7" />} />
          </span>
          <span className="sidebar-label sidebar-company" title={companyName} aria-hidden={isCollapsed}>{companyName}</span>
        </div>
        <nav className="sidebar-nav" aria-label="Menu principal">
          {navItems.map(item => (
            <NavLink key={item.to} to={item.to} aria-label={item.label} title={isCollapsed ? item.label : undefined}
              className={({ isActive }) => 'sidebar-link' + (isActive ? ' is-active' : '')}>
              <span className="sidebar-icon-slot">
                <item.icon size={22} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span className="sidebar-label" aria-hidden={isCollapsed}>{item.label}</span>
              <ChevronRight className="sidebar-chevron sidebar-label" aria-hidden="true" />
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="sidebar-footer">
        {tenantSelection && tenantSelection.tenants.length > 1 && (
          <label className="sidebar-action" title="Trocar de oficina">
            <span className="sidebar-icon-slot"><Building2 size={22} /></span>
            <span className="sidebar-label" aria-hidden={isCollapsed}>
              {tenantSelection.tenants.find(t => t.id === tenantSelection.selectedId)?.name}
            </span>
            <select aria-label="Trocar de oficina" value={tenantSelection.selectedId}
              onChange={e => tenantSelection.switchTenant(e.target.value)} className="sidebar-tenant-select">
              {tenantSelection.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}
        <button type="button" className="sidebar-action" onClick={() => setSidebarMode(isCollapsed ? 'fixed-open' : 'fixed-closed')}
          aria-expanded={!isCollapsed} aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          title={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}>
          <span className="sidebar-icon-slot">{isCollapsed ? <PanelLeftOpen size={22} /> : <PanelLeftClose size={22} />}</span>
          <span className="sidebar-label" aria-hidden={isCollapsed}>Recolher menu</span>
        </button>
        <button type="button" className="sidebar-action" onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}
          title={theme === 'dark' ? 'Ativar modo claro' : 'Ativar modo escuro'}>
          <span className="sidebar-icon-slot">{theme === 'dark' ? <Sun size={22} /> : <Moon size={22} />}</span>
          <span className="sidebar-label" aria-hidden={isCollapsed}>{theme === 'dark' ? 'Modo claro' : 'Modo escuro'}</span>
        </button>
        {installStatus !== 'installed' && <button type="button" className="sidebar-action" aria-label="Instalar app" title="Instalar app" onClick={requestPwaInstall}>
          <span className="sidebar-icon-slot"><Download size={22} /></span>
          <span className="sidebar-label" aria-hidden={isCollapsed}>Instalar app</span>
        </button>}
        <AppUpdateButton sidebar />
        <button type="button" className="sidebar-action sidebar-logout" aria-label="Sair do Sistema" title="Sair do Sistema"
          onClick={async () => {
            try {
              await signOut();
              window.location.replace('/');
            } catch (err) {
              console.error('Logout error:', err);
            }
          }}>
          <span className="sidebar-icon-slot"><LogOut size={22} /></span>
          <span className="sidebar-label" aria-hidden={isCollapsed}>Sair do Sistema</span>
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
