import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreMemberships, selectLinkedTenant } from '../utils/tenantSession.ts';

const tenants = [{ id: 'a', name: 'A', role: 'admin' }, { id: 'b', name: 'B', role: 'member' }];

test('seleciona apenas oficinas vinculadas e recupera endereço antigo', () => {
  assert.equal(selectLinkedTenant(tenants, 'b', 'a'), 'b');
  assert.equal(selectLinkedTenant(tenants, 'outro', 'b'), 'b');
  assert.equal(selectLinkedTenant(tenants, null, 'outro'), 'a');
  assert.equal(selectLinkedTenant([], 'outro', 'outro'), null);
});

test('renova a sessão uma vez quando a consulta recebe 401', async () => {
  let calls = 0, refreshes = 0;
  const result = await restoreMemberships(async () => {
    if (++calls === 1) throw Object.assign(new Error('expired'), { status: 401 });
    return tenants;
  }, async () => { refreshes++; }, async () => {});
  assert.deepEqual(result, tenants);
  assert.equal(refreshes, 1);
});

test('repete falhas temporárias e preserva erros de permissão', async () => {
  let calls = 0;
  assert.deepEqual(await restoreMemberships(async () => {
    if (++calls < 3) throw new TypeError('network');
    return tenants;
  }, async () => {}, async () => {}), tenants);
  await assert.rejects(restoreMemberships(async () => {
    throw Object.assign(new Error('forbidden'), { status: 403 });
  }, async () => {}, async () => {}), /forbidden/);
});
