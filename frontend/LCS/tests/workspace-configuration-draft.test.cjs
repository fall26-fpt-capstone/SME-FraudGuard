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

const WS_A = '11111111-1111-4111-8111-111111111111';
const WS_B = '22222222-2222-4222-8222-222222222222';

const SAMPLE_DRAFT = {
  workspaceId: WS_A,
  version: 2,
  specificationVersion: 1,
  updatedAt: '2026-12-07T05:00:00Z',
  definition: {
    fields: [
      {
        name: 'amount',
        type: 'NUMBER',
        required: true,
        sensitive: false,
        description: 'Order amount',
      },
      {
        name: 'recipient_mismatch',
        type: 'BOOLEAN',
        required: false,
        sensitive: true,
        description: 'Billing vs shipping city mismatch',
      },
    ],
    // Deliberately reversed order compared to fields[] to verify key-based matching
    jsonMapping: [
      {
        target: 'recipient_mismatch',
        source: '/billing/city',
        otherSource: '/shipping/city',
        transform: 'DIFFERENT_TEXT',
      },
      {
        target: 'amount',
        source: '/total',
        transform: 'DECIMAL',
      },
    ],
    csvMapping: [
      {
        target: 'recipient_mismatch',
        source: 'Billing city',
        otherSource: 'Shipping city',
        transform: 'DIFFERENT_TEXT',
      },
      {
        target: 'amount',
        source: 'Total',
        transform: 'DECIMAL',
      },
    ],
    rules: [
      {
        id: 'high-value-mismatch',
        name: 'High value city mismatch',
        description: 'Flag large orders with mismatched cities',
        enabled: true,
        logic: 'AND',
        conditions: [
          { field: 'amount', operator: 'GTE', value: 5000000 },
          { field: 'recipient_mismatch', operator: 'EQ', value: true },
        ],
      },
    ],
  },
};

