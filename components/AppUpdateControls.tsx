import React, { useEffect, useRef, useState } from 'react';
import { DownloadCloud, RefreshCw } from 'lucide-react';
import { applyAppUpdate, useAppUpdate } from '../hooks/useAppUpdate';

const storageKey = 'app-update-reminder';
const reminderDelay = 60 * 60 * 1000;

function readReminder(): { version: string; until: number } | null {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) || 'null');
    return value && typeof value.version === 'string' && Number.isFinite(value.until) ? value : null;
  } catch { return null; }
}

export function AppUpdateNotice() {
  const { available } = useAppUpdate();
  const dialog = useRef<HTMLDialogElement>(null);
  const [reminder, setReminder] = useState(readReminder);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60000);
    const onVisible = () => { if (document.visibilityState === 'visible') setNow(Date.now()); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
  }, []);

  const deferred = reminder?.version === available && reminder.until > now;
  useEffect(() => {
    const element = dialog.current;
    if (!element || !available || deferred) return;
    const openWhenReady = () => {
      if (document.visibilityState !== 'visible' || element.open) return;
      if (document.querySelector('dialog[open]:not(.app-update-dialog), .order-modal-overlay')) return;
      element.showModal();
    };
    openWhenReady();
    const observer = new MutationObserver(openWhenReady);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    document.addEventListener('visibilitychange', openWhenReady);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', openWhenReady);
      if (element.open) element.close();
    };
  }, [available, deferred]);

  const later = () => {
    if (!available) return;
    const next = { version: available, until: Date.now() + reminderDelay };
    setReminder(next);
    setNow(Date.now());
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* armazenamento indisponível */ }
  };

  if (!available) return null;
  return <dialog ref={dialog} className="app-update-dialog" aria-labelledby="app-update-title"
    aria-describedby="app-update-description"
    onCancel={event => { event.preventDefault(); later(); }}>
    <div className="app-update-dialog-content">
      <span className="app-update-dialog-icon"><DownloadCloud size={23} /></span>
      <div>
        <h2 id="app-update-title">Nova versão disponível</h2>
        <p id="app-update-description">Deseja atualizar o aplicativo agora? A página será recarregada. Salve suas alterações antes de continuar.</p>
      </div>
    </div>
    <div className="app-update-dialog-actions">
      <button type="button" onClick={later}>Agora não</button>
      <button type="button" onClick={() => applyAppUpdate(available)}><RefreshCw size={16} /> Sim, atualizar</button>
    </div>
  </dialog>;
}
