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

function createHarness(relPath, exportName, lang = 'vi', extraMocks = {}) {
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

  const mod = loadLcs(relPath, {
    react: mockReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: lang, setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    ...extraMocks,
  });
  const Component = mod[exportName];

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

  return { mod, render, settle, cleanupAll };
}

const WS_ID = '11111111-1111-4111-8111-111111111111';
const ACC_1 = '22222222-2222-4222-8222-222222222222';
const ACC_2 = '33333333-3333-4333-8333-333333333333';
const REPORT_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const REPORT_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeOverview(overrides = {}) {
  return {
    workspaceId: WS_ID,
    asOf: '2026-12-08T00:10:00Z',
    planType: 'SUBSCRIPTION',
    transactions: 42,
    detection: { attempts: 42, abnormalAttempts: 7, alerts: 5 },
    cases: { open: 1, investigating: 2, pendingReview: 1, closed: 1 },
    ...overrides,
  };
}

function makeReport(overrides = {}) {
  return {
    id: REPORT_A,
    workspaceId: WS_ID,
    generatedBy: ACC_1,
    generatedAt: '2026-12-08T00:15:00Z',
    from: '2026-12-01T00:00:00Z',
    to: '2026-12-08T00:00:00Z',
    category: 'ALL',
    status: 'COMPLETED',
    counts: {
      acceptedTransactions: 20,
      attempts: 20,
      abnormalAttempts: 3,
      openedCases: 2,
      currentlyClosedCases: 1,
    },
    ...overrides,
  };
}

