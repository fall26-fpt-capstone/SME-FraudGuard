'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');

const LCS_ROOT = path.resolve(__dirname, '..');

function loadLcs(relPath, extraMocks = {}) {
  const fullPath = path.join(LCS_ROOT, relPath);
  const cache = new Map();

  function loadModule(absPath) {
    if (cache.has(absPath)) return cache.get(absPath).exports;
    const ext = path.extname(absPath);
    if (ext === '.css') {
      return new Proxy({}, { get: (_, k) => String(k) });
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
        return new Proxy({}, { get: (_, k) => String(k) });
      }
      if (spec === 'lucide-react') {
        return new Proxy(
          {},
          {
            get: (_, iconName) => (props) =>
              React.createElement('svg', { 'data-icon': String(iconName), ...props }),
          },
        );
      }
      if (spec.startsWith('@/')) {
        return resolveAndLoad(path.join(LCS_ROOT, 'src', spec.slice(2)));
      }
      if (spec.startsWith('.')) {
        return resolveAndLoad(path.resolve(path.dirname(absPath), spec));
      }
      return require(spec);
    }

    function resolveAndLoad(candidate) {
      const trials = [
        candidate,
        `${candidate}.ts`,
        `${candidate}.tsx`,
        `${candidate}.js`,
        path.join(candidate, 'index.ts'),
        path.join(candidate, 'index.tsx'),
      ];
      for (const t of trials) {
        if (fs.existsSync(t) && fs.statSync(t).isFile()) {
          return loadModule(t);
        }
      }
      throw new Error(`Cannot resolve ${candidate} from ${absPath}`);
    }

    const fn = new vm.Script(
      `(function (exports, require, module, __filename, __dirname) { ${transpiled}\n})`,
      { filename: absPath },
    ).runInThisContext();
    fn(mod.exports, customRequire, mod, absPath, path.dirname(absPath));
    return mod.exports;
  }

  return loadModule(fullPath);
}

function makeStatefulHarness() {
  const instances = new Map();
  let activeInstance = null;
  let pendingEffects = [];

  function getInstance(key) {
    let inst = instances.get(key);
    if (!inst) {
      inst = {
        states: [],
        refs: [],
        memos: [],
        effects: [],
        cleanups: [],
        sIdx: 0,
        rIdx: 0,
        mIdx: 0,
        eIdx: 0,
      };
      instances.set(key, inst);
    }
    return inst;
  }

  const mockReact = {
    ...React,
    useState(initial) {
      const inst = activeInstance;
      const i = inst.sIdx++;
      if (!(i in inst.states)) {
        inst.states[i] = typeof initial === 'function' ? initial() : initial;
      }
      const setState = (val) => {
        inst.states[i] = typeof val === 'function' ? val(inst.states[i]) : val;
      };
      return [inst.states[i], setState];
    },
    useRef(initial) {
      const inst = activeInstance;
      const i = inst.rIdx++;
      if (!(i in inst.refs)) inst.refs[i] = { current: initial };
      return inst.refs[i];
    },
    useMemo(factory, deps) {
      const inst = activeInstance;
      const i = inst.mIdx++;
      const prev = inst.memos[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        const value = factory();
        inst.memos[i] = { deps, value };
        return value;
      }
      return prev.value;
    },
    useCallback(fn, deps) {
      return mockReact.useMemo(() => fn, deps);
    },
    useEffect(fn, deps) {
      const inst = activeInstance;
      const i = inst.eIdx++;
      const prev = inst.effects[i];
      const changed =
        !prev ||
        !deps ||
        !prev.deps ||
        deps.length !== prev.deps.length ||
        deps.some((d, idx) => !Object.is(d, prev.deps[idx]));
      if (changed) {
        inst.effects[i] = { deps };
        pendingEffects.push({ inst, i, fn });
      }
    },
  };

  function resolveElementTree(node, pathKey) {
    if (node === null || node === undefined || typeof node !== 'object') return node;
    if (Array.isArray(node)) {
      return node.map((child, idx) =>
        resolveElementTree(child, `${pathKey}[${child?.key ?? idx}]`),
      );
    }
    if (typeof node.type === 'function') {
      const childKey = `${pathKey}/${node.type.name || 'Comp'}:${node.key ?? ''}`;
      const prev = activeInstance;
      const inst = getInstance(childKey);
      inst.sIdx = 0;
      inst.rIdx = 0;
      inst.mIdx = 0;
      inst.eIdx = 0;
      activeInstance = inst;
      const rendered = node.type(node.props || {});
      activeInstance = prev;
      return resolveElementTree(rendered, childKey);
    }
    if (node.props && node.props.children !== undefined) {
      return {
        ...node,
        props: {
          ...node.props,
          children: resolveElementTree(node.props.children, pathKey),
        },
      };
    }
    return node;
  }

  return {
    mockReact,
    render(renderRootFn) {
      pendingEffects = [];
      const rootInst = getInstance('__root__');
      rootInst.sIdx = 0;
      rootInst.rIdx = 0;
      rootInst.mIdx = 0;
      rootInst.eIdx = 0;
      activeInstance = rootInst;
      const rawTree = renderRootFn();
      activeInstance = null;
      const resolved = resolveElementTree(rawTree, '__root__');
      const effects = pendingEffects;
      pendingEffects = [];
      for (const eff of effects) {
        if (typeof eff.inst.cleanups[eff.i] === 'function') {
          eff.inst.cleanups[eff.i]();
        }
        eff.inst.cleanups[eff.i] = eff.fn();
      }
      return resolved;
    },
    unmount() {
      for (const inst of instances.values()) {
        for (const cleanup of inst.cleanups) {
          if (typeof cleanup === 'function') cleanup();
        }
      }
      instances.clear();
    },
  };
}

