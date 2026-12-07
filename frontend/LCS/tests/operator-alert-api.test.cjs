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

function createHarness(Component) {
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
      if (!(idx in states)) {
        states[idx] = typeof init === 'function' ? init() : init;
      }
      const setState = (next) => {
        states[idx] = typeof next === 'function' ? next(states[idx]) : next;
      };
      return [states[idx], setState];
    },
    useRef(init) {
      const idx = refCursor++;
      if (!(idx in refs)) {
        refs[idx] = { current: init };
      }
      return refs[idx];
    },
    useCallback(fn, deps) {
      const idx = refCursor++;
      if (!(idx in refs) || !deps || !refs[idx].deps || deps.some((d, i) => !Object.is(d, refs[idx].deps[i]))) {
        refs[idx] = { fn, deps };
      }
      return refs[idx].fn;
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
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        const cleanup = fn();
        effects[idx] = { deps, cleanup };
      }
    },
  };

  function expand(node) {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
      return node;
    }
    if (Array.isArray(node)) return node.map(expand);
    if (typeof node.type === 'function') {
      return expand(node.type(node.props));
    }
    if (node.props && node.props.children !== undefined) {
      return {
        ...node,
        props: {
          ...node.props,
          children: expand(node.props.children),
        },
      };
    }
    return node;
  }

  function render(props = currentProps) {
    currentProps = props;
    stateCursor = 0;
    refCursor = 0;
    effectCursor = 0;
    const raw = Component(props);
    tree = expand(raw);
    return tree;
  }

  async function settle(props = currentProps) {
    await new Promise((r) => setTimeout(r, 0));
    render(props);
    await new Promise((r) => setTimeout(r, 0));
    return render(props);
  }

  function cleanupAll() {
    for (const entry of effects) {
      if (entry && typeof entry.cleanup === 'function') entry.cleanup();
    }
  }

  return { mockReact, render, settle, cleanupAll };
}

const ALERT_A = '11111111-1111-4111-8111-111111111111';
const ALERT_B = '22222222-2222-4222-8222-222222222222';
const TX_A = '33333333-3333-4333-8333-333333333333';
const ATTEMPT_A = '44444444-4444-4444-8444-444444444444';
const RELEASE_ID = '55555555-5555-4555-8555-555555555555';
const ACTOR_ID = '66666666-6666-4666-8666-666666666666';
const EVENT_ID = '77777777-7777-4777-8777-777777777777';

function makeAlert(overrides = {}) {
  return {
    id: ALERT_A,
    transactionId: TX_A,
    attemptId: ATTEMPT_A,
    source: 'RULE',
    rules: [
      {
        id: 'high-value',
        name: 'High value transfer',
        description: 'Large amount check',
        conditions: [
          { field: 'amount', operator: 'GTE', expected: 800000, matched: true },
          { field: 'contact', operator: 'EQ', expected: '[REDACTED]', matched: false },
        ],
      },
    ],
    createdAt: '2026-12-07T10:00:00Z',
    version: 0,
    flagged: false,
    ...overrides,
  };
}

function makeTx(overrides = {}) {
  return {
    id: TX_A,
    occurredAt: '2026-12-07T09:59:00Z',
    acceptedAt: '2026-12-07T10:00:00Z',
    channel: 'CSV',
    releaseId: RELEASE_ID,
    values: { amount: 900000, contact: '[REDACTED]' },
    attempts: [
      {
        id: ATTEMPT_A,
        transactionId: TX_A,
        releaseId: RELEASE_ID,
        source: 'RULE_FALLBACK',
        outcome: 'ABNORMAL',
        evaluatorVersion: 'flat-rules-v1',
        modelVersion: null,
        rules: [],
        createdAt: '2026-12-07T10:00:00Z',
      },
    ],
    ...overrides,
  };
}

