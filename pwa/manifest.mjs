import { tenantIdPattern, tenantPath } from './identity.mjs';

export function serveTenantManifest(req, res, supabaseUrl) {
  const params = new URL(req.url || '/', 'http://localhost').searchParams;
  const tenant = (params.get('tenant') || '').toLowerCase();
  const name = (params.get('name') || '').trim().slice(0, 80);
  const version = params.get('version') || '';
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8');
  if (req.method !== 'GET' || !tenantIdPattern.test(tenant) || !name ||
      (version && !/^[0-9a-f]{64}$/.test(version))) {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Identificação da oficina inválida.' }));
    return;
  }
  let storageOrigin;
  if (version) {
    try {
      const requested = params.get('storage');
      const fallback = requested ? new URL(requested) : null;
      const trustedFallback = fallback && /^[a-z0-9-]+\.supabase\.co$/i.test(fallback.hostname)
        && fallback.protocol === 'https:' && !fallback.username && !fallback.password ? fallback.origin : undefined;
      const url = new URL(supabaseUrl || trustedFallback);
      if (url.protocol !== 'https:') throw new Error('URL inválida');
      storageOrigin = url.origin;
    } catch {
      res.statusCode = 503;
      res.end(JSON.stringify({ error: 'Storage indisponível.' }));
      return;
    }
  }
  const path = tenantPath(tenant);
  const icons = [192, 512].map(size => ({
    src: version
      ? `${storageOrigin}/storage/v1/object/public/pwa-icons/${tenant}/${version}/icon-${size}.png`
      : `/pwa/default-${size}.png`,
    sizes: `${size}x${size}`,
    type: 'image/png',
    purpose: 'any'
  }));
  res.statusCode = 200;
  res.end(JSON.stringify({
    id: path, name, short_name: name.slice(0, 24), lang: 'pt-BR',
    start_url: path, scope: path, display: 'standalone',
    background_color: '#f5f5f5', theme_color: '#f5f5f5', icons
  }));
}