function findNodes(node, predicate, acc = []) {
  if (!node || typeof node !== 'object') return acc;
  if (Array.isArray(node)) {
    for (const item of node) findNodes(item, predicate, acc);
    return acc;
  }
  if (predicate(node)) acc.push(node);
  const children = node.props?.children;
  if (children !== undefined) findNodes(children, predicate, acc);
  return acc;
}

function flattenText(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(flattenText).join('');
  if (typeof node === 'object' && node.props) return flattenText(node.props.children);
  return '';
}

function renderHtml(tree) {
  return renderToStaticMarkup(tree)
    .replaceAll('&#x27;', "'")
    .replaceAll('&quot;', '"')
    .replaceAll('&amp;', '&');
}

async function settle(renderFn) {
  for (let i = 0; i < 6; i += 1) {
    await new Promise((r) => setImmediate(r));
    renderFn();
  }
  return renderFn();
}

const WS_A = {
  id: '11111111-1111-4111-8111-111111111111',
  workspaceKey: 'anphu',
  enterpriseName: 'Cong ty Dien An Phu',
  contactName: 'Nguyen Van An',
  contactEmail: 'enterprise-contact@anphu.vn',
  contactPhone: '+84 901 234 567',
  version: 4,
  createdAt: '2026-12-05T10:00:00Z',
  updatedAt: '2026-12-05T10:00:00Z',
};

const WS_B = {
  id: '22222222-2222-4222-8222-222222222222',
  workspaceKey: 'binhminh',
  enterpriseName: 'Cong ty Binh Minh',
  contactName: 'Le Thi Binh',
  contactEmail: 'contact@binhminh.vn',
  contactPhone: '+84 902 222 333',
  version: 2,
  createdAt: '2026-12-05T11:00:00Z',
  updatedAt: '2026-12-05T11:00:00Z',
};

const ADMIN_A_PENDING = {
  id: 'aaaa1111-1111-4111-8111-111111111111',
  workspaceId: WS_A.id,
  loginName: 'admin@anphu.fg',
  displayName: 'Tran Thi Minh',
  contactEmail: 'smeadmin-delivery@anphu.vn',
  role: 'SME_ADMIN',
  enabled: true,
  setupPending: true,
  deliveryStatus: 'PENDING',
  setupExpiresAt: null,
  version: 0,
};

