import { useSyncExternalStore } from 'react';

type UpdateState = { available: string | null };
let state: UpdateState = { available: null };
const listeners = new Set<() => void>();
let pending: Promise<'current' | 'available' | 'offline'> | null = null;
const currentBuild = import.meta.env.VITE_APP_BUILD_ID as string | undefined;

export function checkForAppUpdate() {
    if (pending) return pending;
    pending = (async (): Promise<'current' | 'available' | 'offline'> => {
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 10000);
        try {
            const response = await fetch('/app-version.json?t=' + Date.now(), {
                cache: 'no-store', signal: controller.signal
            });
            if (!response.ok || !/application\/json/i.test(response.headers.get('content-type') || '')) throw new Error('Versão indisponível');
            const { version } = await response.json();
            if (typeof version !== 'string' || !currentBuild) throw new Error('Versão inválida');
            const available = version !== currentBuild ? version : null;
            if (state.available !== available) {
                state = { available };
                listeners.forEach(listener => listener());
            }
            return available ? 'available' : 'current';
        } catch { return 'offline'; }
        finally { window.clearTimeout(timeout); }
    })().finally(() => { pending = null; });
    return pending;
}

const onVisible = () => { if (document.visibilityState === 'visible') void checkForAppUpdate(); };
const onOnline = () => { void checkForAppUpdate(); };
let interval: number | undefined;
const subscribe = (listener: () => void) => {
    listeners.add(listener);
    if (listeners.size === 1) {
        onVisible();
        window.addEventListener('online', onOnline);
        document.addEventListener('visibilitychange', onVisible);
        interval = window.setInterval(onVisible, 5 * 60 * 1000);
    }
    return () => {
        listeners.delete(listener);
        if (!listeners.size) {
            window.removeEventListener('online', onOnline);
            document.removeEventListener('visibilitychange', onVisible);
            window.clearInterval(interval);
        }
    };
};

export const useAppUpdate = () => useSyncExternalStore(subscribe, () => state, () => state);

export function applyAppUpdate(version: string) {
    if (!window.confirm('Atualizar agora? Alterações ainda não salvas podem ser perdidas.')) return;
    const url = new URL(window.location.href);
    url.searchParams.set('_app_update', version);
    window.location.replace(url.toString());
}

export function cleanUpdateParameter() {
    const url = new URL(window.location.href);
    if (!url.searchParams.has('_app_update')) return;
    url.searchParams.delete('_app_update');
    window.history.replaceState(window.history.state, '', url.toString());
}
