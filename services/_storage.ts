import { supabase } from './_client';
import { requireTenantId } from './_tenantContext';

type Bucket = 'documents' | 'company-assets' | 'mechanic-photos';
const buckets = new Set<string>(['documents', 'company-assets', 'mechanic-photos']);
const cache = new Map<string, { url: string; expiresAt: number }>();

export const tenantObjectPath = (path: string) => `${requireTenantId()}/${path}`;
export const storageReference = (bucket: Bucket, path: string) => `storage://${bucket}/${path}`;

// Reconhece referências novas e URLs antigas do próprio projeto.
const parseReference = (value: string): { bucket: Bucket; path: string } | null => {
    if (value.startsWith('storage://')) {
        const match = /^storage:\/\/([^/]+)\/(.+)$/.exec(value);
        return match && buckets.has(match[1]) ? { bucket: match[1] as Bucket, path: match[2] } : null;
    }
    try {
        const url = new URL(value);
        const project = new URL(import.meta.env.VITE_SUPABASE_URL);
        if (url.origin !== project.origin) return null;
        const match = /^\/storage\/v1\/object\/(?:public|sign)\/([^/]+)\/(.+)$/.exec(url.pathname);
        return match && buckets.has(match[1])
            ? { bucket: match[1] as Bucket, path: decodeURIComponent(match[2]) } : null;
    } catch {
        return null;
    }
};

// Read private images with the current authenticated session. Signed URLs may
// have expired while the application remained open.
export const downloadStorageImage = async (value: string): Promise<Blob | null> => {
    const ref = parseReference(value);
    if (!ref) return null;
    const { data, error } = await supabase.storage.from(ref.bucket).download(ref.path);
    if (error) throw error;
    return data;
};

export const storedReference = (value: string | null | undefined) => {
    if (!value) return value;
    const ref = parseReference(value);
    return ref ? storageReference(ref.bucket, ref.path) : value;
};

export const resolveStorageUrl = async (value: string, expiresIn = 3600): Promise<string> => {
    const ref = parseReference(value);
    if (!ref) return value;
    const key = `${requireTenantId()}:${ref.bucket}:${ref.path}:${expiresIn}`;
    const cached = cache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.url;
    const { data, error } = await supabase.storage.from(ref.bucket).createSignedUrl(ref.path, expiresIn);
    if (error) throw error;
    cache.set(key, { url: data.signedUrl, expiresAt: Date.now() + Math.floor(expiresIn * 0.75) * 1000 });
    return data.signedUrl;
};
