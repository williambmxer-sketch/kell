import { useEffect, useState } from 'react';
import { WorkshopSettings } from '../types';
import { prepareTenantPwa } from '../services/_tenantPwa';
import { useCompanyFavicon } from './useCompanyFavicon';

export const useTenantPwa = (tenantId: string | null, settings: WorkshopSettings | null) => {
    const [ready, setReady] = useState(false);
    const name = settings?.nome_oficina?.trim() || 'Oficina Master Pro';
    const logo = settings?.logo_url;
    useCompanyFavicon(logo);
    const logoLoadFailed = settings?.logo_load_failed;

    useEffect(() => {
        let active = true;
        setReady(false);
        if (!tenantId || !settings) return () => { active = false; };
        // A identidade padrão mantém a instalação disponível se o ícone não puder ser gerado.
        const prepare = logoLoadFailed ? prepareTenantPwa(tenantId, name) :
            prepareTenantPwa(tenantId, name, logo).catch(error => {
                console.warn('Usando ícone padrão para instalação:', error);
                return prepareTenantPwa(tenantId, name);
            });
        prepare.then(manifestUrl => {
            if (!active) return;
            let link = document.querySelector<HTMLLinkElement>('link[data-tenant-pwa]');
            if (!link) {
                link = document.createElement('link');
                link.rel = 'manifest';
                link.crossOrigin = 'anonymous';
                link.dataset.tenantPwa = 'true';
                document.head.appendChild(link);
            }
            link.dataset.tenantManifestRequest = manifestUrl;
            link.href = '/manifest.webmanifest';
            // A hospedagem pode devolver a SPA no lugar do manifesto.
            return fetch(manifestUrl, { cache: 'no-store' }).then(async response => {
                if (!active) return;
                if (response.ok && /application\/(?:manifest\+json|json)/i.test(response.headers.get('content-type') || '')) {
                    const manifest = await response.json();
                    if (active && manifest.id && manifest.start_url && Array.isArray(manifest.icons)) link!.href = manifestUrl;
                }
            }).catch(() => { /* mantém o manifesto de fallback */ }).finally(() => { if (active) setReady(true); });
        }).catch(error => {
            if (!active) return;
            console.error('Erro ao preparar o PWA da oficina:', error);
        });
        return () => { active = false; };
    }, [tenantId, !!settings, name, logo, logoLoadFailed]);

    return ready;
};
