import { useEffect, useState } from 'react';
import { toast } from 'sonner';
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
        if (logoLoadFailed) {
            toast.error('Carregue a logo da oficina antes de preparar a instalação.');
            return () => { active = false; };
        }
        prepareTenantPwa(tenantId, name, logo).then(manifestUrl => {
            if (!active) return;
            const current = document.querySelector<HTMLLinkElement>('link[data-tenant-pwa]');
            if (window.location.pathname !== tenantPath(tenantId) || current?.getAttribute('href') !== manifestUrl) {
                window.location.replace(tenantPath(tenantId) + window.location.search + window.location.hash);
                return;
            }
            setReady(true);
        }).catch(error => {
            if (!active) return;
            console.error('Erro ao preparar o PWA da oficina:', error);
            toast.error('Não foi possível preparar o ícone da oficina para instalação.');
        });
        return () => { active = false; };
    }, [tenantId, !!settings, name, logo, logoLoadFailed]);

    return ready;
};
