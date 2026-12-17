import { useEffect, useState } from 'react';
import { WorkshopSettings } from '../types';
import { tenantPath } from '../pwa/identity.mjs';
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
            const current = document.querySelector<HTMLLinkElement>('link[data-tenant-pwa]');
            if (window.location.pathname !== tenantPath(tenantId) || current?.dataset.tenantManifestRequest !== manifestUrl) {
                window.location.replace(tenantPath(tenantId) + window.location.search + window.location.hash);
                return;
            }
            setReady(true);
        }).catch(error => {
            if (!active) return;
            console.error('Erro ao preparar o PWA da oficina:', error);
        });
        return () => { active = false; };
    }, [tenantId, !!settings, name, logo, logoLoadFailed]);

    return ready;
};
