import React, { useRef } from 'react';
import { MonitorDown, X } from 'lucide-react';
import { usePwaInstall } from '../hooks/usePwaInstall';

const PwaInstallButton: React.FC<{ ready: boolean }> = ({ ready }) => {
  const { status, install } = usePwaInstall();
  const helpDialog = useRef<HTMLDialogElement>(null);
  if (status === 'installed') return null;

  const handleInstall = async () => {
    if (!ready || status !== 'available') {
      helpDialog.current?.showModal();
      return;
    }
    try {
      await install();
    } catch {
      helpDialog.current?.showModal();
    }
  };

  return (
    <>
    <button type="button" onClick={handleInstall} aria-label="Instalar app da oficina" title="Instalar app da oficina"
      className="pwa-install-button fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2.5 text-sm font-semibold text-white shadow-lg transition-colors hover:bg-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-500 dark:border-dark-border-strong dark:bg-dark-elevated dark:hover:bg-dark-hover">
      <MonitorDown className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="whitespace-nowrap">Instalar app</span>
    </button>
    <dialog ref={helpDialog} aria-labelledby="pwa-help-title"
      className="m-auto w-[min(90vw,420px)] rounded-2xl border border-slate-200 bg-white p-5 text-slate-800 shadow-xl backdrop:bg-black/50 dark:border-dark-border-strong dark:bg-dark-card dark:text-dark-text">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pwa-help-title" className="text-lg font-semibold">Instalar app da oficina</h2>
        <button type="button" aria-label="Fechar" onClick={() => helpDialog.current?.close()} className="rounded p-1 hover:bg-slate-100 dark:hover:bg-dark-hover"><X size={18} /></button>
      </div>
      <p className="mt-3 text-sm">{ready
        ? 'O navegador ainda não disponibilizou a janela de instalação. Você pode instalar pelo menu do navegador, se a opção estiver disponível.'
        : 'O ícone da oficina ainda não foi preparado. Aguarde o carregamento e confira a logo nas configurações da oficina.'}</p>
      <p className="mt-3 text-sm text-slate-600 dark:text-dark-secondary">No Chrome, procure <strong>Transmitir, salvar e compartilhar → Instalar página como app</strong>. No Edge, procure <strong>Aplicativos → Instalar este site como aplicativo</strong>.</p>
      <button type="button" onClick={() => helpDialog.current?.close()} className="mt-4 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white dark:bg-dark-elevated">Entendi</button>
    </dialog>
    </>
  );
};

export default PwaInstallButton;
