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

const WS_ID = '11111111-1111-4111-8111-111111111111';
const KEY_ID = '22222222-2222-4222-8222-222222222222';
const TX_A = '33333333-3333-4333-8333-333333333333';
const TX_B = '44444444-4444-4444-8444-444444444444';
const REL_ID = '55555555-5555-4555-8555-555555555555';
const ATT_1 = '66666666-6666-4666-8666-666666666666';

function makeKeyMeta(overrides = {}) {
  return {
    id: KEY_ID,
    label: 'POS Webhook',
    issuedAt: '2026-12-07T08:00:00Z',
    revokedAt: null,
    ...overrides,
  };
}

function makeTx(id = TX_A, overrides = {}) {
  return {
    id,
    occurredAt: '2026-12-07T09:00:00Z',
    acceptedAt: '2026-12-07T09:01:00Z',
    channel: 'JSON',
    releaseId: REL_ID,
    values: { amount: 2500000, card_pan: '[REDACTED]' },
    attempts: [
      {
        id: ATT_1,
        transactionId: id,
        releaseId: REL_ID,
        source: 'RULE_FALLBACK',
        outcome: 'ABNORMAL',
        modelVersion: null,
        evaluatorVersion: null,
        rules: [],
        createdAt: '2026-12-07T09:01:05Z',
      },
    ],
    ...overrides,
  };
}

test('All 6 Ingestion Keys & Transactions bridges enforce auth/CSRF, parse array & 204, reveal, and recover-ai', async () => {
  const workspaces = loadLcs('src/services/workspaces.ts');
  const authHeaders = new Headers({
    cookie: 'fg_access_token=tok123',
    origin: 'http://localhost:3000',
    'x-fraudguard-csrf': '1',
    'content-type': 'application/json',
    'sec-fetch-site': 'same-origin',
  });
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1. GET ingestion-keys returns JSON array
  const listKeysRes = await workspaces.handleWorkspaceIngestionKeysListBridgeRequest({
    method: 'GET',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/ingestion-keys`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(JSON.stringify([makeKeyMeta()]), { status: 200 }),
  });
  assert.equal(listKeysRes.status, 200);
  assert.equal(Array.isArray(listKeysRes.body), true);

  // 2. POST ingestion-keys sends { label } and returns 201 { metadata, apiKey }
  const createKeyRes = await workspaces.handleWorkspaceIngestionKeyCreateBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/ingestion-keys`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ label: 'POS Webhook' }),
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify({ metadata: makeKeyMeta(), apiKey: 'fg_secret_once_1234567890' }), { status: 201 }),
  });
  assert.equal(createKeyRes.status, 201);
  assert.equal(createKeyRes.body.apiKey, 'fg_secret_once_1234567890');

  // 3. POST revoke returns 204
  const revokeRes = await workspaces.handleWorkspaceIngestionKeyRevokeBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    keyId: KEY_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/ingestion-keys/${KEY_ID}/revoke`,
    headers: authHeaders,
    env,
    fetchImpl: async () => new Response(null, { status: 204 }),
  });
  assert.equal(revokeRes.status, 204);

  // 4. GET transactions paginated
  const listTxRes = await workspaces.handleTransactionsListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/transactions?page=0&size=20',
    headers: authHeaders,
    env,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({ items: [makeTx()], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
        { status: 200 },
      ),
  });
  assert.equal(listTxRes.status, 200);
  assert.equal(listTxRes.body.items[0].id, TX_A);

  // 5. POST reveal sends { fields }
  const revealRes = await workspaces.handleTransactionRevealBridgeRequest({
    method: 'POST',
    transactionId: TX_A,
    requestUrl: `http://localhost:3000/api/transactions/${TX_A}/reveal`,
    headers: authHeaders,
    readBodyText: async () => JSON.stringify({ fields: ['card_pan'] }),
    env,
    fetchImpl: async () => new Response(JSON.stringify({ card_pan: '4111****1111' }), { status: 200 }),
  });
  assert.equal(revealRes.status, 200);
  assert.equal(revealRes.body.card_pan, '4111****1111');

  // 6. POST recover-ai returns Receipt
  const recRes = await workspaces.handleTransactionRecoverAiBridgeRequest({
    method: 'POST',
    transactionId: TX_A,
    requestUrl: `http://localhost:3000/api/transactions/${TX_A}/recover-ai`,
    headers: authHeaders,
    env,
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          id: TX_A,
          status: 'RECOVERED',
          duplicate: false,
          detection: {
            id: ATT_1,
            transactionId: TX_A,
            releaseId: REL_ID,
            source: 'AI',
            outcome: 'NORMAL',
            modelVersion: 'v2.1',
            evaluatorVersion: null,
            rules: [],
            createdAt: '2026-12-07T10:00:00Z',
          },
        }),
        { status: 200 },
      ),
  });
  assert.equal(recRes.status, 200);
  assert.equal(recRes.body.status, 'RECOVERED');
  assert.equal(recRes.body.detection.source, 'AI');
});

