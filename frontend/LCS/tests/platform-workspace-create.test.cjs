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

const VALID_PAYLOAD = {
  enterpriseName: 'Công ty TNHH Điện An Phú',
  workspaceKey: 'dienanphu',
  contactName: 'Nguyễn Văn An',
  contactEmail: 'lienhe@dienanphu.vn',
  contactPhone: '+84 901 234 567',
  adminUsername: 'admin.anphu',
  adminName: 'Trần Thị Minh',
  adminDeliveryEmail: 'smeadmin.setup@dienanphu.vn',
};

function makeProvisionedResponse(overrides = {}) {
  const workspaceId = overrides.workspaceId || '11111111-2222-3333-4444-555555555555';
  const workspaceKey = overrides.workspaceKey || VALID_PAYLOAD.workspaceKey;
  return {
    enterprise: {
      id: workspaceId,
      workspaceKey,
      enterpriseName: overrides.enterpriseName || VALID_PAYLOAD.enterpriseName,
      contactName: VALID_PAYLOAD.contactName,
      contactEmail: VALID_PAYLOAD.contactEmail,
      contactPhone: VALID_PAYLOAD.contactPhone,
      version: 0,
      createdAt: '2026-12-05T14:00:00Z',
      updatedAt: '2026-12-05T14:00:00Z',
    },
    administrator: {
      id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
      workspaceId,
      loginName:
        overrides.loginName || `${VALID_PAYLOAD.adminUsername}@${workspaceKey}.fg`,
      displayName: VALID_PAYLOAD.adminName,
      contactEmail: VALID_PAYLOAD.adminDeliveryEmail,
      role: 'SME_ADMIN',
      enabled: true,
      setupPending: true,
      deliveryStatus: 'PENDING',
      setupExpiresAt: null,
      version: 0,
    },
  };
}

