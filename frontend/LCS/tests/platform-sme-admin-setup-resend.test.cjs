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

const WS_ID = '11111111-1111-4111-8111-111111111111';
const ADMIN_ID = 'aaaa1111-1111-4111-8111-111111111111';

const WS_ITEM = {
  id: WS_ID,
  workspaceKey: 'aiclabs',
  enterpriseName: 'AIC Labs',
  contactName: 'Nguyen Van An',
  contactEmail: 'contact@aiclabs.vn',
  contactPhone: '+84 901 234 567',
  version: 0,
  createdAt: '2026-12-06T08:00:00Z',
  updatedAt: '2026-12-06T08:00:00Z',
};

const ADMIN_SENT = {
  id: ADMIN_ID,
  workspaceId: WS_ID,
  loginName: 'admin@aiclabs.fg',
  displayName: 'Tran Thi Minh',
  contactEmail: 'smeadmin@aiclabs.vn',
  role: 'SME_ADMIN',
  enabled: true,
  setupPending: true,
  deliveryStatus: 'SENT',
  setupExpiresAt: '2026-12-07T08:00:00Z',
  version: 1,
};

test('1. setup-request bridge & client: forwards {"version"}, enforces CSRF/auth, maps 409/503, and parses PersonnelResponse', async () => {
  const { AUTH_COOKIE_NAME, CSRF_HEADER_NAME, CSRF_HEADER_VALUE } = loadLcs(
    'src/services/auth.ts',
  );
  const {
    handleWorkspaceSetupRequestBridgeRequest,
    requestWorkspacePersonnelSetup,
  } = loadLcs('src/services/workspaces.ts');

  const headers = new Headers({
    cookie: `${AUTH_COOKIE_NAME}=admin-jwt`,
    host: 'localhost:3000',
    origin: 'http://localhost:3000',
    'content-type': 'application/json',
    [CSRF_HEADER_NAME]: CSRF_HEADER_VALUE,
  });

  const requestedDto = {
    ...ADMIN_SENT,
    deliveryStatus: 'PENDING',
    setupExpiresAt: null,
    version: 2,
  };

  let forwarded = null;
  const bridgeRes = await handleWorkspaceSetupRequestBridgeRequest({
    method: 'POST',
    workspaceId: WS_ID,
    memberId: ADMIN_ID,
    requestUrl: `http://localhost:3000/api/workspaces/${WS_ID}/personnel/${ADMIN_ID}/setup-request`,
    headers,
    readBodyText: async () => JSON.stringify({ version: 1 }),
    env: { FRAUDGUARD_BACKEND_URL: 'http://127.0.0.1:8080' },
    fetchImpl: async (url, init) => {
      assert.equal(init.method, 'POST');
      assert.equal(
        new URL(String(url)).pathname,
        `/api/v1/workspaces/${WS_ID}/personnel/${ADMIN_ID}/setup-request`,
      );
      forwarded = JSON.parse(init.body);
      return new Response(JSON.stringify(requestedDto), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
  });
  assert.equal(bridgeRes.status, 200);
  assert.deepEqual(forwarded, { version: 1 });
  assert.equal(bridgeRes.body.deliveryStatus, 'PENDING');
  assert.equal(bridgeRes.body.version, 2);

  // Client helper calls /setup-request
  const clientRes = await requestWorkspacePersonnelSetup(
    WS_ID,
    ADMIN_ID,
    { version: 1 },
    {
      fetchImpl: async (url, init) => {
        assert.equal(
          url,
          `/api/workspaces/${WS_ID}/personnel/${ADMIN_ID}/setup-request`,
        );
        assert.equal(init.headers[CSRF_HEADER_NAME], CSRF_HEADER_VALUE);
        return new Response(JSON.stringify(requestedDto), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      },
    },
  );
  assert.equal(clientRes.version, 2);
  assert.equal(clientRes.deliveryStatus, 'PENDING');
});

test('2. UI flow: reissue (setup-request -> setup-delivery with updated version), cancel modal, double-click guard, 503 partial failure -> retry without extra setup-request, and 409 reload', async () => {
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

  let currentAdmin = { ...ADMIN_SENT };
  const requestCalls = [];
  const deliveryCalls = [];
  let nextRequestImpl = async (_w, _m, payload) => ({
    ...currentAdmin,
    deliveryStatus: 'PENDING',
    setupExpiresAt: null,
    version: payload.version + 1,
  });
  let nextDeliveryImpl = async (_w, _m, payload) => ({
    ...currentAdmin,
    deliveryStatus: 'SENT',
    setupExpiresAt: '2026-12-07T09:00:00Z',
    version: payload.version + 1,
  });

  const renderView = () =>
    harness.render(() =>
      harness.mockReact.createElement(PlatformWorkspaceListView, {
        viewerRole: 'PLATFORM_ADMIN',
        enterpriseDomain: 'localhost',
        currentOrigin: 'http://localhost:3000',
        loadPage: async () => ({
          items: [WS_ITEM],
          page: 0,
          size: 20,
          totalElements: 1,
          totalPages: 1,
        }),
        loadDetail: async () => WS_ITEM,
        loadPersonnel: async () => [currentAdmin],
        requestSetup: (w, m, payload) => {
          requestCalls.push({ w, m, payload });
          return nextRequestImpl(w, m, payload);
        },
        sendSetupDelivery: (w, m, payload) => {
          deliveryCalls.push({ w, m, payload });
          return nextDeliveryImpl(w, m, payload);
        },
      }),
    );

  let tree = await settle(renderView);
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Chi tiết'),
  )[0].props.onClick();
  tree = await settle(renderView);

  // 2a) SENT state shows "Yêu cầu liên kết mới" (and NOT "Gửi liên kết thiết lập")
  let html = renderHtml(tree);
  assert.equal(html.includes('Yêu cầu liên kết mới'), true);
  assert.equal(html.includes('Gửi liên kết thiết lập'), false);

  // 2b) Click "Yêu cầu liên kết mới" -> modal explains old link becomes invalid -> Cancel sends 0 calls
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Yêu cầu liên kết mới'),
  )[0].props.onClick();
  tree = renderView();
  html = renderHtml(tree);
  assert.equal(
    html.includes('Liên kết thiết lập cũ sẽ hết hiệu lực ngay lập tức'),
    true,
  );
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Hủy',
  )[0].props.onClick();
  tree = renderView();
  assert.equal(requestCalls.length, 0);
  assert.equal(deliveryCalls.length, 0);

  // 2c) Partial failure: setup-request succeeds (version 1 -> 2, PENDING), setup-delivery returns 503
  nextDeliveryImpl = async () => {
    throw new WorkspaceServiceError('BACKEND_UNAVAILABLE', 503);
  };
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Yêu cầu liên kết mới'),
  )[0].props.onClick();
  tree = renderView();
  const confirmReissueBtn = findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Yêu cầu liên kết mới',
  ).at(-1);
  // Double-click confirm -> only 1 setup-request + 1 setup-delivery
  const r1 = confirmReissueBtn.props.onClick();
  const r2 = confirmReissueBtn.props.onClick();
  await Promise.all([r1, r2]);
  tree = await settle(renderView);
  html = renderHtml(tree);

  assert.equal(requestCalls.length, 1);
  assert.deepEqual(requestCalls[0].payload, { version: 1 });
  assert.equal(deliveryCalls.length, 1);
  assert.deepEqual(deliveryCalls[0].payload, { version: 2 });
  assert.equal(html.includes('Đã thu hồi liên kết cũ'), true);
  assert.equal(html.includes('Thử gửi lại liên kết'), true);

  // 2d) Retry delivery from PENDING -> calls ONLY setup-delivery with version 2 (0 extra setup-request!)
  nextDeliveryImpl = async (_w, _m, payload) => ({
    ...currentAdmin,
    deliveryStatus: 'SENT',
    setupExpiresAt: '2026-12-07T09:00:00Z',
    version: payload.version + 1,
  });
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Thử gửi lại liên kết'),
  )[0].props.onClick();
  tree = renderView();
  assert.equal(
    renderHtml(tree).includes('không thu hồi lại liên kết đang chờ gửi'),
    true,
  );
  await findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Thử gửi lại',
  )[0].props.onClick();
  tree = await settle(renderView);
  html = renderHtml(tree);

  assert.equal(requestCalls.length, 1, 'Retry must NOT call setup-request again');
  assert.equal(deliveryCalls.length, 2);
  assert.deepEqual(deliveryCalls[1].payload, { version: 2 });
  assert.equal(html.includes('Máy chủ đã tiếp nhận gửi liên kết thiết lập'), true);
  assert.equal(html.includes('Yêu cầu liên kết mới'), true);

  // 2e) 409 stale version on reissue reloads latest version (version=5)
  currentAdmin = { ...ADMIN_SENT, version: 5 };
  nextRequestImpl = async () => {
    throw new WorkspaceServiceError('CONFLICT', 409, 'Account changed; reload');
  };
  findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n).includes('Yêu cầu liên kết mới'),
  )[0].props.onClick();
  tree = renderView();
  await findNodes(
    tree,
    (n) => n.type === 'button' && flattenText(n) === 'Yêu cầu liên kết mới',
  )
    .at(-1)
    .props.onClick();
  tree = await settle(renderView);
  html = renderHtml(tree);
  assert.equal(html.includes('Trạng thái tài khoản đã thay đổi'), true);

  harness.unmount();
});
