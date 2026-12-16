import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('configurações parciais e arquivos respeitam a oficina selecionada', async () => {
  const first = '10000000-0000-4000-8000-000000000001';
  const second = '20000000-0000-4000-8000-000000000002';
  const previousFetch = globalThis.fetch;
  const previousUrl = process.env.VITE_SUPABASE_URL;
  const previousKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = 'http://localhost:54321';
  process.env.VITE_SUPABASE_ANON_KEY = 'test-key';
  const signatures = [];
  const reply = (body, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json' }
  });
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input);
    if (url.pathname.startsWith('/storage/v1/object/sign/documents/')) {
      signatures.push(url.pathname);
      return reply({ signedURL: '/object/sign/documents/file.pdf?token=' + signatures.length });
    }
    assert.equal(url.pathname, '/rest/v1/configuracoes');
    assert.equal(url.searchParams.get('tenant_id'), 'eq.' + first);
    if ((options.method || 'GET') === 'GET') return reply({ id: '01' });
    assert.equal(options.method, 'PATCH');
    assert.equal(url.searchParams.get('id'), 'eq.01');
    assert.deepEqual(JSON.parse(options.body), { tema: 'dark' });
    return reply({ id: '01' });
  };
  let server;
  try {
    server = await createServer({
      configFile: false, envFile: false, optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom'
    });
    const context = await server.ssrLoadModule('/services/_tenantContext.ts');
    const client = await server.ssrLoadModule('/services/_client.ts');
    const settings = await server.ssrLoadModule('/services/_settings.ts');
    const storage = await server.ssrLoadModule('/services/_storage.ts');
    client.supabase.auth.getUser = async () => ({ data: { user: { id: 'user' } }, error: null });
    await assert.rejects(() => settings.updateSettings({ theme: 'dark' }));
    context.setActiveTenant(first);
    await settings.updateSettings({ theme: 'dark' });
    assert.equal(storage.tenantObjectPath('orders/01/a.pdf'), first + '/orders/01/a.pdf');
    const old = 'http://localhost:54321/storage/v1/object/public/documents/file.pdf';
    assert.equal(storage.storedReference(old), 'storage://documents/file.pdf');
    assert.equal(await storage.resolveStorageUrl('https://example.com/file.pdf'), 'https://example.com/file.pdf');
    await storage.resolveStorageUrl(old);
    await storage.resolveStorageUrl('storage://documents/file.pdf');
    assert.equal(signatures.length, 1);
    context.setActiveTenant(second);
    await storage.resolveStorageUrl('storage://documents/file.pdf');
    assert.equal(signatures.length, 2);
    context.setActiveTenant(null);
  } finally {
    await server?.close();
    globalThis.fetch = previousFetch;
    if (previousUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = previousKey;
  }
});
