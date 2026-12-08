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
    if (path.extname(absPath) === '.css') {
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
      if (spec.startsWith('@/')) {
        const mapped = path.join(LCS_ROOT, 'src', spec.slice(2));
        for (const candidate of [mapped, `${mapped}.ts`, `${mapped}.tsx`]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return loadModule(candidate);
        }
      }
      if (spec.startsWith('.')) {
        const mapped = path.resolve(path.dirname(absPath), spec);
        for (const candidate of [mapped, `${mapped}.ts`, `${mapped}.tsx`]) {
          if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return loadModule(candidate);
        }
      }
      return require(spec);
    }

    const wrapped = vm.runInThisContext(
      '(function (exports, require, module, __filename, __dirname) {\n' + transpiled + '\n})',
      { filename: absPath },
    );
    wrapped(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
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

function createHarness(Component, lang = 'vi', extraMocks = {}) {
  const states = [];
  const refs = [];
  const effects = [];
  let stateCursor = 0;
  let refCursor = 0;
  let effectCursor = 0;
  let currentProps = null;
  let tree = null;

  const mockReact = {
    ...React,
    useState(init) {
      const idx = stateCursor++;
      if (!(idx in states)) states[idx] = typeof init === 'function' ? init() : init;
      return [
        states[idx],
        (val) => {
          states[idx] = typeof val === 'function' ? val(states[idx]) : val;
        },
      ];
    },
    useRef(init) {
      const idx = refCursor++;
      if (!(idx in refs)) refs[idx] = { current: init };
      return refs[idx];
    },
    useCallback(fn) {
      return fn;
    },
    useMemo(fn) {
      return fn();
    },
    useEffect(fn, deps) {
      const idx = effectCursor++;
      const prev = effects[idx];
      const changed =
        !prev ||
        !deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        effects[idx] = { deps, cleanup: fn() };
      }
    },
  };

  function expand(node) {
    if (node == null || typeof node !== 'object') return node;
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      return expand(node.type(node.props || {}));
    }
    if (node.props && node.props.children !== undefined) {
      return { ...node, props: { ...node.props, children: expand(node.props.children) } };
    }
    return node;
  }

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceWooCommerceConnectionsPanel.tsx', {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: lang, setLanguage: () => {} }) },
    ...extraMocks,
  });
  const Target = mod.WorkspaceWooCommerceConnectionsPanel;

  function render(props = currentProps) {
    currentProps = props;
    stateCursor = 0;
    refCursor = 0;
    effectCursor = 0;
    tree = expand(Target(currentProps));
    return tree;
  }

  async function settle(ticks = 6) {
    for (let i = 0; i < ticks; i++) {
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      render(currentProps);
    }
    return tree;
  }

  function cleanupAll() {
    for (const eff of effects) {
      if (eff && typeof eff.cleanup === 'function') eff.cleanup();
    }
  }

  return { render, settle, cleanupAll };
}

const WS_A = '11111111-1111-4111-8111-111111111111';
const WS_B = '22222222-2222-4222-8222-222222222222';
const CONN_1 = '33333333-3333-4333-8333-333333333333';
const ACTOR_1 = '44444444-4444-4444-8444-444444444444';

function makeConn(overrides = {}) {
  return {
    id: CONN_1,
    workspaceId: WS_A,
    label: 'MiuMart',
    sourceUrl: 'https://shop.example/',
    webhookUrl: `https://api.example/api/v1/ingestion/woocommerce/${CONN_1}`,
    version: 0,
    enabled: true,
    state: 'AWAITING_SETUP',
    createdBy: ACTOR_1,
    createdAt: '2026-12-08T01:00:00Z',
    updatedAt: '2026-12-08T01:00:00Z',
    lastPingAt: null,
    verifiedAt: null,
    lastReceivedAt: null,
    lastOutcome: null,
    ...overrides,
  };
}

