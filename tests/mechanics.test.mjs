import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('mecânicos mantêm status e não alteram outros papéis', async () => {
  const rows = [
    { id: '01', nome: 'Ana', papel: 'MECHANIC', ativo: true },
    { id: '02', nome: 'Admin', papel: 'ADMIN', ativo: true }
  ];
  const files = new Set();
  const originalFetch = globalThis.fetch;
  const originalUrl = process.env.VITE_SUPABASE_URL;
  const originalKey = process.env.VITE_SUPABASE_ANON_KEY;
  process.env.VITE_SUPABASE_URL = 'http://localhost:54321';
  process.env.VITE_SUPABASE_ANON_KEY = 'test-key';
  globalThis.fetch = async (input, options = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url ?? input);
    assert.equal(url.origin, 'http://localhost:54321');
    const method = options.method ?? 'GET';
    const reply = (body, status = 200) => new Response(JSON.stringify(body), {
      status, headers: { 'Content-Type': 'application/json' }
    });
    if (url.pathname === '/rest/v1/rpc/allocate_tenant_record_id') {
      assert.deepEqual(JSON.parse(options.body), {
        p_tenant_id: '10000000-0000-4000-8000-000000000001', p_table: 'usuarios'
      });
      return reply('03');
    }
    const storage = '/storage/v1/object/';
    if (url.pathname.startsWith(storage + 'sign/mechanic-photos/')) {
      const path = url.pathname.slice((storage + 'sign/mechanic-photos/').length);
      assert.ok(files.has(path));
      return reply({ signedURL: '/object/sign/mechanic-photos/' + path + '?token=test' });
    }
    if (url.pathname.startsWith(storage + 'mechanic-photos/')) {
      assert.equal(method, 'POST');
      const path = url.pathname.slice((storage + 'mechanic-photos/').length);
      files.add(path);
      return reply({ Id: 'file', Key: 'mechanic-photos/' + path });
    }
    if (url.pathname === storage + 'mechanic-photos' && method === 'DELETE') {
      for (const path of JSON.parse(options.body).prefixes) files.delete(path);
      return reply([]);
    }
    assert.equal(url.pathname, '/rest/v1/usuarios');
    if (method !== 'POST') assert.equal(url.searchParams.get('tenant_id'), 'eq.10000000-0000-4000-8000-000000000001');
    if (method === 'GET') {
      const role = url.searchParams.get('papel')?.replace(/^eq\./, '');
      const result = role ? rows.filter(row => row.papel === role) : rows;
      return reply(url.searchParams.get('select') === 'id' ? result.map(({ id }) => ({ id })) : result);
    }
    if (method === 'POST') {
      const row = { ...JSON.parse(options.body), ativo: true };
      assert.equal(row.tenant_id, '10000000-0000-4000-8000-000000000001');
      rows.push(row);
      return reply(row, 201);
    }
    if (method === 'PATCH') {
      assert.equal(url.searchParams.get('papel'), 'eq.MECHANIC');
      const row = rows.find(item => 'eq.' + item.id === url.searchParams.get('id') && item.papel === 'MECHANIC');
      if (!row) return reply({ code: 'PGRST116', message: 'No rows' }, 406);
      Object.assign(row, JSON.parse(options.body));
      return reply(row);
    }
    throw new Error('Método inesperado: ' + method);
  };
  let server;
  try {
    server = await createServer({
      configFile: false,
      envFile: false,
      optimizeDeps: { noDiscovery: true, include: [] },
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'custom'
    });
    const service = await server.ssrLoadModule('/services/_mechanics.ts');
    const tenant = await server.ssrLoadModule('/services/_tenantContext.ts');
    tenant.setActiveTenant('10000000-0000-4000-8000-000000000001');
    assert.deepEqual(await service.fetchMechanics(), [{ id: '01', name: 'Ana', active: true, color: '#0F172A', photoPath: null }]);
    assert.equal((await service.updateMechanic('01', { active: false })).active, false);
    assert.equal((await service.fetchMechanics())[0].active, false);
    assert.equal((await service.updateMechanic('01', { active: true })).active, true);
    await assert.rejects(() => service.updateMechanic('02', { active: false }));
    const created = await service.createMechanic('Bruno');
    assert.equal(created.name, 'Bruno');
    assert.equal(rows.find(row => row.id === created.id).papel, 'MECHANIC');
    assert.equal(rows[1].ativo, true);
    const photo = new File(['image'], 'foto.png', { type: 'image/png' });
    const path = await service.uploadMechanicPhoto(photo);
    assert.ok(files.has(path));
    const updated = await service.updateMechanic('01', { color: '#2563EB', photoPath: path });
    assert.equal(updated.color, '#2563EB');
    assert.equal(updated.photoPath, path);
    assert.match(await service.getMechanicPhotoUrl(path), /token=test$/);
    await assert.rejects(() => service.updateMechanic('01', { color: 'red' }));
    await assert.rejects(() => service.uploadMechanicPhoto(new File(['x'], 'foto.svg', { type: 'image/svg+xml' })));
    await assert.rejects(() => service.uploadMechanicPhoto(new File([new Uint8Array(2097153)], 'foto.png', { type: 'image/png' })));
    await service.deleteMechanicPhoto(path);
    assert.equal(files.size, 0);
  } finally {
    await server?.close();
    globalThis.fetch = originalFetch;
    if (originalUrl === undefined) delete process.env.VITE_SUPABASE_URL;
    else process.env.VITE_SUPABASE_URL = originalUrl;
    if (originalKey === undefined) delete process.env.VITE_SUPABASE_ANON_KEY;
    else process.env.VITE_SUPABASE_ANON_KEY = originalKey;
  }
});