test('configuration draft bridge & classifier follow BE GET /draft contract and distinguish 404 causes', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  assert.equal(svc.classifyWorkspaceConfigurationDraftNotFound('Configuration draft not found'), 'DRAFT_NOT_FOUND');
  assert.equal(svc.classifyWorkspaceConfigurationDraftNotFound('Workspace not found'), 'WORKSPACE_NOT_FOUND');
  assert.equal(svc.classifyWorkspaceConfigurationDraftNotFound(undefined), 'AMBIGUOUS');

  const okRes = await svc.handleWorkspaceConfigurationDraftBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/draft`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
    }),
    env,
    fetchImpl: async (url) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/draft`);
      return new Response(JSON.stringify(SAMPLE_DRAFT), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(okRes.status, 200);
  assert.equal(okRes.body.version, 2);
  assert.equal(okRes.body.definition.rules[0].id, 'high-value-mismatch');

  const notFoundRes = await svc.handleWorkspaceConfigurationDraftBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/draft`,
    headers: new Headers({
      cookie: 'fg_access_token=jwt-token-1',
      host: 'localhost:3000',
    }),
    env,
    fetchImpl: async () =>
      new Response(JSON.stringify({ message: 'Configuration draft not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      }),
  });
  assert.equal(notFoundRes.status, 404);
  assert.equal(notFoundRes.body.detail, 'Configuration draft not found');
});

test('WorkspaceConfigurationDraftPanel renders key-matched mappings, rules, empty/404/403/503 states, and workspace switch isolation', async () => {
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effects = [];
  let effectPrevDeps = [];
  let effectIdx = 0;

  const reactMock = {
    ...React,
    useState(init) {
      const i = stateIdx++;
      if (!(i in states)) states[i] = typeof init === 'function' ? init() : init;
      return [
        states[i],
        (val) => {
          states[i] = typeof val === 'function' ? val(states[i]) : val;
        },
      ];
    },
    useRef(init) {
      const i = refIdx++;
      if (!(i in refs)) refs[i] = { current: init };
      return refs[i];
    },
    useCallback(fn) {
      return fn;
    },
    useMemo(fn, deps) {
      void deps;
      return fn();
    },
    useEffect(fn, deps) {
      const i = effectIdx++;
      const prev = effectPrevDeps[i];
      const changed = !prev || !deps || deps.length !== prev.length || deps.some((d, idx) => !Object.is(d, prev[idx]));
      if (changed) {
        effectPrevDeps[i] = deps;
        effects.push(fn);
      }
    },
  };

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationDraftPanel.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let currentWs = WS_A;
  let mode = 'ready';
  let slowResolveA;

  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const loadDraft = async (wsId) => {
    if (wsId === WS_A && mode === 'slow_a') {
      return new Promise((resolve) => {
        slowResolveA = resolve;
      });
    }
    if (mode === 'empty') {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'Configuration draft not found');
    }
    if (mode === 'ws_not_found') {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'Workspace not found');
    }
    if (mode === 'forbidden') {
      throw new WorkspaceServiceError('FORBIDDEN', 403, 'Access denied');
    }
    if (mode === 'network_error') {
      throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
    }
    return wsId === WS_A
      ? SAMPLE_DRAFT
      : {
          ...SAMPLE_DRAFT,
          workspaceId: WS_B,
          version: 9,
          definition: {
            fields: [
              { name: 'wsb_field', type: 'STRING', required: true, sensitive: false, description: null },
            ],
            jsonMapping: [{ target: 'wsb_field', source: '/wsb', transform: 'TRIM', otherSource: null }],
            csvMapping: [{ target: 'wsb_field', source: 'WSB', transform: 'TRIM', otherSource: null }],
            rules: [],
          },
        };
  };

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    return mod.WorkspaceConfigurationDraftPanel({
      workspaceId: currentWs,
      onSessionExpired,
      onUnauthenticated,
      loadDraft,
    });
  }

  async function settle() {
    let tree = rerender();
    for (let i = 0; i < 6; i += 1) {
      while (effects.length > 0) {
        const queued = effects.splice(0);
        for (const fn of queued) fn();
      }
      await new Promise((r) => setImmediate(r));
      tree = rerender();
    }
    return tree;
  }

  // 0) Loading state must NOT show "Bản nháp", version, or draft description
  let tree = rerender();
  while (effects.length > 0) {
    const queued = effects.splice(0);
    for (const fn of queued) fn();
  }
  tree = rerender();
  let txt = collectText(tree);
  assert.match(txt, /Đang tải bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);
  assert.doesNotMatch(txt, /Xem cấu trúc trường dữ liệu/);

  // 1) Ready draft: matches reversed mappings by field name key, shows rules, and has no write/test/publish buttons
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /Bản nháp/);
  assert.match(txt, /Xem cấu trúc trường dữ liệu/);
  assert.match(txt, /v\s*2/);
  assert.doesNotMatch(txt, /Đang áp dụng/);

  const rows = findNodes(tree, (n) => n.type === 'tr').slice(1);
  assert.equal(rows.length, 2);
  const amountRowText = collectText(rows[0]);
  assert.match(amountRowText, /amount/);
  assert.match(amountRowText, /\/total/);
  assert.match(amountRowText, /Total/);
  assert.match(amountRowText, /DECIMAL/);
  assert.doesNotMatch(amountRowText, /\/billing\/city/);

  const mismatchRowText = collectText(rows[1]);
  assert.match(mismatchRowText, /recipient_mismatch/);
  assert.match(mismatchRowText, /\/billing\/city \/ \/shipping\/city/);
  assert.match(mismatchRowText, /Billing city \/ Shipping city/);
  assert.match(mismatchRowText, /DIFFERENT_TEXT/);

  assert.match(txt, /High value city mismatch/);
  assert.match(txt, /high-value-mismatch/);
  assert.match(txt, /Đang bật/);
  assert.match(txt, /GTE/);
  assert.match(txt, /5000000/);

  const buttons = findNodes(tree, (n) => n.type === 'button').map((b) => collectText(b).trim());
  assert.deepEqual(buttons, ['Làm mới']);

  // 2) Missing draft (404 Configuration draft not found) must hide "Bản nháp" and description
  mode = 'empty';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /Doanh nghiệp chưa có bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);
  assert.doesNotMatch(txt, /Xem cấu trúc trường dữ liệu/);

  // 3) Workspace not found (404 Workspace not found) must NOT say "Doanh nghiệp chưa có bản nháp cấu hình" or show "Bản nháp"
  mode = 'ws_not_found';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.doesNotMatch(txt, /Doanh nghiệp chưa có bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);
  assert.match(txt, /Không tìm thấy doanh nghiệp/);

  // 4) Forbidden (403)
  mode = 'forbidden';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /không có quyền xem bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);

  // 5) Connection error (503) + Retry
  mode = 'network_error';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /Không tải được bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);
  const retryBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Thử lại')[0];
  mode = 'ready';
  retryBtn.props.onClick();
  tree = await settle();
  assert.match(collectText(tree), /High value city mismatch/);

  // 6) Fast switch A (with draft) -> B (without draft): A's "Bản nháp", version, and data disappear, and slow A response is ignored
  mode = 'slow_a';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = rerender();
  while (effects.length > 0) {
    const queued = effects.splice(0);
    for (const fn of queued) fn();
  }
  currentWs = WS_B;
  mode = 'empty';
  tree = await settle();
  slowResolveA(SAMPLE_DRAFT);
  await new Promise((r) => setImmediate(r));
  tree = rerender();
  txt = collectText(tree);
  assert.match(txt, /Doanh nghiệp chưa có bản nháp cấu hình/);
  assert.doesNotMatch(txt, /Bản nháp/);
  assert.doesNotMatch(txt, /v\s*2/);
  assert.doesNotMatch(txt, /High value city mismatch/);
});
