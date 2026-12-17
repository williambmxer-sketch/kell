
import React, { useState } from 'react';
import { Settings as SettingsIcon, Shield, Bell, Database, Globe, Building, Clock, ChevronLeft } from 'lucide-react';
import GeneralSettings from './Settings/GeneralSettings';
import BusinessHoursSettings from './Settings/BusinessHoursSettings';
import NotificationSettings from './Settings/NotificationSettings';
import SecuritySettings from './Settings/SecuritySettings';
import SystemSettings from './Settings/SystemSettings';
import { APP_VERSION } from '../constants';

const Settings: React.FC = () => {
  const activeTabState = useState<string | null>(null);
  const [activeTab, setActiveTab] = activeTabState;

  const categories = [
    { id: 'general', icon: Building, label: 'Empresa', desc: 'Identidade visual, dados cadastrais e endereço.' },
    { id: 'hours', icon: Clock, label: 'Expediente', desc: 'Dias e horários de funcionamento da oficina.' },
    { id: 'security', icon: Shield, label: 'Segurança', desc: 'Logs de auditoria, senhas e autenticação.' },
    { id: 'notifications', icon: Bell, label: 'Notificações', desc: 'Alertas de estoque, WhatsApp e lembretes.' },
    { id: 'backup', icon: Database, label: 'Config. do Sistema', desc: 'Exportação de dados e sincronização.' },
    { id: 'integrations', icon: Globe, label: 'Integrações', desc: 'Conecte com meios de pagamento e ERPs externos.' },
  ];

  const renderContent = () => {
    switch (activeTab) {
      case 'general':
        return <GeneralSettings />;
      case 'hours':
        return <BusinessHoursSettings />;
      case 'security':
        return <SecuritySettings />;
      case 'notifications':
        return <NotificationSettings />;
      case 'backup':
        return <SystemSettings />;
      case 'integrations':
        return <p className="rounded-xl border border-slate-200 dark:border-dark-border p-4 text-sm">Nenhuma integração disponível nesta versão.</p>;
      default:
        return (
          <>
            <div className="settings-menu-list grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-fade-in">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setActiveTab(cat.id)}
                  className="settings-menu-row text-left bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border p-6 rounded-2xl hover:border-indigo-600 dark:hover:border-indigo-400 hover:shadow-lg transition-all group"
                >
                  <span className="settings-menu-icon w-12 h-12 rounded-xl bg-slate-100 dark:bg-dark-elevated flex items-center justify-center text-slate-500 dark:text-dark-secondary group-hover:bg-indigo-600 group-hover:text-white transition-colors mb-4">
                    <cat.icon className="w-6 h-6" />
                  </span>
                  <span className="settings-menu-title block font-bold text-slate-900 dark:text-dark-text group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">{cat.label}</span>
                  <span className="settings-menu-description block text-sm text-slate-500 dark:text-dark-secondary mt-1 leading-relaxed">{cat.desc}</span>
                </button>
              ))}
            </div>

            <div className="mt-8 p-6 bg-indigo-50 dark:bg-indigo-900/20 rounded-3xl border border-indigo-100 dark:border-indigo-900/30">
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-full bg-indigo-600 flex items-center justify-center">
                  <SettingsIcon className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h4 className="font-bold text-indigo-900 dark:text-indigo-100">Versão do Sistema: {APP_VERSION}</h4>
                </div>
              </div>
            </div>
          </>
        );
    }
  };

  return (
    <div className="flex-1 p-4 sm:p-8 overflow-y-auto bg-slate-50 dark:bg-dark-primary">
      <div className={activeTab === 'general' || activeTab === 'hours' ? 'settings-detail' : 'space-y-8'}>
      <header className="flex items-center gap-4">
        {activeTab && (
          <button
            onClick={() => setActiveTab(null)}
            className="w-10 h-10 rounded-xl bg-white dark:bg-dark-card border border-slate-200 dark:border-dark-border flex items-center justify-center hover:bg-slate-50 dark:hover:bg-dark-elevated text-slate-500 dark:text-dark-secondary transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
        )}
        <div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-dark-text tracking-tight">
            {activeTab ? categories.find(c => c.id === activeTab)?.label : 'Configurações'}
          </h2>
          <p className="text-slate-500 dark:text-dark-secondary mt-1">
            {activeTab
              ? 'Gerencie as informações detalhadas desta seção.'
              : 'Personalize a experiência do Oficina Master Pro para sua empresa.'}
          </p>
        </div>
      </header>

      {renderContent()}
      </div>
    </div>
  );
};

export default Settings;
