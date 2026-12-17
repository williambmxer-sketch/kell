import { serveTenantManifest } from '../../pwa/manifest.mjs';

// Cloudflare Pages Functions adapter. The manifest is public and contains no credentials.
export function onRequest({ request, env }) {
  const headers = new Headers();
  let body = '';
  const response = {
    statusCode: 200,
    setHeader(name, value) { headers.set(name, value); },
    end(value) { body = value; }
  };
  serveTenantManifest({ url: request.url, method: request.method }, response,
    env.VITE_SUPABASE_URL || env.SUPABASE_URL);
  return new Response(body, { status: response.statusCode, headers });
}
