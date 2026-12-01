const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/services/plan-offers.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleExports = {};
const upstreamPaths = [];
const page = {
  items: [{ id: '7d7d0c67-a2c7-4487-bd31-7270db97269a', name: 'Standard',
    description: null, planType: 'SUBSCRIPTION', monthlyPrice: 100,
    annualPrice: 1000, currency: 'VND', taxTreatment: null, available: true,
    version: 0, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z' }],
  page: 0, size: 20, totalElements: 1, totalPages: 1,
};
vm.runInNewContext(compiled, {
  exports: moduleExports, URL, URLSearchParams,
  require: () => ({
    WorkspaceServiceError: class extends Error {},
    validateWorkspaceId: (id) => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id) ? id : null,
    fetchWorkspaceBridgeJson: async (url) => { upstreamPaths.push(url); return url.includes('/api/plan-offers/') ? page.items[0] : page; },
    executeAuthenticatedWorkspaceUpstreamGet: async (options, resolve, parse, _, mutation) => {
      const target = resolve(new URL(options.requestUrl));
      if (!target.ok) return { status: 400 };
      if (mutation) await mutation.readBodyText();
      upstreamPaths.push(target.path);
      return { status: mutation?.method === 'POST' && target.path === '/api/v1/plan-offers' ? 201 : 200,
        body: parse(target.path.includes('/history') ? { ...page, items: [{ actorId: page.items[0].id, action: 'CREATED', changedAt: page.items[0].createdAt, offer: page.items[0] }] } : target.path.includes('/api/v1/plan-offers/') || mutation ? page.items[0] : page) };
    },
  }),
});

test('create, update, retire and history use the backend paths and versioned payloads', async () => {
  const id = page.items[0].id;
  const offer = { name: 'Standard', description: 'Test', planType: 'SUBSCRIPTION', monthlyPrice: 100, annualPrice: 1000, currency: 'VND', taxTreatment: 'Test' };
  const cases = [
    ['create', 'POST', undefined, { ...offer, available: true }, '/api/v1/plan-offers', 201],
    ['update', 'PUT', id, { version: 0, offer }, `/api/v1/plan-offers/${id}`, 200],
    ['retire', 'POST', id, { version: 0 }, `/api/v1/plan-offers/${id}/retire`, 200],
  ];
  for (const [action, method, offerId, body, path, status] of cases) {
    const result = await moduleExports.handlePlanOfferMutationBridgeRequest({ action, method, offerId,
      requestUrl: 'http://localhost/api/plan-offers', readBodyText: async () => JSON.stringify(body) });
    assert.equal(result.status, status);
    assert.equal(result.body.id, id);
    assert.equal(upstreamPaths.at(-1), path);
  }
  const history = await moduleExports.handlePlanOfferHistoryBridgeRequest({ offerId: id, requestUrl: 'http://localhost/api/plan-offers/' + id + '/history?page=0' });
  assert.equal(history.body.items[0].offer.id, id);
  assert.equal(upstreamPaths.at(-1), `/api/v1/plan-offers/${id}/history?page=0&size=20`);
});

test('plan filters and pagination map to the backend contract', async () => {
  const query = 'search=Standard&planType=SUBSCRIPTION&available=true&page=0&size=20';
  const result = await moduleExports.handlePlanOfferListBridgeRequest({ requestUrl: `http://localhost/api/plan-offers?${query}` });
  assert.equal(result.status, 200);
  assert.equal(result.body.items[0].name, 'Standard');
  assert.equal(upstreamPaths.at(-1), `/api/v1/plan-offers?search=Standard&page=0&size=20&planType=SUBSCRIPTION&available=true`);
  const client = await moduleExports.fetchPlanOfferPage({ search: 'Standard', planType: 'SUBSCRIPTION', available: 'true', page: 0 });
  assert.equal(client.totalElements, 1);
});

test('invalid filters stop before upstream request', async () => {
  const count = upstreamPaths.length;
  const result = await moduleExports.handlePlanOfferListBridgeRequest({ requestUrl: 'http://localhost/api/plan-offers?planType=WRONG' });
  assert.equal(result.status, 400);
  assert.equal(upstreamPaths.length, count);
});

test('plan detail uses its UUID endpoint and validates the response', async () => {
  const id = page.items[0].id;
  const result = await moduleExports.handlePlanOfferDetailBridgeRequest({
    requestUrl: `http://localhost/api/plan-offers/${id}`, offerId: id,
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.id, id);
  assert.equal(result.body.version, 0);
  assert.equal(upstreamPaths.at(-1), `/api/v1/plan-offers/${id}`);

  const client = await moduleExports.fetchPlanOfferDetail(id);
  assert.equal(client.name, 'Standard');
  assert.equal(upstreamPaths.at(-1), `/api/plan-offers/${id}`);
});

test('invalid plan detail UUID never reaches the backend', async () => {
  const count = upstreamPaths.length;
  const result = await moduleExports.handlePlanOfferDetailBridgeRequest({
    requestUrl: 'http://localhost/api/plan-offers/invalid', offerId: 'invalid',
  });
  assert.equal(result.status, 400);
  assert.equal(upstreamPaths.length, count);
  await assert.rejects(moduleExports.fetchPlanOfferDetail('invalid'));
  assert.equal(upstreamPaths.length, count);
});
