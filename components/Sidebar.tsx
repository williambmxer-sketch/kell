
import React from 'react';
import { NavLink } from 'react-router-dom';
import {
  Settings as SettingsIcon,
  LogOut,
  ChevronRight,
  PanelLeftOpen,
  PanelLeftClose,
  Building2,
} from 'lucide-react';

import { WorkshopContext } from '../App';
import { useTheme } from '../contexts/ThemeContext';
import { signOut } from '../services/supabase';
import { useTenantSelection } from './TenantGate';

const Sidebar: React.FC = () => {
  const context = React.useContext(WorkshopContext);
  const { theme, sidebarMode, setSidebarMode } = useTheme();
  const tenantSelection = useTenantSelection();

  const settings = context?.settings;

  // Preferências antigas em modo automático começam recolhidas.
  const isCollapsed = sidebarMode !== 'fixed-open';
  const textVisibility = isCollapsed
    ? 'invisible opacity-0 transition-none'
    : 'visible opacity-100 transition-opacity duration-150 delay-200';
  const companyName = settings?.nome_oficina || 'Oficina Master';

  const navItems = [
    { to: '/dashboard', imgSrc: '/icon/kanban.png', label: 'Dashboard' },
    { to: '/agenda', imgSrc: '/icon/agenda.png', label: 'Agenda' },
    { to: '/clients', imgSrc: '/icon/clientes.png', label: 'Clientes' },
    { to: '/inventory', imgSrc: '/icon/pecas e servicos.png', label: 'Cadastros' },
    { to: '/finance', imgSrc: '/icon/financeiro.png', label: 'Financeiro' },
    { to: '/settings', imgSrc: '/icon/configuracoes.png', label: 'Configurações' },
  ];

  return (
    <div
      className={`
        relative h-screen flex flex-col shrink-0 z-50 overflow-hidden
        transition-[width] duration-200 ease-in-out
        bg-white dark:bg-dark-sidebar
        border-r border-slate-200 dark:border-dark-border
        ${isCollapsed ? 'w-20' : 'w-64'}
      `}
    >
      {/* ── HEADER ─────────────────────────────── */}
      <div className="p-5 py-6">
        <div className="flex items-center gap-3 mb-10">
          {settings?.logo_url ? (
            <img
              src={settings.logo_url}
              alt="Logo"
              className="w-10 h-10 shrink-0 rounded-lg object-cover shadow-sm bg-slate-50 dark:bg-dark-card"
            />
          ) : (
            <div className="bg-indigo-600 p-2 rounded-lg shrink-0 shadow-sm">
              <SettingsIcon className="w-6 h-6 text-white" />
            </div>
          )}

          <h1
            title={companyName}
            aria-hidden={isCollapsed}
            className={`min-w-0 flex-1 text-sm leading-tight font-bold text-slate-900 dark:text-dark-text tracking-tight break-words overflow-hidden ${textVisibility}`}
            style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2 }}
          >
            {companyName}
          </h1>
        </div>

        {/* ── NAV ITEMS ── */}
        <nav className="space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              aria-label={item.label}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center py-3 pl-2 pr-3 rounded-xl transition-all group relative overflow-hidden whitespace-nowrap border ${isActive
                  ? 'bg-slate-100 text-slate-900 border-slate-300 dark:bg-dark-elevated dark:text-dark-text dark:border-dark-border-strong'
                  : 'border-transparent text-slate-500 dark:text-dark-secondary hover:bg-slate-50 dark:hover:bg-dark-hover hover:text-slate-900 dark:hover:text-dark-text'
                }`
              }
            >
              <img
                src={item.imgSrc}
                alt=""
                className={`w-6 h-6 shrink-0 transition-transform group-hover:scale-110 object-contain ${theme === 'dark' ? 'invert opacity-75' : ''}`}
              />
              <span className={`absolute left-11 font-semibold text-sm whitespace-nowrap ${textVisibility}`} aria-hidden="true">
                {item.label}
              </span>
              <span className={`absolute right-3 pointer-events-none ${textVisibility}`} aria-hidden="true">
                <ChevronRight className="w-4 h-4 opacity-0 group-hover:opacity-60 transition-opacity" />
              </span>
            </NavLink>
          ))}
        </nav>
      </div>

      {/* ── FOOTER ─────────────────────────────── */}
      <div className="mt-auto p-5 py-6 border-t border-slate-100 dark:border-dark-border space-y-1">
        {tenantSelection && tenantSelection.tenants.length > 1 && (
          <label className="relative flex items-center gap-2 pl-2 py-2 text-slate-500 dark:text-dark-secondary"
            title="Trocar de oficina">
            <Building2 className="w-5 h-5 shrink-0" />
            <span className={`text-sm font-semibold truncate ${textVisibility}`}>
              {tenantSelection.tenants.find(t => t.id === tenantSelection.selectedId)?.name}
            </span>
            <select aria-label="Trocar de oficina" value={tenantSelection.selectedId}
              onChange={e => tenantSelection.switchTenant(e.target.value)}
              className="absolute inset-0 w-full opacity-0 cursor-pointer">
              {tenantSelection.tenants.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
        )}

        <button
          type="button"
          onClick={() => setSidebarMode(isCollapsed ? 'fixed-open' : 'fixed-closed')}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          title={isCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
          className="flex items-center gap-3 w-full pl-2 py-2 rounded-xl text-slate-500 dark:text-dark-secondary hover:bg-slate-50 dark:hover:bg-dark-hover hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
        >
          {isCollapsed ? <PanelLeftOpen className="w-5 h-5 shrink-0" /> : <PanelLeftClose className="w-5 h-5 shrink-0" />}
          <span aria-hidden="true" className={`font-semibold text-sm whitespace-nowrap ${textVisibility}`}>Recolher menu</span>
        </button>

        {/* Logout */}
        <button
          aria-label="Sair do Sistema"
          title={isCollapsed ? 'Sair do Sistema' : undefined}
          onClick={async () => {
            try {
              await signOut();
              window.location.reload();
            } catch (err) {
              console.error('Logout error:', err);
            }
          }}
          className="flex items-center gap-3 w-full pl-2 py-2 hover:bg-red-50 dark:hover:bg-red-950/20 rounded-xl transition-colors group"
        >
          <LogOut className="w-5 h-5 shrink-0 transition-transform group-hover:scale-110 text-slate-400 dark:text-dark-muted group-hover:text-red-600 dark:group-hover:text-priority-high" />
          <span aria-hidden="true" className={`
            font-semibold text-sm text-slate-400 dark:text-dark-muted
            group-hover:text-red-600 dark:group-hover:text-priority-high
            whitespace-nowrap ${textVisibility}
          `}>
            Sair do Sistema
          </span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
