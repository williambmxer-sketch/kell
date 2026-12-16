import { pwaStorageKey, tenantIdFromPath } from '../pwa/identity.mjs';

export const readCachedTenantBranding = (): { name: string; icon?: string } | null => {
    const tenant = tenantIdFromPath(window.location.pathname);
    if (!tenant) return null;
    try {
        const saved = JSON.parse(localStorage.getItem(pwaStorageKey(tenant)) || 'null');
        if (!saved || typeof saved.manifestUrl !== 'string') return null;
        const manifest = new URL(saved.manifestUrl, window.location.origin);
        if (manifest.origin !== window.location.origin || manifest.pathname !== '/api/pwa-manifest' ||
            manifest.searchParams.get('tenant') !== tenant) return null;
        const name = manifest.searchParams.get('name')?.trim().slice(0, 80);
        const version = manifest.searchParams.get('version');
        if (!name) return null;
        const storage = new URL(import.meta.env.VITE_SUPABASE_URL).origin;
        return { name, icon: version && /^[0-9a-f]{64}$/.test(version)
            ? `${storage}/storage/v1/object/public/pwa-icons/${tenant}/${version}/icon-192.png` : undefined };
    } catch { return null; }
};
