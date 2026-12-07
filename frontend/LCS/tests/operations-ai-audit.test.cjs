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

const ACC_1 = '11111111-1111-4111-8111-111111111111';
const ACC_2 = '22222222-2222-4222-8222-222222222222';
const OBJ_1 = '33333333-3333-4333-8333-333333333333';
const EVT_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const EVT_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

function makeOperations(overrides = {}) {
  return {
    observedAt: '2026-12-08T01:00:00Z',
    from: '2026-12-01T00:00:00Z',
    to: '2026-12-08T00:00:00Z',
    database: 'AVAILABLE',
    ai: 'UNKNOWN',
    emailDispatcher: 'CONFIGURED',
    counts: {
      completedImports: 4,
      processingImports: 0,
      failedImports: 1,
      aiAttempts: 12,
      ruleAttempts: 8,
      fallbackAttempts: 2,
      enterprises: 5,
      activeEnterprises: 3,
      onboardingEnterprises: 2,
      recentHttpErrors: 1,
    },
    coverage: {
      database: 'Queries succeeded at observation time',
      ai: 'No live provider probe; fallback counts are historical evidence',
      errors: 'Retained import failures plus up to 1000 recent HTTP failures on this instance',
      imports: 'Current status of imports created in [from,to)',
      detection: 'Committed attempts created in [from,to)',
      enterprises: 'Current activation and onboarding totals, independent of requested period',
    },
    recentFailures: [
      {
        reference: OBJ_1,
        occurredAt: '2026-12-07T20:00:00Z',
        category: 'IMPORT',
        status: 500,
      },
    ],
    telemetryStartedAt: '2026-12-07T10:00:00Z',
    ...overrides,
  };
}

function makeAiConnection(overrides = {}) {
  return {
    enabled: true,
    configured: true,
    available: true,
    state: 'READY',
    modelVersion: 'iforest-2.1',
    version: 1,
    updatedAt: '2026-12-08T00:50:00Z',
    updatedBy: ACC_1,
    ...overrides,
  };
}

function makeAuditEvent(overrides = {}) {
  return {
    id: EVT_1,
    actorId: ACC_1,
    action: 'ENTERPRISE_REPORT_GENERATED',
    objectId: OBJ_1,
    occurredAt: '2026-12-08T00:40:00Z',
    ...overrides,
  };
}

