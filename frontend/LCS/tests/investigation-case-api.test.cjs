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
    tree = expand(Component(currentProps));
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

  return { mockReact, render, settle, cleanupAll };
}

function loadComponent(relPath, lang = 'vi', extraMocks = {}) {
  const holder = { Component: () => null };
  const h = createHarness((props) => holder.Component(props));
  const mod = loadLcs(relPath, {
    react: h.mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: lang, setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => {} },
    ...extraMocks,
  });
  const keys = Object.keys(mod).filter((k) => k.endsWith('View'));
  holder.Component = mod[keys[0]];
  return h;
}

function findConfirmButton(tree) {
  const dialogs = findNodes(
    tree,
    (n) => n.props && n.props.role === 'dialog' && n.props['aria-labelledby'] === 'case-action-confirm-title',
  );
  assert.ok(dialogs.length > 0, 'Expected ActionConfirmDialog to be open');
  const btns = findNodes(dialogs[0], (n) => n.type === 'button');
  return btns[btns.length - 1];
}

const WS_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const OP_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const INV_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const INV_PENDING_ID = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const CASE_A = '11111111-1111-4111-8111-111111111111';
const CASE_B = '22222222-2222-4222-8222-222222222222';
const ALERT_AI_1 = '33333333-3333-4333-8333-333333333333';
const TX_1 = '55555555-5555-4555-8555-555555555555';
const ATTEMPT_1 = '66666666-6666-4666-8666-666666666666';
const REPORT_1 = '77777777-7777-4777-8777-777777777777';
const EVENT_1 = '88888888-8888-4888-8888-888888888888';
const RELEASE_ID = '99999999-9999-4999-8999-999999999999';

function makeCase(overrides = {}) {
  return {
    id: CASE_A,
    version: 0,
    title: 'Suspicious AI cluster #1',
    description: 'High risk AI cluster',
    status: 'OPEN',
    createdBy: OP_ID,
    assignedTo: null,
    conclusion: null,
    alertIds: [ALERT_AI_1],
    createdAt: '2026-12-07T10:00:00Z',
    updatedAt: '2026-12-07T10:00:00Z',
    ...overrides,
  };
}

function makeReport(overrides = {}) {
  return {
    id: REPORT_1,
    number: 1,
    submittedBy: INV_ID,
    findings: 'Initial investigator findings report.',
    proposedConclusion: 'CONFIRMED_FRAUD',
    submittedAt: '2026-12-07T11:00:00Z',
    ...overrides,
  };
}

function makeHistoryEvent(overrides = {}) {
  return {
    id: EVENT_1,
    actor: OP_ID,
    action: 'CASE_CREATED',
    version: 0,
    note: 'Created from AI alert',
    occurredAt: '2026-12-07T10:00:00Z',
    ...overrides,
  };
}

function makeAiAlert(overrides = {}) {
  return {
    id: ALERT_AI_1,
    transactionId: TX_1,
    attemptId: ATTEMPT_1,
    source: 'AI',
    rules: [],
    createdAt: '2026-12-07T09:50:00Z',
    version: 0,
    flagged: false,
    ...overrides,
  };
}

function makeTx(overrides = {}) {
  return {
    id: TX_1,
    occurredAt: '2026-12-07T09:49:00Z',
    acceptedAt: '2026-12-07T09:50:00Z',
    channel: 'CSV',
    releaseId: RELEASE_ID,
    values: { amount: 1250000, counterparty: 'ACC-889' },
    attempts: [
      {
        id: ATTEMPT_1,
        transactionId: TX_1,
        releaseId: RELEASE_ID,
        source: 'AI',
        outcome: 'ABNORMAL',
        evaluatorVersion: 'ai-model-v2',
        modelVersion: 'iforest-2.1',
        rules: [],
        createdAt: '2026-12-07T09:50:00Z',
      },
    ],
    ...overrides,
  };
}

test('case detail clients accept empty and populated arrays without weakening object or error handling', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const controller = new AbortController();
  for (const [name, endpoint, item] of [
    ['fetchWorkspaceCaseReports', 'reports', makeReport()],
    ['fetchWorkspaceCaseHistory', 'history', makeHistoryEvent()],
    ['fetchWorkspaceCaseInvestigators', 'investigators', { id: INV_ID, displayName: 'QA Investigator' }],
    ['fetchWorkspaceCaseAlerts', 'alerts', makeAiAlert()],
  ]) {
    for (const body of [[], [item]]) {
      const result = await svc[name](CASE_A, {
        signal: controller.signal,
        fetchImpl: async (url, init) => {
          assert.equal(url, `/api/cases/${CASE_A}/${endpoint}`);
          assert.equal(init.credentials, 'same-origin');
          assert.equal(init.cache, 'no-store');
          assert.equal(init.signal, controller.signal);
          return Response.json(body);
        },
      });
      assert.equal(result.length, body.length);
      if (body.length) assert.equal(result[0].id, item.id);
    }
    for (const body of [{ items: [] }, [{ id: 'invalid' }]]) {
      await assert.rejects(svc[name](CASE_A, { fetchImpl: async () => Response.json(body) }),
        (err) => err.code === 'UPSTREAM_ERROR' && err.status === 502);
    }
    await assert.rejects(svc[name](CASE_A, {
      fetchImpl: async () => Response.json({ detail: 'Access denied' }, { status: 403 }),
    }), (err) => err.code === 'FORBIDDEN' && err.status === 403 && err.message === 'Access denied');
    const aborted = new DOMException('Cancelled', 'AbortError');
    await assert.rejects(svc[name](CASE_A, { fetchImpl: async () => { throw aborted; } }),
      (err) => err === aborted);
  }
  assert.deepEqual(await svc.fetchWorkspaceBridgeJson('/api/test', {
    fetchImpl: async () => Response.json({ version: 1 }),
  }), { version: 1 });
  assert.equal(await svc.fetchWorkspaceBridgeJson('/api/test', {
    fetchImpl: async () => Response.json([]),
  }), null);
});