test('5 alert & transaction API bridges enforce pagination, strict PUT review payload, and responses', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' });
  const putHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const listRes = await svc.handleWorkspaceAlertsListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/alerts?page=0&size=20',
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), 'http://127.0.0.1:8080/api/v1/alerts?page=0&size=20');
      return new Response(JSON.stringify({ items: [makeAlert()], page: 0, size: 20, totalElements: 1, totalPages: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.items.length, 1);

  const detailRes = await svc.handleWorkspaceAlertDetailBridgeRequest({
    method: 'GET',
    alertId: ALERT_A,
    requestUrl: `http://localhost:3000/api/alerts/${ALERT_A}`,
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/alerts/${ALERT_A}`);
      return new Response(JSON.stringify(makeAlert()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(detailRes.status, 200);

  const reviewRes = await svc.handleWorkspaceAlertReviewBridgeRequest({
    method: 'PUT',
    alertId: ALERT_A,
    requestUrl: `http://localhost:3000/api/alerts/${ALERT_A}/review`,
    headers: putHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, flagged: true }),
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url, init) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/alerts/${ALERT_A}/review`);
      assert.deepEqual(JSON.parse(init.body), { version: 0, flagged: true });
      return new Response(JSON.stringify(makeAlert({ version: 1, flagged: true })), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(reviewRes.status, 200);
  assert.equal(reviewRes.body.flagged, true);

  const histRes = await svc.handleWorkspaceAlertReviewHistoryBridgeRequest({
    method: 'GET',
    alertId: ALERT_A,
    requestUrl: `http://localhost:3000/api/alerts/${ALERT_A}/review-history?page=0&size=20`,
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/alerts/${ALERT_A}/review-history?page=0&size=20`);
      return new Response(JSON.stringify({ items: [{ id: EVENT_ID, actorId: ACTOR_ID, version: 1, flagged: true, occurredAt: '2026-12-07T10:05:00Z' }], page: 0, size: 20, totalElements: 1, totalPages: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(histRes.status, 200);
  assert.equal(histRes.body.items.length, 1);

  const txRes = await svc.handleWorkspaceTransactionDetailBridgeRequest({
    method: 'GET',
    transactionId: TX_A,
    requestUrl: `http://localhost:3000/api/transactions/${TX_A}`,
    headers: getHeaders,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: async (url) => {
      assert.equal(String(url), `http://127.0.0.1:8080/api/v1/transactions/${TX_A}`);
      return new Response(JSON.stringify(makeTx()), { status: 200, headers: { 'content-type': 'application/json' } });
    },
  });
  assert.equal(txRes.status, 200);
  assert.equal(txRes.body.values.contact, '[REDACTED]');
});

test('WorkspaceAlertsView handles empty alerts, masked fields, RULE_FALLBACK detail, Operator follow-up + 409 + history, and SME Admin read-only', async () => {
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  let harness;
  const { WorkspaceAlertsView } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceAlertsView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
      './ActionConfirmDialog': {
        ActionConfirmDialog: ({ open, title, prompt, cancelLabel, confirmLabel, onCancel, onConfirm }) =>
          open
            ? React.createElement(
                'div',
                { role: 'alertdialog' },
                React.createElement('h2', null, title),
                React.createElement('p', null, prompt),
                React.createElement('button', { type: 'button', onClick: onCancel }, cancelLabel),
                React.createElement('button', { type: 'button', onClick: onConfirm }, confirmLabel),
              )
            : null,
      },
    },
  );
  harness = createHarness(WorkspaceAlertsView);

  // 1) Empty state
  const emptyProps = {
    viewerRole: 'OPERATOR',
    loadAlerts: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
  };
  harness.render(emptyProps);
  let tree = await harness.settle(emptyProps);
  assert.match(collectText(tree), /Chưa có cảnh báo nào được ghi nhận/);

  // 2) Operator opens RULE alert -> sees masked [REDACTED] & RULE_FALLBACK -> Cancel 0 PUT -> Confirm 1 PUT -> 409 preserves view
  let currentAlert = makeAlert();
  let reviewCalls = 0;
  let historyItems = [];
  const opProps = {
    viewerRole: 'OPERATOR',
    loadAlerts: async () => ({
      items: [currentAlert, makeAlert({ id: ALERT_B, source: 'AI', rules: [] })],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    }),
    loadAlertDetail: async (id) => (id === ALERT_B ? makeAlert({ id: ALERT_B, source: 'AI', rules: [] }) : currentAlert),
    loadTransactionDetail: async () => makeTx(),
    loadReviewHistory: async () => ({ items: historyItems, page: 0, size: 20, totalElements: historyItems.length, totalPages: historyItems.length ? 1 : 0 }),
    submitReview: async (_id, payload) => {
      reviewCalls += 1;
      if (reviewCalls === 2) {
        throw new WorkspaceServiceError('CONFLICT', 409, 'Alert changed; reload');
      }
      currentAlert = makeAlert({ version: 1, flagged: payload.flagged });
      historyItems = [{ id: EVENT_ID, actorId: ACTOR_ID, version: 1, flagged: payload.flagged, occurredAt: '2026-12-07T10:05:00Z' }];
      return currentAlert;
    },
  };

  harness.render(opProps);
  tree = await harness.settle(opProps);
  findNodes(tree, (n) => n.props && typeof n.props['aria-label'] === 'string' && n.props['aria-label'].includes(ALERT_A))[0].props.onClick();
  tree = await harness.settle(opProps);
  const detailTxt = collectText(tree);
  assert.match(detailTxt, /\[Đã che dữ liệu nhạy cảm\]/);
  assert.match(detailTxt, /Quy tắc \(dự phòng AI\)/);

  // Cancel triggers 0 PUT
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đánh dấu theo dõi')[0].props.onClick();
  tree = harness.render(opProps);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = harness.render(opProps);
  assert.equal(reviewCalls, 0);

  // Confirm triggers 1 PUT -> updates flagged & history
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đánh dấu theo dõi')[0].props.onClick();
  tree = harness.render(opProps);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đánh dấu theo dõi')[1].props.onClick();
  tree = await harness.settle(opProps);
  assert.equal(reviewCalls, 1);
  assert.match(collectText(tree), new RegExp(ACTOR_ID));

  // Second toggle hits 409 -> preserves detail and shows reload button
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Bỏ theo dõi')[0].props.onClick();
  tree = harness.render(opProps);
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Bỏ theo dõi')[1].props.onClick();
  tree = await harness.settle(opProps);
  assert.match(collectText(tree), /409/);
  assert.ok(findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Tải lại cảnh báo')[0]);

  // 3) SME Admin is read-only (no follow-up button)
  const smeProps = { ...opProps, viewerRole: 'SME_ADMIN' };
  harness.render(smeProps);
  tree = await harness.settle(smeProps);
  assert.equal(findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('theo dõi')).length, 0);
  harness.cleanupAll();
});

