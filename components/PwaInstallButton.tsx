import React from 'react';
import { MonitorDown } from 'lucide-react';
import { toast } from 'sonner';
import { usePwaInstall } from '../hooks/usePwaInstall';

interface PwaInstallButtonProps {
  collapsed?: boolean;
  floating?: boolean;
}

const PwaInstallButton: React.FC<PwaInstallButtonProps> = ({ collapsed = false, floating = false }) => {
  const { canInstall, install } = usePwaInstall();
  if (!canInstall) return null;

  const handleInstall = async () => {
    try {
      await install();
    } catch {
      toast.error('Não foi possível abrir a instalação. Tente pelo menu do navegador.');
    }
  };

  return (
    <button type="button" onClick={handleInstall} aria-label="Instalar Kell Master" title="Instalar Kell Master"
      className={floating
        ? 'fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl border border-white/20 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white shadow-lg hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
        : 'flex w-full items-center gap-3 rounded-xl py-2 pl-2 text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-slate-500 dark:text-dark-secondary dark:hover:bg-dark-hover dark:hover:text-dark-text'}>
      <MonitorDown className="h-5 w-5 shrink-0" aria-hidden="true" />
      {!collapsed && <span className="text-sm font-semibold whitespace-nowrap">Instalar app</span>}
    </button>
  );
};

export default PwaInstallButton;