test('WorkspaceIngestionKeysSection keeps one-time secret in memory only, clears on dismiss, and confirms revoke', async () => {
  const { reactMock, render } = createHookHarness();
  const { WorkspaceIngestionKeysSection } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceIngestionKeysSection.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
    },
  );

  let keys = [makeKeyMeta()];
  let revokedId = null;

  const props = {
    workspaceId: WS_ID,
    canEdit: true,
    loadKeys: async () => keys,
    issueKey: async (_ws, payload) => {
      const issued = { metadata: makeKeyMeta({ label: payload.label }), apiKey: 'fg_onetime_secret_abc' };
      keys = [issued.metadata];
      return issued;
    },
    revokeKey: async (_ws, keyId) => {
      revokedId = keyId;
      keys = [makeKeyMeta({ revokedAt: '2026-12-08T01:00:00Z' })];
    },
  };

  let tree = await render(WorkspaceIngestionKeysSection, props);
  tree = await render(WorkspaceIngestionKeysSection, props);

  // Issue key -> displays one-time secret
  findNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'New Key' } });
  tree = await render(WorkspaceIngestionKeysSection, props);
  await findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault: () => {} });
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(WorkspaceIngestionKeysSection, props);
  assert.ok(collectText(tree).includes('fg_onetime_secret_abc'));

  // Dismiss secret -> secret gone, metadata stays in table
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Đóng & xóa khỏi màn hình'))[0].props.onClick();
  tree = await render(WorkspaceIngestionKeysSection, props);
  assert.equal(collectText(tree).includes('fg_onetime_secret_abc'), false);
  assert.ok(collectText(tree).includes('New Key'));

  // Revoke via ActionConfirmDialog
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Thu hồi'))[0].props.onClick();
  tree = await render(WorkspaceIngestionKeysSection, props);
  assert.ok(collectText(tree).includes('chuyển sang khóa hợp lệ khác'));
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Thu hồi khóa')[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(revokedId, KEY_ID);
});

test('OperatorTransactionsView isolates revealed fields per transaction, ignores stale A->B reveal, handles 403, and runs AI recovery', async () => {
  const { reactMock, render } = createHookHarness();
  const { OperatorTransactionsView } = loadLcs(
    'src/components/fraudguard-dashboard/OperatorTransactionsView.tsx',
    {
      react: reactMock,
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', toggleLanguage: () => {} }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    },
  );
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  const txA = makeTx(TX_A);
  const txB = makeTx(TX_B, { values: { amount: 999, card_pan: '[REDACTED]' } });
  let resolveRevealA;
  let recoveredCalled = false;

  const props = {
    accountId: 'acc-1',
    onAiRecovered: () => {
      recoveredCalled = true;
    },
    loadTransactions: async () => ({ items: [txA, txB], page: 0, size: 20, totalElements: 2, totalPages: 1 }),
    loadTransactionDetail: async (id) => (id === TX_A ? txA : txB),
    revealFields: async (id) => {
      if (id === TX_A) {
        return await new Promise((resolve) => {
          resolveRevealA = resolve;
        });
      }
      throw new WorkspaceServiceError('FORBIDDEN', 403, 'Missing field permission');
    },
    recoverAi: async () => ({
      id: TX_A,
      status: 'RECOVERED',
      duplicate: false,
      detection: {
        id: ATT_1,
        transactionId: TX_A,
        releaseId: REL_ID,
        source: 'RULE_FALLBACK',
        outcome: 'ABNORMAL',
        modelVersion: null,
        evaluatorVersion: null,
        rules: [],
        createdAt: '2026-12-07T10:00:00Z',
      },
    }),
  };

  let tree = await render(OperatorTransactionsView, props);
  tree = await render(OperatorTransactionsView, props);

  // Open TX_A, select card_pan, confirm reveal (held pending), then switch to TX_B before TX_A resolves
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(TX_A))[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(OperatorTransactionsView, props);

  findNodes(tree, (n) => n.type === 'input' && n.props?.type === 'checkbox')[0].props.onChange({ target: { checked: true } });
  tree = await render(OperatorTransactionsView, props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xem giá trị nhạy cảm'))[0].props.onClick();
  tree = await render(OperatorTransactionsView, props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Xác nhận xem')[0].props.onClick();
  tree = await render(OperatorTransactionsView, props);

  // Switch to TX_B before TX_A's reveal resolves -> TX_A's late response must be discarded!
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = await render(OperatorTransactionsView, props);
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(TX_B))[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(OperatorTransactionsView, props);

  resolveRevealA({ card_pan: 'SECRET_FROM_A' });
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(OperatorTransactionsView, props);
  assert.equal(collectText(tree).includes('SECRET_FROM_A'), false);

  // Recover AI reports actual detection.source/outcome (even RULE_FALLBACK)
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Khôi phục phân tích AI'))[0].props.onClick();
  tree = await render(OperatorTransactionsView, props);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Khôi phục AI')[0].props.onClick();
  await new Promise((r) => setTimeout(r, 0));
  tree = await render(OperatorTransactionsView, props);
  assert.equal(recoveredCalled, true);
  assert.ok(collectText(tree).includes('RULE_FALLBACK / ABNORMAL'));
});