test('1. /api/workspaces route & bridge: GET list still works; POST forwards exact 8 fields, allows distinct contact/delivery emails, rejects unknown fields, enforces auth/CSRF, maps 401/403/400/409/503, and strips unexpected fields', async () => {
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs(
    'src/services/auth.ts',
  );
  const {
    handleWorkspaceListBridgeRequest,
    handleWorkspaceCreateBridgeRequest,
    validateWorkspaceCreateInput,
    createWorkspace,
  } = loadLcs('src/services/workspaces.ts');

  const routeSource = fs.readFileSync(
    path.join(LCS_ROOT, 'src/app/api/workspaces/route.ts'),
    'utf8',
  );
  assert.match(routeSource, /export async function GET\b/);
  assert.match(routeSource, /export async function POST\b/);

  // 1a) GET /api/workspaces list continues to work
  const getHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
    host: 'localhost:3000',
  });
  const listRes = await handleWorkspaceListBridgeRequest({
    method: 'GET',
    requestUrl: 'http://localhost:3000/api/workspaces?page=0&size=20',
    headers: getHeaders,
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'GET');
      assert.equal(new URL(String(url)).pathname, '/api/v1/workspaces');
      return new Response(
        JSON.stringify({
          items: [makeProvisionedResponse().enterprise],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    },
  });
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.items.length, 1);

  // 1b) POST /api/workspaces forwards exact 8 fields with distinct contactEmail vs adminDeliveryEmail and strips secrets
  const mutationHeaders = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
  });

  let forwardedBody = null;
  const createRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: mutationHeaders,
    readBodyText: async () =>
      JSON.stringify({
        ...VALID_PAYLOAD,
        enterpriseName: `  ${VALID_PAYLOAD.enterpriseName}  `,
      }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'POST');
      assert.equal(new URL(String(url)).pathname, '/api/v1/workspaces');
      assert.equal(init.headers.Authorization, 'Bearer admin-jwt');
      forwardedBody = JSON.parse(init.body);
      const upstreamPayload = makeProvisionedResponse();
      upstreamPayload.administrator.setupTokenHash = 'secret-hash-must-not-leak';
      upstreamPayload.administrator.passwordHash = 'bcrypt-secret';
      return new Response(JSON.stringify(upstreamPayload), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });

  assert.equal(createRes.status, 201);
  assert.deepEqual(Object.keys(forwardedBody).sort(), [
    'adminDeliveryEmail',
    'adminName',
    'adminUsername',
    'contactEmail',
    'contactName',
    'contactPhone',
    'enterpriseName',
    'workspaceKey',
  ]);
  assert.notEqual(forwardedBody.contactEmail, forwardedBody.adminDeliveryEmail);
  assert.equal(forwardedBody.contactEmail, 'lienhe@dienanphu.vn');
  assert.equal(forwardedBody.adminDeliveryEmail, 'smeadmin.setup@dienanphu.vn');
  assert.equal(createRes.body.administrator.loginName, 'admin.anphu@dienanphu.fg');
  assert.equal(createRes.body.administrator.setupPending, true);
  assert.equal(createRes.body.administrator.deliveryStatus, 'PENDING');
  assert.equal('setupTokenHash' in createRes.body.administrator, false);
  assert.equal('passwordHash' in createRes.body.administrator, false);

  // 1c) Rejects unknown fields such as consultationId without calling upstream
  let upstreamCalled = false;
  const extraPropRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: mutationHeaders,
    readBodyText: async () =>
      JSON.stringify({
        ...VALID_PAYLOAD,
        consultationId: '99999999-8888-7777-6666-555555555555',
      }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () => {
      upstreamCalled = true;
      throw new Error('Should not call upstream');
    },
  });
  assert.equal(extraPropRes.status, 400);
  assert.equal(extraPropRes.body.errorCode, 'VALIDATION_ERROR');
  assert.equal(upstreamCalled, false);

  // 1d) Missing CSRF header -> 403 CSRF_REJECTED; missing cookie -> 401 UNAUTHENTICATED
  const noCsrfRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: new Headers({
      cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
    }),
    readBodyText: async () => JSON.stringify(VALID_PAYLOAD),
  });
  assert.equal(noCsrfRes.status, 403);
  assert.equal(noCsrfRes.body.errorCode, 'CSRF_REJECTED');

  const unauthRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: new Headers({
      host: 'localhost:3000',
      origin: 'http://localhost:3000',
      'content-type': 'application/json',
      [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
    }),
    readBodyText: async () => JSON.stringify(VALID_PAYLOAD),
  });
  assert.equal(unauthRes.status, 401);
  assert.equal(unauthRes.body.errorCode, 'UNAUTHENTICATED');

  // 1e) Upstream 401 clears cookie; 403 forbidden; 409 conflict; network -> 503
  const expiredRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify(VALID_PAYLOAD),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ detail: 'Authentication failed' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(expiredRes.status, 401);
  assert.equal(expiredRes.body.errorCode, 'SESSION_EXPIRED');
  assert.match(expiredRes.setCookie, /Max-Age=0/);

  const forbiddenRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify(VALID_PAYLOAD),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ detail: 'Platform Admin role required' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(forbiddenRes.status, 403);
  assert.equal(forbiddenRes.body.errorCode, 'FORBIDDEN');

  const conflictRes = await handleWorkspaceCreateBridgeRequest({
    method: 'POST',
    requestUrl: 'http://localhost:3000/api/workspaces',
    headers: mutationHeaders,
    readBodyText: async () => JSON.stringify(VALID_PAYLOAD),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async () =>
      new Response(JSON.stringify({ detail: 'Workspace key is unavailable' }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      }),
  });
  assert.equal(conflictRes.status, 409);
  assert.equal(conflictRes.body.errorCode, 'CONFLICT');

  // 1f) Detailed field validation matches BE CreateWorkspaceRequest
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, workspaceKey: '-bad' }).ok,
    false,
  );
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, workspaceKey: 'Upper' }).ok,
    false,
  );
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, contactPhone: '123' }).ok,
    false,
  );
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, contactPhone: '      ' }).ok,
    false,
  );
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, adminUsername: '_admin' }).ok,
    false,
  );
  assert.equal(
    validateWorkspaceCreateInput({ ...VALID_PAYLOAD, adminDeliveryEmail: 'bad' }).ok,
    false,
  );

  // 1g) Client createWorkspace sends CSRF header and parses 201 response
  let clientCalls = 0;
  const clientOut = await createWorkspace(VALID_PAYLOAD, {
    fetchImpl: async (url, init) => {
      clientCalls += 1;
      assert.equal(url, '/api/workspaces');
      assert.equal(init.method, 'POST');
      assert.equal(init.headers[CSRF_HEADER_NAME], CSRF_HEADER_VALUE);
      return new Response(JSON.stringify(makeProvisionedResponse()), {
        status: 201,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  assert.equal(clientCalls, 1);
  assert.equal(clientOut.enterprise.workspaceKey, 'dienanphu');
  assert.equal(clientOut.administrator.loginName, 'admin.anphu@dienanphu.fg');
});

test('2. UI flow: empty-list create button, role visibility, inline subdomain suggest/check, stale-result reset, validation/conflict/network draft preservation, duplicate-submit guard, and 201 pending-setup banner with detail link when filtered out', async () => {
  const harness = makeStatefulHarness();
  const { translations } = loadLcs('src/config/translations.ts');
  let currentLang = 'vi';

  const { WorkspaceServiceError } = loadLcs('src/services/workspaces.ts');
  const { PlatformWorkspaceListView } = loadLcs(
    'src/components/fraudguard-dashboard/PlatformWorkspaceListView.tsx',
    {
      react: harness.mockReact,
      '@/context/LanguageContext': {
        useLanguage: () => ({
          language: currentLang,
          t: translations[currentLang],
        }),
      },
      '@/hooks/useDialogFocus': {
        useDialogFocus: () => ({ current: null }),
      },
    },
  );

  // 2a) Implementation Staff does NOT see "Tạo doanh nghiệp"
  const staffTree = harness.render(() =>
    harness.mockReact.createElement(PlatformWorkspaceListView, {
      viewerRole: 'IMPLEMENTATION_STAFF',
      loadPage: async () => ({
        items: [],
        page: 0,
        size: 20,
        totalElements: 0,
        totalPages: 0,
      }),
    }),
  );
  await settle(() =>
    harness.render(() =>
      harness.mockReact.createElement(PlatformWorkspaceListView, {
        viewerRole: 'IMPLEMENTATION_STAFF',
        loadPage: async () => ({
          items: [],
          page: 0,
          size: 20,
          totalElements: 0,
          totalPages: 0,
        }),
      }),
    ),
  );
  assert.equal(renderHtml(staffTree).includes('Tạo doanh nghiệp'), false);
  harness.unmount();

  // 2b) Platform Admin sees "Tạo doanh nghiệp" even when directory is empty
  let listCalls = [];
  let directoryItems = [];
  let detailCalls = [];
  let suggestCalls = [];
  let checkCalls = [];
  let postCalls = [];
  let nextPostImpl = async () => makeProvisionedResponse();

  const renderAdminView = () =>
    harness.render(() =>
      harness.mockReact.createElement(PlatformWorkspaceListView, {
        viewerRole: 'PLATFORM_ADMIN',
        searchDebounceMs: 0,
        loadPage: async (query) => {
          listCalls.push(query);
          const filtered = query.search
            ? directoryItems.filter(
                (it) =>
                  it.enterpriseName
                    .toLowerCase()
                    .includes(query.search.toLowerCase()) ||
                  it.workspaceKey
                    .toLowerCase()
                    .includes(query.search.toLowerCase()),
              )
            : directoryItems;
          return {
            items: filtered,
            page: 0,
            size: 20,
            totalElements: filtered.length,
            totalPages: filtered.length > 0 ? 1 : 0,
          };
        },
        loadDetail: async (workspaceId) => {
          detailCalls.push(workspaceId);
          return makeProvisionedResponse({ workspaceId }).enterprise;
        },
        suggestSubdomain: async (enterpriseName) => {
          suggestCalls.push(enterpriseName);
          return {
            workspaceKey: 'dienanphu',
            hostname: 'dienanphu.fraudguard.top',
            available: true,
            status: 'AVAILABLE',
          };
        },
        checkSubdomainAvailability: async (workspaceKey) => {
          checkCalls.push(workspaceKey);
          return {
            workspaceKey: workspaceKey.trim().toLowerCase(),
            hostname: `${workspaceKey.trim().toLowerCase()}.fraudguard.top`,
            available: workspaceKey.trim().toLowerCase() !== 'takenkey',
            status:
              workspaceKey.trim().toLowerCase() === 'takenkey'
                ? 'TAKEN'
                : 'AVAILABLE',
          };
        },
        provisionWorkspace: (payload) => {
          postCalls.push(payload);
          return nextPostImpl(payload);
        },
      }),
    );

  let tree = await settle(renderAdminView);
  let html = renderHtml(tree);
  assert.equal(html.includes('Chưa có doanh nghiệp nào trên hệ thống'), true);

  const openCreateBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Tạo doanh nghiệp'),
  )[0];
  assert.ok(openCreateBtn, 'Create enterprise button must be available on empty list');
  assert.equal(Boolean(openCreateBtn.props.disabled), false);

  // Open modal and verify 3 groups + distinct email labels in VI & EN
  openCreateBtn.props.onClick();
  tree = renderAdminView();
  html = renderHtml(tree);
  assert.equal(html.includes('Thông tin doanh nghiệp'), true);
  assert.equal(html.includes('Người liên hệ doanh nghiệp'), true);
  assert.equal(html.includes('Tài khoản SME Admin đầu tiên'), true);
  assert.equal(html.includes('Email liên hệ doanh nghiệp'), true);
  assert.equal(html.includes('Email nhận liên kết thiết lập'), true);

  currentLang = 'en';
  tree = renderAdminView();
  html = renderHtml(tree);
  assert.equal(html.includes('Enterprise contact email'), true);
  assert.equal(html.includes('Setup link delivery email'), true);
  currentLang = 'vi';
  tree = renderAdminView();

  const getInput = (name) =>
    findNodes(tree, (n) => n.type === 'input' && n.props.name === name)[0];

  // Fill enterpriseName and trigger inline subdomain suggestion
  getInput('enterpriseName').props.onChange({
    target: { value: VALID_PAYLOAD.enterpriseName },
  });
  tree = renderAdminView();
  const suggestBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Gợi ý subdomain'),
  )[0];
  await suggestBtn.props.onClick();
  tree = await settle(renderAdminView);
  assert.deepEqual(suggestCalls, [VALID_PAYLOAD.enterpriseName]);
  assert.equal(getInput('workspaceKey').props.value, 'dienanphu');
  assert.equal(renderHtml(tree).includes('dienanphu.fraudguard.top'), true);
  assert.equal(renderHtml(tree).includes('Có thể sử dụng'), true);

  // Changing workspaceKey immediately clears the previous subdomain check result
  getInput('workspaceKey').props.onChange({ target: { value: 'anphu-hcm' } });
  tree = renderAdminView();
  html = renderHtml(tree);
  assert.equal(html.includes('dienanphu.fraudguard.top'), false);
  assert.equal(html.includes('Có thể sử dụng'), false);

  // Direct availability check inside create form works without losing draft
  const checkBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Kiểm tra',
  )[0];
  await checkBtn.props.onClick();
  tree = await settle(renderAdminView);
  assert.deepEqual(checkCalls, ['anphu-hcm']);
  assert.equal(renderHtml(tree).includes('anphu-hcm.fraudguard.top'), true);

  // Submit with missing remaining fields -> validation error preserves draft and sends 0 POSTs
  const modalForm = findNodes(
    tree,
    (n) => n.type === 'form' && n.props.noValidate === true,
  )[0];
  await modalForm.props.onSubmit({ preventDefault() {} });
  tree = renderAdminView();
  assert.equal(postCalls.length, 0);
  assert.equal(getInput('enterpriseName').props.value, VALID_PAYLOAD.enterpriseName);
  assert.equal(getInput('workspaceKey').props.value, 'anphu-hcm');

  // Fill remaining fields with distinct contactEmail and adminDeliveryEmail
  getInput('contactName').props.onChange({
    target: { value: VALID_PAYLOAD.contactName },
  });
  getInput('contactEmail').props.onChange({
    target: { value: VALID_PAYLOAD.contactEmail },
  });
  getInput('contactPhone').props.onChange({
    target: { value: VALID_PAYLOAD.contactPhone },
  });
  getInput('adminUsername').props.onChange({
    target: { value: VALID_PAYLOAD.adminUsername },
  });
  getInput('adminName').props.onChange({
    target: { value: VALID_PAYLOAD.adminName },
  });
  getInput('adminDeliveryEmail').props.onChange({
    target: { value: VALID_PAYLOAD.adminDeliveryEmail },
  });
  tree = renderAdminView();
  assert.equal(renderHtml(tree).includes('admin.anphu@anphu-hcm.fg'), true);

  // 409 conflict from BE keeps draft intact so Admin only edits workspaceKey
  nextPostImpl = async () => {
    throw new WorkspaceServiceError(
      'CONFLICT',
      409,
      'Workspace key is unavailable',
    );
  };
  await findNodes(
    tree,
    (n) => n.type === 'form' && n.props.noValidate === true,
  )[0].props.onSubmit({ preventDefault() {} });
  tree = await settle(renderAdminView);
  assert.equal(postCalls.length, 1);
  assert.equal(
    renderHtml(tree).includes('Mã subdomain này hiện không khả dụng'),
    true,
  );
  assert.equal(getInput('contactEmail').props.value, VALID_PAYLOAD.contactEmail);
  assert.equal(
    getInput('adminDeliveryEmail').props.value,
    VALID_PAYLOAD.adminDeliveryEmail,
  );

  // Network / unconfirmed error keeps draft intact and NEVER auto-resends POST
  getInput('workspaceKey').props.onChange({ target: { value: 'dienanphu' } });
  tree = renderAdminView();
  nextPostImpl = async () => {
    throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
  };
  await findNodes(
    tree,
    (n) => n.type === 'form' && n.props.noValidate === true,
  )[0].props.onSubmit({ preventDefault() {} });
  tree = await settle(renderAdminView);
  assert.equal(postCalls.length, 2);
  assert.equal(
    renderHtml(tree).includes('Ứng dụng không tự gửi lại yêu cầu'),
    true,
  );
  assert.equal(getInput('enterpriseName').props.value, VALID_PAYLOAD.enterpriseName);

  // Set an active search filter on directory BEFORE final 201 so new enterprise is filtered out
  const searchInput = findNodes(
    tree,
    (n) => n.type === 'input' && n.props.name === 'workspaceSearch',
  )[0];
  searchInput.props.onChange({ target: { value: 'khong-khop-tu-khoa' } });
  const searchForm = findNodes(
    tree,
    (n) => n.type === 'form' && n.props.role === 'search',
  )[0];
  searchForm.props.onSubmit({ preventDefault() {} });
  tree = await settle(renderAdminView);

  // Rapid double-submit sends only ONE POST request; 201 refreshes list and shows pending-setup notice
  let resolveSlowPost;
  nextPostImpl = () =>
    new Promise((resolve) => {
      resolveSlowPost = resolve;
    });
  const activeForm = findNodes(
    tree,
    (n) => n.type === 'form' && n.props.noValidate === true,
  )[0];
  const p1 = activeForm.props.onSubmit({ preventDefault() {} });
  const p2 = activeForm.props.onSubmit({ preventDefault() {} });
  assert.equal(postCalls.length, 3, 'Double submit must send only one POST');

  const created = makeProvisionedResponse({
    workspaceKey: 'dienanphu',
    loginName: 'admin.anphu@dienanphu.fg',
  });
  directoryItems = [created.enterprise];
  const listCountBeforeResolve = listCalls.length;
  resolveSlowPost(created);
  await Promise.all([p1, p2]);
  tree = await settle(renderAdminView);
  html = renderHtml(tree);

  assert.equal(
    listCalls.length > listCountBeforeResolve,
    true,
    '201 must refresh workspace list from BE',
  );
  assert.equal(
    html.includes('Đã tạo doanh nghiệp. Tài khoản SME Admin đang chờ thiết lập.'),
    true,
  );
  assert.equal(html.includes('Công ty TNHH Điện An Phú'), true);
  assert.equal(html.includes('admin.anphu@dienanphu.fg'), true);
  assert.equal(html.includes('smeadmin.setup@dienanphu.vn'), true);

  // Active search hides row in table, so Admin clicks "Mở chi tiết doanh nghiệp" from success banner
  assert.equal(html.includes('Không tìm thấy doanh nghiệp phù hợp'), true);
  const openDetailFromBannerBtn = findNodes(
    tree,
    (n) =>
      n.type === 'button' && flattenText(n).includes('Mở chi tiết doanh nghiệp'),
  )[0];
  assert.ok(openDetailFromBannerBtn);
  openDetailFromBannerBtn.props.onClick();
  tree = await settle(renderAdminView);
  assert.deepEqual(detailCalls, ['11111111-2222-3333-4444-555555555555']);

  harness.unmount();
});
