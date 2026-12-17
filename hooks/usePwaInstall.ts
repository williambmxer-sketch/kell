import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallWindow = Window & { __kellPwaPrompt?: InstallPromptEvent };
type InstallStatus = 'available' | 'manual' | 'installed';

export const createPwaInstallController = (target?: Window) => {
  const displayMode = target?.matchMedia('(display-mode: standalone)');
  const installWindow = target as InstallWindow | undefined;
  let installed = Boolean(displayMode?.matches || (target?.navigator as Navigator & { standalone?: boolean } | undefined)?.standalone);
  let deferredPrompt: InstallPromptEvent | null = installed ? null : installWindow?.__kellPwaPrompt ?? null;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach(listener => listener());

  const onPrompt = (event: Event) => {
    if (installed) return;
    event.preventDefault();
    deferredPrompt = event as InstallPromptEvent;
    notify();
  };
  const onInstalled = () => {
    installed = true;
    deferredPrompt = null;
    if (installWindow) delete installWindow.__kellPwaPrompt;
    notify();
  };
  const onDisplayModeChange = () => {
    if (displayMode?.matches) onInstalled();
  };

  target?.addEventListener('beforeinstallprompt', onPrompt);
  target?.addEventListener('appinstalled', onInstalled);
  displayMode?.addEventListener('change', onDisplayModeChange);

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => !installed && deferredPrompt !== null,
    getStatus: (): InstallStatus => installed ? 'installed' : deferredPrompt ? 'available' : 'manual',
    async install() {
      if (!deferredPrompt || installed) return;
      const prompt = deferredPrompt;
      deferredPrompt = null;
      if (installWindow) delete installWindow.__kellPwaPrompt;
      notify();
      await prompt.prompt();
      const { outcome } = await prompt.userChoice;
      if (outcome === 'accepted') onInstalled();
    },
    dispose() {
      target?.removeEventListener('beforeinstallprompt', onPrompt);
      target?.removeEventListener('appinstalled', onInstalled);
      displayMode?.removeEventListener('change', onDisplayModeChange);
      listeners.clear();
    }
  };
};

// Registra os eventos antes da montagem do React, inclusive durante o login.
const controller = createPwaInstallController(typeof window === 'undefined' ? undefined : window);

if (import.meta.hot) import.meta.hot.dispose(() => controller.dispose());

export const usePwaInstall = () => ({
  status: useSyncExternalStore(controller.subscribe, controller.getStatus, () => 'manual' as const),
  install: controller.install
});

// Mantém a instalação acessível pelo menu após dispensar o aviso.
export const requestPwaInstall = () => window.dispatchEvent(new Event('kell:install-app'));