test('all 11 investigation case & case-transaction bridges forward payloads and parse responses', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' });
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const sampleCase = makeCase({ status: 'INVESTIGATING', assignedTo: INV_ID, version: 2 });
  const sampleReport = makeReport();
  const sampleEvent = makeHistoryEvent({ action: 'FINDINGS_SAVED', actor: INV_ID, version: 2 });
  const sampleTx = makeTx();

  const calls = [];
  const fetchMock = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', body: init.body });
    const u = String(url);
    if (u.endsWith('/api/v1/cases') && init.method === 'POST') {
      return new Response(JSON.stringify(makeCase()), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('/api/v1/cases?page=1&size=10')) {
      return new Response(
        JSON.stringify({ items: [sampleCase], page: 1, size: 10, totalElements: 11, totalPages: 2 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (u.endsWith(`/api/v1/cases/${CASE_A}/reports`) && init.method === 'POST') {
      return new Response(JSON.stringify(sampleReport), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    if (u.endsWith(`/api/v1/cases/${CASE_A}/reports`)) {
      return new Response(JSON.stringify([sampleReport]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.endsWith(`/api/v1/cases/${CASE_A}/history`)) {
      return new Response(JSON.stringify([sampleEvent]), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.endsWith(`/api/v1/cases/${CASE_A}/transactions/${TX_1}`)) {
      return new Response(JSON.stringify(sampleTx), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (
      u.endsWith(`/api/v1/cases/${CASE_A}`) ||
      u.endsWith(`/api/v1/cases/${CASE_A}/assignment`) ||
      u.endsWith(`/api/v1/cases/${CASE_A}/start`) ||
      u.endsWith(`/api/v1/cases/${CASE_A}/notes`) ||
      u.endsWith(`/api/v1/cases/${CASE_A}/review`)
    ) {
      return new Response(JSON.stringify(sampleCase), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  // 1. POST /cases
  let res = await svc.handleWorkspaceCaseCreateBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: 'http://localhost:3000/api/cases',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () => JSON.stringify({ title: 'AI Case', description: 'Check AI cluster', alertIds: [ALERT_AI_1] }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.id, CASE_A);

  // 2. GET /cases
  res = await svc.handleWorkspaceCaseListBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/cases?page=1&size=10',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.totalPages, 2);

  // 3. GET /cases/{id}
  res = await svc.handleWorkspaceCaseDetailBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.version, 2);

  // 4. POST /cases/{id}/assignment
  res = await svc.handleWorkspaceCaseAssignBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/assignment`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () => JSON.stringify({ version: 0, investigatorId: INV_ID, note: 'Assigning' }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);

  // 5. POST /cases/{id}/start
  res = await svc.handleWorkspaceCaseStartBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/start`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () => JSON.stringify({ version: 0, note: 'Self start' }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);

  // 6. POST /cases/{id}/notes
  res = await svc.handleWorkspaceCaseNoteBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/notes`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () => JSON.stringify({ version: 1, findings: 'Checked TX', transactionIds: [TX_1] }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);

  // 7. POST /cases/{id}/reports (returns Report)
  res = await svc.handleWorkspaceCaseReportSubmitBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/reports`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () =>
      JSON.stringify({ version: 2, findings: 'Initial investigator findings report.', proposedConclusion: 'CONFIRMED_FRAUD' }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.id, REPORT_1);

  // 8. GET /cases/{id}/reports (bridge returns { items: [...] }, Next route serializes JSON array)
  res = await svc.handleWorkspaceCaseReportsListBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/reports`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(Array.isArray(res.items), true);
  assert.equal(res.items.length, 1);

  // 9. POST /cases/{id}/review (validates approved=true requires conclusion)
  const badReview = await svc.handleWorkspaceCaseReviewBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/review`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () => JSON.stringify({ version: 3, approved: true, conclusion: null, note: 'Missing conclusion' }),
    fetchImpl: fetchMock,
  });
  assert.equal(badReview.status, 400);

  res = await svc.handleWorkspaceCaseReviewBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/review`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    readBodyText: async () =>
      JSON.stringify({ version: 3, approved: true, conclusion: 'CONFIRMED_FRAUD', note: 'Verified fraudulent pattern' }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);

  // 10. GET /cases/{id}/history (bridge returns { items: [...] }, Next route serializes JSON array)
  res = await svc.handleWorkspaceCaseHistoryBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/history`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(Array.isArray(res.items), true);
  assert.equal(res.items[0].action, 'FINDINGS_SAVED');

  // 11. GET /cases/{caseId}/transactions/{id}
  res = await svc.handleWorkspaceCaseTransactionDetailBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: `http://localhost:3000/api/cases/${CASE_A}/transactions/${TX_1}`,
    backendOrigin: 'http://127.0.0.1:8080',
    caseId: CASE_A,
    transactionId: TX_1,
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.id, TX_1);
  assert.equal(calls.length, 11);
});

test('Flow A: Operator creates case from AI Alert, assigns Investigator, Investigator submits & resubmits, Operator approves', async () => {
  const hAlerts = loadComponent('src/components/fraudguard-dashboard/WorkspaceAlertsView.tsx', 'vi');
  let createdCase = null;
  let tree = hAlerts.render({
    workspaceId: WS_ID,
    viewerRole: 'OPERATOR',
    loadAlerts: async () => ({ items: [makeAiAlert()], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
    loadAlertDetail: async () => makeAiAlert(),
    loadTransactionDetail: async () => makeTx(),
    submitCreateCase: async (payload) => {
      assert.deepEqual(payload.alertIds, [ALERT_AI_1]);
      createdCase = makeCase({ title: payload.title, description: payload.description, alertIds: payload.alertIds });
      return createdCase;
    },
    onCaseCreated: (c) => {
      createdCase = c;
    },
  });
  tree = await hAlerts.settle();

  const checkboxes = findNodes(tree, (n) => n.type === 'input' && n.props?.type === 'checkbox');
  assert.ok(checkboxes.length >= 1, 'Expected AI alert selection checkbox');
  checkboxes[0].props.onChange({ target: { checked: true } });
  tree = await hAlerts.settle();

  const openModalBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tạo hồ sơ điều tra'))[0];
  assert.ok(openModalBtn, 'Expected create case button for selected AI alert');
  openModalBtn.props.onClick();
  tree = await hAlerts.settle();

  const titleInput = findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'create-case-title')[0];
  titleInput.props.onChange({ target: { value: 'AI Fraud Case A' } });
  const descInput = findNodes(tree, (n) => n.type === 'textarea' && n.props?.id === 'create-case-description')[0];
  descInput.props.onChange({ target: { value: 'Cluster anomaly on CSV upload' } });
  tree = await hAlerts.settle();

  const createForm = findNodes(tree, (n) => n.type === 'form' && n.props?.id === 'create-case-form')[0];
  createForm.props.onSubmit({ preventDefault() {} });
  tree = await hAlerts.settle();

  const confirmCreateBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận tạo hồ sơ'))[0];
  assert.ok(confirmCreateBtn, 'Expected create case confirm button');
  await confirmCreateBtn.props.onClick();
  await hAlerts.settle();
  assert.equal(createdCase?.title, 'AI Fraud Case A');
  hAlerts.cleanupAll();

  let serverCase = { ...createdCase, version: 0, status: 'OPEN', assignedTo: null, conclusion: null };
  let serverReports = [];
  let serverHistory = [makeHistoryEvent()];
  let detailLoadCount = 0;

  const sharedLoaders = {
    workspaceId: WS_ID,
    loadCases: async () => ({ items: [serverCase], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
    loadCaseDetail: async () => {
      detailLoadCount += 1;
      return { ...serverCase };
    },
    loadCaseReports: async () => [...serverReports],
    loadCaseHistory: async () => [...serverHistory],
    loadPersonnel: async () => [
      { id: INV_ID, displayName: 'Inv Ready', loginName: 'inv1@sme.vn', role: 'INVESTIGATOR', enabled: true, setupPending: false },
      { id: INV_PENDING_ID, displayName: 'Inv Pending', loginName: 'inv2@sme.vn', role: 'INVESTIGATOR', enabled: true, setupPending: true },
    ],
    loadCaseInvestigators: async () => [
      { id: INV_ID, displayName: 'Inv Ready' },
    ],
    loadCaseAlerts: async () => [makeAiAlert()],
    loadCaseTransaction: async () => makeTx(),
    submitAssign: async (_id, payload) => {
      assert.equal(payload.investigatorId, INV_ID);
      assert.equal(payload.version, serverCase.version);
      serverCase = { ...serverCase, status: 'INVESTIGATING', assignedTo: INV_ID, version: serverCase.version + 1 };
      serverHistory = [makeHistoryEvent({ id: 'e2', action: 'CASE_ASSIGNED', actor: OP_ID, version: serverCase.version }), ...serverHistory];
      return { ...serverCase };
    },
    submitNote: async (_id, payload) => {
      assert.equal(payload.version, serverCase.version);
      serverCase = { ...serverCase, version: serverCase.version + 1 };
      serverHistory = [makeHistoryEvent({ id: 'e3', action: 'FINDINGS_SAVED', actor: INV_ID, version: serverCase.version }), ...serverHistory];
      return { ...serverCase };
    },
    submitReport: async (_id, payload) => {
      assert.equal(payload.version, serverCase.version);
      const rep = makeReport({
        id: `rep-${serverReports.length + 1}`,
        number: serverReports.length + 1,
        findings: payload.findings,
        proposedConclusion: payload.proposedConclusion,
      });
      serverReports = [rep, ...serverReports];
      serverCase = { ...serverCase, status: 'PENDING_REVIEW', version: serverCase.version + 1 };
      serverHistory = [makeHistoryEvent({ id: `er-${serverReports.length}`, action: 'REPORT_SUBMITTED', actor: INV_ID, version: serverCase.version }), ...serverHistory];
      return rep;
    },
    submitReview: async (_id, payload) => {
      assert.equal(payload.version, serverCase.version);
      if (payload.approved) {
        serverCase = { ...serverCase, status: 'CLOSED', conclusion: payload.conclusion, version: serverCase.version + 1 };
      } else {
        serverCase = { ...serverCase, status: 'INVESTIGATING', conclusion: null, version: serverCase.version + 1 };
      }
      return { ...serverCase };
    },
  };

  // Operator assigns Investigator
  const hCases = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  let cTree = hCases.render({
    ...sharedLoaders,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
  });
  cTree = await hCases.settle();

  const headersText = findNodes(cTree, (n) => n.type === 'th').map(collectText).join(' ');
  assert.equal(headersText.toLowerCase().includes('version'), false);

  const assignSel = findNodes(cTree, (n) => n.type === 'select' && n.props?.id === 'case-assign-investigator')[0];
  const assignOptions = findNodes(assignSel, (n) => n.type === 'option').map(collectText);
  assert.ok(assignOptions.some((t) => t.includes('Inv Ready')));
  assert.equal(assignOptions.some((t) => t.includes('Inv Pending')), false);

  assignSel.props.onChange({ target: { value: INV_ID } });
  findNodes(cTree, (n) => n.props?.id === 'case-assign-note')[0].props.onChange({
    target: { value: 'Assigning to Inv Ready' },
  });
  cTree = await hCases.settle();
  findNodes(cTree, (n) => n.type === 'button' && collectText(n).includes('Phân công Investigator'))[0].props.onClick();
  cTree = await hCases.settle();
  await findConfirmButton(cTree).props.onClick();
  cTree = await hCases.settle();
  assert.equal(serverCase.status, 'INVESTIGATING');
  assert.equal(serverCase.assignedTo, INV_ID);
  hCases.cleanupAll();

  // Investigator saves findings & submits report (verifying Case reload afterward)
  const hInv = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  let iTree = hInv.render({
    ...sharedLoaders,
    currentAccountId: INV_ID,
    viewerRole: 'INVESTIGATOR',
    initialSelectedCaseId: CASE_A,
  });
  iTree = await hInv.settle();

  findNodes(iTree, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0].props.onChange({
    target: { value: 'Confirmed anomalous transfer to ACC-889' },
  });
  iTree = await hInv.settle();
  findNodes(iTree, (n) => n.type === 'button' && collectText(n).includes('Lưu ghi nhận'))[0].props.onClick();
  iTree = await hInv.settle();
  await findConfirmButton(iTree).props.onClick();
  iTree = await hInv.settle();
  assert.equal(serverCase.version, 2);

  findNodes(iTree, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0].props.onChange({
    target: { value: 'First investigation report' },
  });
  iTree = await hInv.settle();
  const detailsBeforeReport = detailLoadCount;
  findNodes(iTree, (n) => n.type === 'button' && collectText(n).includes('Gửi báo cáo'))[0].props.onClick();
  iTree = await hInv.settle();
  await findConfirmButton(iTree).props.onClick();
  iTree = await hInv.settle();
  assert.equal(serverCase.status, 'PENDING_REVIEW');
  assert.equal(serverCase.version, 3);
  assert.ok(detailLoadCount > detailsBeforeReport, 'Expected Case reload after POST /reports');

  // Operator requests additional work (approved: false)
  const hOp2 = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  let opTree2 = hOp2.render({
    ...sharedLoaders,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
  });
  opTree2 = await hOp2.settle();

  findNodes(opTree2, (n) => n.props?.id === 'case-review-note')[0].props.onChange({
    target: { value: 'Please verify beneficiary KYC' },
  });
  opTree2 = await hOp2.settle();
  findNodes(opTree2, (n) => n.type === 'button' && collectText(n).includes('Yêu cầu bổ sung'))[0].props.onClick();
  opTree2 = await hOp2.settle();
  await findConfirmButton(opTree2).props.onClick();
  opTree2 = await hOp2.settle();
  assert.equal(serverCase.status, 'INVESTIGATING');
  assert.equal(serverReports.length, 1);

  // Investigator resubmits report
  hInv.cleanupAll();
  const hInv2 = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  let iTree2 = hInv2.render({
    ...sharedLoaders,
    currentAccountId: INV_ID,
    viewerRole: 'INVESTIGATOR',
    initialSelectedCaseId: CASE_A,
  });
  iTree2 = await hInv2.settle();
  findNodes(iTree2, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0].props.onChange({
    target: { value: 'Resubmitted report with KYC check' },
  });
  iTree2 = await hInv2.settle();
  findNodes(iTree2, (n) => n.type === 'button' && collectText(n).includes('Gửi báo cáo'))[0].props.onClick();
  iTree2 = await hInv2.settle();
  await findConfirmButton(iTree2).props.onClick();
  await hInv2.settle();
  assert.equal(serverCase.status, 'PENDING_REVIEW');
  assert.equal(serverReports.length, 2);
  hInv2.cleanupAll();

  // Operator approves & closes
  hOp2.cleanupAll();
  const hOp3 = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  let opTree3 = hOp3.render({
    ...sharedLoaders,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
  });
  opTree3 = await hOp3.settle();
  findNodes(opTree3, (n) => n.type === 'select' && n.props?.id === 'case-review-conclusion')[0].props.onChange({
    target: { value: 'CONFIRMED_FRAUD' },
  });
  findNodes(opTree3, (n) => n.props?.id === 'case-review-note')[0].props.onChange({
    target: { value: 'Confirmed fraud and closed' },
  });
  opTree3 = await hOp3.settle();
  findNodes(opTree3, (n) => n.type === 'button' && collectText(n).includes('Duyệt & đóng hồ sơ'))[0].props.onClick();
  opTree3 = await hOp3.settle();
  await findConfirmButton(opTree3).props.onClick();
  opTree3 = await hOp3.settle();

  assert.equal(serverCase.status, 'CLOSED');
  assert.equal(serverCase.conclusion, 'CONFIRMED_FRAUD');
  assert.equal(findNodes(opTree3, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input').length, 0);
  assert.equal(findNodes(opTree3, (n) => n.type === 'select' && n.props?.id === 'case-review-conclusion').length, 0);

  hOp3.cleanupAll();
});

test('Flow B: Operator self-investigates, submits report, and approves own case', async () => {
  let serverCase = makeCase({ status: 'OPEN', version: 0 });
  let serverReports = [];

  const h = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'en');
  let tree = h.render({
    workspaceId: WS_ID,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({ items: [serverCase], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
    loadCaseDetail: async () => ({ ...serverCase }),
    loadCaseReports: async () => [...serverReports],
    loadCaseHistory: async () => [],
    loadPersonnel: async () => [],
    loadAlert: async () => makeAiAlert(),
    loadCaseTransaction: async () => makeTx(),
    submitStart: async (_id, payload) => {
      assert.equal(payload.version, 0);
      serverCase = { ...serverCase, status: 'INVESTIGATING', assignedTo: OP_ID, version: 1 };
      return { ...serverCase };
    },
    submitNote: async (_id, payload) => {
      serverCase = { ...serverCase, version: 2 };
      return { ...serverCase };
    },
    submitReport: async (_id, payload) => {
      const rep = makeReport({ submittedBy: OP_ID, findings: payload.findings, proposedConclusion: payload.proposedConclusion });
      serverReports = [rep];
      serverCase = { ...serverCase, status: 'PENDING_REVIEW', version: 3 };
      return rep;
    },
    submitReview: async (_id, payload) => {
      serverCase = { ...serverCase, status: 'CLOSED', conclusion: payload.conclusion, version: 4 };
      return { ...serverCase };
    },
  });
  tree = await h.settle();

  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'case-start-note')[0].props.onChange({
    target: { value: 'Self start check' },
  });
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Start self-investigation'))[0].props.onClick();
  tree = await h.settle();
  await findConfirmButton(tree).props.onClick();
  tree = await h.settle();
  assert.equal(serverCase.assignedTo, OP_ID);

  findNodes(tree, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0].props.onChange({
    target: { value: 'Self investigation summary' },
  });
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Submit report'))[0].props.onClick();
  tree = await h.settle();
  await findConfirmButton(tree).props.onClick();
  tree = await h.settle();
  assert.equal(serverCase.status, 'PENDING_REVIEW');

  findNodes(tree, (n) => n.type === 'select' && n.props?.id === 'case-review-conclusion')[0].props.onChange({
    target: { value: 'FALSE_ALERT' },
  });
  findNodes(tree, (n) => n.props?.id === 'case-review-note')[0].props.onChange({
    target: { value: 'Legitimate batch transfer' },
  });
  tree = await h.settle();

  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Approve & close'))[0].props.onClick();
  tree = await h.settle();
  await findConfirmButton(tree).props.onClick();
  tree = await h.settle();

  assert.equal(serverCase.status, 'CLOSED');
  assert.equal(serverCase.conclusion, 'FALSE_ALERT');
  h.cleanupAll();
});

test('SME Admin read-only, 409 preserves draft, and stale case detail response is ignored', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;

  // 1. SME Admin read-only
  const hAdmin = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi');
  hAdmin.render({
    workspaceId: WS_ID,
    currentAccountId: 'eeee',
    viewerRole: 'SME_ADMIN',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({
      items: [makeCase({ status: 'PENDING_REVIEW', assignedTo: INV_ID, version: 3 })],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    }),
    loadCaseDetail: async () => makeCase({ status: 'PENDING_REVIEW', assignedTo: INV_ID, version: 3 }),
    loadCaseReports: async () => [makeReport()],
    loadCaseHistory: async () => [makeHistoryEvent()],
    loadAlert: async () => makeAiAlert(),
    loadCaseTransaction: async () => makeTx(),
  });
  const adminTree = await hAdmin.settle();

  assert.equal(findNodes(adminTree, (n) => n.type === 'textarea').length, 0);
  assert.equal(findNodes(adminTree, (n) => n.type === 'select').length, 0);
  assert.ok(collectText(adminTree).includes('Initial investigator findings report.'));
  hAdmin.cleanupAll();

  // 2. 409 conflict preserves draft + 3. Stale response ignored on Case A -> Case B switch
  let resolveDetailA;
  const h = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi', {
    '@/services/workspaces': svc,
  });
  let tree = h.render({
    workspaceId: WS_ID,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({
      items: [
        makeCase({ id: CASE_A, title: 'Case Alpha', status: 'INVESTIGATING', assignedTo: OP_ID, version: 1 }),
        makeCase({ id: CASE_B, title: 'Case Beta', status: 'INVESTIGATING', assignedTo: OP_ID, version: 2 }),
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    }),
    loadCaseDetail: async (id) => {
      if (id === CASE_A) {
        return new Promise((r) => {
          resolveDetailA = r;
        });
      }
      return makeCase({ id: CASE_B, title: 'Case Beta', status: 'INVESTIGATING', assignedTo: OP_ID, version: 2 });
    },
    loadCaseReports: async () => [],
    loadCaseHistory: async () => [],
    loadPersonnel: async () => [],
    loadAlert: async () => makeAiAlert(),
    loadCaseTransaction: async () => makeTx(),
    submitNote: async () => {
      throw new WorkspaceServiceError('CONFLICT', 409, 'Case was updated concurrently');
    },
  });
  tree = await h.settle();

  const betaBtn = findNodes(tree, (n) => n.type === 'button' && typeof n.props?.['aria-label'] === 'string' && n.props['aria-label'].includes('Case Beta'))[0];
  assert.ok(betaBtn, 'Expected Case Beta row button');
  betaBtn.props.onClick();
  tree = await h.settle();

  resolveDetailA(makeCase({ id: CASE_A, title: 'Case Alpha', status: 'INVESTIGATING', assignedTo: OP_ID, version: 1 }));
  tree = await h.settle();
  const dialogNode = findNodes(tree, (n) => n.props && n.props.role === 'dialog' && n.props['aria-labelledby'] === 'case-detail-dialog-title')[0];
  assert.ok(dialogNode && collectText(dialogNode).includes('Case Beta') && !collectText(dialogNode).includes('Case Alpha'));

  findNodes(tree, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0].props.onChange({
    target: { value: 'Unsaved local draft after 409' },
  });
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Lưu ghi nhận'))[0].props.onClick();
  tree = await h.settle();
  await findConfirmButton(tree).props.onClick();
  tree = await h.settle();

  const findingsAfter409 = findNodes(tree, (n) => n.type === 'textarea' && n.props?.id === 'case-findings-input')[0];
  assert.equal(findingsAfter409.props.value, 'Unsaved local draft after 409');
  assert.ok(collectText(tree).includes('Phiên bản hoặc trạng thái hồ sơ đã thay đổi trên máy chủ (409)'));
  h.cleanupAll();
});

test('8C lookups, reveal, CSV export, multipart report attachment, and reassignment 403/404 handling', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;

  // 1. Bridge tests: investigators, alerts, case reveal, case CSV export, multipart report, attachment download
  const invRes = await svc.handleWorkspaceCaseInvestigatorsBridgeRequest({
    method: 'GET',
    caseId: CASE_A,
    requestUrl: 'http://localhost:3000/api/cases/' + CASE_A + '/investigators',
    headers: new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/cases/${CASE_A}/investigators`));
      return new Response(JSON.stringify([{ id: INV_ID, displayName: 'Inv Ready' }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(invRes.ok, true);
  assert.deepEqual(invRes.items, [{ id: INV_ID, displayName: 'Inv Ready' }]);

  const alertsRes = await svc.handleWorkspaceCaseAlertsBridgeRequest({
    method: 'GET',
    caseId: CASE_A,
    requestUrl: 'http://localhost:3000/api/cases/' + CASE_A + '/alerts',
    headers: new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/cases/${CASE_A}/alerts`));
      return new Response(JSON.stringify([makeAiAlert()]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(alertsRes.ok, true);
  assert.equal(alertsRes.items[0].transactionId, TX_1);

  const revealRes = await svc.handleWorkspaceCaseTransactionRevealBridgeRequest({
    method: 'POST',
    caseId: CASE_A,
    transactionId: TX_1,
    requestUrl: 'http://localhost:3000/api/cases/' + CASE_A + '/transactions/' + TX_1 + '/reveal',
    headers: new Headers({
      cookie: 'fg_access_token=jwt-op',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify({ fields: ['account_number'] }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.ok(String(url).endsWith(`/api/v1/cases/${CASE_A}/transactions/${TX_1}/reveal`));
      assert.equal(init.method, 'POST');
      assert.deepEqual(JSON.parse(init.body), { fields: ['account_number'] });
      return new Response(JSON.stringify({ account_number: '1234567890' }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    },
  });
  assert.equal(revealRes.status, 200);
  assert.equal(revealRes.body.account_number, '1234567890');

  const csvRes = await svc.handleWorkspaceCaseCsvExportBridgeRequest({
    method: 'GET',
    caseId: CASE_A,
    requestUrl: 'http://localhost:3000/api/reporting/cases/' + CASE_A + '/export.csv',
    headers: new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/reporting/cases/${CASE_A}/export.csv`));
      return new Response('\uFEFFcase_id,title\r\n1,Test\r\n', {
        status: 200,
        headers: { 'content-type': 'text/csv;charset=UTF-8' },
      });
    },
  });
  assert.equal(csvRes.ok, true);
  assert.equal(csvRes.contentType, 'text/csv;charset=UTF-8');
  assert.equal(csvRes.contentDisposition, `attachment; filename="case-${CASE_A}.csv"`);

  // Multipart report submission + null attachment parsing + attachment download
  const form = new FormData();
  form.append('report', new Blob([JSON.stringify({ version: 1, findings: 'Evidence attached', proposedConclusion: 'CONFIRMED_FRAUD' })], { type: 'application/json' }), 'report.json');
  form.append('file', new Blob(['pdf-bytes'], { type: 'application/pdf' }), 'evidence.pdf');
  const multipartRes = await svc.handleWorkspaceCaseReportSubmitBridgeRequest({
    method: 'POST',
    caseId: CASE_A,
    requestUrl: 'http://localhost:3000/api/cases/' + CASE_A + '/reports',
    headers: new Headers({
      cookie: 'fg_access_token=jwt-op',
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'x-fraudguard-csrf': '1',
      'content-type': 'multipart/form-data; boundary=----test',
    }),
    readBodyText: async () => '',
    readFormData: async () => form,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (_url, init) => {
      assert.ok(init.body instanceof FormData);
      return new Response(
        JSON.stringify({
          id: REPORT_1,
          number: 1,
          submittedBy: INV_ID,
          findings: 'Evidence attached',
          proposedConclusion: 'CONFIRMED_FRAUD',
          submittedAt: '2026-12-08T01:00:00Z',
          attachment: { fileName: 'evidence.pdf', byteSize: 9 },
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    },
  });
  assert.equal(multipartRes.status, 200);
  assert.deepEqual(multipartRes.body.attachment, { fileName: 'evidence.pdf', byteSize: 9 });

  const attRes = await svc.handleWorkspaceCaseReportAttachmentDownloadBridgeRequest({
    method: 'GET',
    caseId: CASE_A,
    reportId: REPORT_1,
    requestUrl: 'http://localhost:3000/api/cases/' + CASE_A + '/reports/' + REPORT_1 + '/attachment/content',
    headers: new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url) => {
      assert.ok(String(url).endsWith(`/api/v1/cases/${CASE_A}/reports/${REPORT_1}/attachment/content`));
      return new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { 'content-type': 'application/octet-stream' },
      });
    },
  });
  assert.equal(attRes.ok, true);
  assert.equal(attRes.bytes.byteLength, 3);

  // 2. UI: Operator uses investigators dropdown (never calls GET /personnel, no manual UUID input)
  let personnelCalledByOp = false;
  const hOp = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi', {
    '@/services/workspaces': svc,
  });
  hOp.render({
    workspaceId: WS_ID,
    currentAccountId: OP_ID,
    viewerRole: 'OPERATOR',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({
      items: [makeCase({ id: CASE_A, status: 'OPEN', version: 0 })],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    }),
    loadCaseDetail: async () => makeCase({ id: CASE_A, status: 'OPEN', version: 0 }),
    loadCaseReports: async () => [
      {
        id: REPORT_1,
        number: 1,
        submittedBy: INV_ID,
        findings: 'Legacy report without attachment',
        proposedConclusion: 'CONFIRMED_FRAUD',
        submittedAt: '2026-12-08T01:00:00Z',
        attachment: null,
      },
    ],
    loadCaseHistory: async () => [makeHistoryEvent()],
    loadPersonnel: async () => {
      personnelCalledByOp = true;
      return [];
    },
    loadCaseInvestigators: async () => [{ id: INV_ID, displayName: 'Inv Ready' }],
    loadCaseAlerts: async () => [makeAiAlert()],
    loadCaseTransaction: async () => makeTx(),
  });
  const opTree = await hOp.settle();
  assert.equal(personnelCalledByOp, false, 'Operator must use GET /cases/{id}/investigators instead of /personnel');
  const invSelect = findNodes(opTree, (n) => n.type === 'select' && n.props?.id === 'case-assign-investigator');
  assert.equal(invSelect.length, 1);
  assert.ok(collectText(invSelect[0]).includes('Inv Ready'));
  assert.ok(collectText(opTree).includes('Xuất CSV'));
  hOp.cleanupAll();

  // 3. UI: Investigator opens newly assigned case without FINDINGS_SAVED -> loadCaseAlerts populates tx, opens tx drawer, reveals sensitive field, clears on close
  let revealedOnServer = false;
  const hInv = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi', {
    '@/services/workspaces': svc,
  });
  hInv.render({
    workspaceId: WS_ID,
    currentAccountId: INV_ID,
    viewerRole: 'INVESTIGATOR',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({
      items: [makeCase({ id: CASE_A, status: 'INVESTIGATING', assignedTo: INV_ID, alertIds: [ALERT_AI_1], version: 1 })],
      page: 0,
      size: 20,
      totalElements: 1,
      totalPages: 1,
    }),
    loadCaseDetail: async () =>
      makeCase({ id: CASE_A, status: 'INVESTIGATING', assignedTo: INV_ID, alertIds: [ALERT_AI_1], version: 1 }),
    loadCaseReports: async () => [],
    loadCaseHistory: async () => [
      makeHistoryEvent({ id: 'e1', action: 'CASE_CREATED', version: 0 }),
      makeHistoryEvent({ id: 'e2', action: 'CASE_ASSIGNED', version: 1, note: 'Assigned for check' }),
    ],
    loadCaseAlerts: async () => [makeAiAlert()],
    loadCaseTransaction: async () => makeTx({ values: { account_number: '[REDACTED]', amount: 500000 } }),
    revealCaseTransaction: async (_cid, _tid, payload) => {
      revealedOnServer = true;
      assert.deepEqual(payload.fields, ['account_number']);
      return { account_number: '9876543210' };
    },
  });
  let invTree = await hInv.settle();
  const inspectBtns = findNodes(invTree, (n) => n.type === 'button' && collectText(n).includes('Xem giao dịch'));
  assert.ok(inspectBtns.length >= 1, 'Expected direct transaction button from GET /cases/{id}/alerts');
  inspectBtns[0].props.onClick();
  invTree = await hInv.settle();

  const revealCheckboxes = findNodes(invTree, (n) => n.type === 'input' && n.props?.type === 'checkbox');
  assert.ok(revealCheckboxes.length >= 1);
  revealCheckboxes[revealCheckboxes.length - 1].props.onChange({ target: { checked: true } });
  invTree = await hInv.settle();

  const revealBtn = findNodes(invTree, (n) => n.type === 'button' && collectText(n).includes('Giải mật trường đã chọn'))[0];
  assert.ok(revealBtn);
  revealBtn.props.onClick();
  invTree = await hInv.settle();

  const confirmRevealBtn = findNodes(invTree, (n) => n.type === 'button' && collectText(n).trim() === 'Giải mật')[0];
  assert.ok(confirmRevealBtn);
  await confirmRevealBtn.props.onClick();
  invTree = await hInv.settle();
  assert.equal(revealedOnServer, true);
  assert.ok(collectText(invTree).includes('9876543210'));

  // Close tx drawer -> memory-only revealed value is cleared
  const closeDrawerBtns = findNodes(invTree, (n) => n.type === 'button' && collectText(n).includes('Đóng'));
  closeDrawerBtns[closeDrawerBtns.length - 1].props.onClick();
  invTree = await hInv.settle();
  assert.ok(!collectText(invTree).includes('9876543210'));
  hInv.cleanupAll();

  // 4. UI: Investigator reassigned mid-session gets 403/404 on alerts -> clean error, no crash
  const hReassigned = loadComponent('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', 'vi', {
    '@/services/workspaces': svc,
  });
  hReassigned.render({
    workspaceId: WS_ID,
    currentAccountId: INV_ID,
    viewerRole: 'INVESTIGATOR',
    initialSelectedCaseId: CASE_A,
    loadCases: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
    loadCaseDetail: async () => makeCase({ id: CASE_A, status: 'INVESTIGATING', assignedTo: INV_ID, version: 1 }),
    loadCaseReports: async () => [],
    loadCaseHistory: async () => [],
    loadCaseAlerts: async () => {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'Case not found');
    },
  });
  const reassignedTree = await hReassigned.settle();
  assert.ok(collectText(reassignedTree).includes('không còn quyền truy cập hồ sơ'));
  hReassigned.cleanupAll();
});
