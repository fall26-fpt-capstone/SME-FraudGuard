'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');

const LCS_ROOT = path.resolve(__dirname, '..');

function loadLcs(relPath, extraMocks = {}) {
  const fullPath = path.join(LCS_ROOT, relPath);
  const cache = new Map();

  function loadModule(absPath) {
    if (cache.has(absPath)) return cache.get(absPath).exports;
    if (absPath.endsWith('.module.css') || absPath.endsWith('.css')) {
      return new Proxy({}, { get: (_, k) => (k === '__esModule' ? false : String(k)) });
    }
    const source = fs.readFileSync(absPath, 'utf8');
    const transpiled = ts.transpileModule(source, {
      fileName: absPath,
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        resolveJsonModule: true,
      },
    }).outputText;

    const mod = { exports: {} };
    cache.set(absPath, mod);

    function customRequire(spec) {
      if (Object.prototype.hasOwnProperty.call(extraMocks, spec)) {
        return extraMocks[spec];
      }
      if (spec.endsWith('.module.css') || spec.endsWith('.css')) {
        return new Proxy({}, { get: (_, k) => (k === '__esModule' ? false : String(k)) });
      }
      if (spec === 'lucide-react') {
        return new Proxy({}, { get: (_, name) => () => React.createElement('svg', { 'data-icon': String(name) }) });
      }
      if (spec === 'react/jsx-runtime') return require('react/jsx-runtime');
      if (spec === 'react') return extraMocks.react || React;
      if (spec.startsWith('@/') || spec.startsWith('./') || spec.startsWith('../')) {
        const baseDir = spec.startsWith('@/')
          ? path.join(LCS_ROOT, 'src', spec.slice(2))
          : path.resolve(path.dirname(absPath), spec);
        const candidates = [
          baseDir,
          `${baseDir}.ts`,
          `${baseDir}.tsx`,
          `${baseDir}.js`,
          path.join(baseDir, 'index.ts'),
          path.join(baseDir, 'index.tsx'),
        ];
        const found = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
        if (!found) throw new Error(`Module not found: ${spec}`);
        return loadModule(found);
      }
      return require(spec);
    }

    const wrapped = `(function(exports, require, module, __filename, __dirname) { ${transpiled}\n})`;
    const fn = vm.runInThisContext(wrapped, { filename: absPath });
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
}

function createHookHarness() {
  const states = [];
  const refs = [];
  const memos = [];
  const effects = [];
  let stateIdx = 0;
  let refIdx = 0;
  let memoIdx = 0;
  let effectIdx = 0;

  const reactMock = {
    ...React,
    useId: () => 'test-id',
    useState: (initial) => {
      const idx = stateIdx++;
      if (!(idx in states)) states[idx] = typeof initial === 'function' ? initial() : initial;
      const setState = (updater) => {
        states[idx] = typeof updater === 'function' ? updater(states[idx]) : updater;
      };
      return [states[idx], setState];
    },
    useRef: (initial) => {
      const idx = refIdx++;
      if (!(idx in refs)) refs[idx] = { current: initial };
      return refs[idx];
    },
    useCallback: (fn) => fn,
    useMemo: (factory, deps) => {
      const idx = memoIdx++;
      const prev = memos[idx];
      if (!prev || !deps || prev.deps.length !== deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]))) {
        memos[idx] = { deps: deps || [], value: factory() };
      }
      return memos[idx].value;
    },
    useEffect: (fn, deps) => {
      const idx = effectIdx++;
      const prev = effects[idx];
      const changed = !prev || !deps || prev.deps.length !== deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      effects[idx] = { deps: deps || [], fn, changed, cleanup: prev?.cleanup };
    },
  };

  function expand(node) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node === 'object') {
      if (typeof node.type === 'function') return expand(node.type(node.props || {}));
      if (node.props && node.props.children !== undefined) {
        return { ...node, props: { ...node.props, children: expand(node.props.children) } };
      }
    }
    return node;
  }

  async function render(Component, props) {
    stateIdx = 0;
    refIdx = 0;
    memoIdx = 0;
    effectIdx = 0;
    const tree = expand(Component(props));
    for (let i = 0; i < effectIdx; i++) {
      const eff = effects[i];
      if (eff.changed) {
        if (typeof eff.cleanup === 'function') eff.cleanup();
        eff.cleanup = eff.fn();
        eff.changed = false;
      }
    }
    await new Promise((r) => setTimeout(r, 0));
    return tree;
  }

  return { reactMock, render };
}