test('4 reporting bridges validate range/category, parse overview & report, and stream CSV safely', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' });
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const csvContent = '\uFEFFreport_id,from,to,category,metric,count\r\n' + `${REPORT_A},2026-12-01T00:00:00Z,2026-12-08T00:00:00Z,ALL,attempts,20\r\n`;

  const fetchMock = async (url, init = {}) => {
    const u = String(url);
    if (u.endsWith('/api/v1/reporting/overview')) {
      return new Response(JSON.stringify(makeOverview()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.endsWith('/api/v1/reporting/reports') && init.method === 'POST') {
      return new Response(JSON.stringify(makeReport()), {
        status: 201,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.endsWith(`/api/v1/reporting/reports/${REPORT_A}`)) {
      return new Response(JSON.stringify(makeReport()), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.endsWith(`/api/v1/reporting/reports/${REPORT_A}/export.csv`)) {
      return new Response(Buffer.from(csvContent, 'utf8'), {
        status: 200,
        headers: {
          'content-type': 'text/csv;charset=UTF-8',
          'content-disposition': `attachment; filename=report-${REPORT_A}.csv`,
        },
      });
    }
    if (u.endsWith(`/api/v1/reporting/reports/${REPORT_B}/export.csv`)) {
      return new Response(JSON.stringify({ detail: 'Report not found' }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  // 1. Overview
  let res = await svc.handleWorkspaceReportingOverviewBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/reporting/overview',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.transactions, 42);
  assert.equal(res.body.cases.pendingReview, 1);

  // 2. Generate validation: > 366 days, from >= to, unknown field
  const badOrder = await svc.handleWorkspaceReportGenerateBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: 'http://localhost:3000/api/reporting/reports',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () =>
      JSON.stringify({ from: '2026-12-08T00:00:00Z', to: '2026-12-08T00:00:00Z', category: 'ALL' }),
    fetchImpl: fetchMock,
  });
  assert.equal(badOrder.status, 400);

  const badRange = await svc.handleWorkspaceReportGenerateBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: 'http://localhost:3000/api/reporting/reports',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () =>
      JSON.stringify({ from: '2025-01-01T00:00:00Z', to: '2026-01-03T00:00:00Z', category: 'ALL' }),
    fetchImpl: fetchMock,
  });
  assert.equal(badRange.status, 400);

  const badExtra = await svc.handleWorkspaceReportGenerateBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: 'http://localhost:3000/api/reporting/reports',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () =>
      JSON.stringify({ from: '2026-12-01T00:00:00Z', to: '2026-12-08T00:00:00Z', category: 'ALL', extra: 1 }),
    fetchImpl: fetchMock,
  });
  assert.equal(badExtra.status, 400);

  res = await svc.handleWorkspaceReportGenerateBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    requestUrl: 'http://localhost:3000/api/reporting/reports',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () =>
      JSON.stringify({ from: '2026-12-01T00:00:00Z', to: '2026-12-08T00:00:00Z', category: 'ALL' }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 201);
  assert.equal(res.body.id, REPORT_A);

  // 3. Get report by ID
  res = await svc.handleWorkspaceReportDetailBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    reportId: REPORT_A,
    requestUrl: `http://localhost:3000/api/reporting/reports/${REPORT_A}`,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.counts.openedCases, 2);

  // 4. CSV export bytes + error before download
  const csvRes = await svc.handleWorkspaceReportCsvExportBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    reportId: REPORT_A,
    requestUrl: `http://localhost:3000/api/reporting/reports/${REPORT_A}/export.csv`,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(csvRes.ok, true);
  assert.match(csvRes.contentType, /^text\/csv/i);
  assert.equal(csvRes.contentDisposition, `attachment; filename="report-${REPORT_A}.csv"`);
  assert.equal(Buffer.from(csvRes.bytes).toString('utf8'), csvContent);

  const csv404 = await svc.handleWorkspaceReportCsvExportBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    reportId: REPORT_B,
    requestUrl: `http://localhost:3000/api/reporting/reports/${REPORT_B}/export.csv`,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(csv404.ok, false);
  assert.equal(csv404.status, 404);

  // Client downloadWorkspaceReportCsv throws on 404 before blob download
  await assert.rejects(
    () =>
      svc.downloadWorkspaceReportCsv(REPORT_B, {
        fetchImpl: async () =>
          new Response(JSON.stringify({ errorCode: 'NOT_FOUND', status: 404, detail: 'Report not found' }), {
            status: 404,
            headers: { 'content-type': 'application/json' },
          }),
      }),
    (err) => err && err.status === 404,
  );
});

test('WorkspaceReportingOverviewView renders metrics, zero-state, and discards stale response on account switch', async () => {
  let resolveAcc1;
  const h = createHarness(
    'src/components/fraudguard-dashboard/WorkspaceReportingOverviewView.tsx',
    'WorkspaceReportingOverviewView',
    'vi',
  );

  const props = {
    accountId: ACC_1,
    loadOverview: async () =>
      new Promise((r) => {
        resolveAcc1 = r;
      }),
  };

  h.render(props);
  let tree = await h.settle();
  assert.ok(collectText(tree).includes('Đang tải số liệu tổng quan'));

  // Switch account before ACC_1 resolves
  h.render({
    accountId: ACC_2,
    loadOverview: async () =>
      makeOverview({
        transactions: 0,
        planType: 'FREE',
        detection: { attempts: 0, abnormalAttempts: 0, alerts: 0 },
        cases: { open: 0, investigating: 0, pendingReview: 0, closed: 0 },
      }),
  });
  tree = await h.settle();

  // Late ACC_1 response must NOT overwrite ACC_2 zero-state
  resolveAcc1(makeOverview({ transactions: 999 }));
  tree = await h.settle();
  const txt = collectText(tree);
  assert.equal(txt.includes('999'), false);
  assert.ok(txt.includes('Gói miễn phí (FREE)'));
  assert.ok(txt.includes('Doanh nghiệp chưa phát sinh giao dịch'));
  h.cleanupAll();
});

test('WorkspaceReportsView validates dates, keeps active report params isolated from filter edits, syncs URL reportId, and handles 404/CSV error', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const h = createHarness(
    'src/components/fraudguard-dashboard/WorkspaceReportsView.tsx',
    'WorkspaceReportsView',
    'vi',
    { '@/services/workspaces': svc },
  );

  const { buildUtcRangeFromLocalDates } = h.mod;
  const validRange = buildUtcRangeFromLocalDates('2026-12-01', '2026-12-01');
  assert.equal(validRange.ok, true);
  assert.equal(validRange.dayCount, 1);
  assert.equal(Date.parse(validRange.to) - Date.parse(validRange.from), 24 * 60 * 60 * 1000);
  assert.equal(buildUtcRangeFromLocalDates('2026-12-05', '2026-12-01').reason, 'ORDER');
  assert.equal(buildUtcRangeFromLocalDates('2025-01-01', '2026-01-03').reason, 'MAX_DAYS');

  const syncedUrls = [];
  let resolveReportB;
  const props = {
    accountId: ACC_1,
    initialReportId: REPORT_A,
    onSyncReportIdUrl: (id) => syncedUrls.push(id),
    loadReport: async (id) => {
      if (id === REPORT_B) {
        return new Promise((r) => {
          resolveReportB = r;
        });
      }
      if (id === '99999999-9999-4999-8999-999999999999') {
        throw new WorkspaceServiceError('NOT_FOUND', 404, 'Report not found');
      }
      return makeReport({ id: REPORT_A, category: 'DETECTION', counts: { acceptedTransactions: 12, attempts: 12, abnormalAttempts: 2 } });
    },
    generateReport: async (payload) =>
      makeReport({
        id: REPORT_B,
        from: payload.from,
        to: payload.to,
        category: payload.category,
        counts: { openedCases: 3, currentlyClosedCases: 1 },
      }),
    exportReportCsv: async () => {
      throw new WorkspaceServiceError('NOT_FOUND', 404, 'CSV export unavailable');
    },
  };

  h.render(props);
  let tree = await h.settle();

  // Initial URL reportId loaded automatically
  assert.ok(collectText(tree).includes('Phát hiện & cảnh báo (DETECTION)'));
  assert.ok(syncedUrls.includes(REPORT_A));

  // Changing filter category must NOT relabel currently displayed DETECTION report
  findNodes(tree, (n) => n.type === 'select' && n.props?.id === 'report-category')[0].props.onChange({
    target: { value: 'INVESTIGATION' },
  });
  tree = await h.settle();
  const activeCard = findNodes(tree, (n) => n.props?.['data-testid'] === 'active-enterprise-report')[0];
  assert.ok(collectText(activeCard).includes('Phát hiện & cảnh báo (DETECTION)'));
  assert.ok(collectText(activeCard).includes('Bộ lọc phía trên đang khác với thông số của báo cáo đang hiển thị'));

  // Clicking CSV download surfaces 404 error cleanly
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải CSV'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('CSV export unavailable'));

  // Generating new report opens confirmation dialog -> creates REPORT_B & syncs URL
  findNodes(tree, (n) => n.type === 'form')[0].props.onSubmit({ preventDefault() {} });
  tree = await h.settle();
  const confirmBtn = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận tạo báo cáo'))[0];
  await confirmBtn.props.onClick();
  tree = await h.settle();
  assert.equal(syncedUrls[syncedUrls.length - 1], REPORT_B);

  // Rapid lookup: start slow REPORT_B lookup then look up 404 ID -> stale REPORT_B resolution must be ignored
  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'report-lookup-id')[0].props.onChange({
    target: { value: REPORT_B },
  });
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && n.props?.id === 'report-lookup-submit')[0].props.onClick();

  findNodes(tree, (n) => n.type === 'input' && n.props?.id === 'report-lookup-id')[0].props.onChange({
    target: { value: '99999999-9999-4999-8999-999999999999' },
  });
  tree = await h.settle();
  await findNodes(tree, (n) => n.type === 'button' && n.props?.id === 'report-lookup-submit')[0].props.onClick();
  tree = await h.settle();

  resolveReportB(makeReport({ id: REPORT_B, counts: { openedCases: 888 } }));
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Không tìm thấy báo cáo theo mã đã yêu cầu'));
  assert.equal(collectText(tree).includes('888'), false);
  h.cleanupAll();
});
