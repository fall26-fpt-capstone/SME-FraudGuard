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

function createHarness(lang = 'vi', extraMocks = {}) {
  const states = [];
  const refs = [];
  const effects = [];
  let stateCursor = 0;
  let refCursor = 0;
  let effectCursor = 0;
  let currentProps = null;
  let tree = null;
  let Component = () => null;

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

  const mod = loadLcs('src/components/fraudguard-dashboard/WorkspaceNotificationCenter.tsx', {
    react: mockReact,
    'react-dom': { createPortal: (node) => node },
    '@/context/LanguageContext': { useLanguage: () => ({ language: lang, setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    ...extraMocks,
  });
  Component = mod.WorkspaceNotificationCenter;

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

  return { render, settle, cleanupAll };
}

const ACC_1 = '11111111-1111-4111-8111-111111111111';
const ACC_2 = '22222222-2222-4222-8222-222222222222';
const NOTIF_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOTIF_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOTIF_C = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const REF_ALERT = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const REF_CASE = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';

function makeNotif(overrides = {}) {
  return {
    id: NOTIF_A,
    kind: 'ALERT_CREATED',
    referenceId: REF_ALERT,
    createdAt: '2026-12-07T10:00:00Z',
    readAt: null,
    ...overrides,
  };
}

function makeDelivery(overrides = {}) {
  return {
    notificationId: NOTIF_A,
    version: 1,
    status: 'SUBMITTED',
    attempts: 1,
    nextAttemptAt: null,
    submittedAt: '2026-12-07T10:01:00Z',
    failureCode: null,
    ...overrides,
  };
}

test('4 notification & email delivery bridges enforce auth/CSRF, strict retry payload, and response parsing', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const getHeaders = new Headers({ cookie: 'fg_access_token=jwt-op', host: 'localhost:3000' });
  const postHeaders = new Headers({
    cookie: 'fg_access_token=jwt-op',
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    'x-fraudguard-csrf': '1',
  });

  const calls = [];
  const fetchMock = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, method: init.method || 'GET', body: init.body });
    if (u.includes('/api/v1/notifications?page=0&size=20')) {
      return new Response(
        JSON.stringify({ items: [makeNotif()], page: 0, size: 20, totalElements: 1, totalPages: 1 }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (u.endsWith(`/api/v1/notifications/${NOTIF_A}/read`) && init.method === 'POST') {
      return new Response(
        JSON.stringify(makeNotif({ readAt: '2026-12-07T10:05:00Z' })),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (u.endsWith(`/api/v1/notifications/${NOTIF_A}/email/retry`) && init.method === 'POST') {
      return new Response(
        JSON.stringify(makeDelivery({ version: 2, status: 'PENDING', attempts: 0, submittedAt: null })),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    if (u.endsWith(`/api/v1/notifications/${NOTIF_A}/email`)) {
      return new Response(
        JSON.stringify(makeDelivery({ status: 'FAILED', attempts: 5, submittedAt: null, failureCode: 'DELIVERY_FAILED' })),
        { status: 200, headers: { 'content-type': 'application/json' } },
      );
    }
    throw new Error(`Unexpected URL: ${u}`);
  };

  // 1. GET /notifications
  let res = await svc.handleWorkspaceNotificationsListBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    requestUrl: 'http://localhost:3000/api/notifications?page=0&size=20',
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.items.length, 1);

  // 2. POST /notifications/{id}/read
  res = await svc.handleWorkspaceNotificationReadBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    notificationId: NOTIF_A,
    requestUrl: `http://localhost:3000/api/notifications/${NOTIF_A}/read`,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.readAt, '2026-12-07T10:05:00Z');

  // 3. GET /notifications/{id}/email
  res = await svc.handleWorkspaceNotificationEmailBridgeRequest({
    method: 'GET',
    headers: getHeaders,
    notificationId: NOTIF_A,
    requestUrl: `http://localhost:3000/api/notifications/${NOTIF_A}/email`,
    backendOrigin: 'http://127.0.0.1:8080',
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.status, 'FAILED');

  // 4. POST /notifications/{id}/email/retry (rejects unknown fields, accepts { version })
  const badRetry = await svc.handleWorkspaceNotificationEmailRetryBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    notificationId: NOTIF_A,
    requestUrl: `http://localhost:3000/api/notifications/${NOTIF_A}/email/retry`,
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () => JSON.stringify({ version: 1, extra: true }),
    fetchImpl: fetchMock,
  });
  assert.equal(badRetry.status, 400);

  res = await svc.handleWorkspaceNotificationEmailRetryBridgeRequest({
    method: 'POST',
    headers: postHeaders,
    notificationId: NOTIF_A,
    requestUrl: `http://localhost:3000/api/notifications/${NOTIF_A}/email/retry`,
    backendOrigin: 'http://127.0.0.1:8080',
    readBodyText: async () => JSON.stringify({ version: 1 }),
    fetchImpl: fetchMock,
  });
  assert.equal(res.status, 200);
  assert.equal(res.body.version, 2);
  assert.equal(res.body.status, 'PENDING');
  assert.equal(calls.length, 4);
});

test('WorkspaceNotificationCenter handles pagination, honest unread count, mark-read, SMTP submitted clarity, retry + 409, and missing email', async () => {
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const h = createHarness('vi', { '@/services/workspaces': svc });

  let deliveryVersion = 3;
  let deliveryStatus = 'FAILED';
  let navigatedAlertId = null;
  let retryCalls = 0;
  let currentPage = 0;

  const props = {
    accountId: ACC_1,
    viewerRole: 'OPERATOR',
    onNavigateToAlert: (id) => {
      navigatedAlertId = id;
    },
    onNavigateToCase: () => {},
    loadNotifications: async (page) => {
      currentPage = page;
      if (page === 0) {
        return {
          items: [
            makeNotif({ id: NOTIF_A, kind: 'ALERT_CREATED', referenceId: REF_ALERT, readAt: null }),
            makeNotif({ id: NOTIF_B, kind: 'REPORT_SUBMITTED', referenceId: REF_CASE, readAt: '2026-12-07T09:00:00Z' }),
          ],
          page: 0,
          size: 20,
          totalElements: 25,
          totalPages: 2,
        };
      }
      return {
        items: [makeNotif({ id: NOTIF_C, kind: 'UNKNOWN_FUTURE_KIND', referenceId: REF_CASE, readAt: null })],
        page: 1,
        size: 20,
        totalElements: 25,
        totalPages: 2,
      };
    },
    markRead: async (id) =>
      makeNotif({
        id,
        kind: id === NOTIF_C ? 'UNKNOWN_FUTURE_KIND' : 'ALERT_CREATED',
        referenceId: id === NOTIF_C ? REF_CASE : REF_ALERT,
        readAt: '2026-12-07T11:00:00Z',
      }),
    loadEmailDelivery: async (id) => {
      if (id === NOTIF_B) {
        return makeDelivery({ notificationId: NOTIF_B, status: 'SUBMITTED', attempts: 1 });
      }
      if (id === NOTIF_C) {
        throw new WorkspaceServiceError('NOT_FOUND', 404, 'Email delivery not found');
      }
      return makeDelivery({
        notificationId: NOTIF_A,
        version: deliveryVersion,
        status: deliveryStatus,
        attempts: deliveryStatus === 'FAILED' ? 5 : 0,
        failureCode: deliveryStatus === 'FAILED' ? 'DELIVERY_FAILED' : null,
        submittedAt: null,
      });
    },
    retryEmailDelivery: async (_id, payload) => {
      retryCalls += 1;
      if (retryCalls === 1) {
        throw new WorkspaceServiceError('CONFLICT', 409, 'Delivery changed; reload');
      }
      assert.equal(payload.version, 4);
      deliveryStatus = 'PENDING';
      deliveryVersion = 5;
      return makeDelivery({
        notificationId: NOTIF_A,
        version: 5,
        status: 'PENDING',
        attempts: 0,
        failureCode: null,
        submittedAt: null,
      });
    },
  };

  h.render(props);
  let tree = await h.settle();

  // Bell must NOT display "1" when totalPages === 2
  const bellBtn = findNodes(tree, (n) => n.type === 'button' && n.props?.['aria-haspopup'] === 'dialog')[0];
  assert.ok(bellBtn);
  assert.equal(collectText(bellBtn).includes('1'), false);

  bellBtn.props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Trang 1: 1 chưa đọc'));

  // Select NOTIF_A -> marks read, loads FAILED email
  const detailBtnA = findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_A))[0];
  detailBtnA.props.onClick();
  tree = await h.settle();
  const txtA = collectText(tree);
  assert.ok(txtA.includes('Đã đọc lúc'));
  assert.ok(txtA.includes('DELIVERY_FAILED'));
  assert.ok(txtA.includes('Mở cảnh báo liên quan'));

  // First retry hits 409 -> locks retry until reloaded
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Gửi lại email'))[0].props.onClick();
  tree = await h.settle();
  const confirmBtn1 = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận gửi lại'))[0];
  await confirmBtn1.props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('(409)'));

  // Reload email status -> picks up version 4 -> retry succeeds
  deliveryVersion = 4;
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Tải lại trạng thái email'))[0].props.onClick();
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Gửi lại email'))[0].props.onClick();
  tree = await h.settle();
  const confirmBtn2 = findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Xác nhận gửi lại'))[0];
  await confirmBtn2.props.onClick();
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Đã đưa yêu cầu gửi lại email vào hàng đợi'));

  // Select NOTIF_B -> SUBMITTED clarifies SMTP only; case kind shows Open related case button
  const detailBtnB = findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_B))[0];
  detailBtnB.props.onClick();
  tree = await h.settle();
  const txtB = collectText(tree);
  assert.ok(txtB.includes('Đã bàn giao cho máy chủ email (SMTP)'));
  assert.ok(txtB.includes('không bảo đảm hộp thư đến'));
  assert.ok(txtB.includes('Mở hồ sơ liên quan'));
  assert.equal(txtB.includes('Màn hình hồ sơ điều tra chưa được nối trên nhánh hiện tại'), false);

  // Paginate to page 2 -> NOTIF_C has unknown kind & 404 missing email record
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Trang sau'))[0].props.onClick();
  tree = await h.settle();
  assert.equal(currentPage, 1);
  const detailBtnC = findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_C))[0];
  detailBtnC.props.onClick();
  tree = await h.settle();
  const txtC = collectText(tree);
  assert.ok(txtC.includes('Thông báo hệ thống'));
  assert.ok(txtC.includes('Thông báo này chưa có bản ghi gửi email'));

  // Navigate to alert from NOTIF_A on page 0
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Trang trước'))[0].props.onClick();
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_A))[0].props.onClick();
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && collectText(n).includes('Mở cảnh báo liên quan'))[0].props.onClick();
  assert.equal(navigatedAlertId, REF_ALERT);
  h.cleanupAll();
});

