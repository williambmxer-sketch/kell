import React, { useEffect, useRef, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePwaInstall, requestPwaInstall } from '../hooks/usePwaInstall';

const dismissalKey = 'kell:pwa-install-dismissed';
const isDismissed = () => {
  try { return localStorage.getItem(dismissalKey) === 'true'; } catch { return false; }
};

const PwaInstallButton: React.FC<{ ready: boolean }> = ({ ready }) => {
  const { status, install } = usePwaInstall();
  const helpDialog = useRef<HTMLDialogElement>(null);
  const [dismissed, setDismissed] = useState(isDismissed);

  useEffect(() => {
    const handleInstall = async () => {
      if (status === 'installed') return;
      if (status === 'available') {
        try { await install(); return; } catch { /* oferece instruções manuais */ }
      }
      helpDialog.current?.showModal();
    };
    window.addEventListener('kell:install-app', handleInstall);
    return () => window.removeEventListener('kell:install-app', handleInstall);
  }, [status, install]);

  const dismiss = () => {
    setDismissed(true);
    try { localStorage.setItem(dismissalKey, 'true'); } catch { /* apenas nesta sessão */ }
  };
  const isApple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(navigator.userAgent);
  if (status === 'installed') return null;

  return <>
    {!dismissed && <aside className="pwa-install-nudge" aria-label="Instalação do aplicativo">
      <span className="pwa-install-icon" aria-hidden="true"><Smartphone size={20} /></span>
      <div className="pwa-install-copy"><strong>App da oficina</strong><span>Acesso rápido na tela inicial</span></div>
      <button type="button" className="pwa-install-action" onClick={requestPwaInstall}><Download size={16} /> Instalar</button>
      <button type="button" className="pwa-install-dismiss" aria-label="Dispensar aviso de instalação" onClick={dismiss}><X size={18} /></button>
    </aside>}
    <dialog ref={helpDialog} className="pwa-help-dialog" aria-labelledby="pwa-help-title" onClick={e => {
      if (e.target === e.currentTarget) helpDialog.current?.close();
    }}>
      <div className="pwa-help-heading"><span className="pwa-install-icon"><Smartphone size={22} /></span>
        <h2 id="pwa-help-title">Instalar app da oficina</h2>
        <button type="button" aria-label="Fechar" className="pwa-install-dismiss" onClick={() => helpDialog.current?.close()}><X size={20} /></button>
      </div>
      <p>{!ready ? 'A instalação ainda está sendo preparada. Você pode tentar novamente ou usar o menu do navegador.' : 'O navegador ainda não disponibilizou o instalador automático. Use a opção de instalação no menu do navegador.'}</p>
      <p>{isApple ? 'No Safari, toque em Compartilhar e depois em Adicionar à Tela de Início.' : isAndroid
        ? 'No Chrome, toque no menu ⋮ e procure Instalar app ou Adicionar à tela inicial. Se estiver dentro de outro aplicativo, abra o link no Chrome.'
        : 'No Chrome, abra o menu e procure Instalar página como app. No Edge, procure Aplicativos → Instalar este site como aplicativo.'}</p>
      <button type="button" className="pwa-install-action" onClick={() => helpDialog.current?.close()}>Entendi</button>
    </dialog>
  </>;
};

export default PwaInstallButton;