test('All 5 WooCommerce connection bridges enforce auth/CSRF, URL/version validation, and array/secret parsing', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-staff', host: 'localhost:3000' });
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-staff',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'x-fraudguard-csrf': '1',
    'content-type': 'application/json',
  });

  // 1. GET collection (JSON array, not Spring Page)
  const listRes = await svc.handleWorkspaceWooCommerceConnectionsListBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections?page=0&size=20`,
    headers: getHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/workspaces/${WS_A}/woocommerce-connections?page=0&size=20`));
      return new Response(JSON.stringify([makeConn()]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(listRes.ok, true);
  assert.equal(listRes.items.length, 1);

  // Reject Spring Page object if BE returns array contract violation
  const badPageRes = await svc.handleWorkspaceWooCommerceConnectionsListBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections?page=0&size=20`,
    headers: getHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response(JSON.stringify({ items: [makeConn()] }), { status: 200 }),
  });
  assert.equal(badPageRes.ok, false);
  assert.equal(badPageRes.status, 502);

  // 2. GET detail
  const detailRes = await svc.handleWorkspaceWooCommerceConnectionDetailBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    connectionId: CONN_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections/${CONN_1}`,
    headers: getHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/workspaces/${WS_A}/woocommerce-connections/${CONN_1}`));
      return new Response(JSON.stringify(makeConn({ state: 'REACHABLE_UNVERIFIED', lastPingAt: '2026-12-08T01:05:00Z' })), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(detailRes.status, 200);
  assert.equal(detailRes.body.state, 'REACHABLE_UNVERIFIED');

  // 3. POST create -> validates sourceUrl (rejects credentials/query/non-HTTPS public), returns 201 { connection, secret }
  const badUrlRes = await svc.handleWorkspaceWooCommerceConnectionCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ label: 'Shop', sourceUrl: 'https://user:pass@shop.example/?x=1' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
  });
  assert.equal(badUrlRes.status, 400);

  const createRes = await svc.handleWorkspaceWooCommerceConnectionCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ label: 'MiuMart', sourceUrl: 'https://shop.example/' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (_url, init) => {
      assert.equal(init.method, 'POST');
      assert.deepEqual(JSON.parse(init.body), { label: 'MiuMart', sourceUrl: 'https://shop.example/' });
      return new Response(JSON.stringify({ connection: makeConn(), secret: 'one-time-secret-abc' }), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(createRes.status, 201);
  assert.equal(createRes.body.secret, 'one-time-secret-abc');

  // 4. POST status & POST rotate-secret (plus CSRF enforcement)
  const csrfFail = await svc.handleWorkspaceWooCommerceConnectionStatusBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    connectionId: CONN_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections/${CONN_1}/status`,
    headers: getHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, enabled: false }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
  });
  assert.equal(csrfFail.status, 403);

  const statusRes = await svc.handleWorkspaceWooCommerceConnectionStatusBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    connectionId: CONN_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections/${CONN_1}/status`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, enabled: false }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response(JSON.stringify(makeConn({ enabled: false, state: 'DISABLED', version: 1 })), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  });
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.body.state, 'DISABLED');

  const rotateRes = await svc.handleWorkspaceWooCommerceConnectionRotateSecretBridgeRequest({
    method: 'POST',
    workspaceId: WS_A,
    connectionId: CONN_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/woocommerce-connections/${CONN_1}/rotate-secret`,
    headers: postHeaders,
    readBodyText: async () => JSON.stringify({ version: 1 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => new Response(JSON.stringify({ connection: makeConn({ version: 2, state: 'AWAITING_SETUP' }), secret: 'rotated-secret-xyz' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }),
  });
  assert.equal(rotateRes.status, 200);
  assert.equal(rotateRes.body.secret, 'rotated-secret-xyz');
});

