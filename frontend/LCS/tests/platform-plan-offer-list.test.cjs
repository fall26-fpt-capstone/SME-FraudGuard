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
    fetchWorkspaceBridgeJson: async (url) => { upstreamPaths.push(url); return page; },
    executeAuthenticatedWorkspaceUpstreamGet: async (options, resolve, parse) => {
      const target = resolve(new URL(options.requestUrl));
      if (!target.ok) return { status: 400 };
      upstreamPaths.push(target.path);
      return { status: 200, body: parse(page) };
    },
  }),
});

test('plan filters and pagination map to the backend contract', async () => {
  const query = 'search=Standard&planType=SUBSCRIPTION&available=true&page=0&size=20';
  const result = await moduleExports.handlePlanOfferListBridgeRequest({ requestUrl: `http://localhost/api/plan-offers?${query}` });
  assert.equal(result.status, 200);
  assert.equal(result.body.items[0].name, 'Standard');
  assert.equal(upstreamPaths[0], `/api/v1/plan-offers?search=Standard&page=0&size=20&planType=SUBSCRIPTION&available=true`);
  const client = await moduleExports.fetchPlanOfferPage({ search: 'Standard', planType: 'SUBSCRIPTION', available: 'true', page: 0 });
  assert.equal(client.totalElements, 1);
});

test('invalid filters stop before upstream request', async () => {
  const count = upstreamPaths.length;
  const result = await moduleExports.handlePlanOfferListBridgeRequest({ requestUrl: 'http://localhost/api/plan-offers?planType=WRONG' });
  assert.equal(result.status, 400);
  assert.equal(upstreamPaths.length, count);
});