test('4 bridges (operations, ai-connection GET/PUT, audit-events) validate 31-day range, strict PUT payload, and DTOs', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-admin', host: 'localhost:3000' });
  const putHeaders = new Headers({
    cookie: 'fg_access_token=jwt-admin',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const fetchMock = async (url, init = {}) => {
    const u = String(url);
    if (u.includes('/api/v1/platform/operations?')) {
      return new Response(JSON.stringify(makeOperations()), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.endsWith('/api/v1/platform/ai-connection') && init.method === 'PUT') {
      return new Response(JSON.stringify(makeAiConnection({ enabled: false, state: 'DISABLED', version: 2 })), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (u.endsWith('/api/v1/platform/ai-connection')) {
      return new Response(JSON.stringify(makeAiConnection()), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.includes('/api/v1/audit-events?page=0&size=20')) {
      return new Response(
        JSON.stringify({ items: [makeAuditEvent()], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  // 1. Operations > 31 days rejected
  const badRange = await svc.handlePlatformOperationsBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/operations?from=2026-10-01T00:00:00Z&to=2026-11-05T00:00:00Z',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(badRange.status, 400);

  let res = await svc.handlePlatformOperationsBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/operations?from=2026-12-01T00:00:00Z&to=2026-12-08T00:00:00Z',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.database, 'AVAILABLE');
  assert.equal(res.body.recentFailures.length, 1);

  // 2. AI connection GET & strict PUT
  res = await svc.handlePlatformAiConnectionGetBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/platform/ai-connection',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.state, 'READY');

  const badPut = await svc.handlePlatformAiConnectionUpdateBridgeRequest({
    method: 'PUT',
    headers: putHeaders,
    requestUrl: 'http://localhost:3000/api/platform/ai-connection',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () => JSON.stringify({ enabled: false, version: 1, url: 'https://evil.example' }),
    fetchImpl: fetchMock,
  });
  assert.equal(badPut.status, 400);

  res = await svc.handlePlatformAiConnectionUpdateBridgeRequest({
    method: 'PUT',
    headers: putHeaders,
    requestUrl: 'http://localhost:3000/api/platform/ai-connection',
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () => JSON.stringify({ enabled: false, version: 1 }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.state, 'DISABLED');
  assert.equal(res.body.version, 2);

  // 3. Audit events GET
  res = await svc.handleEnterpriseAuditEventsBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/audit-events?page=0&size=20',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.items[0].action, 'ENTERPRISE_REPORT_GENERATED');
});

test('PlatformOperationsView validates 31 days, handles AI toggle Cancel, 409 reload + confirm, and refreshes operations', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const h = createHarness(
    'src/components/fraudguard-dashboard/PlatformOperationsView.tsx',
    'PlatformOperationsView',
    'vi',
    { '@/services/workspaces': svc },
  );

  const { buildUtcMonitoringRangeFromLocalDates } = h.mod;
  assert.equal(buildUtcMonitoringRangeFromLocalDates('2026-11-01', '2026-12-05').reason, 'MAX_DAYS');
  assert.equal(buildUtcMonitoringRangeFromLocalDates('2026-12-05', '2026-12-01').reason, 'ORDER');
  assert.equal(buildUtcMonitoringRangeFromLocalDates('2026-12-01', '2026-12-31').dayCount, 31);

  let aiVersion = 1;
  let aiEnabled = true;
  let opsCalls = 0;
  let putCalls = 0;

  h.render({
    accountId: ACC_1,
    loadOperations: async () => {
      opsCalls += 1;
      return makeOperations({ recentFailures: [] });
    },
    loadAiConnection: async () =>
      makeAiConnection({
        enabled: aiEnabled,
        state: aiEnabled ? 'READY' : 'DISABLED',
        version: aiVersion,
      }),
    submitAiConnection: async (payload) => {
      putCalls += 1;
      if (putCalls === 1) {
        aiVersion = 2;
        throw new WorkspaceServiceError('CONFLICT', 409, 'AI connection changed; reload before saving');
      }
      assert.equal(payload.version, 2);
      assert.equal(payload.enabled, false);
      aiEnabled = false;
      aiVersion = 3;
      return makeAiConnection({ enabled: false, state: 'DISABLED', version: 3 });
    },
  });
  let tree = await h.settle();

  const initialTxt = collectText(tree);
  assert.ok(initialTxt.includes('Không thăm dò trực tiếp'));
  assert.ok(initialTxt.includes('Không có sự cố nào được ghi nhận'));

  // Open AI toggle confirm -> Cancel sends 0 PUTs
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt sử dụng AI'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('toàn nền tảng'));
  findNodes(tree, (n) => n.type === 'button' && collectText(n).trim() === 'Hủy')[0].props.onClick();
  tree = await h.settle();
  assert.equal(putCalls, 0);

  // Confirm -> 409 reloads version 2 -> confirm again -> succeeds & refreshes ops
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt sử dụng AI'))[0].props.onClick();
  tree = await h.settle();
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận cập nhật'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('(409)'));

  const opsBeforeSecondConfirm = opsCalls;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tắt sử dụng AI'))[0].props.onClick();
  tree = await h.settle();
  await findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận cập nhật'))[0].props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Đã tắt sử dụng AI toàn nền tảng'));
  assert.ok(opsCalls > opsBeforeSecondConfirm);
  h.cleanupAll();
});

test('EnterpriseAuditEventsView paginates, resolves actor names with UUID fallback, handles unknown actions, and discards stale responses on account switch', async () => {
  const h = createHarness(
    'src/components/fraudguard-dashboard/EnterpriseAuditEventsView.tsx',
    'EnterpriseAuditEventsView',
    'vi',
  );

  let resolveAcc1;
  let currentPage = 0;

  h.render({
    accountId: ACC_1,
    loadAuditEvents: async (page) => {
      currentPage = page;
      if (page === 0) {
        return new Promise((r) => {
          resolveAcc1 = r;
        });
      }
      return {
        items: [makeAuditEvent({ id: EVT_2, actorId: null, action: 'FUTURE_AUDIT_EVENT' })],
        page: 1,
        size: 20,
        totalElements: 21,
        totalPages: 2,
      };
    },
    loadMemberNames: async () => ({ [ACC_1]: 'sme.owner' }),
  });
  let tree = await h.settle();

  // Switch account before ACC_1 resolves
  h.render({
    accountId: ACC_2,
    loadAuditEvents: async (page) => {
      currentPage = page;
      if (page === 0) {
        return {
          items: [makeAuditEvent({ id: EVT_1, actorId: ACC_1, action: 'ENTERPRISE_REPORT_GENERATED' })],
          page: 0,
          size: 20,
          totalElements: 21,
          totalPages: 2,
        };
      }
      return {
        items: [makeAuditEvent({ id: EVT_2, actorId: null, action: 'FUTURE_AUDIT_EVENT' })],
        page: 1,
        size: 20,
        totalElements: 21,
        totalPages: 2,
      };
    },
    loadMemberNames: async () => ({ [ACC_1]: 'sme.owner' }),
  });
  tree = await h.settle();

  // Late ACC_1 response with stale marker must be ignored
  resolveAcc1({
    items: [makeAuditEvent({ id: EVT_1, action: 'STALE_ACC1_ACTION' })],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  });
  tree = await h.settle();
  const txt0 = collectText(tree);
  assert.equal(txt0.includes('STALE_ACC1_ACTION'), false);
  assert.ok(txt0.includes('Tạo báo cáo doanh nghiệp'));
  assert.ok(txt0.includes('sme.owner'));

  // Paginate to page 2 -> System actor & unknown action fallback
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Trang sau'))[0].props.onClick();
  tree = await h.settle();
  assert.equal(currentPage, 1);
  const txt1 = collectText(tree);
  assert.ok(txt1.includes('Hệ thống'));
  assert.ok(txt1.includes('FUTURE_AUDIT_EVENT'));
  h.cleanupAll();
});
