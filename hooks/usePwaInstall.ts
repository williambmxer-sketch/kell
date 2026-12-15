import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<unknown>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const createPwaInstallController = (target?: Window) => {
  const displayMode = target?.matchMedia('(display-mode: standalone)');
  let installed = displayMode?.matches ?? false;
  let deferredPrompt: InstallPromptEvent | null = null;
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
    async install() {
      if (!deferredPrompt || installed) return;
      const prompt = deferredPrompt;
      deferredPrompt = null;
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
  canInstall: useSyncExternalStore(controller.subscribe, controller.getSnapshot, () => false),
  install: controller.install
});