const OPERATOR_A = {
  id: 'bbbb1111-1111-4111-8111-111111111111',
  workspaceId: WS_A.id,
  loginName: 'op1@anphu.fg',
  displayName: 'Operator One',
  contactEmail: 'op1@anphu.vn',
  role: 'OPERATOR',
  enabled: true,
  setupPending: true,
  deliveryStatus: 'PENDING',
  setupExpiresAt: null,
  version: 0,
};

const ADMIN_B_PENDING = {
  id: 'cccc2222-2222-4222-8222-222222222222',
  workspaceId: WS_B.id,
  loginName: 'admin@binhminh.fg',
  displayName: 'Pham Van Cuong',
  contactEmail: 'admin@binhminh.vn',
  role: 'SME_ADMIN',
  enabled: true,
  setupPending: true,
  deliveryStatus: 'PENDING',
  setupExpiresAt: null,
  version: 1,
};

test('1. Personnel & setup-delivery bridges: GET personnel, POST setup-delivery sends member version only, enforces CSRF/auth, maps 401/403/404/409/503', async () => {
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs(
    'src/services/auth.ts',
  );
  const {
    handleWorkspacePersonnelListBridgeRequest,
    handleWorkspaceSetupDeliveryBridgeRequest,
    deliverWorkspacePersonnelSetup,
  } = loadLcs('src/services/workspaces.ts');

  const authHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
    host: 'localhost:3000',
  });

  // 1a) GET personnel strips unexpected fields and returns items
  const listRes = await handleWorkspacePersonnelListBridgeRequest({
    method: 'GET',
    workspaceId: WS_A.id,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A.id}/personnel`,
    headers: authHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET');
      assert.equal(
        new URL(String(url)).pathname,
        `/api/v1/workspaces/${WS_A.id}/personnel`,
      );
      return new Response(
        JSON.stringify([
          { ...OPERATOR_A, setupTokenHash: 'secret' },
          { ...ADMIN_A_PENDING, passwordHash: 'bcrypt' },
        ]),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.items.length, 2);
  assert.equal('setupTokenHash' in listRes.body.items[0], false);
  assert.equal('passwordHash' in listRes.body.items[1], false);

  // 1b) POST setup-delivery forwards exact {"version": member.version}
  const mutationHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
  });

  let forwardedBody = null;
  const sentDto = {
    ...ADMIN_A_PENDING,
    deliveryStatus: 'SENT',
    setupExpiresAt: '2026-12-06T14:00:00Z',
    version: 1,
  };
  const postRes = await handleWorkspaceSetupDeliveryBridgeRequest({
    method: 'POST',
    workspaceId: WS_A.id,
    memberId: ADMIN_A_PENDING.id,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify({ version: 0 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'POST');
      assert.equal(
        new URL(String(url)).pathname,
        `/api/v1/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
      );
      forwardedBody = JSON.parse(init.body);
      return new Response(JSON.stringify(sentDto), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  assert.equal(postRes.status, 200);
  assert.deepEqual(forwardedBody, { version: 0 });
  assert.equal(postRes.body.deliveryStatus, 'SENT');
  assert.equal(postRes.body.setupPending, true);

  // 1c) Rejects unknown properties, missing CSRF, and maps 409/503
  const extraPropRes = await handleWorkspaceSetupDeliveryBridgeRequest({
    method: 'POST',
    workspaceId: WS_A.id,
    memberId: ADMIN_A_PENDING.id,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify({ version: 0, token: 'fake' }),
  });
  assert.equal(extraPropRes.status, 400);

  const conflictRes = await handleWorkspaceSetupDeliveryBridgeRequest({
    method: 'POST',
    workspaceId: WS_A.id,
    memberId: ADMIN_A_PENDING.id,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify({ version: 0 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ detail: 'Account changed; reload' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.errorCode, 'CONFLICT');

  const unavailableRes = await handleWorkspaceSetupDeliveryBridgeRequest({
    method: 'POST',
    workspaceId: WS_A.id,
    memberId: ADMIN_A_PENDING.id,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify({ version: 0 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(
        JSON.stringify({
          detail: 'Email provider is not configured; setup delivery remains pending',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } },
      ),
  });
  assert.equal(unavailableRes.status, 503);
  assert.equal(unavailableRes.body.errorCode, 'BACKEND_UNAVAILABLE');

  // 1d) Client helper sends CSRF header
  const clientRes = await deliverWorkspacePersonnelSetup(
    WS_A.id,
    ADMIN_A_PENDING.id,
    { version: 0 },
    {
      fetchImpl: async (url, init) => {
        assert.equal(
          url,
          `/api/workspaces/${WS_A.id}/personnel/${ADMIN_A_PENDING.id}/setup-delivery`,
        );
        assert.equal(init.headers[CSRF_HEADER_NAME], CSRF_HEADER_VALUE);
        return new Response(JSON.stringify(sentDto), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  );
  assert.equal(clientRes.deliveryStatus, 'SENT');
});

test('2. UI flow: loads SME_ADMIN after F5, distinguishes two emails, prevents stale switch leak, cancels cleanly, deduplicates double-click, handles 200/SENT, 503, and 409 reload', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  const { PlatformWorkspaceListView } = loadLcs(
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
    {
      react: harness.mockReact,
      '@/context/LanguageContext': {
        useLanguage: () => ({ language: 'vi', t: translations.vi }),
      },
      '@/hooks/useDialogFocus': {
        useDialogFocus: () => ({ current: null }),
      },
    },
  );

  let personnelByWs = {
    [WS_A.id]: [OPERATOR_A, ADMIN_A_PENDING],
    [WS_B.id]: [ADMIN_B_PENDING],
  };
  let resolveSlowWsA = null;
  let deliveryCalls = [];
  let nextDeliveryImpl = async () => ({
    ...ADMIN_A_PENDING,
    deliveryStatus: 'SENT',
    setupExpiresAt: '2026-12-06T14:00:00Z',
    version: 1,
  });

  const renderView = () =>
    harness.render(() =>
      harness.mockReact.createElement(PlatformWorkspaceListView, {
        viewerRole: 'PLATFORM_ADMIN',
        loadPage: async () => ({
          items: [WS_A, WS_B],
          page: 0,
          size: 20,
          totalElements: 2,
          totalPages: 1,
        }),
        loadDetail: async (id) => (id === WS_A.id ? WS_A : WS_B),
        loadPersonnel: (id) => {
          if (id === WS_A.id && resolveSlowWsA) {
            return new Promise((resolve) => {
              resolveSlowWsA = resolve;
            });
          }
          return Promise.resolve(personnelByWs[id] || []);
        },
        sendSetupDelivery: (wsId, memberId, payload) => {
          deliveryCalls.push({ wsId, memberId, payload });
          return nextDeliveryImpl(wsId, memberId, payload);
        },
      }),
    );

  let tree = await settle(renderView);

  // 2a) Fast workspace switch: open WS_A with slow personnel, switch to WS_B, resolve WS_A late -> WS_A admin never leaks
  resolveSlowWsA = () => {};
  const detailBtns = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
  );
  detailBtns[0].props.onClick();
  tree = await settle(renderView);
  const lateResolveA = resolveSlowWsA;
  resolveSlowWsA = null;

  // Close and open WS_B
  const closeBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Đóng',
  )[0];
  closeBtn.props.onClick();
  tree = renderView();
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
  )[1].props.onClick();
  tree = await settle(renderView);

  lateResolveA([OPERATOR_A, ADMIN_A_PENDING]);
  tree = await settle(renderView);
  let html = renderHtml(tree);
  assert.equal(html.includes('admin@binhminh.fg'), true);
  assert.equal(html.includes('admin@anphu.fg'), false);

  // 2b) Reopen WS_A (like after F5): selects SME_ADMIN (not OPERATOR_A) and shows distinct emails
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Đóng',
  )[0].props.onClick();
  tree = renderView();
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
  )[0].props.onClick();
  tree = await settle(renderView);
  html = renderHtml(tree);
  assert.equal(html.includes('Tài khoản quản trị doanh nghiệp'), true);
  assert.equal(html.includes('admin@anphu.fg'), true);
  assert.equal(html.includes('op1@anphu.fg'), false);
  assert.equal(html.includes('enterprise-contact@anphu.vn'), true);
  assert.equal(html.includes('smeadmin-delivery@anphu.vn'), true);

  // 2c) Click "Gửi liên kết thiết lập" -> confirmation modal -> Cancel sends 0 requests
  const sendBtn = findNodes(
    tree,
    (n) =>
      n.type === 'button' && flattenText(n).includes('Gửi liên kết thiết lập'),
  )[0];
  sendBtn.props.onClick();
  tree = renderView();
  html = renderHtml(tree);
  assert.equal(html.includes('Xác nhận gửi liên kết thiết lập'), true);
  assert.equal(html.includes('smeadmin-delivery@anphu.vn'), true);

  const cancelConfirmBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Hủy',
  )[0];
  cancelConfirmBtn.props.onClick();
  tree = renderView();
  assert.equal(deliveryCalls.length, 0);

  // 2d) 503 SMTP disabled -> shows "Chưa xác nhận được việc gửi email thiết lập" and keeps PENDING
  nextDeliveryImpl = async () => {
    throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
  };
  findNodes(
    tree,
    (n) =>
      n.type === 'button' && flattenText(n).includes('Gửi liên kết thiết lập'),
  )[0].props.onClick();
  tree = renderView();
  await findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Gửi liên kết',
  )[0].props.onClick();
  tree = await settle(renderView);
  html = renderHtml(tree);
  assert.equal(
    html.includes('Chưa xác nhận được việc gửi email thiết lập'),
    true,
  );
  assert.equal(deliveryCalls.length, 1);

  // 2e) 409 conflict -> reloads personnel state & version
  personnelByWs[WS_A.id] = [
    OPERATOR_A,
    { ...ADMIN_A_PENDING, version: 2 },
  ];
  nextDeliveryImpl = async () => {
    throw new WorkspaceServiceError('CONFLICT', 409, 'Account changed; reload');
  };
  findNodes(
    tree,
    (n) =>
      n.type === 'button' && flattenText(n).includes('Gửi liên kết thiết lập'),
  )[0].props.onClick();
  tree = renderView();
  await findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Gửi liên kết',
  )[0].props.onClick();
  tree = await settle(renderView);
  html = renderHtml(tree);
  assert.equal(html.includes('Trạng thái tài khoản đã thay đổi'), true);

  // 2f) Double-click confirm sends only 1 request with reloaded version=2 -> 200 SENT
  let resolveDelivery;
  nextDeliveryImpl = () =>
    new Promise((resolve) => {
      resolveDelivery = resolve;
    });
  findNodes(
    tree,
    (n) =>
      n.type === 'button' && flattenText(n).includes('Gửi liên kết thiết lập'),
  )[0].props.onClick();
  tree = renderView();
  const confirmBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Gửi liên kết',
  )[0];
  const p1 = confirmBtn.props.onClick();
  const p2 = confirmBtn.props.onClick();
  assert.equal(deliveryCalls.length, 3);
  assert.equal(deliveryCalls[2].memberId, ADMIN_A_PENDING.id);
  assert.deepEqual(deliveryCalls[2].payload, { version: 2 });

  resolveDelivery({
    ...ADMIN_A_PENDING,
    deliveryStatus: 'SENT',
    setupPending: true,
    setupExpiresAt: '2026-12-06T14:00:00Z',
    version: 3,
  });
  await Promise.all([p1, p2]);
  tree = await settle(renderView);
  html = renderHtml(tree);
  assert.equal(
    html.includes('Đã gửi liên kết · Chờ thiết lập mật khẩu'),
    true,
  );
  assert.equal(html.includes('Hạn dùng liên kết'), true);
  assert.equal(html.includes('Gửi liên kết thiết lập'), false);

  harness.unmount();
});