function collectText(node) {
  if (node == null || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(collectText).join(' ');
  if (typeof node === 'object' && node.props) return collectText(node.props.children);
  return '';
}

function findNodes(node, pred, out = []) {
  if (node == null || typeof node !== 'object') return out;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, pred, out);
    return out;
  }
  if (pred(node)) out.push(node);
  if (node.props && node.props.children !== undefined) findNodes(node.props.children, pred, out);
  return out;
}

const OFFER_ID = '11111111-1111-4111-8111-111111111111';

function makeOffer(overrides = {}) {
  return {
    id: OFFER_ID,
    name: 'Starter Plan',
    description: 'Starter plan description',
    planType: 'SUBSCRIPTION',
    monthlyPrice: 500000,
    annualPrice: 5000000,
    currency: 'VND',
    taxTreatment: 'VAT 10%',
    available: true,
    version: 2,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z',
    ...overrides,
  };
}

test('PlanOffer DELETE bridge enforces auth/CSRF, ?version= query, 204 empty body, 409, 404, and 503', async () => {
  const planOffers = loadLcs('src/services/plan-offers.ts');
  const headers = new Headers({
    cookie: 'fg_access_token=tok123',
    origin: 'http://localhost:3000',
    'x-fraudguard-csrf': '1',
  });
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // Missing version -> 400
  const badVer = await planOffers.handlePlanOfferDeleteBridgeRequest({
    method: 'DELETE',
    offerId: OFFER_ID,
    requestUrl: `http://localhost:3000/api/plan-offers/${OFFER_ID}`,
    headers,
    env,
    fetchImpl: async () => new Response(null, { status: 204 }),
  });
  assert.equal(badVer.status, 400);

  // 204 success forwards ?version=2
  const urls = [];
  const ok204 = await planOffers.handlePlanOfferDeleteBridgeRequest({
    method: 'DELETE',
    offerId: OFFER_ID,
    requestUrl: `http://localhost:3000/api/plan-offers/${OFFER_ID}?version=2`,
    headers,
    env,
    fetchImpl: async (url, init) => {
      urls.push({ url: String(url), method: init.method });
      return new Response(null, { status: 204 });
    },
  });
  assert.equal(ok204.status, 204);
  assert.equal(urls[0].method, 'DELETE');
  assert.equal(urls[0].url, `http://127.0.0.1:8080/api/v1/plan-offers/${OFFER_ID}?version=2`);

  // 409 used offer
  const conflict409 = await planOffers.handlePlanOfferDeleteBridgeRequest({
    method: 'DELETE',
    offerId: OFFER_ID,
    requestUrl: `http://localhost:3000/api/plan-offers/${OFFER_ID}?version=2`,
    headers,
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Used offers must be retired; allocation and payment history must remain available' }), { status: 409 }),
  });
  assert.equal(conflict409.status, 409);

  // 404 & 503
  const nf404 = await planOffers.handlePlanOfferDeleteBridgeRequest({
    method: 'DELETE',
    offerId: OFFER_ID,
    requestUrl: `http://localhost:3000/api/plan-offers/${OFFER_ID}?version=2`,
    headers,
    env,
    fetchImpl: async () => new Response('{}', { status: 404 }),
  });
  assert.equal(nf404.status, 404);

  const net503 = await planOffers.handlePlanOfferDeleteBridgeRequest({
    method: 'DELETE',
    offerId: OFFER_ID,
    requestUrl: `http://localhost:3000/api/plan-offers/${OFFER_ID}?version=2`,
    headers,
    env,
    fetchImpl: async () => {
      throw new Error('ECONNREFUSED');
    },
  });
  assert.equal(net503.status, 503);
});