test('WooCommerce panel: create handover secret once, clear on dismiss/workspace/account switch, confirm status/rotate, handle 409, and discard stale responses', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const h = createHarness(null, 'vi', { '@/services/workspaces': svc });

  let currentConn = makeConn({ state: 'VERIFIED', verifiedAt: '2026-12-08T01:10:00Z', lastPingAt: '2026-12-08T01:05:00Z', version: 1 });
  let statusCalls = 0;
  let rotateCalls = 0;
  let hit409Once = true;
  let resolveWsAList = null;

  const baseProps = {
    workspaceId: WS_A,
    accountId: ACTOR_1,
    canWrite: true,
    loadConnections: async (wsId, page) => {
      if (wsId === WS_B) return [makeConn({ id: '55555555-5555-4555-8555-555555555555', workspaceId: WS_B, label: 'Shop B' })];
      if (page === 0) return [currentConn];
      return [];
    },
    loadConnectionDetail: async () => ({ ...currentConn }),
    createConnection: async (_wsId, payload) => {
      currentConn = makeConn({ label: payload.label, sourceUrl: 'https://newshop.example/', version: 0, state: 'AWAITING_SETUP' });
      return { connection: currentConn, secret: 'created-one-time-secret' };
    },
    updateConnectionStatus: async (_wsId, _connId, payload) => {
      statusCalls += 1;
      if (hit409Once) {
        hit409Once = false;
        currentConn = makeConn({ ...currentConn, version: 2 });
        throw new WorkspaceServiceError('CONFLICT', 409, 'Connection changed; reload');
      }
      currentConn = makeConn({ ...currentConn, enabled: payload.enabled, state: payload.enabled ? 'AWAITING_SETUP' : 'DISABLED', version: payload.version + 1 });
      return { ...currentConn };
    },
    rotateConnectionSecret: async (_wsId, _connId, payload) => {
      rotateCalls += 1;
      currentConn = makeConn({ ...currentConn, version: payload.version + 1, state: 'AWAITING_SETUP', verifiedAt: null, lastPingAt: null });
      return { connection: currentConn, secret: 'rotated-one-time-secret' };
    },
  };

  let tree = h.render(baseProps);
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Đã xác minh chữ ký'));

  // Create connection -> shows one-time secret & webhookUrl + 2-webhook WooCommerce guide
  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'wc-conn-label')[0].props.onChange({ target: { value: 'NewShop' } });
  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'wc-conn-source-url')[0].props.onChange({ target: { value: 'https://newshop.example/' } });
  tree = await h.settle();
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  tree = await h.settle();
  const afterCreateTxt = collectText(tree);
  assert.ok(afterCreateTxt.includes('created-one-time-secret'));
  assert.ok(afterCreateTxt.includes('Order created'));
  assert.ok(afterCreateTxt.includes('Order updated'));

  // Dismiss handover -> secret removed from memory/UI
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đóng thông tin bàn giao'))[0].props.onClick();
  tree = await h.settle();
  assert.equal(collectText(tree).includes('created-one-time-secret'), false);

  // Cancel status toggle -> 0 mutations
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối'))[0].props.onClick();
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = await h.settle();
  assert.equal(statusCalls, 0);

  // Confirm status toggle -> hits 409 -> reloads version 2 -> confirm again -> succeeds
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối'))[0].props.onClick();
  tree = await h.settle();
  let confirmBtns = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tắt kết nối');
  await confirmBtns[confirmBtns.length - 1].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('(409)'));
  assert.match(collectText(tree), /\(v\s*2\s*\)/);

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối'))[0].props.onClick();
  tree = await h.settle();
  confirmBtns = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tắt kết nối');
  await confirmBtns[confirmBtns.length - 1].props.onClick();
  tree = await h.settle();
  assert.equal(statusCalls, 2);
  assert.ok(collectText(tree).includes('Đã tắt kết nối WooCommerce'));

  // Rotate secret -> explains updating both webhooks -> displays rotated secret
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Order created và Order updated'));
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận đổi secret'))[0].props.onClick();
  tree = await h.settle();
  assert.equal(rotateCalls, 1);
  assert.ok(collectText(tree).includes('rotated-one-time-secret'));

  // Switch workspace -> clears one-time secret and discards stale WS_A response
  h.render({
    ...baseProps,
    workspaceId: WS_A,
    loadConnections: () => new Promise((resolve) => { resolveWsAList = resolve; }),
  });
  h.render({ ...baseProps, workspaceId: WS_B });
  tree = await h.settle();
  assert.equal(collectText(tree).includes('rotated-one-time-secret'), false);
  assert.ok(collectText(tree).includes('Shop B'));
  if (resolveWsAList) resolveWsAList([makeConn({ label: 'Stale Shop A' })]);
  tree = await h.settle();
  assert.equal(collectText(tree).includes('Stale Shop A'), false);

  h.cleanupAll();
});

