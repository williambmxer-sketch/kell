import React from 'react';
import { MonitorDown } from 'lucide-react';
import { toast } from 'sonner';
import { usePwaInstall } from '../hooks/usePwaInstall';

const PwaInstallButton: React.FC = () => {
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
    <button type="button" onClick={handleInstall} aria-label="Instalar app da oficina" title="Instalar app da oficina"
      className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-dark-border-strong dark:bg-dark-elevated dark:hover:bg-dark-hover">
      <MonitorDown className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap">Instalar app</span>
    </button>
  );
};

export default PwaInstallButton;