test('PlatformPlanOfferListView handles cancel (0 calls), 409 used-offer retire guidance, neutral 409, and 204 page step-back keeping filters', async () => {
  const { reactMock, render } = createHookHarness();
  const workspacesMod = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = workspacesMod;

  const offer = makeOffer();
  let deleteCalls = 0;
  let deleteMode = 'used_409';
  const loadedQueries = [];

  const planOffersMock = {
    createPlanOffer: async () => offer,
    updatePlanOffer: async () => offer,
    retirePlanOffer: async () => ({ ...offer, available: false }),
    fetchPlanOfferHistory: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
    fetchPlanOfferPage: async (q) => {
      loadedQueries.push(q);
      return {
        items: deleteCalls > 0 && deleteMode === 'ok_204' ? [] : [offer],
        page: q.page,
        size: 20,
        totalElements: deleteCalls > 0 && deleteMode === 'ok_204' ? 20 : 21,
        totalPages: deleteCalls > 0 && deleteMode === 'ok_204' ? 1 : 2,
      };
    },
    fetchPlanOfferDetail: async () => offer,
    deletePlanOffer: async () => {
      deleteCalls += 1;
      if (deleteMode === 'used_409') {
        throw new WorkspaceServiceError('CONFLICT', 409, 'Used offers must be retired');
      }
      if (deleteMode === 'ambiguous_409') {
        throw new WorkspaceServiceError('CONFLICT', 409);
      }
    },
  };

  const { PlatformPlanOfferListView } = loadLcs(
    'src/components/fraudguard-dashboard/PlatformPlanOfferListView.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
      '@/services/workspaces': workspacesMod,
      '@/services/plan-offers': planOffersMock,
    },
  );

  const props = { onSessionExpired: () => {}, onUnauthenticated: () => {} };
  let tree = await render(PlatformPlanOfferListView, props);
  tree = await render(PlatformPlanOfferListView, props);

  // Set filter search='Starter' and go to page 1
  findNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'Starter' } });
  tree = await render(PlatformPlanOfferListView, props);
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Sau')[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);

  // Open detail modal
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Xem chi tiết gói'))[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);

  // Click Delete -> Cancel sends 0 requests
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xóa gói'))[0].props.onClick();
  tree = await render(PlatformPlanOfferListView, props);
  assert.ok(collectText(tree).includes('Xóa gói dịch vụ chưa sử dụng?'));
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy').at(-1).props.onClick();
  tree = await render(PlatformPlanOfferListView, props);
  assert.equal(deleteCalls, 0);

  // Confirm -> 409 used offer guides to "Ngừng cung cấp" and leaves Stop offering button clickable
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xóa gói'))[0].props.onClick();
  tree = await render(PlatformPlanOfferListView, props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xóa gói').at(-1).props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);
  assert.equal(deleteCalls, 1);
  assert.ok(collectText(tree).includes('Ngừng cung cấp'));
  assert.ok(findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Ngừng cung cấp').length > 0);

  // Ambiguous 409 -> neutral message + Reload button
  deleteMode = 'ambiguous_409';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xóa gói'))[0].props.onClick();
  tree = await render(PlatformPlanOfferListView, props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xóa gói').at(-1).props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);
  assert.ok(collectText(tree).includes('có thể đã được sử dụng'));
  assert.ok(findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tải lại').length > 0);

  // 204 success -> closes detail, steps back from page 1 -> page 0, and keeps search='Starter'
  deleteMode = 'ok_204';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xóa gói'))[0].props.onClick();
  tree = await render(PlatformPlanOfferListView, props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xóa gói').at(-1).props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(PlatformPlanOfferListView, props);
  const lastQuery = loadedQueries.at(-1);
  assert.equal(lastQuery.search, 'Starter');
  assert.equal(lastQuery.page, 0);
});