test('Stale email response on rapid A -> B switch and account switch are discarded', async () => {
  const h = createHarness('vi');
  let resolveEmailA;

  const props = {
    accountId: ACC_1,
    viewerRole: 'INVESTIGATOR',
    loadNotifications: async () => ({
      items: [
        makeNotif({ id: NOTIF_A, kind: 'INVESTIGATOR_ASSIGNED', referenceId: REF_CASE, readAt: '2026-12-07T09:00:00Z' }),
        makeNotif({ id: NOTIF_B, kind: 'ALERT_CREATED', referenceId: REF_ALERT, readAt: '2026-12-07T09:00:00Z' }),
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    }),
    loadEmailDelivery: async (id) => {
      if (id === NOTIF_A) {
        return new Promise((r) => {
          resolveEmailA = r;
        });
      }
      return makeDelivery({ notificationId: NOTIF_B, status: 'SUBMITTED', attempts: 1 });
    },
  };

  h.render(props);
  let tree = await h.settle();

  // Bell shows exact "0" unread on single page (none rendered when 0)
  findNodes(tree, (n) => n.type === 'button' && n.props?.['aria-haspopup'] === 'dialog')[0].props.onClick();
  tree = await h.settle();

  // Investigator must NOT see "Mở cảnh báo liên quan" for ALERT_CREATED
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_A))[0].props.onClick();
  tree = await h.settle();
  findNodes(tree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_B))[0].props.onClick();
  tree = await h.settle();

  assert.equal(collectText(tree).includes('Mở cảnh báo liên quan'), false);

  // Late A response (with FAILED) must NOT overwrite B's SUBMITTED status
  resolveEmailA(makeDelivery({ notificationId: NOTIF_A, status: 'FAILED', attempts: 5, failureCode: 'DELIVERY_FAILED' }));
  tree = await h.settle();
  assert.ok(collectText(tree).includes('Đã bàn giao cho máy chủ email (SMTP)'));
  assert.equal(collectText(tree).includes('DELIVERY_FAILED'), false);

  // Switching account closes modal & resets state
  h.render({ ...props, accountId: ACC_2 });
  tree = await h.settle();
  assert.equal(findNodes(tree, (n) => n.props?.role === 'dialog').length, 0);
  h.cleanupAll();
});