test('WooCommerce panel regression: A->B detail isolation, rotate handover attribution, cross-mutation lock, and 409 reload failure/delay', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const CONN_A = '33333333-3333-4333-8333-333333333333';
  const CONN_B = '66666666-6666-4666-8666-666666666666';
  const connA = makeConn({ id: CONN_A, label: 'Shop Alpha', sourceUrl: 'https://alpha.example/', version: 1 });
  const connB = makeConn({ id: CONN_B, label: 'Shop Beta', sourceUrl: 'https://beta.example/', version: 3 });

  let resolveDetailA = null;
  let resolveDetailB = null;
  let rejectDetailBFail = false;
  let resolveRotateA = null;
  let resolveCreate = null;
  let createCalls = 0;
  let rotateCalls = 0;
  let statusCalls = 0;

  const h = createHarness(null, 'vi', { '@/services/workspaces': svc });
  const props = {
    workspaceId: WS_A,
    accountId: ACTOR_1,
    canWrite: true,
    loadConnections: async () => [connA, connB],
    loadConnectionDetail: (_ws, cid) => {
      if (cid === CONN_A) {
        return new Promise((resolve) => {
          resolveDetailA = resolve;
        });
      }
      if (rejectDetailBFail) {
        return Promise.reject(new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503, 'Reload failed'));
      }
      return new Promise((resolve) => {
        resolveDetailB = resolve;
      });
    },
    createConnection: () => {
      createCalls += 1;
      return new Promise((resolve) => {
        resolveCreate = resolve;
      });
    },
    rotateConnectionSecret: () => {
      rotateCalls += 1;
      return new Promise((resolve) => {
        resolveRotateA = resolve;
      });
    },
    updateConnectionStatus: async () => {
      statusCalls += 1;
      throw new WorkspaceServiceError('CONFLICT', 409, 'Version changed');
    },
  };

  let tree = h.render(props);
  tree = await h.settle();

  // 1. Open A, load A, open confirmation dialog, then switch A -> B while B's GET is delayed
  const detailBtns = findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Chi tiết kết nối'));
  detailBtns[0].props.onClick();
  tree = await h.settle();
  resolveDetailA({ ...connA });
  tree = await h.settle();
  assert.ok(collectText(tree).includes('https://alpha.example/'));
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret')).length, 1);

  // Open confirmation dialog on A, then switch to B -> A's detail and confirm dialog clear immediately
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Xác nhận đổi secret kết nối WooCommerce'));

  detailBtns[1].props.onClick();
  tree = await h.settle();
  assert.equal(collectText(tree).includes('Xác nhận đổi secret kết nối WooCommerce'), false);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret')).length, 0);
  assert.ok(collectText(tree).includes('Đang tải chi tiết kết nối'));

  // Late A detail response must NOT overwrite B's loading/detail
  resolveDetailA({ ...connA, label: 'Late Alpha' });
  tree = await h.settle();
  assert.equal(collectText(tree).includes('Late Alpha'), false);

  // Now B detail resolves
  resolveDetailB({ ...connB });
  tree = await h.settle();
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret')).length, 1);

  // 2. Start rotate on A, switch to B while rotate A is in flight, and also try creating at the same time (cross-lock!)
  detailBtns[0].props.onClick();
  tree = await h.settle();
  resolveDetailA({ ...connA });
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret'))[0].props.onClick();
  tree = await h.settle();
  const confirmRotateBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận đổi secret'))[0];
  const rotatePromise = confirmRotateBtn.props.onClick();
  tree = await h.settle();

  // Attempt concurrent create while rotate is in flight -> blocked by cross-lock!
  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'wc-conn-label')[0].props.onChange({ target: { value: 'Shop Gamma' } });
  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'wc-conn-source-url')[0].props.onChange({ target: { value: 'https://gamma.example/' } });
  tree = await h.settle();
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  assert.equal(rotateCalls, 1);
  assert.equal(createCalls, 0, 'Cross-mutation lock must block concurrent create while rotate is in flight');

  // Switch to B while rotate A is still in flight
  detailBtns[1].props.onClick();
  tree = await h.settle();
  resolveDetailB({ ...connB });
  tree = await h.settle();

  // Rotate A resolves -> B detail stays intact, and rotated handover preserves Shop Alpha (A), not B!
  resolveRotateA({
    connection: { ...connA, version: 2, state: 'AWAITING_SETUP' },
    secret: 'alpha-rotated-secret-999',
  });
  await rotatePromise;
  tree = await h.settle();
  const txtAfterRotate = collectText(tree);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đổi secret')).length, 1, 'Detail B must remain shown');
  assert.ok(txtAfterRotate.includes('alpha-rotated-secret-999'), 'Rotated secret must be preserved');
  assert.ok(txtAfterRotate.replace(/\s+/g, '').includes('ShopAlpha(https://alpha.example/)'), 'Handover must attribute secret to Shop Alpha, never Shop Beta');

  // 3. Cross-lock reverse: start create, attempt status toggle while create is in flight -> blocked!
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  assert.equal(createCalls, 1);
  tree = await h.settle();
  const disableBtnWhileCreating = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối'))[0];
  assert.equal(disableBtnWhileCreating.props.disabled, true, 'Detail mutations must be disabled while create is in flight');
  resolveCreate({ connection: makeConn({ id: '77777777-7777-4777-8777-777777777777', label: 'Shop Gamma', sourceUrl: 'https://gamma.example/' }), secret: 'gamma-secret' });
  tree = await h.settle();
  assert.ok(collectText(tree).includes('gamma-secret'));

  // 4. 409 reload failure: status returns 409 -> reload GET fails -> must NOT say "Đã tải lại thông tin mới nhất" and detail stays null
  rejectDetailBFail = true;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối'))[0].props.onClick();
  tree = await h.settle();
  const confirmDisableBtns = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tắt kết nối');
  await confirmDisableBtns[confirmDisableBtns.length - 1].props.onClick();
  tree = await h.settle();
  assert.equal(statusCalls, 1);
  const txt409Fail = collectText(tree);
  assert.equal(txt409Fail.includes('Đã tải lại thông tin mới nhất'), false, 'Must not claim reload succeeded when 409 GET failed');
  assert.ok(txt409Fail.includes('không thể tải lại dữ liệu mới nhất'));
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt kết nối')).length, 0, 'Must not leave stale detail buttons active after 409 reload failure');

  h.cleanupAll();
});

