import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../functions/api/pwa-manifest.js';
import { tenantManifestUrl } from '../pwa/identity.mjs';

const tenant = '10000000-0000-4000-8000-000000000001';
const version = 'a'.repeat(64);
const request = url => onRequest({ request: new Request(url), env: {} });

test('Pages entrega manifesto JSON por oficina com ícones do storage público', async () => {
  const path = tenantManifestUrl(tenant, 'Kell', version, 'https://example.supabase.co');
  const response = request('https://example.com' + path);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /application\/manifest\+json/);
  const manifest = await response.json();
  assert.equal(manifest.id, `/oficina/${tenant}/`);
  assert.equal(manifest.start_url, manifest.id);
  assert.equal(manifest.icons[0].src, `https://example.supabase.co/storage/v1/object/public/pwa-icons/${tenant}/${version}/icon-192.png`);
  assert.equal(manifest.icons[1].sizes, '512x512');
});

test('rejeita origem de ícones não confiável e aceita ícone padrão sem storage', async () => {
  const bad = tenantManifestUrl(tenant, 'Kell', version, 'https://example.org');
  assert.equal(request('https://example.com' + bad).status, 503);
  const fallback = request('https://example.com' + tenantManifestUrl(tenant, 'Kell'));
  assert.equal(fallback.status, 200);
  assert.equal((await fallback.json()).icons[0].src, '/pwa/default-192.png');
});
