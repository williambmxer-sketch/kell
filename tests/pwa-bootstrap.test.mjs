import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const script = await readFile(new URL('../public/pwa-bootstrap.js', import.meta.url), 'utf8');
const id = '10000000-0000-4000-8000-000000000001';
const manifestUrl = `/api/pwa-manifest?tenant=${id}&name=Kell`;

async function bootstrap(response) {
  const links = [];
  const context = {
    window: { addEventListener() {} }, location: { pathname: `/oficina/${id}/` },
    localStorage: { getItem: () => JSON.stringify({ manifestUrl }) },
    document: { createElement: () => ({ dataset: {} }), head: { appendChild: link => links.push(link) } },
    fetch: async () => response
  };
  vm.runInNewContext(script, context);
  await new Promise(resolve => setImmediate(resolve));
  return links[0];
}

test('usa manifesto estático quando a hospedagem devolve HTML', async () => {
  const link = await bootstrap(new Response('<html></html>', { headers: { 'content-type': 'text/html' } }));
  assert.equal(link.href, '/manifest.webmanifest');
  assert.equal(link.dataset.tenantManifestRequest, manifestUrl);
});

test('usa manifesto da oficina quando a API retorna JSON válido', async () => {
  const link = await bootstrap(new Response(JSON.stringify({ id: '/', start_url: '/', icons: [] }), {
    headers: { 'content-type': 'application/manifest+json' }
  }));
  assert.equal(link.href, manifestUrl);
});
