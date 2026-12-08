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
const TEST_1 = '33333333-3333-4333-8333-333333333333';
const STAFF_1 = '44444444-4444-4444-8444-444444444444';

const RECEIPT_1 = {
  id: TEST_1,
  workspaceId: WS_A,
  draftVersion: 0,
  specificationVersion: 1,
  channel: 'JSON',
  evaluatorVersion: 'flat-rules-v1',
  total: 2,
  errors: 0,
  abnormal: 1,
  labeled: 2,
  mismatches: 0,
  passed: true,
  executedBy: STAFF_1,
  createdAt: '2026-12-07T08:00:00Z',
};

test('configuration preview, test, history, and receipt bridges preserve exact JSON decimals and enforce BE contract', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const env = { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' };

  // 1) Exact decimal preservation in buildConfigurationSamplesRequestBody + proxy
  const exactLiteral = '12345678901234567890.12345678';
  const built = svc.buildConfigurationSamplesRequestBody({
    version: 0,
    channel: 'JSON',
    rowsJson: `[{"total": ${exactLiteral}}, {"total": 900000.00}]`,
    expected: ['NORMAL', 'ABNORMAL'],
  });
  assert.equal(built.ok, true);
  assert.ok(built.body.includes(exactLiteral));
  assert.ok(built.body.includes('900000.00'));

  let forwardedPreviewBody = '';
  const previewRes = await svc.handleWorkspaceConfigurationSamplesBridgeRequest(
    {
      method: 'POST',
      workspaceId: WS_A,
      requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/preview`,
      headers: new Headers({
        cookie: 'fg_access_token=jwt-token-1',
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'x-fraudguard-csrf': '1',
      }),
      readBodyText: async () => built.body,
      env,
      fetchImpl: async (url, init) => {
        assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/preview`);
        forwardedPreviewBody = init.body;
        return new Response(
          JSON.stringify({
            channel: 'JSON',
            rows: [
              { row: 1, outcome: 'VALID', normalized: { amount: 100, contact: '[REDACTED]' }, rules: [], error: null },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        );
      },
    },
    'preview',
  );
  assert.equal(previewRes.status, 200);
  assert.ok(forwardedPreviewBody.includes(exactLiteral));
  assert.ok(forwardedPreviewBody.includes('900000.00'));

  // 2) POST /tests
  const testRes = await svc.handleWorkspaceConfigurationSamplesBridgeRequest(
    {
      method: 'POST',
      workspaceId: WS_A,
      requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/tests`,
      headers: new Headers({
        cookie: 'fg_access_token=jwt-token-1',
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
        'content-type': 'application/json',
        'x-fraudguard-csrf': '1',
      }),
      readBodyText: async () => JSON.stringify({ version: 0, channel: 'CSV', csv: 'Total\n100\n900000' }),
      env,
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            receipt: RECEIPT_1,
            rows: [
              {
                row: 1,
                outcome: 'NORMAL',
                normalized: { amount: 100 },
                rules: [{ ruleId: 'large', name: 'Large', matched: false, conditions: [{ field: 'amount', operator: 'GTE', matched: false }] }],
                error: null,
              },
              {
                row: 2,
                outcome: 'ABNORMAL',
                normalized: { amount: 900000 },
                rules: [{ ruleId: 'large', name: 'Large', matched: true, conditions: [{ field: 'amount', operator: 'GTE', matched: true }] }],
                error: null,
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ),
    },
    'tests',
  );
  assert.equal(testRes.status, 200);
  assert.equal(testRes.body.receipt.passed, true);

  // 3) GET /tests paginated list
  const listRes = await svc.handleWorkspaceConfigurationTestsListBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/tests?page=0&size=20`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-token-1', host: 'localhost:3000' }),
    env,
    fetchImpl: async (url) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/tests?page=0&size=20`);
      return new Response(
        JSON.stringify({ items: [RECEIPT_1], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.totalElements, 1);

  // 4) GET /tests/{testId}
  const receiptRes = await svc.handleWorkspaceConfigurationReceiptBridgeRequest({
    method: 'GET',
    workspaceId: WS_A,
    testId: TEST_1,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A}/configuration/tests/${TEST_1}`,
    headers: new Headers({ cookie: 'fg_access_token=jwt-token-1', host: 'localhost:3000' }),
    env,
    fetchImpl: async (url) => {
      assert.equal(url, `http://127.0.0.1:8080/api/v1/workspaces/${WS_A}/configuration/tests/${TEST_1}`);
      return new Response(JSON.stringify(RECEIPT_1), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(receiptRes.status, 200);
  assert.equal(receiptRes.body.id, TEST_1);
});

test('WorkspaceConfigurationSampleTestSection handles preview without history growth, test execution, double-click guard, 409 conflict, receipt detail, read-only role, and workspace switch', async () => {
  const states = [];
  const refs = [];
  let stateIdx = 0;
  let refIdx = 0;
  let effects = [];
  let effectPrevDeps = [];
  let effectIdx = 0;
  let cbCache = [];
  let cbIdx = 0;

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
    useCallback(fn, deps) {
      const i = cbIdx++;
      const prev = cbCache[i];
      if (!prev || !deps || deps.length !== prev.deps.length || deps.some((d, idx) => !Object.is(d, prev.deps[idx]))) {
        cbCache[i] = { fn, deps };
      }
      return cbCache[i].fn;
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

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceConfigurationSampleTestSection.tsx', {
    react: reactMock,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
    './DetailAction': {
      DetailAction: (props) =>
        React.createElement('button', { type: 'button', onClick: props.onClick, 'aria-label': props.ariaLabel }, props.label),
    },
  });
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');

  let currentWs = WS_A;
  let canRunTests = false;
  let isEditingDraft = false;
  let historyCalls = 0;
  let testCalls = 0;
  let testMode = 'ok';
  let slowHistoryResolveA;
  let delayHistoryA = false;
  let receiptsWsA = [];
  let reloadDraftCount = 0;

  const previewSamples = async (_wsId, payload) => ({
    channel: payload.channel,
    rows: [
      { row: 1, outcome: 'VALID', normalized: { amount: 100, contact: '[REDACTED]' }, rules: [], error: null },
      { row: 2, outcome: 'INVALID', normalized: {}, rules: [], error: 'Mapping /total -> amount: Expected decimal' },
    ],
  });
  const runTests = async (_wsId, payload) => {
    testCalls += 1;
    if (testMode === 'conflict') {
      throw new WorkspaceServiceError('CONFLICT', 409, 'Draft changed; reload before continuing');
    }
    const created = { ...RECEIPT_1, channel: payload.channel };
    receiptsWsA = [created];
    return {
      receipt: created,
      rows: [
        {
          row: 1,
          outcome: 'NORMAL',
          normalized: { amount: 100, contact: '[REDACTED]' },
          rules: [{ ruleId: 'large', name: 'Large payment', matched: false, conditions: [{ field: 'amount', operator: 'GTE', matched: false }] }],
          error: null,
        },
        {
          row: 2,
          outcome: 'ABNORMAL',
          normalized: { amount: 900000, contact: '[REDACTED]' },
          rules: [{ ruleId: 'large', name: 'Large payment', matched: true, conditions: [{ field: 'amount', operator: 'GTE', matched: true }] }],
          error: null,
        },
      ],
    };
  };
  const historyRequests = [];
  const loadHistory = async (wsId, query = {}) => {
    historyCalls += 1;
    historyRequests.push({ wsId, page: query.page ?? 0, size: query.size });
    if (wsId === WS_A && delayHistoryA) {
      return new Promise((resolve) => {
        slowHistoryResolveA = resolve;
      });
    }
    const items = wsId === WS_A ? receiptsWsA : [];
    const reqPage = query.page ?? 0;
    const reqSize = query.size ?? 10;
    return { items, page: reqPage, size: reqSize, totalElements: items.length, totalPages: items.length ? 1 : 0 };
  };
  const loadReceipt = async () => RECEIPT_1;

  const onReloadDraft = () => { reloadDraftCount += 1; };
  const onSessionExpired = () => {};
  const onUnauthenticated = () => {};
  const onSelectedTestIdChange = () => {};

  function rerender() {
    effects = [];
    stateIdx = 0;
    refIdx = 0;
    effectIdx = 0;
    cbIdx = 0;
    return mod.WorkspaceConfigurationSampleTestSection({
      workspaceId: currentWs,
      draftVersion: 0,
      isEditingDraft,
      canRunTests,
      onReloadDraft,
      onSessionExpired,
      onUnauthenticated,
      previewSamples,
      runTests,
      loadHistory,
      loadReceipt,
      initialTestId: null,
      onSelectedTestIdChange,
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

  // 1) Read-only role: NO Preview / Run buttons, shows empty history
  let tree = await settle();
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xem trước dữ liệu')).length, 0);
  assert.match(collectText(tree), /Chưa có lần chạy thử cấu hình nào/);

  // 2) Staff editing draft: blocks preview/test until saved
  canRunTests = true;
  isEditingDraft = true;
  tree = await settle();
  assert.match(collectText(tree), /Bạn đang chỉnh sửa bản nháp/);

  // 3) Staff ready: Preview shows row error + [REDACTED] WITHOUT increasing historyCalls
  isEditingDraft = false;
  tree = await settle();
  const initialHistoryCalls = historyCalls;
  const textarea = findNodes(tree, (n) => n.type === 'textarea')[0];
  textarea.props.onChange({ target: { value: '[{"total":100},{"total":900000}]' } });
  findNodes(tree, (n) => n.type === 'input')[0].props.onChange({ target: { value: 'NORMAL, ABNORMAL' } });
  tree = await settle();

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xem trước dữ liệu'))[0].props.onClick();
  tree = await settle();
  let txt = collectText(tree);
  assert.match(txt, /\[REDACTED\]/);
  assert.match(txt, /Expected decimal/);
  assert.equal(historyCalls, initialHistoryCalls);

  // 4) Run test: double-click triggers once, shows receipt.passed + rules, refreshes history with size=10 and STT
  const runBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chạy thử quy tắc'))[0];
  runBtn.props.onClick();
  runBtn.props.onClick();
  tree = await settle();
  assert.equal(testCalls, 1);
  txt = collectText(tree);
  assert.match(txt, /Đạt/);
  assert.match(txt, /Large payment/);
  assert.ok(historyCalls > initialHistoryCalls);
  assert.ok(historyRequests.length > 0 && historyRequests.every((r) => r.size === 10));
  const tables = findNodes(tree, (n) => n.type === 'table');
  const historyTable = tables[tables.length - 1];
  const historyHeaders = findNodes(historyTable, (n) => n.type === 'th').map((th) => collectText(th));
  assert.equal(historyHeaders[0], 'STT');
  const historyRows = findNodes(historyTable, (n) => n.type === 'tr' && n.key === RECEIPT_1.id);
  assert.equal(historyRows.length, 1);
  assert.equal(collectText(findNodes(historyRows[0], (n) => n.type === 'td')[0]).trim(), '1');

  // 5) Open Receipt detail via DetailAction ("Chi tiết")
  findNodes(tree, (n) => (n.type === 'button' && collectText(n).includes('Chi tiết')) || (n.props && typeof n.props.ariaLabel === 'string' && n.props.ariaLabel.includes('biên nhận')))[0].props.onClick();
  tree = await settle();
  txt = collectText(tree);
  assert.match(txt, /Chi tiết biên nhận chạy thử/);
  assert.match(txt, /flat-rules-v1/);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Quay lại lịch sử'))[0].props.onClick();
  tree = await settle();

  // 6) 409 Conflict preserves sample input, shows Reload button, never auto-retries
  testMode = 'conflict';
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Chạy thử quy tắc'))[0].props.onClick();
  tree = await settle();
  assert.equal(testCalls, 2);
  assert.match(collectText(tree), /Draft changed; reload before continuing/);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, '[{"total":100},{"total":900000}]');
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải bản mới nhất'))[0].props.onClick();
  assert.equal(reloadDraftCount, 1);

  // 7) Switch workspace A -> B clears inputs and ignores delayed A history response
  delayHistoryA = true;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Làm mới'))[0].props.onClick();
  tree = rerender();
  while (effects.length > 0) {
    const queued = effects.splice(0);
    for (const fn of queued) fn();
  }
  currentWs = WS_B;
  tree = await settle();
  slowHistoryResolveA({ items: [RECEIPT_1], page: 0, size: 20, totalElements: 1, totalPages: 1 });
  await new Promise((r) => setImmediate(r));
  tree = rerender();
  txt = collectText(tree);
  assert.match(txt, /Chưa có lần chạy thử cấu hình nào/);
  assert.equal(findNodes(tree, (n) => n.type === 'textarea')[0].props.value, '');
});