test('Rapid switching from Alert A to Alert B discards late Alert A detail response', async () => {
  let harness;
  const { WorkspaceAlertsView } = loadLcs(
    'src/components/fraudguard-dashboard/WorkspaceAlertsView.tsx',
    {
      react: new Proxy(React, {
        get(target, prop) {
          return harness && harness.mockReact[prop] ? harness.mockReact[prop] : target[prop];
        },
      }),
      '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi' }) },
      '@/hooks/useDialogFocus': { useDialogFocus: () => React.createRef() },
      './ActionConfirmDialog': {
        ActionConfirmDialog: ({ open, title, prompt, cancelLabel, confirmLabel, onCancel, onConfirm }) =>
          open
            ? React.createElement(
                'div',
                { role: 'alertdialog' },
                React.createElement('h2', null, title),
                React.createElement('p', null, prompt),
                React.createElement('button', { type: 'button', onClick: onCancel }, cancelLabel),
                React.createElement('button', { type: 'button', onClick: onConfirm }, confirmLabel),
              )
            : null,
      },
    },
  );
  harness = createHarness(WorkspaceAlertsView);

  let resolveA;
  const props = {
    viewerRole: 'OPERATOR',
    loadAlerts: async () => ({
      items: [makeAlert({ id: ALERT_A }), makeAlert({ id: ALERT_B, source: 'AI', rules: [] })],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    }),
    loadAlertDetail: (id) => {
      if (id === ALERT_A) return new Promise((r) => { resolveA = r; });
      return Promise.resolve(makeAlert({ id: ALERT_B, source: 'AI', rules: [] }));
    },
    loadTransactionDetail: async () => makeTx(),
    loadReviewHistory: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
  };

  harness.render(props);
  let tree = await harness.settle(props);

  // Open Alert A (slow), close, open Alert B (fast)
  findNodes(tree, (n) => n.props && typeof n.props['aria-label'] === 'string' && n.props['aria-label'].includes(ALERT_A))[0].props.onClick();
  tree = harness.render(props);
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Đóng')[0].props.onClick();
  tree = harness.render(props);
  findNodes(tree, (n) => n.props && typeof n.props['aria-label'] === 'string' && n.props['aria-label'].includes(ALERT_B))[0].props.onClick();
  tree = await harness.settle(props);

  // Late response for Alert A arrives -> must NOT replace Alert B in the detail dialog!
  resolveA(makeAlert({ id: ALERT_A }));
  tree = await harness.settle(props);
  const dialogNode = findNodes(tree, (n) => n.props && n.props.role === 'dialog')[0];
  const dialogTxt = collectText(dialogNode);
  assert.match(dialogTxt, new RegExp(ALERT_B));
  assert.doesNotMatch(dialogTxt, /High value transfer/);
  harness.cleanupAll();
});