test('Case notifications navigate to role-scoped case page without extra mutations, reject invalid referenceId, and reopen same case cleanly', async () => {
  const { getDashboardPath } = loadLcs('src/routes/role-home.ts');
  assert.equal(getDashboardPath('Operator', 'active-cases'), '/fraud/active-cases');
  assert.equal(getDashboardPath('Investigator', 'active-cases'), '/fraud/active-cases');
  assert.equal(getDashboardPath('SME Admin', 'active-cases'), '/fraud/active-cases');

  // 1. Investigator opens unread case notification -> closes modal, calls onNavigateToCase(REF_CASE), does NOT call markRead
  let markReadCalls = 0;
  let navigatedCaseId = null;
  const hNotif = createHarness('vi');
  hNotif.render({
    accountId: ACC_1,
    viewerRole: 'INVESTIGATOR',
    onNavigateToCase: (cid) => {
      navigatedCaseId = cid;
    },
    loadNotifications: async () => ({
      items: [
        makeNotif({ id: NOTIF_A, kind: 'INVESTIGATOR_ASSIGNED', referenceId: REF_CASE, readAt: null }),
        makeNotif({ id: NOTIF_B, kind: 'REPORT_SUBMITTED', referenceId: 'not-a-valid-uuid', readAt: '2026-12-07T10:00:00Z' }),
      ],
      page: 0,
      size: 20,
      totalElements: 2,
      totalPages: 1,
    }),
    markRead: async () => {
      markReadCalls += 1;
      return makeNotif({ id: NOTIF_A, kind: 'INVESTIGATOR_ASSIGNED', referenceId: REF_CASE, readAt: '2026-12-07T11:00:00Z' });
    },
    loadEmailDelivery: async () => makeDelivery(),
    retryEmailDelivery: async () => makeDelivery(),
  });
  let nTree = await hNotif.settle();
  findNodes(nTree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Thông báo'))[0].props.onClick();
  nTree = await hNotif.settle();
  findNodes(nTree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_A))[0].props.onClick();
  nTree = await hNotif.settle();
  const openCaseBtn = findNodes(nTree, (n) => n.type === 'button' && collectText(n).includes('Mở hồ sơ liên quan'))[0];
  assert.ok(openCaseBtn);
  const callsBeforeNavigate = markReadCalls;
  openCaseBtn.props.onClick();
  nTree = await hNotif.settle();
  assert.equal(navigatedCaseId, REF_CASE);
  assert.equal(markReadCalls, callsBeforeNavigate, 'Case navigation must not trigger markRead or other mutations');
  assert.equal(findNodes(nTree, (n) => n.props?.role === 'dialog').length, 0, 'Notification modal must close so it does not cover case modal');

  // 2. Invalid referenceId -> no Open related case button, no navigation callback
  navigatedCaseId = null;
  findNodes(nTree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes('Thông báo'))[0].props.onClick();
  nTree = await hNotif.settle();
  findNodes(nTree, (n) => n.type === 'button' && String(n.props?.['aria-label'] || '').includes(NOTIF_B))[0].props.onClick();
  nTree = await hNotif.settle();
  assert.equal(findNodes(nTree, (n) => n.type === 'button' && collectText(n).includes('Mở hồ sơ liên quan')).length, 0);
  assert.ok(collectText(nTree).includes('Mã hồ sơ đính kèm thông báo không hợp lệ'));
  assert.equal(navigatedCaseId, null);
  hNotif.cleanupAll();

  // 3. WorkspaceCasesView re-opens the same caseId after closing detail modal when initialSelectedCaseNonce increments, and handles 403/404 cleanly
  const svc = loadLcs('src/services/workspaces.ts');
  const { WorkspaceServiceError } = svc;
  const casesStates = [];
  const casesRefs = [];
  const casesEffects = [];
  let cStateIdx = 0;
  let cRefIdx = 0;
  let cEffIdx = 0;
  let cProps = null;
  const mockCasesReact = {
    ...React,
    useState(init) {
      const idx = cStateIdx++;
      if (!(idx in casesStates)) casesStates[idx] = typeof init === 'function' ? init() : init;
      return [casesStates[idx], (v) => { casesStates[idx] = typeof v === 'function' ? v(casesStates[idx]) : v; }];
    },
    useRef(init) {
      const idx = cRefIdx++;
      if (!(idx in casesRefs)) casesRefs[idx] = { current: init };
      return casesRefs[idx];
    },
    useCallback(fn) { return fn; },
    useMemo(fn) { return fn(); },
    useEffect(fn, deps) {
      const idx = cEffIdx++;
      const prev = casesEffects[idx];
      const changed = !prev || !deps || deps.length !== prev.deps.length || deps.some((d, i) => !Object.is(d, prev.deps[i]));
      if (changed) {
        if (prev && typeof prev.cleanup === 'function') prev.cleanup();
        casesEffects[idx] = { deps, cleanup: fn() };
      }
    },
  };
  const CasesCompMod = loadLcs('src/components/fraudguard-dashboard/WorkspaceCasesView.tsx', {
    react: mockCasesReact,
    '@/context/LanguageContext': { useLanguage: () => ({ language: 'vi', setLanguage: () => {} }) },
    '@/hooks/useDialogFocus': { useDialogFocus: () => ({ current: null }) },
    '@/services/workspaces': svc,
    'lucide-react': new Proxy({}, { get: (_, name) => () => React.createElement('svg', { 'data-icon': String(name) }) }),
  });
  const CasesView = CasesCompMod.WorkspaceCasesView;
  let shouldFail404 = false;
  const renderCases = async (p) => {
    cProps = p;
    for (let i = 0; i < 6; i++) {
      cStateIdx = 0;
      cRefIdx = 0;
      cEffIdx = 0;
      const t = CasesView(cProps);
      await Promise.resolve();
      await new Promise((r) => setTimeout(r, 0));
      if (i === 5) return t;
    }
  };
  const baseCasesProps = {
    workspaceId: '11111111-1111-4111-8111-111111111111',
    currentAccountId: ACC_1,
    viewerRole: 'INVESTIGATOR',
    initialSelectedCaseId: REF_CASE,
    initialSelectedCaseNonce: 1,
    loadCases: async () => ({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }),
    loadCaseDetail: async () => {
      if (shouldFail404) throw new WorkspaceServiceError('NOT_FOUND', 404, 'Case not found');
      return {
        id: REF_CASE,
        version: 1,
        title: 'Case From Notification',
        description: 'Opened via bell',
        status: 'INVESTIGATING',
        createdBy: ACC_1,
        assignedTo: ACC_1,
        conclusion: null,
        alertIds: [REF_ALERT],
        createdAt: '2026-12-08T00:00:00Z',
        updatedAt: '2026-12-08T00:00:00Z',
      };
    },
    loadCaseReports: async () => [],
    loadCaseHistory: async () => [],
    loadCaseAlerts: async () => [],
  };
  let cTree = await renderCases(baseCasesProps);
  assert.ok(collectText(cTree).includes('Case From Notification'));
  // Close detail modal
  const closeCaseBtn = findNodes(cTree, (n) => n.type === 'button' && collectText(n).includes('Đóng'))[0];
  closeCaseBtn.props.onClick();
  cTree = await renderCases(baseCasesProps);
  assert.equal(collectText(cTree).includes('Case From Notification'), false);
  // Re-open same REF_CASE via incremented initialSelectedCaseNonce (e.g. clicking notification again on same page)
  cTree = await renderCases({ ...baseCasesProps, initialSelectedCaseNonce: 2 });
  assert.ok(collectText(cTree).includes('Case From Notification'));
  // BE returns 404 when opening reassigned/deleted case -> clean error banner
  shouldFail404 = true;
  cTree = await renderCases({ ...baseCasesProps, initialSelectedCaseNonce: 3 });
  assert.ok(collectText(cTree).includes('Hồ sơ không tồn tại hoặc bạn không còn quyền truy cập'));
  for (const eff of casesEffects) {
    if (eff && typeof eff.cleanup === 'function') eff.cleanup();
  }
});
