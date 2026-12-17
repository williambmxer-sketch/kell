import { supabase } from './_client';
import { pwaStorageKey, tenantManifestUrl } from '../pwa/identity.mjs';

const iconSizes = [192, 512] as const;

const logoVersion = async (logo: string) => {
    const url = new URL(logo, window.location.origin);
    // O token da URL assinada muda, mas o arquivo permanece o mesmo.
    const source = /\/storage\/v1\/object\/(?:sign|public)\//.test(url.pathname)
        ? `${url.origin}${url.pathname}` : url.href;
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(source));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
};

const loadLogo = (url: string): Promise<HTMLImageElement> => new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Não foi possível carregar a logo para os ícones.'));
    image.src = url;
});

const makeIcon = (image: HTMLImageElement, size: number): Promise<Blob> => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const context = canvas.getContext('2d');
    if (!context) return Promise.reject(new Error('Não foi possível gerar o ícone.'));
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    const scale = (size * 0.86) / Math.max(image.naturalWidth, image.naturalHeight);
    const width = image.naturalWidth * scale;
    const height = image.naturalHeight * scale;
    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    return new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Não foi possível gerar o PNG.')), 'image/png');
    });
};

export const prepareTenantPwa = async (tenantId: string, name: string, logo?: string) => {
    const version = logo ? await logoVersion(logo) : '';
    if (logo) {
        const bucket = supabase.storage.from('pwa-icons');
        const folder = `${tenantId}/${version}`;
        const { data: existing, error: listError } = await bucket.list(folder);
        if (listError) throw listError;
        const missing = iconSizes.filter(size => !existing?.some(item => item.name === `icon-${size}.png`));
        if (missing.length) {
            const image = await loadLogo(logo);
            for (const size of missing) {
                const icon = await makeIcon(image, size);
                const { error } = await bucket.upload(`${folder}/icon-${size}.png`, icon, {
                    contentType: 'image/png', cacheControl: '31536000', upsert: true
                });
                if (error) throw error;
            }
        }
    }
    const storageOrigin = version ? new URL(import.meta.env.VITE_SUPABASE_URL).origin : undefined;
    const manifestUrl = tenantManifestUrl(tenantId, name, version, storageOrigin);
    try { localStorage.setItem(pwaStorageKey(tenantId), JSON.stringify({ manifestUrl })); }
    catch { /* A instalação ainda pode usar o manifesto nesta abertura. */ }
    return manifestUrl;
};
